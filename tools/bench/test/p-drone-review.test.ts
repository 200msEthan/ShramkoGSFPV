// Independent review of lane p-drone (train 5, car 13): the reviewer's own round trip through the Drones page.
// Five changed settings saved to a file, the profile wiped, the file loaded: all five back; the same file into a
// profile with other values: the question first, then Replace; a second try: "Save mine to a file first" keeps the
// pilot's values and writes them; a value outside its range is clamped and the preview says so; hostile files
// (not JSON, a huge number, a key of another scope, markup in a name) change nothing they must not and throw nothing.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MemoryBackend, PrefsStore, SCHEMA } from '../../../packages/prefs/src';
import { fakeDocument, FakeElement } from './helpers/fake-dom';

vi.mock('../../../apps/fly/src/drones3d', () => ({ mountStage: () => ({ dispose: () => undefined, setDrone: () => undefined }) }));

type DroneUi = typeof import('../../../apps/fly/src/ui/drone');
type AppPrefs = typeof import('../../../apps/fly/src/app/prefs');
type Presets = typeof import('../../../apps/fly/src/presets');
let D: DroneUi, P: AppPrefs, PR: Presets;

beforeAll(async () => {
    const doc = fakeDocument();
    doc.createElement = (tag: string) => { const e = new FakeElement(tag); (e as unknown as { scrollIntoView(): void }).scrollIntoView = () => undefined; if (tag === 'canvas') (e as unknown as { getContext(): null }).getContext = () => null; return e; };
    vi.stubGlobal('document', doc);
    vi.stubGlobal('location', { search: '', pathname: '/en/fly/', href: 'http://127.0.0.1/en/fly/', origin: 'http://127.0.0.1' });
    vi.stubGlobal('history', { state: null, replaceState: () => undefined });
    vi.stubGlobal('navigator', { languages: ['en'], language: 'en' });
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined }));
    vi.stubGlobal('addEventListener', () => undefined);
    vi.stubGlobal('removeEventListener', () => undefined);
    D = await import('../../../apps/fly/src/ui/drone');
    P = await import('../../../apps/fly/src/app/prefs');
    PR = await import('../../../apps/fly/src/presets');
});

let downloads: Blob[] = [];
function stubDownloads(): void {
    downloads = [];
    vi.stubGlobal('URL', { createObjectURL: (b: Blob) => { downloads.push(b); return 'blob:x'; }, revokeObjectURL: () => undefined });
}
afterEach(() => { delete (globalThis as { showSaveFilePicker?: unknown }).showSaveFilePicker; });

const memStore = (): PrefsStore => new PrefsStore(SCHEMA, new MemoryBackend(), P.presetResolver(PR.PRESETS, []), { debounceMs: 0 });
const el = (x: unknown): FakeElement => x as FakeElement;
const settle = async (): Promise<void> => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); };
const open = (store: PrefsStore, drone: string) => {
    const page = new D.DronePicker(new FakeElement('div') as unknown as HTMLElement, drone, { store, settings: true });
    const q = (sel: string): FakeElement | null => el(page.root).querySelector(sel);
    return { q, msg: () => q('[data-testid="drone-file-msg"]')?.textContent ?? '(no line)', preview: () => q('[data-testid="drone-file-preview"]') };
};
async function choose(input: FakeElement | null, text: string): Promise<void> {
    if (!input) throw new Error('no file input on the page');
    (input as unknown as { files: File[]; value: string }).files = [new File([text], 'mine.json')];
    for (const l of (input as unknown as { listeners: { type: string; fn: (e: unknown) => void }[] }).listeners) if (l.type === 'change') l.fn({ target: input });
    await settle();
}

const FIVE: Record<string, number> = { 'camera.uptiltDeg': 0, 'camera.fovDeg': 130, 'physics.vCrash': 8.5, 'level.angleLimitDeg': 40, 'physics.twr': 9 };
const OTHER: Record<string, number> = { 'camera.uptiltDeg': 33, 'camera.fovDeg': 90, 'physics.vCrash': 3, 'level.angleLimitDeg': 70, 'physics.twr': 4 };
const valuesOf = (s: PrefsStore, drone: string): Record<string, unknown> => Object.fromEntries(Object.keys(FIVE).map((id) => [id, s.get(id, { drone })]));

async function saveFive(): Promise<{ drone: string; text: string }> {
    const s = memStore();
    const drone = P.droneOf(s);
    for (const [id, v] of Object.entries(FIVE)) s.set(id, v, { drone });
    stubDownloads();
    open(s, drone).q('[data-action="drone-file-save"]')?.click();
    await settle();
    expect(downloads.length).toBe(1);
    return { drone, text: await downloads[0].text() };
}

describe('review p-drone: my own round trip', () => {
    it('five settings saved; the profile wiped; the file loaded: all five back', async () => {
        const { drone, text } = await saveFive();
        const bytes = JSON.parse(text) as { kind: string; settings: { drone: Record<string, Record<string, number>> } };
        expect(bytes.kind).toBe('drone');
        expect(bytes.settings.drone[drone]).toEqual(FIVE);
        const wiped = memStore();
        const p = open(wiped, drone);
        await choose(p.q('[data-testid="drone-file-input"]'), text);
        expect(p.preview()?.hidden).toBe(false);
        expect(p.q('[data-testid="drone-file-ask"]')).toBeNull();
        expect(valuesOf(wiped, drone)).not.toEqual(FIVE);
        p.q('[data-action="settings-import-apply"]')?.click();
        await settle();
        expect(valuesOf(wiped, drone)).toEqual(FIVE);
    });

    it('into a profile with other values: the question first, nothing written; Replace: the file wins', async () => {
        const { drone, text } = await saveFive();
        const s = memStore();
        for (const [id, v] of Object.entries(OTHER)) s.set(id, v, { drone });
        const p = open(s, drone);
        await choose(p.q('[data-testid="drone-file-input"]'), text);
        expect(p.q('[data-testid="drone-file-ask"]')?.textContent).toContain('5 of them will change');
        expect(valuesOf(s, drone)).toEqual(OTHER);
        const apply = p.q('[data-action="settings-import-apply"]');
        expect(apply?.textContent).toBe('Replace mine');
        apply?.click();
        await settle();
        expect(valuesOf(s, drone)).toEqual(FIVE);
    });

    it('second try: Save mine to a file first writes the pilot\'s own values and keeps them; Cancel changes nothing', async () => {
        const { drone, text } = await saveFive();
        const s = memStore();
        for (const [id, v] of Object.entries(OTHER)) s.set(id, v, { drone });
        const p = open(s, drone);
        await choose(p.q('[data-testid="drone-file-input"]'), text);
        stubDownloads();
        p.q('[data-action="drone-file-save-mine"]')?.click();
        await settle();
        expect(downloads.length).toBe(1);
        expect((JSON.parse(await downloads[0].text()) as { settings: { drone: Record<string, unknown> } }).settings.drone[drone]).toEqual(OTHER);
        p.q('[data-action="settings-import-cancel"]')?.click();
        await settle();
        expect(valuesOf(s, drone)).toEqual(OTHER);
    });

    it('negative control: a value outside the range edited into the file is clamped and the preview says so', async () => {
        const { drone, text } = await saveFive();
        const f = JSON.parse(text) as { settings: { drone: Record<string, Record<string, number>> } };
        f.settings.drone[drone]['camera.uptiltDeg'] = 999;
        const s = memStore();
        const p = open(s, drone);
        await choose(p.q('[data-testid="drone-file-input"]'), JSON.stringify(f));
        expect(p.preview()?.textContent).toMatch(/camera\.uptiltDeg@/);
        p.q('[data-action="settings-import-apply"]')?.click();
        await settle();
        expect(s.get('camera.uptiltDeg', { drone })).toBe(50);
    });

    it('hostile files: not JSON, a huge number, another scope, markup in a name: nothing breaks, the name is text', async () => {
        const { drone, text } = await saveFive();
        const s = memStore();
        s.set('display.hud', false);
        const before = JSON.stringify(s.exportFile({ include: [] }).settings);
        const p = open(s, drone);
        await choose(p.q('[data-testid="drone-file-input"]'), '{ not json');
        expect(p.msg()).toContain('not a drone file');
        const evil = { ...(JSON.parse(text) as object), drone: 'no-such-drone', droneName: '<img src=x onerror=alert(1)>' };
        await choose(p.q('[data-testid="drone-file-input"]'), JSON.stringify(evil));
        expect(p.msg()).toContain('<img src=x onerror=alert(1)>');
        expect(p.q('[data-testid="drone-file-msg"] img')).toBeNull();
        const f = JSON.parse(text) as { settings: { global: Record<string, unknown>; drone: Record<string, Record<string, number>> } };
        f.settings.global['display.hud'] = true;
        f.settings.drone[drone]['physics.vCrash'] = 1e308;
        await choose(p.q('[data-testid="drone-file-input"]'), JSON.stringify(f));
        expect(p.preview()?.textContent).toMatch(/display\.hud/);
        p.q('[data-action="settings-import-apply"]')?.click();
        await settle();
        expect(s.get('display.hud')).toBe(false);
        expect(s.get('physics.vCrash', { drone })).toBe(10);
        expect(JSON.stringify(s.exportFile({ include: [] }).settings)).not.toBe(before);
    });
});
