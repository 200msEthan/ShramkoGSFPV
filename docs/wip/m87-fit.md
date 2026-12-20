# m87-fit: a saved course always loads (train 6, car 15)

The owner's message 87 of 2026-12-20: the saved course of d752c7bd was refused after a 2 minute wall build ("does not fit
the walls here, so it is not shown"). Base origin/main 88d41c41.

## Status

- [x] S1 (7b596a6b, 738e8e7c) points 1, 2, 5: one shared rule (trackProblems) for the editor and the load check; the verdict never hides a
      saved course (fitShown, a warning line); tests on both owner courses and on analytic walls; negative control
- [x] S2 point 3 (241aa66a, the probe, this commit): each wall step timed on a release build (d752c7bd, eb5f51dc); the
      line says the time on the running step; a step that ends early hands its estimate on; no speed-up found that keeps
      the walls byte-identical (measured, below); the second load takes the stored walls (probe)
- [x] S2 point 4: walls of d752c7bd baked (U:/Temp/gsfpv-train6/m87-fit/walls, 40 s, .gz written); publish steps under
      For the lead
- [ ] S3 points 6, 7: the pilot's path by the mouse on a release build with a local API (and on 5d1ea0fb: the refusal);
      gates; a6 hash; gen-quality quick

## Progress

S1 done: 7b596a6b (code, tests), 7592258f + 738e8e7c (tracks2-fixes T2-1 follows the check). 58 test files that import the changed code: 439 of 439 PASS after the T2-1 fix. Negative control: neg_control.py --ref 5d1ea0fb --files worker.ts editor.ts course.ts en.json -- m87-fit-load.test.ts: NEG OK.
S2 done. Measured (tools/bench/scripts/m87-fit-walls-time.mjs, release build 38080e3f, headless Chrome, fresh profile,
this PC, evidence/2026-11-19/m87-fit/walls-time.json): d752c7bd 1,997,828 Gaussians: size 1.0 s, read 2.9 s, walls on
the graphics card 19.0 s (worker, 5 cm, tried 1), store write 87 ms; eb5f51dc (its stand-in walls removed from dist so it
builds as live) 11,697,797 Gaussians: size 4.1 s, read 71.5 s (the 488 MB download), walls 25.7 s, store 74 ms. Second
load of each in the same profile: source cache, bakes 0, same sha256. The estimate's total for d752c7bd was right (19 of
21.9 s) but its split was not (read 13.5 / walls 5.5 s guessed): the walls step said 'longer than usual' for 13.5 s.
No speed-up kept: the worker already transfers the buffers, hashes and counts once, and the store write is under 0.1 s;
step 3 is the voxeliser's own GPU work and the read is the download (a coarser level would change the walls). On the
owner's PC (frame p99 41.7 ms while the scan draws, diag R-0003) the same GPU work took about 2 minutes.
Next (S3): a build of the head, the pilot's path by the mouse (and on 5d1ea0fb), gates, a6 hash, gen-quality quick.

## What the owner does

(S3)

## Claims

1. The load check of a saved course (apps/fly/src/course/load-check.ts loadCheck, run by course/worker.ts) uses the
   editor's rule: packages/tracks/src/editor.ts trackProblems, the one function wallsCheck also calls. Proof:
   `npx vitest run tools/bench/test/m87-fit-load.test.ts` (row 'one function with the editor'): 9 of 9 PASS.
2. Both of the owner's saved courses of d752c7bd (6.mc.v3, route courses) are refused by the old rule and accepted with
   no problem by the new one on walls baked here. Same command, rows d752c7bd-82adfc8d and d752c7bd-ca576231 (they skip
   where the baked walls are absent: set M87_WALLS to a folder with scene.voxel.json/bin).
3. No verdict hides a checked course: a gate pushed into a wall shows the course with course.server.loadedWarned (en, es,
   pl, ru). Same command, rows 'a gate pushed into a wall' and 'no verdict maps to a refusal'.
4. The new test fails on 5d1ea0fb: neg_control.py --repo . --ref 5d1ea0fb --files apps/fly/src/course/worker.ts
   packages/tracks/src/editor.ts apps/fly/src/app/builtin/course.ts packages/i18n/locales/fly/course/en.json --
   "npx vitest run tools/bench/test/m87-fit-load.test.ts": NEG OK.

5. The walls progress line names the step and the time spent on it ("Walls: building the walls on your graphics card,
   2:05 on this step. Step 3 of 3 ..."), in en, es, pl, ru; a walls step that ends early hands the rest of its estimate
   to the next, so on d752c7bd as measured the line still counts down 15 s into step 3 (before: 'longer than usual'
   after 5.5 s). `npx vitest run tools/bench/test/course-progress.test.ts`: 22 of 22 PASS; neg_control.py --ref
   88d41c41 --files progress.ts walls.ts course/{en,es,pl,ru}.json: NEG OK.
6. Walls built once stay in the browser: a second load of d752c7bd and of eb5f51dc in the same profile takes them from
   the store (source cache, no build, same sha256). `node tools/bench/scripts/m87-fit-walls-time.mjs
   http://localhost:7901/en out.json d752c7bd,eb5f51dc` (GPU lock): both pass true.

## Not verified

- No person, phone or real controller took part.
- The real-walls rows use walls baked offline by tools/walls/bake-published.mjs, not the walls a browser builds itself;
  the browser's own walls are checked in S3 by the pilot's path.

## For the lead

- Files outside apps/fly/src/course/worker.ts and the verdict mapping: packages/tracks/src/editor.ts (trackProblems,
  wallsCheck now calls it; behaviour unchanged), apps/fly/src/course/load-check.ts (new), course.ts only in the
  `m.t === 'checked'` branch and the two CheckJob posts (craftRadiusM), packages/i18n/locales/fly/course/*.json
  (course.server.loadedWarned new; course.server.refused now only says the course belongs to another scan, its only
  remaining use), tools/bench/test/save-reopen.test.ts (its source slice follows the new branch).
- S2: apps/fly/src/course/progress.ts (stepS, the carry option), apps/fly/src/walls.ts (one line: the walls clock
  carries), course/*.json progress.line and progress.lineOver ({stepTime}), tools/bench/test/course-progress.test.ts,
  the probe tools/bench/scripts/m87-fit-walls-time.mjs.
- Deploy: page only.
- Publish the walls of d752c7bd (the scan with the owner's two saved courses), so no browser builds them. Today walls
  are published as files, not as a catalogue flag: the page always asks `/walls/<id>/v<N>/scene.voxel.json` after the
  shipped place (apps/fly/src/session/loader.ts wallsPlaces), nginx serves them from releases/walls/ on the hub
  (deploy/nginx.conf `location ^~ /walls/`), put there by deploy/release-walls.sh. Baked here with
  `node tools/walls/bake-published.mjs U:/Temp/gsfpv-train6/m87-fit/walls d752c7bd` (level 0, 2,000,000 Gaussians, core box
  keeps 99.86 %, 5 cm, 40 s) and `node tools/walls/wire-size.mjs U:/Temp/gsfpv-train6/m87-fit/walls --write`
  (the .gz). Files and sha256: scene.voxel.json 641 B 58f4105e16971daa..., scene.voxel.bin 40,937,772 B
  1662b5096841a82a..., scene.voxel.bin.gz 20,904,666 B 9ca4bd5dae0344e1... (manifest.json sha256 of json+bin 209c0099...).
  Steps on the hub machine: (1) copy the folder U:/Temp/gsfpv-train6/m87-fit/walls (manifest.json + d752c7bd/v1/) to
  the deploy PC; (2) `bash deploy/release-walls.sh <that folder> d752c7bd` (it checks room, sends bin, .gz, json through
  temporary names, compares local, hub and served sha256; every line must say no STOP); (3) check
  `curl -sI https://gsfpv.flyreelstudio.eu/walls/d752c7bd/v1/scene.voxel.json` answers 200; (4) in the admin set the
  scene's walls flag (catalogue `collision`) to true, so the scene pages say 'walls' (apps/api/scenepages.py reads it;
  the page itself finds the file without it). The scan version is v1 (catalogue `version`); a new version needs a new
  bake. The two saved courses were checked on exactly these walls (Claims 2).

## Cost notes

- S1: the most replies went to finding how real walls reach a Node test (the bake tool, flownCollision); a note in
  docs/agent-map.md naming tools/walls/bake-published.mjs as the way to get walls of a scan without published walls would
  have saved three; a vitest --changed run on packages/tracks/src/editor.ts is too wide (killed at 20 min): list the
  importing test files by grep instead.
- S2: the most time went to waiting for the shared GPU lock (16 min before the 3 min run); the replies went to finding
  that eb5f51dc has stand-in published walls in the release set (remove it from dist to make it build). A probe flag that
  ignores published walls for named ids would have saved that.
