# Lane m92-start (train 7): the flight starts at the START gate as the pilot left it

The owner's message 92 of 2026-12-21: in the editor he edited the START / FINISH gate, pressed fly, and the drone was far from the
scan. Rule: a pilot who edits the start and presses fly starts at that start, facing through it, every time. Base 79a57eff.

## Status

- [x] S1 diagnosis: reproduced on a local release build of 79a57eff with live's walls and courses of d752c7bd; tables and causes below
- [x] S1 rest: two other scans at a size far from 1, and a controller left armed while he edits (cause 0, the kilometres)
- [x] S2 repair (7b1ebae7, 8f363f71, 0ef30327): the drone waits at START while the course is edited and flies from there; the motors
  stop under the edit view; the guard; the record `start` in a report; routes through the walls as flown; the handles only in the
  flight's app; a START close to a wall
- [x] S3 proof: tools/bench/test/m92-start.test.ts (17 tests), tools/bench/scripts/m92-start-accept.mjs, evidence/2026-12-21/m92-start/

### S1: where the drone starts after an edit of START (79a57eff, d752c7bd at 2.297, by the mouse at 1536x730)

`m92-start-accept.mjs`; level pro, whose start place is 1.5 m before gate 1. "Off" is the distance of the drone from the line
through the gate, flown metres; then the angle between the drone's nose and the way through the gate. Right is 0 m, 0 degrees.

| Way of editing | Generated | By hand | Loaded from the server | Link `course=` | Cause |
|---|---|---|---|---|---|
| drag along the ground | 2.1 m, 0 deg | 6.8 m, 23 deg | the drag moved nothing (0 m) | the page froze, no result | 1 |
| height | 2.1 m, 0 deg | 6.7 m, 23 deg | 0.6 m, 0 deg | froze | 1 |
| turn 30 deg | 2.6 m, 30 deg | 7.6 m, 53 deg | over the time limit (frozen by 2) | froze | 1, 2 |
| move far | 31.6 m, 30 deg | 35.4 m, 53 deg | over the time limit | froze | 1, 2 |
| next to another gate | 20.4 m, 30 deg | 15.0 m, 53 deg | over the time limit | froze | 1, 2 |
| undo | 20.4 m, 30 deg | 15.0 m, 53 deg | over the time limit | froze | 1, 2 |

After the hand-made course was saved and the page opened again the start was right (0 m, 0 deg): the file is right, the flight of the
edited course is not. The rows add up because each edit is made on the course the one before left.

The controller case, acro, its throttle resting in the centre, 10 s of editing (`SOURCES=pad`), the first way:

| Scan, size | Drone off START, 79a57eff | Now |
|---|---|---|
| d752c7bd, 2.297 | 175 m and 196 m up | 0 m |
| ab5efa0e, 6 | 208 m up | 0 m |
| 2f1ddf5f, 0.5 | 191 m up | 0 m on the two scans above; not run on this one |

The generated course on ab5efa0e (6) and 2f1ddf5f (0.5), the six ways on 79a57eff: 12 of 12 wrong (2.1 to 42.5 m off), as on d752c7bd.

### Causes

0. The kilometres. The editor opened in a flight leaves a controller's motors on (`fly-mode.ts` openStep stopped the keyboard's only),
   and nothing holds the drone while the edit view is up. In acro a stick resting in the centre is half the power
   (`play/centre-pilot.ts`), so the drone climbs for as long as he edits: 175 m after about 14 s, faster every second. Fly then
   showed the view from up there, because of cause 1. The owner flies acro with a controller (his reports' settings). His own flight
   log was not kept in the reports, so that this was his way is the best reading of the numbers, not a recording.
1. An edit never moves the drone's start. `apps/fly/src/app/builtin/course.ts:406` in `draw()` was the only caller of
   `session.placeAtStart`; the editor redraws with `showEd()` (`:1704`), which does not call it, and the switch to the test flight in
   `editFrame()` (`to-fly`) only reset the lap. So the flight began wherever the drone stood: at the place the course was opened with,
   or wherever it had flown under the edit view.
2. The scan's transform was applied twice to the walls the route is laid through. `packages/tracks/src/route.ts:354` put `walls.col`
   through `s * p + t` again, though every caller passes `session.collision`, which is as flown already. On a scan at another size than
   1 the route was pushed off walls that are not there. Course ca576231 on d752c7bd in Node: 12,775 m of route with its farthest point
   5,846 m off, against 399 m and 17 m with the right walls. On the page: a light path of 4,000,299 points and about 20 s with the page
   frozen at the opening, and again at every edit (one edit of the loaded course took over 200 s).
3. In the same file `pushOff()` had no bound: a wall touching a join near its fixed end made the gain explode.
4. The same double transform at `course.ts:1807` (where a click meets the scan, and the camera) and `:2428` (the walls the editor's
   parts get).
5. The 'layers' errors: the editor's handles were made in the engine's current app, the one that ticked last. With the drone card of
   the pause menu open that is the card's app; after it is gone `view-mouse.ts:299` could not destroy them. Seen in a browser: the
   editor opened five times over the pause menu gives 40 such errors on 79a57eff and 0 now (`SOURCES=menu`). It does not move the drone.
6. A START left close to a wall: the straight before it ended inside the wall and the drone was squeezed out past the gate.

## How a pilot uses it

1. He opens the course editor (key Shift+B, or the pause menu) at any time, in the air too. The motors stop and the drone waits at the
   START gate.
2. He moves, lifts or turns START, or takes an edit back. The drone goes with the gate each time he lets go.
3. He presses Fly the course, key Space, or starts the motors with his controller. He is 1.5 m before START on level Pro (a longer
   straight on the easier levels, shorter next to a wall), facing through it.
4. Back in the editor and again: the same. Saved and opened again, or opened from the list or a link: the same.
5. A bug report carries the last 20 edits of START and FINISH and the last 20 starts, with nothing for him to do.

## Claims

1. After any of six edits of START (drag, height, turn, far, next to another gate, undo) the flight starts on the gate's line, facing
   through it: generated, hand-made, loaded and link course, two scans, three runs, by the mouse at 1536x730. Saved to a local API and
   opened again: the same. No console error. `RUNS=3 SCENES="d752c7bd@2.297,-36.425,-3.163,-3.751;ab5efa0e@6,3,1,-2" node
   tools/bench/scripts/m92-start-accept.mjs dist <out.json>`: 36 cases, 204 of 204 steps PASS (evidence accept.json, build of 0ef30327).
2. Negative control: the same probe on the build of 79a57eff fails every edit of the generated and hand-made course and the controller
   case; loaded and link do not finish there (evidence old-79a57eff.json, old-other-scans.json). The live site of 79a57eff, read-only, 4 page loads: every edit FAILS, the
   controller case 209 m off (live-79a57eff.json).
3. A controller left with its motors on does not fly off under the edit view: drift 0 m in 12 s (source `pad` of the same run).
4. No 'layers' error with the editor opened over the pause menu's drone card (source `menu`; 40 on 79a57eff, evidence old-menu.json).
5. The start's round trip through edit, save, load and link at 2.297 with an offset, the guard (3 m, off the scan) and the record:
   `npx vitest run tools/bench/test/m92-start.test.ts` 17 of 17. On 79a57eff's route.ts the open room test gives 3,524 m of route for
   about 27 m (NEG OK); course.ts with diagnostics.ts, and view-mouse.ts: NEG OK.
6. Gates: gates.py typecheck, vitest, api-unittest, architecture, i18n, b18, leaks: all PASS, exit 0 (vitest 943 s, run apart).
7. The picture U:/Temp/gsfpv-train7/shots/m92-start.png (START dragged, Fly pressed): the START / FINISH ring stands right ahead of the
   drone, the path runs through it, the other gates behind it.

## Not verified

- No person, phone or real controller took part; the controller is a stand-in for the browser's Gamepad API with the DJI's layout.
- A room's course: the unit test only (its start goes through the same function); no room was joined in a browser.
- A START standing inside a wall, with no room for the drone in the 1.5 m before it: the physics pushes the drone out, near the gate and
  facing the right way but maybe just past it (one of 14 random far drags). The editor's own warning names such a gate.
- Leaving the editor without saving still flies the course as it was before the edit; that rule (review TK-1) was not changed.
- The prompt names the flight hash 1d01ca5b; the repository's reference since sim-core 0.3.0 is 9cb46a35 (a6-reference.test.ts). It is
  unchanged: no file of packages/sim-core was touched.
- The 'layers' error did not show in the read-only run on live (it depends on which app ticked last); it did on the local build of the
  same commit. The live check's step 'errors' is therefore a guard there, not a negative control.

## For the lead

- What the pilot now sees: he edits START, presses fly, and is right before his START gate, facing through it, every time.
- Deploy: page only. No API file, no rooms, no nginx, no texts, no setting, no key.
- Live check to add to deploy/live-checks.sh (read-only: all but GET and HEAD aborted, nothing saved; 4 page loads, about 2 min):
  `run m92-start node scripts/m92-start-accept.mjs "$SITE/en" "$OUT/m92-start.json"`
- Merge with m92-log: my hunk in apps/fly/src/app/diagnostics.ts is one line (`start:`); hook.ts has one new member, `starts`.
- packages/tracks/src/route.ts: on a scan at a size other than 1 the generator's own check (plan.ts routeHolds) now sees the right walls
  too, so a generated link may lay another course there than before. At size 1 nothing changes.
- Seen in the picture, not this lane's and not changed: the line 'You are at the start gate' lies over the START banner, and the
  'Shared settings' box over the scene line and the walls row.
- Tests changed because they pinned replaced source lines: m87-exit, editfix-e2, editfix-e4.
- A path pushed off a wall near a gate can still leave the room (route.ts pushOff, at size 1 too). It is bounded now, not cured.

## Review

Second independent check, 2026-12-22, of 8535909e (the code of 35d41ac6): HOLD. It replaces the first check's SHIP, which did not test Fly
by Sound with a course on. The file: U:/Temp/gsfpv-train4/reviews/m92-start.md.

- MAJOR, course.ts:420-424 (watchArm) with start-log.ts (begin, guardStart), a regression: with a course and Fly by Sound on, a crash and
  then key R puts the drone at the course's START, not at the place sound mode sends it to (the last checkpoint or its own start). Head:
  2 of 2 crashes at START, replaced 'far'. 79a57eff: 2 of 2 at sound mode's own place, 32 m from START. The respawn after a crash counts
  as a new arm, and sonic/mode.ts place() leaves session.spawnFrom at 'course'.
  Wanted: a named SpawnFrom for sound mode's start; the guard replaces only a course's start; a respawn after a crash is no begin of a
  flight; a vitest and a case in m92-start-accept.mjs.
- The owner's fault is repaired: every start measured after an edit of START was on the gate's line, facing through it. The run-up is
  1.5 m on level Pro and 2.56 m on the page's own level.
- m92-start-accept.mjs on a quiet machine: 2 of 3 runs PASS. In the third, two drags of the probe missed the arrow (moved 0); the drone
  stood right. It fails on 79a57eff (4 of 7 steps). Minor: try a drag that moved nothing again.
- Minors of the first check that stay: course.ts:420 (key R with the motors on, at a forced wrong start, is not recorded), start-log.ts:205
  (not a number), start-log.ts:65 (no reason for a shortened start).
- Gates: architecture, i18n, b18 PASS, and 37 of 37 of the lane's and the pinned tests. typecheck, api-unittest and the full vitest: the
  first check's logs, the same code.

## Fix after review

The second review's findings 1-6 (U:/Temp/gsfpv-train7/r-m92-start/third/second-run-review.md), on e23cd724.

- [x] F1 finding 1: sound mode's start is its own (SpawnFrom 'sound'), the guard judges a course's start only, a respawn is no arm
- [x] F2 findings 2, 3, 4: key R with the motors on, a start that is not a number, the reason of a shortened start
- [x] F3 finding 5: the probe tries a drag that moved nothing again (at most twice), its cases `crash` and `soundoff`, step `stopped`
- [ ] F4 affected tests, the negative control, one release build, the probe 3 of 3, the crash case on the build of e23cd724, the gates

## Cost notes

- S1: the old page's freezes (cause 2) made one probe run last 8 minutes; run sources apart and give the frozen ones a short limit.
- S2, S3: the most replies went into the probe (the arm of a centred stick, drags that leave the view, a verdict its own detail
  overwrote). Read play/centre-pilot.ts before faking a DJI; fix-gen4-here.test.ts alone takes 19 minutes, run it apart.
- Review: the most time went into vitest, run twice (15 and 19 minutes). Run it apart from browser probes from the start.
- Second review: the most time went into browser runs beside a build; they failed for load alone. Build first, then run the probes.
