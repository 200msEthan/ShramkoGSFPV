// Lane p-start-server S4 (decisions 1 and 5): the pilot's step and the use of an accepted start.
// 5: a scan whose catalogue entry has an accepted start (defaultStart, written by the admin through draft and publish)
//    begins there for everyone (the first life, key R); one that fails the page's check on load (inside a wall after the
//    walls changed, another version of the scan) is not used and the scan's own start is; the pilot's own "Start here"
//    still outranks it, and "Use the scan's own start" goes back to the accepted one.
// 1: "Offer this start to everyone" (the pause menu, below Start here) sends the kept start to POST /api/starts; one offer
//    a scan a browser a day; the same pose is never sent twice; every answer is one line in en, es, pl, ru.
// The real FlightSession flies the synthetic scan of p-start-here.test.ts (a floor slab with a pillar).
// Negative control: the base has no readStart / defaultStart, no useAcceptedStart, no useSceneStarts, no start-offer.ts.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MemoryBackend, PrefsStore, SCHEMA } from '../../../packages/prefs/src';
import type { PilotStart } from '../../../packages/prefs/src';
import { CATALOG_SCENE_FIELDS, readScene, readStart } from '../../../packages/scenes/src/catalog';
import type { ResolvedScene } from '../../../packages/scenes/src';
import { S, attitude } from '@gsfpv/sim-core';
import { FakeStorage } from '../../../packages/prefs/test/helpers';
import { blocksFromFn, encodeCollision } from '../../../packages/collision/test/helpers';
import type { Dims } from '../../../packages/collision/test/helpers';
import type { FlightSession as Ses, SessionOptions } from '../../../apps/fly/src/session';
import type { MenuItem } from '../../../apps/fly/src/app/context';

// the page's release id (diagnostics.ts registers the page's test hook on window: not in Node)
vi.mock('../../../apps/fly/src/app/diagnostics', () => ({ releaseId: async () => 'abc123' }));

type SessionMod = typeof import('../../../apps/fly/src/session');
type StartHereMod = typeof import('../../../apps/fly/src/app/builtin/start-here');
type OfferMod = typeof import('../../../apps/fly/src/app/builtin/start-offer');
type I18nMod = typeof import('../../../apps/fly/src/i18n');
let SM: SessionMod, SH: StartHereMod, OF: OfferMod, I18N: I18nMod;

const RES = 0.25;
const dims: Dims = [160, 24, 160];
const col = encodeCollision(dims, blocksFromFn(dims, (ix, iy, iz) => iy === 0 || (ix >= 80 && ix < 88 && iz >= 72 && iz < 88)), { res: RES });
const SCAN = 'p-start-synthetic';
const VERSION = 3;
/** the accepted start: open air over the floor, facing 45 */
const ACCEPTED: PilotStart = { p: [12, 2, 34], yawDeg: 45, v: VERSION };
/** inside the pillar (x 20..22, z 18..22) */
const IN_WALL: PilotStart = { p: [21, 1.5, 20], yawDeg: 0, v: VERSION };

const clock = { t: 0 };
const live: Ses[] = [];
let storage: FakeStorage;

beforeAll(async () => {
    vi.stubGlobal('location', { search: '', pathname: '/fly/', href: 'http://127.0.0.1/fly/', origin: 'http://127.0.0.1' });
    vi.stubGlobal('document', { cookie: '', documentElement: { lang: '' }, visibilityState: 'visible' });
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    storage = new FakeStorage();
    vi.stubGlobal('localStorage', storage);
    SM = await import('../../../apps/fly/src/session');
    SH = await import('../../../apps/fly/src/app/builtin/start-here');
    OF = await import('../../../apps/fly/src/app/builtin/start-offer');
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

/** a real session on the synthetic scan, its own start at (30, 1.5, 30) facing 0 */
async function session(): Promise<Ses> {
    vi.spyOn(performance, 'now').mockImplementation(() => clock.t);
    const ses = await SM.FlightSession.start({} as HTMLCanvasElement, {
        sceneId: SCAN, world: { scene: scene(), collision: col, sha256: 'p-start-server', spawn: [30, 1.5, 30, 0] }, renderer: silentRenderer(), crashOn: false, windSeed: 1
    });
    live.push(ses);
    (ses as { builtin: unknown }).builtin = null;
    ses.spawnFrom = 'scan';
    return ses;
}

function run(ses: Ses, ms: number): void {
    const end = clock.t + ms;
    while (clock.t < end) {
        clock.t += 1000 / 60;
        (ses as unknown as { frame(): void }).frame();
    }
}

const store = (): PrefsStore => new PrefsStore(SCHEMA, new MemoryBackend(), { field: () => undefined });
const wrap = (d: number): number => ((((d + 180) % 360) + 360) % 360) - 180;
const craftAt = (ses: Ses, x: number, z: number): boolean => Math.hypot(ses.sim.s[S.px] - x, ses.sim.s[S.pz] - z) < 0.05;

describe('the catalogue field defaultStart (@gsfpv/scenes readStart, the same checks as the server\'s clean_start)', () => {
    const base = { id: 'd752c7bd', title: 'A dead city', version: 2 };
    it('keeps a clean start of the entry\'s version, with the offer it came from', () => {
        const s = readScene({ ...base, defaultStart: { p: [1, 2, -3], yawDeg: -90, v: 2, offer: '0123456789ab' } });
        expect(s?.defaultStart).toEqual({ p: [1, 2, -3], yawDeg: -90, v: 2, offer: '0123456789ab' });
        expect(readStart({ p: [1, 2, 3], yawDeg: 0, v: 7 }, undefined)).toEqual({ p: [1, 2, 3], yawDeg: 0, v: 7 });
        expect(CATALOG_SCENE_FIELDS).toContain('defaultStart');
    });
    it('drops another version, a bad number, a heading out of range, a broken offer id', () => {
        const bad = [
            { p: [1, 2, 3], yawDeg: 0, v: 1 }, { p: [1, 2], yawDeg: 0, v: 2 }, { p: [1, 2, Number.NaN], yawDeg: 0, v: 2 },
            { p: [1, 2, 20000], yawDeg: 0, v: 2 }, { p: [1, 2, 3], yawDeg: 181, v: 2 }, { p: [1, 2, 3], yawDeg: 0, v: 2.5 }, 'x', null
        ];
        for (const d of bad) expect(readScene({ ...base, defaultStart: d })?.defaultStart).toBeUndefined();
        expect(readScene({ ...base, defaultStart: { p: [1, 2, 3], yawDeg: 0, v: 2, offer: 'nope' } })?.defaultStart).toEqual({ p: [1, 2, 3], yawDeg: 0, v: 2 });
        expect(SH.acceptedStartOf({ defaultStart: { p: [1, 2, 3], yawDeg: 5, v: 2, offer: '0123456789ab' } })).toEqual({ p: [1, 2, 3], yawDeg: 5, v: 2 });
        expect(SH.acceptedStartOf(undefined)).toBeNull();
    });
});

describe('decision 5: an accepted start is the scan\'s start for everyone', () => {
    it('used on load: the first life and key R start there, turned as accepted', async () => {
        const ses = await session();
        expect(SH.useSceneStarts(ses, store(), ACCEPTED)).toEqual({ did: 'accepted' });
        expect(ses.spawnFrom).toBe('accepted');
        expect(ses.spawn).toEqual([12, 2, 34, 45]);
        expect(craftAt(ses, 12, 34)).toBe(true);
        expect(Math.abs(wrap(attitude(ses.sim.s).yaw - 45))).toBeLessThan(1);
        expect(SH.startHereText({ did: 'accepted' })).toBeNull();
        ses.sim.s[S.px] = 35; ses.sim.s[S.pz] = 5;
        ses.respawnStart();
        run(ses, 50);
        expect(craftAt(ses, 12, 34)).toBe(true);
        // the scan's own start is still known (the admin's distance is measured from it)
        expect(ses.scanStart.slice(0, 3)).toEqual([30, 1.5, 30]);
    });

    it('a broken one (inside a wall, another version) is not used: the scan\'s own start is', async () => {
        for (const bad of [IN_WALL, { ...ACCEPTED, v: VERSION - 1 }]) {
            const ses = await session();
            expect(SH.useSceneStarts(ses, store(), bad)).toEqual({ did: 'none' });
            expect(ses.spawnFrom).toBe('scan');
            expect(ses.spawn.slice(0, 3)).toEqual([30, 1.5, 30]);
            expect(craftAt(ses, 30, 30)).toBe(true);
        }
        const ses = await session();
        expect(ses.useAcceptedStart(IN_WALL)).toBe('wall');
        expect(ses.useAcceptedStart({ ...ACCEPTED, v: 9 })).toBe('version');
    });

    it('the pilot\'s own start outranks it; Use the scan\'s own start goes back to the accepted one', async () => {
        const prefs = store();
        prefs.set('scene.start', { p: [25, 2, 10], yawDeg: 90, v: VERSION }, { scene: SCAN });
        const ses = await session();
        expect(SH.useSceneStarts(ses, prefs, ACCEPTED)).toEqual({ did: 'used' });
        expect(ses.spawnFrom).toBe('pilot');
        expect(craftAt(ses, 25, 10)).toBe(true);
        expect(SH.pressStartHere(ses, prefs)).toEqual({ did: 'dropped' });
        expect(ses.spawnFrom).toBe('accepted');
        run(ses, 50);
        expect(craftAt(ses, 12, 34)).toBe(true);
    });

    it('a kept start that is not free now gives way to the accepted start, not to the scan\'s own', async () => {
        const prefs = store();
        prefs.set('scene.start', IN_WALL, { scene: SCAN });
        const ses = await session();
        expect(SH.useSceneStarts(ses, prefs, ACCEPTED)).toEqual({ did: 'not-used', why: 'wall' });
        expect(ses.spawnFrom).toBe('accepted');
        expect(craftAt(ses, 12, 34)).toBe(true);
    });

    it('a loaded course keeps its start before gate 1; with the course off key R goes to the accepted start', async () => {
        const ses = await session();
        ses.placeAtStart({ pos: [10, 1.5, 30], yawDeg: 180 } as never);
        expect(SH.useSceneStarts(ses, store(), ACCEPTED)).toEqual({ did: 'none' });
        expect(ses.spawnFrom).toBe('course');
        SH.startWithoutCourse(ses, store());
        expect(ses.spawnFrom).toBe('accepted');
        expect(ses.spawn.slice(0, 3)).toEqual([12, 2, 34]);
    });
});

/** a fake server: records each request, answers `answer` */
function server(answer: (body: Record<string, unknown>) => { status: number; body: unknown } | Error) {
    const sent: { url: string; init: RequestInit; body: Record<string, unknown> }[] = [];
    const fetch = async (url: string, init: RequestInit) => {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        sent.push({ url, init, body });
        const a = answer(body);
        if (a instanceof Error) throw a;
        return { status: a.status, json: async () => a.body };
    };
    return { sent, fetch };
}

describe('decision 1: Offer this start to everyone', () => {
    const START: PilotStart = { p: [12.5, 2, -3.25], yawDeg: 45, v: VERSION };
    const DAY = 24 * 3600 * 1000;

    it('sends the kept start once; the same pose is not sent twice; another one waits a day', async () => {
        const st = new FakeStorage();
        const now = { t: 1_000_000 };
        const srv = server(() => ({ status: 201, body: { ok: true, id: '0123456789ab' } }));
        const sending = { n: 0 };
        const d = { fetch: srv.fetch, storage: st, now: () => now.t, release: async () => 'abc123', sending: () => { sending.n++; } };
        expect(await OF.offerStart(SCAN, START, d)).toBe('sent');
        expect(srv.sent).toHaveLength(1);
        expect(sending.n).toBe(1);
        expect(srv.sent[0]!.url).toBe('/api/starts');
        expect(srv.sent[0]!.init.method).toBe('POST');
        expect((srv.sent[0]!.init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
        expect(srv.sent[0]!.body).toEqual({ scene: SCAN, v: VERSION, p: [12.5, 2, -3.25], yawDeg: 45, release: 'abc123' });
        expect(String(srv.sent[0]!.init.body).length).toBeLessThan(1024);
        // the same pose: said, not sent
        expect(await OF.offerStart(SCAN, { ...START, p: [12.5002, 2, -3.25] }, d)).toBe('same');
        // another pose of this scan the same day: said, not sent; another scan: sent
        expect(await OF.offerStart(SCAN, { ...START, yawDeg: 90 }, d)).toBe('today');
        expect(await OF.offerStart('other-scan', START, d)).toBe('sent');
        expect(srv.sent).toHaveLength(2);
        // "Sending" is said only for what is sent: the same pose and "today" said nothing of the kind
        expect(sending.n).toBe(2);
        // a day later: sent
        now.t += DAY + 1;
        expect(await OF.offerStart(SCAN, { ...START, yawDeg: 90 }, d)).toBe('sent');
        expect(srv.sent).toHaveLength(3);
    });

    it('the server\'s answers become outcomes; only stored, same and today are noted', async () => {
        const cases: [number, unknown, string, boolean][] = [
            [200, { ok: true, id: 'x', same: true }, 'same', true], [429, { ok: false, error: 'today' }, 'today', true],
            [422, { ok: false, error: 'wall' }, 'wall', false], [422, { ok: false, error: 'outside' }, 'outside', false],
            [409, { ok: false, error: 'version' }, 'version', false], [404, { ok: false, error: 'unknown-scene' }, 'unknown-scene', false],
            [429, { ok: false, error: 'too-often' }, 'too-often', false], [400, { ok: false, error: 'bad-pose' }, 'failed', false],
            [500, 'oops', 'failed', false], [201, { ok: false }, 'failed', false]
        ];
        for (const [status, body, outcome, noted] of cases) {
            const st = new FakeStorage();
            const srv = server(() => ({ status, body }));
            const d = { fetch: srv.fetch, storage: st, now: () => 5, release: async () => 'dev' };
            expect(await OF.offerStart(SCAN, START, d)).toBe(outcome);
            expect(!!OF.readOfferLog(st)[SCAN]).toBe(noted);
        }
        const off = server(() => new Error('offline'));
        expect(await OF.offerStart(SCAN, START, { fetch: off.fetch, storage: null, now: () => 5, release: async () => 'dev' })).toBe('failed');
        // a broken log is an empty one
        const st = new FakeStorage();
        st.setItem(OF.OFFER_LOG_KEY, '{not json');
        expect(OF.readOfferLog(st)).toEqual({});
    });

    it('the row: only on a scan of the catalogue once the pilot has a start there; it sends and says the line', async () => {
        const items: MenuItem[] = [];
        const said: string[] = [];
        const prefs = store();
        const ses = await session();
        const ctx = {
            session: ses, scene: { id: SCAN, meta: { id: SCAN, title: 'Synthetic', defaultStart: { ...ACCEPTED } } }, prefs,
            hud: { flash: (text: string) => { said.push(text); } }, events: { on: () => () => undefined },
            menu: { add: (item: MenuItem) => { items.push(item); return () => undefined; } }
        };
        const sent: string[] = [];
        const bodies: Record<string, unknown>[] = [];
        const realFetch = globalThis.fetch;
        vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
            sent.push(url);
            bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
            return { ok: true, status: 201, json: async () => ({ ok: true, id: '0123456789ab' }) };
        });
        const off = SH.addStartHereRow(ctx as never);
        // the accepted start is used when the row is added (the session's first life)
        expect(ses.spawnFrom).toBe('accepted');
        const row = items.find((i) => i.id === 'pause.offerStart')!;
        expect(items.map((i) => i.id)).toEqual(['pause.startHere', 'pause.offerStart']);
        expect(row.order).toBeGreaterThan(items[0]!.order);
        expect(row.enabled!()).toBe(false);
        prefs.set('scene.start', { p: [25, 2, 10], yawDeg: 90, v: VERSION }, { scene: SCAN });
        expect(row.enabled!()).toBe(true);
        I18N.setLocale('en');
        row.run(true);
        await vi.waitFor(() => expect(said).toHaveLength(2));
        expect(sent).toEqual(['/api/starts']);
        expect(bodies[0]).toEqual({ scene: SCAN, v: VERSION, p: [25, 2, 10], yawDeg: 90, release: 'abc123' });
        expect(said[1]).toBe(I18N.t('start.offer.sent'));
        expect(said[1]).toContain('Your own start already works for you');
        expect(said[0]).toBe(I18N.t('start.offer.sending'));
        // the same pose again: the honest line alone (no "Sending your start..." for what is not sent), nothing sent
        row.run(true);
        await vi.waitFor(() => expect(said).toHaveLength(3));
        await new Promise((r) => setTimeout(r, 20));
        expect(said).toHaveLength(3);
        expect(said[2]).toBe(I18N.t('start.offer.same'));
        expect(sent).toHaveLength(1);
        // a link's scan outside the catalogue has no row to press
        ctx.scene = { id: SCAN } as never;
        expect(row.enabled!()).toBe(false);
        off();
        globalThis.fetch = realFetch;
    });

    it('every line of the offer exists in en, es, pl and ru', () => {
        const outcomes = ['sent', 'same', 'today', 'wall', 'outside', 'version', 'unknown-scene', 'too-often', 'failed'] as const;
        for (const l of ['en', 'es', 'pl', 'ru'] as const) {
            I18N.setLocale(l);
            const texts = outcomes.map((o) => OF.offerText(o));
            for (const text of texts) {
                expect(text.length).toBeGreaterThan(8);
                expect(text.startsWith('start.')).toBe(false);
            }
            expect(new Set(texts).size).toBe(outcomes.length);
            for (const k of ['start.offer', 'start.offer.sending']) expect(I18N.t(k)).not.toBe(k);
        }
    });
});
