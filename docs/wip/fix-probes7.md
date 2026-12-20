# fix-probes7 (train 6, lane 15)

## Status

- [ ] S1 the first four: lod-view-on, gap-gen-asked-course, gen4-generate-dialog, edit4b-course-life (in progress, see Progress)
- [ ] S2 edit4s-drafts, tutor-say-start (first runs done, see Progress)
- [ ] S3 gates, the table below complete

Setup: branch fix-probes7 from origin/main 88d41c41, build in dist (walls copied), server on port 8021 (pid in U:/Temp/gsfpv-train6/fix-probes7/serve.pid), SITE=http://localhost:8021.

## Progress

Table (name, cause, verdict, runs):

| name | cause | verdict | runs |
|---|---|---|---|
| lod-view-on (2f1ddf5f; 70b50d42 not run yet) | engine 2.24.2 has no evaluateNodeDistances (renamed prepareDistances); the probe in --product mode put its own method there, so the page looked active with calls 0; with the probe fixed the page says active false, missing evaluateNodeDistances, engine rule 5/90/3 | PAGE DEFECT (probe also repaired to only read, tools/bench/scripts/lod-view-probe.mjs) | 1 FAIL honest |
| gap-gen-asked-course | passes on the local build (the live failure came from the older release) | passes, no repair needed | 1 PASS, 2 more needed |
| gen4-generate-dialog | step 9 Lublin: nearGroundShare 1, goodShare 0, startToCoreM 453 | PAGE DEFECT candidate (see For the lead) | 2 FAIL same step |
| edit4b-course-life | local run FAILED, log in U:/Temp/gsfpv-train6/fix-probes7/run-s2/edit4b-course-life.log, not read yet | open | 1 FAIL |
| edit4s-drafts | local run FAILED, log in run-s2/edit4s-drafts.log, not read yet | open | 1 FAIL |
| tutor-say-start | passes on the local build (live failure at step askK) | passes, 2 more runs needed, compare with live: the live release is older | 1 PASS |

Left list: read the logs of edit4b-course-life and edit4s-drafts and judge; run lod-view-on-70b50d42; three-run proof of the repaired ones; then S3.

## Claims

None yet.

## Not verified

No person, phone or real controller took part; headless Chromium only.

## For the lead

- PAGE DEFECT lod-view-on: the frame's priority rule (packages/render-pc/src/view-lod.ts) needs the engine method evaluateNodeDistances, which playcanvas 2.24.2 (hot-sog3) no longer has (it is prepareDistances now). viewLodMissing reports it, the view rule is off, the engine's own rule runs. The rule says: active, calls > 0 on a streamed scan. The old probe hid this by adding its own method.
- PAGE DEFECT gen4-generate-dialog: step 9, Lublin 2f1ddf5f at the default spawn, the dialog's defaults (Here), 11-13 gates, stats nearGroundShare 1, goodShare 0, startToCoreM 453, underGround 0; the rule says nearGroundShare <= 0.2 (packages/tracks/test/plan.test.ts, gen4-place-audit) and goodShare >= 0.8 for compact. Pressing Whole scan first gave the same numbers. To be confirmed by the lead: a Here ask at a spawn with no good quality should answer 'not-here'.

## Cost notes

- S1 (partial): the lod probe took most turns (the probe's own patch hid the missing engine method); read the engine's dbg source earlier next time.
