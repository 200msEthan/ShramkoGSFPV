# Lane c23-gen (train 7, car 23): small repairs of the course generator

Base 682a3383 (the head of car 22). The generator's own notes: docs/wip/m92-gen.md. Temp: U:/Temp/gsfpv-train7/c23-gen.

## Status

- [x] (1) gates between the leaves: measured, the growth keeps the rule, the line in four languages, the link's mark
- [x] (2) a grown course under the window's number of gates says it; n-route2-accept follows
- [x] (3) a course that comes while the next scene loads; `linkAdds` and `reopenAfter` end with their scene
- [x] (4) n-level2-accept: the second Escape only while a course is made; what the build replaces stands in the foot of the window
- [x] the gates and vitest here
- [x] the run on GitHub: BEFORE RELEASE: PASS on 4768a750 (after it only this file changed)

## How it works now

- `CourseRequest.underLeaves` (request.ts), said by a link of generation 5 with a `u` after its number of gates (`.c11u`). A link made before
  has no mark and lays what it laid. The room's course id takes it (the pattern in apps/rooms/protocol.py is letters, digits, dot, dash).
- grow.ts `LeafRule`: gate 1 is looked for under the leaves' top; of the next places the ones over it are left out while one more would be
  more than one gate in five (`overMost`), and cost more than any turn where one still may. `prove` holds the finished course to
  PLANTS_UNDER_TOP by the measure the check uses (`placementStats`).
- adapt.ts `growing`: where plan.ts `plantsRule` is on (kind plants, Scene size not 1) the ladder is climbed between the leaves first, with half
  of the time; the ladder without the rule follows only when that had less than the level's least gates, and the course with more
  gates is laid. `CourseChange.overLeaves` when the course laid has under 0.8 of its gates under the leaves, whoever laid it.
- adapt.ts `changeOf`: `gates` for a grown new course with fewer than the window's number, when the pilot asked none, not Add here, not the
  voxels-only view. The planner's own open course is told as before.

## How a pilot uses it

1. In a scan of plants he sets the Scene size with the pause menu's slider, presses key P, 'Generate a course', types his distances and
   presses Build: the gates stand between the leaves. Where no course of the level's least gates is found there, some stand over
   them and the line at the end says "No room between the leaves here: some gates stand over them."
2. Any scan: when the place holds fewer gates than the window names, the line says it: "Asked 11 gates: built 7. For more: another
   place or another scene."
3. Key N while a course is being made: the next scene comes without the old one's course, and nothing asked for the old scene opens or is added.
4. On a phone held across, the Generate window shows what the build replaces beside Cancel and Build, in all four languages.

## Claims

1. ab5efa0e at Scene size 15, beginner, 3 to 8 m, seeds 1 to 40: 40 of 40 at 0.8 or more (before: 29), 5 gates at least in both, 9.95 gates on
   average (before 9.23), 1815 ms a press on average (before 1704: 1.07 times), the longest 4.2 s in both. The four seeds of the live
   check: 4 of 4. `cd tools/bench && npx tsx src/c23-leaves.ts plants --seeds 1-40` (`--ref 682a3383`: before);
   evidence/2026-12-23/c23-gen/leaves.json.
2. Other scans lay the same courses: 9 scans at sizes 1 and 2 and ab5efa0e at size 1, three asks, 5 seeds: 285 presses, 285 equal byte for
   byte. `npx tsx src/c23-leaves.ts same --ref 682a3383 --scans <a,b>`.
3. packages/tracks/test/c23-leaves.test.ts, 5 of 5; on 682a3383's adapt.ts, grow.ts and request.ts 4 fail (NEG OK).
4. tools/bench/test/c23-gen.test.ts, 7 of 7; on the old page files 7 fail (NEG OK).
5. A course that comes while the next scene loads: `m92-long-press.mjs do=next,scene=eb5f51dc,t=2` threw `reading 'sim'` 2 of 2 times on
   682a3383 (run 51222977830) and 0 of 2 here (run 51222943306).
6. What the build replaces is in sight at 844x390 with a course and own numbers: c23-gen-window.mjs, en, ru, pl, es green here (run
   51222943306, and with no scroll at all in run 51225119593); on 682a3383 ru, pl, es red (run 51222977830). In the picture (ru) a person sees the line left of Cancel and Build.
7. vitest: packages/tracks 477 of 477; the 157 files of tools/bench that touch the page or the generator all pass
   (fix-gen4-here alone, 12 of 12, 13 minutes). Gates typecheck, architecture, i18n, b18: exit 0.
8. The eleven live checks on the release build of 4768a750: BEFORE RELEASE: PASS. Turn 1 (run 51225152715) ten green, int4-c17-plants-b
   with 5 Builds at 1.00, 0.91, 0.91, 1.00, 0.91; n-route2-accept red in step 2 on 887f27aa, green in turn 2 (run 51227065236).

## Not verified

- No person, phone or real controller took part. No picture of the drawn scan was judged (no graphics card on GitHub).
- The time at other sizes of the plants scan is longer than 1.2 times: size 5 3.5 s a press against 2.5 s, size 8 with 12 gates 2.4 s
  against 1.2 s (5 and 6 seeds). There the old courses stood almost wholly over the leaves (0 of 11 presses kept the rule, now 11 of 11).
- `linkAdds` and `reopenAfter` are held by a test that reads the text of course.ts, not by a page run.
- 9baef54b was not compared: it has no baked walls here and the CDN has none under v1.
- Not changed: key Shift+G pressed while the next scene loads still reads the flight that is gone (course.ts pressHere); not run.
- n-route2-accept step 2 on 887f27aa can be red again on a slow machine, not by this lane. The planner is not ready in 14 s there, the
  fitted course (g5.7f1o8m...c5, now with its line 'Asked 11 gates: built 5') had one gate the check counts as badly scanned. Laid here by
  682a3383 and by this head it is the same course gate for gate; two of its gates stand at 1.11 times the map's limit, so a map read a
  little otherwise tips one over. That GitHub's map differs so was not proven. The runs of cars 21 and 22 were red in the same step.

## For the lead

- Page only: no API file, no room, no nginx, no sound package. The link's new mark `u` needs nothing on the server; a page older than this
  one refuses such a link (it exists for plants scans at a size of their own alone).
- The window says '11 to 13 gates' for the level's own lap; a fitted course of 11 or more says nothing, so n-route2-accept lets such a silent
  course pass (`named`), which is stricter than car 22's rule and a little wider than the brief's word.
- The planner's own lap over the leaves (generation 4, kept as a spare) says it too now; none came in the seeds run.
- New probe for the live checks when wanted: `node tools/bench/scripts/c23-gen-window.mjs "$SITE" out.json ru` (about 1 minute, render off).
- Branch ctl-c23-gen and its work copy U:/Temp/gsfpv-train7/c23-gen/ctl are the control's; both may go.

## Cost notes

- Most replies went to reading adapt.ts, course.ts and the probes. The comparison of scans hung twice on searches without an end: a clock that
  counts its looks (TICKS) made it exact and short. fix-gen4-here.test.ts takes 13 to 19 minutes: run it apart from the start.

## After the review (lead, 2026-12-23)

- Independent review of 7f71d20e: SHIP, no blocker, no major, six minors (U:/Temp/gsfpv-train4/reviews/c23-gen.md). Every live check on that build: 53 PASS,
  3 not judged (no graphics card), int4-c17-admin-file red for its pin alone; the pin is this build's now (evidence/2026-12-23/int4-car23).
- For the next lane, all old: Shift+G while the next scene loads throws `reading 'sim'` (course.ts pressHere); a broken address says nothing;
  hook.link keeps the old scene's course after key N; n-route2-accept step 4 wants a g4 address on a slow machine; one test of
  c23-leaves.test.ts stands behind an `if`.
