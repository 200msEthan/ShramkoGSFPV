// Integration car 19 (train 6): the seams of fix-early-keys (presses kept while the scene's list or a course is on its way,
// course/kept-press.ts) with car 18's editor key (fix-overlap-open, course/edit-press.ts), m90-gen's Generate window and a
// room guest's adopt.
// - One way of waiting, not two: a list press (Shift+T, the menu's two list items) and the editor key ask the SAME question
//   'is a course on its way' (edit-press.ts courseComing), so in one state they never disagree (one waits while the other
//   makes a random course).
// - The Generate window opens during a load and takes the place at the press (m90-gen: pressHere before the dialog).
// - Review minor 2: the 'course saved by pilots' offer is not shown while a room's or a link's course is on its way.
// Negative control: course.ts and kept-press.ts of d3a81747 (the merge) fail the savedOffer tests (no savedOffer).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { courseComing, editPress, type EditPressState } from '../../../apps/fly/src/course/edit-press';
import { busyForDialog, listPress, overLoad, savedOffer } from '../../../apps/fly/src/course/kept-press';

const ROOT = join(__dirname, '..', '..', '..');
const src = readFileSync(join(ROOT, 'apps/fly/src/app/builtin/course.ts'), 'utf8');

const base: EditPressState = {
    editing: false, sonic: false, walls: true, laid: false, busy: false,
    loadWaitsWalls: false, linkListPending: false, linkWaiting: false, defaultPending: false
};
const comingStates: Array<Partial<EditPressState>> = [
    { linkListPending: true }, { linkWaiting: true }, { defaultPending: true }, { loadWaitsWalls: true }
];

function body(name: string): string {
    const m = new RegExp(`const ${name} = (async )?\\(`).exec(src);
    const at = m ? m.index : -1;
    expect(at, name).toBeGreaterThan(0);
    const indent = src.slice(src.lastIndexOf('\n', at) + 1, at);
    return src.slice(at, src.indexOf(`\n${indent}};`, at));
}

describe('car 19 seam: list presses x the editor key (one way of waiting)', () => {
    it('in every state with a course on its way both wait and neither makes a random course', () => {
        for (const c of comingStates) {
            const s = { ...base, ...c };
            expect(courseComing(s)).toBe(true);
            expect(editPress(s, false)).toEqual({ kind: 'wait', line: 'course.edit.coming' });
            expect(listPress('toggle', { listPending: false, laid: false, courseComing: courseComing(s) })).toEqual({ kind: 'coming', line: 'course.coming' });
        }
    });
    it('with nothing on its way and the list in, the editor makes one and Shift+T flies one: both act at once', () => {
        expect(editPress(base, false)).toEqual({ kind: 'generate' });
        expect(listPress('toggle', { listPending: false, laid: false, courseComing: courseComing(base) })).toEqual({ kind: 'now' });
    });
    it('course.ts asks the list press with edit-press courseComing (the same question), not a second rule', () => {
        expect(body('listAct')).toMatch(/courseComing\(pressState\(\)\)/);
    });
});

describe('car 19 seam: the Generate window during a load (m90-gen place at the press)', () => {
    it('a load does not hold the window back; a making answers with its progress', () => {
        expect(busyForDialog('load')).toBe(false);
        expect(busyForDialog('make')).toBe(true);
    });
    it('openGenerateDialog takes pressHere() before it opens the window and before a direct build', () => {
        const b = body('openGenerateDialog');
        const at = b.indexOf('const at = pressHere()');
        expect(at).toBeGreaterThan(0);
        expect(b.indexOf('genDialog.open(')).toBeGreaterThan(at);
        expect(b.indexOf("generate(seed ?? (from === 'flight'")).toBeGreaterThan(at);
        expect(b).toMatch(/dialogFor = \{ from, seed, at \}/);
    });
});

describe("car 19 seam: a room guest's adopt (gap-gen-asked-course step 5)", () => {
    it("the room's course replaces a load and a making; the pilot's own making keeps its progress", () => {
        expect(overLoad('load', 'room')).toBe('replace');
        expect(overLoad('make', 'room')).toBe('replace');
        expect(overLoad('make', 'pilot')).toBe('wait');
        expect(overLoad('none', 'room')).toBe('go');
    });
});

describe('car 19 seam: the saved-course offer (review minor 2)', () => {
    it('only with no course laid, none coming and none asked for', () => {
        expect(savedOffer({ laid: false, busy: false, chose: false })).toBe(true);
        expect(savedOffer({ laid: false, busy: false, chose: true })).toBe(false);
        expect(savedOffer({ laid: false, busy: true, chose: false })).toBe(false);
        expect(savedOffer({ laid: true, busy: false, chose: false })).toBe(false);
    });
    it("course.ts asks savedOffer with the room's choice and the link's course, and firstOffer only after it", () => {
        const r = body('refresh');
        expect(r).toMatch(/savedOffer\(\{ laid: !!run, busy: busy \|\| linkServer !== null, chose: pilotChose \}\) && firstOffer\(scene\)/);
    });
});
