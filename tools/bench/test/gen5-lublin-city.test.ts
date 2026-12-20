// Lane gen5-lublin (train 6): the 'city above' rule on Lublin (scan 2f1ddf5f, kind cityAbove). The live check
// gen4-generate-dialog failed its step 9 on release 289a80fe: the dialog's course (Beginner, compact, the mass map, the
// level route) stood every gate on the street by the pilot (nearGroundShare 1), because layByRoute's tier 2 drops the
// kind rule and laid a tiny lap there before any course over the roofs (since 97133eac, the page asks the route). Here:
// the dialog's request at gen-quality's spawn for 12 seeds, each under the page's deadline: underGround 0 and
// nearGroundShare <= 0.2 (the probe's step 9), and no lap under TINY_SCALE (the pocket lap the tier-0 near pass took
// once the kind rule held: legs 0.35-0.7 m under 0.77 m gates). Negative control: 289a80fe's plan.ts fails it.
// Needs the scan's baked voxels (gen-quality's BAKED folder) and the generator's mass map of gen-quality's cache
// (U:/Temp/gsfpv-train4/w1-gentest/cache): skipped where they are missing (CI).
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { openVoxelCollision } from '@gsfpv/collision';
import type { VoxelMetadata } from '@gsfpv/collision';
import { compileParams } from '@gsfpv/sim-core';
import { FIT_BUDGET_MS, ROUTE_GENERATION, TINY_SCALE, densityFromJson, planCourse } from '@gsfpv/tracks';
import type { CourseRequest, PlanAnswer, SceneTransform } from '@gsfpv/tracks';
import { REPO } from '../src/evidence';

const SCAN = '2f1ddf5f';
/** gen-quality's spawn of the scan (set.json) and the place the dialog asks (askedPlace: rounded) */
const SPAWN = [92.35, 13.7, -104.01] as const;
const AT = [92, 14, -104] as const;
const MAP = `U:/Temp/gsfpv-train4/w1-gentest/cache/forbid-v2-${SCAN}.json`;
/** the walls gen-quality lays by (gen-quality.ts BAKED: the release's baked voxels of the scan, v1) */
const WALLS = `U:/Temp/gsfpv-train3/walls/release/${SCAN}/v1`;
const ready = existsSync(join(WALLS, 'scene.voxel.bin')) && existsSync(MAP);
const T: SceneTransform = [1, 0, 0, 0];
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

let loaded: { walls: ReturnType<typeof openVoxelCollision>; craftR: number; density: ReturnType<typeof densityFromJson> } | null = null;
function load(): NonNullable<typeof loaded> {
    if (loaded) return loaded;
    const meta = JSON.parse(readFileSync(join(WALLS, 'scene.voxel.json'), 'utf8')) as VoxelMetadata;
    let bin: Uint8Array = readFileSync(join(WALLS, 'scene.voxel.bin'));
    if (bin[0] === 0x1f && bin[1] === 0x8b) bin = gunzipSync(bin);
    const walls = openVoxelCollision(meta, bin);
    const craftR = compileParams(JSON.parse(readFileSync(join(REPO, 'packages/sim-core/presets/pavo20pro-3s.json'), 'utf8'))).boundRadius;
    const density = densityFromJson((JSON.parse(readFileSync(MAP, 'utf8')) as { density: Parameters<typeof densityFromJson>[0] }).density);
    return (loaded = { walls, craftR, density });
}

function lay(seed: number): PlanAnswer {
    const { walls, craftR, density } = load();
    const request = { seed, level: 'beginner', spread: 'compact', anyQuality: false, anchor: [AT[0], AT[1], AT[2]], forbid: 'mass', generation: ROUTE_GENERATION } as CourseRequest;
    const now = (): number => performance.now();
    return planCourse({ walls, transform: T, spawn: [SPAWN[0], SPAWN[1], SPAWN[2]], scene: { id: SCAN, version: 1 }, created: '2026-12-20T00:00:00.000Z', craftRadiusM: craftR, request, elements: true, density }, { deadline: { at: now() + FIT_BUDGET_MS, now } });
}

describe.skipIf(!ready)('gen5-lublin: the city course on Lublin flies over the roofs, not along the street (2f1ddf5f, Beginner)', () => {
    it.each(SEEDS)('seed %i: underGround 0, nearGroundShare <= 0.2', (seed) => {
        const t0 = performance.now();
        const r = lay(seed);
        const s = r.ok ? r.stats : null;
        const scale = r.ok ? (r.track.generator?.params as { scale?: number } | undefined)?.scale : undefined;
        // one line a seed to the file GEN5_LOG names (vitest's config keeps console lines out of its report)
        if (process.env.GEN5_LOG) appendFileSync(process.env.GEN5_LOG, JSON.stringify({ seed, ok: r.ok, gates: s?.gates, kind: s?.kind, nearGroundShare: s?.nearGroundShare, underGround: s?.underGround, openingM: s?.openingM, scale, version: r.ok ? r.track.generator?.version : null, s: Math.round((performance.now() - t0) / 1000) }) + '\n');
        expect(r.ok).toBe(true);
        expect(s!.kind).toBe('cityAbove');
        expect(s!.underGround).toBe(0);
        expect(s!.nearGroundShare).toBeLessThanOrEqual(0.2);
        // and no lap under TINY_SCALE (a pocket's lap: 289a80fe's tier-0 lap had legs 0.35-0.7 m under 0.77 m gates)
        if (scale !== undefined) expect(scale).toBeGreaterThanOrEqual(TINY_SCALE - 1e-9);
    }, FIT_BUDGET_MS + 60_000);
});
