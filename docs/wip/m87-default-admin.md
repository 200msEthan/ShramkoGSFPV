# m87-default-admin: the admin picks a scene's default course

Train 6, car 16. The owner's message 87 (2026-12-20): pick from a list which courses exist on a scene (the admin's and
pilots'), make one the scene's default. Contract: docs/wip/t6-plan.md, "the scene's default course".

## Status

- [x] S1 (points 1, 4, 5): catalogue field `defaultCourse` in admin.py clean_scene (checked by tracks_admin course_ok),
  hide/delete clears it in the draft (answer `defaultCleared`), public catalogue carries it after publish; tests
  apps/api/tests/test_default_course.py; negative control on 5d1ea0fb NEG OK. Commit: see git log (S1).
- [ ] S2 (points 2, 3): Scenes tab 'Default course' drop-down + 'open' link; Tracks tab mark + Make default / Remove default; texts admin en es pl ru; unit test of the drop-down's list.
- [ ] S3 (points 6, 7): mouse acceptance at 1536x730 on a release build with the local API (live copy), gates, status file parts.

## Design notes (server)

- admin.py: `CourseCheck = Callable[[str, str], bool]`; `clean_scene(e, course_ok)` and `clean_catalog(doc, course_ok)`
  keep `defaultCourse` only for an id `<scene>-<8 hex>` of the same scene that course_ok accepts. Without a check it is
  dropped (the showcase seed never has one). `CatalogStore.courses` is used by save_draft, publish and restore;
  `CatalogStore.forget_course(id)` clears it from the draft's scenes.
- tracks_admin.py: `TracksAdmin.register` sets `api.catalog.courses = self.course_ok` (a visible row of
  TrackStore.rows(scene)); hide (hidden=true) and delete of the whole course call forget_course; the answer carries
  `defaultCleared: [scene ids]` when it cleared something.
- The published catalogue is not rewritten by a hide: until Publish, the public catalogue may name a hidden course;
  the contract says the page ignores a course it cannot fetch (a hidden course answers 404 publicly).

## What the owner does

(S3)

## Claims

1. clean_scene keeps `defaultCourse` for a visible course of the scene and drops it for a missing, hidden, deleted or
   other-scene course; hide/delete in the Tracks tab clears it in the draft; Publish puts it into GET /api/catalog.
   Proof: `python -m unittest discover -s apps/api/tests -p test_default_course.py` - 6 tests OK.
2. The test fails on the old code: `neg_control.py --repo . --ref 5d1ea0fb --files apps/api/admin.py apps/api/tracks_admin.py -- python -m unittest discover -s apps/api/tests -p test_default_course.py` - NEG OK (2 failures, 3 errors on the old code).

## Not verified

- packages/sonic-fpv shows as modified in this work copy: origin/main pins 9ac7876, which the submodule's remote does
  not serve (`git submodule update --init` fails). Not committed, not touched.

## For the lead

- API files changed: apps/api/admin.py, apps/api/tracks_admin.py (deploy: API restart). server.py is unchanged
  (TracksAdmin.register wires the check).
- Outside owned files: deploy/README.md (one field in the catalogue entry list).
- Hidden scenes: the public `defaults` of a hidden scene still carries only `scale`; a hidden scene's default course is
  not public. Ask if the page lane needs it there.

## Cost notes

- S1: reading the catalogue and tracks stores took most turns; the survey's line numbers made it short.
