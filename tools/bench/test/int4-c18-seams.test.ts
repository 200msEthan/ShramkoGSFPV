// Integration car 18 (train 6): the seams of fix-overlap-open (key Shift+B waits for a course on its way, edit-press.ts)
// with m90-gen's Generate window (Shift+G, Ctrl+Shift+G, the pause menu), car 16's Exit and a loaded, generated and link
// course.
// The seam that broke: a Shift+B kept for the scene's default course (or a link's), the pilot then opens the Generate
// window, the list comes in without that course: pressFallback made a random course behind the open window (busy), and the
// window's Build was then only answered by the progress: the pilot's choice was lost and the editor opened on a random
// course. Now a kept press is dropped when the window opens and whenever the window is open (keptPress 'drop').
// Negative control: course.ts and edit-press.ts of 82c28963 (the merge) fail the wiring tests below (no keptPress, no
// pressKept = false at the window's open).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { editPress, keptPress, type EditPressState, type KeptPressState } from '../../../apps/fly/src/course/edit-press';

const ROOT = join(__dirname, '..', '..', '..');
const src = readFileSync(join(ROOT, 'apps/fly/src/app/builtin/course.ts'), 'utf8');
const keys = readFileSync(join(ROOT, 'apps/fly/src/app/keys.ts'), 'utf8');

const press: EditPressState = {
    editing: false, sonic: false, walls: true, laid: false, busy: false,
    loadWaitsWalls: false, linkListPending: false, linkWaiting: false, defaultPending: false
};
const kept: KeptPressState = { kept: true, reopen: true, served: false, linkOnWay: false, dialogOpen: false };

/** the body of the arrow function `const <name> = (...` in course.ts, to its first line that closes it at the same indent */
function body(name: string): string {
    const at = src.indexOf(`const ${name} = (`);
    expect(at, name).toBeGreaterThan(0);
    const indent = src.slice(src.lastIndexOf('\n', at) + 1, at);
    const end = src.indexOf(`\n${indent}};`, at);
    return src.slice(at, end);
}

describe('car 18 seams: Shift+B x the Generate window (m90-gen)', () => {
    it('a kept press whose course did not come makes a course as before, with the window shut', () => {
        expect(keptPress(kept)).toBe('generate');
    });
    it('with the Generate window open the kept press is dropped: no random course behind it', () => {
        expect(keptPress({ ...kept, dialogOpen: true })).toBe('drop');
    });
    it('a course laid, made, the editor open or the walls waited for: the press is served, nothing yet', () => {
        expect(keptPress({ ...kept, served: true })).toBe('none');
        expect(keptPress({ ...kept, served: true, dialogOpen: true })).toBe('none');
        expect(keptPress({ ...kept, linkOnWay: true })).toBe('none');
        expect(keptPress({ ...kept, kept: false })).toBe('none');
        expect(keptPress({ ...kept, reopen: false })).toBe('drop');
    });
    it('course.ts asks keptPress with the window state, and the window drops a kept press when it opens', () => {
        const fb = body('pressFallback');
        expect(fb).toMatch(/keptPress\(\{/);
        expect(fb).toMatch(/dialogOpen: genDialog\.isOpen/);
        expect(fb).toMatch(/linkOnWay: linkServer !== null \|\| linkCourse !== null \|\| linkShared !== null/);
        const dlg = body('openGenerateDialog');
        const open = dlg.indexOf('dialogFor = { from, seed, at };');
        expect(open).toBeGreaterThan(0);
        expect(dlg.slice(open, dlg.indexOf('genDialog.open(', open))).toMatch(/pressKept = false;/);
    });
    it('Ctrl+Shift+G is the same action as Shift+G (one window, one decision)', () => {
        expect(keys).toMatch(/Ctrl\+Shift\+G/);
        expect(src).toMatch(/ctx\.keys\.on\('course\.generate', \(e\) => \{\s*if \(e\.repeat\) return;\s*openGenerateDialog\('flight'\);/);
    });
});

describe('car 18 seams: the editor bar\'s line x fix-editor-bar\'s top row', () => {
    // editor-bar-overlap run 1 on car 18's build, en 1280x720: 'bar over sound-toggle ...': measured in the frame the held
    // 'Editor open.' gave way to the two-row hint (bar bottom 58, the row still at 54); the ResizeObserver moved the row to
    // 64 one frame later (U:/Temp/gsfpv-train4/int4/c18/zz-line.mjs). setLine now places bar and row in its own task.
    // Negative control: top-bar.ts of 82c28963 fails this test.
    const bar = readFileSync(join(ROOT, 'apps/fly/src/course/editor/top-bar.ts'), 'utf8');
    it('a new line text places the bar and moves the top row at once, before any frame is drawn', () => {
        const at = bar.indexOf('private setLine(');
        const end = bar.indexOf('\n    }\n', at);
        const fn = bar.slice(at, end);
        const text = fn.indexOf('this.line.textContent = text;');
        expect(text).toBeGreaterThan(0);
        expect(fn.indexOf('this.place();', text)).toBeGreaterThan(text);
    });
    it('every line the bar shows goes through setLine (the held line, Add gate, Fly)', () => {
        expect(bar.match(/this\.line\.textContent = /g)?.length).toBe(1);
    });
});

describe('car 18 seams: Shift+B on a loaded, generated and link course, and after Exit (car 16)', () => {
    it('a loaded or generated course with its walls: the editor opens at once (also after Exit shut it)', () => {
        expect(editPress({ ...press, laid: true }, false)).toEqual({ kind: 'open' });
    });
    it('a link course still on its way: the press waits with the line, never a random course', () => {
        expect(editPress({ ...press, linkListPending: true }, false)).toEqual({ kind: 'wait', line: 'course.edit.coming' });
        expect(editPress({ ...press, walls: false, linkWaiting: true }, false)).toEqual({ kind: 'wait', line: 'course.edit.coming' });
    });
    it('a course being made from the Generate window: the press waits for it (the window\'s course opens the editor)', () => {
        expect(editPress({ ...press, busy: true }, false)).toEqual({ kind: 'wait', line: 'course.generating' });
    });
    it('the editor open (Exit not pressed yet): the press does nothing more', () => {
        expect(editPress({ ...press, laid: true, editing: true }, false)).toEqual({ kind: 'none' });
    });
    it('a course laid clears a kept press (setTrack), so Exit never leads to a second random course', () => {
        expect(body('setTrack')).toMatch(/if \(track\) pressKept = false;/);
    });
});
