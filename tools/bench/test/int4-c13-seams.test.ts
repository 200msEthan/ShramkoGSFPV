// Integration car 13 (train 5): the seams of the pilots' lanes p-start and p-drone with car 16's courses and the settings file.
// (1) p-start x courses: while a course is on, key R starts before its gate 1 (the header's rule); "Start here" and "Use the
//     scan's own start" are kept or dropped for the time without a course and the line says so; when the course goes off,
//     key R's start is the pilot's own again (or the scan's). The real FlightSession on a synthetic scan, the real PrefsStore.
// (2) p-drone x Settings, Data: a file of one drone opened in the file of all settings says it is one drone's file and the
//     line under Replace / Merge is the drone file's; applying it changes that drone only.
// Negative control: on the merge head 941d59c3 (before this car's repair) pressStartHere with a course on moves key R's start
// to the pilot's place, startWithoutCourse does not exist, and the Data screen has no import-one-drone line.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MemoryBackend, PrefsStore, SCHEMA, droneFileOf } from '../../../packages/prefs/src';
import type { ResolvedScene } from '../../../packages/scenes/src';
import { S } from '@gsfpv/sim-core';
import { FakeStorage } from '../../../packages/prefs/test/helpers';
import { blocksFromFn, encodeCollision } from '../../../packages/collision/test/helpers';
import type { Dims } from '../../../packages/collision/test/helpers';
import type { FlightSession as Ses, SessionOptions } from '../../../apps/fly/src/session';
import { fakeDocument, FakeElement } from './helpers/fake-dom';

type SessionMod = typeof import('../../../apps/fly/src/session');
type StartHereMod = typeof import('../../../apps/fly/src/app/builtin/start-here');
type I18nMod = typeof import('../../../apps/fly/src/i18n');
type DataMod = typeof import('../../../apps/fly/src/ui/settings/data');
type AppPrefs = typeof import('../../../apps/fly/src/app/prefs');
type Presets = typeof import('../../../apps/fly/src/presets');
let SM: SessionMod, SH: StartHereMod, I18N: I18nMod, DATA: DataMod, P: AppPrefs, PR: Presets;

const RES = 0.25;
const dims: Dims = [160, 24, 160];
const col = encodeCollision(dims, blocksFromFn(dims, (_ix, iy) => iy === 0), { res: RES });
const SCAN = 'int4-c13-synthetic';
const VERSION = 2;
const clock = { t: 0 };
const live: Ses[] = [];

beforeAll(async () => {
    const doc = fakeDocument();
    doc.createElement = (tag: string) => { const e = new FakeElement(tag); (e as unknown as { scrollIntoView(): void }).scrollIntoView = () => undefined; return e; };
    vi.stubGlobal('document', Object.assign(doc, { cookie: '', visibilityState: 'visible' }));
    vi.stubGlobal('location', { search: '', pathname: '/en/fly/', href: 'http://127.0.0.1/en/fly/', origin: 'http://127.0.0.1' });
    vi.stubGlobal('history', { state: null, replaceState: () => undefined });
    vi.stubGlobal('navigator', { languages: ['en'], language: 'en' });
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined }));
    vi.stubGlobal('addEventListener', () => undefined);
    vi.stubGlobal('removeEventListener', () => undefined);
    vi.stubGlobal('localStorage', new FakeStorage());
    SM = await import('../../../apps/fly/src/session');
    SH = await import('../../../apps/fly/src/app/builtin/start-here');
    I18N = await import('../../../apps/fly/src/i18n');
    DATA = await import('../../../apps/fly/src/ui/settings/data');
    P = await import('../../../apps/fly/src/app/prefs');
    PR = await import('../../../apps/fly/src/presets');
    I18N.setLocale('en');
});
afterEach(() => {
    for (const s of live.splice(0)) s.dispose();
});

function silentRenderer(): NonNullable<SessionOptions['renderer']> {
    const app = { on() { /* no frames */ }, off() { /* no frames */ } };
    return new Proxy({}, { get: (_t, k) => (k === 'app' ? app : k === 'then' ? undefined : () => undefined) }) as NonNullable<SessionOptions['renderer']>;
}

async function session(): Promise<Ses> {
    vi.spyOn(performance, 'now').mockImplementation(() => clock.t);
    const scene = { id: SCAN, version: VERSION, settings: {}, camera: null, contentUrl: '', contentKind: 'meta', content: [], collisionUrl: null, background: [0, 0, 0], tonemapping: 'linear' } as unknown as ResolvedScene;
    const ses = await SM.FlightSession.start({} as HTMLCanvasElement, {
        sceneId: SCAN, world: { scene, collision: col, sha256: 'c13', spawn: [30, 1.5, 30, 0] }, renderer: silentRenderer(), crashOn: false, windSeed: 1
    });
    live.push(ses);
    (ses as { builtin: unknown }).builtin = null;
    ses.spawnFrom = 'scan';
    return ses;
}

const prefsStore = (): PrefsStore => new PrefsStore(SCHEMA, new MemoryBackend(), { field: () => undefined });
const COURSE = { pos: [10, 1.5, 30], yawDeg: 180 } as never;

describe('p-start x courses: a course on keeps key R before gate 1; the pilot\'s start applies when no course is on', () => {
    it('Start here with a course on: kept for later, key R still before gate 1, the line says so; course off: his place', async () => {
        const prefs = prefsStore();
        const ses = await session();
        ses.placeAtStart(COURSE);
        expect(ses.spawnFrom).toBe('course');
        ses.sim.s[S.px] = 25; ses.sim.s[S.py] = 2; ses.sim.s[S.pz] = 12;
        const r = SH.pressStartHere(ses, prefs);
        expect(r).toMatchObject({ did: 'kept', course: true });
        expect(SH.keptStart(prefs, SCAN)?.p).toEqual([25, 2, 12]);
        expect(ses.spawnFrom).toBe('course');
        expect(ses.spawn.slice(0, 3)).toEqual([10, 1.5, 30]);
        expect(SH.startHereText(r)).toContain('gate 1');
        // the course goes off (Course off, hidden, closed): key R's start is his place
        SH.startWithoutCourse(ses, prefs);
        expect(ses.spawnFrom).toBe('pilot');
        expect(ses.spawn.slice(0, 3)).toEqual([25, 2, 12]);
        // a second call (draw() runs again with no course) changes nothing
        SH.startWithoutCourse(ses, prefs);
        expect(ses.spawn.slice(0, 3)).toEqual([25, 2, 12]);
        // the course on again: before gate 1 again
        ses.placeAtStart(COURSE);
        expect(ses.spawn.slice(0, 3)).toEqual([10, 1.5, 30]);
    });

    it('Use the scan\'s own start with a course on: dropped, the craft and key R stay before gate 1; course off: the scan\'s start', async () => {
        const prefs = prefsStore();
        prefs.set('scene.start', { p: [25, 2, 12], yawDeg: 0, v: VERSION }, { scene: SCAN });
        const ses = await session();
        ses.placeAtStart(COURSE);
        const spy = vi.spyOn(ses, 'respawnStart');
        const r = SH.pressStartHere(ses, prefs);
        expect(r).toEqual({ did: 'dropped', course: true });
        expect(spy).not.toHaveBeenCalled();
        expect(SH.keptStart(prefs, SCAN)).toBeNull();
        expect(ses.spawn.slice(0, 3)).toEqual([10, 1.5, 30]);
        expect(SH.startHereText(r)).toContain('gate 1');
        SH.startWithoutCourse(ses, prefs);
        expect(ses.spawnFrom).toBe('scan');
        expect(ses.spawn.slice(0, 3)).toEqual([30, 1.5, 30]);
    });

    it('no course: startWithoutCourse leaves the scan\'s or the pilot\'s start alone', async () => {
        const prefs = prefsStore();
        const ses = await session();
        SH.startWithoutCourse(ses, prefs);
        expect(ses.spawnFrom).toBe('scan');
        prefs.set('scene.start', { p: [25, 2, 12], yawDeg: 0, v: VERSION }, { scene: SCAN });
        expect(SH.useKeptStart(ses, prefs)).toEqual({ did: 'used' });
        ses.usePilotStart(null);
        SH.startWithoutCourse(ses, prefs);
        expect(ses.spawnFrom).toBe('scan');
    });

    it('the two new lines exist in en, es, pl and ru', () => {
        for (const l of ['en', 'es', 'pl', 'ru'] as const) {
            I18N.setLocale(l);
            for (const k of ['start.keptCourse', 'start.droppedCourse', 'drone.file.isDrone']) expect(I18N.t(k, { drone: 'X' })).not.toBe(k);
        }
        I18N.setLocale('en');
    });
});

describe('p-drone x Settings, Data: a file of one drone read by the file of all settings', () => {
    const settle = async (): Promise<void> => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); };

    it('says it is one drone\'s file, the drone file\'s line under Replace / Merge, and Replace changes that drone only', async () => {
        const home = new PrefsStore(SCHEMA, new MemoryBackend(), P.presetResolver(PR.PRESETS, []), { debounceMs: 0 });
        const drone = P.droneOf(home);
        home.set('camera.uptiltDeg', 0, { drone });
        const file = droneFileOf(home.exportFile(), drone, PR.PRESETS[drone]?.name ?? drone);

        const there = new PrefsStore(SCHEMA, new MemoryBackend(), P.presetResolver(PR.PRESETS, []), { debounceMs: 0 });
        there.set('course.arrows', true);
        const otherBefore = there.get('course.arrows');
        const lines: string[] = [];
        const d = DATA.dataSection({ store: there, say: (s) => lines.push(s), reload: () => undefined });
        const root = d.el as unknown as FakeElement;
        const input = root.querySelector('[data-testid="settings-import-file"]') as unknown as { files: File[]; value: string; listeners: { type: string; fn: (e: unknown) => void }[] };
        input.files = [new File([JSON.stringify(file)], 'gsfpv-drone.json')];
        for (const l of input.listeners) if (l.type === 'change') l.fn({ target: input });
        await settle();
        const one = root.querySelector('[data-testid="import-one-drone"]')?.textContent ?? '';
        expect(one).toContain('one drone');
        expect(one).toContain(PR.PRESETS[drone]?.name ?? drone);
        const hint = root.querySelector('[data-testid="import-mode-hint"]')?.textContent ?? '';
        expect(hint).toContain('other drones');
        root.querySelector('[data-action="settings-import-apply"]')?.click();
        expect(there.get('camera.uptiltDeg', { drone })).toBe(0);
        expect(there.get('course.arrows')).toBe(otherBefore);
    });
});
