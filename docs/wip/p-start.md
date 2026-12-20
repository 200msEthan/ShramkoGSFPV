# p-start (train 5, car 13): the scan's start in the good part, the pilot's own start

Items N-20261023-0001 and R-20261121-0002 (part B). Base: origin/main 05ef0cf772c376e940019b711dda8f8626ab9e75.
The submodule packages/sonic-fpv stays at 719aaf54 (its pin 9ac7876d cannot be fetched here; not this lane's).

## Status

- [x] S1 THE NUMBERS, no repair (this commit). Tool tools/bench/scripts/p-start-table.mjs (Node, render off, GET from the
      public CDN only), evidence/2026-11-19/p-start/s1-starts.json. rank = splat mass at the start / map median (the
      generator forbids rank < FORBID_SHARE 1); clear = free sphere radius (to 3 m); sides = horizontal rays >= 5 m of 8.

      | scan | walls | from | moved m | over ground m | cam in box | rank | poor | clear m | min side m | sides |
      |---|---|---|---|---|---|---|---|---|---|---|
      | f924b0f5 a39abad1 28ad27ed 98f74d54 143e76b0 a5d25fb4 5c0f892e | none | camera (no walls: placeStart does not run) | 0 | - | - | - | - | - | - | - |
      | 5012e205 | none (GSAF, unsupported) | - | - | - | - | - | - | - | - | - |
      | 593f8c06 | shipped | camera | 0 | 1.41 | yes | 2.31 | no | 1.4 | 3.34 | 3 |
      | c67edb74 | shipped | camera | 0 | 1.03 | yes | no map (compressed PLY) | - | 0.9 | 0.95 | 4 |
      | 70b50d42 | published | camera | 0 | 2.22 | yes | 95.8 | no | 2.2 | 2.92 | 4 |
      | 2f1ddf5f | published | around | 72.9 | 1.50 | no | 10.57 | no | 0.9 | 8.25 | 8 |
      | other scans with walls (not in the scans-open list): | | | | | | | | | | |
      | 0230d903 | published | camera | 0 | 2.29 | yes | 92.4 | no | 2.2 | 11.19 | 8 |
      | 1994c65c | published | camera | 0 | 1.25 | yes | 3727 | no | 1.2 | 4.35 | 5 |
      | 9baef54b | published | camera | 0 | 3.26 | yes | 620 | no | 2.1 | 2.57 | 4 |
      | ab5efa0e | published | line | 4.1 | 1.50 | no | 0.50 | YES | 0.4 | 0.45 | 4 |
      | ba7aa29d | published | camera | 0 | 2.44 | yes | 1274 | no | 1.9 | 4.03 | 5 |
      | d10c5638 | published | line | 13.0 | 1.50 | no | 0.23 | YES | 0.3 | 0.68 | 4 |
      | eb5f51dc | published | camera | 0 | 3.49 | yes | 25844 | no | 2.9 | 5.81 | 8 |
      | 887f27aa | shipped | camera | 0 | 2.10 | yes | 281 | no | 1.2 | 1.25 | 5 |
      | 39e63ce9 | shipped | camera | 0 | 1.78 | yes | 180 | no | 0.2 | 0.66 | 1 |
      | 7a475d38 | shipped | camera | 0 | 1.25 | yes | 13615 | no | 0.4 | 0.84 | 2 |
      | b11e45d1 | shipped | camera | 0 | 2.59 | yes | 20.9 | no | 2.5 | 5.34 | 8 |

      Poor today: ab5efa0e and d10c5638 (both moved down the camera's line by tails4). No scan of the scans-open list
      starts poor. 2f1ddf5f (Lublin): the start (92.35, 13.70, -104.01) stands 1.5 m over ground y 12.2, the LOWEST ground
      40 m round it (`--ground`: p10 12.8, p50 17.0; no column 2 m lower), so it is the street, not a roof; rank 10.6.
      d10c5638's start ground (18.25) has 44 % of the columns round it more than 2 m lower: likely a roof or a floater.
      Drawn run (tools/bench/scripts/p-start-s1-shot.mjs on the LIVE site, read only, one picture
      U:/Temp/gsfpv-train4/shots/p-start-s1-2f1ddf5f-above.png): from 45 m above, the red ring (the start) sits at the
      right edge of a red tiled roof beside a street of the dense town part; the Controls screen covered the left half.
      The live page places the same start as Node (92.35, 13.7, -104.01, heading -93.4): tails4's start is live.
      THE RESET KEY on 2f1ddf5f with the default respawn.target 'rewind': key R (keymap 'respawn.start', the pause menu's
      Restart, the crash card's "Back to start" button and the toast's R hint) is session.respawnStart -> the director's
      'start' -> session.spawn, whatever respawn.target says (live: R left the craft at the spawn; headless never armed, so
      the craft had not moved: the R-after-a-flight case is S4's). respawn.target only steers the AUTOMATIC respawn after a
      crash: 'rewind' puts the craft 5 s back along its path, so a pilot who crashed soon after a bad start is put back
      into the same bad place again and again; key Y does the same by hand. The way out is one press: key R.
- [x] S2 DECISION 1 (this commit). packages/collision/src/start.ts goodStart(col, place, poor, r): placeStart's place is
      kept when its tile is not poor; otherwise the nearest column (rings of 1 m, to START_GOOD_M 150 m) of a good tile
      with ground under it (looked for from 6 m over the place: the street, not a roof above), a free 1 m sphere at
      1.5 m over that ground and one side open 5 m; it faces its most open side of 8 (yawDeg; from 'good-part').
      apps/fly/src/session/start-map.ts poorAtOf / startMapNow: the generator's rule (mass < FORBID_SHARE x median, the
      walls' frame, the transform undone) from course/density.ts densityNow. session findSpawn applies it ONCE, when it
      places the start: a map not read yet (the course dialog starts the read) gives null, the start stays as today and
      is never moved later; the reset to the start (key R) uses the same this.spawn.
      Test tools/bench/test/p-start-good.test.ts (synthetic scan always; recorded maps + walls of 2f1ddf5f and 39e63ce9
      (kept, the same object) and d10c5638, ab5efa0e (moved onto a good tile) from the lane's U: cache, skipped where it
      is absent: scan data is not stored in the repo). neg_control on the base: NEG OK.
      The table again (`p-start-table.mjs --good`, evidence/2026-11-19/p-start/s2-starts.json): poor = none of 23 rows;
      moved by the map: d10c5638 5.44 m (rank 0.23 -> 3.16, yaw 0, all 8 sides open), ab5efa0e 2.69 m (0.50 -> 1.96);
      every other scan 0 m (2f1ddf5f stays at 92.35, 13.7, -104.01, rank 10.6).
      Found: start-map.ts must not import the @gsfpv/tracks index (it reaches the sound package; sonic-int-lazy failed),
      so it holds START_FORBID_SHARE = 1 with a test that keeps it equal to plan.ts FORBID_SHARE.
      apps/fly typecheck: 27 errors, all in src/sonic (the submodule checkout 719aaf54 is not its pin), none in this lane.
- [x] S3 DECISIONS 2 and 3 (3e2d7ad2 and this commit). The pose lives in a NEW per-scan setting scene.start (scope
      scene, json kind 'pose', shown pause, level expert; catalogue regenerated: docs/settings.md, features.json, README,
      llms.txt): {p: [x, y, z] metres in the scan's own coordinates (before Scene size), yawDeg (-180..180, atan2(dx,
      -dz)), v: the scan version} (packages/prefs defs/scene.ts validatePilotStart). Why a setting: the per-scan store IS
      the prefs store's scene scope; a json def is the only way into it (kind 'pose' added to schema.ts KINDS).
      packages/collision start.ts pilotStartCheck(col, p, r): 'wall' (the craft's sphere touches a wall), 'ground' (no
      wall under it: outside the scan), 'air' (no side open START_PILOT_OPEN_M 2 m), else null.
      session: spawnFrom 'scan' | 'pilot' | 'course' | 'world', scanStart, pilotStartHere() (refuses wall/ground/air,
      crashed, world, replay), usePilotStart(start | null) (also 'version'); placeAtStart marks 'course'; Scene size maps
      the scan's start too. start-map.ts pilotStartOf / flownOfPilotStart (the transform undone / applied).
      apps/fly/src/app/builtin/start-here.ts: the row 'pause.startHere' (order 31, beside 'pause.scene' 30; label "Start
      here" / "Use the scan's own start"), pressStartHere, useKeptStart (every session: the kept start becomes the start
      and the first life starts there, unless a course placed its start; a start that fails the checks now stays kept and
      is not used, the line says so), one line by hud.flash for 7 s. pause.ts calls addStartHereRow (the one new row).
      Texts: packages/i18n/locales/fly/start/{en,es,pl,ru}.json (16 keys each).
      DECISION 3: no new key and no new code was needed: key R (respawn.start) goes to session.spawn whatever
      respawn.target says, and the spawn is now the scan's good start or the pilot's own; the crash toast's hint and the
      crash card's button read "Back to start", the pause menu's Restart runs the same action and shows key R; the kept
      line says "Key R and your next visit start here". The test pins these names and R with target 'rewind'.
      Test tools/bench/test/p-start-here.test.ts (8 tests, the real FlightSession on a synthetic scan, the real PrefsStore
      over one memory backend as the browser's storage across a reload): per scan, survives a reload, key R and the next
      visit start there turned as he was (90 deg), Use the scan's own start drops it and sends the craft to the scan's
      start, wall / ground / air refused (nothing kept), a kept start no longer free or of another version not used, a
      placed course keeps its start before gate 1, every line in en es pl ru. neg_control --ref 9456208d: NEG OK.
      Count tests moved with the new setting and row: packages/prefs/test/defs.test.ts (95 settings, the row of A8 and
      the shipped list), levels.test.ts (expert 86), tools/bench/test/menu4-menus.test.ts (first 10, sim 20 items).
      Run: those + packages/prefs, packages/i18n, app-prefs, level-places, scene-scale-default, shared-settings-app,
      w2-pilot-scene-pick, app-play, sonic-int-lazy, int4-car9-seams: all pass; check-architecture ok; gen-catalog
      --check up to date; apps/fly typecheck: the same 27 errors, all in src/sonic (submodule checkout not its pin).
- [ ] S4 THE ACCEPTANCE BY MOUSE (p-start-accept.mjs, local build PASS, live FAILs 'Start here'), the live check of the
      scans' starts, gates, the status parts.

## What the owner does

(S4)

## Claims

(S4)

## Not verified

- No person, phone or real controller took part.
- Decision 1 acts only when the scan's mass map is already read when the start is placed (in a page session, after the
  course dialog was opened on that scan); on a first load the map is not read yet and the start is today's. Reading
  the map at every scan load (a 4-20 s worker) was not added: a cost the lead decides on.
- S3: "Start here" was tested on the real session and store in Node, not yet on the page (S4 does).
- d10c5638's moved start (10.18, 25.1, -0.67) has all 8 sides open 50 m: it may stand on a roof or a large flat top;
  not looked at in a picture.

## For the lead

(S4)
Files outside the lane's list (S3): packages/prefs/src/schema.ts (json kind 'pose'), defs/scene.ts, defs/index.ts,
index.ts, defs/levels.ts (the new setting's def, exports, level), apps/fly/src/app/menu-levels.ts (the row at level
first, beside Choose a scan), the generated catalogue files, three count tests. apps/fly/src/sonic/mode.ts sets
session.spawn itself (a lesson's pose) without spawnFrom: harmless today (a built-in world refuses Start here).

## Cost notes
- S1: about 30 replies; most went to finding which scans have walls (only 4 of the 12 scans-open ids) and reading the
  map in Node; a list of the walled scans with their cached maps beside the catalogue would make it cheaper.
- S2: about 30 replies; `vitest --changed` took 9.5 min (fix-gen4-here alone is minutes) and found the sound-package
  import through the @gsfpv/tracks index; a note in agent-map that the session must import only tracks subpaths
  would have saved a run.
- S3: about 35 replies; finding where a per-scan value may live (the prefs scene scope needs a json kind) and the count
  tests a new setting and row move (defs, levels, menu4) took the most; a note in agent-map listing those count tests
  would save a run. neg_control needs the test command as ONE quoted string on Windows (npx is npx.cmd).
