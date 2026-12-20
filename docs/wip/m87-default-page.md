# Lane m87-default-page (train 6, car 16)

The owner's message 87 of 2026-12-20: the course must be easy to switch on and off; the admin's default course of a scene
is shown when the scene opens. Contract: 'the scene's default course' in docs/wip/t6-plan.md.

## Status

- [x] S1 (points 1, 5): the scene's default course loads on scene open (no `course=`, not off), quiet when it cannot be
  fetched; unit tests; negative control on 5d1ea0fb (NEG OK). Commits 0649b9f4, dddd3277 (gsfpv.course.off listed as a
  machine-local storage key in packages/prefs/src/migrate.ts; packages/prefs/test/migrate.test.ts 27 passed).
- [x] S2 (points 2, 3, 4): on-screen Course on/off (button + key), off remembered per scene; pause menu 'Courses of this
  scene' list; texts en es pl ru; sound pages untouched. Commit: see `git log --grep "m87-default-page S2"`.
- [ ] S3 (points 6, 7): mouse acceptance at 1536x730 scale 1.25 on a release build with the local API; gates; status file.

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

(S3)

## Claims

1. The default course loads with no `course=` and not off; off is remembered per scene; `course=` wins.
   `npx vitest run tools/bench/test/course-default.test.ts`: 6 passed. Negative control on 5d1ea0fb: NEG OK.
2. The on-screen switch is shown whenever the scene has a course to show (not on sound pages, not in the editor), says on
   only while a course is shown; with none laid it turns the default on first; 'Courses of this scene' lists the default
   first and marked, one press flies a row, its cross closes it.
   `npx vitest run tools/bench/test/course-switch.test.ts`: 7 passed. Negative control on origin/main: NEG OK.
3. The sim menu level shows one more item (pause.course.list): `npx vitest run tools/bench/test/menu4-menus.test.ts`: 5 passed.

## Not verified

- S1 full vitest run (before dddd3277): 542 files passed, 2 failed: migrate.test.ts (the new key, repaired in dddd3277)
  and tools/bench/test/rooms-open-vote.test.ts ('rooms.py did not start', the rooms server's start in this shell, not
  touched by this lane); to be seen again in the S3 gates.

## For the lead

- Changed outside the owned region: packages/prefs/src/migrate.ts (one MACHINE_LOCAL_KEYS entry) and its test;
  apps/fly/src/app/menu-levels.ts (one row, pause.course.list: sim); tools/bench/test/menu4-menus.test.ts (the sim count
  pin 19 -> 20); packages/i18n/locales/fly/course/{en,es,pl,ru}.json (10 new keys, course.off reworded).
- The design says apps/fly/src/course/course.ts; the code's file is apps/fly/src/app/builtin/course.ts.
- The submodule packages/sonic-fpv had to be checked out at its pin (`git submodule update --init`) before the fly typecheck.

## Cost notes

- S1: an empty test-file list made vitest run the whole suite (killed at 10 min, but it found the storage-key test); a new
  localStorage key needs packages/prefs/src/migrate.ts MACHINE_LOCAL_KEYS: knowing that would have saved two turns.
- S2: finding where an on-screen button and a submenu could live (top-actions row, ui/dom.ts panel) took the most turns;
  the pause menu has no submenus and a module that imports ui/dom.ts needs location/navigator/document stubbed in
  vi.hoisted for a unit test; neg_control.py needs `npx.cmd`, not `npx`, on Windows.
