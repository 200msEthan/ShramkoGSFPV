# Lane m92-gen (train 7): pressed, and it is generated

The owner's message 92 of 2026-12-21: what a pilot asks for is made, here and now; the page fits the settings to the place and
says in one line what it changed and why. Base 79a57eff.

## Status

- [x] S1 diagnosis: all four cases reproduced on a local release build of 79a57eff, by keys and mouse at 1536x730; causes below;
      what really fits at six places measured
- [ ] S2 repair (the plan is under "S2, the exact left list")
- [ ] S3 proof

### S1: the four cases on 79a57eff

Scene d752c7bd at the owner's size (2.297), live's published walls and live's two saved courses, `m92-gen-accept.mjs`, fresh
profiles. Times are with 2 to 5 pages running at once on this machine, so they are upper values; the watch ended at 45 or 60 s.

| Case (his words) | How reproduced (probe case) | What the page did | Cause | Where |
|---|---|---|---|---|
| 1. Gaps 10 to 17 m "cannot be made" | dialog, pro, 10-17, Here, by the saved course (`gaps-pro`) | after 35.6 s: "No course with 10 to 17 m between gates fits here" | Not the room. The generator owns four rigid loops a seed and only rescales them; a pro lap has two hairpins, so its nearest gates are too close for its longest leg. Of 40 seeds 3 have a pro lap that holds 10-17 m at any size on any scan (medium 71 of 200). The open course is one rigid shape too, tried from 4 cells by the drone. The number of gates is never lowered; the answer is a bare refusal | `packages/tracks/src/plan.ts:404` gapsHold, `:428` gapScales, `:1006` loopTurns, `:787` the refusal without a fallback |
| 2. A scene with another author's courses, Shift+G, a circle | saved course on screen, dialog, Add here at another place, medium 7-17 (`add-saved`) | 60 s, no gate, the line went back to an earlier step 19 times | Add here never uses the route planner: it walks (openings x tiers x variants x shares of the mass map x harder levels), and every rung announces "finding the free space" and "placing the gates" again. Each walked course must also splice into the kept ring; from another place none does. The bound is 120 s in the planner and 150 s in the page | `plan.ts:701` and `:724` onStep in the ladder, `:727` joinCourses, `:755` the route skipped with `keep`; `packages/tracks/src/fit.ts:48` FIT_BUDGET_MS; `apps/fly/src/app/builtin/course.ts:619` GENERATE_LIMIT_MS |
| 3. The editor, one course made, add at another place, a circle | editor open, Course menu, Generate, Add here, pro 5-17 (`add-other`) | 60 s, no gate, 17 returns | The same as case 2 | the same |
| 4. "No course of this level fits around the drone" with room around | dialog, pro 5-17, Here (`no-level`) | after 35.2 s the refusal | One course that kept the distances was laid with gate 1 over 10 m from the drone, so the answer turned from "gaps" into "not here"; no near place and no fewer gates are tried | `plan.ts:556` hereHolds, `:787`, `:823` |

Not the cause: `walls.voxels` state "off" with 0 chunks in the reports is the voxel VIEW, not the walls. The generator reads the
collision octree, which was loaded (the page answers from it). The saved courses' gates are not counted as obstacles for Here;
for Add here the kept gates are (occupiedOf), by design. The scale 2.297 is measured right: the same places answer the same in Node.

Found besides:
- Every opening floods the free space again (freeSpace is the largest share of a plan's time in the profile), and the same flood
  is repeated by the compact, wide, open and share passes.
- `plan.ts:1521` keeps an object for every free cell of every tier. High over the city (place open4) Node ended with "heap out of
  memory" twice, and the page stayed silent for 60 s (`high-air`).
- A default beginner ask at open3 went through "free" 8 times and "lay" 23 times and answered "not here" at its limit (60 s, Node).
- The editor error in reports 0002 and 0003 (reading 'layers' at onDisable) belongs to lane m92-start; not met in these runs.

Two other scans, no place chosen (the drone where the scene starts), same build: eb5f51dc (one saved course) and 70b50d42 (none).
Pro 10-17: eb5f51dc refused after 31.5 s, 70b50d42 without an answer at 45 s. Medium 7-17: a course of 7 gates after 26.5 s and
of 6 gates after 43.9 s. So the refusal and the waiting are not special to d752c7bd or to saved courses.

### S1: what really fits (d752c7bd, x2.297)

`m92-gen-fit.ts --most`: the longest chain found (search stops at 24) with every gap in the range, the level's turns and climbs,
a free ball of the opening at each gate and the level's clearance along each leg. A lower bound by the walls alone.

| Place | Beginner 10-17 | Medium 10-17 | Pro 10-17 | Pro 5-17 | Pro 3-8 | 79a57eff, level's own distances (B / M / P) | 79a57eff, 10-17 (B / M / P) |
|---|---|---|---|---|---|---|---|
| savedA | 14 | 20 | 24 | 24 | 24 | 11 / 12 / 13 | 5 / 8 / refused |
| savedB | 15 | 18 | 19 | 24 | 24 | 11 / 8 / 13 | 5 / 8 / refused |
| open1 | 18 | 24 | 24 | 24 | 24 | 11 / 8 / 13 | 5 / 6 / refused |
| open2 (low, a tight place) | 1 | 2 | 2 | 1 | 2 | 6 / 8 / 13 | refused / not run / not run |
| open3 (low, a tight place) | 2 | 3 | 3 | 4 | 6 | refused / 8 / 4 | not run |
| open4 (high) | 24 | 24 | 24 | 24 | 24 | 12 / out of memory / not run | 5 / not run / not run |

"Not run": the run ended on its time limit or on memory. The 13 and 8 gates 79a57eff lays at open2 and open3 stand 0.6 to 2.3 m apart.

### S2, the exact left list

1. `packages/tracks/src/plan.ts`: one memo of the free spaces for a plan (same result, less time) and no object a cell (`:1521`).
2. New `packages/tracks/src/grow.ts`: an open course grown gate by gate from the drone through the free space (bounded
   depth-first search by a step count, never by the clock, so a seed and settings give the same course), held to checkTrack,
   routeHolds, gapsHold, hereHolds and "no gate off the scan". `--most` above is its rough form.
3. New `packages/tracks/src/adapt.ts` layCourse(): the asked plan with its own share of the time, then fewer gates, then gaps
   within the room, then a near place (to 60 m, nearest first), then one answer "nothing within reach" with the nearest place
   that holds a course. It returns what was changed and the attempts. The link of an adapted course names what was built.
4. Add here: the same grown part, joined to the kept course at any distance (a leg is at most MAX_LEG_M 60 m, so a far part
   needs gates on the way; the kept laps and gates stay).
5. `request.ts`: `count` (link marker `.c<n>`), the old links unchanged; `prefs` course.count; the dialog's field
   `data-testid=gen-count`; distances with from = to allowed (gapsValid asks 1 m between them now).
6. `worker.ts`, `course.ts`: 20 s from the press in all, the watchdog under it; the steps shown once each; the adapted line
   (`hook.adapted`), the one key to the nearest place. Links keep their own long budget.
7. The record: a small ring in the generator's module, one field `generator` in the report's diagnostics.
8. Texts in en, es, pl, ru.

## Claims

1. The owner's four cases reproduce on 79a57eff. `WATCH_S=60 node tools/bench/scripts/m92-gen-accept.mjs
   http://localhost:<port>/en <out.json>` on that build: 0 of the 7 cases on d752c7bd PASS (several runs, a case each; with the 4 on two other scans in
   evidence/2026-12-21/m92-gen/s1-base.json).
2. The refusal of 10-17 m is not for lack of room. `npx tsx tools/bench/scripts/m92-gen-fit.ts <out.jsonl> --most`: 24 gates at
   savedA where the page answers "no course".

## How a pilot uses it

Written with S2.

## Not verified

- No person, phone or real controller took part. His exact places are not in the reports, so six places of the scan stand in.
- Times were taken with several pages or processes at once.

## For the lead

Written with S3. Nothing outside the lane's own scripts is changed so far.
On this machine about 1540 git processes were running (16.8 GB) during S1; not started by this lane, left alone.

## Cost notes

- S1: reading plan.ts whole took the most; the table above names the lines, S2 needs only those. The page probe needs one browser
  a case (tabs of one headless browser starve each other) and live's walls from /walls/d752c7bd/v1/, not the CDN. A release build
  took minutes: start it in the background. The base build is kept in U:/Temp/gsfpv-train7/m92-gen/dist-base (walls inside).
