// Lane p-start S2 (decision 1): the scan's start stands in the well scanned part. placeStart's place is kept when its tile of
// the splat mass map is not poor (the course generator's rule: mass under FORBID_SHARE x median); otherwise the nearest place
// of a good tile with ground under it, free air round it and an open side, facing that side. No map yet: as before.
// The synthetic scan always runs. The recorded maps and walls of real scans (2f1ddf5f, 39e63ce9: they start well and must
// not move; d10c5638, ab5efa0e: they start poor) are read from the lane's cache on U: when it is there (scan data is the
// authors' and is not stored in the repository: see AGENTS.md).
// Negative control: the base has no goodStart and no start-map.ts.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { START_GOOD_CLEAR_M, START_GOOD_OPEN_M, START_OVER_GROUND_M, goodStart, openSide, openVoxelCollision, placeStart } from '@gsfpv/collision';
import type { PoorAt, StartPlace, VoxelCollision } from '@gsfpv/collision';
import { FORBID_SHARE, densityFromJson, massAt } from '@gsfpv/tracks';
import type { SplatDensity } from '@gsfpv/tracks';
import { blocksFromFn, encodeCollision } from '../../../packages/collision/test/helpers';
import type { Dims } from '../../../packages/collision/test/helpers';
import { START_FORBID_SHARE, poorAtOf } from '../../../apps/fly/src/session/start-map';

// 40 x 4 x 40 m at 0.25 m: a floor slab, and a pillar 2 x 4 m standing right where the good part begins (x 20..22, z 18..22)
const RES = 0.25;
const dims: Dims = [160, 16, 160];
const col = encodeCollision(dims, blocksFromFn(dims, (ix, iy, iz) => iy === 0 || (ix >= 80 && ix < 88 && iz >= 72 && iz < 88)), { res: RES });
// the map: 1 m cells over the same 40 x 40 m; x < 20 is poorly scanned (mass 1), x >= 20 well (mass 100); the median is 100
const nx = 40;
const mass = new Float64Array(nx * nx);
for (let z = 0; z < nx; z++) for (let x = 0; x < nx; x++) mass[z * nx + x] = x < 20 ? 1 : 100;
const map: SplatDensity = { version: 2, x0: 0, z0: 0, cell: 1, nx, nz: nx, mass, median: 100, splats: 1 };
const IDENTITY = { s: 1, t: [0, 0, 0] as const };
const poor = poorAtOf(map, IDENTITY)!;
const R = 0.2;
const free = (c: VoxelCollision, p: readonly number[], r: number): boolean => !c.querySphere(p[0]!, p[1]!, p[2]!, r, { x: 0, y: 0, z: 0 });

describe('goodStart on a synthetic scan', () => {
    it('a start on a good tile is kept as it is (the same place, the camera\'s heading)', () => {
        const at = placeStart(col, [30, 1.6, 30], [35, 1.6, 30], R);
        expect(goodStart(col, at, poor, R)).toBe(at);
    });

    it('no map yet: the start stays where placeStart put it', () => {
        const at = placeStart(col, [5, 1.6, 20], [10, 1.6, 20], R);
        expect(goodStart(col, at, null, R)).toBe(at);
    });

    it('a start on a poor tile moves to the nearest good place with ground, free air and an open side, facing it', () => {
        const at = placeStart(col, [15, 1.6, 20], [10, 1.6, 20], R);
        expect(poor(at.pos[0], at.pos[2])).toBe(true);
        const s = goodStart(col, at, poor, R);
        expect(s.from).toBe('good-part');
        expect(poor(s.pos[0], s.pos[2])).toBe(false);
        expect(s.groundY).not.toBeNull();
        expect(s.pos[1] - s.groundY!).toBeCloseTo(START_OVER_GROUND_M, 6);
        expect(free(col, s.pos, START_GOOD_CLEAR_M)).toBe(true);
        // the pillar blocks the nearest good columns: the start is beside it, not inside it, and still near (under 8 m)
        expect(s.pos[0]).toBeGreaterThanOrEqual(20);
        expect(Math.hypot(s.pos[0] - at.pos[0], s.pos[2] - at.pos[2])).toBeLessThan(8);
        const side = openSide(col, s.pos);
        expect(s.yawDeg).toBe(side.yawDeg);
        expect(side.m).toBeGreaterThanOrEqual(START_GOOD_OPEN_M);
    });

    it('a scan poorly scanned everywhere: the start stays (never worse than before)', () => {
        const at = placeStart(col, [15, 1.6, 20], [10, 1.6, 20], R);
        expect(goodStart(col, at, () => true, R)).toBe(at);
    });

    it('poorAtOf reads the map in the walls\' frame: the flight\'s transform is undone', () => {
        const p = poorAtOf(map, { s: 2, t: [10, 0, -4] })!;
        // flown x 10 + 2 * 19.5 = 49 is walls x 19.5 (poor); flown 10 + 2 * 20.5 = 51 is walls 20.5 (good)
        expect(p(49, -4 + 2 * 5)).toBe(true);
        expect(p(51, -4 + 2 * 5)).toBe(false);
        expect(poorAtOf({ ...map, median: 0 }, IDENTITY)).toBeNull();
    });

    it('the start\'s rule is the course generator\'s: the same share of the median', () => {
        expect(START_FORBID_SHARE).toBe(FORBID_SHARE);
    });
});

// ---------------------------------------------------------------- recorded scans (the lane's cache on U:)
const CACHE = 'U:/Temp/gsfpv-train4/p-start/cache';
const MAPS = 'U:/Temp/gsfpv-train4/w1-forbid/cache';
const RELEASE = 'U:/Temp/gsfpv-train3/walls/release';

function recorded(id: string): { col: VoxelCollision; cam: number[]; target: number[] | null; map: SplatDensity } | null {
    const v = [8, 7, 6, 5, 4, 3, 2, 1].find((n) => existsSync(join(CACHE, `${id}-v${n}.settings.json`)));
    if (!v) return null;
    const settings = join(CACHE, `${id}-v${v}.settings.json`);
    const mapFile = [join(MAPS, `forbid-v2-${id}.json`), join(CACHE, `forbid-v2-${id}.json`)].find((f) => existsSync(f));
    const dir = existsSync(join(CACHE, `${id}-v${v}.voxel.json`)) ? { json: join(CACHE, `${id}-v${v}.voxel.json`), bin: join(CACHE, `${id}-v${v}.voxel.bin`) } : { json: join(RELEASE, id, `v${v}`, 'scene.voxel.json'), bin: join(RELEASE, id, `v${v}`, 'scene.voxel.bin') };
    if (!mapFile || !existsSync(dir.json)) return null;
    const set = JSON.parse(readFileSync(settings, 'utf8'));
    const cam = set.cameras?.[0]?.initial ?? set.camera;
    let bin = readFileSync(dir.bin);
    if (bin[0] === 0x1f && bin[1] === 0x8b) bin = gunzipSync(bin);
    const col = openVoxelCollision(JSON.parse(readFileSync(dir.json, 'utf8')), new Uint8Array(bin));
    return { col, cam: cam.position, target: cam.target ?? null, map: densityFromJson(JSON.parse(readFileSync(mapFile, 'utf8')).density) };
}

const rank = (m: SplatDensity, p: readonly number[]): number => massAt(m, p[0]!, p[2]!) / m.median;

describe.each([
    ['2f1ddf5f', 'starts well: kept'],
    ['39e63ce9', 'starts well: kept'],
    ['d10c5638', 'starts poor: moved'],
    ['ab5efa0e', 'starts poor: moved']
])('recorded scan %s (%s)', (id, what) => {
    const rec = recorded(id);
    it.skipIf(!rec)('the start stands on a good tile; a good start did not move', () => {
        const { col: c, cam, target, map: m } = rec!;
        const before: StartPlace = placeStart(c, cam, target, R);
        const p: PoorAt = poorAtOf(m, IDENTITY)!;
        const s = goodStart(c, before, p, R);
        expect(rank(m, s.pos)).toBeGreaterThanOrEqual(FORBID_SHARE);
        if (what.endsWith('kept')) expect(s).toBe(before);
        else {
            expect(rank(m, before.pos)).toBeLessThan(FORBID_SHARE);
            expect(s.from).toBe('good-part');
            expect(free(c, s.pos, START_GOOD_CLEAR_M)).toBe(true);
        }
    });
});
