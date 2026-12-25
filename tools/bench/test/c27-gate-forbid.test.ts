// Lane c27-gate: the live checks n-route2-accept and w1-forbid-accept refused one fitted course in fifty that stood where the generator's
// map allows it. They rounded a gate's place to a centimetre before they asked the maps, whose cells of 3 m may hold a splat on one side
// of a line and none on the other: a gate 4 mm inside an allowed cell was read in the next one (eb5f51dc, 2026-12-24, the live site red).
// The checks need a page, so their reading is taken from their text and run on a page's stub; the maps' judge is a module of both.
// NEG: 5cc3bf18's two checks (the reading gives -423.4 for -423.404).
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { COUNT_MIN, analyzeScan, densityFootprint, growCourse, growWorld } from '@gsfpv/tracks';
import type { CourseRequest, PlanInput, SplatDensity } from '@gsfpv/tracks';
import { fringeField } from '../../../packages/tracks/test/scan-worlds';

type Module = typeof import('../src/forbid-judge.mjs');
type Maps = Parameters<Module['forbidJudge']>;

/** the check's READ run on a page that shows one gate at `pos`: the place the check goes on with */
function readBy(script: string, pos: number[]): number[] {
    const text = readFileSync(new URL(`../scripts/${script}.mjs`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    const from = text.indexOf('const READ = () => {'), end = text.indexOf('\n};', from);
    expect(from).toBeGreaterThan(0);
    const read = new Function('window', 'document', `${text.slice(from, end + 3)}\nreturn READ();`) as (w: object, d: object) => { poses: (number[] | { pos: number[] })[] };
    const pose = { pos, quat: [1, 0, 0, 0], shape: { kind: 'ring' } };
    const s = read({ __gsfpv: { course: { gates: 1, drawn: 1, gatePoses: () => [pose] } } }, { querySelector: () => null, pointerLockElement: null });
    const p = s.poses[0]!;
    return 'pos' in p ? p.pos : p;
}

describe('c27-gate: the place of a gate as the checks read it', () => {
    it.each(['n-route2-accept', 'w1-forbid-accept'])('%s goes on with the place the course has, not a rounded one', (script) => {
        // gate 4 of g5.1i6farr.bc.-430.-20.218.m2.d5-21.c11: 4 mm inside an allowed cell, the next one is empty
        expect(readBy(script, [-423.404, -19.829, 187.922])).toEqual([-423.404, -19.829, 187.922]);
    });
});

/** the maps of `on` (is there a splat): cells of `cell` from (x0, z0), the judge's the same grid */
const mapsOf = (x0: number, z0: number, cell: number, nx: number, nz: number, on: (ix: number, iz: number) => boolean): Maps => {
    const mass = Array.from({ length: nx * nz }, (_, t) => (on(t % nx, Math.floor(t / nx)) ? 254 : 0));
    return [{ x0, z0, cell, nx, nz, mass, median: 254 }, { x0, z0, tileM: cell, nx, nz, mass, count: mass.map(() => 1) }];
};

describe('c27-gate: the judge of the two maps', () => {
    let forbidJudge: Module['forbidJudge'], cellOf: Module['cellOf'];
    beforeAll(async () => { ({ forbidJudge, cellOf } = await import('../src/forbid-judge.mjs')); });

    it('a gate counts where it stands: 4 mm inside is allowed, half a millimetre over the side too (the file\'s rounding), 2 mm over is not', () => {
        // eb5f51dc's grid round that gate: allowed up to x -423.4, empty from there on
        const j = forbidJudge(...mapsOf(-426.4, 185.8, 3, 2, 1, (ix) => ix === 0));
        expect(j.bothOk([-423.404, -20, 187.922])).toBe(true);
        expect(j.bothOk([-423.3995, -20, 187.922])).toBe(true);
        expect(j.bothOk([-423.398, -20, 187.922])).toBe(false);
        expect(j.bothOk([-422, -20, 187.922])).toBe(false);
        expect(j.bothOk([-430, -20, 187.922])).toBe(false);
        expect(j.refused([[-424, -20, 187], [-422, -20, 187]])).toEqual([{ gate: 2, pos: [-422, -20, 187], map: 0, rank: 0 }]);
    });

    it('either map refuses alone', () => {
        const [G, J] = mapsOf(0, 0, 3, 2, 1, () => true);
        const poor = forbidJudge(G, { ...J, mass: [0, 254] }), thin = forbidJudge({ ...G, mass: [100, 254] }, { ...J, mass: [300, 254] });
        expect([poor.genOk([1, 0, 1]), poor.judgeOk([1, 0, 1]), poor.bothOk([1, 0, 1]), poor.bothOk([4, 0, 1])]).toEqual([true, false, false, true]);
        expect([thin.genOk([1, 0, 1]), thin.judgeOk([1, 0, 1]), thin.bothOk([1, 0, 1])]).toEqual([false, true, false]);
    });

    it('no gate of a fitted course laid by the map is refused, whatever the seed; a course laid without it is', () => {
        const walls = fringeField(), a = analyzeScan(walls, [1, 0, 0, 0]), f = densityFootprint(walls), cell = 0.2;
        const nx = Math.ceil((f.x1 - f.x0) / cell), nz = Math.ceil((f.z1 - f.z0) / cell);
        // a chequer board: a line between splats and none every 20 cm, so a rounded place falls over one often
        const [G, J] = mapsOf(f.x0, f.z0, cell, nx, nz, (ix, iz) => (ix + iz) % 2 === 0), judge = forbidJudge(G, J);
        const density: SplatDensity = { ...G, version: 2, splats: 1, mass: Float64Array.from(G.mass) };
        const lay = (seed: number, forbid: 'mass' | 'none'): number[][] => {
            const request: CourseRequest = { seed, level: 'medium', spread: 'compact', anyQuality: false, generation: 5, anchor: [57, 3, 40], forbid, gaps: { minM: 5, maxM: 21 }, count: 8 };
            const input: PlanInput = { walls, transform: [1, 0, 0, 0], spawn: [57, 3, 40], scene: { id: 'abcdef12', version: 1 }, created: '2026-12-24T00:00:00.000Z', craftRadiusM: 0.0425, request, elements: true, density };
            return growCourse(growWorld(input, a), request, COUNT_MIN, 2)?.track.gates.map((g) => [...g.pos]) ?? [];
        };
        /** the checks before this lane: the place to a centimetre, the one cell under it */
        const before = (p: number[]): boolean => { const [x, , z] = p.map((v) => Math.round(v * 100) / 100); return cellOf(G.mass, f.x0, f.z0, cell, nx, nz, x!, z!) >= G.median; };
        let laid = 0, refused = 0, rounded = 0, without = 0;
        for (let seed = 1; seed <= 16; seed++) {
            const gates = lay(seed, 'mass');
            laid += gates.length;
            refused += judge.refused(gates).length;
            rounded += gates.filter((p) => !before(p)).length;
            without += judge.refused(lay(seed, 'none')).length;
        }
        expect(laid).toBeGreaterThan(80);
        expect(refused).toBe(0);
        // the world does test the lines: the old reading refuses some of the very same gates, and the map is what keeps them off
        expect(rounded, 'refused by the old reading').toBeGreaterThan(0);
        expect(without).toBeGreaterThan(25);
        // about 2 s alone; a busy machine took more than the 5 s a test has
    }, 60_000);
});
