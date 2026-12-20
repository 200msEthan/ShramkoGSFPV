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
- [ ] S3 points 8-10: dialog row, prefs, Reset, 844x390, browser acceptance, gates, status parts
  - [x] point 8 (ed111764 + this commit): generate-dialog.ts `GapsRow` / `gapsRow` / `typedGaps`, the row 'Distance between
    gates: from [ ] m to [ ] m' under the level line (fields 44 px, Reset only when the pilot's own values are set, the
    corrected line `course.gen.gapsFixed`); request.ts `gapsFloorM` (the level's opening x the craft's diameter + 1 m) and
    `fitGaps`; prefs `course.gaps` (json kind 'gaps', planned, default null = the level's); course.ts pick -> prefs, open
    passes gaps and the craft radius. Test tools/bench/test/m90-gaps-dialog.test.ts 6 passed, NEG OK on 289a80fe.
  - [x] 844x390: with the row the dialog scrolled (scrollHeight 441 in 356; gen4-accept step 10 FAIL on ed111764's build).
    fly.css compact rule (this commit): the dialog takes min(800px, 100vw - 24px), tighter margins: measured 371 in 371, no
    scroll (U:/Temp/gsfpv-train6/m90-gen/measure.mjs with the rule injected). Not yet run in a build.
  - [x] probe tools/bench/scripts/m90-gen-accept.mjs (this commit); gen4-accept-probe step 10 now counts the inputs too.
    Run on ed111764's build, no render: steps 1-5 PASS (Ctrl+Shift+G opens the dialog; Here: the drone did not move while
    the dialog was open nor until the course showed, anchor 0.38 m and gate 1 0.38 m from the pressed place); step 6 FAIL:
    10-20 m asked at d752c7bd x1 (the default craft: the level's own distances read 5-21 m there) laid ONE gate after the
    page's 120 s deadline (link g4.dot743.bc.25.10.3.m2.d10-20).
  - LEFT (exact list for the next run):
    1. step 6: in plan.ts (my regions only: gapScales / GAP_SIZES / the gaps answer) find why 10-20 m inside the level's own
       5-21 m lays 1 gate after 120 s; at least answer 'gaps' (the not-fit box) instead of a course of fewer than 2 gates
       when distances were asked, and keep m90-gaps green (M90_SCANS=1 in 6 `-t` groups) and a6-reference.
    2. rebuild once (`node scripts/build-release.mjs`; walls: the nine release folders + U:/Temp/gsfpv-train6/m87-fit/walls/
       d752c7bd, manifests merged), serve on 7940; gen4-accept-probe: step 10 must PASS (step 9 Lublin nearGroundShare 1 is
       gen5-lublin's regression, FAIL on 289a80fe too per the lead); m90-gen-accept with RENDER=on SHOT=U:/Temp/gsfpv-train6/
       shots/m90-gen.png inside the GPU lock; look at the picture once.
    3. m90-gen-accept against the live site (read only): steps 3-6 must FAIL there (the lane's negative control).
    4. name the live check for deploy/live-checks.sh in For the lead; What the owner does; Claims 5-7; gates.py
       --only typecheck,vitest,architecture,i18n,b18 (add catalog: a setting was added); kill the server; delete dist.

## What the owner does

(S3)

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
