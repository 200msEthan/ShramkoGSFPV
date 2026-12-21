# Lane m92-type (train 7): typing in a form never flies the drone or fires a hotkey

## Status

- [x] S1 diagnosis: the table below, from `tools/bench/scripts/m92-type-accept.mjs` on a local release build of 79a57eff with a local API
- [x] S2 repair: one rule in one place, `apps/fly/src/app/key-owner.ts`
- [ ] S3 proof: vitests with the control on 79a57eff, 3 runs of the acceptance, its control on 79a57eff's page, the live variant, the picture, the gates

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
