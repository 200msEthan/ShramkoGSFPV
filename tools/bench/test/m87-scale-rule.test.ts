// m87-scale: the rule between the admin's default Scene size and the pilot's own size, over one browser
// (one backend) that meets the catalogue twice: before and after the admin published a new default.
//   - a pilot who never changed the size on a scene gets the NEW default on his next visit
//   - a pilot's own change wins for him (even one equal to the old default)
//   - his reset returns him to the admin's CURRENT default
// The page's store is built exactly as boot.ts builds it: presetResolver(PRESETS, catalogue scenes, defaults).
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeStorage } from '../../../packages/prefs/test/helpers';
import { MemoryBackend, PrefsStore, SCHEMA } from '../../../packages/prefs/src';
import { readCatalog } from '../../../packages/scenes/src';
import type { SceneCatalog } from '../../../packages/scenes/src';

type AppPrefs = typeof import('../../../apps/fly/src/app/prefs');
type Presets = typeof import('../../../apps/fly/src/presets');
type Scale = typeof import('../../../apps/fly/src/app/builtin/scale');

let P: AppPrefs, PR: Presets, SC: Scale;

beforeAll(async () => {
    vi.stubGlobal('location', { href: 'http://127.0.0.1/fly/', search: '', pathname: '/fly/', origin: 'http://127.0.0.1' });
    vi.stubGlobal('history', { state: null, replaceState: () => undefined });
    vi.stubGlobal('document', { cookie: '', documentElement: { lang: '' } });
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('localStorage', new FakeStorage());
    P = await import('../../../apps/fly/src/app/prefs');
    PR = await import('../../../apps/fly/src/presets');
    SC = await import('../../../apps/fly/src/app/builtin/scale');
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
