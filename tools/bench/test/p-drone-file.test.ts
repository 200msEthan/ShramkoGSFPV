// Lane p-drone, S3 (the owner's comment of 2026-11-16: a drone's settings saved to the pilot's own computer as a
// file, loaded back, on another computer too, nothing lost silently). Claims, each failing on the base (the Drones
// page had no file buttons):
//  - "Save this drone to a file" writes the drone with its own settings (the camera angle 0 inside); with the save
//    dialog the page names the file written, without it the line says it is in the browser's downloads folder;
//  - "Load a drone from a file" in an empty profile (another computer): the preview, then the drone with its angle;
//  - the pilot's own values the file would change are named first ("Replace mine", "Save mine to a file first"),
//    nothing is written before the press;
//  - a file of all settings and a file that is not a drone file say what they are and what to do;
//  - a drone file for another drone ends with that drone's "Fly" button (the card's own pick).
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

/** the blobs the page hands to a download, in order */
let downloads: Blob[] = [];
function stubDownloads(): void {
    downloads = [];
    vi.stubGlobal('URL', { createObjectURL: (b: Blob) => { downloads.push(b); return 'blob:x'; }, revokeObjectURL: () => undefined });
}
afterEach(() => { delete (globalThis as { showSaveFilePicker?: unknown }).showSaveFilePicker; });

const memStore = (): PrefsStore => new PrefsStore(SCHEMA, new MemoryBackend(), P.presetResolver(PR.PRESETS, []), { debounceMs: 0 });
const el = (x: unknown): FakeElement => x as FakeElement;
const settle = async (): Promise<void> => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); };
const open = (store: PrefsStore, drone = P.droneOf(store)) => {
    const page = new D.DronePicker(new FakeElement('div') as unknown as HTMLElement, drone, { store, settings: true });
    const picked: string[] = [];
    page.onPick = (id) => { picked.push(id); };
    const q = (sel: string): FakeElement | null => el(page.root).querySelector(sel);
    return { drone, page, picked, q, msg: () => q('[data-testid="drone-file-msg"]')?.textContent ?? '(no line)' };
};
/** the pilot chooses `text` in the page's file dialog */
async function choose(input: FakeElement | null, text: string, name = 'drone.json'): Promise<void> {
    if (!input) throw new Error('no file input on the page');
    (input as unknown as { files: File[]; value: string }).files = [new File([text], name)];
    for (const l of (input as unknown as { listeners: { type: string; fn: (e: unknown) => void }[] }).listeners) if (l.type === 'change') l.fn({ target: input });
    await settle();
}

async function savedFile(store: PrefsStore): Promise<string> {
    stubDownloads();
    const p = open(store);
    p.q('[data-action="drone-file-save"]')?.click();
    await settle();
    expect(downloads.length).toBe(1);
    return downloads[0].text();
}

describe('the Drones page: a drone to a file and back', () => {
    it('Save this drone to a file: the drone and its angle 0 in the bytes; the line names the file and the downloads folder', async () => {
        const store = memStore();
        const drone = P.droneOf(store);
        store.set('camera.uptiltDeg', 0, { drone });
        stubDownloads();
        const p = open(store);
        p.q('[data-action="drone-file-save"]')?.click();
        await settle();
        expect(downloads.length).toBe(1);
        const f = JSON.parse(await downloads[0].text()) as { kind: string; drone: string; settings: { drone: Record<string, Record<string, unknown>> } };
        expect(f.kind).toBe('drone');
        expect(f.drone).toBe(drone);
        expect(f.settings.drone[drone]['camera.uptiltDeg']).toBe(0);
        const slug = PR.PRESETS[drone].name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        expect(p.msg()).toMatch(new RegExp(`gsfpv-drone-${slug}-\\d{4}-\\d\\d-\\d\\d\\.json`));
        expect(p.msg()).toContain('folder where your browser keeps downloads');
    });

    it('with the save dialog the pilot picks the folder and the line names the file written', async () => {
        const store = memStore();
        store.set('camera.uptiltDeg', 0, { drone: P.droneOf(store) });
        let written = '';
        let suggested = '';
        (globalThis as { showSaveFilePicker?: unknown }).showSaveFilePicker = async (o: { suggestedName: string }) => {
            suggested = o.suggestedName;
            return { name: 'my-cine-drone.json', createWritable: async () => ({ write: async (d: string) => { written = d; }, close: async () => undefined }) };
        };
        stubDownloads();
        const p = open(store);
        p.q('[data-action="drone-file-save"]')?.click();
        await settle();
        expect(downloads.length).toBe(0);
        expect(suggested).toMatch(/^gsfpv-drone-/);
        expect(JSON.parse(written).settings.drone[p.drone]['camera.uptiltDeg']).toBe(0);
        expect(p.msg()).toBe('Saved: my-cine-drone.json.');
    });

    it('Load a drone from a file on another computer (an empty profile): the preview, then the drone with its angle 0', async () => {
        const home = memStore();
        const drone = P.droneOf(home);
        home.set('camera.uptiltDeg', 0, { drone });
        home.set('physics.vCrash', 7, { drone });
        const text = await savedFile(home);

        const fresh = memStore();
        const p = open(fresh, drone);
        await choose(p.q('[data-testid="drone-file-input"]'), text);
        expect(p.q('[data-testid="drone-file-preview"]')?.hidden).toBe(false);
        expect(p.q('[data-testid="drone-file-ask"]')).toBeNull();
        // the line under Replace / Merge speaks of this drone only (not "this browser gets exactly the file's settings")
        const hint = p.q('[data-testid="drone-file-preview"]')?.querySelector('[data-testid="import-mode-hint"]')?.textContent ?? '';
        expect(hint).toContain('other drones');
        expect(hint).not.toContain('this browser gets exactly');
        expect(fresh.get('camera.uptiltDeg', { drone })).not.toBe(0);
        p.q('[data-testid="drone-file-preview"]')?.querySelector('[data-action="settings-import-apply"]')?.click();
        expect(fresh.get('camera.uptiltDeg', { drone })).toBe(0);
        expect(fresh.get('physics.vCrash', { drone })).toBe(7);
        expect(p.msg()).toContain('Loaded');
        // the Drones page's own row shows the loaded angle at once
        const field = p.q('[data-testid="drone-setting-camera.uptiltDeg"]')?.querySelector('input.num');
        expect((field as unknown as { value: string }).value).toBe('0');
    });

    it('a drone the pilot already has own values for asks first; nothing is written before the press', async () => {
        const store = memStore();
        const drone = P.droneOf(store);
        store.set('camera.uptiltDeg', 0, { drone });
        const text = await savedFile(store);
        store.set('camera.uptiltDeg', 40, { drone });
        stubDownloads();
        const p = open(store);
        await choose(p.q('[data-testid="drone-file-input"]'), text);
        expect(p.q('[data-testid="drone-file-ask"]')?.textContent).toContain('1 of them will change');
        const preview = p.q('[data-testid="drone-file-preview"]');
        expect(preview?.querySelector('[data-action="settings-import-apply"]')?.textContent).toBe('Replace mine');
        expect(store.get('camera.uptiltDeg', { drone })).toBe(40);
        // "Save mine to a file first": a copy of the pilot's own drone (angle 40) is written, still nothing replaced
        preview?.querySelector('[data-action="drone-file-save-mine"]')?.click();
        await settle();
        expect(JSON.parse(await downloads[0].text()).settings.drone[drone]['camera.uptiltDeg']).toBe(40);
        expect(store.get('camera.uptiltDeg', { drone })).toBe(40);
        preview?.querySelector('[data-action="settings-import-cancel"]')?.click();
        expect(store.get('camera.uptiltDeg', { drone })).toBe(40);
    });

    it('a file of all settings, a broken file and someone else\'s JSON say what they are and what to do', async () => {
        const store = memStore();
        const p = open(store);
        const input = p.q('[data-testid="drone-file-input"]');
        await choose(input, JSON.stringify(store.exportFile()));
        expect(p.msg()).toBe('This is a file of all settings. Open Settings, Data, Import settings.');
        await choose(input, '{ broken');
        expect(p.msg()).toContain('This is not a drone file of ShramkoGSFPV');
        await choose(input, '{"hello":1}');
        expect(p.msg()).toContain('This is not a drone file of ShramkoGSFPV');
        expect(p.q('[data-testid="drone-file-preview"]')?.hidden).toBe(true);
    });

    it('a file of another drone: after the load the line has that drone\'s Fly button (the card\'s own pick)', async () => {
        const store = memStore();
        const drone = P.droneOf(store);
        const other = Object.keys(PR.PRESETS).find((id) => id !== drone) ?? '';
        store.set('camera.uptiltDeg', 3, { drone: other });
        stubDownloads();
        const src = open(store, other);
        src.q('[data-action="drone-file-save"]')?.click();
        await settle();
        const text = await downloads[0].text();

        const p = open(memStore(), drone);
        await choose(p.q('[data-testid="drone-file-input"]'), text);
        p.q('[data-testid="drone-file-preview"]')?.querySelector('[data-action="settings-import-apply"]')?.click();
        p.q('[data-testid="drone-file-msg"]')?.querySelector('[data-action="drone-file-fly"]')?.click();
        expect(p.picked).toEqual([other]);
    });
});
