# view-lod7: the view LOD back on engine 2.24.2 (train 6)

The view LOD (lane lod-view, D91, design note at the top of packages/render-pc/src/view-lod.ts) has done nothing on the
live site since the engine bump of 2026-11-20 (f0e84dce, playcanvas 2.23.2 -> 2.24.2): the live checks
lod-view-on-2f1ddf5f and lod-view-on-70b50d42 of ship-car15 reported {"active":false,"missing":["evaluateNodeDistances"],"calls":0}.

## Status

- [x] S0 branch view-lod7 from origin/main 475dca20 (contains 289a80fe), submodule at its pin, pnpm install (playcanvas 2.24.2)
- [x] S1 diagnosis (below, "S1 answer")
- [ ] S2 repair of view-lod.ts for 2.24.2, unit tests on a 2.24.2-shaped stub, negative control on 289a80fe, a6 hash
- [ ] S3 release build, LIVE_ONLY lod-view-on-* against the local server, region score and frame time on/off, mouse flight
  picture, gates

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
factor squared, write it back to nodeInfos[n].worldDistanceSq, return it). The parent clamp still holds: the engine
clamps a child to its parent's already scaled value and the factor is >= 1. viewLodMissing names prepareDistances,
measureTreeNode and the rest; calls count the choices where measureTreeNode actually ran after a prepare.

## What the owner does

Nothing new to press: the view LOD is on by default; the URL switches ?viewlod=0, ?viewlodfar=, ?lodmul=, ?viewlodrim=
keep their meaning (filled in at S3).

## Claims

(filled in at S2 and S3)

## Not verified

(filled in at S3)

## For the lead

(filled in at S3)

## Cost notes

- S1: the engine build is huge; extracting the class slice to a temp file and grepping its method list took 6 calls.
  Cheaper: grep `^  [a-zA-Z_]*(.*) {$` over the class range at once.
