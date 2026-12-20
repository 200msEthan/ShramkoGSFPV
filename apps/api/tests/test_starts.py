"""Starts offered by pilots (apps/api/starts.py, lane p-start-server S1): the pose checked again on the server, the offer
checked against the published catalogue, the store (the cap a scan, the same pose once, nothing about the sender) and the
catalogue field `defaultStart` that admin.clean_scene keeps. Every refusal has its control: the same call done right passes.

Run: python -m unittest discover -s apps/api/tests -p "test_starts*.py" -v   (stdlib only, a temporary data directory)
"""
from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import admin  # noqa: E402
import starts  # noqa: E402
from starts import StartError, StartStore  # noqa: E402

SCENE = "39e63ce9"
CATALOG = {"scenes": [{"id": SCENE, "title": "Hall", "version": 2}, {"id": "aabbccdd", "title": "No version"},
                      {"id": "0a0b0c0d", "title": "Hidden", "hidden": True}]}


def body(**kw) -> dict:
    return {"scene": SCENE, "v": 2, "p": [1.5, 2.0, -3.25], "yawDeg": 45, "release": "v0.14.0", **kw}


class Pose(unittest.TestCase):
    def test_a_good_pose_is_canonical(self):
        self.assertEqual(starts.clean_pose({"p": [1.23456, -0.0, 3], "yawDeg": -0.0, "v": 3}), {"p": [1.235, 0.0, 3.0], "yawDeg": 0.0, "v": 3})
        self.assertEqual(starts.clean_pose({"p": [10000, -10000, 0], "yawDeg": 180, "v": 1})["yawDeg"], 180.0)

    def test_bad_numbers_are_refused(self):
        good = {"p": [1, 2, 3], "yawDeg": 10, "v": 1}
        self.assertIsNotNone(starts.clean_pose(good))
        for bad in ({"p": [1, 2]}, {"p": [1, 2, 3, 4]}, {"p": [1, float("nan"), 3]}, {"p": [1, float("inf"), 3]},
                    {"p": [10000.5, 0, 0]}, {"p": [1, "2", 3]}, {"p": [True, 2, 3]}, {"p": "1,2,3"},
                    {"yawDeg": 180.01}, {"yawDeg": -181}, {"yawDeg": float("nan")}, {"yawDeg": None},
                    {"v": 0}, {"v": 1.5}, {"v": True}, {"v": "1"}, {"v": 1000000}):
            self.assertIsNone(starts.clean_pose({**good, **bad}), bad)
        self.assertIsNone(starts.clean_pose([1, 2, 3]))


class Offer(unittest.TestCase):
    def test_a_good_offer(self):
        self.assertEqual(starts.check_offer(body(), CATALOG),
                         {"scene": SCENE, "p": [1.5, 2.0, -3.25], "yawDeg": 45.0, "v": 2, "release": "v0.14.0"})
        self.assertEqual(starts.check_offer(body(scene="aabbccdd", v=7), CATALOG)["v"], 7)   # no version in the entry: any

    def test_each_refusal_with_its_code(self):
        cases = [(body(scene="XYZ"), 400, "bad-scene"), (body(scene=None), 400, "bad-scene"),
                 (body(p=[1, 2, float("nan")]), 400, "bad-pose"), (body(yawDeg=999), 400, "bad-pose"),
                 (body(release="<b>"), 400, "bad-release"), (body(release="x" * 41), 400, "bad-release"),
                 (body(release=None), 400, "bad-release"),
                 (body(scene="12345678"), 404, "unknown-scene"), (body(scene="0a0b0c0d"), 404, "unknown-scene"),
                 (body(v=3), 409, "version"), ([], 400, "bad-json")]
        for b, status, code in cases:
            with self.assertRaises(StartError, msg=code) as e:
                starts.check_offer(b, CATALOG)
            self.assertEqual((e.exception.status, e.exception.code), (status, code))
        with self.assertRaises(StartError) as e:
            starts.check_offer(body(), None)   # no published catalogue: no scan is known
        self.assertEqual(e.exception.code, "unknown-scene")


class Store(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.clock = [1_800_000_000.0]
        self.store = StartStore(lambda: self.root, free_bytes=lambda: 10 ** 12, now=lambda: self.clock[0], limits={"offers_per_scene": 3})

    def tearDown(self):
        self.tmp.cleanup()

    def test_stored_as_an_offer_with_nothing_about_the_sender(self):
        out = self.store.offer(body(), CATALOG)
        self.assertRegex(out["id"], r"^[0-9a-f]{12}$")
        row = self.store.get(out["id"])
        self.assertEqual(set(row), {"id", "scene", "v", "p", "yawDeg", "release", "at", "walls"})
        self.assertEqual((row["at"], row["walls"]), ("2027-01-15T08:00:00Z", "unchecked"))
        doc = json.loads((self.root / "starts" / "offers.json").read_text())
        self.assertEqual([r["id"] for r in doc["offers"]], [out["id"]])
        self.assertEqual(self.store.state()["unreviewed"], 1)

    def test_the_same_pose_twice_is_one_row(self):
        a = self.store.offer(body(), CATALOG)
        b = self.store.offer(body(), CATALOG)
        self.assertEqual(b, {"id": a["id"], "same": True})
        c = self.store.offer(body(yawDeg=46), CATALOG)   # control: another heading is another offer
        self.assertNotEqual(c["id"], a["id"])
        self.assertEqual(self.store.state()["unreviewed"], 2)

    def test_the_oldest_falls_out_over_the_cap_and_is_counted(self):
        ids = [self.store.offer(body(p=[i, 0, 0]), CATALOG)["id"] for i in range(5)]
        other = self.store.offer(body(scene="aabbccdd", v=1), CATALOG)["id"]
        st = self.store.state()
        self.assertEqual([r["id"] for r in st["offers"]], ids[2:] + [other])
        self.assertEqual(st["dropped"], {SCENE: 2})

    def test_a_refused_offer_stores_nothing(self):
        with self.assertRaises(StartError):
            self.store.offer(body(scene="12345678"), CATALOG)
        self.assertFalse((self.root / "starts" / "offers.json").exists())

    def test_the_walls_refuse_a_place_inside_them(self):
        seen = []
        def walls(scene, v, p):
            seen.append((scene, v, p))
            return "wall" if p[0] > 100 else "outside" if p[0] < -100 else "ok"
        s = StartStore(lambda: self.root, free_bytes=lambda: 10 ** 12, walls=walls)
        for x, code in ((101, "wall"), (-101, "outside")):
            with self.assertRaises(StartError) as e:
                s.offer(body(p=[x, 0, 0]), CATALOG)
            self.assertEqual((e.exception.status, e.exception.code), (422, code))
        self.assertEqual(s.get(s.offer(body(), CATALOG)["id"])["walls"], "ok")
        self.assertEqual(seen[-1], (SCENE, 2, [1.5, 2.0, -3.25]))

    def test_disk_full(self):
        s = StartStore(lambda: self.root, free_bytes=lambda: 0)
        with self.assertRaises(StartError) as e:
            s.offer(body(), CATALOG)
        self.assertEqual((e.exception.status, e.exception.code), (507, "disk-full"))

    def test_remove_and_unknown_ids(self):
        oid = self.store.offer(body(), CATALOG)["id"]
        self.assertEqual(self.store.remove(oid)["id"], oid)
        self.assertEqual(self.store.state()["unreviewed"], 0)
        for bad in (oid, "nope", "../offers", 5):
            with self.assertRaises(StartError) as e:
                self.store.get(bad)
            self.assertEqual(e.exception.status, 404)

    def test_a_damaged_file_reads_as_empty(self):
        f = self.root / "starts" / "offers.json"
        f.parent.mkdir(parents=True)
        f.write_text("{not json")
        self.assertEqual(self.store.state(), {"offers": [], "dropped": {}, "unreviewed": 0})


class CatalogField(unittest.TestCase):
    START = {"p": [1, 2, 3], "yawDeg": -90, "v": 2, "offer": "0123456789ab"}

    def test_kept_for_a_clean_pose_of_the_entry_version(self):
        s = admin.clean_scene({"id": SCENE, "title": "Hall", "version": 2, "defaultStart": self.START})
        self.assertEqual(s["defaultStart"], {"p": [1.0, 2.0, 3.0], "yawDeg": -90.0, "v": 2, "offer": "0123456789ab"})
        s = admin.clean_scene({"id": SCENE, "title": "Hall", "defaultStart": {**self.START, "offer": "../x"}})
        self.assertEqual(s["defaultStart"], {"p": [1.0, 2.0, 3.0], "yawDeg": -90.0, "v": 2})   # no version: kept, no bad id

    def test_dropped_for_another_version_or_a_bad_pose(self):
        for e in ({"version": 3, "defaultStart": self.START}, {"defaultStart": {**self.START, "p": [1, 2]}},
                  {"defaultStart": {**self.START, "yawDeg": 400}}, {"defaultStart": "here"}, {"defaultStart": None}):
            self.assertNotIn("defaultStart", admin.clean_scene({"id": SCENE, "title": "Hall", **e}), e)

    def test_it_goes_through_the_draft_and_publish(self):
        with tempfile.TemporaryDirectory() as d:
            cat = admin.CatalogStore(lambda: Path(d), lambda: None)
            cat.save_draft({"collections": [], "scenes": [{"id": SCENE, "title": "Hall", "version": 2, "defaultStart": self.START}]})
            cat.publish()
            body, _ = cat.public()
            self.assertEqual(json.loads(body)["scenes"][0]["defaultStart"]["offer"], "0123456789ab")


if __name__ == "__main__":
    unittest.main()
