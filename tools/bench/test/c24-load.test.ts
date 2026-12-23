// Lane c24-load: a scan opens on a weak machine as fast as its files arrive. (1) the walls are read, stored and digested in a
// worker, never on the page; (2) the card blames the server only when the page was free to take a byte; (4) Shift+G while the
// next scene loads, the link of the scene that went, an address whose course cannot be read.
// NEG: fae71f52's loader.ts and course.ts (the walls' body was read on the page; `reading 'sim'`; the old scene's link).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionLoader } from '../../../apps/fly/src/session/loader';
import { readWalls } from '../../../apps/fly/src/session/walls-read';
import { readWallsOffThread, type WallsReader } from '../../../apps/fly/src/session/walls-read-thread';
import type { FromWallsReader, ToWallsReader } from '../../../apps/fly/src/session/walls-read-worker';
import type { WallsCount } from '../../../apps/fly/src/session/walls-read';
import { LoadQuiet, TICK_MS } from '../../../apps/fly/src/ui/load-quiet';
import { linkUnread } from '../../../apps/fly/src/share/flight-link';

const read = (p: string): string => readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const URL_JSON = 'https://x.test/walls/abc/v1/scene.voxel.json';
/** one empty octree node: the smallest walls there are */
const META = { version: '1.1', nodeCount: 1, leafDataCount: 0, leafSize: 4, treeDepth: 1, voxelResolution: 0.05, gridBounds: { min: [0, 0, 0], max: [0.4, 0.4, 0.4] }, sceneBounds: { min: [0, 0, 0], max: [0.4, 0.4, 0.4] } };
const JSON_BYTES = new TextEncoder().encode(JSON.stringify(META)), BIN = new Uint8Array(4);
const SHA = createHash('sha256').update(JSON_BYTES).update(BIN).digest('hex');
const count = (more: Partial<WallsCount> = {}): WallsCount => ({ got: 0, decoded: 4, netTotal: 0, sized: true, cached: false, bodyDone: false, lastByte: 0, ...more });

/** a worker of the test: what the page posts to it, and what it answers */
class FakeReader implements WallsReader {
    onmessage: WallsReader['onmessage'] = null;
    onerror: WallsReader['onerror'] = null;
    posted: ToWallsReader[] = [];
    ended = false;
    postMessage(m: ToWallsReader): void { this.posted.push(m); }
    terminate(): void { this.ended = true; }
    say(m: FromWallsReader): void { this.onmessage?.({ data: m } as MessageEvent<FromWallsReader>); }
}

const serve = (status = 200): ReturnType<typeof vi.fn> => {
    const f = vi.fn(async (u: string) => (status !== 200 ? new Response(null, { status }) : new Response(u.endsWith('.json') ? JSON_BYTES : BIN, { headers: { 'content-length': u.endsWith('.json') ? String(JSON_BYTES.length) : '3' } })));
    vi.stubGlobal('fetch', f);
    return f;
};
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('c24-load 1: the walls come through a worker', () => {
    it('the loader reads no byte of the walls on the page', async () => {
        const onPage = vi.fn(async () => { throw new Error('the page read the walls'); });
        vi.stubGlobal('fetch', onPage);
        vi.stubGlobal('requestAnimationFrame', () => 0);
        const made: FakeReader[] = [];
        vi.stubGlobal('Worker', class extends FakeReader { constructor() { super(); made.push(this); } });
        const loader = new SessionLoader({ renderer: undefined, scene: undefined, drawScan: false });
        const got = loader.loadWalls(URL_JSON);
        got.catch(() => { /* the old code fails here */ });
        await new Promise((r) => setTimeout(r, 20));
        expect(onPage).not.toHaveBeenCalled();
        expect(made[0]!.posted).toEqual([{ t: 'read', url: URL_JSON }]);
        made[0]!.say({ t: 'done', walls: { metadata: META as never, bin: BIN, sha256: SHA }, last: null });
        const w = await got;
        expect(w?.sha256).toBe(SHA);
        expect(w?.collision).toBeTruthy();
        expect(made[0]!.ended).toBe(true);
    });

    it('a count is answered by "more", the end ends the worker', async () => {
        const r = new FakeReader(), counts: number[] = [];
        const got = readWallsOffThread(URL_JSON, (c) => counts.push(c.got), null, () => r);
        r.say({ t: 'count', c: count({ got: 1 }) });
        r.say({ t: 'count', c: count({ got: 4 }) });
        // the count that waited in the worker comes with the end: the card's total is whole
        r.say({ t: 'done', walls: null, last: count({ got: 9 }) });
        expect(await got).toBeNull();
        expect(counts).toEqual([1, 4, 9]);
        expect(r.posted.slice(1)).toEqual([{ t: 'more' }, { t: 'more' }]);
        expect(r.ended).toBe(true);
    });

    it('the abort signal ends the worker and rejects with its reason', async () => {
        const r = new FakeReader(), stop = new AbortController(), why = new Error('cancelled');
        const got = readWallsOffThread(URL_JSON, () => { /* */ }, stop.signal, () => r);
        stop.abort(why);
        await expect(got).rejects.toBe(why);
        expect(r.ended).toBe(true);
        await expect(readWallsOffThread(URL_JSON, () => { /* */ }, stop.signal, () => { throw new Error('started'); })).rejects.toBe(why);
    });

    it("a failure keeps its name and SceneError's code", async () => {
        const r = new FakeReader();
        const got = readWallsOffThread(URL_JSON, () => { /* */ }, null, () => r);
        r.say({ t: 'error', name: 'SceneError', message: 'network error', code: 'network' });
        await expect(got).rejects.toMatchObject({ name: 'SceneError', code: 'network', message: 'network error' });
    });

    it('no worker, or one that does not start: the page reads them itself', async () => {
        serve();
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const none = await readWallsOffThread(URL_JSON, () => { /* */ }, null, () => { throw new Error('no workers'); });
        expect(none?.sha256).toBe(SHA);
        const r = new FakeReader();
        const got = readWallsOffThread(URL_JSON, () => { /* */ }, null, () => r);
        r.onerror?.({ preventDefault: () => undefined, message: 'blocked' } as unknown as ErrorEvent);
        expect((await got)?.sha256).toBe(SHA);
    });

    it('readWalls: the digest of json + bin, the sizes, the last byte; 403 is a scan without walls', async () => {
        serve();
        const seen: WallsCount[] = [];
        const w = await readWalls(URL_JSON, (c) => seen.push(c));
        expect(w?.sha256).toBe(SHA);
        expect(w?.metadata).toEqual(META);
        expect(seen.at(-1)).toMatchObject({ got: 4, decoded: 4, netTotal: 3, sized: true, cached: false, bodyDone: true });
        expect(Math.abs(seen.at(-1)!.lastByte - (performance.timeOrigin + performance.now()))).toBeLessThan(5000);
        serve(403);
        expect(await readWalls(URL_JSON, () => { /* */ })).toBeNull();
    });

    it('a second visit: the ETag is asked, "not modified" gives the stored walls', async () => {
        const kept = new Map<string, Response>();
        vi.stubGlobal('caches', { open: async () => ({ match: async (u: string) => kept.get(u)?.clone(), put: async (u: string, r: Response) => { kept.set(u, new Response(await r.arrayBuffer(), { headers: r.headers })); } }) });
        const asked: (string | null)[] = [];
        vi.stubGlobal('fetch', async (u: string, init?: RequestInit) => {
            const tag = new Headers(init?.headers).get('if-none-match');
            asked.push(tag);
            return tag ? new Response(null, { status: 304 }) : new Response(u.endsWith('.json') ? JSON_BYTES : BIN, { headers: { etag: '"e1"' } });
        });
        await readWalls(URL_JSON, () => { /* */ });
        const seen: WallsCount[] = [];
        const again = await readWalls(URL_JSON, (c) => seen.push(c));
        expect(asked).toEqual([null, null, '"e1"', '"e1"']);
        expect(again?.sha256).toBe(SHA);
        expect(seen.at(-1)).toMatchObject({ cached: true, sized: true, got: 0 });
    });

    it('the worker holds one count at a time: the walls never stand behind a queue of old ones', async () => {
        serve();
        const out: FromWallsReader[] = [];
        const scope = { postMessage: (m: FromWallsReader) => { out.push(m); }, onmessage: null as ((ev: unknown) => void) | null };
        vi.stubGlobal('self', scope);
        await import('../../../apps/fly/src/session/walls-read-worker');
        scope.onmessage!({ data: { t: 'read', url: URL_JSON } });
        await vi.waitFor(() => expect(out.at(-1)?.t).toBe('done'));
        // the page never asked for more: one count, then the walls with the count that waited
        expect(out.map((m) => m.t)).toEqual(['count', 'done']);
        expect(out.at(-1)).toMatchObject({ t: 'done', last: { got: 4, bodyDone: true } });
        scope.onmessage!({ data: { t: 'more' } });
        expect(out).toHaveLength(2);
    });
});

describe('c24-load 2: who is slow', () => {
    /** ticks `every` ms apart for `s` seconds without a byte */
    const wait = (every: number, s: number, hidden = false): ReturnType<LoadQuiet['slow']> => {
        const q = new LoadQuiet(0);
        let now = 0;
        while (now < s * 1000) q.tick(now += every, 1, hidden);
        return q.slow(now);
    };

    it('a page whose timer comes on time was free: the server; frames of 1.8 s: the page, however long', () => {
        expect(wait(TICK_MS, 5)).toBeNull();
        expect(wait(TICK_MS, 11)).toBe('server');
        expect(wait(1800, 12)).toBe('page');
        expect(wait(1800, 200)).toBe('page');
        expect(wait(1000, 30, true)).toBe('server'); // a hidden tab's timers are slowed by the browser
    });

    it('a new byte starts the count anew; a report between two ticks does not call a free page busy', () => {
        const q = new LoadQuiet(0);
        for (let t = TICK_MS; t <= 9000; t += TICK_MS) q.tick(t, 1, false);
        q.tick(9250, 9100, false);
        expect(q.freeMs).toBe(TICK_MS);
        for (let t = 9500; t <= 19000; t += TICK_MS) q.tick(t, 9100, false);
        expect(q.slow(10_050)).toBe('server');
    });

    it('the card uses it, and the line is there in every language without naming the server', () => {
        expect(read('apps/fly/src/ui/loading.ts')).toMatch(/busy \? 'loading\.busy' : actions \? 'loading\.stallLong' : 'loading\.stall'/);
        for (const lang of ['en', 'es', 'pl', 'ru']) {
            const words = JSON.parse(read(`packages/i18n/locales/fly/${lang}.json`)) as Record<string, string>;
            expect(words['loading.busy']).toBeTruthy();
            expect(words['loading.busy']).not.toMatch(/server|servidor|serwer|\u0441\u0435\u0440\u0432\u0435\u0440/i);
        }
    });
});

describe('c24-load 4: the course and the next scene', () => {
    const course = read('apps/fly/src/app/builtin/course.ts');
    const part = (head: string, end: string): string => {
        const from = course.indexOf(head);
        expect(from).toBeGreaterThan(0);
        return course.slice(from, course.indexOf(end, from));
    };

    it.each(['const makeHere = (', 'const openGenerateDialog = (', 'const buildAtLevel = ('])('a press while the next scene loads waits for it, before the flight that is gone is read: %s', (head) => {
        expect(part(head, 'pressHere()')).toMatch(/if \(waitsForScene\(/);
    });

    it('the kept press is done once in the new scene', () => {
        expect(part("ctx.events.on('session', () => {", '\n        });')).toMatch(/const again = keptForScene;\s*keptForScene = null;\s*again\?\.\(\);/);
    });

    it('the load was cancelled or failed: the kept press goes with it', () => {
        expect(course).toMatch(/ctx\.events\.on\('loadStopped', \(\) => \{ keptForScene = null; \}\);/);
        const host = read('apps/fly/src/app/scene-host.ts');
        expect(host).toMatch(/=== 'picker'\) \{\s*ctx\.events\.emit\('loadStopped', null\);/);
        expect(host).toMatch(/if \(this\.slot\.current !== run\) return false;\s*ctx\.events\.emit\('loadStopped', null\);/);
    });

    it('no course, no link of it: the scene that went is not named', () => {
        expect(part('const setRun = (', 'draw();')).toMatch(/if \(!track\) hook\.link = null;/);
    });

    it.each([
        ['g4.a4dlrk.bc.5.6.4.m2', false], ['g1.abc', false], ['39e63ce9-0123abcd.v2', false], ['s.qK3GxKyXtMU', false], ['', false],
        ['g4.a4dlrk.bc.5.6', true], ['g9.zz', true], ['hello', true]
    ])('course=%s: unread %s', (v, unread) => {
        expect(linkUnread(`?scene=d752c7bd&course=${v}`)).toBe(unread);
        expect(linkUnread('?scene=d752c7bd')).toBe(false);
    });
});
