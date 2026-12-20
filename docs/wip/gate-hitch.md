# Lane gate-hitch (train 6, the owner's message 89 of 2026-12-20)

The owner: "When I fly through a ring the screen freezes for a second. Then we fly on." Branch gate-hitch from origin/main
05ef0cf7 (52e3ab53 or later). Work copy C:/dev/gsfpv-t6-eye-view. Temp U:/Temp/gsfpv-train6/gate-hitch. Ports 8280-8299.

## Status

- [x] S1 measurement: probe tools/bench/src/probe-gate-hitch.ts (b12606a9, eb451473, S1 run 2 commit), per-pass frame and GPU-object table, traces at 1x and 4x CPU, culprit named (see Culprit)
- [x] S2 repair (61b12794: course/view.ts preparePlates/placeSign, unit test tools/bench/test/gate-hitch.test.ts NEG OK on
  origin/main), probe FAILs on base 05ef0cf7 and PASSes on head 74b1306e (see "S2 proof"), live check gate-hitch (7f356099),
  the probe's generated course by the page hook (74b1306e and the S2 done commit)
- [ ] S3 acceptance by the mouse at 1536x730 x1.25, picture, gates, status file complete. S3 left list:
  1. Restart the servers (Progress, first item; head dist at U:/Temp/gsfpv-train6/gate-hitch/dist-head, port 8282; rebuild
     only if view.ts changed after 74b1306e).
  2. One drawn run under the lock: the mouse acceptance probe tools/bench/scripts/gate-hitch-accept.mjs (new: 1536x730 x1.25,
     open d752c7bd with the owner's course, Esc, click into the scene, keys W/arrows through gates, the frame table, shot
     U:/Temp/gsfpv-train6/shots/gate-hitch.png) on head, the same against live (read-only: must FAIL the made-at-pass step),
     and `SITE=http://localhost:8282 SCENE=70b50d42 COURSE=gen GATES=8 OWNER=1 npx tsx src/probe-gate-hitch.ts` (the
     generated course on a second scan; S2's run failed only on the hook's name, repaired).
  3. Gates (typecheck,vitest,architecture,i18n,b18,leaks) once; the status file parts What the owner does, Claims results;
     delete dist-head and dist-base.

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

### S2 proof (base 05ef0cf7 on 8280 against head 74b1306e on 8282, one lock; evidence/2026-11-19/gate-hitch/s2-*.json)

The repair (course/view.ts): show() makes every number plate picture of the course (plate:1..N, canvas, mipmapped texture,
material; the `pictures` cache, kept across shows) and the two plate entities once, hidden (preparePlates); setNext and
drawPathNumber only look a picture up and move, re-material and enable those entities (placeSign). Nothing else on the pass
path changed (gate paints, the light path's colour write, the lap clock).

| run (the owner's course on d752c7bd, OWNER=1) | verdict | passes | GPU objects made at passes | longest rAF frame within 0.5 s, median / worst | screen frozen (drawn gap) median / worst | long tasks at passes |
|---|---|---|---|---|---|---|
| base, WebGPU uncapped | FAIL | 10 of 10 | 30 (each pass: 1 canvas, 1 texture, 1 canvas copy) | 18.6 / 18.7 ms | 24.5 / 33.8 ms | none |
| head, WebGPU uncapped | PASS | 10 of 10 | 0 | 18.6 / 18.8 ms | 24.0 / 27.7 ms | none |
| base, WebGPU, CPU 4x, 30 Hz | FAIL | 8 of 8 | 24 | 33.7 / 66.8 ms | 33.8 / 66.8 ms (gates 1, 2, 4) | gate 1 |
| head, WebGPU, CPU 4x, 30 Hz | FAIL (one held frame) | 8 of 8 | 0 | 33.7 / 33.8 ms | 33.7 / 66.5 ms (gate 1 only) | gate 1: 55 ms at 4x |
| head, WebGL2, 30 Hz | PASS | 8 of 8 | 0 | 33.7 / 33.8 ms | 33.7 / 33.8 ms | none |

At 4x CPU the head's one held frame is at the first pass only (the lap clock starts there; a 55 ms task at 4x, about 14 ms
at 1x); its gates 2-8 hold nothing; no long rAF frame anywhere on head (base: 66.8 ms). What a pass still does on head
(WebGPU counters): one createSampler (the engine makes the shown plate texture's sampler at its first draw: microseconds)
and about 50 KB more writeBuffer (the ribbon's colour rewrite). The generated course on 70b50d42: the run stopped before
flying (the probe called course.generate; the hook is course.sound.generate, repaired) - in S3's drawn run.

## Claims

1. A gate pass makes no canvas, no texture, no canvas copy and no entity (the number plates are made at the course's show).
   `npx vitest run tools/bench/test/gate-hitch.test.ts`: PASS on head; NEG OK (fails on origin/main 05ef0cf7).
2. On a release build of head, the scripted pilot through 10 gates of the owner's course: no frame and no held screen over
   50 ms within 0.5 s of any pass, and nothing made at a pass. `cd tools/bench && SITE=http://localhost:8282
   COURSE=d752c7bd-ca576231 GATES=10 OWNER=1 BENCH_UNCAPPED=1 npx tsx src/probe-gate-hitch.ts out.json`: PASS (head), FAIL on
   base (madeAtPasses 30).
3. The read-only live check gate-hitch runs that probe against SITE: `LIVE_ONLY=gate-hitch bash deploy/live-checks.sh <dir>`
   (not run: the live site is not probed by this lane; before the release it must FAIL with madeAtPasses > 0).

## Not verified

- The one-second freeze itself: not reproduced on this machine's card (headless Chrome, WebGPU and WebGL2, 1x and 4x CPU).
  The cause is named from the measured pass work and the owner's held-frame counts; no person, phone or real controller
  took part. That the repair removes the owner's one-second hold on his RTX 3070 Laptop is inferred, not measured.
- Fly by Sound's gate sounds: not run. The sound mode is its own page (`?sonic=scan&scene=...`: a start screen and a lesson
  pick, sonic-flight.ts modeScanPage) and needs the sighted course off; the probe flies the sighted course. The repaired
  pass path (the number plates) is the same with the sound on or off.
- Keys or a radio: the scripted pilot sets the craft's place; the pass (course next moving on), not the input, runs the
  repaired path. The keys are flown in S3's mouse acceptance.

## For the lead

- Files changed outside the owned gate-pass path: tools/bench/scripts/course-finish-probe.mjs (one line: it lists only
  enabled plates, since the plate entity now stays on the stage hidden), deploy/live-checks.sh (the check gate-hitch).
- Deploy: page only. Live check after the release: gate-hitch (drawn, takes the GPU lock, about 3 min).
- Not in this lane's region, seen while measuring: SplatRenderer holds the picture up to HOLD_MAX_MS = 1000 ms while two
  WebGPU frames are unfinished (renderer.ts onFrameRender); any GPU stall anywhere becomes a frozen screen of up to one
  second while the flight goes on. The owner's reports count 1389, 24156 and 7235 held frames. Worth a look by the renderer's
  owner (a shorter hold, or a log line with the time of each held run in the report).

## Cost notes

- S1 run 1: most replies went to the probe's first runs (the tsx __name helper, the bot needing walls, the profiler's own start in the trace, the release having no source maps) and to waiting for the shared GPU lock (10-15 min a run). Cheaper: a shared "fly the course's gates" helper in tools/bench (three probes copy the teleport pilot), and d752c7bd's walls in the train 3 walls folder.
- S1 run 2: most replies went to reading the renderer's hold and guard paths to explain a one-second freeze this card
  does not show; the four drawn runs took one lock (10 min). Cheaper: the owner's report could carry the renderer's
  guard log and the times of held runs (diagnostics frames), so a freeze at a pass is seen in his own data.
- S2 (about 40 replies): most went to the drawn batch's setup (servers, build, walls copy) and to the probe's generate hook (the key needs focus, the hook's name); the repair and its unit test took 8. Cheaper: the probe's flags for a generated course tried once in S1 with render off.
