// After the page stopped the motors (a controller that is back, the course editor) the sticks must rest before a move starts them
// (play/lesson-pilot.ts RestFirst). Real sticks do not rest at exactly 0, so here:
//  - the rule alone: no single push starts the motors, at any speed and in any shape, wherever on its way it is first read; a worn
//    stick rests, noise and all, and its next move starts them;
//  - the real InputHost, Controls, pilots and flight model: every pilot who could start before the stop can start after it, and no
//    worn stick does so by itself. Cases of the independent review of 2026-12-24.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Sim } from '../../../packages/sim-core/src';
import { applyDeadband } from '../../../packages/input/src';
import type { Profile, RawFrame } from '../../../packages/input/src';
import { load } from './helpers/rc2-world';
import { FloorWorld, params } from './game-loop';

let m: Awaited<ReturnType<typeof load>>;
let P: typeof import('../../../apps/fly/src/play/lesson-pilot');
/** the page's key listeners */
const heard = new Map<string, Set<(e: unknown) => void>>();
beforeAll(async () => {
    m = await load();
    P = await import('../../../apps/fly/src/play/lesson-pilot');
    vi.stubGlobal('addEventListener', (t: string, f: (e: unknown) => void) => { heard.set(t, (heard.get(t) ?? new Set()).add(f)); });
    vi.stubGlobal('removeEventListener', (t: string, f: (e: unknown) => void) => { heard.get(t)?.delete(f); });
});
const key = (t: 'keydown' | 'keyup', code: string): void => { for (const f of heard.get(t) ?? []) f({ type: t, code, key: code, repeat: false, timeStamp: performance.now(), target: null, preventDefault: () => undefined }); };

describe('the rule alone', () => {
    const DTS = [4, 7, 16, 33];
    const keys = (v: number, axis: 'lift' | 'forward') => ({ forward: 0, strafe: 0, turn: 0, lift: 0, [axis]: applyDeadband(v, 0.08) }) as never;
    const shapes = { steady: (u: number) => u, 'slow at first': (u: number) => u * u, 'much slower at first': (u: number) => u ** 3, 'slow at both ends': (u: number) => 10 * u ** 3 - 15 * u ** 4 + 6 * u ** 5 };
    for (const [name, shape] of Object.entries(shapes)) it(`one push out of the centre, ${name}, in 0.2 to 60 s, first read anywhere on its way: never a start`, () => {
        const started: string[] = [];
        let n = 0;
        for (const T of [200, 500, 1000, 2000, 3000, 4000, 5000, 6000, 8000, 10_000, 15_000, 20_000, 30_000, 60_000]) for (const to of [0.3, 0.6, 0.9, -1]) for (const first of [0.081, 0.09, 0.1, 0.12, 0.14, 0.2]) for (const dt of DTS) {
            const r = new P.RestFirst();
            r.start(false);
            n++;
            for (let t = 0; t <= T + 2000; t += dt) {
                const v = to * shape(Math.min(1, t / T));
                if (Math.abs(v) >= first && !r.waits(keys(v, 'lift'), 5000 + t)) { started.push(`${T} ms to ${to} from ${first} every ${dt}`); break; }
            }
        }
        expect(n).toBe(1344);
        expect(started).toEqual([]);
    });
    it('a stick at rest up to 0.14 off the centre, still or a little noisy: 0.6 s, then a push starts, within one frame or in 3 s; by itself never', () => {
        const wrong: string[] = [];
        for (const rest of [0, 0.05, 0.09, 0.1, -0.1, 0.12, -0.14]) for (const noise of [0, 0.01, 0.02]) for (const T of [1, 100, 300, 1000, 3000]) for (const to of [0.8, -1]) for (const dt of DTS) {
            const r = new P.RestFirst();
            r.start(false);
            const off = Math.abs(rest) + noise > 0.08;
            let t = 0, i = 0, waits = true;
            for (; t < 600; t += dt) waits = r.waits(keys(rest + noise * Math.sin(2.1 * i++), 'forward'), 5000 + t);
            if (off && !waits) wrong.push(`by itself ${rest} ${noise} ${dt}`);
            for (let u = 0; u < T + 100; u += dt) waits = r.waits(keys(rest + (to - rest) * Math.min(1, u / T), 'forward'), 5000 + t + u);
            if (waits) wrong.push(`no start ${rest} ${noise} ${T} ${to} ${dt}`);
        }
        expect(wrong).toEqual([]);
    });
    it('a worn stick let go from far out, at rest up to 0.14 off the centre for a second: the second push starts at the latest, however it came to rest', () => {
        const wrong: string[] = [];
        let n = 0;
        for (const rest of [0, 0.09, 0.1, -0.1, 0.12, -0.12, 0.13, 0.14, -0.14]) for (const from of [0.8, -0.8]) for (const ms of [60, 100, 150, 220, 300, 400]) for (const T of [100, 200, 400]) for (const dt of DTS) {
            const r = new P.RestFirst();
            r.start(false);
            n++;
            let t = 0, waits = true;
            const go = (a: number, b: number, len: number, wait: number): void => { for (let u = 0; u < len + wait; u += dt, t += dt) waits = r.waits(keys(a + (b - a) * Math.min(1, u / len), 'lift'), 5000 + t); };
            go(from, from, 1, 500);
            go(from, rest, ms, 1000);
            if (Math.abs(rest) > 0.08 && !waits) wrong.push(`by itself ${rest} from ${from} in ${ms} every ${dt}`);
            go(rest, 0.9, T, 100);
            if (waits) { go(0.9, rest, ms, 1000); if (!waits) wrong.push(`by itself ${rest} after a push`); go(rest, 0.9, T, 100); }
            if (waits) wrong.push(`no start ${rest} from ${from} in ${ms}, push in ${T} every ${dt}`);
        }
        expect(n).toBe(1296);
        expect(wrong).toEqual([]);
    });
    /** the same numbers in every run */
    const random = (seed: number) => { let s = seed; return (): number => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
    it('a noisy stick at rest 0.1 to 0.17 off the centre: half a minute, no start by itself', () => {
        const wrong: string[] = [];
        for (const rest of [0.1, -0.12, 0.14, 0.145, 0.15, 0.16, -0.17]) for (const [name, noise] of [['0.03', (r: () => number) => 0.03 * (2 * r() - 1)], ['0.04', (r: () => number) => 0.04 * (2 * r() - 1)], ['jumps of 0.08', (r: () => number) => (r() < 0.02 ? 0.08 * (2 * r() - 1) : 0)]] as const) for (const dt of DTS) {
            const r = new P.RestFirst(), rnd = random(7919);
            r.start(false);
            for (let t = 0; t < 30_000; t += dt) if (!r.waits(keys(rest + noise(rnd), 'forward'), 5000 + t)) { wrong.push(`${rest} with ${name} every ${dt} after ${t} ms`); break; }
        }
        expect(wrong).toEqual([]);
    });
    it('a stick at rest at 0.13 whose noise goes one way, now and then far out: that is no push that has come back, so it starts by itself no more often than it always did', () => {
        let n = 0;
        for (let seed = 1; seed <= 100; seed++) {
            const r = new P.RestFirst(), rnd = random(seed * 7919);
            r.start(false);
            for (let t = 0; t < 20_000; t += 4) if (!r.waits(keys(0.13 - 0.02 * Math.log(rnd()), 'forward'), 5000 + t)) { n++; break; }
        }
        expect(n).toBeLessThanOrEqual(11); // of 100, as with 5cc3bf18
    });
    it('a stick that creeps in from 0.25 to 0.13 and jumps back, again and again: that is no push that has come back, so it starts by itself no more often than it always did', () => {
        let n = 0;
        for (let seed = 1; seed <= 100; seed++) {
            const r = new P.RestFirst(), rnd = random(seed * 7919), P0 = 1500 + 6000 * rnd(), o = rnd() * P0;
            r.start(false);
            for (let t = 0; t < 30_000; t += 16) if (!r.waits(keys(0.25 - 0.12 * ((t + o) % P0) / P0 + 0.004 * (2 * rnd() - 1), 'forward'), 5000 + t)) { n++; break; }
        }
        expect(n).toBeLessThanOrEqual(31); // of 100, as with 5cc3bf18
    });
    it('one push, first read while it is held at 0.16, that creeps in to 0.13 and goes on: no start', () => {
        const wrong: string[] = [];
        for (const hold of [600, 1500, 4000]) for (const T of [100, 250, 600]) for (const to of [0.9, -0.9]) for (const dt of DTS) {
            const r = new P.RestFirst();
            r.start(false);
            const path = (t: number): number => (t < hold ? 0.16 - 0.03 * t / hold : 0.13 + (to - 0.13) * Math.min(1, (t - hold) / T));
            for (let t = 0; t < hold + T + 400; t += dt) if (!r.waits(keys(path(t), 'forward'), 5000 + t)) { wrong.push(`held ${hold}, on in ${T} to ${to} every ${dt}`); break; }
        }
        expect(wrong).toEqual([]);
    });
    it('a pad that rests at 0.155 or 0.16 with a little noise starts within ten pushes, by luck but as often as it always did', () => {
        const n: Record<number, number> = {};
        for (const rest of [0.155, 0.16]) for (const dt of DTS) for (let seed = 1; seed <= 25; seed++) {
            const r = new P.RestFirst(), rnd = random(seed * 7919);
            r.start(false);
            const cyc = 1650, path = (t: number): number => (t < 1000 ? 0.8 + (rest - 0.8) * Math.min(1, t / 150) : (t - 1000) % cyc < 200 ? rest + (0.9 - rest) * ((t - 1000) % cyc) / 200 : (t - 1000) % cyc < 400 ? 0.9 : 0.9 + (rest - 0.9) * Math.min(1, ((t - 1000) % cyc - 400) / 150));
            for (let t = 0; t < 1000 + 10 * cyc; t += dt) if (!r.waits(keys(path(t) + 0.02 * (2 * rnd() - 1), 'lift'), 5000 + t)) { n[rest] = (n[rest] ?? 0) + 1; break; }
        }
        expect(n[0.155]).toBeGreaterThanOrEqual(100); // of 100, as with 5cc3bf18
        expect(n[0.16]).toBeGreaterThanOrEqual(98);
    });
    it('one frame that is no number, while the stick rests: the next push starts all the same', () => {
        for (const rest of [0.1, 0.14]) for (const dt of DTS) {
            const r = new P.RestFirst();
            r.start(false);
            let i = 0, waits = true;
            for (let t = 0; t < 1500; t += dt) waits = r.waits(keys(i++ === 30 ? NaN : rest, 'forward'), 5000 + t);
            expect(waits).toBe(true);
            for (let u = 0; u < 300; u += dt) waits = r.waits(keys(rest + (0.9 - rest) * Math.min(1, u / 200), 'forward'), 6600 + u);
            expect(waits).toBe(false);
        }
    });
    for (const flew of [false, true]) it(`a second stop begins anew, ${flew ? 'after a flight' : 'the first one still on'}: where the sticks rested before it is forgotten`, () => {
        const r = new P.RestFirst();
        r.start(false);
        for (let t = 0; t < (flew ? 1300 : 1000); t += 16) r.waits(keys(t < 1000 ? 0.14 : 0.9, 'forward'), 5000 + t);
        r.start(false);
        // held in his hand at 0.14 on the way of the push that is going on
        let waits = true;
        for (let t = 0; t < 1400; t += 16) waits = r.waits(keys(t < 200 ? 0.8 : t < 220 ? 0.18 : t < 1000 ? 0.14 : 0.14 + 0.76 * Math.min(1, (t - 1000) / 200), 'forward'), 7000 + t);
        expect(waits).toBe(true);
    });
    /** 0.14 off the centre, read further out for one frame on its way in: a rest that only the mean of the frames shows */
    const IN: [number, number][] = [[0.8, 300], [0.18, 1], [0.14, 800]], OUT: [number, number][] = [[0.5, 20], [0.9, 300]];
    const walk = (r: InstanceType<typeof P.RestFirst>, path: [number, number][], t0: number): boolean => {
        let t = t0, waits = true;
        for (const [v, ms] of path) for (let u = 0; u < ms; u += 16, t += 16) waits = r.waits(keys(v, 'forward'), t);
        return waits;
    };
    it('a push that came back before the page stopped the motors again does not count after it', () => {
        const r = new P.RestFirst();
        r.start(false);
        expect(walk(r, [...IN, ...OUT], 5000)).toBe(true);
        r.start(false);
        expect(walk(r, [...IN, ...OUT], 9000)).toBe(true);
        expect(walk(r, [...IN, ...OUT], 13_000)).toBe(false); // the second one after the stop
    });
    it('a push that came back counts for the rest it came back to, not for a later one', () => {
        const r = new P.RestFirst();
        r.start(false);
        expect(walk(r, [...IN, ...OUT, ...IN], 5000)).toBe(true);
        // a nudge that starts nothing, then held on the way again
        expect(walk(r, [[0.23, 300], [0.18, 1], [0.14, 800], ...OUT], 9000)).toBe(true);
    });
    it('a worn stick that falls from one side of its centre to the other starts nothing', () => {
        const r = new P.RestFirst();
        r.start(false);
        expect(walk(r, [[-0.14, 1000], [0.14, 1000], [-0.14, 1000]], 5000)).toBe(true);
        expect(walk(r, OUT, 9000)).toBe(false);
    });
    it('a noisy stick comes to rest, then one slow push: no start, the quick moves before the rest are over', () => {
        for (const rest of [0.12, 0.13]) for (const dt of DTS) {
            const r = new P.RestFirst(), rnd = random(7919);
            r.start(false);
            let waits = true;
            for (let t = 0; t < 14_000; t += dt) waits = waits && r.waits(keys(t < 5000 ? rest + 0.03 * (2 * rnd() - 1) : t < 6500 ? rest : rest + (0.9 - rest) * Math.min(1, (t - 6500) / 7000), 'forward'), 5000 + t);
            expect(waits).toBe(true);
        }
    });
    it('held at 0.17 to 0.2 for a second, then through the centre to the other side: one push, no start', () => {
        const wrong: string[] = [];
        for (const held of [0.17, 0.18, 0.2]) for (const T of [150, 200, 300, 400]) for (const dt of DTS) for (const s of [1, -1]) {
            const r = new P.RestFirst();
            r.start(false);
            let t = 0, waits = true;
            for (; t < 1000; t += dt) waits = r.waits(keys(s * held, 'forward'), 5000 + t);
            for (let u = 0; u < T + 300; u += dt) waits = r.waits(keys(s * (held - (held + 0.9) * Math.min(1, u / T)), 'forward'), 5000 + t + u);
            if (!waits) wrong.push(`${s * held} in ${T} every ${dt}`);
        }
        expect(wrong).toEqual([]);
    });
    it('a stick that stands at 0.17 or 0.18 and jumps by 0.06 now and then: a minute, no start by itself', () => {
        const wrong: string[] = [];
        for (const rest of [0.17, -0.18]) for (const dt of DTS) {
            const r = new P.RestFirst();
            r.start(false);
            let seed = 7919;
            const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
            for (let t = 0; t < 60_000; t += dt) if (!r.waits(keys(rest + (rnd() < 0.02 ? 0.06 * (2 * rnd() - 1) : 0), 'forward'), 5000 + t)) { wrong.push(`${rest} every ${dt} after ${t} ms`); break; }
        }
        expect(wrong).toEqual([]);
    });
    it('further off than 0.15 is no rest', () => {
        const r = new P.RestFirst();
        r.start(false);
        for (let t = 0; t < 3000; t += 16) r.waits(keys(0.2, 'lift'), t);
        expect(r.waits(keys(0.9, 'lift'), 3000) && r.waits(keys(1, 'lift'), 3016)).toBe(true);
    });
});

const profile = (o: Partial<Profile> = {}): Profile => ({
    version: 1, deviceKey: 'plain', deviceName: 'Plain', deadband: 0, created: '2026-12-24T00:00:00.000Z', mode: 2, wizard: 2,
    axes: Object.fromEntries((['roll', 'pitch', 'throttle', 'yaw'] as const).map((a, index) => [a, { index, invert: false, center: a === 'throttle' ? -1 : 0, min: -1, max: 1 }])),
    arm: { kind: 'key' }, angleMode: null, ...o
} as unknown as Profile);
const AXIS = { roll: 0, pitch: 1, throttle: 2, yaw: 3 } as const;
type Axis = keyof typeof AXIS;

function flight(kind: 'gamepad' | 'hid', o: { style?: 'centred' | 'zero'; mode?: 'angle' | 'acro'; lesson?: boolean; profile?: Profile } = {}) {
    heard.clear();
    const sim = new Sim(params('pavo20pro-3s', { crashOn: false }), new FloorWorld());
    sim.reset(0, 0.05, 0, 0, { soc: 1 });
    const session = { sim, paused: false, collision: null, input: (ch: ArrayLike<number>) => sim.setChannels(Float32Array.from(ch)), beforeStep: null };
    const controls = new m.C.Controls(session as never);
    const host = new m.I.InputHost({ controls, prefs: { get: () => undefined }, session } as never);
    const dev = { onFrame: null as ((f: RawFrame) => void) | null, pollNow: () => undefined, stop: () => undefined, close: () => undefined, device: null };
    host.use({ kind, profile: o.profile ?? profile(), [kind]: dev } as never, false);
    controls.setMode(o.mode ?? 'angle');
    host.setThrottleStyle(o.style ?? 'centred');
    const lesson = (): void => host.setLesson(m.A.centreAssists(o.mode ?? 'angle', 'normal'));
    if (o.lesson) lesson();
    const s = { on: true, ax: new Float32Array(8), armed: false };
    let last = performance.now(), n = 0;
    setInterval(() => {
        const now = performance.now();
        if (s.on) dev.onFrame?.({ t: now, axes: Float32Array.from(s.ax), buttons: 0 } as RawFrame);
        if (n++ % 2 === 0) controls.tick(now);
        for (; last + 1 <= now; last++) { sim.step(); if (sim.armed) s.armed = true; }
    }, 8);
    const run = async (ms: number, each?: (t: number) => void): Promise<void> => { for (let t = 0; t < ms; t += 8) { each?.(t); await vi.advanceTimersByTimeAsync(8); } };
    const move = async (a: Axis, to: number, ms: number): Promise<void> => { const i = AXIS[a], from = s.ax[i]!; await run(ms, (t) => { s.ax[i] = from + (to - from) * Math.min(1, (t + 8) / ms); }); };
    /** the pilot wants to fly: a push, let go, a second; the number of the push that started the motors, 0: none of five */
    const starts = async (a: Axis, to: number): Promise<number> => {
        const rest = s.ax[AXIS[a]]!;
        for (let i = 1; i <= 5; i++) {
            s.armed = false;
            await move(a, to, 200); await run(300); await move(a, rest, 100);
            if (s.armed) return i;
            await run(1000);
        }
        return 0;
    };
    return { s, sim, host, lesson, run, starts, end: () => vi.clearAllTimers() };
}
type Flight = ReturnType<typeof flight>;
const STOPS = {
    'gone for 4 s and back': async (f: Flight): Promise<void> => { f.s.on = false; await f.run(4000); f.s.on = true; await f.run(700); },
    'the course editor': async (f: Flight): Promise<void> => { f.host.stopMotors(); await f.run(700); }
};

describe('who could start the motors before the stop can start them after it, by the first push; a worn stick never by itself', () => {
    const NO_SPRING = { style: 'zero', lesson: true } as const;
    const BY_HAND = (throttleRest: 'bottom' | 'parked') => ({ profile: profile({ throttleRest }) });
    const rows: [string, 'gamepad' | 'hid', Parameters<typeof flight>[1], Axis, number, Axis, number][] = [
        ['a gamepad, its throttle rests at 0.05', 'gamepad', {}, 'throttle', 0.05, 'throttle', 0.8],
        ['a gamepad, its throttle rests at 0.1', 'gamepad', {}, 'throttle', 0.1, 'throttle', 0.8],
        ['a gamepad, its throttle rests at -0.1', 'gamepad', {}, 'throttle', -0.1, 'throttle', 0.8],
        ['a gamepad in acro, its throttle rests at 0.1', 'gamepad', { mode: 'acro' }, 'throttle', 0.1, 'throttle', -1],
        ['a gamepad in acro, its throttle rests at -0.1', 'gamepad', { mode: 'acro' }, 'throttle', -0.1, 'throttle', -1],
        ['a gamepad, roll rests at 0.1', 'gamepad', {}, 'roll', 0.1, 'throttle', 0.8],
        ['a gamepad, yaw rests at -0.1', 'gamepad', {}, 'yaw', -0.1, 'throttle', 0.8],
        ['a gamepad in a lesson, its throttle rests at 0.1', 'gamepad', { lesson: true }, 'throttle', 0.1, 'throttle', 0.8],
        ['a radio in a lesson, a throttle without a spring left at 0.1', 'hid', NO_SPRING, 'throttle', 0.1, 'pitch', 0.6],
        ['a radio in a lesson, a throttle without a spring left at the bottom', 'hid', NO_SPRING, 'throttle', -1, 'pitch', 0.6],
        ['a radio set to the centred style by hand, its throttle rests at the bottom; the throttle', 'hid', BY_HAND('bottom'), 'throttle', -1, 'throttle', 0.6],
        ['a radio set to the centred style by hand, its throttle rests at the bottom; pitch', 'hid', BY_HAND('bottom'), 'throttle', -1, 'pitch', 0.6],
        ['a radio set to the centred style by hand, its throttle stays where it is left, below the middle', 'hid', BY_HAND('parked'), 'throttle', -0.5, 'pitch', 0.6]
    ];
    for (const [stop, doStop] of Object.entries(STOPS)) for (const [name, kind, o, off, at, push, to] of rows) it(`${name}: ${stop}`, async () => {
        const f = flight(kind, o);
        f.s.ax[AXIS[off]] = at;
        await f.run(700);
        await doStop(f);
        f.s.armed = false;
        await f.run(1000);
        expect(f.s.armed).toBe(false);
        expect(await f.starts(push, to)).toBe(1);
        f.end();
    });
});

describe('the course editor stopped the motors, a worn and noisy pad', () => {
    for (const [axis, rest] of [['pitch', 0.12], ['yaw', -0.14]] as const) it(`${axis} rests at ${rest} with noise of 0.04: 15 s without a start, then he flies by the second push at the latest`, async () => {
        const f = flight('gamepad');
        let seed = 7919;
        const at = (v: number): void => { seed = (seed * 16807) % 2147483647; f.s.ax[AXIS[axis]] = v + 0.04 * (2 * seed / 2147483647 - 1); };
        await f.run(700, () => at(rest));
        f.host.stopMotors();
        f.s.armed = false;
        await f.run(15_000, () => at(rest));
        expect(f.s.armed).toBe(false);
        f.s.ax[AXIS[axis]] = rest;
        await f.run(1000);
        const push = await f.starts('throttle', 0.8);
        expect(push === 1 || push === 2).toBe(true);
        f.end();
    });
});

describe('another input after the stop', () => {
    for (const style of ['zero', 'centred'] as const) for (const code of ['KeyW', 'ArrowUp']) it(`a radio (${style}) was stopped with a stick out, then the keyboard with the pilot's keys in a lesson: ${code} starts`, async () => {
        const f = flight('hid', { style });
        f.host.setPlay('pilot');
        f.s.ax[AXIS.pitch] = 0.5;
        await f.run(300);
        f.host.stopMotors();
        await f.run(300);
        f.host.use({ kind: 'keyboard', profile: null }, false);
        f.lesson();
        await f.run(1000);
        f.s.armed = false;
        await f.run(200);
        expect(f.s.armed).toBe(false);
        key('keydown', code); await f.run(800); key('keyup', code);
        expect(f.s.armed).toBe(true);
        f.end();
    });
});
