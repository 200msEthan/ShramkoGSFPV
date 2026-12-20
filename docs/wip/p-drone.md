# p-drone (train 5, car 13): a drone's settings where a pilot looks for them, saved to a file and back

Item R-20261115-0001. Pilot: "manual camera angle support. set it to 0 degree for cinematic flying?"
Base: origin/main 05ef0cf772c376e940019b711dda8f8626ab9e75 (branch p-drone made from it on 2026-12-20).
Temp: U:/Temp/gsfpv-train4/p-drone. Ports 8160-8179.

## Status

- [x] S1 THE READ (this file; no code) - cc361c03
- [x] S2 THE PAGE: decision 1 and 2 in en, es, pl, ru; unit tests (one value both ways; the data line on the page); negative control on the base - 1e35f92a
- [x] S3 THE FILE: decision 3 and 4; pure tests in packages/prefs (save, change, Replace brings every value back; empty profile; brought-in drone whole; all-settings file and broken file messages; existing name asks); negative controls - 27eeb04a
  - [x] S3a the pure file in packages/prefs/src/io.ts (droneFileOf, droneFileName, fileKindOf, droneConflicts; planImport: a drone file touches its drone only) + packages/prefs/test/drone-file.test.ts 7 PASS, NEG OK on the base - afb03520
  - [x] S3b the page: Save this drone to a file / Load a drone from a file on the Drones page, shared save/read/preview code with Settings, Data; locale keys; tools/bench/test/p-drone-file.test.ts 6 PASS, NEG OK on afb03520
- [x] S4 THE ACCEPTANCE BY MOUSE: tools/bench/scripts/p-drone-accept.mjs local PASS, live FAIL on step 1; four pictures; gates; dist removed; tree clean; owner and lead parts - probe 8bd22650, hint fix 8843aaf0
  - [x] probe committed (8bd22650); release build of 8bd22650 (Node 22: the shell's default node is 20.10, too old for vite) served on 8160
  - [x] local run: drones, level, save, settings, load, where: all PASS (U:/Temp/gsfpv-train4/p-drone/accept-local.json)
  - [x] the pictures showed the drone file's preview still saying "Replace: this browser gets exactly the file's settings" (wrong for a drone file): fixed with drone.file.modeHint (importPreviewParts option modeHint); p-drone-file.test.ts 6 PASS, NEG OK on 8bd22650 - 8843aaf0
  - [x] live run (https://gsfpv.flyreelstudio.eu): drones FAIL (the Drones page opens, "This drone's settings" is missing), every later step FAIL; nothing saved there; /api/e POSTs aborted in the browser
  - [x] gates typecheck,vitest,architecture,i18n,b18,leaks,catalog (result under Claims 7: all pass but b18, which names only files on the base); server killed; dist removed; tree clean

### S4 done (2026-12-20)

Pictures (U:/Temp/gsfpv-train4/shots, each looked at once):
- p-drone-1536x730.png: the Drones page with "This drone's settings: BetaFPV Pavo20 Pro class, 3S", Camera uptilt 0 with its hint, FOV 115, crash 4 m/s, "All settings of this drone", both data lines and the two file buttons, nothing over them.
- p-drone-1366x768.png: the same part, the data line on one line, whole, the 3D stage below it.
- p-drone-844x390.png: a short phone-like window: the data line wraps to two lines, whole, the two file buttons under it, nothing covers them.
- p-drone-load-preview.png: the second computer before the load: angle 20, the preview "Import gsfpv-drone-betafpv-pavo20-pro-class-3s-2026-12-20.json", one change camera.uptiltDeg -> 0, Replace / Merge, Import / Cancel (taken before the hint fix: it shows the old all-settings hint).

### S1 findings (read 2026-12-20 on the base)

**Settings of scope 'drone' (18, from packages/prefs/src/defs):**

| id | group | type | advanced |
|---|---|---|---|
| camera.fovDeg | camera | number 70..150 deg | no |
| camera.uptiltDeg | camera | number 0..50 deg (0 allowed already) | no |
| physics.vCrash | crash | number 2..10 m/s | no |
| physics.vCrashGround | crash | number 2..12 m/s | no |
| drone.payload | drone | enum (picker, url) | - |
| physics.twr | drone | number | yes |
| physics.tauMs | drone | number | yes |
| physics.dragScale | drone | number | yes |
| physics.ductDrag | drone | number | yes |
| physics.propInertia | drone | number | yes |
| physics.propWash | drone | number | yes |
| physics.idlePct | drone | number | yes |
| level.angleLimitDeg | flight | number | yes |
| level.strength | flight | number | yes |
| level.horizonStrength | flight | number | yes |
| tune.pid | tune | json (pid) | no |
| tune.rates | tune | json (rates, own editor) | no |
| tune.throttle | tune | json (throttle) | no |

**The rows on the Drones page (three of the allowed four):**
1. camera.uptiltDeg - the pilot's own question (R-20261115-0001).
2. camera.fovDeg - the other half of "how the picture looks"; cinematic pilots change both together.
3. physics.vCrash - "it crashes too easily" is the most common physics wish in the feedback; one number, plain.
The fourth slot stays empty on purpose: tune.rates / tune.pid / tune.throttle are JSON with their own editor
(ui/settings/rates-editor.ts) and the Betaflight import; a copy of that editor on the Drones page would be a
second control. They stay behind "All settings of this drone", with the advanced physics rows.

**How the Drones page is built:** apps/fly/src/ui/drone.ts class DronePicker (a screen, `.screen.drones`):
head + close x, sourceNote, the tune line, the 3D stage slot, then `.drone-grid` of cards (one per PRESETS id,
the current one `.selected`, buttons drone-keep / drone-pick / drone-view3d / drone-tune). It gets `store`
(PrefsStore) already. Opened only from apps/fly/src/app/builtin/drone.ts (menu item pause.drone). The new part
"This drone's settings" goes between the tune line and the stage, for the drone in use (`current`); the data
line sits right under it, never folded.

**The control:** the Settings number row is SettingsScreen.numberControl (ui/settings/screen.ts 342-381, private:
a range + a number field, snap(), boundsOf, formatNumber, unitSymbol). Plan for S2: move it to an exported
function (ui/settings/number-control.ts) that both the Settings screen and the Drones page call: one control,
one write path (pilotSet on the store), and both refresh from store.onChange, so a change in either place shows
in the other at once. screen.ts is outside the owned files: listed under For the lead.

**"All settings of this drone":** openSettings(ctx, focus) in app/builtin/settings.ts opens the screen and
focusRow(id) opens that row's group; the screen already has a drone bar for drone-scope rows (droneBar). There
is no filter by scope. Plan for S2: the link opens Settings with focus on camera.uptiltDeg (the Camera group:
fovDeg + uptiltDeg, with the drone bar), and the screen's search gets the drone-scope rows. Decide in S2 between
(a) focus only and (b) a small `scope: 'drone'` view option of SettingsScreen; prefer the smaller one that is
still true to "opens Settings on the rows of scope 'drone'".

**The existing file of all settings:** Settings, Data (ui/settings/data.ts): Export = `store.exportFile()` (a
PrefsFile: `{format, version, app, savedAt, settings:{global,drone:{<droneId>:{id:value}},scene}, collections,
exportedAt, origin}`), named `exportFileName(now)` = gsfpv-settings-YYYY-MM-DD.json, through an `<a download>`
blob. Import = a hidden file input, JSON.parse, `store.previewImport(json, mode)` -> planImport (packages/prefs
src/io.ts) -> the preview (importSummary, changes list, Replace / Merge radio) -> `store.importFile`.
parseDocInput refuses a wrong format with 'not-a-settings-file', a newer version with 'newer-version'.

**DANGER found:** planImport 'replace' sets `next.settings = settings`: a file with one drone inside, imported
with Replace, would wipe every other setting. So the one-drone file needs its own rule in planImport: a file
marked as a drone file (`kind: 'drone', drone: <id>`) with Replace replaces THAT drone's entries only, global and
scene settings and collections untouched. Put in planImport itself, so Settings, Data's import of a drone file
is safe too (one mechanism). An old page (without the marker) would treat it as a full file: its preview lists
the removals first, so nothing goes without the pilot's press; noted for the lead.

**A drone brought in from Betaflight `diff all`:** app/builtin/import.ts does not create a new drone: it writes
tune.rates, tune.pid, tune.throttle as entries of scope 'drone' for the drone in use (pilotSet ... {drone}).
So "the drone's own definition" is exactly those entries: they travel whole inside the drone file, nothing extra.

**Decision 4 against the code:** drones are the fixed PRESETS (DRONE_IDS); a pilot cannot make a drone with a
new name. "A name that exists" therefore means: the pilot already has own settings for that drone that the file
would change. The page asks first: Replace mine, Save mine to a file first (then replace), or Cancel. "Keep
both under a new name" has no place in the code (no custom drones): the copy kept is the saved file. One line
under For the lead.

**The file of one drone (S3):** `exportFile`-shaped PrefsFile with `settings: {global:{}, drone:{<id>:{...}},
scene:{}}`, `collections: {}`, plus `kind: 'drone'`, `drone: <id>`, `droneName`. Name:
`gsfpv-drone-<preset-id>-YYYY-MM-DD.json`. Save: showSaveFilePicker where it exists (the page names the file),
else the same blob download as Settings, Data (shared function moved out of data.ts) with the line "in the
folder where your browser keeps downloads".

### S2 done (2026-12-20)

- ui/drone-settings.ts: "This drone's settings: <drone>" on the Drones page, between the tune line and the 3D stage: camera.uptiltDeg (with the hint "0 deg is a level camera, for cinematic flying"), camera.fovDeg, physics.vCrash; then "All settings of this drone"; then the two data lines (always in sight).
- ui/settings/number-control.ts: the number control moved out of SettingsScreen; both places call it, write with pilotSet, refresh on store.onChange.
- SettingsScreen option scope 'drone' (a line "Only the settings of <drone>." with "Show all settings"); openSettings(ctx, focus, 'drone').
- Texts: new namespace packages/i18n/locales/fly/dronepage (own folder, so no merge conflict on fly/en.json with other lanes).
- Test tools/bench/test/p-drone-page.test.ts: 4 PASS; NEG OK on the base (the drone-only view: expected 85 to be 18; the part missing). vitest --changed origin/main: 61 files, 661 tests PASS. typecheck apps/fly and tools/bench: 0. architecture: ok.

### S3 done (2026-12-20)

- packages/prefs/src/io.ts: DroneFile = the settings file (same format and version) with `kind: 'drone'`, `drone`, `droneName`, only `settings.drone[<id>]`, `collections: {}`. droneFileOf(exportFile, id, name); droneFileName -> `gsfpv-drone-<name slug>-YYYY-MM-DD.json` (UTC); fileKindOf -> drone / settings / other(error); droneConflicts(report, id) = the pilot's own values the file changes or removes. planImport: a drone file touches its drone only (Replace swaps that drone's entries, Merge puts over them; other entries in the file are reported 'not this drone'; collections untouched), so Settings, Data's import of a drone file is safe too.
- apps/fly/src/ui/settings/file-io.ts (new, shared): downloadJson, saveJsonFile (showSaveFilePicker where it exists, else the download; AbortError = 'Not saved.'), readJsonFile, importPreviewParts (the preview moved out of data.ts). data.ts now calls these: one mechanism.
- apps/fly/src/ui/drone-file.ts (new): the two buttons under the data lines, the line of what happened (role=status), the preview. A file with own values that would change: the line "You have your own settings for X: N of them will change...", apply reads "Replace mine", "Save mine to a file first" beside it; nothing is written before the press. After a load of another drone: "Fly <drone>" (the card's own pick).
- Texts: 14 keys drone.file.* in fly/dronepage en, es, pl, ru.
- Checks: drone-file.test.ts 7 PASS + p-drone-file.test.ts 6 PASS (+ p-drone-page 4); NEG OK for both; typecheck apps/fly, tools/bench, packages/prefs 0; vitest --changed origin/main 134 files, 1632 PASS; architecture ok.
- S4 note: headless Chrome has showSaveFilePicker; the probe must delete it with an init script (or answer its dialog) to read the bytes from the downloads folder.

## What the owner does

1. Open the simulator, click into the scene, press Escape, click "Drones": under "This drone's settings" the first row is Camera uptilt; type 0 (or drag the slider to the left): the view in flight is level at once, and Settings, Camera shows 0 too.
2. Read the line under it: the drones and their settings are kept in this browser on this computer; the file of everything is in Settings, Data.
3. Click "Save this drone to a file": Chrome/Edge open the save dialog (choose a folder; the page names the file), other browsers put gsfpv-drone-<drone>-<date>.json in the downloads folder and say so.
4. On another computer (or another browser): Drones, "Load a drone from a file", choose that file, read the list of changes, click Import: the row shows 0 and the drone flies with it; if you had your own values for that drone it asks first ("Replace mine" or "Save mine to a file first").

## Claims

1. The Drones page shows "This drone's settings" with the camera angle first (then FOV, crash speed), the same setting as Settings, Camera, one value both ways. Proof: `npx vitest run tools/bench/test/p-drone-page.test.ts` - 4 PASS (NEG OK on the base, S2).
2. The line about where the data is kept is on the Drones page, in sight, whole at 1536x730, 1366x768 and 844x390. Proof: p-drone-page.test.ts and the probe's steps drones and where - PASS.
3. A drone saved to a file and loaded with Replace gets every value back; into an empty profile it arrives with its settings; a Betaflight-imported drone (tune.* entries) travels whole; a file of all settings and a broken file say what they are; a drone with own values asks first. Proof: `npx vitest run packages/prefs/test/drone-file.test.ts tools/bench/test/p-drone-file.test.ts` - 7 + 6 PASS (NEG OK on the base and on afb03520 / 8bd22650).
4. By the mouse in a release build: angle 0 on the Drones page, the flight's camera level (session.cameraUptiltDeg 0), the saved bytes on disk hold kind drone and angle 0, Settings shows 0, a fresh browser loads it and flies at 0. Proof: `node tools/bench/scripts/p-drone-accept.mjs http://localhost:8160 U:/Temp/gsfpv-train4/p-drone/accept-local.json` (release of 8bd22650) - pass true, 6/6 PASS.
5. The live site (before this lane) fails it: same command with https://gsfpv.flyreelstudio.eu - pass false, drones FAIL (part missing).
6. A drone file's preview says Replace touches that drone only. Proof: p-drone-file.test.ts - PASS, NEG OK on 8bd22650.
7. Gates on be703e1a: `gates.py --only typecheck,vitest,architecture,i18n,b18,leaks,catalog` - typecheck, architecture, i18n, catalog PASS; vitest 540 files / 6407 tests PASS, 6 files FAIL only on `spawn python` ENOENT (this shell had no `python`, only `py`); with Python 3.11 on PATH those 6 files 29/29 PASS and `--only leaks` PASS. b18 FAIL only on files that are on the base unchanged (docs/wip/in-direction-spec.md, in-keys-plan.md, sonic-beacon-plan.md, sonic-keys-plan.md, tools/security/untrusted_scan*.py; placeholder in docs/wip/sound2-plan.md); docs/wip/p-drone.md is not named.

## Not verified

- No person, phone, real controller or second real computer took part: "another computer" is a fresh headless browser context with an empty profile.
- The save dialog path (showSaveFilePicker) is covered by a unit test with a fake dialog only; the probe removes the dialog so the bytes land in its own folder, as in Firefox/Safari.
- The release build checked by mouse is 8bd22650; the hint fix 8843aaf0 (one text in the load preview) is checked by unit test, not by a new build.
- Settings, Data importing a drone file still shows the all-settings hint (planImport itself keeps it to that drone; only the text is generic).

## For the lead

- The Drones page now has "This drone's settings: <drone>": camera angle (first, hint "0 deg is a level camera, for cinematic flying"), FOV, crash speed, "All settings of this drone" (Settings showing only the drone's 18 rows), two lines in sight: kept in this browser on this computer, save the drone to a file to move it; the file of everything is in Settings, Data.
- The file: gsfpv-drone-<drone name slug>-YYYY-MM-DD.json, the settings file's own format (gsfpv-prefs, same version) with kind "drone", drone, droneName, only settings.drone[<id>], collections {}; planImport keeps a drone file to its drone (Replace never wipes the rest).
- Live check to add (read only, nothing stored on the site): p-drone-accept, `node tools/bench/scripts/p-drone-accept.mjs https://gsfpv.flyreelstudio.eu U:/Temp/p-drone-live.json` - must pass after deploy.
- Files outside the owned list: apps/fly/src/ui/settings/screen.ts (number control shared, scope 'drone' view), apps/fly/src/app/builtin/settings.ts (openSettings scope param), apps/fly/src/ui/drone-tune.css, new apps/fly/src/ui/settings/number-control.ts and file-io.ts (data.ts uses them: one mechanism), new locale namespace packages/i18n/locales/fly/dronepage.
- Decision 4: there are no custom drones, so "keep both under a new name" is "Save mine to a file first"; after loading another drone the page offers "Fly <drone>" rather than switching silently.
- Deploy: the page only.
- Gate b18 fails on files already on origin/main (other lanes' docs/wip plans, tools/security/untrusted_scan*.py), not on this lane's files: Claims 7.
- Answer for the pilot: "Yes. Open Drones from the pause menu: the first setting there is Camera uptilt; set it to 0 for a level, cinematic camera. Each drone keeps its own angle, and Save this drone to a file keeps it with you."
- Not verified: no person, no second real computer; the save dialog only in a unit test.

## Cost notes

- S4: about 35 replies; the probe passed on its first run, but the environment cost the most: the shell's node is 20.10 (vite needs 22: PATH=/c/Users/andri/node-v22 first), no `python` on PATH (gates' vitest/leaks need Python311 on PATH), and the gates take over 20 minutes on the shared machine (run them with `py -u` in the background with a 1 h limit). A lane-runner PATH with node 22 and python would save ten replies.

- S3: about 30 replies; moving the preview out of data.ts and the fake-DOM file input (a File and the private listeners) took the most. A fake-dom helper `choose(input, text)` would save three.

- S2: about 30 replies; finding how UI is tested without a DOM (tools/bench/test/helpers/fake-dom.ts) and the neg_control command form (npx needs one quoted string on Windows) took the most. A note in agent-map on both would save five.
- S1: about 12 replies; most went to reading io.ts / data.ts / drone.ts in full. A one-paragraph map of the prefs file flow in docs/agent-map.md would have saved three reads.
- Review: about 20 tool calls; the release build (about 5 minutes) and reading the diff took the most. Reusing the lane's fake-dom harness for the reviewer's own round trip made it cheap; a ready dist of the head would save the build.

## Review

Verdict: SHIP (independent check, 2026-12-20). Claims (a)-(e) hold: one number control and one pilotSet for both places; the drone file goes through planImport/sanitize and the shared preview; a load asks before it changes the pilot's own values; bad, hostile and out-of-range files are clamped or refused, and the page says so; the data line is true (localStorage), whole at three sizes, the same keys in en/es/pl/ru; no flight file changed, a6 PASS. The reviewer's round trip tools/bench/test/p-drone-review.test.ts: 5 PASS, NEG OK on the base. Mouse probe on a release build of 9d49d352: 6/6 PASS, now also checking that every button is at least 44 px. DOUBTs, none holding: no "keep both under a new name" (no custom drones; "Save mine to a file first" instead); a reserved drone id is reported as a file of all settings; Settings, Data shows the generic Replace hint for a drone file. Full notes: U:/Temp/gsfpv-train4/reviews/p-drone.md.
