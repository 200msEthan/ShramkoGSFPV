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
- [x] S3a run 1 (51100535965) judged: all saves failed by the probe's own faults (the API refuses a request from another port as
      cross-site; the editor asks for a name; a blind click under the notice); repairs 2 to 4 passed. Run 2 (51102605862): 20 of 20 saves
- [x] S3b m92-gen merged again (5419d6ba, its head 857fa4cb); run 3 (51104244826): 40 saves, 12 share and size, 5 room, 11 of 12 others
- [x] S3c the controls and the walker. Run 4 (51104346962), a9beefc0: repairs 2 and 4 fail there; its save cases proved nothing (the
      generator before m92-gen found no room for the first part). Run 5 (51109465906) holds the valid control of repair 1, on 75da8516
      (the generator merged, none of this lane's repairs), and the final code
- [x] S3d two more faults, found by run 3 and repaired: a course closed over a leg the save refuses (repair 1b), a Fly press lost
      right after a crash (repair 3b). Two unit tests the lane had broken are green again (rooms-race-page, int4-c20-seams)
- [x] S3e the gates and For the lead. All 5 cloud runs of the lane are used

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

## Repair 1b: a course that could not be saved for its length

The walker met B6 again, 1 of 3, with the id repaired. Laid in Node on the same scan (ba7aa29d, 24 seeds, the press's own code), 1 course
of 24 was refused by the save: "the leg to the next gate must be at most 60 m". Add here had joined a part flown in laps to a course that
was open; the splice (`extend.ts` joinCourses) holds its two new legs only, so the way back from the last gate to the first one, 65 m,
became a leg. planCourse asks `legsWithinServer` after its join, the press's join (`bridge.ts` joinPart, m92-gen) did not. It does now:
such a course goes on to the part and is flown once. `joinCourses` is unchanged, so old links lay what they laid.

## Repair 3b: a Fly press lost after a crash

The case `upright` failed 1 of 2 in run 3: the second test flight did not begin. After a crash the editor holds the flight until a frame
has seen the drone disarmed; on long frames the press came before that frame, and the editor stopped the motors. The press lifts the hold
now (`course.ts` testFlight). That this was the cause is read from the code; after the repair the case passed 16 of 16.

## How a pilot uses it

1. Key Shift+G, a level and distances, Build; key Shift+G again, Add here, as many as he likes (a link holds five parts).
2. Key P, then "Course: save for everyone": the line says it is saved. In the editor the Save button does the same.
3. Whoever opens the scene finds the course in the list; the Share link opens the same course, also after a change of the scene's size.
4. In a room with a course too long for the room's name one line says to save it; after the save the others get it.

## Claims

1. Every recipe up to five parts with every mark becomes a valid id, the same each time, and 10 000 random recipes give 10 000 ids:
   `npx vitest run packages/tracks/test/m94-id.test.ts` (3 passed; NEG OK on a9beefc0).
2. The save, the editor's save, the share after a size change, the room's name and the race of a three-part course:
   `npx vitest run tools/bench/test/m94-save.test.ts` (5 passed; NEG OK on a9beefc0).
3. A part added to an open course never makes one the save refuses: `npx vitest run packages/tracks/test/m94-join.test.ts` (3 passed;
   NEG OK with bridge.ts of 35173563). On ba7aa29d 40 of 40 laid courses pass the save's check (1 of 24 refused before).
4. After a crash the editor's next test flight begins, upright, at START: `npx vitest run tools/bench/test/m94-start.test.ts`
   (NEG OK with a9beefc0's start-log.ts for the attitude; the lost press is held by the mode's steps and a look at the source).
5. A note's time counts only while it is seen, the edit view hides the notes, the menu keeps the card's place:
   `npx vitest run tools/bench/test/m94-notes.test.ts` (3 passed; NEG OK with a9beefc0's four files).
6. In a page, mouse and keys at 1536x730 (`tools/bench/scripts/m94-save-accept.mjs`), runs 2, 3 and 5, every case at least 3 times:
   saves 80 of 80 (1 to 5 parts, 10-17 and 12-13 m, d752c7bd and 70b50d42, from the menu, the editor, the editor after a test flight;
   opened again in a fresh page, gates apart 0 m), notice 12 of 12, level 9 of 9. Share and size 16 of 16 in runs 3 and 5; their 4 in
   run 2 failed by the probe's click (the mouse flew the view after a build; it presses key L now). Room 8 of 9; the FAIL of run 2 was the
   probe's (it read the list of said lines as one text; the guest had the gates). Upright 18 of 19; the FAIL is repair 3b, after it
   16 of 16. On the final code alone (run 5): saves 20 of 20, share and size 4 of 4, room 2 of 2, level and notice 3 of 3 each.
7. The controls fail for the repairs' own reasons. On 75da8516: 3 of 3 saves ("must be a track id ... at most 80 characters"), `sent`,
   and the size change 2 of 2 (the link opens another course). On a9beefc0: level 2 of 2 (the button moves 150 px, 3 to 4 px now),
   notice 3 of 3 (it covers 732 to 969 of the points asked, 0 now). `upright` passes there: its control is claim 4's.
8. The walker's short paths on the final code: B6 0 of 9, N7 0 of 3 (run 5, `explore-cloud.sh --paths B6,N7 --times 3`, then B6 6 times).
9. Gates: typecheck, architecture, i18n and api-unittest pass; vitest on eea4b75b: 6841 passed, 91 skipped, 0 failed
   (`npx vitest run --maxWorkers=4`, 23 minutes). b18: see Not verified; so gates.py as a whole ends with exit 1.

## Not verified

- No picture was judged: the machines have no graphics card. Where the notice stands was measured by points, not looked at.
- A race flown to its end with an Add here course: typecheck and unit tests only; the probe asks which course a race would name.
- Gate b18 fails on docs/wip/t6-lead.md alone, the base's file, unchanged by this lane.
- `share` and `room` cases have no valid control: at one scene size a share link worked before too, and the old build made no first part.
- The card's reserved height on a narrow view is the desktop's 147 px until the menu was opened once.
- m92-gen moved on after the merge (9ad47762); that head is not in this branch and none of the numbers above were taken on it.
- No person, phone or real controller took part.

## For the lead

What a pilot sees now:
1. Every course on his screen can be saved, however many parts it has; after a change of the scene's size the Share link opens the same
   course; in a room or for a race a course with no name yet gets one line: save it first.
2. Another level picked in the pause menu makes that level's course, also over a saved course and over one still loading.
3. After a crash the editor's next test flight begins at the first press, upright, at START.
4. While the editor is open the notice about the graphics card is away; it is back, with its text and its button, after Exit.

- The brief says the editor's Fly saves first. It does not: it starts a test flight and sends nothing. The probe's `fly` way is Fly, back,
  Save. An unsaved course stays a draft in this browser, as before.
- The probe: `node tools/bench/scripts/m94-save-accept.mjs "$DIST" "$OUT/out.json" save:d752c7bd:10-17:3:menu,size:d752c7bd:10-17:3,room:d752c7bd:10-17:3,level:now,level:loading,upright,notice:1536x730`
  (at most 10 saves a call; the head of the file lists every case).
- For deploy/live-checks.sh, read-only: every request but GET and HEAD is answered inside the page's browser and never leaves it.
  `run m94-save locked env SITE="$SITE" node scripts/m94-save-accept.mjs - "$OUT/m94-save.json" sent:d752c7bd:10-17:3,sent:70b50d42:12-13:3,level:now`
  It passed against a build served as a site (run 5, job as-site), not against the live site. level:now fails on a9beefc0, `sent` on 75da8516.
- Merge m92-gen's newest head before the car: one conflict, two import lines at the
  top of `course.ts` (this side adds generatorRecord, that side ScanJob: keep both names). Its adapt.ts calls the repaired joinPart. The gates' numbers have to be taken again then.
- Lane m93-fix (M8) repairs a neighbour of this fault: it lays a link's course in the size it was laid in (`laid=` in the address) and
  sends the course itself after a size change. This lane does the second half by `resized` and makes that send pass (the id was refused
  there too). Merging both: in `course.ts` keep m93-fix's `mixed` and `nameInAddress` in place of this lane's `!resized(kept)` in the
  link line; `resized`, `storedTrack` and `hook.saved = why.saved` stay; in `flight-link.ts` both conditions may stand.
- Control branches, never to be merged: ctl-m94-save (the walker over this lane), ctl-m94-save-old (a9beefc0 with the probe).
- Page only: no change of the API, the server's check or packages/sonic-fpv.

## Review

Verdict: SHIP

Independent check of lane m94-save (train 7), 2026-12-22. Base a9beefc0, head checked 025bde43. The reviewer did not write the lane.
Own probe: r-m94-save-check.mjs on branch r-m94-save (never to be merged); 4 cloud runs of 5: 51116564793, 51119887250,
51122047619, 51128701170. A second pass counted the raw results again and corrected findings 1, 2 and 5.
Own Node and API tests: U:/Temp/gsfpv-train7/r-m94-save (tests/ids.test.ts, tests/attitude.test.ts, api_ids.py).

What was checked
1. A pilot's evening, on eb5f51dc and 9baef54b (the lane used neither): 18 of 18 (2, 3 and 4 times Add here, 3 runs each, other
   distances every time, ids of 90 to 161 characters). A gate moved in the editor, Save, a fresh page; Add here there, Save from the
   menu, a fresh page; Share opened; one size up, Share; Add here at the new size, Share before the save, Save, Share after it.
   126 fresh pages, the farthest gate 0 m off. Up, Add here, down, Add here, Share: 2 of 2.
2. Saved before: 5 of the live site's 6 courses in a page (load, share by their own id, a gate moved, saved as a new course, the old
   one unchanged). All 7 stored versions hold the server's rules, their ids are sent as they are. 20 000 recipes written by a9beefc0's
   code: the new code reads each the same, and every id the server took before is sent unchanged.
   No two courses under one id: a short id is kept as it is; a longer one becomes gx. and 160 bits of the sha256 of the whole recipe
   (equal to Node's own hash), and no recipe or server id begins with gx.; the server gives every save its own id besides.
3. Server: apps/api and apps/rooms are unchanged by the lane. The real store and share check took 403 of 403 tracks with ids the page can
   make, gates unchanged, and refused all 116 others (100 raw long recipes, empty, 81 characters, spaces, slashes, not a string).
4. N7, another level by a quick and a slow hand: saved 6 of 6, shared 4 of 4, edited 4 of 4, edited and left unsaved 2 of 2, a room's
   guest 4 of 4: the course of that level each time. Control a9beefc0: the quick hand gets silence, the menu stays open.
   A three-part course in a room: the line to save it, then the guest has the same gates, 3 of 3.
5. Upright: the reviewer's attitude-slow test (34, 66, 100, 200, 300 ms) with Fly 0.5, 1 and 2.9 s after the crash: upright 75 of 75;
   a9beefc0's start-log.ts: 11 of 25. In a page (16 to 300 ms) every flight that began after a crash began upright.
   Notice at 1536x730, 1280x720 and 844x390: a gate under its old place is taken by the mouse, after Exit the notice is back and its
   button closes it. Control a9beefc0: fails at all three sizes.
6. The two new lines stand in en, es, pl and ru. Gates: typecheck, api-unittest, architecture and i18n pass; vitest (4 workers) 6841
   passed, 91 skipped, 0 failed. b18 FAILS, so gates.py ends with exit 1 and the brief's 'exit 0' is NOT met: see finding 1. The
   verdict is SHIP all the same because the one file it names is not the lane's.

Findings (no blocker, no major)
1. minor, not the lane's: docs/wip/t6-lead.md. Gate b18 fails on this file alone, for 9 Cyrillic letters in it. The lane did not touch
   it, and origin/main (84e0a21a) has the same 9. The car cannot pass b18 until the lead repairs it. Run: gates.py --only b18.
2. minor, older than the lane: apps/fly/src/play/assist.ts:294 and 298. On frames of 200 ms and more a Fly press after a crash is lost,
   or the motors stop one frame after the start: at least 10 of 85 presses here, 8 of 69 on a9beefc0 (runs 3 and 4 together); up to
   150 ms 0 of 56 on both. The first count of this review (1 of 73) was wrong: it took a flight that ended at once for a flight.
   Mostly the second press flies; twice here and three times on a9beefc0, all at 300 ms, it did not. The flights that did begin
   were upright. The line then speaks of a controller's switch to a keyboard pilot. So claim 4 of the lane ("begins at the first
   press") holds up to 150 ms only. For the motors that stop: the real AutoArm, run in Node (autoarm.mts), sends OFF to a drone it has
   just armed when the model answers later than its retry of 400 ms. Why a press is lost outright was not proven.
3. minor, older than the lane: packages/tracks/src/adapt.ts:203 and plan.ts:857. A course grown by Add here from a saved one keeps the
   saved one's id on the page until it is saved, and in a share record. Nothing loads wrongly (a room and a race get no name, the
   share carries the gates), but both have one best-lap key (apps/fly/src/course/link.ts:57), so their best laps mix. Run: ids.test.ts.
4. minor: packages/i18n/locales/fly/rooms/en.json:41 (and es, pl, ru). For a course grown from a saved one the room's line says "too many
   parts" although the reason is another one (no recipe). What to do is right. Read from the code and ids.test.ts.
5. minor, older than the lane: apps/fly/src/app/builtin/course.ts:2756. After the editor's Save of a moved gate the page's own address
   does not name the saved course. A generated one: a reload, or the address sent to a friend, opens the course WITHOUT the change (2 of
   2 here, 1 of 1 on a9beefc0: the gate back in its old place). A loaded one: after the editor is closed the address names no course,
   so a reload has 0 gates (1 of 1 on both). The work is not lost: it is saved under its id and Share names that id. The pause menu's Save writes the saved id where no
   recipe fits (course.ts:1378); the editor's Save should do it always. Worth the next car. Run 51128701170, jobs reload-new, reload-base.

Not verified
- The saved course of 287fe02f in a page: that scan has no ready walls there and the page had none after 20 minutes. Its file passes the
  server's rules in Node and Python.
- No picture was judged (no graphics card); no race flown to its end; no person, phone or real controller.
- m92-gen has moved on (c20c2d35, 22 files more) and conflicts with this branch in course.ts. This verdict is for this branch only: after
  that merge the evening case and vitest have to run again.

## Cost notes

- S3: the first cloud run was lost to the probe's own faults; a probe's pieces (the API's cross-site rule, the name question, the pointer
  lock after a build) could be read from the neighbours' probes before the run. Reading how a check refuses, in Node, found repair 1b in one
  minute where the page only said "nothing".
- S2: N7 was described as a fault of saved courses; reading the walker's state.json and page.png first would have saved six replies.
- S1: finding every reader of the id (three modules, two servers' checks, the rooms) took the most replies; a table of who reads
  the course id in docs/agent-map.md would have saved most of them.
