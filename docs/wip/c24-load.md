# Lane c24-load: a scan opens on a weak machine as fast as its files arrive

Branch c24-load from origin/main 370e0caf (car 23, live as fae71f52).

## Status

- [x] 0 the experiment: run 51254043951 on the released build (branch ctl-c24-load, never merged), numbers below
- [x] 1 the walls are read, stored and digested in a worker (apps/fly/src/session/walls-read*.ts)
- [x] 2 the card says who is slow (apps/fly/src/ui/load-quiet.ts)
- [x] 3 live check w-load-weak in deploy/live-checks.sh
- [x] 4 the small old faults of c23-gen.md
- [x] 5 gates, vitest, the run of the live checks on GitHub (4 runs used: 51254043951, 51256610876, 51257708607, 51259945385)

## The experiment (before the repair)

The address of the brief, drawn, four cores and no graphics card, seconds since the address was opened. "bytes": the card shows the whole
body as read; "walls": the flight has them.

| Run on fae71f52 | bytes | walls | course on |
|---|---|---|---|
| as released, 1 | 255.5 | 327.9 | 353.4 |
| as released, 2 | 2.5 | 2.6 | 39.5 |
| as released, 3 | 204.5 | 248.0 | 266.8 |
| no drawn frame until the walls are stored, 1 to 3 | 1.1, 2.2, 1.2 | 1.3, 2.5, 1.5 | 21.6, 35.5, 36.3 |
| body read in a worker, the rest on the page, 1 | 1.6 | not in 420 s | - |
| body read in a worker, the rest on the page, 2 and 3 | 1.8, 2.9 | 4.9, 11.1 | 21.8, 39.6 |
| both, 1 and 2 | 1.2, 1.3 | 1.5, 1.6 | 21.6, 27.3 |

So the lead's reading is right: the machine and the network give the 40.9 MB in 1 to 3 s, and drawn frames starve the page's reading of them.
One thing more: reading the body in a worker is not enough. The page then stored it in Cache Storage and read it back, both through
the same starved pipes (72 and 44 s between "bytes" and "walls" in the released runs, over 420 s in one worker run). The repair moves the whole
way into the worker: fetch, count, Cache Storage with the ETag, digest. The page gets one message with the finished bytes. Fewer drawn frames
were not needed, so nothing changes in what is drawn.

## How a pilot uses it

1. The pilot opens a shared link on a weak computer. The card counts the megabytes at the pace of the network, and the scan is seen behind it
   as before. The flight and the course come as soon as the files are in (22 to 38 s after the address was opened, without a graphics card).
2. If the computer is the slow one, the card says: "This device is busy preparing the scan, so loading takes longer. It goes on by itself."
   The line about a slow server comes only when the page was free and still got nothing. "Try again" waits until it can help.
3. Key N, then key Shift+G while the next scan loads: one line says that what was pressed happens as soon as the scan is here; the window
   for a new course opens in the new scan by itself.
4. A link whose course is damaged opens the scan and says: "The course in this link is damaged or from another version. Key Shift+G makes a
   new one."

## Claims

1. The cause: page-side reading of the walls starved by drawn frames. Run 51254043951, the table above;
   evidence/2026-12-23/c24-load/w-load-weak.json.
2. The walls are in the flight 2.3 to 6.3 s after the address was opened and the course is on after 21.6 to 37.7 s, 7 of 7 drawn runs without a
   graphics card (run 51256610876); on fae71f52 1 of 3 runs passes the same check. `node tools/bench/scripts/w-load-weak.mjs <site> out.json`.
3. A second visit still gets 304 for the walls and flies: step `again` on 7a475d38, whose walls the CDN serves, 2 of 2 in run 51256610876.
4. tools/bench/test/c24-load.test.ts: the page reads no byte of the walls, the abort signal ends the worker with its reason, the digest and the
   ETag are as before, a browser without workers reads on the page, who is slow, the course's small faults. NEG OK against origin/main.
5. Gates typecheck, architecture, i18n, b18: PASS. vitest: packages/collision, scenes, i18n and the 122 files of tools/bench that name a changed
   file; packages/tracks 476 passed, 1 skipped (m92-fix.test.ts: its saved map is not in this work copy).
6. The live checks on this lane's build (commit 4f3d6453, the final page; run 51257708607): PASS w-load-weak (walls 3.5 s, course 17.9 s),
   accept-fly, w1-anchor-accept, m92-gen-accept, m92-start, n-route2-accept, gen4-generate-dialog, m94-save. Red: c24-course, twice (run
   51259945385 too), for its step `again` alone; its steps `unread`, `next` and `no page error` passed both times. Not run:
   m87-share-recipient. Both are explained under Not verified. So the tool's last line was BEFORE RELEASE: FAIL.

## Not verified

- m87-share-recipient was not judged before the release: cloud_pages.py leaves it out of `before` (SERVER_ONLY: it opens a share record that is
  on the live server alone). Its flight half opens the same address as w-load-weak. It has to be judged by the live run after the release.
- c24-course as it stands now has not run as a whole. Its step `again` failed on d752c7bd because the test server (serve-csp.mjs) sends no ETag, so
  walls served by the site itself come with 200 there; the live site does send one. The step now opens 7a475d38, as in run 51256610876
  where it passed, but the lane's four runs were used, so the changed probe is checked for its syntax only.

- No person, phone or real controller took part. The picture of the scan behind the card was not judged (no graphics card on GitHub).
- On a machine with a graphics card nothing was timed. What changes there: one worker starts (its script is a small file) and the page no
  longer stores and digests the walls itself.
- The line "This device is busy" was not seen in a page run: no wait of 10 s came in the seven runs. Its rule is held by unit tests.
- The admin's own reading of walls (apps/fly/src/admin/starts/walls.ts) still runs on its page; nothing is drawn there meanwhile.

## For the lead

- Page only: no API file, no room, no nginx (the live CSP has worker-src 'self' blob: already), no sound package.
- The released check w-load-weak is red by chance, not every time: 2 of 3 runs of fae71f52 fail, one got its walls in 2.6 s. A single green run
  on an old build says nothing; the evidence is in the seven runs.
- Changed on purpose in other lanes' checks: scene-load.test.ts looks for the abort signal where it is now; n-route2-accept step 4 wants the
  address of the generation that was laid (g5 when the course is a fitted one, which step 3 already accepts), not g4 always;
  c23-leaves.test.ts asserts its case instead of standing behind an `if`.
- New live checks: w-load-weak (drawn, under the GPU lock) and c24-course (render off).
- The admin page changed with the shared chunk. sha256 of dist/admin/index.html for the pin:
  80c89e693a7fd0780f45b1313b3edf97571caf236eed5866e7359f0052435529. It is from a build of apps/fly here; the same build of 77f3a913 gave
  4d07799c..., which is what GitHub's build of 77f3a913 has (job admin-hash of run 51256610876). A page change after this commit changes it again.
- Branch ctl-c24-load and its work copy E:/Temp/gsfpv-c24-load/ctl are the control's; both may go.

## Cost notes

- The work copy had no packages and no submodule; the install took 13 s. The experiment and the red control were one run, which saved a turn.
  Cheaper next time: the first course probe did not answer the "how will you fly" screen, under which message lines wait.

## After the independent check (the lead, branch c24-ship)

The check's verdict: SHIP, no blocker and no major (U:/Temp/gsfpv-train4/reviews/c24-load.md, its probes in branch r-c24-load, never merged). Its two
minor findings are repaired here:
1. The card's total stayed behind ("The scan is ready, 50.2 / 53.4 MB"): the worker's last count goes with the finished walls. w-load-weak keeps
   the card's last numbers (`nums`).
2. A course press kept during a load opened its window in the old scene after Cancel: the press goes when the load is cancelled by the pilot or
   fails (event loadStopped). Step `cancel` of c24-course.
