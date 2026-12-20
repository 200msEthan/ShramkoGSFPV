// Lane m87-fit (the owner's message 87 of 2026-12-20: "step 3 of 3 hangs 2 minutes, then: The saved course does not fit the
// walls here, so it is not shown. Nonsense."). The load check of a saved course (course/load-check.ts, run by the course
// worker) holds a route course to its route by the editor's own rule (trackProblems), and its verdict never hides a course:
// a gate in a wall gives one warning line (fitShown). Negative control: on 5d1ea0fb the worker's check was
// checkTrack(...).ok, which refuses both of the owner's courses (the 'old rule' rows below show it).
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { openVoxelCollision } from '@gsfpv/collision';
import type { VoxelCollision, VoxelMetadata } from '@gsfpv/collision';
import { checkTrack, courseAnchor, flownCollision, isRouteCourse, marginOf, nearestWall, planCourse, trackProblems, wallsCheck, upgradeTrack } from '@gsfpv/tracks';
import type { CourseRequest, PlanInput } from '@gsfpv/tracks';
import type { TrackFile } from '@shramko/sonic-fpv';
import { fitShown, loadCheck } from '../../../apps/fly/src/course/load-check';
import type { FitVerdict } from '../../../apps/fly/src/course/load-check';
import { IDENTITY } from '../../../packages/tracks/test/worlds';
import { FRINGE_SPAWN, fringeField } from '../../../packages/tracks/test/scan-worlds';

const ROOT = resolve(__dirname, '..', '..', '..');
const LANGS = ['en', 'es', 'pl', 'ru'] as const;
const FIVE_INCH_R = 0.1;
const WHOOP_R = 0.0425;

/** the walls of d752c7bd baked by tools/walls/bake-published.mjs (scene content: never stored in the repository) */
const WALLS_DIR = process.env.M87_WALLS ?? 'U:/Temp/gsfpv-train6/m87-fit/walls/d752c7bd/v1';
const haveWalls = existsSync(resolve(WALLS_DIR, 'scene.voxel.json'));

function baked(): VoxelCollision {
    const meta = JSON.parse(readFileSync(resolve(WALLS_DIR, 'scene.voxel.json'), 'utf8')) as VoxelMetadata;
    let bin: Uint8Array = readFileSync(resolve(WALLS_DIR, 'scene.voxel.bin'));
    if (bin[0] === 0x1f && bin[1] === 0x8b) bin = gunzipSync(bin);
    return openVoxelCollision(meta, bin);
}

const owner = (id: string): TrackFile => JSON.parse(readFileSync(resolve(__dirname, 'fixtures/m87-fit', `${id}.json`), 'utf8')) as TrackFile;
const tf = (t: TrackFile): [number, number, number, number] => {
    const x = (t as unknown as { transform: number[] }).transform;
    return [x[0]!, x[1]!, x[2]!, x[3]!];
};

describe.skipIf(!haveWalls)("m87-fit: the owner's two saved courses on d752c7bd load (walls baked here)", () => {
    const base = haveWalls ? baked() : null;
    for (const id of ['d752c7bd-82adfc8d', 'd752c7bd-ca576231']) {
        it(`${id}: a route course, refused by the old rule, accepted by the editor's rule`, () => {
            const t = owner(id);
            const T = tf(t);
            const walls = flownCollision(base!, T);
            expect(isRouteCourse(t)).toBe(true);
            // the old rule of the worker (5d1ea0fb, worker.ts:77): the straight legs, which the route flies round
            const old = checkTrack(t, walls, T, marginOf(t), false);
            expect(old.ok, 'the old rule refuses it (else this proves nothing)').toBe(false);
            const v = loadCheck(t, walls, T, FIVE_INCH_R);
            expect(v.fit === 'touches' ? v.problems : []).toEqual([]);
            expect(fitShown(v, 'saved')).toEqual({ key: 'course.server.loaded', kind: 'done' });
        });
    }
});

const input = (walls: VoxelCollision, request: CourseRequest): PlanInput => ({
    walls, transform: IDENTITY, spawn: [FRINGE_SPAWN[0], FRINGE_SPAWN[1], FRINGE_SPAWN[2]], scene: { id: 'abcdef12', version: 1 }, created: '2026-11-19T00:00:00.000Z', craftRadiusM: WHOOP_R, request, elements: true, keep: null
});

describe('m87-fit: the load check is the editor rule and never hides a course (analytic walls, every machine)', () => {
    const field = fringeField();
    const planned = planCourse(input(field, { seed: 2, level: 'medium', spread: 'compact', anyQuality: false, anchor: courseAnchor(FRINGE_SPAWN), generation: 3 }));
    const route = planned.ok ? planned.track : null;

    it('a route course the old rule refuses loads as accepted', () => {
        expect(route?.generator?.version.startsWith('6.')).toBe(true);
        expect(checkTrack(route!, field, IDENTITY, marginOf(route!), false).ok).toBe(false);
        expect(loadCheck(route!, field, IDENTITY, WHOOP_R)).toEqual({ fit: 'fits' });
    });

    it('one function with the editor: the load check gives exactly the editor problems', () => {
        const fromEditor = wallsCheck(field, IDENTITY, marginOf(route!), WHOOP_R)(upgradeTrack(route!));
        expect(trackProblems(route!, field, IDENTITY, marginOf(route!), WHOOP_R)).toEqual(fromEditor);
        const src = readFileSync(resolve(ROOT, 'apps/fly/src/course/load-check.ts'), 'utf8');
        expect(src).toMatch(/trackProblems\(/);
        expect(readFileSync(resolve(ROOT, 'apps/fly/src/course/worker.ts'), 'utf8')).toMatch(/loadCheck\(m\.track, walls, m\.transform, m\.craftRadiusM\)/);
    });

    it('a gate pushed into a wall: the course is shown with the warning line, never hidden', () => {
        const i = 3;
        const g = route!.gates[i]!;
        const w = nearestWall(field, g.pos)!;
        const inside: [number, number, number] = [w.point[0] + w.dir[0] * 0.5, w.point[1] + w.dir[1] * 0.5, w.point[2] + w.dir[2] * 0.5];
        const t: TrackFile = { ...route!, gates: route!.gates.map((x, n) => (n === i ? { ...x, pos: inside } : x)) };
        const v = loadCheck(t, field, IDENTITY, WHOOP_R);
        expect(v.fit).toBe('touches');
        expect(v.fit === 'touches' && v.problems.some((p) => p.code === 'gate-wall' && p.gate === g.id)).toBe(true);
        expect(fitShown(v, 'saved')).toEqual({ key: 'course.server.loadedWarned', kind: 'info' });
        expect(fitShown(v, 'again')).toEqual({ key: 'course.server.loadedWarned', kind: 'info' });
        expect(fitShown(v, 'named')).toEqual({ key: 'course.edit.saveOpenedWarned', kind: 'info' });
    });

    it('no verdict maps to a refusal; a fitting re-check says nothing new', () => {
        const touches: FitVerdict = { fit: 'touches', problems: [{ code: 'outside', gate: 'g1' }] };
        for (const v of [{ fit: 'fits' } as FitVerdict, touches]) for (const p of ['saved', 'named', 'again'] as const) {
            expect(fitShown(v, p)?.key ?? null).not.toBe('course.server.refused');
        }
        expect(fitShown({ fit: 'fits' }, 'again')).toBeNull();
    });

    it('the warning line exists in en, es, pl, ru with the gate count, and says what to do (Shift+G)', () => {
        for (const lang of LANGS) {
            const j = JSON.parse(readFileSync(resolve(ROOT, `packages/i18n/locales/fly/course/${lang}.json`), 'utf8')) as Record<string, string>;
            const line = j['course.server.loadedWarned'];
            expect(line, lang).toBeTypeOf('string');
            expect(line).toContain('{n}');
            expect(line).toContain('Shift+G');
        }
    });
});
