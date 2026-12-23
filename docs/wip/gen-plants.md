# Lane gen-plants (train 6)

The plants rule at the owner's size: a plant tray's course keeps its gates between the leaves for every seed
(underTopShare >= 0.8, gen4-place-audit.ts PLANTS_UNDER_TOP), so the live check gap-gen-accept step 3 never fails by chance.

## Status

- [x] S1 diagnosis: seed sweep 1-200 on origin/main and on 83e5fe76 (tools/bench/src/gen-plants-sweep.ts), table, cause (ff34ec15, 4a8cdee9)
- [x] S2 repair: planCourse keeps underTopShare >= 0.8 at x15 for every seed; vitest of 40 seeds; negative control (d4be6047, 2691a90f, aa5c5869)
- [x] S3 release build, gap-gen-accept 5 of 5, mouse picture, gates (bfe4fa0c; gates typecheck, vitest 911 s,
  architecture, i18n, b18, leaks: all PASS, exit 0, logs U:/Temp/gsfpv-gates-20261220-211028)

Nothing is left. dist deleted after S3.

### S3 result: the release

`node scripts/build-release.mjs` (sha 17979f8e, 2605 files), the nine wall folders of U:/Temp/gsfpv-train3/walls/release
in dist/walls, `node tools/bench/scripts/serve-csp.mjs dist 8600`, then `node tools/bench/scripts/gap-gen-accept.mjs
http://localhost:8600/en <out>` five times in a row (the mouse at 1536x730, device scale 1.25):

| run | verdict | step 3 (micro-greens x15 beginner Here) gates / underTopShare / ms |
|---|---|---|
| 1 | PASS 1-5 | 11 / 1 / 8837 |
| 2 | PASS 1-5 | 12 / 1 / 6816 |
| 3 | PASS 1-5 | 12 / 1 / 12085 |
| 4 | PASS 1-5 | 13 / 1 / 22946 |
| 5 | PASS 1-5 | 13 / 1 / 6200 |

The picture: the probe got an opt-in env SHOT=<png> (the page is drawn, no render=off; step 3 saves one picture), run once
with ONLY=3 under the GPU lock: PASS, 13 gates. U:/Temp/gsfpv-train6/shots/gen-plants.png: a person sees the
black-and-white start gate right in front of the drone, a row of teal gates behind it joined by the brown flight line,
the note "Gates: 13. The start gate is 3 m away: follow the arrow" and the course card "Course 66c1xg - Beginner"; the
scan itself is black (headless Chrome draws the course but not the splats), so the leaves are not in the picture.

### S2 result: the repair

`packages/tracks/src/plan.ts` layByRoute: at the owner's size (transform scale != 1) a plants lap with underTopShare <
PLANTS_UNDER_TOP (new export, 0.8) that passes every other check becomes the spare (the first one only; later
over-the-leaves candidates skip checkTrack) and the search goes on: the next candidate, size, tier, opening, the far
laps. The spare is returned only where layByRoute returned null before (late() and the end), so a course comes wherever
one came. Elsewhere (x1, every other kind) the answer is the same lap as before: the first candidate that holds is
returned unchanged (placementStats is now computed before checkTrack, same value).

Sweep on the repair (`npx tsx src/gen-plants-sweep.ts --seeds 1-200 --level L --spread S`, the page's map, x15; the audit
judges plants only at x15):

| level / spread | below 0.8 or no course (of 200) | plan ms mean / max (6 sweeps in parallel) |
|---|---|---|
| beginner compact | 0 (gates 11 x36, 12 x90, 13 x74) | 1603 / 1932 |
| medium compact | 0 | 688 / 1458 |
| pro compact | 0 | 1230 / 2250 |
| beginner wide | 0 | 4783 / 6229 |
| medium wide | 0 | 2099 / 4661 |
| pro wide | 0 | 2950 / 5148 |

Checks: tools/bench/test/gen-plants-sweep.test.ts (seeds 1-40, about 60 s) passes; negative control by hand (no
neg_control.py on this machine): 8c3d58c8's plan.ts in place, the test FAILS, file restored. a6-reference and
gen5-lublin-city: 13 of 13 pass. gen-quality --set quick: PASS, 0 breaks, exit 0 (ledger +2, aa5c5869).

### S1 result: the seed sweep (Node, the page's request)

`cd tools/bench && npx tsx src/gen-plants-sweep.ts --ref <ref> --seeds 1-200` (ab5efa0e, Scene size x15 around the
parked drone, Beginner, compact, generation ROUTE_GENERATION, forbid 'mass' with the page's map, the pavo20pro drone,
gen-quality's spawn [-2.8, 1.3, 0.1], anchor [-3, 1, 0]). About 1.5 s a plan.

| ref | map | seeds with underTopShare < 0.8 (of 200) | seeds |
|---|---|---|---|
| origin/main 8c3d58c8 | page (flown footprint) | 25 | 6,19,23,38,48,49,52,62,73,79,87,98,110,111,126,129,139,143,165,166,172,178,187,196,199 |
| 83e5fe76 (car 16) | page (flown footprint) | 25 | the same 25 seeds, the same courses |
| origin/main 8c3d58c8 | x1 (gen-quality's cache) | 0 | - (also 0 at sizes 2^3.90, 2^3.91, 2^3.92, the slider's steps by 15) |

Shares on origin/main, page map: 1.0 x173, 0.727 x17, 0.5 x4, 0.923 x2, 0.636 x2, 0.538 x1, 0.417 x1. Seed 6 is the
live failure exactly: 11 gates, 0.727, gates 1-3 (index 0-2) 2.31 m over the leaves' top.

Why: every gate above the top is one of the FIRST gates of a route lap (index 0..2, up to 0..6), level with its
neighbours (climb 0-0.02 m), 2.28-2.34 m over the tile's roofTop: the lap is laid flat at the anchor's height over the
leaves. layByRoute (packages/tracks/src/plan.ts) tries, at each size of the ladder, the zone tiers of routeTiers in
turn (atSize, the loop `for (const { zone, centres, near } of zones)`), and for an anchored request (the mass map)
`routeTiers` gives plants `[0, 2]` (plan.ts:1270, `if (anchored) return [0, 2];`): tier 2 drops the kind rule (zoneAt
`if (tier >= 2) return true;`), so when the largest size holds no lap under the leaves, the lap ABOVE them at that size
wins before tier 0 is tried at a smaller size. Proof: with plants given `[0]` like cityAbove, seeds 6,19,23,38,48,49
lay 11-13 gates at share 1 (experiment, not committed). gen5-lublin did not break it (83e5fe76 fails the same seeds);
the rule came with the anchored route (lane n-route2). Why only on the page: the page builds the mass map over the
FLOWN walls (apps/fly course.ts generate: densityFootprint(ctx.session.collision)): at x15 a 90 m box of 0.7 m cells
over a 6 m tray, where gen-quality's map is the x1 walls' 0.047 m cells; that coarse map leaves tier 0 without the
largest lap on about 1 seed in 8.

## How a pilot uses it

1. He opens the micro-greens scan (ab5efa0e) on the fly page, clicks into the scene and presses key Esc: the pause menu.
2. He drags the menu's Scene size slider to x15.
3. He presses 'Generate a course' in the menu (or key P), picks Beginner and Here, and presses Build.
4. Within about 6-23 s the course comes: 11 to 13 gates, the start gate about 3 m from the drone, the note "Gates: N. The
   start gate is 3 m away: follow the arrow". Every gate stands under the top of the leaves, on every press of Build (each
   press draws a new seed); before this lane about 1 press in 8 laid the first 2-6 gates flat above the leaves.

Every step is the path of gap-gen-accept step 3 (Claims 1 and 2); no person flew it.

## Claims

1. A plants course at x15 keeps its gates under the leaves for every seed: on the micro-greens at x15, seeds 1-200, all
   six level / spread pairs, 0 courses below underTopShare 0.8 and 0 refusals (origin/main 8c3d58c8: 25 of 200 below for
   beginner compact). Command: `cd tools/bench && npx tsx src/gen-plants-sweep.ts --seeds 1-200 --level L --spread S`.
   Last result: 0 of 200 for each pair (S2 table).
2. The released page passes the live check gap-gen-accept 5 of 5: `node tools/bench/scripts/gap-gen-accept.mjs
   http://localhost:8600/en <out>` against the release of 17979f8e. Last result: 5 runs, steps 1-5 PASS each, step 3 share
   1 with 11-13 gates (S3 table).
3. The vitest of 40 seeds fails on the old code and passes on the repair: `npx vitest run
   tools/bench/test/gen-plants-sweep.test.ts`. Last result: PASS (about 60 s); with 8c3d58c8's plan.ts in place it FAILS.
4. Nothing else moved: `npx vitest run tools/bench/test/a6-reference.test.ts tools/bench/test/gen5-lublin-city.test.ts`
   13 of 13 PASS (a6 hash unchanged); gen-quality `--set quick` PASS, 0 breaks, exit 0 (ledger aa5c5869).
5. The repo gates: `gates.py --only typecheck,vitest,architecture,i18n,b18,leaks`. Last result: all six PASS, exit 0.

## Not verified

- No person, phone or real controller took part; every run is headless Chrome or Node.
- The picture shows the gates and the line but not the leaves (headless Chrome does not draw the splats), so "between the
  leaves" in the picture is read from the plan's numbers (underTopShare 1), not seen.
- The live site was not run as the negative control: it fails only on about 1 press in 8 (a random seed), so a few live
  runs prove nothing; the seeded sweep and the vitest on 8c3d58c8 are the negative control instead.
- Plants at other owner's sizes than x15 were not swept on the page's map (the audit judges plants only at x15); at x1 the
  answer is the same lap as before by construction (the spare path runs only at scale != 1).
- neg_control.py is missing on this machine; the negative control was done by hand (S2).

## For the lead

- Files changed: packages/tracks/src/plan.ts (layByRoute: the over-the-leaves spare, export PLANTS_UNDER_TOP);
  tools/bench/src/gen-plants-sweep.ts (new); tools/bench/test/gen-plants-sweep.test.ts (new, about 60 s);
  tools/bench/scripts/gap-gen-accept.mjs (opt-in env SHOT only, defaults unchanged); evidence/gen-quality/ledger.jsonl (+2).
- Deploy: page only (the fly app bundle). No API files, rooms, nginx or sound package.
- Live checks after deploy: gap-gen-asked-course (gap-gen-accept.mjs against the live /en), several runs; step 3 must
  hold share >= 0.8 every time.
- Cost: a plants Build at x15 that used to stop at an over-the-leaves lap now searches on; on the sweep plan time is
  0.6-4.8 s mean (wide up to 6.2 s with 6 sweeps in parallel); on the page step 3 took 6-23 s.

## Review

Independent check (did not write this lane), code at 40e782b7, origin/main f8982917 (tracks identical to 8c3d58c8).
Verdict: SHIP, with three minor findings. Every result below is from the reviewer's own runs.

1. Seed sweep 201-400 (gen-plants-sweep.ts, the page's map), head against 8c3d58c8. Below 0.8 at x15: beginner
   compact 0 (main 16), beginner wide 0 (main 16), medium compact 0 (main 9), medium wide 0 (main 9), pro compact 0 (0),
   pro wide 0 (0). At x8 beginner compact: 0 (main 200 of 200). 0 refusals and 0 new refusals in every pair. Gate counts
   stay inside the route rule (route.ts: beginner 11-13, medium 8-12 or open 6-8, pro 12-20). Seeds where main was
   already good got the same course on head.
2. neg_control.py --ref origin/main --files packages/tracks/src/plan.ts -- vitest gen-plants-sweep.test.ts: NEG OK.
   On head: PASS.
3. a6-reference, gen5-lublin-city and gen-plants-sweep: 14 of 14 PASS. gen-quality --set quick --no-ledger: PASS,
   0 breaks.
4. build-release 40e782b7, served on 8620: gap-gen-accept 3 of 3 PASS (step 3: 13, 12 and 12 gates, share 1). One
   drawn ONLY=3 SHOT run: PASS, 13 gates. The picture shows the start gate, the teal gates, the flight line and
   "Gates: 13".
5. gates.py typecheck, vitest, architecture, i18n, b18: all PASS, exit 0. The packages/sonic-fpv gitlink is 9ac7876d
   on both head and origin/main.

Minor findings:
- plan.ts:1388 turns the rule on at every size other than 1, including sizes where no gate fits under the leaves.
  At x4 the share is 0 for 200 of 200 seeds on both refs and the course is the same, but each plan takes 4.7 s
  instead of 2.1 s while it searches for a leafy lap.
- PLANTS_UNDER_TOP is defined three times: plan.ts:930, gen4-place-audit.ts:36 and gen-plants-sweep.ts:29. The
  audit and the sweep could import the tracks export.
- gen-plants-sweep.test.ts:19-21 skips when the local voxels or maps are missing, so CI does not guard this
  regression. Only local runs do.

## Cost notes
- Review: about 25 tool calls. Most of the wall time was the 16 sweeps running in parallel (wide about 25 min) and the full vitest in the gates (15 min). Running both in the background while the build and probes ran kept the reply count low.
- S1: most replies went to finding why the Node sweep did not fail (the page builds the mass map over the flown walls, not the x1 cache); reading apps/fly course.ts generate() first would have saved about 10.
- S2: about 30 tool calls; the 6 sweeps in parallel (wide about 1 h) were the wall time; neg_control.py is missing, done by hand.
- S3: about 20 tool calls; the wall time was the 5 probe runs (7 min) and the full vitest in the gates (15 min, over the 10 min tool limit); a SHOT env on the existing probe saved writing a new one.
