# m93-findings: what the path walker found on 79a57eff

Source: walks with seeds 1 to 100 (99 finished, 2008 steps, every catalogue scene). Seeds 101 to 200 are still running, and so is
the shrinker: an entry says `shrunk` only when its shortest steps and 3 replays are in. Until then its steps are read from one
walk's log. `Covers` was read from the lanes' code on 2026-12-22, not proven by a run of the walker on their builds.

Replay, from tools/bench: `npx tsx src/explore-paths.ts --build <dist of 79a57eff> --replay <folder>/fault.json --times 3`.
Folders are under U:/Temp/gsfpv-train7/m93-paths/faults/.

## Blockers: the pilot cannot do what he set out to

| # | Fault | Steps | Invariant and numbers | Folder | Covers |
|---|---|---|---|---|---|
| B1 | A course being made fills the browser's memory until the page stands or ends | eb5f51dc at size 2.3; Ctrl+Shift+G, level pro, gaps 12 to 13, Build; in the box press 'Build with the level's distances' | I3 page-stands: no answer for 90 s in the walk, in 1 of 1 replays on the graphics card and in 1 of 2 on the processor. The page's process grew from 0.2 to 4.3 GB in 40 s, no code of the page running. The same end in 10 other walks on five scenes (one 'page crashed'); their cause is not looked at | 1-3-I3-page-stands-grow | m92-gen (it names `packages/tracks/src/plan.ts:1521`, an object for every free cell); that this is the same cause is likely, not shown |
| B2 | The generator goes round 'finding the free space' without an end | d752c7bd, load a saved course, Shift+G or Ctrl+Shift+G, pro, Add here, gaps 10 to 17 | I2 circle: 7 rounds in 36 s, then ended by the walker; 10 walks, 24 rounds in the worst | 28-8-I2-circle-generate | m92-gen |
| B3 | Words typed into the report form over the course editor lose letters and fly the edit camera; the report goes out like that | open the editor, press Feedback, type | I6: 'We was generating here, press P and G' became 'gnrtng hr pr P n G'; 9 walks. `course/editor/view-mouse.ts:1042` | 9-13-I6-text-lost-report | m92-type |
| B4 | The report form over the editor's test flight cannot be closed: its cross lies under the editor's bar and Escape does nothing | editor, Fly, key B | I3 covered, I7; seen on the picture of 32-18 | 32-18-I3-covered-button-panel-x-press | m92-type |

## Major: a wrong result

| # | Fault | Steps | Invariant and numbers | Folder | Covers |
|---|---|---|---|---|---|
| M1 | Fly in the editor starts at the scan's start and not at gate 1 | 887f27aa: load the course, Shift+T (hide it), Shift+B, move gate 1, Fly | I5: 16.65 m from gate 1, turned 41 to 46 degrees; replayed 1 of 1 | 7-16-I5-far-edFly | m92-start |
| M2 | Escape closes no window: report form, settings, share, rooms, course list, key list, replays | open any of them, Escape | I7; in 78 of 99 walks. `apps/fly/src/ui/panel-head.ts:112` presses the hidden cross of the folded walls menu (click log: 3 of 3) | 2-8-I7-escape-does-nothing-feedback-escape | m92-type |
| M3 | Escape does not stop a making that was not started by the generate key | Shift+B with no course, or the box's 'Build with the level's distances'; Escape | I7 making-not-cancelled: the line went on. `app/builtin/course.ts:1412` asks `presses.held` | 76-2-I7-making-not-cancelled-edit | NONE: m92-gen keeps the same condition |
| M4 | The gaps typed are not the gaps kept | Generate window, 'from' typed over the present 'to' (5 to 9, then 15), then 'to' 30 | I6: 15 to 16 is kept, not 15 to 30; 5 walks. `course/generate-dialog.ts` `typed()` | 2-17-I6-gap-field-generate | NONE seen: m92-gen keeps `typed()` |
| M5 | Gaps with room for them are refused | Generate with 10 to 17, 7 to 17 or 12 to 13 | I4 refused, 26 walks | 5-21-I4-refused-generate | m92-gen |
| M6 | Keys act on the simulator behind an open window | Shift+T or Shift+B with share, settings or messages open | I6: the course went off, or the editor opened under the window; 7 walks | 32-7-I6-behind-window-Shift-KeyT-hotkey | m92-type for windows with a field; a window without one (messages) is open |

## Minor

| # | Fault | Steps | Invariant | Folder | Covers |
|---|---|---|---|---|---|
| N1 | The cross of the report form is out of sight once it is scrolled to Send (1536x730) | key B, scroll to Send | I7 cross-out-of-sight, 18 walks | 4-22-I7-cross-out-of-sight-feedback-escape | NONE seen |
| N2 | Escape over the 'no course fits' box brings the pause menu and takes it away; the box stays | refused generate, Escape twice | I7 | 18-27-I7-escape-leaves-box-noroom-home | NONE seen |
| N3 | Escape in the editor's test flight brings the pause menu and takes it away, never the editor | editor, Fly, Escape twice | I7 | 8-17-I7-no-way-back-home | NONE seen; 'Back to editing' and Space do lead back |
| N4 | The generator's box lies over the cross of a message | a refusal while a message shows | I3 covered | 69-24-I3-covered-action-message-close-press | NONE seen |

## Seen, not yet known to be the page's

The shrinker decides each: Fly pressed in the editor and nothing for 5 s (82, 97), Save in the editor after its warning (97),
a two-part course that came back as one part after a reload (74; the walker then waited too short), a course not loaded (61),
no share link (14), Duplicate and Previous at the gate's bar (95), Exit that left the editor in flight (80).

I9 (long frames, up to 2.6 s): the walks draw on the processor, so no frame time here says anything about a pilot's computer.

## Taken back: the walker's own mistakes

- 'The drone starts 989 m away' (seed 9) and every I5 after key R: read on the first frame, before the page had put the drone
  at the start. With half a second's wait the start was right. The kilometre of the owner's message is NOT reproduced here.
- 'The course is gone after a reload' (30, 41, 60): the course came back in 17 s; the walker had waited 15.
- 'Send does nothing', 'no course' after a level chosen with no course on screen, buttons under a question's backdrop.
