// Lane c23-gen: (1) in a plant tray at a Scene size of its own a grown course keeps PLANTS_UNDER_TOP of its gates between the leaves; where they
// hold no course of the level's least gates the one over them is laid and says so; the link lays the very same course again, and a link made
// before this lane still names a course without the rule. (2) a grown new course under the window's number of gates says it.
// NEG: 682a3383's adapt.ts, grow.ts and request.ts (the growth knew no leaves; a fitted course of 5 to 10 gates was silent).
import { describe, expect, it } from 'vitest';
import { analyticCollision } from '@gsfpv/collision';
import { analyzeScan, courseLinkId, flownCollision, layCourse, layGrown, parseCourseLink, placementStats } from '../src';
import { PLANTS_UNDER_TOP } from '../src/plan';
import type { CourseRequest, LaidCourse, PlanInput, SceneTransform, VoxelCollision } from '../src';
import { plantTray } from './scan-worlds';

/** a clock that counts its own looks: the same course on every machine, and an end to every search */
const ticks = (at: number): { at: number; now: () => number } => { let n = 0; return { at, now: () => n++ }; };
const press = (input: PlanInput, looks = 6000): LaidCourse => {
    const a = layCourse(input, { deadline: ticks(looks) });
    if (!a.ok) throw new Error('no course');
    return a;
};
const inputOf = (walls: VoxelCollision, transform: SceneTransform, anchor: readonly [number, number, number], more: Partial<CourseRequest>): PlanInput => ({
    walls, transform, spawn: [...anchor], scene: { id: 'abcdef12', version: 1 }, created: '2026-12-23T00:00:00.000Z', craftRadiusM: 0.0425, elements: true,
    request: { seed: 1, level: 'beginner', spread: 'compact', anyQuality: false, generation: 4, forbid: 'none', anchor, ...more }
});
/** the tray flown at x`s`, the drone between the plants */
const tray = (s: number): ((more: Partial<CourseRequest>) => PlanInput) => {
    const tf: SceneTransform = [s, 0, 0, 0], walls = flownCollision(plantTray(), tf), analysis = analyzeScan(walls, tf);
    expect(analysis.kind).toBe('plants');
    return (more) => ({ ...inputOf(walls, tf, [Math.round(0.5 * s), Math.round(0.3 * s), Math.round(0.5 * s)], more), analysis });
};
const gaps = { minM: 2, maxM: 6 };

describe('c23-gen 1: gates between the leaves', () => {
    const big = tray(15);

    it('a grown course keeps the rule for every seed, with the number asked', () => {
        const rows = [1, 2, 3, 4].map((seed) => {
            const c = press(big({ seed, gaps, count: 5 }));
            return { seed, gen: c.request.generation, gates: c.track.gates.length, under: c.stats.underTopShare >= PLANTS_UNDER_TOP, said: c.changed?.overLeaves ?? false };
        });
        expect(rows).toEqual([1, 2, 3, 4].map((seed) => ({ seed, gen: 5, gates: 5, under: true, said: false })));
    }, 60_000);

    it('its link says the rule and lays the same gates; a link without the mark is a course without it', () => {
        const input = big({ seed: 2, gaps, count: 5 }), c = press(input), id = courseLinkId(c.request);
        expect(id).toMatch(/\.c5u$/);
        const link = parseCourseLink(id);
        if (link?.kind !== 'request') throw new Error('no link');
        expect(link.request).toEqual(c.request);
        const again = layGrown({ ...input, request: link.request });
        expect(again.ok && again.track.gates).toEqual(c.track.gates);
        const old = parseCourseLink(id.slice(0, -1));
        expect(old?.kind === 'request' && old.request.underLeaves).toBeUndefined();
        const part = parseCourseLink(`${id}_${id.slice(3)}`);
        expect(part?.kind === 'request' && part.adds[0]?.underLeaves).toBe(true);
    }, 60_000);

    it('no room between the leaves: the course over them is laid, and it is said', () => {
        const input = tray(5)({ seed: 1, gaps }), c = press(input, 40_000);
        expect(c.track.gates.length).toBeGreaterThanOrEqual(4);
        expect(placementStats(c.track, input.analysis!, input.transform).underTopShare).toBeLessThan(PLANTS_UNDER_TOP);
        expect(c.changed?.overLeaves).toBe(true);
        expect(c.request.underLeaves).toBeUndefined();
    }, 60_000);
});

describe('c23-gen 2: fewer gates than the window says', () => {
    /** a hall 16 x 6 x 16 m closed all round */
    const hall = analyticCollision([-1, -1, -1], [17, 7, 17], 0.2, (x, y, z) => x < 0 || y < 0 || z < 0 || x >= 16 || y >= 6 || z >= 16);
    const at = [8, 3, 8] as const, wide = { minM: 5, maxM: 9 };
    const ask = (more: Partial<CourseRequest>): PlanInput => inputOf(hall, [1, 0, 0, 0], at, { gaps: wide, ...more });

    it('a grown course at the level\'s open least or over it says the number asked and laid', () => {
        for (const seed of [1, 2, 3]) {
            const c = press(ask({ seed })), made = c.track.gates.length;
            expect(c.request.generation).toBe(5);
            expect(made).toBeGreaterThanOrEqual(5);
            expect(made).toBeLessThan(11);
            expect(c.changed?.gates).toEqual({ asked: 11, made });
        }
    }, 60_000);

    it('not in the voxels-only view, not for Add here', () => {
        const only = press(ask({ anyQuality: true, spread: 'wide' }));
        // lane c24-load: this press is a grown course under the level's 11 gates, the case that says its number in the other view
        expect(only.request.generation).toBe(5);
        expect(only.track.gates.length).toBeGreaterThanOrEqual(5);
        expect(only.track.gates.length).toBeLessThan(11);
        expect(only.changed?.gates).toBeUndefined();
        const kept = press(ask({ seed: 1, gaps: { minM: 3, maxM: 5 }, count: 4, anchor: [4, 3, 4] })).track;
        const both = press({ ...ask({ seed: 2, gaps: { minM: 2, maxM: 5 }, anchor: [11, 3, 11] }), keep: kept }), part = both.track.gates.length - kept.gates.length;
        expect(both.changed?.gates).toEqual(part < 5 ? { asked: 8, made: part } : undefined);
    }, 60_000);
});
