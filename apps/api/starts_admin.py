"""The admin's routes of the starts pilots offer (lane p-start-server; starts.py), behind admin.AdminApi's session, CSRF
and error handling (add_route), the pattern of tracks_admin.py. Every action is written to the admin's audit log (action
starts.<what>, the offer id or the scan id; nothing about a pilot, the store keeps nothing about one).

  GET  /api/admin/starts                     -> {ok, offers: [rows, oldest first], dropped: {scene: n}, unreviewed: n,
                                                 walls: bool (the server checks offers against the published walls),
                                                 current: {scene: {draft: defaultStart|null, published: defaultStart|null}}}
  POST /api/admin/starts/<id>/accept  {p?, yawDeg?}   the offer (with the corrected numbers when given) becomes the DRAFT
       catalogue's `defaultStart` of its scan and leaves the queue; the Scenes tab's Publish makes it live (history, restore)
  POST /api/admin/starts/<id>/reject  {confirm: true}  the offer goes
  POST /api/admin/starts/own/<scene>  {confirm: true}  the draft's scan loses `defaultStart` (back to the scan's own start)
Refusals: {ok: false, reason} with 400 bad-request | confirm | bad-pose, 404 not-found | not-in-catalogue,
409 version (the draft's scan has another version: the offer's place may have moved), 422 wall | outside.
"""
from __future__ import annotations

import json
import re
from typing import Callable

import admin
import starts

OID = r"([0-9a-f]{12})"
BODY_MAX = 2048


def _json(code: int, obj: dict) -> admin.Response:
    return admin._json(code, obj)


class StartsAdmin:
    def __init__(self, store: Callable[[], starts.StartStore], audit: Callable[[str, str, bool, str], None]) -> None:
        """`store` is asked each time (the server's tests replace it); `audit(client, action, ok, detail)` is AdminApi.audit."""
        self._store, self._audit = store, audit
        self._catalog: admin.CatalogStore | None = None

    def register(self, api: admin.AdminApi) -> None:
        self._catalog = api.catalog
        api.add_route("GET", r"starts", self.list)
        api.add_route("POST", rf"starts/{OID}/accept", self.accept)
        api.add_route("POST", rf"starts/{OID}/reject", self.reject)
        api.add_route("POST", r"starts/own/([0-9a-f]{6,32})", self.own)

    @staticmethod
    def _body(read_body: Callable[[int], bytes]) -> dict | None:
        try:
            v = json.loads(read_body(BODY_MAX) or b"{}")
        except ValueError:
            return None
        return v if isinstance(v, dict) else None

    def _refuse(self, client: str, action: str, what: str, status: int, reason: str) -> admin.Response:
        self._audit(client, f"starts.{action}", False, f"{what} {reason}")
        return _json(status, {"ok": False, "reason": reason})

    def list(self, m: re.Match, qs: str, read_body: Callable[[int], bytes], client: str) -> admin.Response:
        st = self._store().state()
        draft = {s.get("id"): s for s in self._catalog.draft().get("scenes", [])}
        pub = {s.get("id"): s for s in (self._catalog.published() or {}).get("scenes", [])}
        ids = sorted({r["scene"] for r in st["offers"]} | {k for k, s in draft.items() if s.get("defaultStart")}
                     | {k for k, s in pub.items() if s.get("defaultStart")})
        current = {k: {"draft": draft.get(k, {}).get("defaultStart"), "published": pub.get(k, {}).get("defaultStart")} for k in ids}
        return _json(200, {"ok": True, **st, "walls": self._store().walls is not None, "current": current})

    def accept(self, m: re.Match, qs: str, read_body: Callable[[int], bytes], client: str) -> admin.Response:
        oid, body = m.group(1), self._body(read_body)
        if body is None:
            return self._refuse(client, "accept", oid, 400, "bad-request")
        store = self._store()
        try:
            row = store.get(oid)
        except starts.StartError as e:
            return self._refuse(client, "accept", oid, e.status, e.code)
        pose = starts.clean_pose({"p": body.get("p", row["p"]), "yawDeg": body.get("yawDeg", row["yawDeg"]), "v": row["v"]})
        if pose is None:
            return self._refuse(client, "accept", oid, 400, "bad-pose")
        where = store.walls(row["scene"], row["v"], pose["p"]) if store.walls else None
        if where in ("wall", "outside"):
            return self._refuse(client, "accept", oid, 422, where)
        start = {**pose, "offer": oid}
        with self._catalog._mu:
            d = self._catalog.draft()
            entry = next((s for s in d.get("scenes", []) if s.get("id") == row["scene"]), None)
            if entry is None:
                return self._refuse(client, "accept", oid, 404, "not-in-catalogue")
            version = entry.get("version") if isinstance(entry.get("version"), int) else None
            if starts.clean_start(start, version) is None:   # the draft's scan has another version: the place may have moved
                return self._refuse(client, "accept", oid, 409, "version")
            scenes = [{**s, "defaultStart": start} if s.get("id") == row["scene"] else s for s in d["scenes"]]
            clean = self._catalog.save_draft({**d, "scenes": scenes})
        kept = next(s for s in clean["scenes"] if s.get("id") == row["scene"]).get("defaultStart")
        store.remove(oid)
        self._audit(client, "starts.accept", True, f"{oid} {row['scene']}")
        return _json(200, {"ok": True, "id": oid, "scene": row["scene"], "defaultStart": kept})

    def reject(self, m: re.Match, qs: str, read_body: Callable[[int], bytes], client: str) -> admin.Response:
        oid, body = m.group(1), self._body(read_body)
        if body is None or body.get("confirm") is not True:
            return self._refuse(client, "reject", oid, 400, "confirm")
        try:
            row = self._store().remove(oid)
        except starts.StartError as e:
            return self._refuse(client, "reject", oid, e.status, e.code)
        self._audit(client, "starts.reject", True, f"{oid} {row['scene']}")
        return _json(200, {"ok": True, "id": oid, "scene": row["scene"]})

    def own(self, m: re.Match, qs: str, read_body: Callable[[int], bytes], client: str) -> admin.Response:
        scene, body = m.group(1), self._body(read_body)
        if body is None or body.get("confirm") is not True:
            return self._refuse(client, "own", scene, 400, "confirm")
        with self._catalog._mu:
            d = self._catalog.draft()
            hit = [s for s in d.get("scenes", []) if s.get("id") == scene]
            if not hit:
                return self._refuse(client, "own", scene, 404, "not-in-catalogue")
            removed = "defaultStart" in hit[0]
            if removed:
                self._catalog.save_draft({**d, "scenes": [{k: v for k, v in s.items() if not (k == "defaultStart" and s.get("id") == scene)}
                                                          for s in d["scenes"]]})
        self._audit(client, "starts.own", True, scene)
        return _json(200, {"ok": True, "scene": scene, "removed": removed})
