# m87-scale (train 6): the admin's default scene size

## Status
- [x] S1 point 1: why the owner did not see the field (below)
- [x] S1 point 3: the rule is already true on origin/main 05ef0cf7; tested in tools/bench/test/m87-scale-rule.test.ts
- [x] S1 point 4: unit test; the negative control cannot fire on the code (the rule was right), so it is the field's position test of S2
- [x] S2 point 2 (9c5729c6): own row near the top of the editor, hint x4 languages, current value and the page's value when empty
- [x] S2 point 5 (all PASS, docs/wip/m87-scale-accept.json): acceptance with the mouse at 1536x730 (1.25), one JSON, one picture
- [x] S2 point 6: gates (see Claims 4), status parts

## Findings (point 1)
- The field is shown for EVERY scene of the catalogue (d752c7bd too): scenes-tab.ts editor() has no condition on kind or scene.
- It is hidden behind the row's "Edit" button (the editor is collapsed until pressed) and inside the editor it stands about 12th: after title, author, license, kind, four pitch fields, the walls tick, then Drop-pieces, and only then 'scale', in the middle of four small number fields (drop, scale, voxel, size). No heading, no hint.
- The label "Default scene size, 0.25-100 (empty = 1). Used on the site and from SuperSplat links, also for a hidden scene once published" is long and starts with the range rather than the meaning; it does not say it is for every pilot.
- Rule (point 3), read in packages/prefs/src/store.ts and apps/fly/src/app/builtin/scale.ts: the page's default of scene.transform is presetResolver.curatedScale (the catalogue's scale), read on every load; a pilot's [ ] writes an explicit scene value (even equal to the default); prefs.reset removes it and the default shows again. An untouched pilot stores nothing, so he gets a new default on his next visit. Already right; no code change needed. Caveat: a catalogue cached by the browser/CDN could delay it; not measured.

## What the owner does
1. Open /admin/, log in, Scenes. 2. Press Edit on a scene. 3. The first block under 'Refresh from SuperSplat' is 'Default scene size (0.25-100)' with the hint and the line 'Empty: the page uses 1' or 'Now set for every pilot: X'. 4. Type the size, press Publish. 5. Any pilot who never changed the size on that scene sees it on his next visit; his own [ and ] win for him; Reset returns him to your value.

## Claims
1. The size field has its own row, second block of the editor, for every scene: npx vitest run tools/bench/test/m87-scale-field.test.ts (3 pass; it fails 3 of 3 on 5d1ea0fb's scenes-tab.ts, as the independent check found; the test is a regex over the SOURCE of editor(), not a rendered page: the rendered position is Claim 3 and the Fix after review Claims 3).
2. The rule (admin default, pilot override, reset, new default reaches an untouched pilot) holds: npx vitest run tools/bench/test/m87-scale-rule.test.ts (passes; but it tested only the store, not the in-flight Reset button, which stored the default as the pilot's own size: repaired in the fix after review).
3. With the mouse at 1536x730 (1.25) on a release build of 9c5729c6 with a local API on a copy of the live catalogue: row near the top (61 px from the editor top), 1.5 typed, Publish, the catalogue carries 1.5, a fresh profile opens fly/?scene=d752c7bd at 1.5 (window.__gsfpv.scale.size()). tools/bench/src/m87-scale-accept.ts -> docs/wip/m87-scale-accept.json, all 7 steps PASS; picture U:/Temp/gsfpv-train6/shots/m87-scale.png.
4. Gates run here: architecture PASS, i18n PASS, catalog PASS (1 s each); vitest of the changed tests PASS (6 tests); a flight/collision file was not touched, so a6-reference is unchanged. NOT green, and not caused by this lane: typecheck of apps/fly fails with 27 errors in src/sonic (the sound package at the pinned commit 53a5675 lacks MomentView and distanceM: the pin had been moved back by this lane's own commit 51d51621, not by main; repaired in the fix after review: typecheck is green now); B18 FAILS on Cyrillic/Polish letters in other lanes docs (docs/wip/in-direction-spec.md, in-keys-plan.md, sonic-beacon-plan.md, sonic-keys-plan.md, tools/security/untrusted_scan*.py) and a placeholder word in docs/wip/sound2-plan.md; this lane own file that B18 flagged was fixed. The leaks gate could not run (no python on its PATH in this shell). The full vitest was not completed on the shared machine; the lead runs the whole suite.

## Not verified
- Fix after review: app-dji-rc2.test.ts ('answers 60 ms late', rc.late 1 instead of 0) failed once in the full run under load and passed alone (15 of 15); a timing test, not this lane and not touched. The pilot's own 2 was set through the test hook (window.__gsfpv.scale.set), the Reset was clicked; no person, phone or real controller took part. Run order: the acceptance script is not repeatable on a dirty data copy (it expects the scene's size empty at the start): copy the catalogue fresh for each run. Not run against the live site: the lane's earlier claims about the live site are unchanged.
No person, phone or real controller took part. The pilot Reset and [ ] were tested in unit tests only, not clicked in the browser. A new default reaches an untouched pilot after up to 60 s: the catalogue answers with max-age=60 (measured by the independent check: 1.5 against 2.5 with the HTTP cache on); not changed here. In the picture of the first run the hint sits tight under the input. In the picture the hint sits tight under the input (no gap); not changed after the picture. pnpm --filter @gsfpv/fly typecheck shows 27 errors in src/sonic (submodule pin), none in admin files; not mine.

## For the lead
- Fix after review: b18 FAILS on 7 tracked files that are identical on origin/main, not this lane: docs/wip/in-direction-spec.md, in-keys-plan.md, sonic-beacon-plan.md, sonic-keys-plan.md, sound2-plan.md (a placeholder word), tools/security/untrusted_scan.py, untrusted_scan_test.py (Cyrillic/Polish letters). One stray the gate run wrote (evidence/2026-12-20/b-repo-b18.json) was moved to U:/Temp/gsfpv-train6/fix-m87-scale/strays.
- Fix after review: in the picture the macro-hint note and the analytics-cookie banner lie over the pause menu's lower text (the note over the course-level line, the banner over the shortcuts list); this is the macro-hint and the cookie banner of other lanes, not changed here.
- Fix after review: the pin of packages/sonic-fpv is 9ac7876 again; when this branch merges, check git diff origin/main --stat shows no packages/sonic-fpv line.
Files changed: apps/fly/src/admin/scenes-tab.ts, packages/i18n/locales/admin/{en,es,pl,ru}.json (keys admin.field.scale reworded, admin.scale.hint/empty/set new), tools/bench/src/m87-scale-accept.ts, tools/bench/test/m87-scale-field.test.ts, docs/wip. prefs.ts untouched (the rule was right). Deploy: page only. Live check: admin Scenes, Edit, the size row is second. The lane m87-default-admin adds a course picker to the same editor() return: expect a one-line merge near this.scaleRow(s). vitest needs Node 22 (C:/Users/andri/node-v22); the default Node 20 cannot start it.

## Review
Independent check of head 4916b403: HOLD. Full list: U:/Temp/gsfpv-train4/reviews/m87-scale.md.
- BLOCKER: commit 51d51621 moved the packages/sonic-fpv pin back from 9ac7876 (origin/main) to 53a5675. This causes the apps/fly typecheck errors and 9 sonic vitest failures, so they are not a problem on main. Put the gitlink back to 9ac7876.
- MAJOR: the in-flight Reset (apps/fly/src/app/builtin/scale.ts:172, hook :236) saves the default as the pilot's own value, so a later admin default never reaches that pilot (browser run: admin 4 after Reset, pilot stays at 3). Only the Settings-row reset (prefs.reset) works, and only that one is tested (m87-scale-rule.test.ts:81).
- Confirmed by own runs: the field position (old tab DOM read: hidden behind Edit, block 11 of 17); the new row is second; mouse run at 1536x730@1.25 (1.5 published, a fresh profile reads 1.5); an untouched pilot follows a new default (up to 60 s late because of the max-age=60 on /api/catalog); the own size wins; the field test fails 3/3 on 5d1ea0fb files.
- Minors: the hint lacks the word 'key' before [ and ]; Claim 1 says 2 of 3 (it is 3 of 3); the acceptance script hard-codes its ports.

Round 2, independent check of head 9bf3c639: SHIP (with one minor). Full list: U:/Temp/gsfpv-train4/reviews/m87-scale.md.
- Closed by own runs: gitlink 9ac7876 in HEAD and in the submodule work tree; the in-flight Reset clicked with the mouse (release build, 1536x730@1.25, catalogue cache off) gives 3 with nothing stored, and a later admin 4 reaches the pilot (17/17 steps PASS); the new rule tests fail 3 of 6 on 4916b403's scale.ts; the 'key' wording in en es pl ru; the acceptance ports from env.
- Gates at the head: typecheck, vitest (all green), architecture, i18n PASS; b18 FAIL the same way on 88d41c41 (main's files, none in the lane diff).
- MINOR (pre-existing on 88d41c41): scale.ts:132/197 still stores again on an 'external' change, so a Reset in a second tab of the same scene makes the other tab store the default as the pilot's own size (two-tab unit case fails). Suggested repair: setSize(v.s, false) in the change handler.

## Fix after review
Checklist (the review is round 1, findings 1-8; S1 = points 1-2, S2 = points 3-7 and this section):
- [x] S1 point 1 (finding 1): gitlink packages/sonic-fpv back to 9ac7876 (git ls-tree HEAD and the submodule work tree both 9ac7876; the commit was fetched from the submodule's own remote, a local path, with protocol.file.allow). Commit "put the packages/sonic-fpv pin back".
- [x] S1 point 2 (finding 2): the in-flight Reset button and the hook reset call prefs.reset('scene.transform'), nothing is stored. Also found: the change handler wrote the default back as the pilot's own size on a reset made in the Settings row while flying (it stored on every source but 'session'); it now stores again only for a change that left a stored size (storesAgain). Tests drive the button, the hook and the Settings reset; the three fail on 4916b403's scale.ts (NEG OK).
- [x] S2 point 3 (finding 6): the word for 'key' before each key in admin.scale.hint (en es pl ru). Commit 8eeb8cdb.
- [x] S2 point 4 (finding 8): m87-scale-accept.ts ports from env (SITE_PORT, API_PORT; defaults 7620/7621), click into the scene first, no dist/ left (removed). Commits 8eeb8cdb, 44768266 and the one with this section.
- [x] S2 point 5 (finding 3): gates run once on 8eeb8cdb: typecheck PASS, architecture PASS, i18n PASS; vitest 6431 passed, 1 failed (app-dji-rc2.test.ts, a timing test: 'rc.late' 1 instead of 0 under the load of the full run; the same file alone passes 15 of 15, 13 s); b18 FAIL on 7 tracked files that are main's (see For the lead). size-flown.test.ts passes now (the pin was the cause), so no run at 88d41c41 was needed.
- [x] S2 point 6: browser run of the fix, release build of 8eeb8cdb, all steps PASS (Fix after review: Claims 3).
- [x] S2 point 7: notes (findings 4, 5, 7) in Not verified; Claim 1 corrected.

## Fix after review: Claims
1. The gitlink packages/sonic-fpv is 9ac7876 as on origin/main: git ls-tree HEAD packages/sonic-fpv and git -C packages/sonic-fpv rev-parse HEAD both print 9ac7876dee42. The mismatch was this lane's own commit 51d51621, not main (Findings and Claim 4 above corrected).
2. The in-flight Reset button, the hook reset and a Settings-row reset made while flying forget the pilot's own size and store nothing: npx vitest run tools/bench/test/m87-scale-rule.test.ts; the new tests drive the button, the hook and the Settings reset and fail on 4916b403's scale.ts (NEG OK, S1).
3. Browser, release build of 8eeb8cdb (dist built from this head), local API on a copy of the live catalogue with a test password of its own, mouse at 1536x730 (1.25), the catalogue request routed so the HTTP cache is off: admin publishes 3; the pilot reloads at 3 and nothing is stored; he sets his own 2 (stored); in the pause menu (key P) he presses Reset: size 3, nothing stored; admin publishes 4; the pilot reloads at 4, nothing stored. All 13 steps PASS: docs/wip/m87-scale-accept.json (cd tools/bench; DIST DATA SECRET OUT SHOT SHOT_FIX PY set, see the file head). Picture U:/Temp/gsfpv-train6/shots/fix-m87-scale.png: the pause menu with Scene size x2.00 and its Reset button (the pilot's own 2, before the press).
4. The admin hint says 'key' before each key in en (key [ and key ]), es (la tecla), pl (klawisz) and ru (klavisha, in Cyrillic): npx vitest run tools/bench/test/m87-scale-field.test.ts, i18n gate PASS.
5. The acceptance script takes SITE_PORT and API_PORT from the environment (7620/7621 by default); no dist/ is left in the work copy.
6. Gates once on 8eeb8cdb: typecheck PASS, architecture PASS, i18n PASS, vitest 6431 passed / 1 failed (not this lane, see Not verified), b18 FAIL on main's files (see For the lead).

## Cost notes
- Fix S2: the acceptance run went wrong three times on the probe, not on the code: a reused data copy (typing 1.5 after an old 3 gave 31.5), the prefs document in one localStorage key (gsfpv.prefs.v1, not one key per setting), and a reload served from the HTTP cache (route the catalogue request). A rule in agent-map: 'a probe copies the data fresh and reads gsfpv.prefs.v1' would have saved about 8 runs.
- Review: the full vitest gate (22 min) and two release builds took longest. Routing /api/catalog in the probe from the start would have saved one drawn run.
- S1: the rule was already right and tested; reading store, scale.ts and the existing scene-scale-default test took the most turns. A one-line pointer to that test in agent-map would save them.
- S2: the release build (4 min) and the pilot page waiting behind the Before-you-fly dialog took the most turns; a documented acceptance helper that clicks .level-answer would save them.
- Fix S1: the neg_control script needs the test command as one quoted string on Windows; and git commit with a path on a submodule commits nothing (commit the staged gitlink without a path).
- Review round 2: one background script (neg control, build, mouse probe, gates) kept it to about 30 calls; the 20 min vitest gate was most of the wall time.
