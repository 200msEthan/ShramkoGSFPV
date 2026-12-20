// Lane m87-default-page (train 6, the owner's message 87): the scene's default course (the catalogue's defaultCourse) is
// shown when the scene opens with no course= and the pilot did not turn the course off here; off is remembered per scene;
// a link's course= always wins (apps/fly/src/course/default-course.ts, used by apps/fly/src/app/builtin/course.ts).
import { describe, expect, it } from 'vitest';
import { COURSE_OFF_KEY, courseOff, defaultCourseOf, defaultPlan, linkNamesCourse, rememberCourseOff } from '../../../apps/fly/src/course/default-course';
import type { DefaultAsk } from '../../../apps/fly/src/course/default-course';

const SCENE = 'd752c7bd';
const ID = `${SCENE}-0a1b2c3d`;
const OTHER = `${SCENE}-11111111`;

function memory(): Pick<Storage, 'getItem' | 'setItem'> & { data: Map<string, string> } {
    const data = new Map<string, string>();
    return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

const ask = (o: Partial<DefaultAsk> = {}): DefaultAsk => ({
    search: `?scene=${SCENE}`, sound: false, id: ID, off: false, shown: false, rows: [{ id: OTHER }, { id: ID }], ...o
});

describe('the scene default course', () => {
    it('loads when the address has no course= and the pilot did not turn it off', () => {
        expect(defaultPlan(ask())).toEqual({ kind: 'load', id: ID, index: 1 });
    });

    it('course= wins: a link with any course shows its own course', () => {
        expect(defaultPlan(ask({ search: `?scene=${SCENE}&course=${OTHER}` }))).toEqual({ kind: 'skip', why: 'link' });
        expect(defaultPlan(ask({ search: `?scene=${SCENE}&course=g1.abc` }))).toEqual({ kind: 'skip', why: 'link' });
        expect(linkNamesCourse('?scene=x')).toBe(false);
    });

    it('off for this scene is remembered in the browser and keeps the default away', () => {
        const s = memory();
        expect(courseOff(SCENE, s)).toBe(false);
        rememberCourseOff(SCENE, true, s);
        expect(courseOff(SCENE, s)).toBe(true);
        expect(courseOff('887f27aa', s)).toBe(false);
        expect(defaultPlan(ask({ off: courseOff(SCENE, s) }))).toEqual({ kind: 'skip', why: 'off' });
        rememberCourseOff(SCENE, false, s);
        expect(courseOff(SCENE, s)).toBe(false);
        expect(JSON.parse(s.data.get(COURSE_OFF_KEY)!)).toEqual([]);
    });

    it('broken storage counts as on and never throws', () => {
        const bad = { getItem: () => '{not json', setItem: () => { throw new Error('blocked'); } };
        expect(courseOff(SCENE, bad)).toBe(false);
        expect(() => rememberCourseOff(SCENE, true, bad)).not.toThrow();
    });

    it('nothing happens without a default, on a sound page, over a shown course, or when the list lacks it', () => {
        expect(defaultPlan(ask({ id: null }))).toEqual({ kind: 'skip', why: 'none' });
        expect(defaultPlan(ask({ sound: true }))).toEqual({ kind: 'skip', why: 'sound' });
        expect(defaultPlan(ask({ shown: true }))).toEqual({ kind: 'skip', why: 'shown' });
        expect(defaultPlan(ask({ rows: [{ id: OTHER }] }))).toEqual({ kind: 'skip', why: 'unlisted' });
    });

    it('reads only a course id of the same scene from the catalogue entry', () => {
        expect(defaultCourseOf({ id: SCENE, defaultCourse: ID })).toBe(ID);
        expect(defaultCourseOf({ id: SCENE })).toBeNull();
        expect(defaultCourseOf({ id: SCENE, defaultCourse: '887f27aa-0a1b2c3d' })).toBeNull();
        expect(defaultCourseOf({ id: SCENE, defaultCourse: 42 })).toBeNull();
        expect(defaultCourseOf({ id: SCENE, defaultCourse: '../x' })).toBeNull();
        expect(defaultCourseOf(undefined)).toBeNull();
    });
});
