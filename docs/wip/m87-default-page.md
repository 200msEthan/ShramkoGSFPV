# Lane m87-default-page (train 6, car 16)

The owner's message 87 of 2026-12-20: the course must be easy to switch on and off; the admin's default course of a scene
is shown when the scene opens. Contract: 'the scene's default course' in docs/wip/t6-plan.md.

## Status

- [x] S1 (points 1, 5): the scene's default course loads on scene open (no `course=`, not off), quiet when it cannot be
  fetched; unit tests; negative control on 5d1ea0fb (NEG OK). Commits 0649b9f4, dddd3277 (gsfpv.course.off listed as a
  machine-local storage key in packages/prefs/src/migrate.ts; packages/prefs/test/migrate.test.ts 27 passed).
- [ ] S2 (points 2, 3, 4): on-screen Course on/off (button + key), off remembered per scene; pause menu 'Courses of this
  scene' list; texts en es pl ru; sound pages untouched.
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

## What the owner does

(S3)

## Claims

1. The default course loads with no `course=` and not off; off is remembered per scene; `course=` wins.
   `npx vitest run tools/bench/test/course-default.test.ts`: 6 passed. Negative control on 5d1ea0fb: NEG OK.

## Not verified

- S1 full vitest run (before dddd3277): 542 files passed, 2 failed: migrate.test.ts (the new key, repaired in dddd3277)
  and tools/bench/test/rooms-open-vote.test.ts ('rooms.py did not start', the rooms server's start in this shell, not
  touched by this lane); to be seen again in the S3 gates.

## For the lead

- Changed outside the owned region: packages/prefs/src/migrate.ts (one MACHINE_LOCAL_KEYS entry) and its test.
- The submodule packages/sonic-fpv had to be checked out at its pin (`git submodule update --init`) before the fly typecheck.

## Cost notes

- S1: an empty test-file list made vitest run the whole suite (killed at 10 min, but it found the storage-key test); a new
  localStorage key needs packages/prefs/src/migrate.ts MACHINE_LOCAL_KEYS: knowing that would have saved two turns.
