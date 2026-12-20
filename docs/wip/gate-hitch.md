# Lane gate-hitch (train 6, the owner's message 89 of 2026-12-20)

The owner: "When I fly through a ring the screen freezes for a second. Then we fly on." Branch gate-hitch from origin/main
05ef0cf7 (52e3ab53 or later). Work copy C:/dev/gsfpv-t6-eye-view. Temp U:/Temp/gsfpv-train6/gate-hitch. Ports 8280-8299.

## Status

- [x] S1 measurement: probe tools/bench/src/probe-gate-hitch.ts (b12606a9, eb451473, S1 run 2 commit), per-pass frame and GPU-object table, traces at 1x and 4x CPU, culprit named (see Culprit)
- [ ] S2 (step 1 done: the repair in course/view.ts preparePlates/placeSign and the unit test tools/bench/test/gate-hitch.test.ts, NEG OK on origin/main) repair of the cause, proof (no frame and no screen freeze over 50 ms within 0.5 s of a pass), probe FAILs on base and PASSes on head, unit test, live check gate-hitch
- [ ] S3 acceptance by the mouse at 1536x730 x1.25, picture, gates, status file complete

## Progress

- Base release 05ef0cf7 built and kept at U:/Temp/gsfpv-train6/gate-hitch/dist-base (walls of the nine train 3 scans plus d752c7bd from m87-fit's bake), its source maps at maps-base. Local API on 8281 (U:/Temp/gsfpv-train6/gate-hitch/api.py, DATA_DIR = data, a copy of live-copy); serve-csp on 8280 with API_PROXY. Both servers must be started again in a new run (they die with the shell).
- Run 1 of S1 (about 45 tool calls): the probe works; the freeze is NOT reproduced with the scripted pilot (teleport per physics step, crash off) on this machine's GPU, headless, WebGPU. See Measurements.

- Run 2 of S1 (about 35 tool calls): the probe also counts the GPU objects and uploads per pass (WebGPU prototypes spied:
  createRenderPipeline(Async), createShaderModule, createTexture, createSampler, createBuffer, copyExternalImageToTexture,
  writeBuffer bytes, writeTexture; document.createElement('canvas')), CPU=4 (CDP CPU throttle), OWNER=1 (the owner's
  settings of R-0001 and the crash on). The verdict now also FAILs when a pass makes a canvas, texture, canvas copy,
  pipeline or shader module (madeAtPasses > 0): that is the S2 negative control.

### S2 plan (the repair, course/view.ts, owned: the gate-pass path)

1. CourseStage.show(): draw every number plate picture of the shown course at once (plate:1..N: canvas, texture with
   mipmaps, material; the same `pictures` cache), so setNext and drawPathNumber only look them up. The plate and the path
   number entity: made once in show(), moved and re-materialled on a pass (no Entity create/destroy per pass).
2. The light path's colour rewrite stays (a writeBuffer of the ribbon, no new object), measured; only if it shows in the
   trace, write just the changed legs.
3. Unit test (Node, apps/fly/test): the stage under a counting fake device: setNext after show() makes no Texture and no
   StandardMaterial; fails on 52e3ab53. Probe on base FAILs (madeAtPasses 10 of 10 passes), on head PASSes; median and
   worst before and after; live check gate-hitch in deploy/live-checks.sh.
4. Try COURSE=gen once more (the Shift+G press needs a click into the scene first: run 2's gen run on 70b50d42 timed
   out with no course and no problem) and the Fly by Sound page (`?sonic=`) once.

### S1 run 1 left list (done in run 2, kept for the record)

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

S1 run 2 (base 05ef0cf7, the owner's course, GATES 10 or 8; evidence base-d752-s1r2-*.json):

| run | passes | longest frame within 0.5 s, median / worst | screen frozen median / worst | long tasks at passes | GPU objects made per pass |
|---|---|---|---|---|---|
| WebGPU uncapped, OWNER=1 (crash on, level medium, spread wide, uptilt 21) | 10 of 10 | 17.0 / 18.8 ms | 26.4 / 29.1 ms (held 0-39 frames) | none | every pass: 1 canvas, 1 texture, 1 copyExternalImageToTexture, 1 sampler, 38-55 buffers; no pipeline, no shader module |
| WebGPU, CPU 4x slower, OWNER=1, trace of gate 4 | 8 of 8 | 66.7 / 133.3 ms | 66.9 / 133.3 ms | 1-4 a pass, 50-110 ms | (the window missed the canvas at 4x: the recorder sees the pass a frame late; widened to 150 ms before the pass) |
| WebGL2 (WEBGL=1), 30 Hz pacing, OWNER=1 | 8 of 8 | 33.6 / 33.7 ms | 33.6 / 33.7 ms | none | (not counted on WebGL2) |
| generated course on 70b50d42 | - | the course was never made (Shift+G without focus); in S2 | | | |

Gate 4's trace at CPU 4x: the pass's frame is one task of 76.6 ms (FireAnimationFrame -> the engine's tick); its CPU
samples: copyExternalImageToTexture 11.3 % self (the biggest named function), fillText 5 % (the plate's canvas), the
render component's removeFromLayers / onBeforeRemove and StandardMaterial reset (the plate entity destroyed and made
again), course/view.ts setNext; the tasks after it (47-58 ms) are the normal frames at 4x.

### Culprit (named)

The gate-pass path, course/view.ts `CourseStage.setNext` -> `picture()` / `sign()` and `drawPathNumber()`: at EVERY pass of
the first lap it draws a new 256x256 canvas (plateCanvas, fillText), makes a new GPU texture with mipmaps and an
anisotropic sampler from it (`copyExternalImageToTexture`: a copy across the canvas's and WebGPU's GPU contexts), a new
StandardMaterial, and destroys and remakes the plate entities. On this machine that is 15-19 ms of the pass's frame
(77 ms at 4x CPU), no freeze. On the owner's laptop (RTX 3070 Laptop, 164 Hz, WebGPU, held frames 1389, 24156 and 7235 in
R-0001..3) the same GPU work at the pass leaves the renderer's two frames unfinished, and SplatRenderer holds the picture
(renderer.ts onFrameRender) until they finish or HOLD_MAX_MS = 1000 ms: the flight goes on, the screen stays: "freezes for
a second, then we fly on". The one-second hold itself was not reproduced on this card (Not verified). Not the cause
(measured): no pipeline or shader module is made at a pass; no long task at 1x; the lap clock, records and the beacon
(`/api/e`, sendBeacon, async) are not in the pass's frame; the light path is built once (pathBuilds 1), its colours are a
writeBuffer of the ribbon (no new object).

Per gate (uncapped, run 1): gates 1-12 longest frame 9.7-18.7 ms, held frames 0-20 per 1 s window, GPU submit-to-done at most 9-19 ms (median 4.8 ms), light path built once (pathBuilds 1 at every gate: no rebuild on a pass). A trace of gate 4's pass (30 Hz run, profiler started 300 ms before): longest main-thread task 9.5 ms, a FireAnimationFrame; of its CPU samples 33 % course.ts frame -> view.ts setNext -> drawPath, 25 % view.ts picture (a new canvas, texture and material for a number plate). Culprit of a one-second freeze: not found yet (left list above).

## Claims

## Not verified

- The one-second freeze itself: not reproduced on this machine's card (headless Chrome, WebGPU and WebGL2, 1x and 4x CPU).
  The cause is named from the measured pass work and the owner's held-frame counts; no person, phone or real controller
  took part.
- Fly by Sound's gate sounds (`?sonic=`): not run in S1 (S2 plan item 4).

## For the lead

## Cost notes

- S1 run 1: most replies went to the probe's first runs (the tsx __name helper, the bot needing walls, the profiler's own start in the trace, the release having no source maps) and to waiting for the shared GPU lock (10-15 min a run). Cheaper: a shared "fly the course's gates" helper in tools/bench (three probes copy the teleport pilot), and d752c7bd's walls in the train 3 walls folder.
- S1 run 2: most replies went to reading the renderer's hold and guard paths to explain a one-second freeze this card
  does not show; the four drawn runs took one lock (10 min). Cheaper: the owner's report could carry the renderer's
  guard log and the times of held runs (diagnostics frames), so a freeze at a pass is seen in his own data.
