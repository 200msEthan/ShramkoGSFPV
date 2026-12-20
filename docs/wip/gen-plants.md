# Lane gen-plants (train 6)

The plants rule at the owner's size: a plant tray's course keeps its gates between the leaves for every seed
(underTopShare >= 0.8, gen4-place-audit.ts PLANTS_UNDER_TOP), so the live check gap-gen-accept step 3 never fails by chance.

## Status

- [x] S1 diagnosis: seed sweep 1-200 on origin/main and on 83e5fe76 (tools/bench/src/gen-plants-sweep.ts), table, cause (ff34ec15, 4a8cdee9)
- [ ] S2 repair: planCourse keeps underTopShare >= 0.8 at x15 for every seed; vitest of 40 seeds; negative control
- [ ] S3 release build, gap-gen-accept 5 of 5, mouse picture, gates

Left after S1: S2 (repair in plan.ts layByRoute / routeTiers, the sweep 0 of 200 at x15 for every level and spread the
audit judges, the Lublin test and the a6 hash unchanged, gen-quality quick exit 0, vitest of 40 seeds failing on
origin/main, neg_control), then S3.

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
