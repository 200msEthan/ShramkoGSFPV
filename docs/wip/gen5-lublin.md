# gen5-lublin: the 'city above' course on Lublin (train 6, car 13)

The live check gen4-generate-dialog (tools/bench/scripts/gen4-accept-probe.mjs) fails its step 9 on release 289a80fe:
"9 Lublin: underGround 0, nearGroundShare <= 0.2 FAIL", stats kind cityAbove, 11-12 gates, nearGroundShare 1, openingM
0.77. It passed on ship-car7 (release merge 737cbf3e, 2026-11-28): 14 gates, nearGroundShare 0, openingM 0.922.
Branch gen5-lublin from origin/main 14335156 (289a80fe plus lead notes; no generator change after 289a80fe).

## Status

- [ ] S1 find the cause (reproduction without a browser, bisect or proof that the input changed), written below
- [ ] S2 repair; unit test (12 seeds, nearGroundShare <= 0.2, underGround 0) with a negative control on 289a80fe;
      gen-quality per its reference; a6 hash holds
- [ ] S3 release build served locally: gen4-accept-probe 3 runs in a row all PASS; mouse 1536x730 picture; gates;
      gen-quality quick

## Progress

S1 tools: tools/bench/scripts/gen5-lublin-repro.ts (Node: the dialog's request on Lublin through planCourse, stats a
seed) and tools/bench/scripts/gen5-lublin-dump.mjs (read-only page probe: the worker's 'generate' message, the request,
the plan's stats and the gate places of step 9).

## What the owner does

## Claims

## Not verified

## For the lead

## Cost notes
