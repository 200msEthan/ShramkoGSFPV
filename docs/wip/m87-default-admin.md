# m87-default-admin: the admin picks a scene's default course

Train 6, car 16. The owner's message 87 (2026-12-20): pick from a list which courses exist on a scene (the admin's and
pilots'), make one the scene's default. Contract: docs/wip/t6-plan.md, "the scene's default course".

## Status

- [x] S1 (points 1, 4, 5): catalogue field `defaultCourse` in admin.py clean_scene (checked by tracks_admin course_ok),
  hide/delete clears it in the draft (answer `defaultCleared`), public catalogue carries it after publish; tests
  apps/api/tests/test_default_course.py; negative control on 5d1ea0fb NEG OK. Commit 8d043f23.
- [x] S2 (points 2, 3): Scenes tab 'Default course' row (default-course-picker.ts, one line in scenes-tab.ts before the place
  editor): None + every visible course (admin first, then newest) as title, who, date, gates, and 'open' (new tab); Tracks
  tab: mark 'Default course of this scene' (plus 'not live yet' until Publish), Make default / Remove default writing the
  draft, hide/delete says in the same line when it cleared the default; texts in locales/admin/tracks (en es pl ru);
  model tracks/default-course.ts, test tools/bench/test/admin-default-course.test.ts (NEG OK). Commit 3936432c.
- [x] S3 (points 6, 7): mouse acceptance at 1536x730@1.25 with the local API on a copy of the live data: 9 of 9 PASS
  (probe tools/bench/scripts/m87-default-admin-accept.mjs, commit a86c54f8; evidence/2026-11-19/m87-default-admin/accept.json).
  The first run (full release build of a86c54f8) showed the option text cut in one grid cell: the row now spans the full
  width (admin.css, commit 2552dd23), re-run on an admin-only build of 2552dd23 (tools/bench/scripts/admin-dist.mjs: the
  same vite build as a release, without the landing). Gates: see Claims 5.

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

After the API restart and the page release (see For the lead):
1. Open /admin/, type the admin password, press Enter. The Scenes tab opens.
2. In the row of the scene (for example d752c7bd) press Edit. Below Poster URL there is one row 'Default course' with a
   drop-down: 'None' first, then every course pilots see on this scene: the admin's own first, then the newest, each as
   "title - who made it, date, N gates" (for d752c7bd: "Course 6a4o6y - generator, 12/19/2026, 26 gates" and
   "Course f3mv7m - generator, 12/19/2026, 24 gates").
3. Pick one. The line under it says "Saved in the draft. Publish makes it the scene's default course for everyone." The
   button 'open' beside it opens that course on the simulator page in a new tab.
4. Press Publish at the top. Pilots who open the scene without a course link now get this course.
5. Tracks tab, choose the scene: the default course's row says "Default course of this scene" (with "(in the draft:
   Publish in the Scenes tab makes it live)" until Publish). Every other visible row has 'Make default'; the default one
   has 'Remove default'. Both write the draft and say that Publish in the Scenes tab makes it live.
6. Hiding or deleting the default course in the Tracks tab clears it in the draft and says so in the same line.

## Claims

1. clean_scene keeps `defaultCourse` for a visible course of the scene and drops it for a missing, hidden, deleted or
   other-scene course; hide/delete in the Tracks tab clears it in the draft; Publish puts it into GET /api/catalog.
   Proof: `python -m unittest discover -s apps/api/tests -p test_default_course.py` - 6 tests OK.
2. The test fails on the old code: `neg_control.py --repo . --ref 5d1ea0fb --files apps/api/admin.py apps/api/tracks_admin.py -- python -m unittest discover -s apps/api/tests -p test_default_course.py` - NEG OK (2 failures, 3 errors on the old code).
3. The drop-down lists every visible course of the scene (admin first, newest next), shows None for a default that is no
   longer visible, and the draft edit sets or removes the field. Proof: `npx vitest run tools/bench/test/admin-default-course.test.ts`
   - 4 tests OK; `neg_control.py --repo . --ref origin/main --files apps/fly/src/admin/tracks/default-course.ts -- npx.cmd vitest run tools/bench/test/admin-default-course.test.ts` - NEG OK.
4. The admin's whole path works with the mouse at 1536x730@1.25 on the local API with a copy of the live data: login
   (test password), Scenes, d752c7bd, Edit, Default course lists None and the owner's two courses, pick, 'open' link,
   Publish, GET /api/catalog names the course, Tracks shows the mark, Remove default, Publish, gone. Proof:
   `node tools/bench/scripts/m87-default-admin-accept.mjs <dist> <data copy> <out.json> <shot.png>` - 9 of 9 PASS
   (evidence/2026-11-19/m87-default-admin/accept.json). The picture U:/Temp/gsfpv-train6/shots/m87-default-admin.png:
   a person sees the scene's settings with a full-width 'Default course' row, "Course 6a4o6y - generator, 12/19/2026,
   26 gates" chosen, 'open' beside it and the line "Saved in the draft. Publish makes it the scene's default course for
   everyone."; Publish (1) at the top.
5. Gates (gates.py, one run each on this tree): api-unittest, architecture, i18n, catalog, leaks PASS; typecheck FAIL
   (27 errors, all in apps/fly/src/sonic/); vitest FAIL (19 of 6328, all in tools/bench/test/sonic-*.test.ts and
   packages/tracks/test/size-flown.test.ts); b18 FAIL naming only other lanes' files (see Not verified).

## Not verified

- packages/sonic-fpv shows as modified in this work copy: origin/main pins 9ac7876, which the submodule's remote does
  not serve (`git submodule update --init` fails). Not committed, not touched. Because of it `pnpm --filter ./apps/fly
  typecheck` shows 27 errors, all in src/sonic/ (none in admin files).
- The typecheck and vitest failures of Claims 5 come from the sound package's pin (above): every failing test imports
  @shramko/sonic-fpv (packages/tracks/src/check.ts uses it too) and none imports a file this lane changed. They should
  pass on a work copy whose submodule is at origin/main's pin; not checked here.
- b18 names only files this lane did not touch (outside: docs/wip/in-direction-spec.md, in-keys-plan.md,
  sonic-beacon-plan.md, sonic-keys-plan.md, tools/security/untrusted_scan.py, untrusted_scan_test.py; placeholders:
  docs/wip/sound2-plan.md). This status file is not among them. Not repaired: other lanes' files.
- The first gates run was killed by the tool's time limit after typecheck; the other gates ran once afterwards.
- No person, phone or real controller took part: the acceptance is headless Chrome driven by Playwright's mouse on this
  PC. A native drop-down cannot be opened by a mouse in headless Chrome: the probe clicks the select, then picks the
  option with selectOption.
- No negative control of the whole lane against the LIVE site: every step needs the admin login, and the live admin is
  forbidden. The unit negative controls (Claims 2, 3) stand for it; before this lane the Scenes tab has no
  [data-field=defaultCourse] and the probe's step 2 would fail at once.
- The re-run after the CSS fix used an admin-only build (admin-dist.mjs, the release's vite build without the landing),
  not a second full release build (one build a stage).
- The page side (the scene opening its default course) is lane m87-default-page; not checked here.

## For the lead

- API files changed: apps/api/admin.py, apps/api/tracks_admin.py (deploy: API restart). server.py is unchanged
  (TracksAdmin.register wires the check).
- Outside owned files: deploy/README.md (one field in the catalogue entry list); packages/i18n/locales/admin/tracks/*.json
  (new keys admin.defaultCourse.*, kept in the tracks namespace so admin-parity's namespace list is unchanged);
  tools/bench/test/admin-default-course.test.ts (new); tools/bench/scripts/m87-default-admin-accept.mjs (new, the
  acceptance probe); evidence/2026-11-19/m87-default-admin/accept.json. scenes-tab.ts: two lines only (import, the picker
  before placeEditor); its CSS is in admin.css (.default-course spans the settings grid's full width).
- Deploy order: API files apps/api/admin.py and apps/api/tracks_admin.py with an API restart, then the page (admin bundle).
  No rooms, nginx or sound package change. An API without this lane drops `defaultCourse` from a saved draft (the old
  clean_scene keeps only known fields), so the API goes first.
- Live checks after deploy: GET /api/catalog still answers 200 with the scenes (no `defaultCourse` until the owner picks
  one); in /admin/ the Scenes tab's Edit of a scene shows the 'Default course' row with that scene's courses.
- Hidden scenes: the public `defaults` of a hidden scene still carries only `scale`; a hidden scene's default course is
  not public. Ask if the page lane needs it there.

## Cost notes

- S1: reading the catalogue and tracks stores took most turns; the survey's line numbers made it short.
- S2: about 25 calls; reading tab.ts and scenes-tab.ts slices; a parity test's fixed namespace list cost one rerun (check
  admin-parity's list before adding a locale folder).
- S3: the gates took the longest (the full vitest outran the 10-minute foreground limit and the first run was killed);
  start gates.py with `python -u` in the background with a 2-hour limit from the start. The probe's own regex cost one re-run.
- Review: about 30 calls; the full vitest (22 min) and the release build were the waits. A copy with the submodule at its
  pin, made at the start, let one gates run and one build serve every check.

## Review

Independent check of head d5b46599: SHIP with four minors (full list: U:/Temp/gsfpv-train4/reviews/m87-default-admin.md).
Runs were made in a temp worktree at the same head, with packages/sonic-fpv at the pinned 9ac7876.
- Contract attacked on a local API (copy of live-copy, own test password): 11 bad values (missing, other scene, HTML,
  path strings, wrong types) dropped; a hidden course dropped; a course of this scene set on another scene dropped; hide
  and delete clear the draft and answer defaultCleared; Publish puts the course into GET /api/catalog and takes it out. PASS.
- Mouse at 1536x730@1.25 on a full release build of d5b46599: 9 of 9 PASS (both of the owner's courses listed with
  title, kind, date and gates).
- Without the admin cookie every catalogue and tracks admin route answers 401; without X-CSRF 403. PASS.
- Negative control on 5d1ea0fb: NEG OK.
- Gates: typecheck, vitest, api-unittest, architecture, i18n and catalog PASS. b18 FAIL with only other lanes' files
  (in-direction-spec, in-keys-plan, sonic-beacon-plan, sonic-keys-plan, untrusted_scan*, sound2-plan). The same list
  fails on 88d41c41 and origin/main 05ef0cf7: not this lane's.
- Minors: the owner's courses show as "generator" (default-course.ts:35); a bad id is dropped without a reason
  (admin.py:317); the public catalogue names a hidden default until Publish (tracks_admin.py:76, documented); the
  probe's ports are hard-coded (m87-default-admin-accept.mjs:23).
