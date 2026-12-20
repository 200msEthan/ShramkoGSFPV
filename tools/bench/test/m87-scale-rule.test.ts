// m87-scale: the rule between the admin's default Scene size and the pilot's own size, over one browser
// (one backend) that meets the catalogue twice: before and after the admin published a new default.
//   - a pilot who never changed the size on a scene gets the NEW default on his next visit
//   - a pilot's own change wins for him (even one equal to the old default)
//   - his reset returns him to the admin's CURRENT default
// The page's store is built exactly as boot.ts builds it: presetResolver(PRESETS, catalogue scenes, defaults).
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeStorage } from '../../../packages/prefs/test/helpers';
import { MemoryBackend, PrefsStore, SCHEMA } from '../../../packages/prefs/src';
import { LocalStorageBackend } from '../../../packages/prefs/src/browser';
import { readCatalog } from '../../../packages/scenes/src';
import type { SceneCatalog } from '../../../packages/scenes/src';

type AppPrefs = typeof import('../../../apps/fly/src/app/prefs');
type Presets = typeof import('../../../apps/fly/src/presets');
type Scale = typeof import('../../../apps/fly/src/app/builtin/scale');
type Menu = typeof import('../../../apps/fly/src/app/menu');

let P: AppPrefs, PR: Presets, SC: Scale, MN: Menu;

beforeAll(async () => {
    vi.stubGlobal('location', { href: 'http://127.0.0.1/fly/', search: '', pathname: '/fly/', origin: 'http://127.0.0.1' });
    vi.stubGlobal('history', { state: null, replaceState: () => undefined });
    vi.stubGlobal('document', { cookie: '', documentElement: { lang: '' } });
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('localStorage', new FakeStorage());
    P = await import('../../../apps/fly/src/app/prefs');
    PR = await import('../../../apps/fly/src/presets');
    SC = await import('../../../apps/fly/src/app/builtin/scale');
    MN = await import('../../../apps/fly/src/app/menu');
});

afterEach(() => P.closePagePrefs());

const SCENE = 'd752c7bd';
const OTHER = 'aaaaaa03';

/** The catalogue the page reads: SCENE has the admin's size `scale` (undefined = field empty). */
function catalogue(scale: number | undefined): SceneCatalog {
    return readCatalog({ scenes: [scale === undefined ? { id: SCENE, title: 'S' } : { id: SCENE, title: 'S', scale }, { id: OTHER, title: 'O' }] }) as SceneCatalog;
}

/** One page load of one browser: the same backend, the catalogue as it is published at that time. */
function visit(backend: MemoryBackend, scale: number | undefined): PrefsStore {
    const cat = catalogue(scale);
    return new PrefsStore(SCHEMA, backend, P.presetResolver(PR.PRESETS, cat.scenes, cat.defaults), { debounceMs: 0 });
}

/** The size a scene opens at (flight.ts and SceneHost.load() read it this way). */
const startSize = (prefs: PrefsStore, id: string): number => SC.storedTransform(prefs, id)?.s ?? 1;
const own = (s: number) => ({ s, t: [0, 0, 0] as [number, number, number], v: 0 });

describe('the admin default Scene size and the pilot\'s own size', () => {
    it('a pilot who never changed the size gets a NEW admin default on his next visit', () => {
        const browser = new MemoryBackend();
        expect(startSize(visit(browser, 1.5), SCENE)).toBe(1.5);
        // the admin publishes 2.5; the same browser comes back
        expect(startSize(visit(browser, 2.5), SCENE)).toBe(2.5);
        // the admin empties the field: back to 1
        expect(startSize(visit(browser, undefined), SCENE)).toBe(1);
        // another scene never follows this one
        expect(startSize(visit(browser, 2.5), OTHER)).toBe(1);
    });

    it('a pilot\'s own change wins for him, also over a later admin default and over one equal to the old default', () => {
        const browser = new MemoryBackend();
        const first = visit(browser, 1.5);
        first.set('scene.transform', own(3), { scene: SCENE });
        expect(startSize(visit(browser, 1.5), SCENE)).toBe(3);
        expect(startSize(visit(browser, 2.5), SCENE)).toBe(3);
        // a pilot who pressed ] and [ back to the old default has still made a choice: the new default does not move him
        const second = new MemoryBackend();
        const p = visit(second, 1.5);
        p.set('scene.transform', own(1.5), { scene: SCENE });
        expect(startSize(visit(second, 2.5), SCENE)).toBe(1.5);
    });

    it('the pilot\'s reset returns him to the admin\'s current default, and he follows later defaults again', () => {
        const browser = new MemoryBackend();
        const p = visit(browser, 1.5);
        p.set('scene.transform', own(3), { scene: SCENE });
        const later = visit(browser, 2.5);
        expect(startSize(later, SCENE)).toBe(3);
        later.reset('scene.transform', { scene: SCENE });
        expect(startSize(later, SCENE)).toBe(2.5);
        expect(later.isExplicit('scene.transform', { scene: SCENE })).toBe(false);
        expect(startSize(visit(browser, 4), SCENE)).toBe(4);
    });
});

// ---- the path the pilot clicks: the scale feature installed on a flight, its Reset button, the hook and the Settings reset.
// A page load here is one `flight(...)`: a PrefsStore on the browser's localStorage (as boot.ts opens it), the feature
// installed on a fake flight context, the row of the pause menu built as the menu builds it.

/** Just enough of an element for the feature's row: attributes, children, click listeners. */
class FakeEl {
    readonly attrs = new Map<string, string>();
    readonly kids: unknown[] = [];
    readonly listeners = new Map<string, Array<() => void>>();
    className = '';
    textContent = '';
    hidden = false;
    disabled = false;
    value = '';
    readonly isConnected = true;
    readonly classList = { toggle: () => undefined };
    constructor(readonly tag: string) {}
    setAttribute(k: string, v: string): void {
        this.attrs.set(k, v);
    }
    addEventListener(type: string, fn: () => void): void {
        this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
    }
    append(...c: unknown[]): void {
        this.kids.push(...c);
    }
    click(): void {
        for (const fn of this.listeners.get('click') ?? []) fn();
    }
    /** The descendant whose data-action is `action`. */
    action(action: string): FakeEl {
        const stack: unknown[] = [this];
        while (stack.length) {
            const n = stack.pop();
            if (!(n instanceof FakeEl)) continue;
            if (n.attrs.get('data-action') === action) return n;
            stack.push(...n.kids);
        }
        throw new Error(`no element with data-action ${action}`);
    }
}

interface Flight {
    prefs: PrefsStore;
    size(): number;
    /** the Reset button of the summary row, as the pilot clicks it */
    clickReset(): void;
    hook: { scale?: { size(): number; set(s: number): void; reset(): void } };
    close(): void;
}

/** A page load of one browser: the pilot's localStorage, the catalogue as published now (`scale`), the scale feature installed. */
function flight(storage: Storage, scale: number | undefined): Flight {
    const cat = catalogue(scale);
    const prefs = new PrefsStore(SCHEMA, new LocalStorageBackend(undefined, storage, null), P.presetResolver(PR.PRESETS, cat.scenes, cat.defaults), { debounceMs: 0 });
    const start = SC.storedTransform(prefs, SCENE);
    const session = {
        disposed: false,
        renderer: {},
        paused: false,
        baseCollision: null,
        scene: { version: 1 },
        transform: { s: start?.s ?? 1, t: [0, 0, 0] as [number, number, number] },
        pivot: () => [0, 0, 0],
        setTransform(next: { s: number; t: number[] }) {
            this.transform = { s: next.s, t: [next.t[0], next.t[1], next.t[2]] };
            return { transform: this.transform, pushed: false };
        }
    };
    const off = () => () => undefined;
    const hook: Flight['hook'] = {};
    const menu = Object.create(MN.PauseMenu.prototype) as { rows: Array<() => FakeEl> };
    menu.rows = [];
    const ctx = {
        prefs,
        session,
        scene: { id: SCENE },
        renderer: { renderOnce: () => undefined },
        hud: { flash: () => undefined },
        keys: { on: off },
        events: { on: off },
        menu,
        hook,
        ui: new FakeEl('div')
    };
    const uninstall = SC.scale.install(ctx as never) as () => void;
    const row = menu.rows[0]!();
    return {
        prefs,
        size: () => session.transform.s,
        clickReset: () => row.action('scale-reset').click(),
        hook,
        close: () => {
            uninstall();
            prefs.dispose();
        }
    };
}

const storedText = (storage: FakeStorage): string => [...storage.m.values()].join('\n');

describe('the pilot\'s Reset in flight (the row\'s button, the hook, the Settings row)', () => {
    beforeAll(() => {
        Object.assign(globalThis.document, {
            createElement: (tag: string) => new FakeEl(tag),
            createTextNode: (text: string) => ({ text }),
            querySelector: () => null
        });
        vi.stubGlobal('window', { setTimeout: (fn: () => void, ms?: number) => setTimeout(fn, ms), clearTimeout: (id: number) => clearTimeout(id) });
    });

    /** Admin default 3; the pilot sets his own 2 (stored); `press` resets him; then nothing may be stored and the next default must reach him. */
    function scenario(press: (f: Flight) => void): void {
        const storage = new FakeStorage();
        const f = flight(storage as unknown as Storage, 3);
        expect(f.size()).toBe(3);
        f.hook.scale!.set(2);
        expect(f.size()).toBe(2);
        expect(storedText(storage)).toContain('scene.transform'); // his own size is stored: the check below can fail
        press(f);
        expect(f.size()).toBe(3);
        expect(f.prefs.isExplicit('scene.transform', { scene: SCENE })).toBe(false);
        expect(storedText(storage)).not.toContain('scene.transform');
        f.close();
        // the admin publishes 4 and the pilot reloads
        const later = flight(storage as unknown as Storage, 4);
        expect(later.size()).toBe(4);
        expect(storedText(storage)).not.toContain('scene.transform');
        later.close();
    }

    it('the Reset button of the row stores nothing, and a later admin default reaches the pilot', () => {
        scenario((f) => f.clickReset());
    });

    it('the hook\'s reset (the same change the button makes) stores nothing', () => {
        scenario((f) => f.hook.scale!.reset());
    });

    it('a reset made in the Settings row while flying is applied and stores nothing either', () => {
        scenario((f) => f.prefs.reset('scene.transform', { scene: SCENE }));
    });
});
