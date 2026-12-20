# Lane gen-plants (train 6)

The plants rule at the owner's size: a plant tray's course keeps its gates between the leaves for every seed
(underTopShare >= 0.8, gen4-place-audit.ts PLANTS_UNDER_TOP), so the live check gap-gen-accept step 3 never fails by chance.

## Status

- [x] S1 diagnosis: seed sweep 1-200 on origin/main and on 83e5fe76 (tools/bench/src/gen-plants-sweep.ts), table, cause (ff34ec15, 4a8cdee9)
- [x] S2 repair: planCourse keeps underTopShare >= 0.8 at x15 for every seed; vitest of 40 seeds; negative control (d4be6047, 2691a90f, aa5c5869)
- [ ] S3 release build, gap-gen-accept 5 of 5, mouse picture, gates

Left in S3: `gates.py --only typecheck,vitest,architecture,i18n,b18` exit 0 (Node 22 first on PATH), then this box.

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

(written in S3)

## Claims

(written as stages finish)

## Not verified

(written in S3)

## For the lead

(written in S3)

## Cost notes
- S1: most replies went to finding why the Node sweep did not fail (the page builds the mass map over the flown walls, not the x1 cache); reading apps/fly course.ts generate() first would have saved about 10.
- S2: about 30 tool calls; the 6 sweeps in parallel (wide about 1 h) were the wall time; neg_control.py is missing, done by hand.
