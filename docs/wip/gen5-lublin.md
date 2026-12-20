# gen5-lublin: the 'city above' course on Lublin (train 6, car 13)

The live check gen4-generate-dialog (tools/bench/scripts/gen4-accept-probe.mjs) fails its step 9 on release 289a80fe:
"9 Lublin: underGround 0, nearGroundShare <= 0.2 FAIL", stats kind cityAbove, 11-12 gates, nearGroundShare 1, openingM
0.77. It passed on ship-car7 (release merge 737cbf3e, 2026-11-28): 14 gates, nearGroundShare 0, openingM 0.922.
Branch gen5-lublin from origin/main 14335156 (289a80fe plus lead notes; no generator change after 289a80fe).

## Status

- [x] S1 find the cause (reproduction without a browser, bisect or proof that the input changed), written below
      (e51b049e tools, this commit the cause)
- [x] S2 repair; unit test (12 seeds, nearGroundShare <= 0.2, underGround 0) with a negative control on 289a80fe;
      gen-quality per its reference; a6 hash holds
  - [x] repair (plan.ts routeTiers, routeTakesTiny) + test tools/bench/test/gen5-lublin-city.test.ts 12/12 on head
  - [x] negative control: 289a80fe's plan.ts (the only differing tracks file) fails 12 of 12 (nearGroundShare 1,
        scale 0.142-0.167, openings 0.614-0.768); head 12 of 12 pass
  - [x] gen-quality quick PASS (ledger +2, committed; no city scan in the quick set); a6-reference 1 passed;
        plan, route-shrink, route-tiny, scan tests 47 passed
  - [x] gen-quality full on head (ledger +6, set.json + scan of the week b11e45d1): FAIL 28 breaks, U:/Temp/gsfpv-train6/
        gen5-lublin/gq-full.log. 2f1ddf5f 9 breaks, all gate1ToAnchorM 31-37 m at the 'good' and 'add' anchors: the
        same 9 as the 337e64e4 full row (2026-12-04, medGate1ToGoodM 36.9, medGate1ToAddM 33.11, unchanged now); its
        spawn courses are route laps at y 18, scale 0.232. Others: 70b50d42 16 (15 at 337e64e4), 39e63ce9 1, 887f27aa 2
  - [x] the same full set on ref:289a80fe --no-ledger (U:/Temp/gsfpv-train6/gen5-lublin/gq-full-ref.log, out gq-ref):
        26 breaks; head's 28 = the same 26 + 887f27aa beginner compact add 'seconds' (its 36 courses identical to ref's:
        time only, head's run shared the CPU with a vitest run) + 70b50d42 pro compact poor 'level.lap' (a walk at 102.8
        s vs 88.1 s; a street scan, where routeTiers/routeTakesTiny return the old values). 70b50d42 re-run alone on head
        (gq-70b): 36 of 36 courses identical to ref's, the level.lap break gone (a 'seconds' one instead). So the repair
        changes courses on the city scan only; Lublin's breaks are unchanged (9 = 9). No threshold or expectation touched.
- S2 done.
- [ ] S3 release build served locally: gen4-accept-probe 3 runs in a row all PASS; mouse 1536x730 picture; gates;
      gen-quality quick
  - [x] release build of 336b668c (`node scripts/build-release.mjs`, sha256 96748de8), walls of
        U:/Temp/gsfpv-train3/walls/release in dist/walls, serve-csp.mjs on 7901 (killed after)
  - [x] gen4-accept-probe.mjs http://localhost:7901/en, render off, 3 runs in a row: rc 0, steps 1-11 PASS, errors 0
        (U:/Temp/gsfpv-train6/gen5-lublin/probe1-3.json). Step 9 Lublin: cityAbove, gates 12/12/11, underGround 0,
        nearGroundShare 0, openingM 1.536 (live 289a80fe: nearGroundShare 1, openingM 0.77; ship-car7: 0, 0.922).
        underTopShare 1 and goodShare 0 are as on ship-car7's passing run (not new).
  - [x] drawn run (GPU lock), the same probe with Lublin as its scene, STEPS=6: the mouse path at 1536x730@1.25
        (pointer lock, Escape, menu, dialog, Beginner, Here, Build) PASS 1-6; 13 gates, nearGroundShare 0, openingM
        1.536. Picture U:/Temp/gsfpv-train6/shots/gen5-lublin.png, looked at once: rings above the drone, the line
        climbing from it, 'start gate 5 m away'; the scan is soft at the spawn, so roofs are not readable in the
        picture (the heights are the stats' and S2's: gates at y 18, 4.3 m over the drone).
  - [ ] gates typecheck,vitest,architecture,i18n,b18: run once on 336b668c (U:/Temp/gsfpv-gates-20261220-124358),
        exit 1: typecheck, architecture, i18n PASS; b18 FAIL and vitest FAIL:
        - b18: 'outside' docs/wip/in-direction-spec.md, in-keys-plan.md, sonic-beacon-plan.md, sonic-keys-plan.md, all
          on 289a80fe and not touched by this lane: main's failure (for the lead).
        - vitest: 6 files 'spawn python ENOENT' (this shell has no `python` on PATH; put
          /c/Users/andri/AppData/Local/Programs/Python/Python311 first and run gates.py with `py`), and ONE REAL
          REGRESSION: int4-car11-seams.test.ts 'pro: every leg clicked at its route's middle', 'leg 6: expected
          [wrong-way] to deeply equal []'. 289a80fe's plan.ts swapped in: 11 of 11 pass. See "S3 finding" below.
          BLOCKED on the lead's decision (For the lead, first item).
  - [x] gen-quality --set quick: not re-run; it passed in S2 (c2cf3ba3) and plan.ts has not changed since a01cad3d.

  - [x] seam repaired (run 2 of S3; no lead decision had come, and the Save side is packages/tracks/src, this lane's):
        autofix.ts routeForgives: a route course's 'wrong-way' in courseWarnings (the Save list) and fixAll stands only
        where the route's leg into the gate is not flyable, the rule wallsCheck already holds Add to (editor.ts
        routeAccepted). FixWalls takes the craft (craftRadiusM); course.ts fixWalls passes craftOf(), the seam test
        CRAFT. int4-car11-seams 11 of 11; pro seed sweep 1-8 all PASS (seam-fix-<s>.log; before: 289a80fe 4 of 8 fail,
        old head 8 of 8 fail); negative control HEAD~'s autofix.ts: leg 6 wrong-way, 1 failed (seam-neg.log); the 7
        test files of courseWarnings/fixAll/routeAccepted 63 passed; typecheck PASS. The generator does not use
        autofix (courses unchanged).

  - [x] gates on ef7eae4e with python on PATH (U:/Temp/gsfpv-gates-20261220-131327): typecheck, vitest (926 s, the
        whole suite), architecture, i18n PASS; b18 FAIL only on the four docs/wip plans of main (in-direction-spec,
        in-keys-plan, sonic-beacon-plan, sonic-keys-plan; on 289a80fe and origin/main, not this lane's): exit 1 for that.
  - [x] gen-quality --set quick on ef7eae4e: PASS, head breaks 0, ledger +2 (committed).

  - [x] release build of 66e087c0 (sha256 be8d5a43), walls of U:/Temp/gsfpv-train3/walls/release in dist/walls,
        serve-csp.mjs on 7901 (killed after); gen4-accept-probe 3 runs in a row: rc 0, 11 of 11 PASS, errors [] each
        (U:/Temp/gsfpv-train6/gen5-lublin/probe2-1..3.json). Step 9: cityAbove, gates 11/11/13, underGround 0,
        nearGroundShare 0, openingM 1.536.
  - [x] mouse picture: kept from 336b668c (U:/Temp/gsfpv-train6/shots/gen5-lublin.png); since then plan.ts and the
        dialog are unchanged (only autofix and course.ts fixWalls, the Save list), and the probe's Lublin stats match.
- S3 done.

### S3 finding: the repair exposes an editor seam on city route courses

int4-car11-seams.test.ts lays a Pro course on the synthetic cityFromAbove world (seed 4242, anchor [27,3,-27]) and
asserts that every gate the editor's Add accepts in a route leg's middle (placeCandidates, placeWarnings, addClear on
a 3-gate slice of the course, check-core.ts:69) gets no Save warning from the whole course (courseWarnings).
- 289a80fe's course for that seed sits on the street: nearGroundShare 1, gates at y 3.4, scale 1, goodShare 0.62 (the
  Lublin fault on the synthetic city too). Head's: nearGroundShare 0, gates at y 6.6-7.1, scale 0.85, goodShare 0.77
  (`cd tools/bench && npx tsx scripts/gen5-lublin-seam.ts pro`; out U:/Temp/gsfpv-train6/gen5-lublin/seam-head.json,
  seam-ref.json). Its leg 6 is a 2.6 m hairpin ((23.21,20.66) to (20.6,20.66), between two runs along z); the gate Add
  puts in its middle passes addClear's slice check but the whole course calls it wrong-way.
- The seam was broken before this lane: the same test, seed set from an env var (temporary copy, deleted), on
  289a80fe's plan.ts fails 4 of 8 seeds (2, 3, 6, 8; legs 1, 6, 10, 6; all 'wrong-way'); on head 8 of 8 (logs
  seam-ref-<s>.log, seam-head-<s>.log). Seed 4242 only happened to pass on main. The repair makes every city route
  course compact rooftop laps with hairpins, so Add there now hits the seam almost always.
- Likely place (not proven): addTry checks a 3-gate slice (laps 1) whose flown line goes straight through the fresh
  gate, while the whole route course's line (editor.ts:94-104, gate-direction kept only where the flown line misses the
  gate) bends round the hairpin and misses it.

## Progress

S1 tools: tools/bench/scripts/gen5-lublin-repro.ts (Node: the dialog's request on Lublin through planCourse, stats a
seed) and tools/bench/scripts/gen5-lublin-dump.mjs (read-only page probe: the worker's 'generate' message, the request,
the plan's stats and the gate places of step 9).

### S1 result: the cause

The generator changed, not the input. Proofs:
- Input the same: the live walls of 2f1ddf5f v1 are byte-identical to U:/Temp/gsfpv-train3/walls/release (sha256 db40344f
  of scene.voxel.bin); the page's walls in memory hash the same as Node's (fnv nodes 1fbad9e8, leaf 6172b8ba); the page's
  mass map is the same as gen-quality's (hash 2:16cb519e, LOD 7, 2023068 splats); the worker's 'generate' message the
  live page sends (captured by gen5-lublin-dump.mjs) is the request Node builds: beginner, compact, generation 4, anchor
  [92,14,-104], forbid mass, spawn [92.35,13.7,-104.01], craftR 0.0768, elements true, Scene size x1.
- Reproduced in Node: `cd tools/bench && npx tsx scripts/gen5-lublin-repro.ts --seeds 4` on 289a80fe's generator: bad 4
  of 4 (nearGroundShare 1, a lap '6.bc.v0'/'v2' at scale 0.142-0.167, openings 0.61-0.77 m, every gate at y 14.8, 1.1 m
  over the drone, gates under 1 m apart round the spawn). The live page lays the same (13 gates, y 14.8, '6.bc.v0').
  The page's own worker bundle run in Node (gen5-lublin-bundle.ts) lays the same as the page.
- The same scan with `--generation 2` (the walk, what the page asked on ship-car7): bad 0 of 4, gates at y 17.2-18.
- The commit: the page asks the level route since 5ad01d53 (n-route2 S3, 'the page asks for the level route', generation
  3), merged into main by 97133eac (int4 car 10, 2026-12-03). `sh tools/bench/scripts/gen5-lublin-at.sh 79349d0a none 4`
  (its first parent, the page asked no generation): bad 0 of 4; `... 97133eac 3 4`: bad 4 of 4. Every release after
  ship-car7 (737cbf3e) carries it; the live check was not run between.
- The mechanism (packages/tracks/src/plan.ts): layByRoute tries, per opening (largest first, then the laps under
  TINY_SCALE) and per size, the zone tiers `anchored ? [0, 2] : ...`; zoneAt drops the scan kind's rule at tier >= 2
  (`if (tier >= 2) return true`, before the `cityAbove: p[1] >= g + CITY_LOW_M * u` case). On Lublin no lap of a normal
  size grows from the cells by the pilot over the roofs, so the anchored 'near' pass takes tier 2's tiny lap on the street
  by the drone before any tier-0 course: the route returns it and the walk (which keeps the kind rule: its strict-kind
  passes try tier 2 only when tier 0 laid nothing at all, plan.ts 'strictKind') never runs.
- A wrong turn on the way, kept for the next reader: gen5-lublin-repro.ts first passed the map through
  JSON.stringify of a Float64Array (an object, not an array), so Node planned without a usable map and laid the walk;
  the map is now passed as it is.

S2 plan: the route keeps the city kind's rule: for a cityAbove scan layByRoute tries only the tiers that keep it (no
tier >= 2); with no route lap there the open course and the walk run as now, and the walk's own strict-kind fallback
(tier 2 only when tier 0 lays nothing) stays the one place the rule is ever dropped. One named rule (routeTiers) for
both the anchored and the old-link lists. Rooms and plants have the same gap (tier 2 drops 'under the ceiling' and
'under the leaves'); not changed without a finding (beginner rooms would get the walk's sharp turns): for the lead.

### S2 repair

Two named rules in packages/tracks/src/plan.ts, both for a cityAbove scan only:
- routeTiers: the route keeps the kind rule (anchored [0], old link [0, 1]; other kinds unchanged). Alone it was not
  enough: the tier-0 near pass then took a lap under TINY_SCALE (scale 0.063, openings 0.768 m, legs 0.35-0.7 m, gate 1
  0.3 m from the pilot; nearGroundShare 0 but no flyable course), because the anchored near passes of every opening,
  tiny ones included, run before the far laps.
- routeTakesTiny: a city scan takes no lap under TINY_SCALE (the tiny ladder is for a scan too small for the level's
  lap, route-tiny.test.ts). Result, `GEN5_LOG=... npx vitest run tools/bench/test/gen5-lublin-city.test.ts`: 12 of 12,
  route laps at scale 0.197-0.272, openings 1.536 m, gates at y 18 (4.3 m over the drone), legs 1.35-3.0 m (seeds
  1-3), 7-12 s a seed, nearGroundShare 0, underGround 0. ship-car7's walk: openings 0.922, legs 2.4-10 m.
- Tests need Node 22 (`$HOME/node-v22` first in PATH; the shell's Node 20.10 cannot start vitest 5).

## What the owner does

## Claims

## Not verified

- That the S3 seam's wrong-way refuses Save in the app: read from warn.ts:13 and saveVerdict, not clicked in a page.
- The mouse picture was not re-taken on 66e087c0 (see S3); the Save dialog on a route course was not clicked in a page:
  routeForgives is held by int4-car11-seams and the autofix/save tests only.
- b18 exit 0: it fails on main's four docs/wip plans, so the gate set exits 1 until main fixes them.

- The lane's negative control against the LIVE site for S3 was not re-run: the two live logs of the task (ship-car15,
  train6 live-r2) already show step 9 FAIL on 289a80fe with the same probe, and S2's unit test fails 12 of 12 on
  289a80fe's plan.ts.
- 'Above the roofs' in the picture: not readable (soft scan at the spawn); held by the stats (nearGroundShare 0) only.

## For the lead

- DONE without a decision (S3 run 2; read the repair under Status): the seam was on the Save side (autofix
  courseWarnings had no route rule), in packages/tracks/src, so option (a) was in this lane's ownership after all; the
  one app line is course.ts fixWalls passing the craft. Kept for the record: the generator repair fixes Lublin and the synthetic city, but int4-car11-seams.test.ts
  (pro) now fails: the editor's Add accepts a gate in a route hairpin's middle that the Save warnings call wrong-way.
  The seam fails on 289a80fe too (4 of 8 other seeds), so the defect is in the editor's Add/Save seam
  (apps/fly/src/course/editor: addTry/addClear check a 3-gate slice, not the whole course's flown line), outside
  this lane's ownership. Options: (a) widen this lane to repair that seam (Add's check sees the whole course's line
  near the fresh gate) and keep the test as it is; (b) give the seam to its own lane (n-save owners) and let this lane
  merge with int4-car11-seams pro known-failing until then; (c) not recommended: change the test's seed, which hides a
  defect that refuses Save in the app. My recommendation: (a), the slice check is the likely place (S3 finding above).

- The route's other strict kinds (room, plants) still drop their kind rule at tier 2, and the anchored near passes still
  try laps under TINY_SCALE before any far lap for every kind but cityAbove; not changed without a finding.
- Lublin's route laps now are compact (scale 0.197-0.272, legs 1.35-3 m with 1.536 m gates): the route's own design,
  tighter than ship-car7's walk (legs 2.4-10 m).
- gen-quality full fails on main too (289a80fe: 26 breaks, 70b50d42 15, 2f1ddf5f 9, 887f27aa 1, 39e63ce9 1).
- neg_control.py is not in the skill's scripts folder (only gates.py, leakscan.py, train_cost.py); the control ran by hand.

## Review

Independent check of head 12c8ab66 (2026-12-20). Verdict SHIP with minors. Full text: U:/Temp/gsfpv-train4/reviews/gen5-lublin.md.
Logs: U:/Temp/gsfpv-train6/r-gen5-lublin.
- Cause: the repro on archive copies of packages/tracks/src, 4 seeds: 79349d0a (no generation) bad 0; 97133eac (gen 3)
  bad 4; 289a80fe bad 4; head bad 0 (nearGroundShare 0, gates y 17.2-18, openings 1.536).
- Release build of 12c8ab66 served on 7921: gen4-accept-probe twice in a row 11 of 11 PASS, errors 0; drawn mouse run on
  Lublin (1536x730@1.25, STEPS=6) 6 of 6 PASS, 11 gates.
- Negative controls: the city test fails 12 of 12 on 289a80fe's tracks src; int4-car11-seams fails leg 6 with the old
  autofix.ts; head 24 of 24 (city, seams, a6-reference).
- gen-quality quick PASS (head breaks 0). Gates: typecheck, vitest, architecture, i18n PASS. b18 FAIL only on the four
  docs/wip plans of 2c38ba59, which are identical on origin/main: main's failure. The sonic-fpv gitlink equals origin/main's.
- Minors: the routeTakesTiny comment (plan.ts:1273) says the walk runs, but the route lays a lap at scale 0.197-0.272; the
  Beginner lap is compact (legs 1.07-3.03 m); fixAll's routeForgives is computed once (autofix.ts:387); Claims and What
  the owner does are empty.

## Cost notes

- S1 (about 75 calls, over the stage size): most went to "Node lays a good course, the page a bad one with the same
  inputs" (walls hash, map hash, worker message, a local build, the bundle in Node), all caused by my own repro passing
  the map through JSON.stringify. Cheaper: start from gen-quality's own child code path (or print the hash of the
  density object actually passed, not of the cached file) before suspecting the page.
- S2 (about 35 calls): the full gen-quality runs (3 x 13+ min) and attributing 2 extra breaks to timing. Cheaper: never
  run tests while gen-quality runs (its seconds/level breaks are CPU-bound), and run head and ref in one --versions run.
- S3 (about 35 calls): the build and the probes were cheap (4 runs, all green the first time); the turns went to a
  regression S2 missed because S2 ran only the plan/route/scan tests, not the full vitest, and to proving it is an
  older editor seam (seed sweep on ref and head). Cheaper: run the full vitest (python on PATH) at the end of every
  generator repair stage, before claiming the stage done; a 14-minute run then saves a stage.
- S3 run 2 (about 30 calls): reading the seam through the call chain (test -> check-core addClear -> editor.ts
  routeAccepted -> autofix courseWarnings) showed the Save side had no route rule and sat in this lane's package;
  run 1 had stopped for a decision that one grep for courseWarnings's wrong-way would have made unnecessary. Cheaper:
  before writing "outside ownership", grep where both sides of a mismatch compute the code (here 'wrong-way').
- Review (about 25 calls): most of the time was waiting on the full vitest inside gates.py (925 s) and on the build. One
  call was lost to a wrong probe path (scripts/ instead of tools/bench/scripts/). Cheaper: write each script's full path in
  the review prompt.
