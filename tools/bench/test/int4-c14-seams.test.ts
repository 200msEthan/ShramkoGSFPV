// Integration car 14 (train 5): the seam of m90-gen (fix-m90-gen: walls taken for a waiting action keep a flying craft where
// it is, FlightSession.takeQueuedHere) with car 13's p-start (the pilot's own start) and a course's start before gate 1.
// The walls arrive while the craft flies at a place that is neither start; the craft stays there, and key R afterwards still
// goes to the start that was in force: the pilot's own, the course's straight before gate 1, or the scan's own. The pressed
// place never becomes key R's start. The real FlightSession on the CC BY fixture 39e63ce9 (as fix-m90-gen.test.ts starts it).
// Negative control: replace `this.newLife(at, ...)` in takeQueuedHere by `this.spawn = at; this.newLife(at, ...)` and
// every key-R expectation below fails (the pressed place would become the start).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { S } from '../../../packages/sim-core/src';
import type { Runner } from '../../../packages/sim-core/src';
import { openVoxelCollision } from '../../../packages/collision/src';
import type { VoxelMetadata } from '../../../packages/collision/src';
import { FlightSession } from '../../../apps/fly/src/session';
import type { SessionOptions } from '../../../apps/fly/src/session';

const ROOT = resolve(__dirname, '../../..');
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

/** free spots of the fixture's air near `c`, `n` of them, each at least `gap` m from the others and from `c` */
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

describe('car 14 seam: walls taken in flight (m90-gen) x the start in force (p-start, courses)', () => {
    let ses: FlightSession | null = null;
    beforeEach(() => { vi.stubGlobal('fetch', cdn); });
    afterEach(() => {
        ses?.dispose();
        ses = null;
        vi.unstubAllGlobals();
    });

    async function flying(): Promise<{ s: FlightSession; scan: number[]; spots: number[][] }> {
        const s = await FlightSession.start({} as HTMLCanvasElement, { sceneId: SCENE, renderer: nullRenderer(), drawScan: false });
        ses = s;
        expect(s.walls).toBe('none');
        const scan = [...s.scanStart];
        return { s, scan, spots: freeSpots(scan, 2, 0.8) };
    }

    function pressAndArrive(s: FlightSession, at: readonly number[]): void {
        fly(s.runner, 1500);
        expect(s.sim.s[S.hold]).toBe(0);
        s.sim.s[S.px] = at[0]!; s.sim.s[S.py] = at[1]!; s.sim.s[S.pz] = at[2]!;
        s.queueCollision(json1, bin, SHA1, null);
        expect(s.wallsPending).toBe(true);
        expect(s.takeQueuedHere()).toEqual({ kind: 'kept' });
        expect(dist(pos(s), at)).toBeLessThan(0.02);
    }

    it('the pilot\'s own start: kept as key R\'s start after the walls arrive in flight', async () => {
        const { s, spots } = await flying();
        const [own, pressed] = spots as [number[], number[]];
        s.sim.s[S.px] = own[0]!; s.sim.s[S.py] = own[1]!; s.sim.s[S.pz] = own[2]!;
        const here = s.pilotStartHere();
        expect(here.ok).toBe(true);
        if (!here.ok) return;
        expect(s.usePilotStart(here.start)).toBeNull();
        expect(s.spawnFrom).toBe('pilot');
        pressAndArrive(s, pressed);
        expect(s.spawnFrom).toBe('pilot');
        expect(dist(s.spawn, own)).toBeLessThan(0.02);
        s.respawn();
        s.runner.advanceTo((s.runner.sim.tick + 3) * 1000);
        expect(dist(pos(s), own)).toBeLessThan(0.02);
        expect(dist(pos(s), pressed)).toBeGreaterThan(0.5);
    });

    it('a course on: key R stays before gate 1 after the walls arrive in flight', async () => {
        const { s, spots } = await flying();
        const [gate, pressed] = spots as [number[], number[]];
        s.placeAtStart({ pos: [gate[0]!, gate[1]!, gate[2]!], yawDeg: 90 } as never);
        expect(s.spawnFrom).toBe('course');
        pressAndArrive(s, pressed);
        expect(s.spawnFrom).toBe('course');
        expect(dist(s.spawn, gate)).toBeLessThan(0.05);
        s.respawn();
        s.runner.advanceTo((s.runner.sim.tick + 3) * 1000);
        expect(dist(pos(s), gate)).toBeLessThan(0.05);
    });

    it('nothing chosen: key R goes to the scan\'s own start, never the pressed place', async () => {
        const { s, scan, spots } = await flying();
        expect(s.spawnFrom).toBe('scan');
        pressAndArrive(s, spots[0]!);
        expect(s.spawnFrom).toBe('scan');
        s.respawn();
        s.runner.advanceTo((s.runner.sim.tick + 3) * 1000);
        expect(dist(pos(s), spots[0]!)).toBeGreaterThan(0.5);
        expect(dist(pos(s), scan)).toBeLessThan(0.05);
    });
});
