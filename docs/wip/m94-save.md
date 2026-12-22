# Lane m94-save (train 7): every course on the screen can be saved

Four faults a pilot meets, found by the pilot-path walker (B6, N7 in m93-findings) and by the review of m92-start. Base: car 20's
head a9beefc0 with m92-gen (f89701dd) merged in.

## Status

- [x] S1a the merge of m92-gen (75da8516): report items list both lanes' records, `course.ts` and `hook.ts` take both lanes' names,
      `route.ts` keeps RouteWalls of m92-start (both lanes had made the same repair) with m92-gen's bound on the push
- [x] S1b repair 1 (B6): the id a course is sent under, the share after a size change, the room's name of a long course; unit tests
- [ ] S2a repair 2 (N7): another level picked in the pause menu on a loaded course. Entry points: `buildAtLevel` and `generate` in
      `apps/fly/src/app/builtin/course.ts`, `apps/fly/src/course/level-switch.ts` levelRow
- [ ] S2b repair 3: `apps/fly/src/course/start-log.ts` StartLog.wait compares the place only (tests of the review:
      U:/Temp/gsfpv-train7/r-m92-start, attitude-slow.test.ts and attitude.test.ts)
- [ ] S2c repair 4: the no-graphics-card notice (`apps/fly/src/app/builtin/gpu-hint.ts`) while the course editor is open
- [ ] S2d the probe `tools/bench/scripts/m94-save-accept.mjs`, its first cloud run started
- [ ] S3 cloud runs judged (3 of each case), the control on a9beefc0, the walker's B6 and N7 (branch ctl-m94-save), the gates,
      For the lead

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

## Not verified

- Nothing in a page yet (S2d, S3). No person, phone or real controller took part.

## For the lead

- Lane m93-fix (M8) repairs a neighbour of this fault: it lays a link's course in the size it was laid in (`laid=` in the address) and
  sends the course itself after a size change. This lane does the second half by `resized` and makes that send pass (the id was refused
  there too). Merging both: in `course.ts` keep m93-fix's `mixed` and `nameInAddress` in place of this lane's `!resized(kept)` in the
  link line; `resized`, `storedTrack` and `hook.saved = why.saved` stay; in `flight-link.ts` both conditions may stand.

## Cost notes

- S1: finding every reader of the id (three modules, two servers' checks, the rooms) took the most replies; a table of who reads
  the course id in docs/agent-map.md would have saved most of them.
