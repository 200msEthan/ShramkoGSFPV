# m90-gen (train 6): the course grows from the press; the pilot sets the distance between gates

The owner's message 90 of 2026-12-20: obstacles sometimes very close to each other (he wants a minimum and a maximum
distance between them in the generation settings), and "generate here" should take the place where he pressed
Ctrl+Shift+G, not a later one while the drone flies on.

## Status

- [x] S1 points 1-3: the place is the moment of the press (this commit)
  - course/anchor.ts: `CoursePress` (press / hold / laid / cancel / live), `AnchorFrom` kind 'pressed', `anchorOf` (a
    resize between the press and the job carries the pressed scene point into the new flown frame).
  - course.ts: Shift+G, the pause menu's Generate, the editor's, the level row of the pause menu, the not-here and no-room
    boxes and Fly by Sound's direct press read the place at the press; the dialog's build and the level row hold the
    flight (pause reason 'course') until the course is shown, fails, or Esc / Cancel ends it; a new scene ends it too.
  - Ctrl+Shift+G: on 289a80fe `actionFor` returned null for every Ctrl chord, so the owner's Ctrl+Shift+G opened nothing
    and the drone flew on (his words). Chrome binds Ctrl+Shift+G to Find previous, which is not one of its reserved
    shortcuts, so the page can prevent it: keymap `ctrlToo` on the Shift+G chord, the router calls preventDefault.
  - dialog line `course.gen.whereHint` names the key from the keymap ({key}), en es pl ru.
  - test tools/bench/test/m90-press.test.ts, NEG OK on 289a80fe (6/6 fail).
- [x] S2 points 4-7: the pilot's distances between gates (commits 12b7d20a..this one)
  - request.ts: `CourseRequest.gaps` {minM, maxM} (flown m, whole metres; `gapsValid`: 1 <= min, min + 1 <= max <= 60);
    link marker `.d<min>-<max>` after the anchor and the forbid mark, on the first part and on Add here parts; a link
    without it parses exactly as before, one with distances out of bounds names no course. `LEVEL_GAPS` / `levelGaps`:
    each level's own distances, measured by tools/bench/scripts/m90-level-gaps.ts (route loops at their own size, 5 inch:
    beginner 12-49, medium 6-46, pro 3-40 m), scaled by the craft.
  - plan.ts: `gapsHold` (every leg legsWithinServer measures in [min, max], every two gates >= min), `gapSlackM` (the 1 mm
    write of a gate's place), `gapScales`. Path first: with distances each loop is laid only at the scales that keep them
    (`GAP_SIZES`, 5 steps of its own range), and every candidate must hold them. The walk: legMinM / legMaxM / spacingM are
    the pilot's (not shrunk with the opening; `CourseParams.legMaxFixed` stops the spread walk's longer legs). Nothing laid
    answers 'not-here' when a far course kept them, else the new 'gaps'. Without distances no line of the default path
    changes (a6-reference hash, editor3-g2/g3, share-links-table, int4-c12b-addresses green).
  - page: worker passes 'gaps' with the distances; course.ts shows `gapsModel` in the not-fit box (the distances named,
    the press builds the same ask with the level's own: `levelGapsOf`); texts course.gen.gapsNone / gapsLevel en es pl ru.
  - test tools/bench/test/m90-gaps.test.ts: link, bounds, gapsHold (everywhere); the scan part (M90_SCANS=1, baked walls
    of 2f1ddf5f and d752c7bd): 12 seeds x 3 levels x 2 scans, asked 8-20 and 15-40 m alternately. NEG OK on 289a80fe.
- [x] S3 points 8-10: dialog row, prefs, Reset, 844x390, browser acceptance, gates, status parts
  - [x] point 8 (ed111764, 05d5a913): generate-dialog.ts `GapsRow` / `gapsRow` / `typedGaps`, the row 'Distance between
    gates: from [ ] m to [ ] m' under the level line (fields 44 px, Reset only when the pilot's own values are set, the
    corrected line `course.gen.gapsFixed`); request.ts `gapsFloorM` (the level's opening x the craft's diameter + 1 m) and
    `fitGaps`; prefs `course.gaps` (json kind 'gaps', planned, default null = the level's); course.ts pick -> prefs, open
    passes gaps and the craft radius. Test tools/bench/test/m90-gaps-dialog.test.ts 6 passed, NEG OK on 289a80fe.
  - [x] 844x390 (05d5a913): with the row the dialog scrolled (scrollHeight 441 in 356 on ed111764's build); fly.css compact
    rule: the dialog takes min(800px, 100vw - 24px), tighter margins. In the build of a6e34600: gen4-accept-probe step 10
    PASS (dialog 800 x 373, no scroll, no overlap, nothing small).
  - [x] step 6 (b9d3bbed): 10-20 m at d752c7bd x1 laid ONE gate after the page's 120 s. Cause, measured in node
    (U:/Temp/gsfpv-train6/m90-gen/repro6.ts): no route loop fits with 10 m between every two gates by the pressed place at
    x1, and the fallback walk then spent the whole deadline for 1 gate. Now a route generation (g3/g4) with the pilot's
    distances never walks: no loop -> 'not-here' (a far loop kept them) or 'gaps' (the not-fit box). Same place, same
    seed: 'gaps' in 61 s instead of a 1-gate course in 118 s. At x2 (Shift+], near the owner's own x2.3 of this scan) the
    same ask lays 5 gates. Tried and dropped: 16 loop shapes instead of 4 with distances (beginner loops keep max/min <= 2
    in 91 % of shapes already, measured over 640; at x1 16 shapes only spent the route's time slice and turned 'not-here'
    into 'gaps').
  - [x] probe tools/bench/scripts/m90-gen-accept.mjs (05d5a913, a6e34600: Shift+] doubles the scene before steps 5-6).
    Build of a6e34600 on port 7940: 6 of 6 PASS without render and 6 of 6 PASS drawn (RENDER=on, in the GPU lock):
    Ctrl+Shift+G opens the dialog; Here: the drone did not move while the dialog was open nor until the course showed
    (0.01 m), anchor 0.32 m and gate 1 0.35 m from the pressed place, 13 gates in 5.2 s; at x2 the row shows 5 to 21 m;
    10 to 20 m: 5 gates, gaps 16.46 / 16.46 / 17.68 / 17.68 m, link g4.gga791.bc.16.14.4.m2.d10-20.
    Picture U:/Temp/gsfpv-train6/shots/m90-gen.png, looked at once: the course gga791 Beginner, 'Gates: 5', the camera
    against gate 1's post (the probe's drive pins the craft at the pressed place each physics step, so the page's move
    to the start straight is undone: a probe artefact).
  - [x] negative control on the live site (289a80fe era code, read only): steps 3, 4, 5 FAIL (Ctrl+Shift+G opened nothing;
    the drone flew on 16 m before the course showed; no distance row); step 6 cannot run there (no distance field: the
    probe's click timed out, listed in errors). evidence/2026-12-20/m90-gen/m90-gen-accept-live.json.
  - [x] gen4-accept-probe on the same build: steps 1-8, 10, 11 PASS; step 9 FAIL (Lublin nearGroundShare 1: gen5-lublin's
    regression, FAIL on 289a80fe too per the lead). accept-fly B6 B7 B9-B16 on http://localhost:7940: 10 of 10 PASS
    (keys and the pause were touched in S1). JSONs in evidence/2026-12-20/m90-gen/.
  - [x] live check `m90-gen-accept` added to deploy/live-checks.sh (read only).
  - [x] gates: see Claims 8.

## What the owner does

1. Opens a scan, flies. Wherever he wants a course, he presses key Shift+G (or Ctrl+Shift+G, as he does now). At that
   moment the flight stops: the drone hangs where he pressed, and the Generate window opens. Its line says: the course is
   laid where the drone was when he pressed key Shift+G.
2. Chooses the level and Here, presses Build. The course box shows at once (on a scan without published walls its first
   step is "building the scan's walls", then the course's steps); the drone waits at the same place through the walls'
   arrival too (corrected by fix-m90-gen: before it the drone jumped to the start when the walls came in; if the drone
   was inside a wall it moves the least distance out and the box says how far). The course appears round that place,
   gate 1 by the drone. Esc (or Cancel in the box) during the making, the walls build too, cancels it, the box closes and
   the flight goes on; the next Shift+G, Here, Build makes a course.
3. Under the level row he sees "Distance between gates: from [ ] m to [ ] m" with the chosen level's own values. He types
   his own, for example 10 and 20. A value out of range (below the gate's own size plus margin, above 60 m, or max less
   than min + 1 m) is corrected and a line says so. Build: every two gates in a row are 10 to 20 m apart, and no two gates
   anywhere are closer than 10 m. The share link carries the two numbers, so a friend's link opens the same gates.
4. His numbers are remembered for him. Reset beside them returns to the level's values. If he never touches them, the
   course follows the level as before.
5. When no course with his distances fits there, the not-fit box says so with his numbers and offers the level's own
   distances with one press.

## Claims

1. A course's place is the pilot's place at the press, carried through the dialog, the walls build and the scene-size
   wait. `npx vitest run tools/bench/test/m90-press.test.ts` - 6 passed; neg_control on 289a80fe NEG OK.
   CORRECTED by the review (findings 1-2): on a scan whose walls are built in the browser the drone jumped to the spawn
   when the walls came in, and a press after an Esc during the walls build froze the flight. Repaired: see
   "## Fix after review", claims F1-F3.
2. Ctrl+Shift+G opens the Generate dialog as Shift+G does; other Ctrl chords stay the browser's. Same test.
3. With the pilot's distances every course laid keeps every neighbouring gap within [min, max] and every two gates at
   least min apart, or the answer is a not-fit box ('gaps' naming them, or 'not-here' when a far course kept them).
   `M90_SCANS=1 npx vitest run tools/bench/test/m90-gaps.test.ts`: 75 passed (3 pure + 72 plans), logs
   U:/Temp/gsfpv-train6/m90-gen/run-*.jsonl (Lublin at the spawn place) and run1/ (d752c7bd; Lublin at the good place).
   NEG OK on 289a80fe (plan.ts, request.ts, generate.ts swapped; d752c7bd beginner seed 2: a 6.76 m gap under 8 m).
   - d752c7bd 8-20: 18 of 18 laid (beginner 5-12 gates, medium 9-10 and one 1-gate walk, pro 8 and two 1-gate walks);
     15-40: beginner 4 laid, 1 gaps, 1 not-here; medium and pro 6 of 6 not-here.
   - 2f1ddf5f spawn 8-20: beginner 6 and medium 6 laid (2-4 gates, the walk), pro 3 laid and 3 not-here; 15-40: 18 gaps.
     At the good place [84, 14, -72]: 36 of 36 not-here or gaps (no level lays a course there without distances either).
4. Without distances nothing changes: a6-reference, editor3-g2, editor3-g3, share-links-table, int4-c12b-addresses,
   m90-press, generate-dialog, sonic-in-place green; `gen-quality --set quick` PASS, 0 breaks, "vs last: all same" on
   eb5f51dc and 887f27aa (ledger +2 lines, committed; no expectation changed, so no ledger proof is owed).

5. With distances asked, a route generation never lays a course by the old walk: no loop -> the not-fit box. d752c7bd x1,
   beginner, 10-20 m, seed 827733315 at [25, 10, 3]: 'gaps' in 61 s (before b9d3bbed: 1 gate in 118 s); at x2 5 gates.
   `npx tsx U:/Temp/gsfpv-train6/m90-gen/repro6.ts 827733315 10 20 beginner 120000 1` (and `... 2`).
6. The dialog row, prefs, Reset and corrected input: `npx vitest run tools/bench/test/m90-gaps-dialog.test.ts` 6 passed,
   NEG OK on 289a80fe; at 844x390 the dialog fits with the row (gen4-accept-probe step 10 PASS on a6e34600's build).
7. The pilot's path in the browser (release build of a6e34600, MOUSE 1536x730 x1.25, pointer lock by a click):
   `node tools/bench/scripts/m90-gen-accept.mjs http://localhost:7940/en <out>` 6 of 6 PASS, drawn and not drawn; the same
   against https://gsfpv.flyreelstudio.eu/en: steps 3-5 FAIL, step 6 cannot run (no distance row). accept-fly B6 B7
   B9-B16 10 of 10 PASS on the same build. evidence/2026-12-20/m90-gen/.
8. Gates: `python -X utf8 C:/Users/andri/.claude/skills/gsfpv/scripts/gates.py --repo C:/dev/gsfpv-t7-n-save --only
   typecheck,vitest,architecture,i18n,b18,catalog` on d2ab5224 (after the int4-seams fix): typecheck,
   vitest (1138 s), architecture, i18n, catalog PASS; b18 FAIL, only on files this lane never touched: Cyrillic in
   docs/wip/in-direction-spec.md, in-keys-plan.md, sonic-beacon-plan.md, sonic-keys-plan.md (commit 2c38ba59, already in
   289a80fe). Exit 1 for that reason alone; logs U:/Temp/gsfpv-train6/m90-gen/gates2.log.

## Not verified

- No person, phone or real controller took part. The browser runs are headless Chrome with a scripted mouse; the drive
  sets the craft's velocity each physics step (no real stick).
- Ctrl+Shift+G in Firefox and Safari: only Chrome was run. Chrome binds it to Find previous, which a page may prevent;
  another browser that reserves it would keep it (Shift+G still opens the dialog there).
- Claim 3's per-scan numbers were measured on 0b3ea873, before b9d3bbed. Since then a route generation with distances no
  longer walks, so the walked courses listed there (Lublin spawn 2-4 gates, d752c7bd medium/pro 1-gate) now answer 'gaps'.
  The test accepts either answer. Re-run on d2ab5224 for d752c7bd only (M90_SCANS=1, 3 groups by level, logs
  U:/Temp/gsfpv-train6/m90-gen/rerun-*.jsonl): 36 of 36 passed; 8-20 m: beginner 6 laid (5-12 gates), medium 5 laid (9-10)
  and 1 not-here, pro 4 laid (8) and 2 not-here; 15-40 m: beginner 5 laid (5-6) and 1 not-here, medium 5 gaps and 1
  not-here, pro 6 gaps. No 1-gate course any more; every box answered within 49 s. Lublin (2f1ddf5f) not re-run.
- A plan with distances that ends in 'gaps' still takes about 50-60 s at d752c7bd x1 (every loop size is tried before the
  box); the progress line shows meanwhile. Lublin 15-40 m 'gaps' answers ran to about 120 s on 0b3ea873; not re-timed.
- Add here, and old g2 links with distances, still use the walk: a short course (even 1 gate) can be laid there. Add here
  holds only the part laid now to the distances (its gaps to the kept gates are not).
- The level's own distances shown in the row are measured once per level (LEVEL_GAPS, 5 inch, scaled by the craft); the
  scene size does not change them (at x1 and x2 the row reads 5 to 21 m for the default craft).

## For the lead

Files changed outside the owned ones (S1): apps/fly/src/app/context.ts (PauseReason 'course'), apps/fly/src/app/keys.ts
(preventDefault on a routed Ctrl chord), packages/prefs/src/keymap.ts (KeyChord.ctrlToo, actionFor), locale
fly/course whereHint in en es pl ru, tests generate-dialog.test.ts and sonic-in-place.test.ts (expectations of the new
text and call), tools/bench/scripts/w1-dialog-accept.mjs (hint compared with {key} filled).

S2, plan.ts regions touched (gen5-lublin owns the height and band logic; none of it is touched): the import lines of
request.ts and its types; new functions `gapsHold`, `gapSlackM`, `gapScales` right after `legsWithinServer`; in
`planCourse` the `gaps`/`slack` consts after `planRules`, the walk's `walkReach` and `params` lines in `ladder`, the
`gapsHold` term of `lay`'s keep test, the not-here / gaps / no-join answers after the harder-walk retry, and one
`gapsHold` line before each of the two ok returns; `RouteSize` gains kind 'gap' and `GAP_SIZES`; in `layByRoute` the
`gaps`/`gapRange` consts before `floorM`, `wide && !gaps`, the `sizes` line, the 'gap' branch of `scaleOf`, the
`gapsHold` term of the candidate test in `atSize`. Also generate.ts (`CourseParams.legMaxFixed`, its use at the spread
walk's legMaxM), request.ts (gaps, link codec, LEVEL_GAPS, 'gaps' answer), worker.ts (PlanNote 'gaps'), course.ts (the
gaps box), generate-dialog.ts (`gapsModel`, `levelGapsOf`), locale course.gen.gapsNone / gapsLevel.
S3 files outside the owned ones: packages/prefs/src/schema.ts (JsonDef kind 'gaps'), packages/prefs/src/defs/course.ts
(`course.gaps`, `validateCourseGaps`), packages/prefs/src/defs/levels.ts, packages/prefs/test/defs.test.ts (95 settings),
apps/fly/src/fly.css (.gen-gaps and the 844x390 compact rule of .gen-dialog), tools/bench/test/helpers/fake-dom.ts (a
`value` property), tools/bench/scripts/gen4-accept-probe.mjs (step 10 counts inputs), locale fly/course gaps* and
set.course.gaps in en es pl ru.
S3 plan.ts region (b9d3bbed, one statement): in `planCourse`, inside the generation 3/4 branch, right after the
`if (laid) { ... }` block: `if (gaps) return ... not-here / gaps` (a route generation with distances never walks). Nothing
of gen5-lublin's height or band logic. Also S3: deploy/live-checks.sh (one new run line and its comment, at the end),
tools/bench/scripts/m90-gen-accept.mjs (new probe), evidence/2026-12-20/m90-gen/ (JSON only).
Gate b18 fails on main itself: four docs/wip files of commit 2c38ba59 (the sound lane plans of 11-13 Nov) hold
Cyrillic; this lane did not touch them (not owned). The first gates run also caught int4-seams (unsaved must stay last in
genDialog.open), fixed in course.ts.
Deploy order: page only (no API, rooms, nginx or sound package change).
Live check to run after the deploy: `m90-gen-accept` (deploy/live-checks.sh; read only: non-GET requests and analytics
aborted, no save pressed; needs the published walls of d752c7bd, which the live site already serves: its course built
there in the negative control). Expect 6 of 6 PASS.
The scan part of m90-gaps.test.ts is opt-in (M90_SCANS=1: 72 plans, about 25 min in 6 parallel `-t` groups), so the
gates' vitest run is not held by it.

## Review

Independent check of 621ad004 (full text: U:/Temp/gsfpv-train4/reviews/m90-gen.md). Verdict: HOLD.
- BLOCKER: course.ts:193 hold with :969 early return. On d752c7bd (walls built in the browser), Esc during the walls
  build, then Shift+G, Here, Build: the drone goes to the spawn when the walls turn on and the flight stays paused 170 s
  with no progress, no box, no course (reviewer probe, scenario E, reproduced twice).
- MAJOR: on the same scan the drone jumps 15 m to the spawn when the browser walls turn on during the making (A1, D1);
  the course still lands at the pressed place (gate 1 under 1 m from it).
- minor: no progress box during the first part of a browser walls build; fitGaps reports rounding as 'order'; Lublin
  'gaps' answer 97 s at x1; b18 FAIL only on four docs/wip files that origin/main b036c349 deletes.
- Held by own runs: gate 1 at the pressed place (Shift+G and Ctrl+Shift+G); 10-20 m and 8-20 m courses on d752c7bd and
  5dfeb49b within the distances by own measure; 55-60 m box names them and offers the level's; dialog row, correction,
  Reset, remembered values; 844x390 en/pl/ru fit; address tables and a6-reference green; both neg controls NEG OK;
  gen-quality quick PASS; gates typecheck, vitest, architecture, i18n PASS; gen4-accept 10/11 (step 9 Lublin, not this
  lane); gitlink equals origin/main.

Round 2: independent check of 2eb02021 (after fix-m90-gen; full text in the same review file). Verdict: SHIP.
- Findings 1 and 2 fixed: d752c7bd (walls built in the browser), release build, MOUSE 1536x730, pointer locked. Before
  each press the drone flies under a velocity-only drive; from the press on nothing writes the sim. Esc during the walls
  build cancels (box closed, 'cancelled', flight on, nothing built) 3/3. Then Shift+G again: the drone stays 0 m from the
  press through the walls' arrival (13-15 s), 11-13 gates at 44-47 s, gate 1 0.16-0.40 m from the press, flight not
  paused after the course. The fresh-page Ctrl+Shift+G run gives the same result (walls 18-27 s, drone 0 m away).
- Finding 3 fixed: the box shows from Build with the walls step. Finding 5 improved: Lublin 10-20 m 'gaps' answer in
  62 s at x1 (was 97 s) and 25 s at x2 (was 35 s). Negative control of fix-m90-gen.test.ts on 621ad004: NEG OK. Gates
  typecheck, architecture, i18n, b18: PASS. Gitlink equals origin/main's.
- minor: "Taking longer than expected" on the plan step after a browser walls build (WALLS_FIRST_MS 20 s is short on
  d752c7bd); walls-first panels (ceiling, floaters, voxels) now also keep a flying craft in place, not probed.

## Fix after review

Lane fix-m90-gen (train 6), on m90-gen after merging origin/main (cfb6d3c4). Review: U:/Temp/gsfpv-train4/reviews/m90-gen.md.

Checklist:
- [x] merge origin/main (cfb6d3c4; removes the four docs/wip notes that failed b18)
- [x] S1 repair 1 (BLOCKER, finding 1): cause found by a test: wallsFirst kept ONE walls wait and dropped any press that
  came while it ran, so after Esc the walls' arrival ran the cancelled press's job (generate returned at the live check)
  and the new press's hold never ended. Now `WallsWait` (apps/fly/src/walls-first.ts): one wait, the LATEST press's job
  runs on the arrival. Test tools/bench/test/fix-m90-gen.test.ts part 1 (this commit)
- [x] S1 repair 2 (MAJOR, finding 2): the walls' arrival for a waiting action took them with installCollision, which
  rebuilt the model at the spawn. Now `FlightSession.takeQueuedHere()` (session/index.ts, type `WallsArrival`): a flying
  craft stays where it is in a new life on the new walls (the header names them: the life replays); one inside a wall
  moves the least distance out (pushOut) and the course box says how far; parked or crashed: the spawn as before.
  walls.ts takeQueued calls it. Test part 2 on the real FlightSession (fixture 39e63ce9) (this commit)
- [x] S1 repair 3 (minor, finding 3): from Build on the course box shows, step 1 "building the scan's walls" (estimate
  WALLS_FIRST_MS 20 s, course/progress.ts), then the course's steps in the same box (ProgressClock `since`); Esc or the
  box's Cancel during the walls build: `cancelWait` (course.ts) closes the box, cancels the press, hook.problem =
  'cancelled', the flight goes on. Test part 3 (this commit)
- [x] S2 point 4: tools/bench/scripts/fix-m90-gen-accept.mjs (drive sets velocity and attitude only, never the position),
  release build of 38ecbce0 + the probe, d752c7bd walls built in the browser: 3 of 3 PASS (claim F4)
- [x] S2 point 5: request.ts fitGaps: a non-integer (or empty) input is reported as the new GapsFix 'round', never 'order'. Test part 5 of fix-m90-gen.test.ts; NEG OK on 621ad004 (request.ts swapped); m90-gaps-dialog's 8.4 case now expects 'round'
- [x] S2 point 6: measured (CPU profile, measure6.ts on the Lublin walls, 2f1ddf5f x1 spawn place, beginner 10-20 m): 89 % of the time is layByRoute's free-space flood, 5 layByRoute runs a plan; with distances the 2nd (routeOverScan) repeats the 1st exactly. planCourse skips it then (plan.ts, one condition). Same 'gaps' answer, 70.8 -> 53.9 s and 68.9 -> 54.8 s (two seeds, node). Test tools/bench/test/fix-m90-gen-overscan.test.ts (floods counted), NEG OK on 621ad004 (30 floods vs 20)
- [x] S2 gen-quality --set quick PASS (0 breaks, vs last: all same; ledger +2); gen4-accept-probe 10 of 11 PASS, step 9
  FAIL only (finding 8, not this lane)
- [x] S2 gates on c650c520 (`gates.py --only typecheck,vitest,architecture,i18n,b18`): typecheck, architecture, i18n, b18 PASS;
  vitest first FAIL only by int4-car9-seams' beforeAll timing out at 120 s under load (alone: 3 passed in 12.8 s; it builds
  a lesson world, no walls arrival), the vitest gate alone re-run: PASS (1186 s), exit 0. Logs
  U:/Temp/gsfpv-train6/fix-m90-gen/gates.log, gates-v2.log

Claims:
- F1. Press, Esc while the walls build, press again: the second press is laid when the walls come in and its hold ends;
  a cancelled press alone builds nothing and holds nothing. `npx vitest run tools/bench/test/fix-m90-gen.test.ts`
  11 passed; `neg_control.py --ref 621ad004 --files <the 6 source files + 4 locales> -- npx.cmd vitest run
  tools/bench/test/fix-m90-gen.test.ts`: NEG OK (11 of 11 fail on the old code).
- F2. Walls taken for a waiting course keep a flying craft at its place (within 2 cm, on the new walls, the new life
  replays to its hash); inside the floor it moves out 0 to 1 m, never to the spawn. Same test, same NEG OK.
- F3. The course box's first step is the walls build and its steps go on with the time counted from the press; the
  texts are in en, es, pl, ru. Same test. The 54 test files that read the changed files: 472 passed (walls-first and
  course-progress updated for the new wiring and the 22nd progress key).

- F4. The pilot's path on a scan whose walls are built in the browser (release build of 38ecbce0 with the probe, local
  serve-csp on 7940, d752c7bd not in the published walls set, MOUSE 1536x730 x1.25, pointer locked by a click, render off;
  the drone flown at 10 m/s by a drive that never writes its position):
  `node tools/bench/scripts/fix-m90-gen-accept.mjs http://localhost:7940/en evidence/2026-12-20/fix-m90-gen/accept-local.json`
  3 of 3 PASS. W1 Ctrl+Shift+G, Here, Build: the box at once ("building the scan's walls. Step 1 of 4"), the drone 0 m
  from the press through the walls' arrival, 12 gates in 32.9 s. W2 Shift+G, Here, Build, Esc 1.2 s later (walls still
  off): box closed, problem 'cancelled', the drone flew 15 m in the next 1.5 s. W3 Shift+G, Here, Build at once (walls
  still building): 11 gates in 48.6 s, the drone 0 m from the press. The same steps on a build of 621ad004 (the review's
  own probe, U:/Temp/gsfpv-train6/r-m90-gen probe2.json/probe3.json E2 and D1): paused 170 s with no box; the drone
  jumped 15 m to the spawn.
- F5. fitGaps names a rounded (or empty) input 'round', never 'order'. `npx vitest run tools/bench/test/fix-m90-gen.test.ts
  tools/bench/test/m90-gaps-dialog.test.ts` 18 passed; neg_control --ref 621ad004 --files packages/tracks/src/request.ts
  -- (part 5): NEG OK.
- F6. A plan with distances does not repeat the closed-loop search over the scan (routeOverScan, the same search under
  distances); same answer, about 20 % sooner: Lublin 2f1ddf5f x1 spawn place, beginner 10-20 m, 'gaps' in 53.9 s and 54.8 s
  (was 70.8 s and 68.9 s; node, U:/Temp/gsfpv-train6/fix-m90-gen/measure6.ts, CPU profile prof_sum.py: 89 % in
  freeAtMargin). `npx vitest run tools/bench/test/fix-m90-gen-overscan.test.ts` 2 passed; neg_control --ref 621ad004
  --files packages/tracks/src/plan.ts: NEG OK (30 floods vs 20).
- F7. Nothing else changed in the generator: `cd tools/bench && npx tsx src/gen-quality.ts --set quick` PASS, 0 breaks,
  eb5f51dc and 887f27aa "vs last: all same". gen4-accept-probe (STEPS=11) on the same local build: steps 1-8, 10, 11 PASS,
  step 9 FAIL (Lublin nearGroundShare 1, finding 8). evidence/2026-12-20/fix-m90-gen/gen4-accept-local.json.

Not verified: no person, phone or real controller took part; the browser runs are headless Chrome with a scripted mouse
and a drive that sets the craft's velocity. The live site serves published walls for d752c7bd, so the browser walls path
cannot be run there: the negative control of F4 is the review's own runs on a 621ad004 build (same steps, its drive also
wrote the height). The case of a craft inside a wall when the walls arrive (moved out, the box says how far) is proven at
unit level only (F2); no browser step put the drone inside a wall. A 'gaps' answer still takes about 55 s at Lublin x1
(the three open-course searches are different searches and stay); the box shows its steps meanwhile.

For the lead: files changed outside m90-gen's own: apps/fly/src/session/index.ts (takeQueuedHere, WallsArrival),
apps/fly/src/walls.ts (takeQueued, hook.arrival), apps/fly/src/walls-first.ts (WallsWait), apps/fly/src/course/progress.ts
(WALLS_FIRST_MS, ProgressClock `since`), apps/fly/src/course/progress-box.ts (note line), tools/bench/test/walls-first.test.ts
and course-progress.test.ts (source-text checks). No flight model change: the step and the trace hash are untouched
(a6-reference green). Deploy: page only.
S2 files outside the owned ones: packages/tracks/src/plan.ts (planCourse, one condition on the routeOverScan call:
`!gaps`, with its comment; nothing of gen5-lublin's height or band logic), tools/bench/scripts/fix-m90-gen-accept.mjs (new
probe), evidence/2026-12-20/fix-m90-gen/ (JSON), evidence/gen-quality/ledger.jsonl (+2 lines).
Live check after the deploy: m90-gen-accept as before (needs no change). fix-m90-gen-accept needs a scan without published
walls: run it on a local release build only (not added to deploy/live-checks.sh).
Finding 7 (not this lane): a course link carries no scene size, so a link of a course made at x2 opens at x1 with other gates.
Finding 8 (not this lane): gen4-accept-probe step 9 (Lublin nearGroundShare) fails here too; the lead names it gen5-lublin's.

## Cost notes

- fix-m90-gen S1: most calls went to reading course.ts, walls.ts and session/index.ts to find the walls path; the cause
  of finding 1 was clear from reading wallsFirst once the review named it. A map of the walls arrival (walls.ts
  ensureWalls takeQueued -> session) in docs/agent-map.md would save about five reads.
- S1: most replies went to tracing the pause, Esc and walls-wait paths in course.ts; a map of course.ts's job life
  (press, walls, resize, worker, show/fail) in docs/agent-map.md would save about ten reads.
- S2: the most turns went to waiting on the 72 deadline-bound plans (and one stray run of fix-gen4's 12 Lublin plans);
  bash's `node` is v20 (vitest 5 needs v22: prefix PATH with /c/Users/andri/node-v22) and `python` is `py`. Splitting the
  scan test by `-t` into parallel groups from the start would have saved two reruns.
- S3 run 1: the most calls went to finding the probe tooling (the page hook path window.__gsfpv.course, the state indexes,
  neg_control needs `npx.cmd` on Windows) and to fitting the dialog at 844x390; measuring the layout with injected CSS
  against one build (measure.mjs) saved a second build.
- Review: three runs of the reviewer's own probe took most of the time; an Esc test after a course parked the drone cost
  one rerun.
- S3 run 2: most of the wall time went to waiting: the gates vitest (19 min on a machine shared with ~150 node processes)
  ran twice because int4-seams caught a field order. Running the seam tests that grep course.ts (int4-seams) right after
  any course.ts edit, before the full gates, would have saved one 20-minute rerun.
- fix-m90-gen S2: most wall time was waiting (gates vitest twice, about 20 min each: the first run lost int4-car9-seams'
  beforeAll to the 120 s hook limit under load; a longer hookTimeout for that file would save a rerun). The probe's first
  run passed without the drone flying (parked at the spawn, S.hold 49): a 'flown in 1 s' precondition in the probe caught
  it; a shared velocity drive in tools/bench/src would save that rerun for the next lane.
- Review round 2: one release build was lost to bash's Node v20; two probe reruns went to a resume check whose fixed +x
  drive crashed the parked drone into the new walls (asking session.paused would have been enough).
