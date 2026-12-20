// Lane gen-plants (train 6): a plant tray's course keeps its gates between the leaves at the owner's size, for every seed.
// After car 13 the live check gap-gen-accept step 3 failed once: on the micro-greens tray ab5efa0e at Scene size x15,
// Beginner, compact, one Build laid 11 gates with underTopShare 0.727 (gen4-place-audit PLANTS_UNDER_TOP 0.8). Every Build
// draws a new seed; on origin/main 25 of 200 seeds fell under 0.8 (4 of seeds 1-40: 6, 19, 23, 38), because layByRoute's
// tier 2 drops the plants rule and the largest lap laid flat over the leaves won before tier 0 at a smaller size. Here:
// the page's request (gen-plants-sweep.ts plantsPlanner: the page's mass map over the flown walls, gen-quality's spawn,
// the parked drone's anchor) for seeds 1-40: a course for each, underTopShare >= 0.8. Negative control: 8c3d58c8's
// plan.ts fails it. Needs the baked voxels, gen-quality's cache and the page's map (written by the sweep's first run, read
// from the public CDN): skipped where one is missing (CI).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as tracks from '@gsfpv/tracks';
import { PLANTS_UNDER_TOP, flownFrame, pageMapDir, plantsPlanner, sweepScene } from '../src/gen-plants-sweep';

const SCALE = 15;
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const scene = sweepScene();
const ready = !!scene && existsSync(join(pageMapDir(tracks.flownCollision(scene.base, flownFrame(scene, SCALE))), `forbid-v2-${scene.id}.json`));

describe.skipIf(!ready)('gen-plants: ab5efa0e at x15, Beginner, compact, the page\'s map: every seed keeps the gates under the leaves', () => {
    it(`seeds 1-${SEEDS.length}: a course each, underTopShare >= ${PLANTS_UNDER_TOP}`, () => {
        const plan = plantsPlanner(tracks, scene!, SCALE, 'beginner', 'compact');
        const bad: string[] = [];
        for (const seed of SEEDS) {
            const { row } = plan(seed);
            if (!row.ok || row.underTopShare < PLANTS_UNDER_TOP) bad.push(`${seed}: ${row.ok ? `${row.gates} gates, ${row.underTopShare.toFixed(3)}` : 'no course'}`);
        }
        expect(bad).toEqual([]);
    }, 300_000);
});
