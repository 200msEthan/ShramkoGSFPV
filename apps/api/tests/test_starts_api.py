"""The starts pilots offer, over HTTP (lane p-start-server S2): POST /api/starts on the real handler and socket with every
refusal (too big, too often, the same scan the same day, a bad number, an unknown scan, a wrong version, a place inside a
wall, the content type, a cross-site fetch), the admin's routes behind the session and the CSRF token (accept with edited
numbers into the draft, publish, reject, back to the scan's own start), and the walls' point lookup (starts.VoxelWalls) on a
tiny octree written here. Every refusal has its control: the same call done right passes.

Run: python -m unittest discover -s apps/api/tests -p "test_starts*.py" -v   (stdlib only, temporary data directories)
"""
from __future__ import annotations

import http.client
import json
import struct
import sys
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import admin  # noqa: E402
import server  # noqa: E402
import starts  # noqa: E402
import starts_admin  # noqa: E402
from test_tracks_edit import HASH, PASSWORD, _H  # noqa: E402

SCENE = "39e63ce9"
OTHER = "2a2b2c2d"
CATALOG = {"v": 1, "published": "2026-12-20T00:00:00Z", "collections": [],
           "scenes": [{"id": SCENE, "title": "Hall", "version": 2}, {"id": OTHER, "title": "Yard"},
                      {"id": "0a0b0c0d", "title": "Hidden", "hidden": True}]}


def offer(**kw) -> bytes:
    return json.dumps({"scene": SCENE, "v": 2, "p": [1.5, 2.0, -3.25], "yawDeg": 45, "release": "v0.14.0", **kw}).encode()


def walls_at_x(scene, v, p):
    """A fake WallsCheck: a wall where x > 100, outside the grid where x < -100."""
    return "wall" if p[0] > 100 else "outside" if p[0] < -100 else "ok"


class Http(unittest.TestCase):
    """The real handler on a real socket, the way nginx reaches it."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.dir = Path(self.tmp.name)
        (self.dir / "catalog.json").write_text(json.dumps(CATALOG))
        saved = (server.DATA_DIR, server.STARTS)
        server.DATA_DIR = self.dir
        server.STARTS = starts.StartStore(lambda: self.dir, free_bytes=lambda: 10 ** 12, walls=walls_at_x)
        self.addCleanup(lambda: (setattr(server, "DATA_DIR", saved[0]), setattr(server, "STARTS", saved[1])))
        for b in (server._stohits, server._stoday):
            b.clear()
        server._all_hits.pop("starts-offer", None)
        self.api = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        threading.Thread(target=self.api.serve_forever, daemon=True).start()
        self.addCleanup(lambda: (self.api.shutdown(), self.api.server_close()))

    def call(self, body: bytes, ip: str = "203.0.113.7", headers: dict | None = None):
        c = http.client.HTTPConnection("127.0.0.1", self.api.server_address[1], timeout=10)
        c.request("POST", "/api/starts", body=body, headers={"X-Forwarded-For": ip, "Content-Type": "application/json", **(headers or {})})
        r = c.getresponse()
        out = r.read()
        c.close()
        return r.status, dict(r.getheaders()), json.loads(out)

    def offers(self) -> list:
        return server.STARTS.state()["offers"]

    def test_an_offer_is_stored_as_an_offer_and_changes_no_catalogue(self):
        code, _, out = self.call(offer())
        self.assertEqual((code, out["ok"]), (201, True), out)
        self.assertEqual([r["id"] for r in self.offers()], [out["id"]])
        self.assertEqual(self.offers()[0]["walls"], "ok")
        st, body, _ = server.ADMIN.public_catalog(None)
        self.assertNotIn("defaultStart", json.loads(body)["scenes"][0])      # nothing a pilot sends changes the scan
        self.assertFalse((self.dir / "catalog-draft.json").exists())

    def test_too_big(self):
        code, _, out = self.call(offer(release="v1", pad="x" * 1100))
        self.assertEqual((code, out["error"]), (413, "too-large"))
        self.assertEqual(self.call(offer())[0], 201)                          # control

    def test_too_often_in_an_hour_with_retry_after(self):
        n = starts.LIMITS["offers_per_client_hour"]
        for i in range(n):
            self.assertEqual(self.call(offer(scene=OTHER, v=1, p=[i, 0, 0]))[0] in (201, 429), True)
        server._stoday.clear()
        code, h, out = self.call(offer())
        self.assertEqual((code, out["error"]), (429, "too-often"))
        self.assertGreaterEqual(int(h["Retry-After"]), 3500)
        self.assertEqual(self.call(offer(), ip="203.0.113.8")[0], 201)        # control: another client

    def test_one_offer_a_scan_a_day(self):
        self.assertEqual(self.call(offer())[0], 201)
        code, h, out = self.call(offer(p=[9, 9, 9]))
        self.assertEqual((code, out["error"]), (429, "today"))
        self.assertGreater(int(h["Retry-After"]), 86000)
        self.assertEqual(self.call(offer(scene=OTHER, v=1))[0], 201)          # control: another scan the same day
        self.assertEqual(len(self.offers()), 2)

    def test_a_refused_offer_does_not_use_up_the_day(self):
        self.assertEqual(self.call(offer(yawDeg=999))[2]["error"], "bad-pose")
        self.assertEqual(self.call(offer())[0], 201)

    def test_the_same_pose_from_another_address_is_one_row(self):
        a = self.call(offer())[2]
        code, _, b = self.call(offer(), ip="203.0.113.9")
        self.assertEqual((code, b), (200, {"ok": True, "id": a["id"], "same": True}))
        self.assertEqual(len(self.offers()), 1)

    def test_each_refusal_says_why(self):
        cases = [(offer(p=[1, 2, 1e9]), 400, "bad-pose"), (offer(yawDeg="north"), 400, "bad-pose"),
                 (b'{"scene": "39e63ce9", "v": 2, "p": [NaN, 0, 0], "yawDeg": 0, "release": "x"}', 400, "bad-pose"),
                 (offer(scene="12345678"), 404, "unknown-scene"), (offer(scene="0a0b0c0d"), 404, "unknown-scene"),
                 (offer(v=3), 409, "version"), (offer(p=[101, 0, 0]), 422, "wall"), (offer(p=[-101, 0, 0]), 422, "outside"),
                 (offer(release="<script>"), 400, "bad-release"), (b"{not json", 400, "bad-json")]
        for i, (b, status, err) in enumerate(cases):
            code, _, out = self.call(b, ip=f"198.51.100.{i}")
            self.assertEqual((code, out), (status, {"ok": False, "error": err, **({"version": 2} if err == "version" else {})}), err)
        self.assertEqual(self.offers(), [])                                   # nothing refused was stored

    def test_a_junk_scene_leaves_no_key_in_the_day_counts(self):
        junk = "../" + "z" * 800
        code, _, out = self.call(offer(scene=junk))
        self.assertEqual((code, out["error"]), (400, "bad-scene"))
        self.assertFalse(any(junk in k for k in server._stoday))              # review: no RAM kept for a junk id
        self.assertEqual(self.call(offer())[0], 201)                          # control: a good offer is counted
        self.assertTrue(any(k.startswith("39e63ce9:") for k in server._stoday))

    def test_content_type_and_cross_site(self):
        self.assertEqual(self.call(offer(), headers={"Content-Type": "text/plain"})[:3:2], (415, {"ok": False, "error": "content-type"}))
        self.assertEqual(self.call(offer(), headers={"Sec-Fetch-Site": "cross-site"})[:3:2], (403, {"ok": False, "error": "cross-site"}))
        self.assertEqual(self.call(offer(), headers={"Sec-Fetch-Site": "same-origin"})[0], 201)   # control


class AdminRoutes(unittest.TestCase):
    """The admin's routes on the real stores: StartStore under StartsAdmin, the catalogue under AdminApi."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.dir = Path(self.tmp.name)
        (self.dir / "catalog.json").write_text(json.dumps(CATALOG))
        self.store = starts.StartStore(lambda: self.dir, free_bytes=lambda: 10 ** 12, walls=walls_at_x)
        self.api = admin.AdminApi(data_dir=lambda: self.dir, reports_dir=lambda: self.dir / "r", seed=lambda: None, telegram=lambda t: None,
                                  env={"ADMIN_PASSWORD_HASH": HASH})
        starts_admin.StartsAdmin(lambda: self.store, self.api.audit).register(self.api)
        st, body, hdrs = self.api.handle("POST", "/api/admin/login", _H(), lambda n: json.dumps({"password": PASSWORD}).encode(), "1.2.3.4")
        self.assertEqual(st, 200)
        self.cookie, self.csrf = dict(hdrs)["Set-Cookie"].split(";")[0], json.loads(body)["csrf"]
        self.oid = self.store.offer(json.loads(offer()), CATALOG)["id"]

    def call(self, method: str, path: str, body=None, cookie: str | None = None, csrf: str | None = None):
        h = _H({"Cookie": self.cookie if cookie is None else cookie, "X-CSRF": self.csrf if csrf is None else csrf})
        data = json.dumps(body if body is not None else {}).encode()
        st, out, _ = self.api.handle(method, f"/api/admin/{path}", h, lambda n: data, "1.2.3.4")
        return st, json.loads(out)

    def public(self) -> dict:
        st, body, _ = self.api.public_catalog(None)
        return next(s for s in json.loads(body)["scenes"] if s["id"] == SCENE)

    def test_no_session_and_a_wrong_token(self):
        self.assertEqual(self.call("GET", "starts", cookie="gsfpv_admin=nope")[0], 401)
        self.assertEqual(self.call("POST", f"starts/{self.oid}/accept", cookie="gsfpv_admin=nope")[0], 401)
        self.assertEqual(self.call("POST", f"starts/{self.oid}/accept", csrf="wrong")[0], 403)
        self.assertEqual(self.call("POST", f"starts/{self.oid}/reject", {"confirm": True}, csrf="wrong")[0], 403)
        self.assertEqual(len(self.store.state()["offers"]), 1)               # nothing happened
        st, out = self.call("GET", "starts")                                  # control: the session and token
        self.assertEqual((st, out["unreviewed"], out["offers"][0]["id"], out["walls"]), (200, 1, self.oid, True))
        self.assertEqual(out["current"], {SCENE: {"draft": None, "published": None}})

    def test_accept_with_an_edited_number_then_publish_then_back_to_the_own_start(self):
        st, out = self.call("POST", f"starts/{self.oid}/accept", {"yawDeg": -90})
        self.assertEqual((st, out["defaultStart"]), (200, {"p": [1.5, 2.0, -3.25], "yawDeg": -90.0, "v": 2, "offer": self.oid}))
        self.assertEqual(self.store.state()["unreviewed"], 0)
        self.assertNotIn("defaultStart", self.public())                       # only the draft has it until Publish
        self.assertEqual(self.call("POST", "catalog/publish")[0], 200)
        self.assertEqual(self.public()["defaultStart"]["yawDeg"], -90.0)
        st, out = self.call("POST", f"starts/own/{SCENE}", {"confirm": True})
        self.assertEqual((st, out["removed"]), (200, True))
        self.call("POST", "catalog/publish")
        self.assertNotIn("defaultStart", self.public())
        hist = self.call("GET", "catalog")[1]["history"]
        self.assertEqual(len(hist), 2)                                        # both went live through history (restore)

    def test_accept_refusals(self):
        for body, status, reason in (({"p": [1, 2]}, 400, "bad-pose"), ({"yawDeg": 200}, 400, "bad-pose"),
                                     ({"p": [150, 0, 0]}, 422, "wall"), ({"p": [-150, 0, 0]}, 422, "outside")):
            self.assertEqual(self.call("POST", f"starts/{self.oid}/accept", body), (status, {"ok": False, "reason": reason}), body)
        self.assertEqual(self.call("POST", "starts/0123456789ab/accept")[0], 404)
        self.assertFalse((self.dir / "catalog-draft.json").exists())          # nothing written by a refusal
        # the draft's scan moved on to version 3: the offer of version 2 is refused, never silently dropped
        self.call("POST", "catalog/draft", {"catalog": {"collections": [], "scenes": [{"id": SCENE, "title": "Hall", "version": 3}]}})
        self.assertEqual(self.call("POST", f"starts/{self.oid}/accept"), (409, {"ok": False, "reason": "version"}))
        self.assertEqual(self.store.state()["unreviewed"], 1)

    def test_reject(self):
        self.assertEqual(self.call("POST", f"starts/{self.oid}/reject", {})[1]["reason"], "confirm")
        self.assertEqual(self.call("POST", f"starts/{self.oid}/reject", {"confirm": True})[0], 200)
        self.assertEqual(self.store.state()["offers"], [])
        self.assertEqual(self.call("POST", f"starts/{self.oid}/reject", {"confirm": True})[0], 404)
        self.assertFalse((self.dir / "catalog-draft.json").exists())          # a rejected offer touches no catalogue

    def test_own_start_refusals(self):
        self.assertEqual(self.call("POST", f"starts/own/{SCENE}", {})[0], 400)
        self.assertEqual(self.call("POST", "starts/own/12345678", {"confirm": True})[0], 404)
        self.assertEqual(self.call("POST", f"starts/own/{SCENE}", {"confirm": True})[1]["removed"], False)

    def test_audit_names_the_action_and_nothing_of_a_pilot(self):
        self.call("POST", f"starts/{self.oid}/reject", {"confirm": True})
        rows = [json.loads(x) for x in (self.dir / "admin-audit.jsonl").read_text().splitlines()]
        self.assertEqual(rows[-1]["action"], "starts.reject")
        self.assertEqual(rows[-1]["detail"], f"{self.oid} {SCENE}")


def write_walls(folder: Path, version: str = "1.1") -> None:
    """A grid of 8x8x8 voxels of 1 m (two blocks of 4 a side, tree depth 1): block (0,0,0) a solid leaf, block (1,0,0) a mixed
    leaf whose only solid voxel is its first, (4,0,0); every other block empty."""
    folder.mkdir(parents=True)
    meta = {"version": version, "gridBounds": {"min": [0, 0, 0], "max": [8, 8, 8]}, "voxelResolution": 1.0, "leafSize": 4,
            "treeDepth": 1, "nodeCount": 3, "leafDataCount": 1}
    (folder / "scene.voxel.json").write_text(json.dumps(meta))
    nodes = [(0b11 << 24) | 1, starts.SOLID_LEAF, 0]      # root: octants 0 and 1 from index 1; then the solid and the mixed leaf
    (folder / "scene.voxel.bin").write_bytes(struct.pack("<5I", *nodes, 1, 0))


class Walls(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        write_walls(self.root / SCENE / "v2")
        self.walls = starts.VoxelWalls(lambda: self.root)

    def test_the_point_lookup(self):
        for p, where in (([0.5, 0.5, 0.5], "wall"), ([3.9, 3.9, 3.9], "wall"), ([4.5, 0.5, 0.5], "wall"), ([5.5, 0.5, 0.5], "ok"),
                         ([4.5, 1.5, 0.5], "ok"), ([0.5, 4.5, 0.5], "ok"), ([7.9, 7.9, 7.9], "ok"), ([8.1, 0, 0], "outside"),
                         ([-0.1, 1, 1], "outside")):
            self.assertEqual(self.walls(SCENE, 2, p), where, p)

    def test_legacy_walls_negate_x_and_y(self):
        write_walls(self.root / OTHER / "v1", version="1.0")
        self.assertEqual(self.walls(OTHER, 1, [-0.5, -0.5, 0.5]), "wall")
        self.assertEqual(self.walls(OTHER, 1, [0.5, 0.5, 0.5]), "outside")

    def test_no_walls_is_unchecked(self):
        self.assertIsNone(self.walls(SCENE, 3, [0.5, 0.5, 0.5]))             # no folder of that version
        self.assertIsNone(self.walls("../x", 2, [0.5, 0.5, 0.5]))
        self.assertIsNone(starts.VoxelWalls(lambda: None)(SCENE, 2, [0.5, 0.5, 0.5]))
        (self.root / SCENE / "v2" / "scene.voxel.bin").write_bytes(b"\x00")  # a damaged file: unchecked, never a crash
        self.assertIsNone(self.walls(SCENE, 2, [0.5, 0.5, 0.5]))

    def test_the_store_refuses_an_offer_inside_the_walls(self):
        store = starts.StartStore(lambda: self.root / "data", free_bytes=lambda: 10 ** 12, walls=self.walls)
        with self.assertRaises(starts.StartError) as e:
            store.offer(json.loads(offer(p=[0.5, 0.5, 0.5])), CATALOG)
        self.assertEqual((e.exception.status, e.exception.code), (422, "wall"))
        self.assertEqual(store.get(store.offer(json.loads(offer(p=[5.5, 0.5, 0.5])), CATALOG)["id"])["walls"], "ok")


if __name__ == "__main__":
    unittest.main()
