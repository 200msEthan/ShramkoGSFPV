// A controller that was gone in flight and sends again must not start the motors by itself (review of lane rc2-page,
// 2026-12-24: the DJI RC 2 took off, in acro climbed to 39 m, sticks untouched). The real InputHost, Controls, centred
// pilot, lesson pilot and flight model; the sources as they come back today:
//   radio    a HID radio with a springing throttle that goes silent and sends again (Bluetooth out of range)
//   gamepad  the real GamepadSource: the pad leaves the browser's list and comes back
//   helper   the real old helper reader: its connection stays, the values stop and come again
//   dji      the real DjiRc2Device on a fake USB bus, unplugged and plugged in again (real time)
// Each flies first. Afterwards the motors stay off with the sticks in the centre, and a push of the stick starts them.
// What must go on as before: a short stall, a hidden tab and a screen that borrows the frames start them again by themselves.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { S as SIM, Sim } from '../../../packages/sim-core/src';
import { knownProfile, recognise, seenFromHid } from '../../../packages/input/src';
import type { Profile, RawFrame } from '../../../packages/input/src';
import { RC2_HID_COLLECTIONS } from '../../../packages/input/src/dji-duml';
import { FakeStorage } from '../../../packages/prefs/test/helpers';
import { FakeDji, FakeUsb } from './helpers/fake-dji';
import { FloorWorld, params } from './game-loop';

let C: typeof import('../../../apps/fly/src/controls');
let I: typeof import('../../../apps/fly/src/app/input');
let D: typeof import('../../../apps/fly/src/devices/dji-rc2-source');
let B: typeof import('../../../apps/fly/src/devices/dji-rc2-bridge');
let H: typeof import('../../../apps/fly/src/devices/hid');
let G: typeof import('../../../apps/fly/src/devices/gamepad');
let A: typeof import('../../../apps/fly/src/play/centre-pilot');
const doc = { cookie: '', documentElement: { lang: '' }, visibilityState: 'visible', addEventListener: () => undefined, querySelector: () => null };
const pads: { list: (Gamepad | null)[] } = { list: [] };

beforeAll(async () => {
    vi.stubGlobal('location', { search: '', pathname: '/fly/', href: 'http://127.0.0.1/fly/', origin: 'http://127.0.0.1' });
    vi.stubGlobal('document', doc);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('localStorage', new FakeStorage());
    vi.stubGlobal('addEventListener', () => undefined);
    vi.stubGlobal('removeEventListener', () => undefined);
    vi.stubGlobal('window', { setInterval: () => 0, clearInterval: () => undefined }); // the keyboard's own timer: not under this clock
    vi.stubGlobal('navigator', { languages: ['en'], language: 'en', userAgent: '', getGamepads: () => pads.list });
    C = await import('../../../apps/fly/src/controls');
    I = await import('../../../apps/fly/src/app/input');
    D = await import('../../../apps/fly/src/devices/dji-rc2-source');
    B = await import('../../../apps/fly/src/devices/dji-rc2-bridge');
    H = await import('../../../apps/fly/src/devices/hid');
    G = await import('../../../apps/fly/src/devices/gamepad');
    A = await import('../../../apps/fly/src/play/centre-pilot');
});
beforeEach(() => { doc.visibilityState = 'visible'; pads.list = []; });
afterEach(() => { vi.restoreAllMocks(); });

const KEY = 'hid:2ca3:1021:DJI RC 2:12:d';
const RC2 = (): Profile => knownProfile(recognise(seenFromHid({ vendorId: 0x2ca3, productId: 0x1021, productName: 'DJI RC 2', collections: RC2_HID_COLLECTIONS as never }))!, KEY, 'DJI RC 2')!;
/** a controller with a springing throttle over the full range, no arm switch */
const PLAIN: Profile = {
    version: 1, deviceKey: 'plain', deviceName: 'Plain', deadband: 0, created: '2026-12-24T00:00:00.000Z', mode: 2, wizard: 2,
    axes: { roll: { index: 0, invert: false, center: 0, min: -1, max: 1 }, pitch: { index: 1, invert: false, center: 0, min: -1, max: 1 }, throttle: { index: 2, invert: false, center: -1, min: -1, max: 1 }, yaw: { index: 3, invert: false, center: 0, min: -1, max: 1 } },
    arm: { kind: 'key' }, angleMode: null
} as Profile;

type Kind = 'radio' | 'gamepad' | 'helper';
const MODES = ['angle', 'horizon', 'acro'] as const;
type Mode = (typeof MODES)[number];

/** The flight in the page's clock `t`, one step per ms; the source's frames every 16 ms while `on`, the page's frame every `drawMs`. */
class Flight {
    readonly sim = new Sim(params('pavo20pro-3s', { crashOn: false }), new FloorWorld());
    readonly session = { sim: this.sim, paused: false, collision: null, input: (ch: ArrayLike<number>) => { this.pending = Float32Array.from(ch); }, beforeStep: null };
    readonly controls: InstanceType<typeof C.Controls>;
    readonly host: InstanceType<typeof I.InputHost>;
    t = 0;
    /** the throttle stick, -1 bottom .. 1 top; 0 is where its spring puts it */
    thr = 0;
    on = true;
    drawMs = 16;
    /** the source's device (the RC 2's word about lost and back) */
    device: { onEnd: ((w: 'unplug' | 'error' | 'closed') => void) | null; onBack: (() => void) | null } = { onEnd: null, onBack: null };
    private pending: Float32Array | null = null;
    private send: () => void = () => undefined;

    constructor(kind: Kind, mode: Mode, profile: Profile = PLAIN) {
        this.sim.reset(0, 0.05, 0, 0, { soc: 1 });
        vi.spyOn(performance, 'now').mockImplementation(() => this.t);
        this.controls = new C.Controls(this.session as never);
        this.host = new I.InputHost({ controls: this.controls, prefs: { get: () => undefined }, session: this.session } as never);
        const hid = new H.HidSource();
        if (kind === 'radio') {
            hid.device = this.device as never;
            this.send = () => hid.onFrame?.({ t: this.t, axes: new Float32Array([0, 0, this.thr, 0, 0, 0, 0, 0]), buttons: 0 } as RawFrame);
            this.host.use({ kind: 'hid', profile, hid }, false);
        } else if (kind === 'gamepad') {
            const pad = new G.GamepadSource();
            pad.index = 0;
            pad.id = 'Plain pad';
            (pad as unknown as { running: boolean }).running = true; // its loop is the test's clock here
            this.send = () => { pads.list = [{ id: 'Plain pad', index: 0, connected: true, timestamp: this.t, axes: [0, 0, this.thr, 0], buttons: [], mapping: '' } as unknown as Gamepad]; };
            const poll = (): void => { if (!this.on) pads.list = [null]; pad.pollNow(); };
            this.polls = poll;
            this.host.use({ kind: 'gamepad', profile, gamepad: pad }, false);
        }
        this.controls.setMode(mode);
        this.host.setThrottleStyle('centred');
    }
    private polls: (() => void) | null = null;

    /** the old helper: its socket stays open, its messages carry the sticks */
    async throughHelper(): Promise<void> {
        const ws = { onopen: null, onmessage: null, onerror: null, onclose: null, send: () => undefined, close: () => undefined } as unknown as { onopen: (() => void) | null; onmessage: ((e: { data: string }) => void) | null };
        const d = new B.Rc2BridgeDevice({ socket: () => ws as never, clock: () => this.t, wait: () => new Promise(() => undefined), permissions: null });
        const say = (): void => ws.onmessage?.({ data: JSON.stringify({ v: [1024, 1024, Math.round(1024 + this.thr * 660), 1024, 1024, 1024] }) });
        const opening = d.open();
        say();
        await opening;
        const hid = new H.HidSource();
        await hid.open(d as never);
        this.send = say;
        this.host.use({ kind: 'hid', profile: RC2(), hid }, false);
        this.host.setThrottleStyle('centred');
    }

    run(ms: number, each?: () => void): void {
        for (let i = 0; i < ms; i++) {
            if (this.on && this.t % 16 === 0) this.send();
            if (this.t % 2 === 0) this.polls?.();
            if (this.t % this.drawMs === 8 && doc.visibilityState === 'visible') this.controls.tick(this.t);
            if (this.pending) { this.sim.setChannels(this.pending); this.pending = null; }
            if (!this.session.paused) this.sim.step();
            this.t++;
            each?.();
        }
    }
    get y(): number { return this.sim.s[SIM.py]; }

    /** the pilot starts the motors and holds the height (acro: the stick to the bottom, then a little over the middle) */
    start(mode: Mode): void {
        if (mode === 'acro') { this.thr = -1; this.run(400); this.thr = 0.1; this.run(700); } else { this.thr = 0.6; this.run(900); this.thr = 0; this.run(500); }
    }
    /** `ms` with the sticks in the centre: when the motors ran, and the highest point */
    watch(ms: number): { armedAt: number; top: number } {
        const t0 = this.t;
        let armedAt = -1, top = -Infinity;
        this.thr = 0;
        this.run(ms, () => { if (armedAt < 0 && this.sim.armed) armedAt = this.t - t0; top = Math.max(top, this.y); });
        return { armedAt, top };
    }
}

async function fly(kind: Kind, mode: Mode): Promise<Flight> {
    const f = new Flight(kind, mode);
    if (kind === 'helper') { await f.throughHelper(); f.controls.setMode(mode); }
    f.run(500);
    expect(f.sim.armed).toBe(false);
    f.start(mode);
    expect(f.sim.armed, 'flies').toBe(true);
    expect(f.y).toBeGreaterThan(0.3);
    return f;
}

describe('gone for 4 s and back with the sticks in the centre: the motors stay off until the pilot starts them', () => {
    for (const kind of ['radio', 'gamepad', 'helper'] as const) for (const mode of MODES) it(`${kind}, ${mode}`, async () => {
        const f = await fly(kind, mode);
        f.on = false;
        f.thr = 0;
        f.run(4000);
        expect(f.sim.armed, 'the stale rule stops them').toBe(false);
        f.on = true;
        const back = f.watch(4000);
        expect(back.armedAt).toBe(-1);
        expect(back.top).toBeLessThan(0.3);
        f.start(mode); // the pilot does
        expect(f.sim.armed).toBe(true);
    });
});

describe('gone and back with a stick on its way: the rest of that push starts nothing, the next one does', () => {
    for (const kind of ['radio', 'gamepad', 'helper'] as const) for (const mode of MODES) it(`${kind}, ${mode}`, async () => {
        const f = await fly(kind, mode);
        const [way, end] = mode === 'acro' ? [-0.3, -1] : [0.2, 0.6];
        f.on = false;
        f.thr = way;
        f.run(3000);
        f.on = true;
        let armed = false;
        f.run(300, () => { armed ||= f.sim.armed; });
        const t0 = f.t;
        f.run(800, () => { f.thr = way + (end - way) * Math.min(1, (f.t - t0) / 700); armed ||= f.sim.armed; });
        f.thr = mode === 'acro' ? 0 : end;
        f.run(1000, () => { armed ||= f.sim.armed; });
        expect(armed).toBe(false);
        f.thr = 0;
        f.run(300);
        f.start(mode);
        expect(f.sim.armed).toBe(true);
    });
});

describe('the DJI RC 2\'s own word that it is back', () => {
    for (const mode of MODES) it(`${mode}: on a page too slow to tell silence from its own stalls`, () => {
        const f = new Flight('radio', mode, RC2());
        D.tellWhenLost(f.device as never);
        f.run(500);
        f.start(mode);
        expect(f.sim.armed).toBe(true);
        f.drawMs = 400; // a frame later than 80 ms is the page's own stall: the tick then says nothing about the source
        f.on = false;
        f.thr = 0;
        f.device.onEnd!('unplug');
        f.run(1200);
        f.on = true;
        f.run(20); // it says so with its first frames
        f.device.onBack!();
        f.run(60); // the disarm goes out
        expect(f.watch(4000).armedAt).toBe(-1);
        f.start(mode);
        expect(f.sim.armed).toBe(true);
    });
    it('another controller that is back (the Controls screen has it) leaves the motors of this one alone', () => {
        const f = new Flight('radio', 'angle', RC2());
        f.run(500);
        f.start('angle');
        const other = { onEnd: null, onBack: null as (() => void) | null };
        D.tellWhenLost(other as never);
        other.onBack!();
        f.run(200);
        expect(f.sim.armed).toBe(true);
    });
});

describe('a running lesson has the same rule for its own pilot', () => {
    for (const kind of ['radio', 'gamepad'] as const) it(kind, () => {
        const f = new Flight(kind, 'angle');
        f.host.setLesson(A.centreAssists('angle', 'normal'));
        f.run(500);
        f.start('angle');
        expect(f.sim.armed).toBe(true);
        f.on = false;
        f.thr = 0;
        f.run(4000);
        expect(f.sim.armed).toBe(false);
        f.on = true;
        expect(f.watch(4000).armedAt).toBe(-1);
        f.start('angle');
        expect(f.sim.armed).toBe(true);
    });
});

describe('what goes on as before: the motors start again by themselves', () => {
    for (const kind of ['radio', 'gamepad'] as const) {
        it(`${kind}: a stall of 300 ms`, async () => {
            const f = await fly(kind, 'angle');
            f.on = false;
            f.run(300);
            expect(f.sim.armed).toBe(false);
            f.on = true;
            const back = f.watch(1000);
            expect(back.armedAt).toBeGreaterThanOrEqual(0);
            expect(f.sim.armed).toBe(true);
        });
        it(`${kind}: a hidden tab for 5 s (paused; a gamepad is not read meanwhile)`, async () => {
            const f = await fly(kind, 'angle');
            f.session.paused = true;
            doc.visibilityState = 'hidden';
            f.run(5000);
            doc.visibilityState = 'visible';
            f.run(300);
            f.session.paused = false;
            expect(f.watch(1000).armedAt).toBeGreaterThanOrEqual(0);
            expect(f.sim.armed).toBe(true);
        });
        it(`${kind}: a screen that has the frames for 5 s (Controls, closed with nothing changed)`, async () => {
            const f = await fly(kind, 'angle');
            f.session.paused = true;
            f.on = false;
            f.run(5000);
            f.on = true;
            f.session.paused = false;
            expect(f.watch(1000).armedAt).toBeGreaterThanOrEqual(0);
            expect(f.sim.armed).toBe(true);
        });
    }
    for (const freeze of [550, 900]) it(`the page hitches: two late frames, the second finds the radio silent, then a standstill of ${freeze} ms`, async () => {
        const f = await fly('radio', 'angle');
        while (f.t % 16 !== 9) f.run(1); // right after a tick
        f.on = false; // the radio's events wait for the page
        f.drawMs = 1e9;
        f.run(70);
        f.controls.tick(f.t);
        f.run(70);
        f.controls.tick(f.t);
        f.run(freeze);
        expect(f.sim.armed).toBe(false);
        f.on = true;
        f.drawMs = 16;
        const back = f.watch(1000);
        expect(back.armedAt).toBeGreaterThanOrEqual(0);
        expect(back.armedAt).toBeLessThan(200);
        expect(f.sim.armed).toBe(true);
    });
    it('control: the same radio really gone for 2 s stays off', async () => {
        const f = await fly('radio', 'angle');
        f.on = false;
        f.run(2000);
        f.on = true;
        expect(f.watch(3000).armedAt).toBe(-1);
    });
    it('the page itself stood still for 2 s: its frames came late, the controller was there', async () => {
        const f = await fly('radio', 'angle');
        f.t += 2000 - (f.t % 16); // no tick, no frame
        expect(f.watch(1000).armedAt).toBeGreaterThanOrEqual(0);
        expect(f.sim.armed).toBe(true);
    });
});

/** the real DjiRc2Device on a fake bus, flown by the real InputHost, Controls and flight model in the page's own time */
async function rc2Flight(mode: Mode) {
    const usb = new FakeUsb();
    const at = { d: new FakeDji(usb), armedSince: false, top: 0 };
    usb.granted = [at.d];
    const rc = new D.DjiRc2Device(at.d as never, { hub: usb as never });
    D.tellWhenLost(rc);
    await rc.open();
    const hid = new H.HidSource();
    await hid.open(rc as never);
    const sim = new Sim(params('pavo20pro-3s', { crashOn: false }), new FloorWorld());
    sim.reset(0, 0.05, 0, 0, { soc: 1 });
    const session = { sim, paused: false, collision: null, input: (ch: ArrayLike<number>) => sim.setChannels(Float32Array.from(ch)), beforeStep: null };
    const controls = new C.Controls(session as never);
    const host = new I.InputHost({ controls, prefs: { get: () => undefined }, session } as never);
    host.use({ kind: 'hid', profile: RC2(), hid }, false);
    controls.setMode(mode);
    host.setThrottleStyle('centred');
    let last = performance.now();
    const loop = setInterval(() => {
        const now = performance.now();
        controls.tick(now);
        if (session.paused) { last = now; return; }
        for (; last + 1 <= now; last++) { sim.step(); if (sim.armed) at.armedSince = true; }
        at.top = Math.max(at.top, sim.s[SIM.py]);
    }, 16);
    const stick = (v: number): void => { at.d.values[2] = Math.round(1024 + v * 660); };
    const start = async (): Promise<void> => { if (mode === 'acro') { stick(-1); await sleep(400); stick(0.1); await sleep(500); } else { stick(0.6); await sleep(700); stick(0); await sleep(200); } };
    return { usb, at, rc, sim, session, controls, stick, start, end: async () => { clearInterval(loop); await rc.close(); } };
}
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

describe('the DJI RC 2 itself, unplugged and plugged in again in flight (the page\'s own clock)', () => {
    for (const mode of MODES) it(mode, async () => {
        const { usb, at, sim, start, end } = await rc2Flight(mode);
        try {
            await sleep(200);
            await start();
            expect(sim.armed, 'flies').toBe(true);
            usb.unplug(at.d);
            await sleep(700);
            expect(sim.armed).toBe(false);
            const told: string[] = [];
            const off = D.onRadioLost((w) => told.push(w));
            at.d = usb.replug(at.d);
            for (let i = 0; i < 300 && !told.length; i++) await sleep(10);
            off();
            expect(told).toEqual(['back']);
            at.armedSince = false;
            at.top = 0;
            await sleep(1500);
            expect(at.armedSince).toBe(false);
            expect(sim.armed).toBe(false);
            await start();
            expect(sim.armed).toBe(true);
        } finally {
            await end();
        }
    }, 15000);
});

describe('the pilot turns to another window (devices/dji-away.ts, the page\'s own clock and timer)', () => {
    /** the flight, the window's focus, and what the flight view was told */
    async function windows() {
        const timers: ReturnType<typeof setInterval>[] = [];
        const old = globalThis.window;
        const page = doc as typeof doc & { hasFocus?: () => boolean };
        const w = { front: true };
        page.hasFocus = () => w.front;
        vi.stubGlobal('window', { setInterval: (f: () => void, ms: number) => { const t = setInterval(f, ms); timers.push(t); return t; }, clearInterval });
        const f = await rc2Flight('angle');
        const told: string[] = [];
        const off = D.onRadioLost((why, _r, _d, quiet) => told.push(quiet ? `${why} quiet` : why));
        const until = async (ok: () => boolean, ms: number): Promise<boolean> => { for (const t0 = performance.now(); !ok() && performance.now() - t0 < ms;) await sleep(5); return ok(); };
        return { ...f, w, told, until, end: async () => { off(); await f.end(); for (const t of timers) clearInterval(t); delete page.hasFocus; vi.stubGlobal('window', old); } };
    }
    it('motors off: the controller is given back, and back again without a word, motors off; flying: never', async () => {
        const { at, sim, controls, start, w, told, until, end } = await windows();
        try {
            await sleep(3000); // the sticks stand still
            // a glance: nothing happens to the controller
            w.front = false; await sleep(700); w.front = true;
            await sleep(300);
            expect(at.d.calls).not.toContain('close');
            // another program for longer: it can have the controller, and the start card says how it goes on
            w.front = false; await sleep(1700);
            expect(at.d.opened).toBe(false);
            expect(controls.view().away).toBe('free');
            expect(told).toEqual([]);
            w.front = true;
            expect(await until(() => at.d.opened && performance.now() - controls.lastSampleAt < 100, 700)).toBe(true);
            expect(controls.view().away).toBeNull();
            expect(told).toEqual(['back quiet']);
            at.armedSince = false;
            await sleep(1000);
            expect(at.armedSince, 'the sticks untouched').toBe(false);
            await start();
            expect(sim.armed).toBe(true);
            // in flight: the window in front of the page takes nothing away
            const closes = at.d.calls.filter((c) => c === 'close').length;
            w.front = false; await sleep(10_800); // longer than a paused flight is held for
            expect([at.d.opened, sim.armed, at.d.calls.filter((c) => c === 'close').length]).toEqual([true, true, closes]);
            expect(told).toEqual(['back quiet']);
        } finally {
            await end();
        }
    }, 30000);
    it('a pilot in goggles, another program in front all the time: his stick brings the controller back, motors off until the next push, and he flies', async () => {
        const { at, sim, controls, stick, start, w, told, until, end } = await windows();
        try {
            await sleep(300);
            w.front = false;
            expect(await until(() => !at.d.opened, 4500)).toBe(true);
            at.armedSince = false;
            stick(0.6);
            expect(await until(() => controls.view().away === null, 4000)).toBe(true);
            await sleep(900); // held out: that push was the call, not the start
            expect([at.d.opened, at.armedSince, told]).toEqual([true, false, ['back quiet']]);
            expect(performance.now() - controls.lastSampleAt).toBeLessThan(100);
            stick(0); await sleep(250);
            expect(at.armedSince).toBe(false);
            await start();
            expect([sim.armed, w.front]).toEqual([true, false]);
        } finally {
            await end();
        }
    }, 30000);
});
