// Lane m87-default-page S2 (the owner's message 87): the on-screen Course on/off and the pause menu's 'Courses of this
// scene' (apps/fly/src/course/course-switch.ts, used by apps/fly/src/app/builtin/course.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// the module's ui/dom.ts loads the page's i18n, which reads the address when it loads
vi.hoisted(() => {
    const g = globalThis as Record<string, unknown>;
    g.location ??= { search: '', pathname: '/en/fly/', href: 'http://127.0.0.1/en/fly/', origin: 'http://127.0.0.1' };
    g.navigator ??= { languages: ['en'], language: 'en' };
    g.document ??= { documentElement: { lang: 'en' } };
});
import { fakeDocument, FakeElement } from './helpers/fake-dom';
import { courseListPanel, LIST_MAX, listEntries, switchButton, switchOnIndex, switchState } from '../../../apps/fly/src/course/course-switch';
import type { SwitchAsk } from '../../../apps/fly/src/course/course-switch';
import type { CourseRow } from '../../../apps/fly/src/course/store';

const SCENE = 'd752c7bd';
const row = (n: number, kind: string, gates = 8): CourseRow => ({
    id: `${SCENE}-0000000${n}`, version: 1, title: `Course ${n}`, gates, lengthM: 100, created: '2026-12-20', creator: { kind, name: kind === 'pilot' ? 'P' : null }
});
const ask = (o: Partial<SwitchAsk> = {}): SwitchAsk => ({ sound: false, editing: false, laid: false, on: false, busy: false, saved: 0, ...o });

describe('the on-screen course switch', () => {
    it('is shown whenever the scene has a course to show, and says on only while one is shown', () => {
        expect(switchState(ask())).toEqual({ shown: false, on: false });
        expect(switchState(ask({ saved: 2 }))).toEqual({ shown: true, on: false });
        expect(switchState(ask({ laid: true, on: true }))).toEqual({ shown: true, on: true });
        expect(switchState(ask({ laid: true, on: false, saved: 1 }))).toEqual({ shown: true, on: false });
        expect(switchState(ask({ busy: true }))).toEqual({ shown: true, on: false });
    });

    it('is not there in Fly by Sound (its key does nothing there) nor in the course editor', () => {
        expect(switchState(ask({ sound: true, laid: true, on: true })).shown).toBe(false);
        expect(switchState(ask({ editing: true, laid: true, on: true })).shown).toBe(false);
    });

    it('turns the default course on first when no course is laid, else the first of the list', () => {
        const rows = [row(1, 'pilot'), row(2, 'admin')];
        expect(switchOnIndex(rows, rows[1].id)).toBe(1);
        expect(switchOnIndex(rows, null)).toBe(0);
        expect(switchOnIndex(rows, `${SCENE}-99999999`)).toBe(0);
    });
});

describe("the list 'Courses of this scene'", () => {
    it('puts the default course first and marks it; the author is the admin or a pilot', () => {
        const rows = [row(1, 'pilot', 5), row(2, 'admin', 12), row(3, 'generator', 7)];
        const e = listEntries(rows, rows[1].id);
        expect(e.map((x) => [x.index, x.author, x.gates, x.isDefault])).toEqual([[1, 'admin', 12, true], [0, 'pilot', 5, false], [2, 'pilot', 7, false]]);
    });

    it('stays short', () => {
        const rows = Array.from({ length: 20 }, (_, i) => row(i % 10, 'pilot'));
        expect(listEntries(rows, null)).toHaveLength(LIST_MAX);
    });
});

describe('the DOM pieces', () => {
    beforeEach(() => vi.stubGlobal('document', fakeDocument()));
    afterEach(() => vi.unstubAllGlobals());

    it('the button paints its state and presses the toggle', () => {
        const press = vi.fn();
        const b = switchButton({ label: (on) => (on ? 'Course: on' : 'Course: off'), name: (on) => (on ? 'Hide' : 'Show') }, press);
        const el = b.el as unknown as FakeElement & { blur(): void };
        el.blur = () => undefined;
        expect(el.hidden).toBe(true);
        b.paint({ shown: true, on: true });
        expect(el.hidden).toBe(false);
        expect(el.getAttribute('aria-pressed')).toBe('true');
        expect(el.classList.contains('on')).toBe(true);
        expect(el.textContent).toContain('Course: on');
        b.paint({ shown: true, on: false });
        expect(el.getAttribute('aria-label')).toBe('Show');
        el.click();
        expect(press).toHaveBeenCalledTimes(1);
    });

    it('one press on a row flies that course; the cross closes the window', () => {
        const parent = new FakeElement('div');
        const rows = [row(1, 'pilot'), row(2, 'admin')];
        const pick = vi.fn();
        const closed = vi.fn();
        const words = { title: 'Courses of this scene', author: (k: string) => k, gates: (n: number) => `gates: ${n}`, isDefault: 'default' };
        courseListPanel(parent as unknown as HTMLElement, listEntries(rows, rows[1].id), words, pick, closed);
        const buttons = parent.querySelectorAll('button.course-list-row');
        expect(buttons).toHaveLength(2);
        expect(buttons[0].getAttribute('data-course')).toBe(rows[1].id);
        expect(buttons[0].textContent).toContain('default');
        buttons[1].click();
        expect(pick).toHaveBeenCalledWith(expect.objectContaining({ index: 0, id: rows[0].id }));
        courseListPanel(parent as unknown as HTMLElement, listEntries(rows, null), words, pick, closed);
        parent.querySelector('button.panel-x')!.click();
        expect(closed).toHaveBeenCalledTimes(1);
    });
});
