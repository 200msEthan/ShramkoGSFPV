// Lane fix-overlap-open (train 6): key Shift+B on a link course's page (course=<served id>) pressed before the scene's
// course list came in made a random course, the list then forgot the press and the link's course was dropped: no editor,
// no line (the release's editor-bar-overlap "editor bar not shown"). The press now waits for a course on its way with a
// short line in the pilot's language, and the editor opens when it is in (apps/fly/src/course/edit-press.ts).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { courseComing, editPress, keepPress, type EditPressState } from '../../../apps/fly/src/course/edit-press';

const ROOT = join(__dirname, '..', '..', '..');
const text = (p: string): string => readFileSync(join(ROOT, p), 'utf8');
const LANGS = ['en', 'es', 'pl', 'ru'] as const;

const base: EditPressState = {
    editing: false, sonic: false, walls: true, laid: false, busy: false,
    loadWaitsWalls: false, linkListPending: false, linkWaiting: false, defaultPending: false
};

describe('edit press (Shift+B) before the course is up', () => {
    it('the release state: a link course, its list not in yet: the press waits with a line, it makes no random course', () => {
        expect(editPress({ ...base, linkListPending: true }, false)).toEqual({ kind: 'wait', line: 'course.edit.coming' });
        expect(editPress({ ...base, walls: false, linkListPending: true }, false)).toEqual({ kind: 'wait', line: 'course.edit.coming' });
    });
    it('a load waiting for the walls, a link recipe or share record not laid, the default course coming: waits too', () => {
        for (const k of ['loadWaitsWalls', 'linkWaiting', 'defaultPending'] as const) {
            expect(editPress({ ...base, walls: false, [k]: true }, false)).toEqual({ kind: 'wait', line: 'course.edit.coming' });
            expect(courseComing({ ...base, [k]: true })).toBe(true);
        }
    });
    it('nothing on its way: the press makes a course as before; a course up opens at once', () => {
        expect(editPress(base, false)).toEqual({ kind: 'generate' });
        expect(editPress({ ...base, walls: false }, false)).toEqual({ kind: 'generate' });
        expect(editPress({ ...base, laid: true }, false)).toEqual({ kind: 'open' });
        // a course laid while the walls are missing is not edited yet (the walls come first)
        expect(editPress({ ...base, laid: true, walls: false }, false)).toEqual({ kind: 'generate' });
    });
    it('busy: the press waits; the line says what is coming (none while the check of a course runs)', () => {
        expect(editPress({ ...base, busy: true }, false)).toEqual({ kind: 'wait', line: 'course.generating' });
        expect(editPress({ ...base, busy: true, linkListPending: true }, false)).toEqual({ kind: 'wait', line: 'course.edit.coming' });
        expect(editPress({ ...base, busy: true }, true)).toEqual({ kind: 'wait', line: null });
    });
    it('open editor or the sound mode: nothing', () => {
        expect(editPress({ ...base, editing: true, linkListPending: true }, false)).toEqual({ kind: 'none' });
        expect(editPress({ ...base, sonic: true }, false)).toEqual({ kind: 'none' });
    });
    it('the list coming in keeps a press made before it', () => {
        expect(keepPress(true, false)).toBe(true);
        expect(keepPress(false, true)).toBe(true);
        expect(keepPress(false, false)).toBe(false);
    });
});

describe('the page uses it (course.ts)', () => {
    const src = text('apps/fly/src/app/builtin/course.ts');
    it('openEdit decides by editPress and keeps the press; the list no longer overwrites it', () => {
        const open = src.slice(src.indexOf('const openEdit = (): void =>'), src.indexOf('edMargin = marginOf(run.track);'));
        expect(open).toContain('editPress(pressState()');
        expect(open).toContain("t(plan.line)");
        expect(src).not.toMatch(/reopenAfter = linkEdit;/);
        expect(src.match(/reopenAfter = keepPress\(reopenAfter, linkEdit\);/g)?.length).toBe(2);
    });
    it('a load waiting for the walls is known (wallsFor) and a kept press whose course never came makes one', () => {
        expect(src).toMatch(/wallsFor = then;/);
        expect(src).toMatch(/loadWaitsWalls: wallsWait\.waiting && wallsFor === 'progress\.walls\.thenLoad'/);
        expect(src).toMatch(/linkListPending: linkServer !== null && listPending/);
        expect(src).toMatch(/if \(quiet\) return pressFallback\(\);/);
    });
});

describe('the line in the pilot\'s language', () => {
    it('course.edit.coming in en, es, pl, ru, translated, short', () => {
        const got = LANGS.map((l) => (JSON.parse(text(`packages/i18n/locales/fly/course/${l}.json`)) as Record<string, string>)['course.edit.coming']);
        for (const s of got) {
            expect(typeof s).toBe('string');
            expect(s.length).toBeGreaterThan(10);
            expect(s.length).toBeLessThan(90);
        }
        expect(new Set(got).size).toBe(4);
    });
});
