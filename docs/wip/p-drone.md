# p-drone (train 5, car 13): a drone's settings where a pilot looks for them, saved to a file and back

Item R-20261115-0001. Pilot: "manual camera angle support. set it to 0 degree for cinematic flying?"
Base: origin/main 05ef0cf772c376e940019b711dda8f8626ab9e75 (branch p-drone made from it on 2026-12-20).
Temp: U:/Temp/gsfpv-train4/p-drone. Ports 8160-8179.

## Status

- [x] S1 THE READ (this file; no code) - cc361c03
- [x] S2 THE PAGE: decision 1 and 2 in en, es, pl, ru; unit tests (one value both ways; the data line on the page); negative control on the base - 1e35f92a
- [x] S3 THE FILE: decision 3 and 4; pure tests in packages/prefs (save, change, Replace brings every value back; empty profile; brought-in drone whole; all-settings file and broken file messages; existing name asks); negative controls - (S3b commit, see git log)
  - [x] S3a the pure file in packages/prefs/src/io.ts (droneFileOf, droneFileName, fileKindOf, droneConflicts; planImport: a drone file touches its drone only) + packages/prefs/test/drone-file.test.ts 7 PASS, NEG OK on the base - afb03520
  - [x] S3b the page: Save this drone to a file / Load a drone from a file on the Drones page, shared save/read/preview code with Settings, Data; locale keys; tools/bench/test/p-drone-file.test.ts 6 PASS, NEG OK on afb03520
- [ ] S4 THE ACCEPTANCE BY MOUSE: tools/bench/scripts/p-drone-accept.mjs local PASS, live FAIL on step 1; at most four pictures; gates typecheck,vitest,architecture,i18n,b18,leaks,catalog; dist removed; tree clean; owner and lead parts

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

(after S4)

## Claims

(after S2-S4)

## Not verified

(after S4)

## For the lead

- apps/fly/src/ui/settings/screen.ts (not an owned file): numberControl now calls the shared ui/settings/number-control.ts; new option scope 'drone' (the drone-only view).
- apps/fly/src/app/builtin/settings.ts (not an owned file): openSettings got a third parameter scope?: 'drone'. It and app/builtin/drone.ts now import each other (functions only, used at run time; architecture check ok).
- Decision 4: no custom drones exist, so "keep both under a new name" becomes "save mine to a file first".
- apps/fly/src/ui/settings/data.ts: its download and import preview moved to ui/settings/file-io.ts (shared with the Drones page; same ids, same texts).
- Decision 3 "is chosen": after a load of a drone other than the one in use, the page shows "Fly <drone>" (one press, the card's own pick) instead of closing itself, so the pilot reads what was loaded first.
- An old page reading a drone file treats it as a file of all settings: its preview lists the removals before anything is written.

## Cost notes

- S3: about 30 replies; moving the preview out of data.ts and the fake-DOM file input (a File and the private listeners) took the most. A fake-dom helper `choose(input, text)` would save three.

- S2: about 30 replies; finding how UI is tested without a DOM (tools/bench/test/helpers/fake-dom.ts) and the neg_control command form (npx needs one quoted string on Windows) took the most. A note in agent-map on both would save five.
- S1: about 12 replies; most went to reading io.ts / data.ts / drone.ts in full. A one-paragraph map of the prefs file flow in docs/agent-map.md would have saved three reads.
