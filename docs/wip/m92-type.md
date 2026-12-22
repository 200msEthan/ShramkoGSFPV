# Lane m92-type (train 7): typing in a form never flies the drone or fires a hotkey

## Status

- [x] S1 diagnosis: the table below, from `tools/bench/scripts/m92-type-accept.mjs` on a local release build of 79a57eff with a local API
- [x] S2 repair: one rule in one place, `apps/fly/src/app/key-owner.ts`
- [x] S3 proof: vitests with the control on 79a57eff, 3 runs of the acceptance, its control on 79a57eff's page, the live variant, the picture, the gates

The build of 79a57eff with the scan walls: `U:/Temp/gsfpv-train7/m92-type/dist-old` (serve it, do not build it again).

### S1: what leaked on 79a57eff

The owner wrote his reports with the form open OVER THE COURSE EDITOR (his input was a controller, so key W could not fly the
drone; it moved the edit camera). The probe typed the Russian for 'does not want to generate locally' there: the form held the
same letters he sent, with the letters on the keys W, A, D, F and [ missing.

| Field, where | What leaked | Did the text arrive |
|---|---|---|
| Report form (text, e-mail; tabs Bug, Idea, Drone physics) over the course editor | W A S D E Q moved the edit camera (2 to 7 m); F framed the gate; 1 2 3 4 changed the gate's shape; [ ] turned it; + - sized it; , . reordered; Backspace and Delete DELETED a gate of the course each; Enter saved; Tab and arrows moved the choice or the gate; Escape asked to leave the editor | no: every one of those letters was missing |
| Settings search and every other window opened over the editor | the same | no |
| A camera key held when the form opened over the editor | the edit camera flew on | - |
| Report form over the flight, focus in a text field | nothing | yes |
| Report form over the flight, focus on a kind button (where it opened) or a tick box | R put the drone back to the start, Shift+G opened the Generate dialog over the form, B closed the form with the text in it, V C M H and the rest ran their hotkeys | no: the letters went nowhere, the text field did not have the focus |
| Escape in any window on a scan with walls | nothing closed: the page pressed the cross of the folded walls panel instead | - |
| Course name and title in the editor | nothing | yes |
| Generate dialog's distances, Rooms, Scenes, Import, Share, all Settings groups, over the flight | nothing | yes |
| Site pages: paste a scan, the contact form, the Feedback form | nothing (no key listener on those pages) | yes |
| A gamepad's sticks and arm button while the form is open, over the flight and over the editor | nothing: the open form pauses the flight | - |

Causes at 79a57eff: `apps/fly/src/app/builtin/course.ts:1855` and `:2647` ask `panel.typing` (`course/editor/panel.ts:363`), which
knows only the editor's own two fields, so every other field was 'the canvas' to `course/editor/view-mouse.ts:1042` and to the
editor's key table; `app/keys.ts` route() looked at the focused element only, never at an open form; `course.ts:1828` kept Escape
from the window over the editor; `ui/panel-head.ts:112` took client rects for visibility (Chrome keeps them for the content of a
closed details element); `app/builtin/feedback.ts` put the focus on the kind button. The pointer lock was already let go.

### S3: one more fault found by the picture

Over the course editor the editor's top bar lay on the form's title and its cross (the mouse could not close the form), the
editor's window lay on Settings, and a gate's number lay on the form. Repaired: `course/editor/editor.css` (a window opened over
the editor has layer 50, above every layer of the editor, below the bar's own menu 55 and the question before a loss 60);
`course/editor/parts/gate-numbers.ts` puts the numbers between the scene and `#ui` (`#ui` is a layer of its own, so a number
placed after it lay over everything in it).

## How a pilot uses it

1. He presses the Feedback button at the top, or key B, or Pause and then Feedback. The form opens, whole, with its cross in
   view, also over the course editor. The mouse cursor is free and the text cursor stands in the text field.
2. He types. Every letter, digit and sign goes into the text, in any keyboard layout. The drone, the edit camera and the gates
   stay where they are, also when his controller's sticks move.
3. Enter in the e-mail field, or the Send button, sends the report. The form shows the report's number.
4. Escape or the cross closes the form. A click into the scene gives the mouse back to the flight; key W flies again.
5. The same holds in Settings, Scenes, Rooms, Import, Share, the Generate dialog and the editor's name and title fields.

## Claims

1. In every field of the S1 table the field holds exactly what was typed and nothing behind it changes; the report reaches a
   local API with its full text. `node tools/bench/scripts/m92-type-accept.mjs dist <out.json>`: 3 runs of 156 steps, all PASS
   (`evidence/2026-12-21/m92-type/run1.json`, `run2.json`, `run3.json`).
2. The same script FAILS on the build of 79a57eff: 27 of 154 steps (`control-79a57eff.json`). There the form over the editor
   held the owner's own broken words.
3. The read-only variant (address instead of a folder; every request that is not a GET is aborted, the form is closed without
   sending): 55 of 55 PASS on the new build (`readonly-new.json`), 25 of 53 FAIL on the live site, which is 79a57eff
   (`readonly-live-79a57eff.json`).
4. The rule is held by unit tests: `npx vitest run tools/bench/test/m92-type.test.ts` passes; with the lane's sources put back to
   79a57eff it fails (neg_control.py: NEG OK).
5. Nothing lies over a window opened over the editor (steps "nothing lies over the window" of claim 1). Picture
   `U:/Temp/gsfpv-train7/shots/m92-type.png`: the form over the editor with its title and cross, the typed text whole.
6. The flight physics is unchanged: `tools/bench/test/a6-reference.test.ts` holds its hash (in the vitest gate).
7. Gates typecheck, vitest, api-unittest, architecture, i18n, b18, leaks: typecheck, api-unittest, architecture, i18n, b18 and leaks by
   gates.py, exit 0. vitest was run in parts, not by gates.py (see Not verified): 580 files, 6687 tests passed without
   `fix-gen4-here.test.ts`, and that file's 12 seeds passed in 6 processes.
8. The editor's course life still works with the numbers in their new place: `QUERY="&render=off" node
   tools/bench/scripts/edit4b-probe.mjs http://localhost:8740/en d10c5638 1536x730 1.25 m92 <out.json>` says PASS. The arrow to
   a gate off the screen takes a click at the left, right and bottom edge (a one-off check, not in the repository).

## Not verified

- No person, phone or real controller took part: the browser was headless Chrome, the gamepad was a stub. The owner's 'hid'
  input (WebHID) was not stubbed; the form pauses the flight before any input is read, whatever its source.
- The runs used `?render=off`, so the scan itself was not drawn.
- The site's own Feedback form is checked on the English landing page only.
- Fly by Sound's start screen and lesson menu take the page's keys themselves; they were not part of the browser run.
- How many of the lane's 15 page loads on live the earlier run used is not on record; this run used 3.
- gates.py for vitest as one command gave no verdict: it was stopped after 20 minutes, still inside `fix-gen4-here.test.ts` (12
  course plans one after another on one core). The same tests then passed in parts (claim 7).

## For the lead

- Live check to add to `deploy/live-checks.sh` (about 40 s, no GPU lock, 3 page loads, sends nothing):
  `run m92-type env node scripts/m92-type-accept.mjs "$SITE" "$OUT/m92-type.json"`
- Deploy: page only. No API file, no room, no nginx, no sound package. No text was added or changed.
- Files that other lanes may touch too: `app/builtin/course.ts`, `app/keys.ts`, `devices/keyboard.ts`, `ui/panel-head.ts`,
  `course/editor/editor.css`, `course/editor/parts/life.css`. A new window keydown listener has to be named in the list of
  `tools/bench/test/m92-type.test.ts`, or that test fails on the merge.
- `tools/bench/test/fix-gen4-here.test.ts` held the last worker of the vitest gate in several lanes at once on 2026-12-22. Its
  seeds in 6 processes took under 4 minutes; splitting the file would shorten every lane's gate. Not changed here.
- The lane's `dist` is deleted; the build of 79a57eff stays in `U:/Temp/gsfpv-train7/m92-type/dist-old` for the reviewer.
- What the pilot now sees: he opens the report form anywhere, types, and every letter lands in the text while the drone and the
  course stand still.

## Cost notes

- S1, S2: see the commits; not measured.
- S3: most replies went to the stacking fault the picture showed. Cheaper: look for "what lies over the window" in the first
  probe of any window, and run the new build and the control side by side on two ports (55 s and 88 s together).
- Gates: run `npx vitest run --exclude tools/bench/test/fix-gen4-here.test.ts` and that file by `-t` seeds side by side: 6 minutes, not 20.
- Review, second run: most turns went to telling load faults from product faults; run both builds with the same parts at once.

## Review

Independent check of ba68a061, 2026-12-22: SHIP, no blocker, no major, 5 minors. Full text: `U:/Temp/gsfpv-train4/reviews/m92-type.md`.

- The leak was seen on 79a57eff by the reviewer's own probe; on the head every field kept its text and nothing behind it moved.
- `m92-type-accept.mjs`: 3 of 3 PASS in a row on a quiet machine, FAIL 27 of 154 on 79a57eff. On a loaded machine 2 of 4 runs failed
  a preparation step (the stub gamepad did not take off; Settings did not open), with no leak reported: run it alone.
- Flying keys act the same on both builds in four scans. All six gates passed as one gates.py command, exit 0.
- Minors for later: Escape or the cross throws a written report away without asking; after the course name is typed, a click on
  a gate leaves the focus in the name (the same on 79a57eff); the flaky preparation steps; claim 7 is out of date.
- Second run on e103220c: the acceptance 3 of 3 PASS alone (1 of 3 failed the same preparation step beside another probe), FAIL on
  79a57eff. After the form closes a stubbed gamepad turns the drone within 0.4 s, 6 of 6. neg_control.py: NEG OK. Two steps of the
  reviewer's own probe failed once under seven parts at a time, were not traced, and passed when repeated on both builds.
- Fifth minor: the acceptance leaves out the Share link's step without a word when the field is late (155 steps, not 156).
