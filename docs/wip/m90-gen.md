# m90-gen (train 6): the course grows from the press; the pilot sets the distance between gates

The owner's message 90 of 2026-12-20: obstacles sometimes very close to each other (he wants a minimum and a maximum
distance between them in the generation settings), and "generate here" should take the place where he pressed
Ctrl+Shift+G, not a later one while the drone flies on.

## Status

- [x] S1 points 1-3: the place is the moment of the press (this commit)
  - course/anchor.ts: `CoursePress` (press / hold / laid / cancel / live), `AnchorFrom` kind 'pressed', `anchorOf` (a
    resize between the press and the job carries the pressed scene point into the new flown frame).
  - course.ts: Shift+G, the pause menu's Generate, the editor's, the level row of the pause menu, the not-here and no-room
    boxes and Fly by Sound's direct press read the place at the press; the dialog's build and the level row hold the
    flight (pause reason 'course') until the course is shown, fails, or Esc / Cancel ends it; a new scene ends it too.
  - Ctrl+Shift+G: on 289a80fe `actionFor` returned null for every Ctrl chord, so the owner's Ctrl+Shift+G opened nothing
    and the drone flew on (his words). Chrome binds Ctrl+Shift+G to Find previous, which is not one of its reserved
    shortcuts, so the page can prevent it: keymap `ctrlToo` on the Shift+G chord, the router calls preventDefault.
  - dialog line `course.gen.whereHint` names the key from the keymap ({key}), en es pl ru.
  - test tools/bench/test/m90-press.test.ts, NEG OK on 289a80fe (6/6 fail).
- [ ] S2 points 4-7: pilot's min and max distance in the request, plan.ts legs and spacing, address, not-fit box, test
- [ ] S3 points 8-10: dialog row, prefs, Reset, 844x390, browser acceptance, gates, status parts

## What the owner does

(S3)

## Claims

1. A course's place is the pilot's place at the press, carried through the dialog, the walls build and the scene-size
   wait. `npx vitest run tools/bench/test/m90-press.test.ts` - 6 passed; neg_control on 289a80fe NEG OK.
2. Ctrl+Shift+G opens the Generate dialog as Shift+G does; other Ctrl chords stay the browser's. Same test.

## Not verified

- No browser run yet for S1 (S3 runs the mouse acceptance). No person, phone or real controller took part.

## For the lead

Files changed outside the owned ones (S1): apps/fly/src/app/context.ts (PauseReason 'course'), apps/fly/src/app/keys.ts
(preventDefault on a routed Ctrl chord), packages/prefs/src/keymap.ts (KeyChord.ctrlToo, actionFor), locale
fly/course whereHint in en es pl ru, tests generate-dialog.test.ts and sonic-in-place.test.ts (expectations of the new
text and call), tools/bench/scripts/w1-dialog-accept.mjs (hint compared with {key} filled).

## Cost notes

- S1: most replies went to tracing the pause, Esc and walls-wait paths in course.ts; a map of course.ts's job life
  (press, walls, resize, worker, show/fail) in docs/agent-map.md would save about ten reads.
