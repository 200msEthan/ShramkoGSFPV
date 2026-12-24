# c27-gate: a gate "on a forbidden tile" in the live check n-route2-accept (2026-12-24)

Branch lane/c27-gate from 5cc3bf18. Work folder U:/Temp/gsfpv-c27-gate. The generator (packages/, apps/) is not changed.

## The fault
Step 5 (poorEdge) of n-route2-accept went red once on the live site: eb5f51dc, the drone in its dark field, a fitted course of
11 gates, `offMap 1, minRank 0`. The seed was not recorded.

## The cause: the check, not the generator
1. The generator asks the map at the gate's own place, not only at the analysis tile's centre: plan.ts `keptOff` (line 222) reads
   `massAt` of the point against the median, and grow.ts asks that zone for every gate (`firstPlaces` line 189, `stands` line 252).
   Nothing moves a gate after it: `prove` (`r3`, line 281) only writes the place in whole millimetres.
2. The check rounded every gate to a centimetre when it read the page (n-route2-accept.mjs line 103 on 5cc3bf18, and
   w1-forbid-accept.mjs line 90) and asked the maps with that. The maps' cells are 3 m wide and the dark field is so thin that one
   splat makes a cell allowed (the median is 254, one opaque splat is 255) and its neighbour has none. A gate up to 5 mm from
   the side of its cell was read in the neighbour: map 0, rank 0, as in the red run.
Both guesses of the brief are refuted: over 4000 seeds the only gates whose own place is on a forbidden cell are 4, each within
half a millimetre of the side (the file's rounding, `r3`).

A red run whose address was kept shows it: before-26, 887f27aa, step 2, `g5.v1s637.bc.0.2.0.m2.d5-21.c5`, offMap 1. Laid again
here, gate 5 stands at x 4.696, z -31.572, 1.7 mm from the side: map 1.11 medians, rank 0.53. To a centimetre: map 0.58, refused.

## The repair
- `tools/bench/src/forbid-judge.mjs` (+ `.d.mts`): the two maps' judge, one for both checks (each had its own copy). It asks the exact
  place, and takes a gate up to 1 mm over a side as this side's (the file's millimetres).
- `n-route2-accept.mjs`, `w1-forbid-accept.mjs`: READ gives the places as the course has them; `digest()` rounds to a centimetre
  as before (the same course or another). n-route2-accept writes `refused` (gate, place, both maps' values) in steps 2, 3 and 5 and the
  course's address in step 5, so the next red run can be laid again.
- `tools/bench/scripts/c27-gate-forbid.ts`: the measurement below, over seeds or named addresses.

## Numbers (real walls and maps, Node; a course counts when the way of reading refuses one of its gates)
`cm`: the check before. `exact`: the place in the file. `check`: the check now.

| scan, place, level | generation, seeds | cm | exact | check |
|---|---|---|---|---|
| eb5f51dc, the dark field, beginner | 5 (the grown part), 4000 | 76 | 4 | 0 |
| the same, the whole press at a quarter of this computer's speed | 5, 60 | 2 | 0 | 0 |
| the same, medium / pro | 5, 300 / 300 | 1 / 3 | 0 / 0 | 0 / 0 |
| the same, planCourse | 4, 44 | 0 | 0 | 0 |
| eb5f51dc, spawn, beginner | 5, 300 | 0 | 0 | 0 |
| 887f27aa, spawn / poor place | 5, 256 / 56 | 4 / 0 | 1 / 0 | 1 / 0 |
| 39e63ce9, spawn / poor place | 5, 16 / 16 | 0 / 0 | 0 / 0 | 0 / 0 |
| 70b50d42, spawn / poor place | 5, 66 / 66 | 0 / 0 | 0 / 0 | 0 / 0 |
| 7a475d38, spawn / poor place | 5, 26 / 26 | 1 / 2 | 1 / 2 | 1 / 2 |
| 2f1ddf5f, spawn / poor place | 5, 66 / 66 | 0 / 0 | 0 / 0 | 0 / 0 |
| control: eb5f51dc, the dark field, laid without the map | 5, 300 | 300 | 300 | 300 |

- Which gate: of the 78 gates `cm` refuses at the field 31 are gate 4, 8 gate 5, 31 gates 8 to 11, 8 the others; never gate 1 or 2. 52
  of them are read at rank 0, as in the red run.
- Generation 4 has the same exposure a gate (its 44 courses have 5.7 gates each, so 0 of 44 says no more than that).
- The control: the same 1837 gates are refused in all three ways, so the check lost nothing.
- Not judged, as in the check: courses the last resort laid without the map ('.n'), 5 of 256 at the 887f27aa spawn, 2 of 16 at 39e63ce9's
  poor place, 3 of 26 at the 7a475d38 spawn. No course within 13 s of the grown part alone: 5, 1 and 7 there (4 more at 7a475d38's poor
  place); a press has the planner's part and more time beside it.
- Gates laid and seconds a course: the generator is the same, so there is no before and after (10.5 gates, 0.29 s at the field).

## Existing links
Nothing under packages/ or apps/ changed, so every address lays what it laid. 200 of 200 fitted courses at the field laid again from
their own g5 address give the same gates.

## Test
`tools/bench/test/c27-gate-forbid.test.ts` (5 tests, 7.2 s with its imports). NEG OK on 5cc3bf18's two checks: "expected
[ -423.4, -19.83, 187.92 ] to deeply equal [ -423.404, -19.829, 187.922 ]", both checks.

Gates on b53400ce: typecheck, architecture, i18n, b18 PASS (`gates.py --only`, in the lane box). No other test imports what changed.

## Another refusal, left as it is
On scans whose two maps have different cells (887f27aa 1.29 and 1.65 m, 7a475d38 1.27 and 1.62 m; on eb5f51dc both 3 m from the same
corner) the judge can call a place poor that the generator's map allows: 1 of 256 fitted courses at the 887f27aa spawn (map 3.85
medians, rank 0.13), 3 of 52 on 7a475d38, all 5 gates 0.18 to 0.24 m from a tile the judge allows. It is not the red run's fault
and no rounding: the judge is an independent count on purpose, so its line was not loosened. Of the scans the live check walks
only 887f27aa has it. The check now writes both values: `map` over 1 with `rank` under 0.2 is this case.

## Not verified
- The repaired checks were not run in a browser (no browser on this computer); their reading was run on a page's stub, their judge on
  the real maps. The next live run is the proof.
- The red run itself cannot be laid again: its address was not kept. That it was the rounding is by its shape: one
  gate read at map and rank 0, as 52 of the 78 here, against 1 of the 4000 courses with such a gate by its own place.
- 39e63ce9 (16 seeds a place), 7a475d38 (26) and generation 4 (44) are few: 7 to 55 s a course.

## Cost notes
The most turns went to waiting for the seeds of slow places (13 s a course on 887f27aa and 7a475d38, 52 s a course of generation 4).
Cheaper: ten seeds first, then the count by the seconds. `m92-gen-slow.ts` knew one scan only; c27-gate-forbid.ts takes any.
