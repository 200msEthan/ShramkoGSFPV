"""Lane m87-share (the owner's message 87 of 2026-12-20: "if someone shares, he must share everything at once, the course
too"): POST /api/share keeps the course and the scene transform, GET /s/<id> sends the visitor to the flight with them
(&tf=, &course=), GET /s/<id>.json serves a hand-built track a share carries. Bad course parts refuse the share.

Run: python -m unittest discover -s apps/api/tests -p test_share_course.py
"""
from __future__ import annotations

import base64
import itertools
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import server  # noqa: E402
from test_feedback import Api, jpeg  # noqa: E402
from tracks import TrackStore  # noqa: E402

BASIC = (Path(__file__).resolve().parent / "fixtures" / "tracks" / "valid-basic.json").read_bytes()
SCENE = "39e63ce9"
_ips = itertools.count(1)


def track(scene: str = SCENE, title: str = "Course m87") -> dict:
    t = json.loads(BASIC)
    t["scene"]["id"] = scene
    t["title"] = title
    return t


class ShareCourse(Api):
    def setUp(self):
        super().setUp()
        saved = server.TRACKS
        server.TRACKS = TrackStore(lambda: server.DATA_DIR, free_bytes=lambda: 10 ** 12, min_free_bytes=lambda: 0)
        self.addCleanup(lambda: setattr(server, "TRACKS", saved))
        self.saved_id = server.TRACKS.create(json.dumps(track()).encode())["id"]

    def share(self, **over) -> tuple[int, dict]:
        b = {"image": base64.b64encode(jpeg()).decode(), "scene": SCENE, "title": "Old Hall", "credit": "x", "locale": "en"}
        b.update(over)
        s, raw, _ = self.call("POST", "/api/share", b, ip=f"198.51.100.{next(_ips) % 250 + 1}")
        return s, json.loads(raw) if raw else {}

    def page(self, sid: str) -> str:
        return self.call("GET", f"/s/{sid}")[1].decode()

    def stored(self, sid: str) -> dict:
        return json.loads((server.SHARE_DIR / f"{sid}.json").read_text(encoding="utf-8"))

    def test_saved_course_travels_by_id(self):
        s, b = self.share(course={"id": self.saved_id, "version": 1}, transform=[2.297396659851074, -36.43, -3.16, -3.76], shared={"size": 2.297})
        self.assertEqual(s, 200, b)
        self.assertEqual(self.stored(b["id"])["course"], {"id": self.saved_id, "version": 1})
        self.assertEqual(self.stored(b["id"])["transform"], [2.2974, -36.43, -3.16, -3.76])
        self.assertIn(f'href="/en/fly/?scene={SCENE}&amp;sz=2.297&amp;tf=2.2974,-36.43,-3.16,-3.76&amp;course={self.saved_id}.v1"', self.page(b["id"]))
        # version 0: the newest version of a listed course, the link names the id alone
        s, b = self.share(course={"id": self.saved_id, "version": 0})
        self.assertEqual(s, 200, b)
        self.assertIn(f"&amp;course={self.saved_id}\"", self.page(b["id"]))

    def test_generated_course_travels_by_recipe(self):
        s, b = self.share(course={"link": "g2.7.mc.12.-3.-540_zz.pc.40.2.-500"})
        self.assertEqual(s, 200, b)
        self.assertIn(f'href="/en/fly/?scene={SCENE}&amp;course=g2.7.mc.12.-3.-540_zz.pc.40.2.-500"', self.page(b["id"]))

    def test_hand_built_track_is_kept_and_served(self):
        t = track()
        s, b = self.share(course={"track": t})
        self.assertEqual(s, 200, b)
        sid = b["id"]
        self.assertIn(f'href="/en/fly/?scene={SCENE}&amp;course=s.{sid}"', self.page(sid))
        st, raw, h = self.call("GET", f"/s/{sid}.json")
        self.assertEqual(st, 200)
        self.assertEqual(json.loads(raw), t)
        self.assertEqual(h.get("content-type"), "application/json")
        # a share without a track has no .json; an unknown id neither
        plain = self.share()[1]["id"]
        self.assertEqual(self.call("GET", f"/s/{plain}.json")[0], 404)
        self.assertEqual(self.call("GET", "/s/AAAAAAAAAAA.json")[0], 404)

    def test_bad_course_parts_refuse_the_share(self):
        other = server.TRACKS.create(json.dumps(track(scene="2f1ddf5f")).encode())["id"]
        hidden = server.TRACKS.create(json.dumps(track(title="Course hid")).encode())["id"]
        server.TRACKS.set_hidden(hidden, True)
        big = track()
        big["gates"] = big["gates"] * 400
        bad = [
            ("not an object", "g1.abc"),
            ("two shapes", {"link": "g1.abc", "track": track()}),
            ("unknown shape", {"seed": 5}),
            ("recipe with HTML", {"link": "g1.<script>"}),
            ("id of another scene", {"id": other, "version": 1}),
            ("id not on the server", {"id": f"{SCENE}-0badc0de", "version": 1}),
            ("hidden id", {"id": hidden, "version": 1}),
            ("hidden id, newest", {"id": hidden, "version": 0}),
            ("missing version", {"id": self.saved_id, "version": 7}),
            ("version a string", {"id": self.saved_id, "version": "1"}),
            ("version a bool", {"id": self.saved_id, "version": True}),
            ("id and an extra key", {"id": self.saved_id, "version": 1, "x": 1}),
            ("track of another scene", {"track": track(scene="2f1ddf5f")}),
            ("track with HTML", {"track": track(title="Course <b>x</b>")}),
            ("track invalid", {"track": {"format": "nope"}}),
        ]
        for name, c in bad:
            s, b = self.share(course=c)
            self.assertEqual(s, 400, name)
            self.assertNotIn("id", b, name)
        s, _ = self.share(course={"track": big})
        self.assertEqual(s, 413)
        # nothing was stored for any refused body
        self.assertEqual(sorted(p.suffix for p in server.SHARE_DIR.glob("*")) if server.SHARE_DIR.exists() else [], [])
        # control: the same saved id, visible, is kept
        self.assertEqual(self.share(course={"id": self.saved_id, "version": 1})[0], 200)

    def test_bad_transform_is_dropped_not_refused(self):
        for bad in ([2.3, 0, 0], [1e9, 0, 0, 0], [2.3, "<x>", 0, 0], {"s": 2}, [2.3, float("nan"), 0, 0], [True, 0, 0, 0]):
            s, b = self.share(transform=bad)
            self.assertEqual(s, 200, bad)
            self.assertNotIn("transform", self.stored(b["id"]), bad)
            self.assertNotIn("tf=", self.page(b["id"]), bad)

    def test_fly_link_writes_the_pages_order(self):
        # flight-link.ts flightLink: scene, drawing, shared settings, tf, course (tools/bench/test/m87-share-links.test.ts holds the page)
        self.assertEqual(server.fly_link("en", SCENE, {"budgetM": 8}, {"size": 2.297}, [2.2974, -36.43, -3.16, -3.76], f"{SCENE}-82adfc8d.v1"),
                         f"/en/fly/?scene={SCENE}&budget=8&sz=2.297&tf=2.2974,-36.43,-3.16,-3.76&course={SCENE}-82adfc8d.v1")
        self.assertEqual(server.fly_link("en", SCENE, None, None, [1, 0, 0, 0], None), f"/en/fly/?scene={SCENE}&tf=1,0,0,0")
        # a token that is not one of the three shapes is never written
        self.assertEqual(server.fly_link("en", SCENE, None, None, None, "x&evil=1"), f"/en/fly/?scene={SCENE}")


if __name__ == "__main__":
    import unittest
    unittest.main()
