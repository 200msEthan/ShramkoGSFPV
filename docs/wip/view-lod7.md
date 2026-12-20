# view-lod7: the view LOD back on engine 2.24.2 (train 6)

The view LOD (lane lod-view, D91, design note at the top of packages/render-pc/src/view-lod.ts) has done nothing on the
live site since the engine bump of 2026-11-20 (f0e84dce, playcanvas 2.23.2 -> 2.24.2): the live checks
lod-view-on-2f1ddf5f and lod-view-on-70b50d42 of ship-car15 reported {"active":false,"missing":["evaluateNodeDistances"],"calls":0}.

## Status

- [x] S0 branch view-lod7 from origin/main 475dca20 (contains 289a80fe), submodule at its pin, pnpm install (playcanvas 2.24.2)
- [x] S1 diagnosis (below, "S1 answer")
- [x] S2 repair of view-lod.ts for 2.24.2, unit tests on a 2.24.2-shaped stub, negative control on 289a80fe, a6 hash
- [x] S3 release build, LIVE_ONLY lod-view-on-* against the local server, region score and frame time on/off, mouse flight
  picture, gates (this commit; checkpoint 1f65ca74)
  - [x] release build of 6db9ff31 (dist sha256 620a9ca4...), walls copied, serve-csp on port 7500
  - [x] LIVE_ONLY lod-view-on/off-2f1ddf5f, -70b50d42 with SITE=http://localhost:7500: 4 PASS (on: calls 114 / 111)
  - [x] measurement on / off / ref16 and a still repeat (runner U:/Temp/gsfpv-train6/view-lod7/run-m.sh on off ref still),
    score by region against the 16 M reference
  - [x] mouse flight 20 s at 1536x730 (tools/bench/scripts/view-lod7-mouse-flight.mjs), on and off, two pictures; gates;
    evidence under evidence/2026-11-19/view-lod7/; dist deleted

## S1 answer

Sources read: node_modules/.pnpm/playcanvas@2.24.2/node_modules/playcanvas/build/playcanvas.dbg.mjs (lines below) and
playcanvas@2.23.2 of the same store (evaluateNodeDistances at line 138542). The engine's src is not in the store.

| 2.23.2 (what view-lod.ts used) | 2.24.2 | where in the 2.24.2 build |
|---|---|---|
| GSplatOctreeInstance#evaluateNodeDistances(cameraNode, params): one pass over ALL nodes, writes nodeInfos[i].worldDistanceSq | split in two: GSplatOctreeInstance#prepareDistances(cameraNode, params) (once per LOD update: camera place and forward in octree space, fov and scale factor, behind penalty) and GSplatOctreeInstance#measureTreeNode(n) (per node, only for the nodes the cut reaches; writes nodeInfos[n].worldDistanceSq and RETURNS it) | prepareDistances line 146356; measureTreeNode line 145933 (class at 145529) |
| the budget balancer read nodeInfos after the pass | GSplatBudgetBalancer#balance -> _visitNode(inst, n) calls `inst.measureTreeNode(n)` and uses the RETURNED value for the node's place on the scale axis (treePosition), top-down; a node is clamped to be no nearer than its parent | balance line 147021, _visitNode line 147068 |
| nodeInfos[i].worldDistanceSq | same field, still the download order's rank: _requestCutNode uses 1 / (1 + worldDistanceSq) | _requestCutNode line 145873 |
| requestFile(fileIndex, tier, distanceRank), tiers 0/1/2, priority tier + (level + rank) / levels | unchanged (LOAD_TIER_PREFETCH 0, SWITCH 1, VISIBLE 2 at line 145487) | requestFile line 146323 |
| world._lodUpdateRequested, world.markInstancesNeedLodUpdate() | unchanged (world update line 147524, markInstancesNeedLodUpdate line 148149); prepareDistances is called from the world's LOD update (line 148072) | |
| octree.nodes[i].boundingSphere (octree space) | unchanged (line 74904); the engine itself now measures to the nearest point of octree.nodeBoundsMinMax | |
| lodBehindPenalty > 1 needed for the engine to look at turns | unchanged (line 147965) | |

Public way to bias LOD by the angle from the view direction in 2.24.2: NONE. No hook, no per-node distance or LOD
callback, no param beyond lodBehindPenalty (behind only). Semi-public: GSplatOctreeInstance#prepareDistances and
#measureTreeNode are documented, typed in playcanvas.d.ts (not @private), but the class is not exported; it is reached
the same way as before (renderer.gsplatDirector -> world._octreeInstances).

The repair (S2): wrap prepareDistances (engine first, then take the camera frame once per update; with rimLevels > 0 also
the nearest in-frame node, one pass) and measureTreeNode (engine first, then multiply the RETURNED value by the frame's
factor squared, write it back to nodeInfos[n].worldDistanceSq, return it). CORRECTED after the review (finding 1):
the engine clamps a child to its parent's already scaled value, and scaling that clamped value again compounded the
factor down the tree outside the frame; since 0aed00ea the node is measured with the parent's value hidden and ends at
max(own * k^2, parent's value) (see "Fix after review"). viewLodMissing names prepareDistances,
measureTreeNode and the rest; calls count the choices where measureTreeNode actually ran after a prepare.

## What the owner does

Nothing new to press. He opens a big streamed scan (for example the Lublin scan 2f1ddf5f), clicks into the scene and
flies with the mouse: the detail loads first where he looks, and after a fast turn the new view sharpens sooner than
on the live site today (there the view LOD is off since 2026-11-20). The URL switches ?viewlod=0 (the engine's own rule),
?viewlodfar=, ?lodmul=, ?viewlodrim= keep their meaning.

## Claims

S2 (2026-12-20):

- packages/render-pc/src/view-lod.ts now wraps 2.24.2's GSplatOctreeInstance#prepareDistances (engine first, then the
  frame of this choice in the octree's space, kept PER INSTANCE in a WeakMap, since the balancer measures several scans in
  turn; with rimLevels > 0 also one pass for the nearest in-frame node) and #measureTreeNode (engine first, then its
  RETURNED value times the node's factor squared, written back to nodeInfos[n].worldDistanceSq and returned to the
  balancer; CORRECTED: that compounded the factor through the engine's parent clamp, review finding 1; since 0aed00ea
  the node ends at max(own distance^2 * k^2, parent's stored value), "Fix after review" claim 1). requestFile (near-first order), tick/ask (_lodUpdateRequested, markInstancesNeedLodUpdate) and every param
  (ringDeg, ringLevels, farDeg, farLevels, predictS, refreshDeg, nearFirst, lodMultiplier, rimLevels; URL viewlodfar,
  lodmul, viewlodrim) unchanged. evaluateNodeDistances support dropped (the engine stays at 2.24.2).
- viewLodMissing names prepareDistances and measureTreeNode (plus the old nodeInfos.worldDistanceSq,
  octree.nodes.boundingSphere, placement.node, markInstancesNeedLodUpdate, _lodUpdateRequested).
- stats().calls counts the choices in which at least one node was measured through the wrapper after a prepare (a
  prepare with no measure counts nothing); inFrame/ring/out count the nodes the cut measured (not every node any more);
  lastMs is the prepare part only (documented in ViewLodStats).
- Tests: packages/render-pc/test/view-lod.test.ts, 40 pass (node 22). The stub is shaped like the 2.24.2 instance
  (prepareDistances, measureTreeNode with the parent clamp, octree.parentIndex) and `choose()` plays world + balancer. New:
  a 2.23-shaped instance is named and not wrapped; the balancer gets the scaled value; a choice counts once and an empty
  one not at all; the parent clamp reads the parent's scaled value; two scans keep their own frames; the far rim.
- Negative control: `neg_control.py --repo . --ref 289a80fe --files packages/render-pc/src/view-lod.ts -- node
  vitest.mjs run packages/render-pc/test/view-lod.test.ts` -> NEG OK (old view-lod.ts fails the new tests).
- tools/bench/test/a6-reference.test.ts: 1 passed (determinism hash holds). `pnpm -r typecheck`: exit 0.

S3 (2026-12-20), release build of 6db9ff31 served on http://localhost:7500 (never the live site), Lublin 2f1ddf5f at
1 M splats unless named. Evidence JSON: evidence/2026-11-19/view-lod7/.

1. The two failed live checks pass on the repair: `SITE=http://localhost:7500
   LIVE_ONLY=lod-view-on-2f1ddf5f,lod-view-on-70b50d42,lod-view-off-2f1ddf5f,lod-view-off-70b50d42 bash
   deploy/live-checks.sh U:/Temp/gsfpv-train6/view-lod7/live` -> 4 PASS; on: {"active":true,"missing":[],"calls":114} and
   {"active":true,"missing":[],"calls":111} (live: active false, missing evaluateNodeDistances, calls 0). Off: penalty 5,
   angle 90, multiplier 3, as before. Files local-live3-*.json.
2. (Measured before the repair of review finding 1; the numbers after it are under "Fix after review", claim 4.)
   The frame's region gets full detail no later with view LOD on (score by region, PSNR on luma in dB against the
   16 M reference v7-lub-ref16, `node tools/bench/scripts/lod-view-score.mjs --ref v7-lub-ref16 --rows <a:b> ...`, files
   score-v7-*.json). Turns (v7-lub-1-on vs -off, whole picture): every one of the 14 turn pictures both runs have (off's
   yaw95-0 came out at another size) is closer with on, at once and at the end, by 0.6 to 2.6 dB (yaw185 end 21.0 vs 18.46, pitchUp end 20.07 vs 17.49, pitchDown end 21.59
   vs 19.01). Places (still runs): whole picture start 26.4 vs 25.31, up40 19.65 vs 19.06, up140 18.47 vs 18.23; near
   half (0.5:1) and middle band (0.25:0.75) better at all three places; far half (0:0.5) better at start and up40, 0.17
   dB worse at up140. The engine's own level over the frame after 1 s of each turn is finer with on in all six turns
   (yaw185 4.92 vs 7.14). Time to within a quarter level of the turn's end: on is sooner in 5 of 6 turns (spin360 131 vs
   1918 ms); pitchUp is 88 ms later (1068 vs 980 ms) but settles 2.4 levels finer.
3. The frame time does not rise: matched still runs (v7-lub-1-on-still vs -off-still, same session) p95 34.6 / 34.6 /
   34.9 ms vs 34.6 / 34.6 / 35.0 ms; turns (v7-lub-1-on vs -off) p95 on lower or equal in 5 of 6, spin360 +0.5 ms (40.2 vs
   39.7). With the same multiplier as off (&lodmul=3, v7-lub-1-on-m3-still) also 34.7 to 34.9 ms.
4. The pilot's mouse flight: `node tools/bench/scripts/view-lod7-mouse-flight.mjs http://localhost:7500/en 2f1ddf5f
   <out>` (1536x730, device scale 1.25, GPU lock around it) -> pass: ready, pointer lock true after the click, view LOD
   active with nothing missing, calls 22 -> 98 in 20 s of flight, heading turned 294 degrees, moved 20.1 m, no page
   error. The same with QUERY=&viewlod=0 fails exactly active and counted (the negative control of the probe).
   Picture U:/Temp/gsfpv-train6/shots/view-lod7.png: the drone armed at 7.9 m, the HUD and buttons in place, the view a
   dark blurred low part of the night scan; view-lod7-off.png (view LOD off, the same flight) shows the same dark view, so
   the darkness is the place, not the view LOD.
5. Gates on 52558a70 (staged tree): `python -X utf8 gates.py --repo C:/dev/gsfpv-t7-hot --only
   typecheck,vitest,architecture,i18n,b18,leaks` -> typecheck PASS, vitest PASS (1252 s), architecture PASS, i18n PASS,
   leaks PASS, b18 FAIL only on four files of origin/main this lane never touched (see Not verified); logs
   U:/Temp/gsfpv-gates-20261220-120217.

## Not verified

- No person, phone or real controller took part; the flights are headless Chrome on this laptop's NVIDIA GPU, mouse
  movement sent as mousemove events with movementX under a real pointer lock.
- The live site itself: the repair is not deployed; the live checks ran against the local release only.
- The first on/off pair with turns (v7-lub-1-off) drew its three places at 60 frames/s and its place pictures came out
  1920x953 instead of 3840x1970 (scale 1, step 0 in its own record): not explained; the same-session still repeat drew
  on and off both at 30 frames/s with full-size pictures, and claim 3 uses that repeat. The 2.23.2 runs of laptop3/4
  were at 30 frames/s both ways too.
- Wroclaw 70b50d42 is covered by the live checks only, not by the region score.
- Gate b18 FAILs with outside = docs/wip/in-direction-spec.md, in-keys-plan.md, sonic-beacon-plan.md, sonic-keys-plan.md
  (Cyrillic text; all four came with origin/main 2c38ba59 of 2026-12-08, untouched here, so the base already fails b18
  the same way). Not repaired: not this lane's files. Placeholders: none.

## For the lead

- Files outside the owned view-lod.ts and its tests: new tools/bench/scripts/view-lod7-mouse-flight.mjs (probe, not
  shipped); evidence/2026-11-19/view-lod7/*.json; this status file. deploy/live-checks.sh needed no change: it already
  takes SITE from the environment (default the live address) and lodrun passes it to the probe.
- tools/bench/scripts/lod-view-probe.mjs still carries its own --view wrapper on evaluateNodeDistances; with --product
  (what lodrun and this lane use) it returns before it, so it does not matter for the checks. Its "wanted" level
  (meanWanted) reads 0 on 2.24.2: the probe's own read of the wanted level is 2.23-shaped; the region score does not
  use it.
- Deploy: page only (the release build). Live checks to run after it: lod-view-on-2f1ddf5f, lod-view-on-70b50d42,
  lod-view-off-2f1ddf5f, lod-view-off-70b50d42.
- My local run overwrote two of ship-car15's tracked files (evidence/2026-12-20/lod-view/live3-*-on.json, the record of
  the live failure); they were restored with git checkout and are not in any commit of this lane.

## Review

### Round 2

Independent check of head 8f156a08, the fix diff eb28282d..view-lod7 (2026-12-20). Verdict: SHIP. Full report:
U:/Temp/gsfpv-train4/reviews/view-lod7.md. No new findings.

- Finding 1 (major) is resolved.
  - The repair is in view-lod.ts:609-643. The wrapper hides the parent's stored value for the one engine call and
    returns max(own * k^2, the parent's value).
  - It matches the engine's clamp at playcanvas.dbg.mjs:145959-145962.
  - The view-lod tests pass 43/43 on the head. On eb28282d's view-lod.ts exactly the 3 new tests fail.
- Finding 2 (minor) is resolved. Own on/off pair on a local release of 8f156a08, 2f1ddf5f:
  - Frame time p95: the worst rise with the view LOD on is +0.1 ms (yaw95, 34.6 vs 34.5 ms). The other five turns are
    better with it on.
  - Detail: the frame is finer with it on at every sample of all six turns.
- Finding 3 (minor) is resolved. Own mouse flight at 1536x730 with the pointer locked passed every step: pageErrors 0,
  console errors 8 expected (CDN lookups, favicon) and 0 other.
- Finding 4 belongs to main (b18 on base docs/wip files).
- Gates on the head: typecheck, architecture and i18n PASS, exit 0.
  - The full vitest was not rerun. The lane's own PASS on 4c22f36c holds, because after it only this file changed.
- The gitlink packages/sonic-fpv equals origin/main (9ac7876d).

### Round 1

Independent check of head eb28282d (2026-12-20). Verdict: HOLD. Full report: U:/Temp/gsfpv-train4/reviews/view-lod7.md.

- MAJOR, packages/render-pc/src/view-lod.ts:614-617: the frame's factor compounds down the tree outside the frame.
  The engine's measureTreeNode clamps a child to its parent's stored value, which is already scaled
  (playcanvas.dbg.mjs:145960). The wrapper then multiplies that clamped value by the child's own k^2 again.
  - Run: a temp test with the lane's FakeInstance, a chain of three nodes behind the camera at 100/110/120 m.
  - Result: 0.00, 4.62 and 9.25 levels coarser than the design (farFactor 27).
  - Effect: ringLevels / farLevels lose their meaning. The lane's clamp test (view-lod.test.ts:397) covers only an
    in-frame child.
  - Repair: when the returned value is the parent's clamped value, return max(childOwnDistanceSq * k^2, parentScaled).
    Add a test with an out-of-frame chain.
- MINOR: own on/off pair, afterSpin p95 46.2 vs 34.6 ms. One 470 ms hitch; not seen in the lane's pair (34.5 vs 35.1).
  The other five turn segments are within +0.7 ms.
- MINOR: view-lod7-mouse-flight.mjs:116 noErrors counts only pageerror. The CDN 403/404 console lines are the same with
  the view LOD off.
- MINOR (base): b18 fails on four docs/wip plan files that origin/main 83e5fe76 carries too.
- Held, by own runs:
  - Engine members exist in the 2.24.2 build; no lockfile or version change.
  - lod-view-on-2f1ddf5f / -70b50d42 on a local release of eb28282d: active true, calls 115 / 119. SITE still defaults
    to the live site.
  - Forced throw (measure part and prepare part): the wrapper switches off and the engine's LOD update still completes.
  - Forced missing: nothing installed, both names listed, the scan draws.
  - Frame level finer with the view LOD on at every sample of all six turns.
  - Mouse flight at 1536x730: PASS.
  - NEG OK on 289a80fe; a6 holds; typecheck, vitest, architecture and i18n PASS; gitlink equals origin/main.

## Fix after review

Lane fix-view-lod7 (train 6, 2026-12-20): the repair of findings 1-3 of the review above; finding 4 (b18 on base
docs/wip files) is not this lane's (the lead repairs it on main).

- [x] F1 (finding 1, major): ViewLod#measured applies the frame's factor once per node; unit tests; NEG OK on eb28282d
  (0aed00ea)
- [x] F3 (finding 3): view-lod7-mouse-flight.mjs counts console errors, expected lookups listed by URL pattern (65af9442,
  b2e9d157)
- [x] F2 (finding 2): release build of 65af9442, on/off frame-time pair on the lane's route, p95 per segment in evidence
  (b2e9d157)
- [x] LIVE_ONLY lod-view-on/off checks on the build: 4 PASS; one mouse flight at 1536x730: PASS; dist deleted (this commit)
- [x] gates typecheck,vitest,architecture,i18n on 4c22f36c: exit 0 (this commit)

### Claims

1. The factor no longer compounds down the tree. packages/render-pc/src/view-lod.ts ViewLod#measured now hides the
   parent's stored value (sets it to 0 for the one call, then puts it back) so the engine's measureTreeNode returns the
   node's OWN distance, and returns max(own * k^2, parent's stored value), written to nodeInfos[n]. Checked against the
   engine: playcanvas@2.24.2 build line 145959-145962, the returned value is the parent's worldDistanceSq exactly when
   `value < nodeInfos[parent].worldDistanceSq`. With k = 1 (in the frame) the result is the engine's own.
   Proof: `node node_modules/vitest/vitest.mjs run packages/render-pc/test/view-lod.test.ts` -> 43 passed. New tests:
   the chain behind the camera at 100/110/120 m gives each node d^2 * 27^2 within 1 %; an in-frame child under an
   out-of-frame parent ends at the parent's level; an out-of-frame child under an in-frame parent gets its own 50 m
   times 27 (the engine alone would clamp it to 100 m), and a child whose scaled distance is still nearer stays at the
   parent; a ring chain is ringLevels coarser, not more. Negative control: `neg_control.py --ref eb28282d --files
   packages/render-pc/src/view-lod.ts -- node vitest.mjs run packages/render-pc/test/view-lod.test.ts` -> NEG OK, and
   NEG OK for the chain test and the out-of-frame-child test run alone (old code: node 1 at 110 m 5.314e9 vs 8.821e6).
2. What the params mean after the repair: ringLevels is how many levels coarser than its own distance a node is at
   ringDeg beyond the frame's edge, farLevels the same at farDeg beyond it and behind; each is applied ONCE per node. The
   only thing that can make a node coarser still is the parent clamp: a node is never finer than its parent's level.
3. Correction of the lane's S1/S2 text "the parent clamp still holds: the engine clamps a child to its parent's already
   scaled value and the factor is >= 1": the clamp did hold, but the wrapper then scaled the clamped value again, so
   outside the frame the factor compounded (review finding 1). The design note at the top of view-lod.ts now says
   what the code does.
4. Frame time after the repair (finding 2), release build of 65af9442 (dist/release.json sha 65af9442, sonic 9ac7876)
   on http://localhost:7500, never the live site. The lane's route and settings: `bash
   U:/Temp/gsfpv-train6/fix-view-lod7/run-m.sh on off` (lod-view-probe --product, force-hp, Lublin 2f1ddf5f, budget 1,
   sorted drawing, desktop-strong, off = &viewlod=0). Files evidence/2026-11-19/view-lod7/fv7-lub-1-on.json, -off.json,
   fv7-p95-on-off.json. Turn p95 (ms) on vs off: yaw95 34.6 / 35.0, yaw185 34.7 / 35.0, pitchUp 35.4 / 35.6, pitchDown
   34.6 / 34.9, spin360 40.5 / 41.0, afterSpin 34.7 / 34.6. No segment is more than 5 ms worse (the largest is +0.1
   ms, afterSpin), so no second repeat was needed. Places p95 on vs off: start 34.5 / 35.8, up40 34.3 / 35.3, up140
   34.5 / 34.7 (all at 30 frames/s). The product's view LOD in the on run: active, nothing missing, calls 94.
   Level over the frame after 1 s of each turn (lower is finer), on vs off: yaw95 6.96 / 7.48, yaw185 5.19 / 7.14,
   pitchUp 5.55 / 7.52, pitchDown 5.5 / 7.14, spin360 6.69 / 6.67, afterSpin 6.19 / 6.83. So on is finer in 5 of 6
   turns, and spin360 is now level at 1 s and 0.19 coarser at its end (6.66 vs 6.47; before the repair the review
   measured 6.48 vs 6.85). This fits the repair: nodes outside the frame are no longer pushed towards the coarsest
   level, so less of the budget moves into the frame during a full spin.
5. The mouse flight judges console errors (finding 3): `node tools/bench/scripts/view-lod7-mouse-flight.mjs
   http://localhost:7500/en 2f1ddf5f <out>` (1536x730, device scale 1.25, pointer lock by a click, GPU lock around it)
   -> pass, every step true: calls 20 -> 102, asked 45, heading turned 294 degrees, moved 20.4 m, pageErrors 0, console
   errors 8 expected and 0 other. The expected ones are listed by URL pattern in EXPECTED_CONSOLE: CDN/<id>/v<N>/
   settings.json (v2-v5), scene.voxel.json (v1) and meta.json (v1; the loader's content lookup,
   packages/scenes/src/content.ts CONTENT_FILES), plus the browser's own /favicon.ico on the page's host (twice).
   The same flight with QUERY=&viewlod=0 fails exactly active and counted, with the same 8 expected lines. Negative
   control of the new check: the first run of this session, before meta.json and favicon.ico were listed, failed
   noErrors with consoleOther 3. Files evidence/2026-11-19/view-lod7/mouse-flight-on.json, -off.json. Picture
   U:/Temp/gsfpv-train6/shots/view-lod7.png: the drone armed at 7.8 m, the HUD and the buttons in place, nothing on top
   of anything else, the view a dark blurred low part of the night scan (as in the lane's picture).
6. The lane's live checks still pass on this build: `SITE=http://localhost:7500
   LIVE_ONLY=lod-view-on-2f1ddf5f,lod-view-on-70b50d42,lod-view-off-2f1ddf5f,lod-view-off-70b50d42 bash
   deploy/live-checks.sh U:/Temp/gsfpv-train6/fix-view-lod7/live` -> LIVE CHECKS: PASS, 4 PASS. On:
   {"active":true,"missing":[],"calls":94} and {"active":true,"missing":[],"calls":105}; off: penalty 5, multiplier 3.
   Every probe URL is localhost:7500. Files evidence/2026-11-19/view-lod7/local-live3-*.json (replaced with this run).
7. Gates on 4c22f36c: `python -X utf8 gates.py --repo C:/dev/gsfpv-t7-hot --only typecheck,vitest,architecture,i18n`
   -> typecheck PASS (43 s), vitest PASS (1197 s), architecture PASS, i18n PASS, exit 0; logs
   U:/Temp/gsfpv-gates-20261220-132655. Gitlink packages/sonic-fpv 9ac7876 unchanged.

### Not verified

- No person, phone or real controller took part; flights are headless Chrome on this laptop's NVIDIA GPU.
- The live site: nothing was deployed and the live site was never probed.
- A small turn into the ring alone was not measured in the browser (the probe's turns are 95 degrees and more); the
  ring's meaning is checked by the unit test only (claim 1, the ring chain).
- Finding 4 (b18 on base docs/wip files with Russian text) is not this lane's; b18 was not run.

### For the lead

- Files changed: packages/render-pc/src/view-lod.ts, packages/render-pc/test/view-lod.test.ts,
  tools/bench/scripts/view-lod7-mouse-flight.mjs (probe, not shipped), evidence/2026-11-19/view-lod7/ (fv7-*.json new;
  mouse-flight-on/off.json and local-live3-*.json replaced with this head's runs), this file.
- Deploy: page only (the release build). Live checks after it: lod-view-on-2f1ddf5f, lod-view-on-70b50d42,
  lod-view-off-2f1ddf5f, lod-view-off-70b50d42.
- The live checks' probe writes evidence/<today>/lod-view/live3-*.json, which on 2026-12-20 overwrote ship-car15's
  tracked files; they were restored with git checkout and the run's untracked pictures removed (git clean on that one
  folder); none is in any commit.
- Small product finding outside this lane: the release has no /favicon.ico and no rel=icon, so every page logs one 404
  in the console (seen on the local server; the live site was not probed).

## Cost notes

- fix-view-lod7: the most time went to waiting (build 2 min, on/off pair 6 min, live checks 5 min, gates about 20
  min); the most replies went to the probe's first noErrors FAIL (meta.json and favicon.ico not on the list).
  neg_control.py prints only the log tail, so a per-test NEG needs `-t`. Cheaper: list the expected console lines from
  the old evidence log with its URLs (the old probe dropped the URL) before the first drawn run.

- Review: the most time went to waiting (gates 21 min, drawn runs 8 min). My own harness fault (MSYS2_ARG_CONV_EXCL
  exported globally) broke lodcheck's path; set it only on the probe command.

- S1: the engine build is huge; extracting the class slice to a temp file and grepping its method list took 6 calls.
  Cheaper: grep `^  [a-zA-Z_]*(.*) {$` over the class range at once.
- S2: most turns went to tooling, not code: vitest needs node 22 (`export PATH=/c/Users/andri/node-v22:$PATH`; the
  default node is 20), `python` is absent in Git Bash (use `py -3.11`), and neg_control.py cannot start `npx` on Windows
  (pass `C:/Users/andri/node-v22/node.exe node_modules/vitest/vitest.mjs run ...`). Cheaper: put those three lines in
  train4-common.md.
- S3: the most turns went to waiting (four live checks 5 min, measurement 16 min, gates 21 min with vitest alone 1252
  s; the first gates run was killed at 20 min with an empty log because python buffers) and to explaining one odd
  60 frames/s run (an extra still repeat). Cheaper: run gates.py with `python -u` in the background from the start;
  let lodrun's own on/off files be the measurement only if the probe runs both with turns (lodrun's off has
  --no-turns, so a separate off run with turns was needed).
- Review round 2 (about 30 calls, ~$0.85): the code check and the negative control were cheap. One measurement rerun was lost to Git Bash rewriting --path /en/fly/; set MSYS2_ARG_CONV_EXCL in the runner from the start. The full vitest was skipped because only docs changed after the lane's PASS.
