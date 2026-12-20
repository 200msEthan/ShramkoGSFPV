# Lane m87-exit (train 6, car 15)

The owner's message 87 of 2026-12-20: "On the course editing page, in the top panel, I press Exit and it does not exit.
Nothing, the panel just stays. I cannot leave this editing mode." Branch m87-exit from origin/main 88d41c41.
Diagnosis read: U:/Temp/gsfpv-m87/diag-course.md part 3. Plan: docs/wip/t6-plan.md.

## Status

- [x] S1 (points 1, 2, 5): closeEdit always closes, top bar first; the cause of R-0002's "reading 'layers'" repaired; tests + negative control. Commit 5774cd2c.
- [x] S2 (points 3, 4): Exit closes on the first press; unsaved changes ask Save / Leave without saving / Stay (en es pl ru, mouse and keys, Esc = Stay); Esc in the editor = Exit; the arm switch line kept (words checked). Commit: see the S2 commit (git log --grep 'm87-exit S2').
- [ ] S3 (points 6, 7): the pilot's path with the mouse at 1536x730 (scale 1.25) on a release build of the head, one JSON, one picture; the same probe on a build of 5d1ea0fb fails at the first Exit with changes; gates; status file complete.

## Progress

S1 and S2 done. Left for S3 (points 6, 7):
- a probe tools/bench/scripts/m87-exit-path.mjs (chrome.mjs, 1536x730, scale 1.25, mouse): open fly/?scene=d752c7bd, open the editor (key or pause menu Course > Edit), drag a gate's handle, click the top bar's Exit (`.ce-topbar [data-id=exit]` or its label), expect `.ce-exit-ask`; click `[data-exit=leave]` -> no `.ce-topbar`, `__gsfpvEditView` / hook editor.open false; again with `[data-exit=save]` (a name must be typed into the panel's name field first, or Save asks for it and the editor stays); again with no change -> one press closes, no dialog. One JSON, exit 1 on a FAIL; one picture of the dialog U:/Temp/gsfpv-train6/shots/m87-exit-dialog.png.
- Save from the dialog posts to the local API: on a release build served by serve-csp.mjs there may be no API; then judge Save by the dialog closing and the editor staying with the save problem line, and write it under Not verified.
- the same probe on a build of 5d1ea0fb must fail at the first Exit with changes (no dialog, the bar stays).
- gates (typecheck,vitest,architecture,i18n,b18,leaks), a6-reference hash, What the owner does, delete dist.

## Findings (S2)

- Exit is one mechanism: the top bar's Exit button and key Esc both reach `command('exit')` (bar-place.ts press Escape -> applyKey -> editorKey -> command), which now calls `exitEditor` (apps/fly/src/course/editor/exit-ask.ts, the model, no DOM) with `askExit` (exit-dialog.ts, the dialog in the look of parts/life.css). The old two-press line `course.edit.unsaved` is gone from the code and the four locales; `ask()` stays for a row's Edit (`course.edit.unsavedAgain`).
- The dialog: Stay / Leave without saving / Save, the focus on Save, a 44 px cross; Esc, the cross and a click outside = Stay; Tab, Shift+Tab, left and right arrows walk the buttons; Enter or Space presses the focused one. While it is open the editor's key listener passes every key (`overlay` includes `exitAskOpen()`).
- Save in the dialog does what the Save button does (`saveForExit`): a missing name opens the name field and says so, the editor stays; the editor closes only when the save went through (`!edChanged`).
- Point 4: `course.life.flySwitch` ("Your controller arms with its switch: flip the arm switch to fly the course", said when the editor's Fly with a radio waits for the arm switch) is right as it is, in all four languages; kept.

## Findings (S1)

- Diagnosis part 3 cause B confirmed in code: closeEdit set `ed = null` and destroyed the panel first, the top bar (`top`) only after `view.dispose()` and four other destroys; applyKey returns at `!ed || !panel`, so after a throw in between the bar stayed with every Exit press dead.
- R-0002's 20 errors mapped (the live bundle main-B0mDXcdv.js fetched read only, line 12285 columns 31508 and 32158): `lT.onEnable` / `lT.onDisable` is PlayCanvas RenderComponent (`let e=this.system.app,t=e.scene,n=t.layers`): a render entity shown or hidden after its app was destroyed (AppBase.destroy sets scene = null).
- Which entities: the editor's three gizmos (view-mouse.ts) are the only engine objects in apps/fly and packages/render-pc made without an explicit app (PlayCanvas 2.23.2 Gizmo does `new Entity(name)`, Entity's default app is getApplication()). The current app is the one that ticked last (AppBase tick calls setApplication). The drone card (drones3d/studio.ts, its own AppBase, the settings card in the pause menu) ticks too; its header says nothing may call getApplication() between its tick and the flight's. A press that opens the editor falls exactly there, so the handles were made in the card's app: not drawn in the flight, and after the card closed every show/hide of a handle (mute, unmute, showAll) threw. Not reproduced in a browser (S3 does not cover the drone card either).
- Repair: view-mouse.ts records the app its handles were made in (`handlesApp`); in the flight app's own update (the flight app is current there) it makes them again when they belong to another app (`remakeHandles`), keeps the gizmos' canvas listeners before ours and shows the selected gate's handles again.

## What the owner does

(S3)

## Claims

1. closeEdit runs every part of the close through `closeInOrder` (apps/fly/src/course/editor/close.ts) with the top bar first and the flight camera second; a throw in any step is logged with console.error (it reaches the report) and the rest still runs; the editor state is cleared after the steps. Proof: `npx vitest run tools/bench/test/m87-exit.test.ts` - 4 passed. Negative control: `neg_control.py --ref origin/main --files apps/fly/src/app/builtin/course.ts apps/fly/src/course/editor/view-mouse.ts -- npx.cmd vitest run tools/bench/test/m87-exit.test.ts` - NEG OK (also NEG OK with close.ts swapped out).
2. The editor's handles live in the flight's app even when the drone card's app was current when the editor opened (the cause of R-0002's "reading 'layers'"). Proof: the same test file (source checks on view-mouse.ts), NEG OK as above. The editor's earlier tests (35 files, 263 tests: edit4*, editor3-*, editfix-*, int4-seams, n-save-top-row, save-dialog) pass.

3. Exit closes on the first press: without changes at once; with changes the dialog's Save saves then closes (stays when the save did not go through), Leave without saving closes, Stay keeps the editor; Esc in the dialog is Stay, Tab and arrows walk the buttons. Proof: `npx vitest run tools/bench/test/m87-exit-ask.test.ts` - 11 passed. Negative control: `neg_control.py --ref 861e9bd9 --files course.ts texts.ts locales/fly/course/{en,es,pl,ru}.json -- npx.cmd vitest run tools/bench/test/m87-exit-ask.test.ts` - NEG OK.
4. The dialog's texts are in en es pl ru and among the editor's keys (editorLocaleKeys); the arm switch line is kept. Proof: the same test file.

## Not verified

- The handles' remake was not seen in a browser with the drone card open (no probe opens the settings drone card before the editor); the mechanism is from the engine source (playcanvas 2.23.2 app-base.js tick, gizmo.js, entity.js). No person, phone or real controller took part.

## For the lead

- Files outside apps/fly/src/course/editor*: apps/fly/src/app/builtin/course.ts (closeEdit only in S1; one import line).
- S2, outside the owned files: tools/bench/test/edit4b-review.test.ts (its regex of the `overlay` line now includes `exitAskOpen()`), tools/bench/scripts/edit4a-probe.mjs (R.escTwice also counts the Exit dialog as an Esc that leaked from a drag), packages/i18n/locales/fly/course/{en,es,pl,ru}.json (six `course.edit.exit.*` keys added, `course.edit.unsaved` removed).
- Deploy: page only.

## Cost notes

- S1: most turns went to mapping the minified `lT` and finding which entity has a dead app (engine globals); the live bundle at the error columns settled the class in one fetch, the engine's gizmo.js and app-base.js the owner.
- S2: most turns went to finding where the old two-press line and the dialog's look live (life-ask.ts, texts.ts, two older tests that pin the overlay line); a list of the tests that pin course.ts lines would have saved three turns.
