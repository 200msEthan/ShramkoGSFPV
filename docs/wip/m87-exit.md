# Lane m87-exit (train 6, car 15)

The owner's message 87 of 2026-12-20: "On the course editing page, in the top panel, I press Exit and it does not exit.
Nothing, the panel just stays. I cannot leave this editing mode." Branch m87-exit from origin/main 88d41c41.
Diagnosis read: U:/Temp/gsfpv-m87/diag-course.md part 3. Plan: docs/wip/t6-plan.md.

## Status

- [x] S1 (points 1, 2, 5): closeEdit always closes, top bar first; the cause of R-0002's "reading 'layers'" repaired; tests + negative control. Commit: see git log "m87-exit S1".
- [ ] S2 (points 3, 4): Exit closes on the first press; unsaved changes ask Save / Leave without saving / Stay (en es pl ru, mouse and keys, Esc = Stay); Esc in the editor = Exit; the arm switch line kept (words checked).
- [ ] S3 (points 6, 7): the pilot's path with the mouse at 1536x730 (scale 1.25) on a release build of the head, one JSON, one picture; the same probe on a build of 5d1ea0fb fails at the first Exit with changes; gates; status file complete.

## Progress

S1 done. Notes for S2:
- The ask today: `ask('exit', t('course.edit.unsaved'))` in `command` (course.ts, the 'exit' branch); `ask` is also used for row loads (`course.edit.unsavedAgain`), leave that one alone.
- Exit button: bar-place.ts `{ id: 'exit', press: { code: 'Escape' } }` -> top-bar.ts host.key -> applyKey -> editorKey Escape -> command('exit').
- Save path: `saveMine(name, title)` (needs a name: `panel.askName()`), `saveAll()`.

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

## Not verified

- The handles' remake was not seen in a browser with the drone card open (no probe opens the settings drone card before the editor); the mechanism is from the engine source (playcanvas 2.23.2 app-base.js tick, gizmo.js, entity.js). No person, phone or real controller took part.

## For the lead

- Files outside apps/fly/src/course/editor*: apps/fly/src/app/builtin/course.ts (closeEdit only in S1; one import line).
- Deploy: page only.

## Cost notes

- S1: most turns went to mapping the minified `lT` and finding which entity has a dead app (engine globals); the live bundle at the error columns settled the class in one fetch, the engine's gizmo.js and app-base.js the owner.
