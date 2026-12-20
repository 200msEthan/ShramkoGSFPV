// Train 6, lane m87-exit S2 (the owner's message 87 of 2026-12-20: "I press Exit and it does not exit"): Exit closes the
// editor on the first press; with unsaved changes a dialog asks Save / Leave without saving / Stay (Esc = Stay) instead
// of a line in the bar that wanted a second press.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { EXIT_BUTTONS, EXIT_KEYS, exitAskKey, exitEditor } from '../../../apps/fly/src/course/editor/exit-ask';
import type { ExitChoice } from '../../../apps/fly/src/course/editor/exit-ask';
import { editorLocaleKeys } from '../../../apps/fly/src/course/editor/texts';

const ROOT = join(__dirname, '../../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');
const COURSE = read('apps/fly/src/app/builtin/course.ts');
const LANGS = ['en', 'es', 'pl', 'ru'] as const;
const locale = (dir: string, l: string): Record<string, string> => JSON.parse(read(`packages/i18n/locales/fly/${dir}/${l}.json`)) as Record<string, string>;

/** one Exit press with the given changes and answer; what was asked, saved and closed */
async function press(changed: boolean, answer: ExitChoice, saves = true) {
    const ask = vi.fn(async () => answer);
    const save = vi.fn(async () => saves);
    const close = vi.fn();
    const outcome = await exitEditor({ changed: () => changed, ask, save, close });
    return { outcome, asked: ask.mock.calls.length, saved: save.mock.calls.length, closed: close.mock.calls.length };
}

describe('m87-exit S2: one Exit press', () => {
    it('without changes closes at once, nothing asked', async () => {
        expect(await press(false, 'stay')).toEqual({ outcome: 'closed', asked: 0, saved: 0, closed: 1 });
    });
    it('with changes asks; Leave without saving closes without saving', async () => {
        expect(await press(true, 'leave')).toEqual({ outcome: 'left', asked: 1, saved: 0, closed: 1 });
    });
    it('with changes asks; Save saves, then closes', async () => {
        expect(await press(true, 'save')).toEqual({ outcome: 'saved', asked: 1, saved: 1, closed: 1 });
    });
    it('Save that did not go through (no name, a refusal) keeps the editor open', async () => {
        expect(await press(true, 'save', false)).toEqual({ outcome: 'kept', asked: 1, saved: 1, closed: 0 });
    });
    it('Stay keeps the editor open and saves nothing', async () => {
        expect(await press(true, 'stay')).toEqual({ outcome: 'stayed', asked: 1, saved: 0, closed: 0 });
    });
});

describe('m87-exit S2: the dialog\'s keys', () => {
    it('Esc answers Stay; Enter and Space press the focused button; other keys do nothing', () => {
        expect(exitAskKey('Escape', false, 2)).toEqual({ kind: 'answer', choice: 'stay' });
        expect(exitAskKey('Enter', false, 1)).toEqual({ kind: 'press' });
        expect(exitAskKey('Space', false, 0)).toEqual({ kind: 'press' });
        expect(exitAskKey('KeyW', false, 0)).toEqual({ kind: 'block' });
        expect(exitAskKey('Delete', false, 0)).toEqual({ kind: 'block' });
    });
    it('Tab and the arrows walk the three buttons round', () => {
        expect(EXIT_BUTTONS).toEqual(['stay', 'leave', 'save']);
        expect(exitAskKey('Tab', false, 2)).toEqual({ kind: 'focus', index: 0 });
        expect(exitAskKey('Tab', false, 0)).toEqual({ kind: 'focus', index: 1 });
        expect(exitAskKey('Tab', true, 0)).toEqual({ kind: 'focus', index: 2 });
        expect(exitAskKey('ArrowLeft', false, 1)).toEqual({ kind: 'focus', index: 0 });
        expect(exitAskKey('ArrowRight', false, -1)).toEqual({ kind: 'focus', index: 0 });
    });
    it('the dialog has a cross, starts on Save and its keys win over the editor\'s', () => {
        const dlg = read('apps/fly/src/course/editor/exit-dialog.ts');
        expect(dlg).toMatch(/cross\.addEventListener\('click', \(\) => answer\('stay'\)\)/);
        expect(dlg).toMatch(/buttons\[EXIT_BUTTONS\.indexOf\('save'\)\]\?\.focus\(\)/);
        expect(dlg).toMatch(/e\.stopImmediatePropagation\(\)/);
        expect(COURSE).toContain('const overlay = askOpen() || exitAskOpen() ||');
    });
});

describe('m87-exit S2: the editor\'s wiring and texts', () => {
    it('the Exit command (top bar button and key Esc) goes through exitEditor, not the old "press again" line', () => {
        expect(COURSE).toMatch(/if \(c === 'exit'\) return void exitEditor\(\{ changed: \(\) => edChanged, ask: \(\) => askExit\(\), save: saveForExit, close: \(\) => closeEdit\(\)(, drop: \(\) => keeper\?\.beforeLoss\('exit-leave'\))? \}\);/);
        expect(COURSE).not.toMatch(/ask\('exit'/);
        expect(COURSE).not.toContain("'course.edit.unsaved'");
        // Save in the dialog asks for a missing name as the Save button does and closes only when saved
        const save = COURSE.slice(COURSE.indexOf('const saveForExit = async'), COURSE.indexOf('const command = (c: EditorCommand)'));
        expect(save).toMatch(/if \(panel\.askName\(\)\) \{/);
        expect(save).toMatch(/return !!ed && !edChanged;/);
    });
    it('the dialog\'s texts are in all four languages and among the editor\'s keys; the old line is gone', () => {
        const keys = Object.values(EXIT_KEYS);
        for (const k of keys) expect(editorLocaleKeys()).toContain(k);
        for (const l of LANGS) {
            const c = locale('course', l);
            for (const k of keys) expect(c[k], `${l} ${k}`).toMatch(/\S/);
            expect(c['course.edit.unsaved']).toBeUndefined();
        }
        expect(locale('course', 'en')[EXIT_KEYS.leave]).toBe('Leave without saving');
    });
    it('the arm switch line of Fly with a radio is kept (point 4: by design)', () => {
        for (const l of LANGS) expect(locale('course-life', l)['course.life.flySwitch']).toMatch(/\S/);
        expect(locale('course-life', 'en')['course.life.flySwitch']).toBe('Your controller arms with its switch: flip the arm switch to fly the course');
    });
});

describe('m87-exit S3: Save from the Exit dialog on a course with warnings', () => {
    it('the save the window\'s Save question leads to (Save as it is, Fix all) closes the editor', () => {
        // saveMine carries onSaved through its Save question and runs it once the save went through
        expect(COURSE).toMatch(/const saveMine = async \(nameIn: string, titleIn: string, asIs = false, onSaved: \(\(\) => void\) \| null = null\)/);
        expect(COURSE).toMatch(/askSave\(v, \(\) => void saveMine\(nameIn, titleIn, true, onSaved\)\)/);
        expect(COURSE).toMatch(/renderList\(\);\n\s+onSaved\?\.\(\);\n\s+\};/);
        // saveForExit closes only for an answer that came later (a save done at once is closed by exitEditor)
        const save = COURSE.slice(COURSE.indexOf('const saveForExit'), COURSE.indexOf('const command = (c: EditorCommand)'));
        expect(save).toMatch(/await saveMine\(name, title, false, \(\) => \{\n\s+if \(answeredLater && ed\) closeEdit\(\);/);
        expect(save.indexOf('answeredLater = true')).toBeGreaterThan(save.indexOf('await saveMine('));
    });
});
