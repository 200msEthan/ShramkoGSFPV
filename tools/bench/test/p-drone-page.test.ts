// Lane p-drone, S2 (item R-20261115-0001: "manual camera angle support. set it to 0 degree for cinematic flying?"):
// the Drones page shows the drone's own settings and says where the pilot's data is.
// Claims, each failing on the base (the Drones page had no such part):
//  - the Drones page's camera angle and the settings screen's Camera uptilt are ONE value: a change on the Drones
//    page shows in Settings at once, and a change in Settings shows on the Drones page at once;
//  - the plain line about where the data is kept is on the Drones page, in sight (not hidden), in all four languages;
//  - "All settings of this drone" opens Settings on the rows of scope 'drone' only (advanced ones included).
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO } from '../../../packages/prefs/test/helpers';
import { MemoryBackend, PrefsStore, SCHEMA } from '../../../packages/prefs/src';
import { fakeDocument, FakeElement } from './helpers/fake-dom';

vi.mock('../../../apps/fly/src/drones3d', () => ({ mountStage: () => ({ dispose: () => undefined, setDrone: () => undefined }) }));

type DroneUi = typeof import('../../../apps/fly/src/ui/drone');
type Screen = typeof import('../../../apps/fly/src/ui/settings/screen');
type AppPrefs = typeof import('../../../apps/fly/src/app/prefs');
type Presets = typeof import('../../../apps/fly/src/presets');
let D: DroneUi, S: Screen, P: AppPrefs, PR: Presets;

beforeAll(async () => {
    const doc = fakeDocument();
    // the rate curve's canvas: no 2D context in Node (curve() then draws nothing)
    // (and no layout: scrollIntoView does nothing)
    doc.createElement = (tag: string) => { const e = new FakeElement(tag); (e as unknown as { scrollIntoView(): void }).scrollIntoView = () => undefined; if (tag === 'canvas') (e as unknown as { getContext(): null }).getContext = () => null; return e; };
    vi.stubGlobal('document', doc);
    vi.stubGlobal('location', { search: '', pathname: '/en/fly/', href: 'http://127.0.0.1/en/fly/', origin: 'http://127.0.0.1' });
    vi.stubGlobal('history', { state: null, replaceState: () => undefined });
    vi.stubGlobal('navigator', { languages: ['en'], language: 'en' });
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined }));
    vi.stubGlobal('addEventListener', () => undefined);
    vi.stubGlobal('removeEventListener', () => undefined);
    D = await import('../../../apps/fly/src/ui/drone');
    S = await import('../../../apps/fly/src/ui/settings/screen');
    P = await import('../../../apps/fly/src/app/prefs');
    PR = await import('../../../apps/fly/src/presets');
});

const memStore = (): PrefsStore => new PrefsStore(SCHEMA, new MemoryBackend(), P.presetResolver(PR.PRESETS, []), { debounceMs: 0 });
const el = (x: unknown): FakeElement => x as FakeElement;
/** a change event on a field, as a pilot leaving it does (the fake DOM keeps listeners private) */
function typeInto(field: FakeElement, v: string): void {
    (field as unknown as { value: string }).value = v;
    for (const l of (field as unknown as { listeners: { type: string; fn: (e: unknown) => void }[] }).listeners) if (l.type === 'change') l.fn({ target: field });
}
const valueOf = (field: FakeElement | null): string => (field as unknown as { value: string } | null)?.value ?? '(no field)';
const visible = (root: FakeElement, e: FakeElement | null): boolean => {
    for (let x: FakeElement | null = e; x && x !== root; x = x.parentNode) if (x.hidden) return false;
    return !!e;
};

function openBoth(store: PrefsStore) {
    const drone = P.droneOf(store);
    const page = new D.DronePicker(new FakeElement('div') as unknown as HTMLElement, drone, { store, settings: true });
    const screen = new S.SettingsScreen(new FakeElement('div') as unknown as HTMLElement, { store, scene: null, reload: () => undefined, onClose: () => undefined });
    const pageField = el(page.root).querySelector('[data-testid="drone-setting-camera.uptiltDeg"]')?.querySelector('input.num') ?? null;
    const setField = el(screen.root).querySelector('[data-testid="setting-camera.uptiltDeg"]')?.querySelector('input.num') ?? null;
    return { drone, page, screen, pageField, setField };
}

describe('p-drone S2: the Drones page shows the drone\'s own settings', () => {
    it('the camera angle on the Drones page and Settings, Camera are one value, both ways, at once', () => {
        const store = memStore();
        const { drone, page, screen, pageField, setField } = openBoth(store);
        expect(pageField, 'the Drones page has the camera angle row').not.toBeNull();
        expect(setField).not.toBeNull();
        typeInto(pageField as FakeElement, '0');
        expect(store.get('camera.uptiltDeg', { drone })).toBe(0);
        expect(valueOf(setField), 'Settings shows the 0 set on the Drones page').toBe('0');
        typeInto(setField as FakeElement, '12');
        expect(valueOf(pageField), 'the Drones page shows the 12 set in Settings').toBe('12');
        // only that drone changed: another drone keeps its own angle
        const other = Object.keys(PR.PRESETS).find((id) => id !== drone) as string;
        expect(store.isExplicit('camera.uptiltDeg', { drone: other })).toBe(false);
        page.remove();
        screen.close();
    });

    it('the camera angle comes first, at most four rows, every one a drone setting of the schema', () => {
        const store = memStore();
        const page = new D.DronePicker(new FakeElement('div') as unknown as HTMLElement, P.droneOf(store), { store, settings: true });
        const ids = el(page.root).querySelectorAll('.dset-row').map((r) => r.getAttribute('data-id'));
        expect(ids[0]).toBe('camera.uptiltDeg');
        expect(ids.length).toBeGreaterThan(0);
        expect(ids.length).toBeLessThanOrEqual(4);
        for (const id of ids) expect(SCHEMA.byId.get(id as string)?.scope).toBe('drone');
        expect(el(page.root).querySelector('[data-action="drone-all-settings"]'), 'the link to all of the drone\'s settings').not.toBeNull();
        page.remove();
    });

    it('the line about where the data is kept is on the page, in sight, and in all four languages', () => {
        const store = memStore();
        const page = new D.DronePicker(new FakeElement('div') as unknown as HTMLElement, P.droneOf(store), { store });
        const root = el(page.root);
        const where = root.querySelector('[data-testid="drone-data-where"]');
        const all = root.querySelector('[data-testid="drone-data-all"]');
        expect(visible(root, where), 'the data line is on the page and not hidden').toBe(true);
        expect(where?.textContent).toMatch(/kept in this browser on this computer/);
        expect(where?.textContent).toMatch(/save the drone to a file/);
        expect(visible(root, all)).toBe(true);
        expect(all?.textContent).toMatch(/Settings, Data/);
        page.remove();
        const en = JSON.parse(readFileSync(join(REPO, 'packages/i18n/locales/fly/dronepage/en.json'), 'utf8')) as Record<string, string>;
        for (const lang of ['es', 'pl', 'ru']) {
            const d = JSON.parse(readFileSync(join(REPO, `packages/i18n/locales/fly/dronepage/${lang}.json`), 'utf8')) as Record<string, string>;
            expect(Object.keys(d).sort(), lang).toEqual(Object.keys(en).sort());
            for (const k of Object.keys(en)) expect(d[k], `${lang} ${k}`).not.toBe(en[k]);
        }
    });

    it('"All settings of this drone" opens Settings on the rows of scope drone only, the advanced ones too', () => {
        const store = memStore();
        const screen = new S.SettingsScreen(new FakeElement('div') as unknown as HTMLElement, { store, scene: null, reload: () => undefined, onClose: () => undefined }, { focus: 'camera.uptiltDeg', scope: 'drone' });
        const rows = el(screen.root).querySelectorAll('.sr');
        const shown = rows.filter((r) => !r.hidden);
        expect(shown.length).toBe(SCHEMA.defs.filter((d) => d.scope === 'drone' && rows.some((r) => r.getAttribute('data-id') === d.id)).length);
        expect(shown.every((r) => r.getAttribute('data-scope') === 'drone')).toBe(true);
        expect(shown.some((r) => r.getAttribute('data-id') === 'physics.twr'), 'an advanced drone row shows too').toBe(true);
        expect(el(screen.root).querySelector('[data-testid="settings-drone-only"]')?.hidden).toBe(false);
        // "Show all settings" leaves the view: a global row shows again
        el(screen.root).querySelector('[data-action="settings-scope-all"]')?.click();
        expect(rows.some((r) => !r.hidden && r.getAttribute('data-scope') === 'global')).toBe(true);
        screen.close();
    });
});
