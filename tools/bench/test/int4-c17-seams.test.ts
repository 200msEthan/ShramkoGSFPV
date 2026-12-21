// Integration car 17 (train 6): the seams of gen-plants and p-start-server with the lanes already in the head.
// 1. gen-plants x m90-gen: a plant tray's course at the owner's size (ab5efa0e x15, Beginner, compact, the page's map) with
//    the pilot's own least and greatest gate distance, at the parked drone and at a place pressed elsewhere: every course
//    keeps his distances (gapsHold, the test's own measure) AND PLANTS_UNDER_TOP of its gates under the leaves' top, or no
//    course and the not-fit box ('gaps' / 'not-here'). Before the repair (plan.ts layByRoute kept the over-the-leaves spare
//    with distances too) seeds 1-12 at 3-8 m laid 9 courses at 0.42-0.73. Needs the baked voxels and the page's map (as
//    gen-plants-sweep.test.ts): skipped where one is missing (CI). Negative control: `if (!leafy && spare) continue;` back.
// 2. p-start-server x p-start x courses x m90-gen (walls taken in flight): the order of starts is course > the pilot's own >
//    the start the owner accepted > the scan's own; "back to the scan's start" goes to the accepted one; walls taken in flight
//    keep the accepted start as key R's. The real FlightSession on the CC BY fixture 39e63ce9 (as int4-c14-seams starts it).
// 3. The orders of page and API against the catalogue: the page released before car 17 (b135f6ba's readScene) reads a
//    catalogue that holds a defaultStart as it read it before (the start ignored, the entry whole); the new page against the
//    API before p-start-server (no /api/starts: a 404 page, nginx's 405, an HTML 200) says "failed" and notes no offer, and a
//    catalogue without defaultStart keeps the scan's own start.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import * as tracks from '@gsfpv/tracks';
import type { CourseGaps, TrackFile } from '@gsfpv/tracks';
import { S } from '../../../packages/sim-core/src';
import type { Runner } from '../../../packages/sim-core/src';
import { openVoxelCollision } from '../../../packages/collision/src';
import type { VoxelMetadata } from '../../../packages/collision/src';
import { FlightSession } from '../../../apps/fly/src/session';
import type { SessionOptions } from '../../../apps/fly/src/session';
import { readScene } from '../../../packages/scenes/src/catalog';
import { PLANTS_UNDER_TOP, flownFrame, pageMapDir, plantsPlanner, sweepScene } from '../src/gen-plants-sweep';

const ROOT = resolve(__dirname, '../../..');

// ---- 1. gen-plants x m90-gen ----
const SCALE = 15;
const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
const plants = sweepScene();
const ready = !!plants && existsSync(join(pageMapDir(tracks.flownCollision(plants.base, flownFrame(plants, SCALE))), `forbid-v2-${plants.id}.json`));

function measured(t: TrackFile): { legs: number[]; pairMin: number } {
    const s = t.transform[0];
    const g = t.gates.map((x) => x.pos);
    const d = (a: number, b: number): number => Math.hypot(g[a]![0]! - g[b]![0]!, g[a]![1]! - g[b]![1]!, g[a]![2]! - g[b]![2]!) * s;
    const legs: number[] = [];
    for (let i = 0; i + 1 < g.length; i++) legs.push(d(i, i + 1));
    if ((t.laps ?? 1) > 1 && g.length > 2) legs.push(d(g.length - 1, 0));
    let pairMin = Infinity;
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) pairMin = Math.min(pairMin, d(i, j));
    return { legs, pairMin };
}

describe.skipIf(!ready)('car 17 seam: gen-plants x m90-gen, ab5efa0e x15 Beginner compact with the pilot\'s distances', () => {
    const cases: { name: string; gaps: CourseGaps; press?: [number, number, number] }[] = [
        { name: '3-8 m at the parked drone', gaps: { minM: 3, maxM: 8 } },
        { name: '2-6 m at the parked drone', gaps: { minM: 2, maxM: 6 } },
        { name: '3-8 m at a place pressed 6 m away', gaps: { minM: 3, maxM: 8 }, press: [6, 0, 4] }
    ];
    for (const c of cases) {
        it(`${c.name}: each seed keeps the distances and the leaves together, or the not-fit box`, () => {
            const sp = plants!.spawn;
            const anchor: [number, number, number] | undefined = c.press ? [Math.round(sp[0] + c.press[0]), Math.round(sp[1] + c.press[1]), Math.round(sp[2] + c.press[2])] : undefined;
            const plan = plantsPlanner(tracks, plants!, SCALE, 'beginner', 'compact', 'page', { gaps: c.gaps, ...(anchor ? { anchor } : {}) });
            const bad: string[] = [];
            let courses = 0;
            for (const seed of SEEDS) {
                const { row, answer } = plan(seed);
                if (!answer.ok) {
                    if (answer.reason !== 'gaps' && answer.reason !== 'not-here') bad.push(`${seed}: refused '${answer.reason}', not the not-fit box`);
                    continue;
                }
                courses++;
                const m = measured(answer.track);
                const legsIn = m.legs.every((x) => x >= c.gaps.minM - 1e-6 && x <= c.gaps.maxM + 1e-6) && m.pairMin >= c.gaps.minM - 1e-6;
                if (!tracks.gapsHold(answer.track, c.gaps) || !legsIn) bad.push(`${seed}: legs ${m.legs.map((x) => x.toFixed(1)).join(',')} outside ${c.gaps.minM}-${c.gaps.maxM}`);
                if (row.underTopShare < PLANTS_UNDER_TOP) bad.push(`${seed}: ${row.gates} gates, ${row.underTopShare.toFixed(3)} under the leaves`);
            }
            expect(bad).toEqual([]);
            // the seam is no refusal machine: most seeds still lay a course
            expect(courses).toBeGreaterThanOrEqual(SEEDS.length / 2);
        }, 600_000);
    }
});

// ---- 2. the order of starts ----
const SCENE = '39e63ce9';
const FIX = join(ROOT, 'fixtures', SCENE);
const settingsJson = readFileSync(join(FIX, 'settings.json'), 'utf8');
const json1 = new Uint8Array(readFileSync(join(FIX, 'scene.voxel.json')));
const binRaw = new Uint8Array(readFileSync(join(FIX, 'scene.voxel.bin')));
const bin = binRaw[0] === 0x1f && binRaw[1] === 0x8b ? new Uint8Array(gunzipSync(binRaw)) : binRaw;
const walls = openVoxelCollision(JSON.parse(new TextDecoder().decode(json1)) as VoxelMetadata, bin);
const SHA1 = 'd'.repeat(64);

async function cdn(url: string | URL | Request): Promise<Response> {
    const u = String(url instanceof Request ? url.url : url);
    if (u.includes(`/${SCENE}/v1/settings.json`)) return new Response(settingsJson, { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (u.includes(`/${SCENE}/v1/lod-meta.json`)) return new Response(null, { status: 200 });
    return new Response(null, { status: 403 });
}
function nullRenderer(): NonNullable<SessionOptions['renderer']> {
    const app = { on() { /* no frames */ }, off() { /* no frames */ } };
    return new Proxy({}, { get: (_t, k) => (k === 'app' ? app : k === 'then' ? undefined : () => undefined) }) as NonNullable<SessionOptions['renderer']>;
}
function fly(r: Runner, ms: number): void {
    const t0 = r.sim.tick;
    for (let i = 0; i < ms; i++) r.enqueue({ tUs: (t0 + i) * 1000, ch: [0, 0, i < 300 ? -1 : 0.1, 0, i < 100 ? -1 : 1, -1, 0, 0] });
    for (let t = t0 + 50; t <= t0 + ms; t += 50) r.advanceTo(t * 1000);
}
const free = (p: readonly number[], r: number): boolean => !walls.querySphere(p[0]!, p[1]!, p[2]!, r, { x: 0, y: 0, z: 0 });
const pos = (s: FlightSession): number[] => [s.sim.s[S.px]!, s.sim.s[S.py]!, s.sim.s[S.pz]!];
const dist = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
function freeSpots(c: readonly number[], n: number, gap: number): number[][] {
    const out: number[][] = [];
    for (const dy of [0.5, 1, 1.5, 0]) for (const dx of [1.2, -1.2, 2.4, -2.4, 0]) for (const dz of [1.2, -1.2, 2.4, -2.4, 0]) {
        const p = [c[0]! + dx, c[1]! + dy, c[2]! + dz];
        if (!free(p, 0.35)) continue;
        if (dist(p, c) < gap || out.some((q) => dist(p, q) < gap)) continue;
        out.push(p);
        if (out.length === n) return out;
    }
    throw new Error(`fewer than ${n} free spots near the spawn in the fixture`);
}

describe('car 17 seam: the start the owner accepted (p-start-server) x the pilot\'s own x a course x walls in flight', () => {
    let ses: FlightSession | null = null;
    beforeEach(() => { vi.stubGlobal('fetch', cdn); });
    afterEach(() => {
        ses?.dispose();
        ses = null;
        vi.unstubAllGlobals();
    });

    /** a session, the scan's own start, three free spots, and a start (the pilot-start pose) at each of the first two */
    async function withAccepted(): Promise<{ s: FlightSession; scan: number[]; spots: number[][]; at: (p: number[]) => Parameters<FlightSession['useAcceptedStart']>[0] }> {
        const s = await FlightSession.start({} as HTMLCanvasElement, { sceneId: SCENE, renderer: nullRenderer(), drawScan: false });
        ses = s;
        const scan = [...s.scanStart];
        const spots = freeSpots(scan, 3, 0.8);
        const at = (p: number[]): Parameters<FlightSession['useAcceptedStart']>[0] => {
            s.sim.s[S.px] = p[0]!; s.sim.s[S.py] = p[1]!; s.sim.s[S.pz] = p[2]!;
            const h = s.pilotStartHere();
            expect(h.ok).toBe(true);
            return h.ok ? h.start : null;
        };
        return { s, scan, spots, at };
    }
    function keyR(s: FlightSession): number[] {
        s.respawn();
        s.runner.advanceTo((s.runner.sim.tick + 3) * 1000);
        return pos(s);
    }

    it('the accepted start replaces the scan\'s own; the pilot\'s own wins over it; back to the scan\'s start is the accepted one', async () => {
        const { s, scan, spots, at } = await withAccepted();
        const accepted = at(spots[0]!), own = at(spots[1]!);
        expect(s.useAcceptedStart(accepted)).toBeNull();
        expect(s.spawnFrom).toBe('accepted');
        expect(dist(keyR(s), spots[0]!)).toBeLessThan(0.02);
        expect(s.usePilotStart(own)).toBeNull();
        expect(s.spawnFrom).toBe('pilot');
        // the catalogue read again (a later publish) does not take the pilot's own away
        expect(s.useAcceptedStart(accepted)).toBeNull();
        expect(s.spawnFrom).toBe('pilot');
        expect(dist(keyR(s), spots[1]!)).toBeLessThan(0.02);
        expect(s.usePilotStart(null)).toBeNull();
        expect(s.spawnFrom).toBe('accepted');
        expect(dist(keyR(s), spots[0]!)).toBeLessThan(0.02);
        // the owner goes back to the scan's own start (a publish without defaultStart)
        expect(s.useAcceptedStart(null)).toBeNull();
        expect(s.spawnFrom).toBe('scan');
        expect(dist(keyR(s), scan)).toBeLessThan(0.05);
    });

    it('a course\'s start wins over the accepted one; a catalogue read meanwhile keeps the drone before gate 1', async () => {
        const { s, spots, at } = await withAccepted();
        const accepted = at(spots[0]!);
        expect(s.useAcceptedStart(accepted)).toBeNull();
        const gate = spots[1]!;
        s.placeAtStart({ pos: [gate[0]!, gate[1]!, gate[2]!], yawDeg: 90 } as never);
        expect(s.spawnFrom).toBe('course');
        expect(s.useAcceptedStart(accepted)).toBeNull();
        expect(s.spawnFrom).toBe('course');
        expect(dist(keyR(s), gate)).toBeLessThan(0.05);
    });

    it('walls taken in flight (m90-gen) keep the accepted start as key R\'s, never the pressed place', async () => {
        const { s, spots, at } = await withAccepted();
        expect(s.walls).toBe('none');
        const accepted = at(spots[0]!);
        expect(s.useAcceptedStart(accepted)).toBeNull();
        const pressed = spots[2]!;
        fly(s.runner, 1500);
        s.sim.s[S.px] = pressed[0]!; s.sim.s[S.py] = pressed[1]!; s.sim.s[S.pz] = pressed[2]!;
        s.queueCollision(json1, bin, SHA1, null);
        expect(s.takeQueuedHere()).toEqual({ kind: 'kept' });
        expect(dist(pos(s), pressed)).toBeLessThan(0.02);
        expect(s.spawnFrom).toBe('accepted');
        const back = keyR(s);
        expect(dist(back, spots[0]!)).toBeLessThan(0.02);
        expect(dist(back, pressed)).toBeGreaterThan(0.5);
    });
});

// ---- 3. page and API orders against the catalogue ----
const OLD_HEAD = 'b135f6ba';
const entry = { id: '39e63ce9', title: 'Fixture', author: 'a', license: 'CC BY 4.0', kind: 'outdoor', collision: true, version: 1 };

describe('car 17 seam: the orders of page and API against the catalogue', () => {
    it('the page before car 17 reads a catalogue with an accepted start as before (the start ignored, the entry whole)', async () => {
        const dir = join(ROOT, '.cache', 'int4-c17');
        mkdirSync(dir, { recursive: true });
        const file = join(dir, `catalog-${OLD_HEAD}.ts`);
        writeFileSync(file, execFileSync('git', ['show', `${OLD_HEAD}:packages/scenes/src/catalog.ts`], { cwd: ROOT, maxBuffer: 16 << 20 }));
        const old = (await import(pathToFileURL(file).href)) as { readScene(v: unknown): Record<string, unknown> | null };
        const plain = old.readScene(entry);
        const withStart = old.readScene({ ...entry, defaultStart: { p: [1, 2, -3], yawDeg: -90, v: 1, offer: '0123456789ab' } });
        expect(plain).not.toBeNull();
        expect(withStart).toEqual(plain);
        // the new page reads it
        expect(readScene({ ...entry, defaultStart: { p: [1, 2, -3], yawDeg: -90, v: 1 } })?.defaultStart).toEqual({ p: [1, 2, -3], yawDeg: -90, v: 1 });
    });

    it('the new page before the new API: no defaultStart keeps the scan\'s own start', async () => {
        vi.stubGlobal('fetch', cdn);
        const s = await FlightSession.start({} as HTMLCanvasElement, { sceneId: SCENE, renderer: nullRenderer(), drawScan: false });
        try {
            const read = readScene(entry);
            expect(read?.defaultStart).toBeUndefined();
            expect(s.useAcceptedStart(read?.defaultStart ?? null)).toBeNull();
            expect(s.spawnFrom).toBe('scan');
        } finally {
            s.dispose();
            vi.unstubAllGlobals();
        }
    });

    it('the new page before the new API: POST /api/starts without its route says "failed" and notes nothing', async () => {
        // the page's i18n reads location and document when start-offer.ts loads (as p-start-server-page.test.ts stubs them)
        vi.stubGlobal('location', { search: '', pathname: '/fly/', href: 'http://127.0.0.1/fly/', origin: 'http://127.0.0.1' });
        vi.stubGlobal('document', { cookie: '', documentElement: { lang: '' }, visibilityState: 'visible' });
        vi.stubGlobal('matchMedia', () => ({ matches: false }));
        const { OFFER_LOG_KEY, offerStart } = await import('../../../apps/fly/src/app/builtin/start-offer');
        const start = { p: [1, 2, 3] as [number, number, number], yawDeg: 10, v: 1 };
        const answers = [
            { status: 404, json: async (): Promise<unknown> => { throw new SyntaxError('<html>'); } },
            { status: 405, json: async (): Promise<unknown> => { throw new SyntaxError('<html>'); } },
            { status: 200, json: async (): Promise<unknown> => { throw new SyntaxError('<!doctype html>'); } },
            { status: 404, json: async (): Promise<unknown> => ({ detail: 'Not Found' }) }
        ];
        for (const a of answers) {
            const store = new Map<string, string>();
            const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } };
            const out = await offerStart('39e63ce9', start as never, { fetch: async () => a, storage, now: () => 1_800_000_000_000, release: async () => 'r1' });
            expect(out).toBe('failed');
            expect(store.has(OFFER_LOG_KEY)).toBe(false);
        }
        vi.unstubAllGlobals();
    });
});
