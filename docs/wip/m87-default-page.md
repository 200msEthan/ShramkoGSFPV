# Lane m87-default-page (train 6, car 16)

The owner's message 87 of 2026-12-20: the course must be easy to switch on and off; the admin's default course of a scene
is shown when the scene opens. Contract: 'the scene's default course' in docs/wip/t6-plan.md.

## Status

- [x] S1 (points 1, 5): the scene's default course loads on scene open (no `course=`, not off), quiet when it cannot be
  fetched; unit tests; negative control on 5d1ea0fb (NEG OK). Commits 0649b9f4, dddd3277 (gsfpv.course.off listed as a
  machine-local storage key in packages/prefs/src/migrate.ts; packages/prefs/test/migrate.test.ts 27 passed).
- [x] S2 (points 2, 3, 4): on-screen Course on/off (button + key), off remembered per scene; pause menu 'Courses of this
  scene' list; texts en es pl ru; sound pages untouched. Commit 7ca5d57f.
- [x] S3 (points 6, 7): the acceptance found that packages/scenes readScene dropped `defaultCourse` (the default never
  loaded on a real page): CatalogScene.defaultCourse added, unit test, NEG OK (ae22948e). Mouse acceptance on a release
  build of ae22948e with the local API: 5/5 PASS; the same probe on the live site: 5/5 FAIL (6b7abac5). Gates: typecheck,
  architecture, i18n, leaks PASS; vitest 6438 passed, 1 failed (editor3-flying guard on the panel pause, repaired in the
  S3 status commit, 13 passed); b18 FAIL only on files identical on origin/main (see Not verified).

### Progress notes

- S1 code: apps/fly/src/course/default-course.ts (pure rules: defaultCourseOf, defaultPlan, courseOff, rememberCourseOff);
  apps/fly/src/app/builtin/course.ts: openDefault() called from refresh() once per scene open (reset on 'session'),
  loadServer gets a 4th parameter `quiet` (a failed fetch of the default says nothing); hook `course.defaultCourse` (the plan).
- The default is loaded with `only = true`: a default course that does not fit the pilot's walls is still shown with the
  warning line (the lead's decision: a saved course is never hidden by the wall check).
- The page reads `defaultCourse` from `ctx.scene.meta` without adding it to CatalogScene (packages/scenes/src/catalog.ts):
  m87-default-admin adds the field there with its admin label; defaultCourseOf takes `{ id; defaultCourse?: unknown }`.
- A default course not on the first page of the scene's list (sort=top, 20 rows) is ignored silently (the page knows no
  version for a bare id).
- Sound pages (`?sonic=` or ctx.sonic): the default is not loaded (Fly by Sound keeps its own course rules).
- S2 code: apps/fly/src/course/course-switch.ts (+ .css): switchState, switchOnIndex, listEntries (pure), switchButton and
  courseListPanel (DOM). builtin/course.ts: toggle() remembers off/on per scene (rememberCourseOff) and, with no course laid,
  turns on the default course first (only = true for the default); the button sits in the top row after Share (before the
  gear), painted every frame only on a change; hidden on sound pages (Shift+T does nothing there) and in the editor.
- The key: NO new key. course.toggle (Shift+T, packages/prefs/src/keymap.ts) already is 'Course on / off'; the button
  runs the same toggle (the owner's rule: one action is one key), so the K help and the settings catalogue are unchanged
  (no catalog gate needed). The button's tooltip names the key (course.switch.show/hide with {key}).
- Pause menu: the old item 'Course: fly the course saved for this scene' stays as it is (probes use pause.course.load);
  the new item 'Course: courses of this scene' (pause.course.list, order 74.5, level sim) opens a window with its own
  cross: up to 12 rows, the default first and marked 'default', each row title, 'by the admin' or 'by a pilot' (creator
  kind admin, everything else pilot), 'gates: N'; one press loads it (loadServer(index, true)) and clears the off mark.
- course.off now says the off is for this scene and names the Course button and key Shift+T.

## What the owner does

1. Open https://gsfpv.flyreelstudio.eu/en/fly/?scene=d752c7bd (after the admin picked a default course for it in the
   Scenes tab and published). Pick Keyboard (or a radio) on the Controls screen, click into the scene.
   He sees the default course laid, the drone before gate 1 ('START / FINISH' over gate 1), and in the top row a button
   'Course: on' (between Share and the gear).
2. Press key Escape to free the mouse (the pause menu opens), click 'Course: on': the gates go away, the button says
   'Course: off'. Key Shift+T does the same.
3. Reload the page: the course stays off for this scene (other scenes keep their own choice).
4. Click 'Course: off': the default course is on again.
5. Key Escape, the row 'Course: courses of this scene': a window lists the scene's courses (title, 'by the admin' or 'by a
   pilot', gates), the default first and marked 'default', with its own cross. One click on a row flies that course.
6. A link with course= always shows its own course, whatever the off mark says.

## Claims

0. The published catalogue's defaultCourse reaches the page (CatalogScene.defaultCourse, readScene keeps a course id of the
   same scene): `npx vitest run packages/scenes/test/catalog-default-course.test.ts`: 3 passed; negative control on
   origin/main: NEG OK.

1. The default course loads with no `course=` and not off; off is remembered per scene; `course=` wins.
   `npx vitest run tools/bench/test/course-default.test.ts`: 6 passed. Negative control on 5d1ea0fb: NEG OK.
2. The on-screen switch is shown whenever the scene has a course to show (not on sound pages, not in the editor), says on
   only while a course is shown; with none laid it turns the default on first; 'Courses of this scene' lists the default
   first and marked, one press flies a row, its cross closes it.
   `npx vitest run tools/bench/test/course-switch.test.ts`: 7 passed. Negative control on origin/main: NEG OK.
3. The sim menu level shows one more item (pause.course.list): `npx vitest run tools/bench/test/menu4-menus.test.ts`: 5 passed.

## Not verified

- No person, phone or real controller took part; the mouse path ran in headless Chrome with ?render=off (the scan not
  drawn: the picture judges the screen's pieces only). Pointer lock in headless Chrome: key Escape let it go and opened
  the pause menu; the Course button stays on top of it (elementFromPoint is the button) and was clicked there.
- b18 FAIL names only docs/wip/in-direction-spec.md, in-keys-plan.md, sonic-beacon-plan.md, sonic-keys-plan.md,
  sound2-plan.md and tools/security/untrusted_scan*.py: none changed by this lane (git diff origin/main on them is empty).
- The full vitest run of the gates (before the guard repair): 6438 passed, 17 skipped, 1 failed (editor3-flying, repaired;
  that file alone 13 passed); tools/bench/test/a6-reference.test.ts passed in it (no flight, input or collision file changed).
  rooms-open-vote, which failed in S1, passed in this run.
- Picture U:/Temp/gsfpv-train6/shots/m87-default-page.png: the top row shows 'Course: on', and in the middle the window
  'Courses of this scene' with its cross lists 'Course 6a4o6y, by a pilot, gates: 26' marked default first, then
  'Course f3mv7m, by a pilot, gates: 24'.
- The live courses of d752c7bd were made by the generator (creator kind generator): the list says 'by a pilot' for them
  (everything not admin is pilot, as the brief asks).

- S1 full vitest run (before dddd3277): 542 files passed, 2 failed: migrate.test.ts (the new key, repaired in dddd3277)
  and tools/bench/test/rooms-open-vote.test.ts ('rooms.py did not start', the rooms server's start in this shell, not
  touched by this lane); to be seen again in the S3 gates.

## For the lead

- S3 changed outside the owned region: packages/scenes/src/catalog.ts (CatalogScene.defaultCourse, readScene, the
  CATALOG_SCENE_FIELDS list) + packages/scenes/test/catalog-default-course.test.ts; packages/i18n/locales/admin/{en,es,pl,ru}.json
  (admin.key.defaultCourse, the label catalogDiff uses; m87-default-admin did not add the field to the reader, so without
  this the page never sees the default); tools/bench/test/editor3-flying.test.ts (the panel-pause guard allows the course
  list window's opener besides the Generate dialog's; tools/bench is fix-probes7's: one assertion block).
- Deploy order: page only (apps/fly, packages/*), after m87-default-admin's API (admin.py clean_scene keeps the field).
- Live checks after deploy: node tools/bench/scripts/m87-default-page-accept.mjs https://gsfpv.flyreelstudio.eu d752c7bd
  <default id> <other id> out.json (read-only; it needs the admin to have published a default for d752c7bd).
- Acceptance evidence: evidence/2026-11-19/m87-default-page/accept.json (local) and accept-live.json (the live site).

- Changed outside the owned region: packages/prefs/src/migrate.ts (one MACHINE_LOCAL_KEYS entry) and its test;
  apps/fly/src/app/menu-levels.ts (one row, pause.course.list: sim); tools/bench/test/menu4-menus.test.ts (the sim count
  pin 19 -> 20); packages/i18n/locales/fly/course/{en,es,pl,ru}.json (10 new keys, course.off reworded).
- The design says apps/fly/src/course/course.ts; the code's file is apps/fly/src/app/builtin/course.ts.
- The submodule packages/sonic-fpv had to be checked out at its pin (`git submodule update --init`) before the fly typecheck.

## Review

Independent check of 9cabf540 (my own runs; full text U:/Temp/gsfpv-train4/reviews/m87-default-page.md): SHIP with minors.
- Mouse path at 1536x730 scale 1.25 on a release build with a local API (d752c7bd defaultCourse): open on, button off,
  reload off, button on, Esc and 'Courses of this scene' loads the other course: 5/5 PASS. Touch at 844x390: PASS.
- Missing default (39e63ce9) and failing default (eb5f51dc): no course, no problem; a scene without the field: plan none.
- No new key (the button is course.toggle, Shift+T); catalog gate PASS. Fly by Sound R1, R2 PASS on the head; R8 fails
  the same on a build with the lane's files reverted to 5d1ea0fb (stale probe).
- NEG OK on 5d1ea0fb; a6-reference holds; gates typecheck, vitest, architecture, i18n, catalog PASS; b18 FAIL only on
  files this lane did not change.
- Minors: a failing default still flashes 'Loading the course saved for this scene...' (course.ts:1019); a default beyond
  the first list page is skipped silently (default-course.ts:56); the default-loads negative control fails by a missing
  module, the openDefault wiring has no unit test. Older than this lane: a course= server link without a version is not
  served when the list arrives before the walls (course.ts:1083), the same on the base code.

## Cost notes

- S1: an empty test-file list made vitest run the whole suite (killed at 10 min, but it found the storage-key test); a new
  localStorage key needs packages/prefs/src/migrate.ts MACHINE_LOCAL_KEYS: knowing that would have saved two turns.
- S2: finding where an on-screen button and a submenu could live (top-actions row, ui/dom.ts panel) took the most turns;
  the pause menu has no submenus and a module that imports ui/dom.ts needs location/navigator/document stubbed in
  vi.hoisted for a unit test; neg_control.py needs `npx.cmd`, not `npx`, on Windows.
- S3: the gates (vitest 20 min, its python output buffered: the log stays empty until the end) and two 10-minute waits
  took the most time; the first acceptance run found the dropped catalogue field: a unit test through readCatalog (not a
  hand-made meta object) in S1 would have found it without a build.
- Review: proving that two failures were older than the lane (the course= link, sonic R8) took a second build with the
  lane's files reverted, plus a rebuild of the head; one base dist kept by the train would have saved both builds. The
  gates (20 min) and waits for the GPU lock took most of the wall time.
