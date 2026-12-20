// Lane m87-default-admin: the admin's 'Default course' drop-down (apps/fly/src/admin/tracks/default-course.ts). The list holds every
// course pilots see on the scene, the admin's own first, then the newest; hidden ones are left out (the server would drop them);
// a default that is no longer in the list shows as None; the draft edit sets or removes the catalogue field.
import { describe, expect, it } from 'vitest';
import { courseLink, defaultCourseOptions, defaultOf, selectedDefault, setDefault } from '../../../apps/fly/src/admin/tracks/default-course';
import type { WithDefaultCourse } from '../../../apps/fly/src/admin/tracks/default-course';
import type { AdminTrackRow, Mark } from '../../../apps/fly/src/admin/tracks/model';

const SCENE = 'd752c7bd';

function row(id: string, created: string, creator: Mark, extra: Partial<AdminTrackRow> = {}): AdminTrackRow {
    return {
        id: `${SCENE}-${id}`, version: 1, versions: [1], title: `Course ${id}`, gates: 5, lengthM: 120, created, edited: null, creator, editor: null,
        parent: null, origin: null, up: 0, down: 0, broken: 0, hidden: false, editable: true, ...extra
    };
}

const ADMIN: Mark = { kind: 'admin', name: null };
const PILOT: Mark = { kind: 'pilot', name: 'Ola' };
const GEN: Mark = { kind: 'generator', name: null };

describe('the default course drop-down', () => {
    const rows = [
        row('0000000a', '2026-12-01T10:00:00Z', PILOT),
        row('0000000b', '2026-12-10T10:00:00Z', ADMIN, { gates: 7, title: 'Owner loop' }),
        row('0000000c', '2026-12-15T10:00:00Z', GEN),
        row('0000000d', '2026-12-18T10:00:00Z', PILOT, { hidden: true }),
        row('0000000e', '2026-12-19T10:00:00Z', ADMIN, { hidden: 'cap' }),
        row('0000000f', '2026-11-01T10:00:00Z', ADMIN)
    ];

    it('lists every visible course, the admin first, then the newest; hidden ones are left out', () => {
        const o = defaultCourseOptions(rows);
        expect(o.map((x) => x.id.slice(-1))).toEqual(['b', 'f', 'c', 'a']);
        expect(o[0]).toEqual({ id: `${SCENE}-0000000b`, title: 'Owner loop', author: 'admin', name: null, created: '2026-12-10T10:00:00Z', gates: 7 });
        expect(o.find((x) => x.id.endsWith('a'))).toMatchObject({ author: 'pilot', name: 'Ola' });
        expect(o.find((x) => x.id.endsWith('c'))).toMatchObject({ author: 'generator', name: null });
        expect(defaultCourseOptions([])).toEqual([]);
    });

    it('selects the entry\'s default when it is in the list, else None', () => {
        const o = defaultCourseOptions(rows);
        expect(selectedDefault(o, `${SCENE}-0000000a`)).toBe(`${SCENE}-0000000a`);
        expect(selectedDefault(o, `${SCENE}-0000000d`)).toBe('');
        expect(selectedDefault(o, undefined)).toBe('');
    });

    it('the draft edit sets the field for an id and removes it for None', () => {
        const e: WithDefaultCourse & { id: string } = { id: SCENE };
        setDefault(e, `${SCENE}-0000000b`);
        expect(e.defaultCourse).toBe(`${SCENE}-0000000b`);
        setDefault(e, '');
        expect('defaultCourse' in e).toBe(false);
    });

    it('reads a scene\'s default from a catalogue and links the course on the page', () => {
        const scenes = [{ id: 'aaaaaa' }, { id: SCENE, defaultCourse: `${SCENE}-0000000b` }];
        expect(defaultOf(scenes, SCENE)).toBe(`${SCENE}-0000000b`);
        expect(defaultOf(scenes, 'aaaaaa')).toBe('');
        expect(defaultOf(undefined, SCENE)).toBe('');
        expect(courseLink('en', SCENE, `${SCENE}-0000000b`)).toBe(`/en/fly/?scene=${SCENE}&course=${SCENE}-0000000b`);
    });
});
