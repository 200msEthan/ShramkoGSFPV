# Lane m87-exit (train 6, car 15)

The owner's message 87 of 2026-12-20: "On the course editing page, in the top panel, I press Exit and it does not exit.
Nothing, the panel just stays. I cannot leave this editing mode." Branch m87-exit from origin/main 88d41c41.
Diagnosis read: U:/Temp/gsfpv-m87/diag-course.md part 3. Plan: docs/wip/t6-plan.md.

## Status

- [x] S1 (points 1, 2, 5): closeEdit always closes, top bar first; the cause of R-0002's "reading 'layers'" repaired; tests + negative control. Commit 5774cd2c.
- [x] S2 (points 3, 4): Exit closes on the first press; unsaved changes ask Save / Leave without saving / Stay (en es pl ru, mouse and keys, Esc = Stay); Esc in the editor = Exit; the arm switch line kept (words checked). Commit f9091d53.
- [x] S3 (points 6, 7): the pilot's path with the mouse at 1536x730 (scale 1.25) on a release build of the head: 15 of 15 PASS, one JSON, one picture; the same probe on the live site (the code before this train) fails at the first Exit with changes; the dialog's Save now also closes after the window's warning question (found by the path); gates. Commits 4002f06c and the status commit after it.

## Progress

All three stages done.

## Findings (S3)

- The path found one more dead end: Save in the Exit dialog on a course with warnings opens the window's Save question (n-save askSave: Fix all automatically / Save as it is / Show me); its answer saved the course but the editor stayed open (undrawn run on the first build: posted 1, "Saved as your course", open true). Repair: saveMine takes `onSaved` (runs once when this save, or the one its Save question leads to, went through); saveForExit passes one that closes the editor when the answer came later (a save done at once is closed by exitEditor as before). The drawn run then: Save -> warnings -> Save as it is -> posted, closed, the flight's screen back.
- Code differs from the lane prompt in one place: the negative control of the path ran against the live site (train4-common.md point 5) instead of a second build of 5d1ea0fb (one build a stage); the live site holds the code before this train and shows the old two-press line.
- The picture (shots/m87-exit-dialog.png, drawn, 1536x730 at 1.25): a person sees the scan dimmed, a dialog in the middle "Leave the editor? Your changes to this course are not saved." with Stay, Leave without saving (red frame), Save and a cross at its top right; the editor's top bar stays above it. The same picture shows the editor's top bar lying over the right-hand row of the page (the Share button and the icons above it are cut): older than this lane, see For the lead.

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

1. Open fly/?scene=d752c7bd (or any scan with walls), click Keyboard on the Controls screen, click into the scene.
2. Key Shift+B (or Pause, Course, Edit): the editor opens (a course is made first when there is none); the top bar reads Add gate, Undo, Redo, Fly the course, Save, Course, Exit.
3. Without a change, click Exit once: the editor closes, the flight's screen is back.
4. Open it again, move a gate (drag an arrow) or Add gate and click the scene, click Exit: a dialog "Leave the editor?" asks Stay / Leave without saving / Save (also a cross). Key Esc, the cross or a click outside = Stay; Tab or the arrows walk the buttons, Enter presses.
5. Leave without saving: the editor closes at once, the change is dropped.
6. Save: with no name the name field takes the focus and the line says "Your name"; type it, click Exit, Save again. When the course has warnings, the window asks first (Fix all automatically / Save as it is / Show me); after Fix all or Save as it is the course is saved and the editor closes. Key Esc in the editor does what Exit does.

## Claims

1. closeEdit runs every part of the close through `closeInOrder` (apps/fly/src/course/editor/close.ts) with the top bar first and the flight camera second; a throw in any step is logged with console.error (it reaches the report) and the rest still runs; the editor state is cleared after the steps. Proof: `npx vitest run tools/bench/test/m87-exit.test.ts` - 4 passed. Negative control: `neg_control.py --ref origin/main --files apps/fly/src/app/builtin/course.ts apps/fly/src/course/editor/view-mouse.ts -- npx.cmd vitest run tools/bench/test/m87-exit.test.ts` - NEG OK (also NEG OK with close.ts swapped out).
2. The editor's handles live in the flight's app even when the drone card's app was current when the editor opened (the cause of R-0002's "reading 'layers'"). Proof: the same test file (source checks on view-mouse.ts), NEG OK as above. The editor's earlier tests (35 files, 263 tests: edit4*, editor3-*, editfix-*, int4-seams, n-save-top-row, save-dialog) pass.

3. Exit closes on the first press: without changes at once; with changes the dialog's Save saves then closes (stays when the save did not go through), Leave without saving closes, Stay keeps the editor; Esc in the dialog is Stay, Tab and arrows walk the buttons. Proof: `npx vitest run tools/bench/test/m87-exit-ask.test.ts` - 11 passed. Negative control: `neg_control.py --ref 861e9bd9 --files course.ts texts.ts locales/fly/course/{en,es,pl,ru}.json -- npx.cmd vitest run tools/bench/test/m87-exit-ask.test.ts` - NEG OK.
4. The dialog's texts are in en es pl ru and among the editor's keys (editorLocaleKeys); the arm switch line is kept. Proof: the same test file.
5. Save in the Exit dialog on a course with warnings closes the editor after the window's Save as it is or Fix all (saveMine `onSaved`). Proof: `npx vitest run tools/bench/test/m87-exit-ask.test.ts` - 12 passed. Negative control: `neg_control.py --ref d35bfa4d --files apps/fly/src/app/builtin/course.ts -- npx.cmd vitest run tools/bench/test/m87-exit-ask.test.ts` - NEG OK.
7. Gates on ee2cda74 (`gates.py --only typecheck,vitest,architecture,i18n,b18,leaks`): typecheck, architecture, i18n, leaks PASS; vitest 6437 passed, 2 failed (edit4s-fixes.test.ts and save-dialog.test.ts pinned the old askSave line; both regexes updated, then `npx vitest run tools/bench/test/edit4s-fixes.test.ts tools/bench/test/save-dialog.test.ts tools/bench/test/m87-exit-ask.test.ts tools/bench/test/m87-exit.test.ts` - 33 passed; the whole vitest gate was not run again for that test-only change); tools/bench/test/a6-reference.test.ts held its hash inside the vitest gate (no flight, input or collision file changed). b18 FAIL names only files of the base 88d41c41 that this lane never touched (docs/wip/in-direction-spec.md, in-keys-plan.md, sonic-beacon-plan.md, sonic-keys-plan.md, sound2-plan.md, tools/security/untrusted_scan*.py); docs/wip/m87-exit.md is not named.
6. The pilot's path with the mouse at 1536x730, scale 1.25, drawn, on a release build of 4002f06c: open, change, Exit -> dialog, Esc = Stay, Exit -> dialog, Leave -> closed and the flight camera back; open, change, Exit -> Save without a name -> stays with the name field focused; name typed, Exit -> Save -> the warning question -> Save as it is -> posted, closed; open, no change, one Exit press -> closed. Proof: `node tools/bench/scripts/m87-exit-path.mjs http://localhost:7500/en d752c7bd <out.json>` (serve-csp.mjs on the build) - PASS, 15 of 15 (evidence/2026-12-20/m87-exit/path-head.json). Negative control: the same probe against https://gsfpv.flyreelstudio.eu/en with &render=off - FAIL at 1.exitAsks: no dialog, the bar stays, the line "The changes are not saved. Esc again leaves without saving" (evidence/2026-12-20/m87-exit/path-live-negative.json).

## Not verified

- The handles' remake was not seen in a browser with the drone card open (no probe opens the settings drone card before the editor); the mechanism is from the engine source (playcanvas 2.23.2 app-base.js tick, gizmo.js, entity.js). No person, phone or real controller took part.
- The path's change was made by the mouse with Add gate and a click on the scene, not by a moved gate: the probe's drag took the y arrow but pulled it along the x axis, so the gate did not move and the probe fell back to Add gate (recorded as "drag move/y then add"). Moving by an arrow is covered by edit4a-probe, not by this run.
- The Save in the path was answered by a Playwright stub of POST /api/tracks (201, id, version, editToken); no real API took part. Nothing was saved, sent or created on the live site (round 2 is skipped there).
- The live negative control holds the live code (before this train), not a build of 5d1ea0fb as the lane prompt asked (one build a stage); it ran with &render=off, so its change was Add gate.
- R-0002's "reading 'layers'" repair: not seen in a browser (see above).

## For the lead

- Files outside apps/fly/src/course/editor*: apps/fly/src/app/builtin/course.ts (closeEdit only in S1; one import line).
- S2, outside the owned files: tools/bench/test/edit4b-review.test.ts (its regex of the `overlay` line now includes `exitAskOpen()`), tools/bench/scripts/edit4a-probe.mjs (R.escTwice also counts the Exit dialog as an Esc that leaked from a drag), packages/i18n/locales/fly/course/{en,es,pl,ru}.json (six `course.edit.exit.*` keys added, `course.edit.unsaved` removed).
- S3, outside the owned files: tools/bench/test/edit4s-fixes.test.ts line 133 and tools/bench/test/save-dialog.test.ts line 183 (their regexes of the askSave call now carry `, onSaved`); apps/fly/src/app/builtin/course.ts saveMine (a fourth parameter `onSaved`, passed through askSave and run at the end of a save that went through; the only caller that gives it is saveForExit), tools/bench/scripts/m87-exit-path.mjs (new probe), evidence/2026-12-20/m87-exit/.
- Seen in the picture, not repaired (older than this lane, needs its own drawn check): at 1536x730 the editor's top bar lies over the page's right-hand row (the Share button and the icons above it are cut); a line "Walls built ... Now the course is being built" stays under the bar after the course is made.
- Deploy: page only. Live checks after the deploy: m87-exit-path.mjs against the live site (rounds 1 and 3 must PASS; round 2 is skipped on live).

## Review

Independent check of 7ee5ab63 (full text: U:/Temp/gsfpv-train4/reviews/m87-exit.md). Verdict: SHIP, no blocker or major.
- Reviewer's own mouse probe (1536x730, scale 1.25, pointer lock, render off) on a release build of 7ee5ab63: 15 of 15
  PASS (10 open/Exit cycles closed by one press, 0 'layers' errors; dialog; Stay button, cross, Esc stay; Esc in the
  editor asks; Leave closes and drops the change; Save without a name stays; Save with warnings -> Save as it is ->
  closed). A throw forced in the middle of EditView.dispose (served chunk patched in the probe, not committed): the bar
  is gone, the camera is back, the throw is logged, reopen and Exit work.
- Negative controls: the same probe on a build of the 5d1ea0fb sources fails at the first Exit with changes (the old
  two-press line) and, with the forced throw, leaves the bar and the camera override for good (the owner's report);
  neg_control.py --ref 5d1ea0fb on m87-exit.test.ts: NEG OK.
- The 'layers' source checked in playcanvas 2.23.2 (Entity's default app is the current app, set on each tick; Gizmo
  makes its entities without an app; only the drone card's app is destroyed while the page lives).
- Gates: typecheck, vitest (6439 passed), architecture, i18n PASS; a6-reference holds; b18 FAIL names only base files
  this lane never touched (docs/wip/in-direction-spec.md, in-keys-plan.md, sonic-beacon-plan.md, sonic-keys-plan.md,
  sound2-plan.md, tools/security/untrusted_scan*.py).
- Minors: W A S D E Q, F and Home still reach the editor's camera behind the open Exit dialog (exit-dialog.ts:55, the
  view's listener comes first); R-0002's drone card trigger not reproduced in a browser (the 10-cycle probe gives 0 on
  both builds); the unit throw test holds closeEdit's use of closeInOrder by regex; Claims numbered out of order.

## Cost notes

- S1: most turns went to mapping the minified `lT` and finding which entity has a dead app (engine globals); the live bundle at the error columns settled the class in one fetch, the engine's gizmo.js and app-base.js the owner.
- S2: most turns went to finding where the old two-press line and the dialog's look live (life-ask.ts, texts.ts, two older tests that pin the overlay line); a list of the tests that pin course.ts lines would have saved three turns.
- S3: most turns went to waiting (two builds, a drawn run behind the shared GPU lock, the gates killed at 20 min on a loaded machine) and to the Save round (the warning question); an undrawn run first on the build found the Save dead end cheaply; a probe that judges the save hooks from the start, and the gates started at once in the background with the 2 h limit, would have saved four turns.
- Review: most time went to waiting (two release builds about 5 min each, the gates 25 min); patching the served chunk by a Playwright route gave the forced-throw run without a third build.
