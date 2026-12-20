# fix-probes7 (train 6, lane 15)

## Status

- [x] S1 the first four: lod-view-on (PAGE DEFECT), gap-gen-asked-course (3 PASS), gen4-generate-dialog (PAGE DEFECT), edit4b-course-life (repaired, 3 PASS)
- [x] S2 edit4s-drafts (repaired, 3 PASS), tutor-say-start (3 PASS, no repair needed); both stages finished in one run
- [x] S3 gates run once (logs U:/Temp/gsfpv-gates-20261220-030528), table below final

Setup: branch fix-probes7 from origin/main 88d41c41, build in dist (walls copied), server on port 8021 (pid in U:/Temp/gsfpv-train6/fix-probes7/serve.pid), SITE=http://localhost:8021.

## Progress

| name | cause | verdict | runs |
|---|---|---|---|
| lod-view-on-2f1ddf5f, lod-view-on-70b50d42 | engine 2.24.2 has no evaluateNodeDistances (renamed prepareDistances); probe only reads now (lod-view-probe.mjs); the page says active false, missing evaluateNodeDistances, calls 0 | PAGE DEFECT | 1 + 1 FAIL honest |
| gap-gen-asked-course | live failure came from the older release; passes on the local build | no repair needed | 3 PASS |
| gen4-generate-dialog | step 9 Lublin: nearGroundShare 1, goodShare 0, startToCoreM 453 | PAGE DEFECT candidate | 2 FAIL same step |
| edit4b-course-life | steps 1 and 6: the editor draws small path numbers too (hook numbers.small, both are .cl-num); the probe counted only numbers.labels | probe repaired (edit4b-probe.mjs, shownNumbers) | 3 PASS |
| edit4s-drafts | step s5: the offer is now the Save-with-warnings box (testid save-warnings, list line 'Faces the wrong way (gates: 3)'); the probe read the old hook fix.offered and the title line | probe repaired (edit4s-probe.mjs) | 3 PASS |
| tutor-say-start | live failure at step askK came from the older release (K help); passes on the local build | no repair needed | 3 PASS |

Left list: S3 gates (typecheck not needed for probes; run gates per train4-common), delete dist, kill server.

## Claims

None yet.

## Not verified

- Gates: typecheck, architecture, i18n PASS. vitest 6393 passed, 6 test files failed only because this machine has no `python` on PATH (spawn python ENOENT: gap-gen-race, rooms-open-vote, rooms-race, rooms-socket, save-verdict-api, scene-default); the leaks gate failed for the same reason. B18 FAIL names docs/wip/{in-direction-spec,in-keys-plan,sonic-beacon-plan,sonic-keys-plan}.md and tools/security/untrusted_scan*.py: none touched by this lane (my diff: three probes and this file). Not rerun, per the once-only rule.

No person, phone or real controller took part; headless Chromium only.

## For the lead

- PAGE DEFECT lod-view-on: the frame's priority rule (packages/render-pc/src/view-lod.ts) needs the engine method evaluateNodeDistances, which playcanvas 2.24.2 (hot-sog3) no longer has (it is prepareDistances now). viewLodMissing reports it, the view rule is off, the engine's own rule runs. The rule says: active, calls > 0 on a streamed scan. The old probe hid this by adding its own method.
- PAGE DEFECT gen4-generate-dialog: step 9, Lublin 2f1ddf5f at the default spawn, the dialog's defaults (Here), 11-13 gates, stats nearGroundShare 1, goodShare 0, startToCoreM 453, underGround 0; the rule says nearGroundShare <= 0.2 (packages/tracks/test/plan.test.ts, gen4-place-audit) and goodShare >= 0.8 for compact. Pressing Whole scan first gave the same numbers. To be confirmed by the lead: a Here ask at a spawn with no good quality should answer 'not-here'.

## Cost notes

- S1+S2 second run: waiting for the shared GPU lock took the most time (a run queued 10+ min); run the three-run loops in one background script from the start.

- S1 (partial): the lod probe took most turns (the probe's own patch hid the missing engine method); read the engine's dbg source earlier next time.
- S3: the gates took 20+ min on a shared machine and my waiter loops timed out twice; start the gates once in the background with the longest timeout. No python on PATH makes 6 tests and the leaks gate fail: use py or fix PATH.
