# Lane m92-start (train 7): the flight starts at the START gate as the pilot left it

The owner's message 92 of 2026-12-21: in the editor he edited the START / FINISH gate, pressed fly, and the drone was far from the
scan. Rule: a pilot who edits the start and presses fly starts at that start, facing through it, every time. Base 79a57eff.

## Status

- [x] S1 diagnosis: reproduced on a local release build of 79a57eff with live's walls and courses of d752c7bd; table and causes below
- [ ] S1 rest: two other scans at a size far from 1, and a controller left armed with the throttle up while he edits
- [x] S2 repair: the editor flight begins at START (StartLog.begin), the guard, the record in the report (`start`), the route through the walls as flown, the handles made only in the flight app; tools/bench/test/m92-start.test.ts 13 tests
- [ ] S3 proof

### S1: where the drone starts after an edit of START (79a57eff, d752c7bd at 2.297, by the mouse at 1536x730)

`m92-start-accept.mjs`; level pro, whose start place is 1.5 m before gate 1. "Off" is the distance of the drone from the line
through the gate, flown metres; then the angle between the drone's nose and the way through the gate. Right is 0 m, 0 degrees.

| Way of editing | Generated | By hand | Loaded from the server | Link `course=` | Cause |
|---|---|---|---|---|---|
| drag along the ground | 2.1 m, 0 deg | 6.8 m, 23 deg | the drag moved nothing (0 m) | the page froze, no result | 1 |
| height | 2.1 m, 0 deg | 6.7 m, 23 deg | 0.6 m, 0 deg | froze | 1 |
| turn 30 deg | 2.6 m, 30 deg | 7.6 m, 53 deg | over the time limit (frozen by 2) | froze | 1, 2 |
| move far | 31.6 m, 30 deg | 35.4 m, 53 deg | over the time limit | froze | 1, 2 |
| next to another gate | 20.4 m, 30 deg | 15.0 m, 53 deg | over the time limit | froze | 1, 2 |
| undo | 20.4 m, 30 deg | 15.0 m, 53 deg | over the time limit | froze | 1, 2 |

After the hand-made course was saved and the page opened again the start was right (0 m, 0 deg): the file is right, the flight of the
edited course is not. The rows add up because each edit is made on the course the one before left.

### Causes

1. An edit never moves the drone's start. `apps/fly/src/app/builtin/course.ts:406` in `draw()` was the only caller of
   `session.placeAtStart`; the editor redraws with `showEd()` (`:1704`), which does not call it, and the switch to the test flight in
   `editFrame()` (`to-fly`) only reset the lap. So the flight began wherever the drone stood: at the place the course was opened with,
   or wherever it had flown under the edit view.
2. The scan's transform was applied twice to the walls the route is laid through. `packages/tracks/src/route.ts:354` put `walls.col`
   through `s * p + t` again, though every caller passes `session.collision`, which is as flown already. On a scan at another size than
   1 the route was pushed off walls that are not there. Course ca576231 on d752c7bd in Node: 12,775 m of route with its farthest point
   5,846 m off, against 399 m and 17 m with the right walls. On the page: a light path of 4,000,299 points and about 20 s with the page
   frozen at the opening, and again at every edit (one edit of the loaded course took over 200 s).
3. In the same file `pushOff()` had no bound: a wall touching a join near its fixed end made the gain explode.
4. The same double transform at `course.ts:1807` (where a click meets the scan, and the camera) and `:2428` (the walls the editor's
   parts get).
5. The 'layers' errors: the editor's handles are made in the engine's current app, the one that ticked last. With the drone card open
   that is the card's app; after it is gone `view-mouse.ts:299` could not destroy them and logged one error a handle, three in all. Read
   in the code; it does not move the drone.

## How a pilot uses it

Written with S2.

## Claims

1. On 79a57eff the flight does not start at the edited START gate. `node tools/bench/scripts/m92-start-accept.mjs <dist> <out.json>`
   on that build: every edit of a generated and of a hand-made course FAILS (12 of 12), link and loaded do not finish.

## Not verified

- No person, phone or real controller took part.

## For the lead

Written with S3.

## Cost notes

- S1: the old page's freezes (cause 2) made one probe run last 8 minutes; run sources apart and give the frozen ones a short limit.
