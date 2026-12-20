"""Starts offered by pilots (train 5 car 14, lane p-start-server; the pilots' queue N-20261023-0001).

A pilot who keeps a start of his own on a scan (lane p-start, "Start here") can offer it to everyone. An offer is only an
offer: it is stored here and the owner reviews it in the admin (starts_admin.py). The scan's start for everyone changes
only when the owner accepts one: then it becomes the catalogue entry's `defaultStart` through the admin's draft and
publish (admin.clean_scene keeps it only when clean_start passes), so it has history and can be restored.

DATA_DIR/starts/offers.json  {"v": 1, "offers": [row...], "dropped": {"<scene>": n}}
  row = {id, scene, v, p: [x, y, z], yawDeg, release, at, walls: "ok" | "unchecked"}
Nothing about the sender is stored (no address, no hash of one): the per-client counts of server.py live in RAM only.
The contract, the limits and the refusals: docs/wip/p-start-server.md, "Contract".
"""
from __future__ import annotations

import json
import math
import os
import re
import secrets
import shutil
import struct
import threading
import time
from pathlib import Path
from typing import Callable

# Limits, all ESTIMATES (nothing measured): an offer is about 150 bytes of JSON; a pilot offers a start now and then, so a
# few an hour per client and one a scan a day are plenty; 20 waiting offers a scan is what the owner can look through.
LIMITS = {
    "body_bytes": 1024,                  # POST /api/starts body (nginx: the default client_max_body_size 1m covers it)
    "offers_per_client_hour": 6,         # server.py _rate(_sthits, client, ...)
    "offers_per_client_scene_day": 1,    # server.py _rate(_stday, scene:client, ..., 86400): "today", the page's own rule too
    "offers_all_hour": 120,              # server.py _rate(_all_hits, "starts-offer", ...): every client together
    "offers_per_scene": 20,              # unreviewed rows a scan; a new one pushes the oldest out (dropped[scene] counts it)
    "min_free_bytes": 1 * 1000 ** 3,     # below this the store refuses with 507 (server.py passes MIN_FREE_GB)
}

MAX_COORD = 10000.0                      # |x|, |y|, |z| of the place, metres (tracks.MAX_COORD)
VERSION_MAX = 999999                     # admin.clean_scene's range of a scan version
SCENE_ID = re.compile(r"[0-9a-f]{6,32}")
OFFER_ID = re.compile(r"[0-9a-f]{12}")
RELEASE = re.compile(r"[0-9A-Za-z][0-9A-Za-z._+-]{0,39}")


class StartError(Exception):
    """A refusal with its HTTP status and a stable code (the page shows a line for each code)."""

    def __init__(self, status: int, code: str, **extra) -> None:
        super().__init__(f"{status} {code}")
        self.status, self.code, self.extra = status, code, extra


def _finite(v) -> bool:
    return not isinstance(v, bool) and isinstance(v, (int, float)) and math.isfinite(v)


def clean_pose(o) -> dict | None:
    """The pose of lane p-start (packages/prefs defs/scene.ts validatePilotStart), checked again: three finite numbers within
    MAX_COORD, a finite heading within -180..180, an integer version 1..VERSION_MAX. Canonical: p to mm, the heading to
    0.01 degree (-0 is 0)."""
    if not isinstance(o, dict):
        return None
    p, yaw, v = o.get("p"), o.get("yawDeg"), o.get("v")
    if not isinstance(p, list) or len(p) != 3 or not all(_finite(x) and abs(x) <= MAX_COORD for x in p):
        return None
    if not _finite(yaw) or not -180 <= yaw <= 180:
        return None
    if isinstance(v, bool) or not isinstance(v, int) or not 1 <= v <= VERSION_MAX:
        return None
    return {"p": [round(float(x), 3) + 0.0 for x in p], "yawDeg": round(float(yaw), 2) + 0.0, "v": v}


def clean_start(o, version: int | None = None) -> dict | None:
    """A catalogue entry's `defaultStart`, or None (dropped): a clean pose of the entry's own version (when the entry has one;
    a new version of the scan may have moved) and, optionally, the id of the offer it came from."""
    pose = clean_pose(o)
    if pose is None or (version is not None and pose["v"] != version):
        return None
    if isinstance(o.get("offer"), str) and OFFER_ID.fullmatch(o["offer"]):
        pose["offer"] = o["offer"]
    return pose


def catalog_scene(doc, scene: str) -> dict | None:
    """The scan `scene` of the published catalogue when pilots can see it (not hidden), or None."""
    if not isinstance(doc, dict) or not isinstance(doc.get("scenes"), list):
        return None
    for s in doc["scenes"]:
        if isinstance(s, dict) and s.get("id") == scene:
            return None if s.get("hidden") else s
    return None


def check_offer(body, catalog) -> dict:
    """The public body checked against the contract and the published catalogue `catalog`; raises StartError."""
    if not isinstance(body, dict):
        raise StartError(400, "bad-json")
    scene = body.get("scene")
    if not isinstance(scene, str) or not SCENE_ID.fullmatch(scene):
        raise StartError(400, "bad-scene")
    pose = clean_pose(body)
    if pose is None:
        raise StartError(400, "bad-pose")
    release = body.get("release")
    if not isinstance(release, str) or not RELEASE.fullmatch(release):
        raise StartError(400, "bad-release")
    entry = catalog_scene(catalog, scene)
    if entry is None:
        raise StartError(404, "unknown-scene")
    if isinstance(entry.get("version"), int) and entry["version"] != pose["v"]:
        raise StartError(409, "version", version=entry["version"])
    return {"scene": scene, **pose, "release": release}


# "Where is this place in the scan's walls?" for an offer: "ok", "wall" (inside a solid voxel), "outside" (outside the walls'
# grid) or None (the walls of that scan and version cannot be read here: the offer is kept as "unchecked").
WallsCheck = Callable[[str, int, list], "str | None"]

SOLID_LEAF = 0xFF000000


class VoxelWalls:
    """WallsCheck over the published walls (deploy/release-walls.sh: <root>/<scene>/v<N>/scene.voxel.json + .bin, the
    format of packages/collision/src/vendor/voxel-collision.ts, read here, never edited there): the voxel under the point,
    looked up as VoxelCollision.isVoxelSolid does (the octree of u32 nodes, then the 4x4x4 bit mask of a mixed leaf;
    format 1.0 negates x and y). The .bin is read by seeks (a few u32 a lookup), never loaded whole. A point test only:
    the admin's page runs the page's own check (a sphere the size of the craft) before the owner accepts."""

    def __init__(self, root: Callable[[], "Path | None"]) -> None:
        self.root = root

    def __call__(self, scene: str, v: int, p: list) -> "str | None":
        base = self.root()
        if not base or not SCENE_ID.fullmatch(scene) or isinstance(v, bool) or not isinstance(v, int):
            return None
        folder = Path(base) / scene / f"v{v}"
        try:
            meta = json.loads((folder / "scene.voxel.json").read_text(encoding="utf-8"))
            with (folder / "scene.voxel.bin").open("rb") as f:
                return self._where(meta, f, p)
        except (OSError, ValueError, KeyError, TypeError, IndexError, struct.error):
            return None

    @staticmethod
    def _where(meta: dict, f, p: list) -> "str | None":
        lo, hi = meta["gridBounds"]["min"], meta["gridBounds"]["max"]
        res, leaf, depth = float(meta["voxelResolution"]), int(meta["leafSize"]), int(meta["treeDepth"])
        n_nodes, n_leaf = int(meta["nodeCount"]), int(meta["leafDataCount"])
        if res <= 0 or leaf != 4 or not 0 < depth <= 24 or n_nodes <= 0:
            return None
        x, y, z = (float(c) for c in p)
        if not meta.get("version") or float(meta["version"]) < 1.1:
            x, y = -x, -y                       # FlippedVoxelCollision: the legacy data's own axes
        n = [math.floor((float(hi[i]) - float(lo[i])) / res + 0.5) for i in range(3)]
        ix, iy, iz = (math.floor((c - float(lo[i])) / res) for i, c in enumerate((x, y, z)))
        if not (0 <= ix < n[0] and 0 <= iy < n[1] and 0 <= iz < n[2]):
            return "outside"

        def u32(i: int) -> int:
            f.seek(4 * i)
            return struct.unpack("<I", f.read(4))[0]

        def leaf_bit(node: int) -> bool:
            li = node & 0x00FFFFFF
            if li >= n_leaf:
                raise IndexError(li)
            bit = (iz & 3) * 16 + (iy & 3) * 4 + (ix & 3)
            word = u32(n_nodes + li * 2 + (bit >= 32))
            return (word >> (bit % 32)) & 1 == 1

        bx, by, bz = ix // leaf, iy // leaf, iz // leaf
        idx = 0
        for level in range(depth - 1, -1, -1):
            node = u32(idx)
            if node == SOLID_LEAF:
                return "wall"
            mask = (node >> 24) & 0xFF
            if mask == 0:
                return "wall" if leaf_bit(node) else "ok"
            octant = (((bz >> level) & 1) << 2) | (((by >> level) & 1) << 1) | ((bx >> level) & 1)
            if not mask & (1 << octant):
                return "ok"
            idx = (node & 0x00FFFFFF) + bin(mask & ((1 << octant) - 1)).count("1")
            if idx >= n_nodes:
                raise IndexError(idx)
        node = u32(idx)
        return "wall" if node == SOLID_LEAF or leaf_bit(node) else "ok"


def _write(path: Path, data: bytes) -> None:
    """Whole file or nothing: a temporary file beside it, fsync, os.replace."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    with tmp.open("wb") as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    for i in range(8):
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            if i == 7:
                raise
            time.sleep(0.02 * (i + 1))


class StartStore:
    """The offers on disk. root() is DATA_DIR (read at each call, as the server's tests swap it)."""

    def __init__(self, root: Callable[[], Path], free_bytes: Callable[[], int] | None = None,
                 min_free_bytes: Callable[[], int] | None = None, now: Callable[[], float] = time.time,
                 limits: dict | None = None, walls: WallsCheck | None = None) -> None:
        self.root, self.now, self.walls = root, now, walls
        self.free_bytes = free_bytes or self._disk_free
        self.min_free_bytes = min_free_bytes or (lambda: LIMITS["min_free_bytes"])
        self.limits = {**LIMITS, **(limits or {})}
        self.lock = threading.RLock()

    def _file(self) -> Path:
        return Path(self.root()) / "starts" / "offers.json"

    def _disk_free(self) -> int:
        p = Path(self.root())
        try:
            return shutil.disk_usage(p if p.exists() else p.anchor or "/").free
        except OSError:
            return 0

    def _load(self) -> dict:
        try:
            doc = json.loads(self._file().read_bytes())
        except (OSError, ValueError):
            return {"v": 1, "offers": [], "dropped": {}}
        offers = [r for r in doc.get("offers") or [] if isinstance(r, dict) and OFFER_ID.fullmatch(str(r.get("id")))]
        dropped = {k: v for k, v in (doc.get("dropped") or {}).items() if SCENE_ID.fullmatch(str(k)) and isinstance(v, int)}
        return {"v": 1, "offers": offers, "dropped": dropped}

    def _save(self, doc: dict) -> None:
        _write(self._file(), (json.dumps(doc, separators=(",", ":")) + "\n").encode())

    def offer(self, body, catalog) -> dict:
        """A pilot's offer: checked (check_offer, then the walls when they can be read), stored; the same pose of the same
        scan again answers the row already there (same: True). Raises StartError."""
        o = check_offer(body, catalog)
        where = self.walls(o["scene"], o["v"], o["p"]) if self.walls else None
        if where in ("wall", "outside"):
            raise StartError(422, where)
        with self.lock:
            doc = self._load()
            for r in doc["offers"]:
                if r["scene"] == o["scene"] and r["v"] == o["v"] and r["p"] == o["p"] and r["yawDeg"] == o["yawDeg"]:
                    return {"id": r["id"], "same": True}
            if self.free_bytes() < self.min_free_bytes():
                raise StartError(507, "disk-full")
            row = {"id": secrets.token_hex(6), **o, "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(self.now())),
                   "walls": "ok" if where == "ok" else "unchecked"}
            mine = [r for r in doc["offers"] if r["scene"] == o["scene"]]
            over = len(mine) + 1 - self.limits["offers_per_scene"]
            if over > 0:
                gone = {r["id"] for r in mine[:over]}   # rows are kept oldest first
                doc["offers"] = [r for r in doc["offers"] if r["id"] not in gone]
                doc["dropped"][o["scene"]] = doc["dropped"].get(o["scene"], 0) + over
            doc["offers"].append(row)
            self._save(doc)
            return {"id": row["id"]}

    def state(self) -> dict:
        """The admin's view: every waiting offer (oldest first), the count of offers that fell out per scan."""
        with self.lock:
            doc = self._load()
        return {"offers": doc["offers"], "dropped": doc["dropped"], "unreviewed": len(doc["offers"])}

    def get(self, oid: str) -> dict:
        if not isinstance(oid, str) or not OFFER_ID.fullmatch(oid):
            raise StartError(404, "not-found")
        with self.lock:
            for r in self._load()["offers"]:
                if r["id"] == oid:
                    return r
        raise StartError(404, "not-found")

    def remove(self, oid: str) -> dict:
        """The offer leaves the queue (rejected, or accepted into the draft); answers the row."""
        with self.lock:
            row = self.get(oid)
            doc = self._load()
            doc["offers"] = [r for r in doc["offers"] if r["id"] != oid]
            self._save(doc)
            return row
