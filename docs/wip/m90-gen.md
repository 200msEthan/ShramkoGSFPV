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
2. Chooses the level and Here, presses Build. The progress line shows; the drone still waits at the same place. The
   course appears round that place, gate 1 by the drone. Esc during the making cancels it and the flight goes on.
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

## Not verified

- No browser run yet for S1 or S2 (S3 runs the mouse acceptance). No person, phone or real controller took part.
- S2 finding, not fixed: with the pilot's 8-20 m the path-first loops often do not fit and the walk lays a short course
  (Lublin spawn 2-4 gates; d752c7bd medium/pro three 1-gate courses). The walk's "never a refusal" keeps a short course;
  a 1-gate course does not exercise the distances at all. Whether such a course should answer 'gaps' is the lead's call.
- A plan with distances that ends in 'gaps' or 'not-here' often runs to the page's 120 s deadline (Lublin 15-40: every
  one about 120 s); the pilot waits that long for the box.
- The dialog does not yet send distances (S3 point 8); only a link with '.d<min>-<max>' or a test asks for them today.
- Add here with distances: only the part laid now is held to them (its gaps to the kept gates are not).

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
set.course.gaps in en es pl ru. No plan.ts region touched in S3.
The scan part of m90-gaps.test.ts is opt-in (M90_SCANS=1: 72 plans, about 25 min in 6 parallel `-t` groups), so the
gates' vitest run is not held by it.

## Cost notes

- S1: most replies went to tracing the pause, Esc and walls-wait paths in course.ts; a map of course.ts's job life
  (press, walls, resize, worker, show/fail) in docs/agent-map.md would save about ten reads.
- S2: the most turns went to waiting on the 72 deadline-bound plans (and one stray run of fix-gen4's 12 Lublin plans);
  bash's `node` is v20 (vitest 5 needs v22: prefix PATH with /c/Users/andri/node-v22) and `python` is `py`. Splitting the
  scan test by `-t` into parallel groups from the start would have saved two reruns.
- S3 run 1: the most calls went to finding the probe tooling (the page hook path window.__gsfpv.course, the state indexes,
  neg_control needs `npx.cmd` on Windows) and to fitting the dialog at 844x390; measuring the layout with injected CSS
  against one build (measure.mjs) saved a second build.
