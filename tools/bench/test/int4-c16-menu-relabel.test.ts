// Integration car 16 (train 6), seam (e): the on-screen Course on/off (lane m87-default-page) and the pause menu's row
// 'Course: show / hide' agree. With a mouse the pilot frees the pointer with key Esc, which opens the pause menu, and then
// clicks the Course button beside it: the menu was drawn once at its open, so its row still said 'Course: hide' over a
// hidden course (int4-c16-seams.mjs e-agree, the release build of 2569295e). PauseMenu.relabel() brings the open menu's
// labels and disabled states to the items' state in place; course.ts calls it from its toggle and, while the menu is up,
// every frame (a load that ends under the menu enables its rows).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KEYMAP } from '../../../packages/prefs/src/keymap';
import { KeyRouter } from '../../../apps/fly/src/app/keys';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

interface FakeEl { tagName: string; disabled: boolean; label: { textContent: string }; querySelector(s: string): unknown }
const fakeButton = (text: string, disabled = false): FakeEl => {
    const label = { textContent: text };
    return { tagName: 'BUTTON', disabled, label, querySelector: (s: string) => (s === '.pm-label' ? label : null) };
};

describe('car 16 seam (e): the open pause menu follows the Course button', () => {
    afterEach(() => {
        vi.doUnmock('../../../apps/fly/src/ui/pause');
        vi.unstubAllGlobals();
    });

    async function menuWith(els: Record<string, FakeEl>) {
        vi.resetModules();
        vi.doMock('../../../apps/fly/src/ui/pause', () => ({ pauseMenu: () => () => undefined }));
        vi.stubGlobal('location', { search: '', pathname: '/fly/', href: 'http://127.0.0.1/fly/', origin: 'http://127.0.0.1' });
        vi.stubGlobal('document', { cookie: '', documentElement: { lang: '' }, visibilityState: 'visible', querySelector: () => null });
        const { PauseMenu } = await import('../../../apps/fly/src/app/menu');
        const root = { querySelector: (s: string) => { const m = /^\[data-action="(.+)"\]$/.exec(s); return m ? els[m[1]!] ?? null : null; } };
        const ui = { querySelector: (s: string) => (s === '.pause-menu' ? root : null) } as unknown as HTMLElement;
        return new PauseMenu(ui, new KeyRouter({ map: KEYMAP, isText: () => false }), { pause: () => undefined, resume: () => undefined });
    }

    it('the row says show after the button hid the course, hide after it showed it; a disabled row follows too', async () => {
        let on = true;
        let laid = false;
        const row = fakeButton('Course: hide');
        const save = fakeButton('Save', true);
        const menu = await menuWith({ 'pause.course.toggle': row, 'pause.course.save': save });
        menu.add({ id: 'pause.course.toggle', action: 'course.toggle', labelKey: 'course.menu.off', order: 73, section: 'tools', run: () => undefined, label: () => (on ? 'Course: hide' : 'Course: show') });
        menu.add({ id: 'pause.course.save', action: null, labelKey: 'x', order: 75, section: 'tools', run: () => undefined, enabled: () => laid });
        // closed: nothing is touched
        on = false;
        menu.relabel();
        expect(row.label.textContent).toBe('Course: hide');
        menu.open();
        menu.relabel();
        expect(row.label.textContent).toBe('Course: show');
        on = true;
        laid = true;
        menu.relabel();
        expect(row.label.textContent).toBe('Course: hide');
        expect(save.disabled).toBe(false);
        menu.close();
    });

    it('course.ts calls relabel from its toggle and, with the menu up, every frame', () => {
        const src = readFileSync(`${ROOT}apps/fly/src/app/builtin/course.ts`, 'utf8');
        const toggle = src.slice(src.indexOf('const toggleNow = (): void => {') /* lane fix-early-keys: toggle() is listAct('toggle'), the old body toggleNow */, src.indexOf('// the top row\'s Course on/off'));
        expect(toggle).toContain('ctx.menu.relabel?.()');
        expect(src).toMatch(/ctx\.events\.on\('frame', \(\) => \{\s*paintSwitch\(\);[^]*?if \(ctx\.menu\.isOpen\) ctx\.menu\.relabel\?\.\(\);/);
    });
});
