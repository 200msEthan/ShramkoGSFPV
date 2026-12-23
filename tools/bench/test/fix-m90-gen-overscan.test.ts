// Lane fix-m90-gen S2 (review finding 5: a 'gaps' answer took 97 s at 2f1ddf5f x1, 10-20 m). Measured on the Lublin walls
// (U:/Temp/gsfpv-train6/fix-m90-gen/measure6.ts, CPU profile): 89 % of the time is the free-space flood (freeAtMargin) of
// layByRoute, run 5 times a plan: the compact ask, routeOverScan's wide ask, then three open asks. With the pilot's distances
// layByRoute lays a compact and a wide ask alike (GAP_SIZES, the box of the wide ask, no compact pre-lay), so the over-scan
// ask repeated the same search to the same nothing. planCourse no longer runs it then: a compact ask with distances floods
// exactly as often as the same ask 'whole scene' (which never runs it) and answers the same.
// NEG: on 621ad004 the compact ask floods more (the repeat).
import { describe, expect, it, vi } from 'vitest';
import type { CourseRequest, PlanInput, Vec3 } from '../../../packages/tracks/src';

const floods = vi.hoisted(() => ({ n: 0 }));
vi.mock('../../../packages/tracks/src/fit', async (orig) => {
    const m = await orig<typeof import('../../../packages/tracks/src/fit')>();
    return { ...m, freeAtMargin: (...a: Parameters<typeof m.freeAtMargin>) => { floods.n++; return m.freeAtMargin(...a); } };
});
const { layByRoute, planCourse, analyzeScan } = await import('../../../packages/tracks/src');
const { IDENTITY } = await import('../../../packages/tracks/test/worlds');
const { ROOM_IN, scannedRoom } = await import('../../../packages/tracks/test/scan-worlds');

const walls = scannedRoom();
const at: Vec3 = [(ROOM_IN[0][0] + ROOM_IN[1][0]) / 2, 1.5, (ROOM_IN[0][2] + ROOM_IN[1][2]) / 2];
const inputOf = (request: CourseRequest): PlanInput => ({ walls, transform: IDENTITY, spawn: at, scene: { id: 'abcdef12', version: 1 }, created: '2026-12-20T00:00:00.000Z', craftRadiusM: 0.18, request, elements: true, density: null });
const ask = (spread: 'compact' | 'wide', minM: number, maxM: number): CourseRequest => ({ seed: 7, level: 'beginner', spread, anyQuality: false, anchor: at, generation: 4, forbid: 'none', gaps: { minM, maxM } });

describe('fix-m90-gen 6: a plan with distances does not repeat the closed-loop search over the scan', () => {
    it('distances that fit nowhere: the compact ask floods as often as the wide one and answers the same (old: one more search)', () => {
        floods.n = 0;
        const compact = planCourse(inputOf(ask('compact', 50, 60)));
        const nCompact = floods.n;
        floods.n = 0;
        const wide = planCourse(inputOf(ask('wide', 50, 60)));
        const nWide = floods.n;
        expect(compact.ok).toBe(false);
        expect(compact.ok ? null : compact.reason).toBe(wide.ok ? null : wide.reason);
        expect(nWide).toBeGreaterThan(0);
        expect(nCompact).toBe(nWide);
    });

    it('the premise: with distances layByRoute lays a compact and a wide ask alike (the same gates, or both nothing)', () => {
        const a = analyzeScan(walls, IDENTITY);
        for (const [lo, hi] of [[3, 8], [4, 12], [50, 60]] as const) {
            const c = layByRoute(inputOf(ask('compact', lo, hi)), a, 0.18, () => false);
            const w = layByRoute(inputOf(ask('wide', lo, hi)), a, 0.18, () => false);
            expect(c?.track.gates.map((g) => g.pos) ?? null, `${lo}-${hi}`).toEqual(w?.track.gates.map((g) => g.pos) ?? null);
        }
    });
});
