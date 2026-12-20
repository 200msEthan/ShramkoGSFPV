# Lane gate-hitch (train 6, the owner's message 89 of 2026-12-20)

The owner: "When I fly through a ring the screen freezes for a second. Then we fly on." Branch gate-hitch from origin/main
05ef0cf7 (52e3ab53 or later). Work copy C:/dev/gsfpv-t6-eye-view. Temp U:/Temp/gsfpv-train6/gate-hitch. Ports 8280-8299.

## Status

- [ ] S1 measurement: probe tools/bench/src/probe-gate-hitch.ts (b12606a9, extended), per-pass frame table (done for the teleport pilot), trace, culprit named (open: see the S1 left list)
- [ ] S2 repair of the cause, proof (no frame and no screen freeze over 50 ms within 0.5 s of a pass), probe FAILs on base and PASSes on head, unit test, live check gate-hitch
- [ ] S3 acceptance by the mouse at 1536x730 x1.25, picture, gates, status file complete

## Progress

- Base release 05ef0cf7 built and kept at U:/Temp/gsfpv-train6/gate-hitch/dist-base (walls of the nine train 3 scans plus d752c7bd from m87-fit's bake), its source maps at maps-base. Local API on 8281 (U:/Temp/gsfpv-train6/gate-hitch/api.py, DATA_DIR = data, a copy of live-copy); serve-csp on 8280 with API_PROXY. Both servers must be started again in a new run (they die with the shell).
- Run 1 of S1 (about 45 tool calls): the probe works; the freeze is NOT reproduced with the scripted pilot (teleport per physics step, crash off) on this machine's GPU, headless, WebGPU. See Measurements.

### S1 left list (exact)

1. Fly the owner's way, not by teleport: real physics with crash on (no `set.crash.enabled=0`), keys held by the page's KeyboardSource (GAME_KEYS) or the bot steering to each gate, the owner's settings `set.course.level=medium&set.course.spread=wide&set.camera.uptiltDeg=21`; the same table. If a crash or respawn happens at a pass, that is the freeze (crash aftermath + respawn 'rewind', course.ts ctx.events 'life').
2. CPU 4x slower (CDP Emulation.setCPUThrottlingRate 4) on the teleport run: the pass's own main-thread work (about 8-14 ms here) scaled up; trace gate 4 again (TRACE=..., MAPS=U:/Temp/gsfpv-train6/gate-hitch/maps-base) and name the functions.
3. WebGL2 (WEBGL=1) and a generated course on a second scan (COURSE=gen SCENE=70b50d42) once each.
4. Fly by Sound page (`?sonic=`) gate sounds: one run, or say why not.
5. If no 1-second freeze shows anywhere: name the measured pass cost (view.ts setNext: a new 256x256 canvas, Texture with mipmaps and StandardMaterial per number plate, made on the pass; drawPathNumber the same for the gate after; LightPath.light rewrites the whole ribbon's colours) and the hold path (SplatRenderer HOLD_MAX_MS = 1000 ms: the picture is held while 2 WebGPU frames are unfinished; a GPU-side stall on the owner's laptop at the pass, e.g. the canvas-to-texture copy of the new plate, holds the screen exactly up to one second while the flight goes on: "freezes for a second, then we fly on"). Commit, mark S1.

## Measurements

Probe: `SITE=http://localhost:8280 COURSE=d752c7bd-ca576231 GATES=10 npx tsx src/probe-gate-hitch.ts <out.json>` (cwd tools/bench), base 05ef0cf7, the owner's saved course 'Course f3mv7m' (24 gates) on d752c7bd from the local API, WebGPU, headless system Chrome on this machine's card. Evidence: evidence/2026-11-19/gate-hitch/base-d752-webgpu-30hz.json and base-d752-webgpu-uncapped.json.

| run | passes | longest rAF frame within 0.5 s of a pass, median / worst | screen frozen (gap between drawn frames) median / worst | long tasks at passes | frames overall p50 / p99 |
|---|---|---|---|---|---|
| 30 Hz pacing (the display's) | 10 of 10 | 33.6 / 33.8 ms | 33.6 / 33.8 ms | none | 33.3 / 33.7 ms |
| uncapped (BENCH_UNCAPPED=1) | 12 of 12 | 17.5 / 18.7 ms | 24.9 / 33.2 ms | none | 3.9 / 9.6 ms |

Per gate (uncapped): gates 1-12 longest frame 9.7-18.7 ms, held frames 0-20 per 1 s window, GPU submit-to-done at most 9-19 ms (median 4.8 ms), light path built once (pathBuilds 1 at every gate: no rebuild on a pass). A trace of gate 4's pass (30 Hz run, profiler started 300 ms before): longest main-thread task 9.5 ms, a FireAnimationFrame; of its CPU samples 33 % course.ts frame -> view.ts setNext -> drawPath, 25 % view.ts picture (a new canvas, texture and material for a number plate). Culprit of a one-second freeze: not found yet (left list above).

## Claims

## Not verified

## For the lead

## Cost notes

- S1 run 1: most replies went to the probe's first runs (the tsx __name helper, the bot needing walls, the profiler's own start in the trace, the release having no source maps) and to waiting for the shared GPU lock (10-15 min a run). Cheaper: a shared "fly the course's gates" helper in tools/bench (three probes copy the teleport pilot), and d752c7bd's walls in the train 3 walls folder.
