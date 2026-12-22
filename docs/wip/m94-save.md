# Lane m94-save (train 7): every course on the screen can be saved

Four faults a pilot meets, found by the pilot-path walker (B6, N7 in m93-findings) and by the review of m92-start. Base: car 20's
head a9beefc0 with m92-gen (f89701dd) merged in.

## Status

- [x] S1a the merge of m92-gen (75da8516): report items list both lanes' records, `course.ts` and `hook.ts` take both lanes' names,
      `route.ts` keeps RouteWalls of m92-start (both lanes had made the same repair) with m92-gen's bound on the push
- [x] S1b repair 1 (B6): the id a course is sent under, the share after a size change, the room's name of a long course; unit tests
- [x] S2a repair 2 (N7), two causes: (1) the drone card at the top of the pause menu came after the menu was up and pushed every row
      under it down by about 150 px, so a level pressed as the menu opened was missed (the walker's saved state: the menu still open,
      the level still Beginner); `app/builtin/drone.ts` keeps the card's place now. (2) `buildAtLevel` did not call `chosen('pilot')`
      as the dialog's build does: a pick over a course still being loaded was dropped without a word
- [x] S2b repair 3: `StartLog.wait` looks at the attitude too (`FlightSession.offStartDeg`, limit 10 degrees)
- [x] S2c repair 4: the scene notes (the graphics card's among them) leave the edit view, as the flight's other windows do; their time
      stands still while they are not seen (`app/scene-notes.ts`), and they are back in the test flight and after Exit
- [x] S2d a race is proposed on the course on the screen, or a line says to save it first (`race.ts` raceCourse; S1 had left
      `race-page.ts` on courseFor); a race lays a recipe's Add here parts too. RACE_ON decides whether a pilot sees races at all
- [x] S2e the probe `tools/bench/scripts/m94-save-accept.mjs` (8e97779d) and its first cloud run STARTED, not judged: run 51100535965
- [ ] S3a judge run 51100535965 (1 of at most 5): `cloud_pages.py wait --run 51100535965 --out U:/Temp/gsfpv-train7/m94-save/cloud1
      --minutes 9`. The probe never ran before it: a fault of the probe itself is likely in the first run, look at `why` first.
      Measure `level.shiftPx` (wanted: a few px; the reserved height 147 px was read off one picture)
- [ ] S3b merge m92-gen again when its head moved past f89701dd; then runs 2 and 3: the 60 save cases in
      U:/Temp/gsfpv-train7/m94-save/matrix.json (row k = run k, 20 cases, the way of saving turns with the run) and 3 of each other case
- [ ] S3c the control: a worktree of a9beefc0 with the probe on branch ctl-m94-save (repairs 1, 2, 4 must fail there); the walker's
      B6 and N7 on ctl-m94-save with m93-paths merged, 0 of 3 each
- [ ] S3d the gates (vitest in the background with a log), For the lead (a line a repair, the live check), LANE-DONE

## Repair 1: who writes and who reads a course's id

Measured (seed of 7 digits, anchor -120 14 305, mass map; characters for 1, 2, 3, 4, 5 parts; the limit of a track file is 80):

| Course | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| the level's own distances | 28 | 54 | 80 | 106 | 132 |
| 10-17 m | 35 | 68 | 101 | 134 | 167 |
| 10-17 m, 12 gates | 39 | 76 | 113 | 150 | 187 |
| 10-17 m, first part with 2 time marks | 42 | 75 | 108 | 141 | 174 |
| 10-17 m, first part with 10 time marks | 76 | 109 | 142 | 175 | 208 |

So two parts can fail too, once the first one carries many time marks; with farther anchors sooner.

| Place | Writes or reads | What it does now |
|---|---|---|
| `packages/tracks/src/request.ts` courseLinkId, addedLinkId; `plan.ts`, `adapt.ts`, `grow.ts` | writes | the recipe, as before: on the page a course's id IS its recipe |
| `plan.ts`, `adapt.ts` addedLinkId(keep.id), `route.ts` courseLevelOf, `level-switch.ts` chipLevel, `link.ts` courseOfLink, `rooms/race.ts` parseCourse | reads the recipe | as before, from the page's own track, whose id is never shortened |
| `apps/fly/src/course/store.ts` save, saveMine (pause menu Save, editor Save, editor Fly) | sends | `storedTrack` (packages/tracks/src/server.ts): an id over 80 characters goes as `gx.` and 40 hex digits of the recipe's sha256; the server gives its own id anyway |
| `course.ts` hook.shareTrack (the share record of a course that goes as itself) | sends | `storedTrack` |
| `share/flight-link.ts` courseOfFlight | reads the address | a course laid at another scene size than the one flown goes as itself (`resized`), or by its saved id; its recipe would lay another course |
| `course.ts` onWorker, the link after Add here | writes the address | no link when the kept part was laid at another scene size |
| `course.ts` save | writes the address | a course no recipe lays again is named by its saved id, so a reload opens it |
| `course.ts` proveAgain | reads `hook.saved` | a saved course stays saved after a size change (the gates are the same in the scan) |
| `rooms/race.ts` generatedId, `rooms/board.ts` | names it for a room (64 characters at most) | the recipe when it fits, else the saved id; not saved yet: one line says to save it, and a board message no longer replaces it by the room's old course |
| a loaded or shared course | has no recipe | Add here goes on from it as before, without a link; Share sends the course itself |
| `course/editor/drafts.ts` | keeps the track in this browser | no check of the id there |

The recipe cannot travel in the track's generator record: the server refuses every `generator.params` key it does not know and every
text over 40 characters (`apps/api/tracks.py`, `packages/tracks/src/server.ts` PARAM_KEYS), and the server's check stays as it is.
A stored course is its gates; nothing on the page needs its recipe again.

## How a pilot uses it

1. Key Shift+G, a level and distances, Build; key Shift+G again, Add here, as many as he likes (a link holds five parts).
2. Key P, then "Course: save for everyone": the line says it is saved. In the editor the Save and the Fly buttons do the same.
3. Whoever opens the scene finds the course in the list; the Share link opens the same course, also after a change of the scene's size.
4. In a room with a course too long for the room's name one line says to save it; after the save the others get it.

## Claims

1. Every recipe up to five parts with every mark becomes a valid id, the same each time, and 10 000 random recipes give 10 000 ids:
   `npx vitest run packages/tracks/test/m94-id.test.ts` (3 passed).
2. The save, the editor's save, the share after a size change and the room's name of a three-part course:
   `npx vitest run tools/bench/test/m94-save.test.ts` (5 passed). NEG OK: both files fail on a9beefc0's sources (neg_control.py).

3. After a crash on frames of 34, 100 and 300 ms the editor's next test flight begins upright, at START:
   `npx vitest run tools/bench/test/m94-start.test.ts` (15 passed). NEG OK with a9beefc0's start-log.ts.
4. A note's time counts only while it is seen, the edit view hides the notes, the menu keeps the card's place:
   `npx vitest run tools/bench/test/m94-notes.test.ts` (3 passed). NEG OK with a9beefc0's four files.
5. A race never names another course than the one on the screen: `npx vitest run tools/bench/test/m94-save.test.ts` (5 passed).

## Not verified

- Nothing in a page yet: the first cloud run is started, not judged (S3a). That the late drone card is what N7 met is read from the
  code and from the walker's saved state; the case `level:now` measures it, the control on a9beefc0 shows it.
- The race's build of Add here parts (`race-page.ts`): typecheck only, no page ran a race.
- The card's reserved height on a narrow view is the desktop's 147 px until the menu was opened once.
- Gate b18 fails on docs/wip/t6-lead.md alone (the base's file, unchanged by this lane); architecture and i18n pass. typecheck of fly
  and bench passed; the whole vitest and api-unittest are S3d's.
- No person, phone or real controller took part.

## For the lead

- Lane m93-fix (M8) repairs a neighbour of this fault: it lays a link's course in the size it was laid in (`laid=` in the address) and
  sends the course itself after a size change. This lane does the second half by `resized` and makes that send pass (the id was refused
  there too). Merging both: in `course.ts` keep m93-fix's `mixed` and `nameInAddress` in place of this lane's `!resized(kept)` in the
  link line; `resized`, `storedTrack` and `hook.saved = why.saved` stay; in `flight-link.ts` both conditions may stand.

## Cost notes

- S2: N7 was described as a fault of saved courses; reading the walker's state.json and page.png first would have saved six replies.
- S1: finding every reader of the id (three modules, two servers' checks, the rooms) took the most replies; a table of who reads
  the course id in docs/agent-map.md would have saved most of them.
