"""A scene's default course (docs/wip/t6-plan.md, contract "the scene's default course"): the catalogue field
`defaultCourse` is kept by admin.clean_scene only for a visible saved course of THAT scene, hiding or deleting the
course in the Tracks tab clears it in the draft, and Publish puts it into the public catalogue."""
from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import admin  # noqa: E402
import tracks_admin  # noqa: E402
from test_tracks_edit import HASH, PASSWORD, SCENE, Base, _H, course  # noqa: E402

OTHER = "2a2b2c2d"


def scene(**kw) -> dict:
    return {"id": SCENE, "title": "Hall", **kw}


class CleanScene(unittest.TestCase):
    TID = f"{SCENE}-0123abcd"

    def test_kept_for_a_visible_course_of_the_scene(self):
        seen = []
        ok = lambda s, c: seen.append((s, c)) or True  # noqa: E731
        self.assertEqual(admin.clean_scene(scene(defaultCourse=self.TID), ok)["defaultCourse"], self.TID)
        self.assertEqual(seen, [(SCENE, self.TID)])

    def test_dropped_for_a_missing_hidden_or_other_scene_course(self):
        no = lambda s, c: False  # noqa: E731   missing, hidden or deleted: the check says no
        yes = lambda s, c: True  # noqa: E731
        self.assertNotIn("defaultCourse", admin.clean_scene(scene(defaultCourse=self.TID), no))
        self.assertNotIn("defaultCourse", admin.clean_scene(scene(defaultCourse=f"{OTHER}-0123abcd"), yes))   # another scene's
        self.assertNotIn("defaultCourse", admin.clean_scene(scene(defaultCourse=self.TID)))                  # nothing to check with
        for bad in (5, "", "../x", f"{SCENE}-0123ABCD", [self.TID]):
            self.assertNotIn("defaultCourse", admin.clean_scene(scene(defaultCourse=bad), yes), bad)
        self.assertNotIn("defaultCourse", admin.clean_scene(scene(), yes))                                   # absent stays absent


class DraftPublishTracks(Base):
    """The real stores: TrackStore under TracksAdmin, the admin's catalogue under AdminApi, the admin's routes."""

    def setUp(self):
        super().setUp()
        self.api = admin.AdminApi(data_dir=lambda: self.dir, reports_dir=lambda: self.dir / "r", seed=lambda: None, telegram=lambda t: None,
                                  env={"ADMIN_PASSWORD_HASH": HASH})
        tracks_admin.TracksAdmin(lambda: self.store, self.api.audit).register(self.api)
        st, body, hdrs = self.api.handle("POST", "/api/admin/login", _H(), lambda n: json.dumps({"password": PASSWORD}).encode(), "1.2.3.4")
        self.assertEqual(st, 200)
        self.cookie, self.csrf = dict(hdrs)["Set-Cookie"].split(";")[0], json.loads(body)["csrf"]

    def call(self, path: str, body=None):
        h = _H({"Cookie": self.cookie, "X-CSRF": self.csrf})
        data = json.dumps(body if body is not None else {}).encode()
        st, out, _ = self.api.handle("POST", f"/api/admin/{path}", h, lambda n: data, "1.2.3.4")
        self.assertEqual(st, 200, out)
        return json.loads(out)

    def draft_with(self, tid: str | None) -> dict:
        s = scene(defaultCourse=tid) if tid else scene()
        out = self.call("catalog/draft", {"catalog": {"collections": [], "scenes": [s, {"id": OTHER, "title": "Yard"}]}})
        return out["draft"]["scenes"][0]

    def public(self) -> dict:
        st, body, _ = self.api.public_catalog(None)
        self.assertEqual(st, 200)
        return next(s for s in json.loads(body)["scenes"] if s["id"] == SCENE)

    def test_draft_to_public_catalogue_and_back(self):
        tid = self.new()["id"]
        self.assertEqual(self.draft_with(tid).get("defaultCourse"), tid)
        self.call("catalog/publish")
        self.assertEqual(self.public().get("defaultCourse"), tid)          # the page reads it here
        self.draft_with(None)
        self.call("catalog/publish")
        self.assertNotIn("defaultCourse", self.public())

    def test_a_hidden_or_other_scene_course_is_dropped_on_save(self):
        tid = self.new()["id"]
        other = self.new(course(scene=OTHER))["id"]
        self.store.set_hidden(tid, True)
        self.assertNotIn("defaultCourse", self.draft_with(tid))
        self.assertNotIn("defaultCourse", self.draft_with(other))
        self.assertNotIn("defaultCourse", self.draft_with(f"{SCENE}-00000000"))   # no such course

    def test_hiding_the_default_clears_the_draft_and_says_so(self):
        tid, keep = self.new()["id"], self.new()["id"]
        self.draft_with(tid)
        out = self.call(f"tracks/{keep}/hide", {"hidden": True})            # not the default: nothing said
        self.assertNotIn("defaultCleared", out)
        out = self.call(f"tracks/{tid}/hide", {"hidden": True})
        self.assertEqual(out["defaultCleared"], [SCENE])
        self.assertNotIn("defaultCourse", self.api.catalog.draft()["scenes"][0])
        self.assertTrue(self.api.catalog.state()["dirty"] or self.api.catalog.published() is None)

    def test_deleting_the_default_clears_the_draft_a_version_does_not(self):
        tid = self.new()["id"]
        self.store.add_version(tid, None, course("v2"), admin=True)
        self.draft_with(tid)
        self.call("catalog/publish")
        out = self.call(f"tracks/{tid}/v1/delete", {"confirm": True})      # one version of two: the course stays
        self.assertNotIn("defaultCleared", out)
        self.assertEqual(self.api.catalog.draft()["scenes"][0].get("defaultCourse"), tid)
        out = self.call(f"tracks/{tid}/delete", {"confirm": True})
        self.assertEqual(out["defaultCleared"], [SCENE])
        self.assertNotIn("defaultCourse", self.api.catalog.draft()["scenes"][0])
        self.assertTrue(self.api.catalog.state()["dirty"])                  # Publish makes it live
        self.call("catalog/publish")
        self.assertNotIn("defaultCourse", self.public())


if __name__ == "__main__":
    unittest.main()
