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

## For the lead

- The route's other strict kinds (room, plants) still drop their kind rule at tier 2, and the anchored near passes still
  try laps under TINY_SCALE before any far lap for every kind but cityAbove; not changed without a finding.
- Lublin's route laps now are compact (scale 0.197-0.272, legs 1.35-3 m with 1.536 m gates): the route's own design,
  tighter than ship-car7's walk (legs 2.4-10 m).
- gen-quality full fails on main too (289a80fe: 26 breaks, 70b50d42 15, 2f1ddf5f 9, 887f27aa 1, 39e63ce9 1).
- neg_control.py is not in the skill's scripts folder (only gates.py, leakscan.py, train_cost.py); the control ran by hand.

## Cost notes

- S1 (about 75 calls, over the stage size): most went to "Node lays a good course, the page a bad one with the same
  inputs" (walls hash, map hash, worker message, a local build, the bundle in Node), all caused by my own repro passing
  the map through JSON.stringify. Cheaper: start from gen-quality's own child code path (or print the hash of the
  density object actually passed, not of the cached file) before suspecting the page.
- S2 (about 35 calls): the full gen-quality runs (3 x 13+ min) and attributing 2 extra breaks to timing. Cheaper: never
  run tests while gen-quality runs (its seconds/level breaks are CPU-bound), and run head and ref in one --versions run.
