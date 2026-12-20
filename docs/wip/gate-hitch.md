# Lane gate-hitch (train 6, the owner's message 89 of 2026-12-20)

The owner: "When I fly through a ring the screen freezes for a second. Then we fly on." Branch gate-hitch from origin/main
05ef0cf7 (52e3ab53 or later). Work copy C:/dev/gsfpv-t6-eye-view. Temp U:/Temp/gsfpv-train6/gate-hitch. Ports 8280-8299.

## Status

- [ ] S1 measurement: probe tools/bench/src/probe-gate-hitch.ts, per-pass frame table, trace, culprit named
- [ ] S2 repair of the cause, proof (no frame and no screen freeze over 50 ms within 0.5 s of a pass), probe FAILs on base and PASSes on head, unit test, live check gate-hitch
- [ ] S3 acceptance by the mouse at 1536x730 x1.25, picture, gates, status file complete

## Progress

- Base release 05ef0cf7 built and kept at U:/Temp/gsfpv-train6/gate-hitch/dist-base (walls of the nine train 3 scans plus d752c7bd from m87-fit's bake), its source maps at maps-base. Local API on 8281 with DATA_DIR a copy of live-copy; serve-csp on 8280 with API_PROXY.

## Measurements

## Claims

## Not verified

## For the lead

## Cost notes
