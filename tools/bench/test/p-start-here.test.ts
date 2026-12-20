// Lane p-start S3 (decisions 2 and 3): the pilot's own start on a scan. "Start here" in the pause menu keeps the craft's
// place and heading for THIS scan in this browser (the per-scan setting scene.start, in the scan's own coordinates, with
// the scan's version); key R (session.respawnStart, the 'start' respawn) and the next visit (a new session) start there;
// "Use the scan's own start" drops it and sends the craft to the scan's own start; a place inside a wall, over no scan or
// in a closed pocket is refused; a loaded course still sets the drone before its gate 1.
// The real FlightSession flies a synthetic scan (a floor slab with a pillar, given as a built-in world and then treated
// as a scan); the real PrefsStore over one memory backend stands for the browser's storage across a reload.
// Negative control: the base has no pilotStartCheck, no scene.start, no start-here.ts and no usePilotStart.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { START_PILOT_OPEN_M, pilotStartCheck } from '@gsfpv/collision';
import { KEYMAP, MemoryBackend, PrefsStore, SCHEMA, V02_PAUSE_ITEMS, validatePilotStart } from '../../../packages/prefs/src';
import type { PilotStart } from '../../../packages/prefs/src';
import type { ResolvedScene } from '../../../packages/scenes/src';
import { S, attitude } from '@gsfpv/sim-core';
import { FakeStorage } from '../../../packages/prefs/test/helpers';
import { blocksFromFn, encodeCollision } from '../../../packages/collision/test/helpers';
import type { Dims } from '../../../packages/collision/test/helpers';
import { flownOfPilotStart, pilotStartOf } from '../../../apps/fly/src/session/start-map';
import type { FlightSession as Ses, SessionOptions } from '../../../apps/fly/src/session';

type SessionMod = typeof import('../../../apps/fly/src/session');
type StartHereMod = typeof import('../../../apps/fly/src/app/builtin/start-here');
type I18nMod = typeof import('../../../apps/fly/src/i18n');
let SM: SessionMod, SH: StartHereMod, I18N: I18nMod;

// 40 x 6 x 40 m at 0.25 m: a floor slab; a pillar 2 x 6 m (x 20..22, z 18..22); a closed box 3 x 3 x 3 m round (5.5, 1.5, 5.5)
const RES = 0.25;
const dims: Dims = [160, 24, 160];
const inBox = (ix: number, iy: number, iz: number): boolean => ix >= 16 && ix < 28 && iz >= 16 && iz < 28 && iy < 12 && (ix === 16 || ix === 27 || iz === 16 || iz === 27 || iy === 11);
const col = encodeCollision(dims, blocksFromFn(dims, (ix, iy, iz) => iy === 0 || (ix >= 80 && ix < 88 && iz >= 72 && iz < 88) || inBox(ix, iy, iz)), { res: RES });
const R = 0.2;
const SCAN = 'p-start-synthetic';
const VERSION = 3;

const clock = { t: 0 };
const live: Ses[] = [];

beforeAll(async () => {
    vi.stubGlobal('location', { search: '', pathname: '/fly/', href: 'http://127.0.0.1/fly/', origin: 'http://127.0.0.1' });
    vi.stubGlobal('document', { cookie: '', documentElement: { lang: '' }, visibilityState: 'visible' });
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('localStorage', new FakeStorage());
    SM = await import('../../../apps/fly/src/session');
    SH = await import('../../../apps/fly/src/app/builtin/start-here');
    I18N = await import('../../../apps/fly/src/i18n');
});
afterEach(() => {
    for (const s of live.splice(0)) s.dispose();
    vi.restoreAllMocks();
});

function silentRenderer(): NonNullable<SessionOptions['renderer']> {
    const app = { on() { /* no frames */ }, off() { /* no frames */ } };
    return new Proxy({}, { get: (_t, k) => (k === 'app' ? app : k === 'then' ? undefined : () => undefined) }) as NonNullable<SessionOptions['renderer']>;
}

function scene(): ResolvedScene {
    return { id: SCAN, version: VERSION, settings: {}, camera: null, contentUrl: '', contentKind: 'meta', content: [], collisionUrl: null, background: [0, 0, 0], tonemapping: 'linear' } as unknown as ResolvedScene;
}

/** a real session on the synthetic scan, its start at (30, 1.5, 30) facing 0; the built-in world becomes a scan */
async function session(): Promise<Ses> {
    vi.spyOn(performance, 'now').mockImplementation(() => clock.t);
    const ses = await SM.FlightSession.start({} as HTMLCanvasElement, {
        sceneId: SCAN, world: { scene: scene(), collision: col, sha256: 'p-start', spawn: [30, 1.5, 30, 0] }, renderer: silentRenderer(), crashOn: false, windSeed: 1
    });
    live.push(ses);
    (ses as { builtin: unknown }).builtin = null;
    ses.spawnFrom = 'scan';
    return ses;
}

/** a few frames: a requested respawn applies at the next tick */
function run(ses: Ses, ms: number): void {
    const end = clock.t + ms;
    while (clock.t < end) {
        clock.t += 1000 / 60;
        (ses as unknown as { frame(): void }).frame();
    }
}

function store(backend: MemoryBackend): PrefsStore {
    return new PrefsStore(SCHEMA, backend, { field: () => undefined });
}

const wrap = (d: number): number => ((((d + 180) % 360) + 360) % 360) - 180;

describe('pilotStartCheck (@gsfpv/collision): which place may be a pilot\'s own start', () => {
    it('open air over the floor is a start; a wall, no scan under it and a closed pocket are refused with their reason', () => {
        expect(pilotStartCheck(col, [30, 1.5, 30], R)).toBeNull();
        expect(pilotStartCheck(col, [21, 1.5, 20], R)).toBe('wall');
        expect(pilotStartCheck(col, [60, 1.5, 60], R)).toBe('ground');
        expect(pilotStartCheck(col, [5.5, 1.5, 5.5], R)).toBe('air');
        expect(START_PILOT_OPEN_M).toBeGreaterThan(R);
    });

    it('a place inside the scan over a hole of its walls (a street the walls hold no floor of) is a start (S4, 2f1ddf5f)', () => {
        // the synthetic scan with a 6 x 6 m hole in its floor round (30, 30): no wall under the place, inside the grid
        const holed = encodeCollision(dims, blocksFromFn(dims, (ix, iy, iz) => (iy === 0 && !(ix >= 108 && ix < 132 && iz >= 108 && iz < 132)) || (ix >= 80 && ix < 88 && iz >= 72 && iz < 88)), { res: RES });
        expect(holed.queryRay(30, 1.5, 30, 0, -1, 0, 1000)).toBeNull();
        expect(pilotStartCheck(holed, [30, 1.5, 30], R)).toBeNull();
        // outside the walls' grid there is no scan under it, whatever stands round it
        expect(pilotStartCheck(holed, [60, 1.5, 60], R)).toBe('ground');
        expect(pilotStartCheck(holed, [30, 1.5, -5], R)).toBe('ground');
    });
});

describe('the kept pose: shape, units and the scan\'s own coordinates', () => {
    it('validatePilotStart keeps a pose, folds the heading into -180..180 and refuses a broken one', () => {
        expect(validatePilotStart({ p: [1, 2, 3], yawDeg: 270, v: 2 })).toEqual({ p: [1, 2, 3], yawDeg: -90, v: 2 });
        expect(validatePilotStart({ p: [1, 2], yawDeg: 0, v: 2 })).toBeNull();
        expect(validatePilotStart({ p: [1, 2, Number.NaN], yawDeg: 0, v: 2 })).toBeNull();
        expect(validatePilotStart({ p: [1, 2, 3], yawDeg: 0, v: -1 })).toBeNull();
        expect(SCHEMA.byId.get('scene.start')?.scope).toBe('scene');
    });

    it('a start kept at one Scene size stands on the same spot of the scan at another', () => {
        const at2 = { s: 2, t: [4, 0, -6] as [number, number, number], v: VERSION };
        const kept = pilotStartOf([30, 3, 30, 45], at2, VERSION);
        expect(kept.p).toEqual([13, 1.5, 18]);
        expect(flownOfPilotStart(kept, at2)).toEqual([30, 3, 30, 45]);
        expect(flownOfPilotStart(kept, { s: 1, t: [0, 0, 0], v: VERSION })).toEqual([13, 1.5, 18, 45]);
    });
});

describe('Start here / Use the scan\'s own start on the real session', () => {
    it('kept per scan, it survives a reload; key R and the next visit start there, turned as he was', async () => {
        const backend = new MemoryBackend();
        const prefs = store(backend);
        const ses = await session();
        expect(SH.startHereLabelKey(prefs, SCAN)).toBe('start.here');
        // the pilot flew to (25, 2, 10) facing 90 and chose Start here (the pose is set straight into the model)
        ses.sim.s[S.px] = 25; ses.sim.s[S.py] = 2; ses.sim.s[S.pz] = 10;
        // facing 90 (right turn positive, 0 = -z): a rotation of -90 degrees about y
        ses.sim.s[S.qw] = Math.SQRT1_2; ses.sim.s[S.qx] = 0; ses.sim.s[S.qy] = -Math.SQRT1_2; ses.sim.s[S.qz] = 0;
        const yaw = attitude(ses.sim.s).yaw;
        expect(Math.abs(yaw - 90)).toBeLessThan(1e-6);
        const kept = ses.pilotStartHere();
        expect(kept.ok).toBe(true);
        const r = SH.pressStartHere(ses, prefs);
        expect(r.did).toBe('kept');
        expect(ses.spawnFrom).toBe('pilot');
        expect(ses.spawn.slice(0, 3)).toEqual([25, 2, 10]);
        expect(SH.startHereLabelKey(prefs, SCAN)).toBe('start.useScan');
        expect(SH.keptStart(prefs, 'another-scan')).toBeNull();
        // key R: back to his start, also with the default automatic respawn 'rewind' (the second pilot's setting)
        ses.setRespawnPolicy({ ...ses.policy, target: 'rewind' });
        ses.sim.s[S.px] = 35; ses.sim.s[S.pz] = 35;
        ses.respawnStart();
        run(ses, 50);
        expect(Math.hypot(ses.sim.s[S.px] - 25, ses.sim.s[S.pz] - 10)).toBeLessThan(0.05);
        expect(Math.abs(wrap(attitude(ses.sim.s).yaw - yaw))).toBeLessThan(1);
        prefs.flush();
        // a reload: a new store over the same storage, a new session (the next visit)
        const again = store(new MemoryBackend(backend.read()));
        expect(SH.keptStart(again, SCAN)).toEqual((r as { start: PilotStart }).start);
        const next = await session();
        expect(next.spawn.slice(0, 3)).toEqual([30, 1.5, 30]);
        expect(SH.useKeptStart(next, again)).toEqual({ did: 'used' });
        expect(next.spawn.slice(0, 3)).toEqual([25, 2, 10]);
        expect(Math.hypot(next.sim.s[S.px] - 25, next.sim.s[S.pz] - 10)).toBeLessThan(0.05);
        expect(Math.abs(wrap(attitude(next.sim.s).yaw - 90))).toBeLessThan(1);
        // Use the scan's own start: dropped, the craft at the scan's start
        const d = SH.pressStartHere(next, again);
        expect(d.did).toBe('dropped');
        expect(SH.keptStart(again, SCAN)).toBeNull();
        expect(next.spawnFrom).toBe('scan');
        run(next, 50);
        expect(Math.hypot(next.sim.s[S.px] - 30, next.sim.s[S.pz] - 30)).toBeLessThan(0.05);
        expect(Math.abs(wrap(attitude(next.sim.s).yaw))).toBeLessThan(1);
        expect(SH.startHereLabelKey(again, SCAN)).toBe('start.here');
    });

    it('a place inside a wall, over no scan or in a closed pocket is refused: nothing kept, the start unchanged', async () => {
        const prefs = store(new MemoryBackend());
        const ses = await session();
        for (const [x, z, why] of [[21, 20, 'wall'], [60, 60, 'ground'], [5.5, 5.5, 'air']] as const) {
            ses.sim.s[S.px] = x; ses.sim.s[S.py] = 1.5; ses.sim.s[S.pz] = z;
            expect(SH.pressStartHere(ses, prefs)).toEqual({ did: 'refused', why });
            expect(SH.keptStart(prefs, SCAN)).toBeNull();
            expect(ses.spawn.slice(0, 3)).toEqual([30, 1.5, 30]);
        }
        // a kept start that is no longer free (other walls) is not used, and stays kept: the scan's start is used
        prefs.set('scene.start', { p: [21, 1.5, 20], yawDeg: 0, v: VERSION }, { scene: SCAN });
        expect(SH.useKeptStart(ses, prefs)).toEqual({ did: 'not-used', why: 'wall' });
        expect(SH.keptStart(prefs, SCAN)).not.toBeNull();
        // a start of another version of the scan is not used either
        prefs.set('scene.start', { p: [25, 2, 10], yawDeg: 0, v: VERSION - 1 }, { scene: SCAN });
        expect(SH.useKeptStart(ses, prefs)).toEqual({ did: 'not-used', why: 'version' });
        expect(ses.spawnFrom).toBe('scan');
    });

    it('a loaded course still sets the drone before its gate 1: a kept start does not take its place', async () => {
        const prefs = store(new MemoryBackend());
        prefs.set('scene.start', { p: [25, 2, 10], yawDeg: 0, v: VERSION }, { scene: SCAN });
        const ses = await session();
        ses.placeAtStart({ pos: [10, 1.5, 30], yawDeg: 180 } as never);
        expect(SH.useKeptStart(ses, prefs)).toEqual({ did: 'course' });
        expect(ses.spawnFrom).toBe('course');
        expect(ses.spawn.slice(0, 3)).toEqual([10, 1.5, 30]);
    });

    it('decision 3: the way back to the start is one press, key R, named by the pause menu and the crash card', () => {
        expect(JSON.stringify(KEYMAP.find((b) => b.action === 'respawn.start')?.keys)).toContain('KeyR');
        // the pause menu's Restart runs and shows the same action (and its key R)
        expect(V02_PAUSE_ITEMS.restart).toBe('respawn.start');
        I18N.setLocale('en');
        // the crash toast's hint and the crash card's button (ui/crash-overlay.ts) read "Back to start"
        expect(I18N.t('respawn.start')).toBe('Back to start');
        expect(I18N.t('start.kept')).toContain('Key R');
    });

    it('every line the row can show exists in en, es, pl and ru', () => {
        const results = [
            { did: 'kept' }, { did: 'dropped' }, { did: 'used' }, { did: 'not-used', why: 'version' }, { did: 'not-used', why: 'wall' },
            ...(['wall', 'ground', 'air', 'crashed', 'world', 'replay', 'version'] as const).map((why) => ({ did: 'refused', why }))
        ] as Parameters<StartHereMod['startHereText']>[0][];
        for (const l of ['en', 'es', 'pl', 'ru'] as const) {
            I18N.setLocale(l);
            for (const r of results) {
                const text = SH.startHereText(r)!;
                expect(text.length).toBeGreaterThan(8);
                expect(text.startsWith('start.')).toBe(false);
            }
            for (const k of ['start.here', 'start.useScan']) expect(I18N.t(k)).not.toBe(k);
        }
    });
});
