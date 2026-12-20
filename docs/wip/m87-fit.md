# m87-fit: a saved course always loads (train 6, car 15)

The owner's message 87 of 2026-12-20: the saved course of d752c7bd was refused after a 2 minute wall build ("does not fit
the walls here, so it is not shown"). Base origin/main 88d41c41.

## Status

- [x] S1 (7b596a6b, 738e8e7c) points 1, 2, 5: one shared rule (trackProblems) for the editor and the load check; the verdict never hides a
      saved course (fitShown, a warning line); tests on both owner courses and on analytic walls; negative control
- [ ] S2 point 3: each wall step timed on a release build (d752c7bd, eb5f51dc); the progress line names the step and its
      time; faster where the walls stay byte-identical; walls kept in the browser for a second load
- [ ] S2 point 4: walls of d752c7bd baked (done early in S1, for the tests: U:/Temp/gsfpv-train6/m87-fit/walls, 40 s,
      sha256 209c0099...); publish steps for the lead
- [ ] S3 points 6, 7: the pilot's path by the mouse on a release build with a local API (and on 5d1ea0fb: the refusal);
      gates; a6 hash; gen-quality quick

## Progress

S1 done: 7b596a6b (code, tests), 7592258f + 738e8e7c (tracks2-fixes T2-1 follows the check). 58 test files that import the changed code: 439 of 439 PASS after the T2-1 fix. Negative control: neg_control.py --ref 5d1ea0fb --files worker.ts editor.ts course.ts en.json -- m87-fit-load.test.ts: NEG OK.
Next (S2): time the wall steps on a release build (d752c7bd, eb5f51dc), progress line, second-load cache proof; publish steps for the baked walls.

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
- Deploy: page only (S1).

## Cost notes

- S1: the most replies went to finding how real walls reach a Node test (the bake tool, flownCollision); a note in
  docs/agent-map.md naming tools/walls/bake-published.mjs as the way to get walls of a scan without published walls would
  have saved three; a vitest --changed run on packages/tracks/src/editor.ts is too wide (killed at 20 min): list the
  importing test files by grep instead.
