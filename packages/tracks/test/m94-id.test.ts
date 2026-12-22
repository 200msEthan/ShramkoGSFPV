// Lane m94-save (B6): a course of several Add here parts can be saved. Its id on the page is its recipe (28 to 100 characters
// a part); a track file takes 80. NEG: on a9beefc0 there is no storedId, and validateServerTrack refuses the id.
import { describe, expect, it } from 'vitest';
import { CUT_NEVER, MAX_ADDS, addedLinkId, courseLinkId, parseCourseLink, storedId, storedTrack, validateServerTrack } from '../src/index';
import type { CourseLevel, CourseRequest } from '../src/index';

const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;   // apps/api/tracks.py TRACK_ID

/** a repeatable random source (the test names no recipe by chance) */
function randomOf(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}
const pick = <T,>(r: () => number, list: readonly T[]): T => list[Math.floor(r() * list.length)]!;
const whole = (r: () => number, a: number, b: number): number => a + Math.floor(r() * (b - a + 1));

function part(r: () => number, first: boolean): CourseRequest {
    const grown = r() < 0.4;
    const minM = whole(r, 1, 40);
    const gaps = grown || r() < 0.6 ? { gaps: { minM, maxM: whole(r, minM, 60) } } : {};
    const forbid = pick(r, [{}, { forbid: 'mass' as const }, { forbid: 'none' as const }]);
    const cut = first && !grown && r() < 0.5 ? { cut: Array.from({ length: whole(r, 1, 10) }, () => (r() < 0.3 ? CUT_NEVER : whole(r, 0, 1600000))) } : {};
    return {
        seed: whole(r, 0, 0xffffffff), level: pick<CourseLevel>(r, ['beginner', 'medium', 'pro']), spread: pick(r, ['compact', 'wide'] as const), anyQuality: r() < 0.1,
        anchor: [whole(r, -9999, 9999), whole(r, -500, 500), whole(r, -9999, 9999)], generation: grown ? 5 : 4, ...forbid, ...gaps, ...(grown ? { count: whole(r, 4, 40) } : {}), ...cut
    };
}
function recipe(r: () => number, adds: number): string {
    let id = courseLinkId(part(r, true));
    for (let i = 0; i < adds; i++) id = addedLinkId(id, part(r, false))!;
    return id;
}

const track = (id: string): Record<string, unknown> => ({
    format: 'shramko-sonic-track/1', id, version: 1, parent: null, title: 'Course 5', scene: { kind: 'scan', id: 'd752c7bd', version: 1 }, transform: [1, 0, 0, 0],
    gates: [0, 1, 2].map((i) => ({ id: `g${i + 1}`, pos: [0, 2, -10 * i], quat: [1, 0, 0, 0], direction: 'forward', shape: { kind: 'ring', diameter: 2, tube: 0.1 } })),
    laps: 1, start: { pos: [0, 2, 6], yawDeg: 0 }, author: { kind: 'generator', name: 'gsfpv-course' }, generator: { name: 'gsfpv-course', version: '6.bc.g', seed: 5, params: {} }, created: '2026-12-22T00:00:00.000Z'
});

describe('m94-save: the id a course is sent under', () => {
    it('every recipe up to MAX_ADDS parts, with every mark: a valid id, the same each time, and the recipe is a real link', () => {
        const r = randomOf(94);
        let long = 0;
        for (let i = 0; i < 2000; i++) {
            const id = recipe(r, i % (MAX_ADDS + 1));
            expect(parseCourseLink(id)?.kind).toBe('request');
            const kept = storedId(id);
            expect(kept).toMatch(ID);
            expect(storedId(id)).toBe(kept);
            if (id.length <= 80) expect(kept).toBe(id);
            else {
                long++;
                // nobody takes the short id for a recipe
                expect(parseCourseLink(kept)).toBeNull();
            }
        }
        expect(long).toBeGreaterThan(1000);
    });

    it('10 000 random recipes: no two ids alike', () => {
        const r = randomOf(7);
        const recipes = new Set<string>();
        while (recipes.size < 10_000) recipes.add(recipe(r, whole(r, 0, MAX_ADDS)));
        expect(new Set([...recipes].map(storedId)).size).toBe(10_000);
    });

    it('the contract of the server refuses the recipe of three parts and takes the track as it is sent, gate for gate', () => {
        const long = track(recipe(randomOf(3), 2));
        expect(String(long.id).length).toBeGreaterThan(80);
        expect(validateServerTrack(long).ok).toBe(false);
        const sent = storedTrack(long as { id: string });
        const v = validateServerTrack(sent);
        expect(v.ok ? [] : v.issues).toEqual([]);
        expect((sent as unknown as { gates: unknown }).gates).toEqual(long.gates);
        const short = track('g4.5.bc.1.2.3');
        expect(storedTrack(short as { id: string })).toBe(short);
    });
});
