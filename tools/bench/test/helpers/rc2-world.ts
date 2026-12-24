// A DJI RC 2 on a fake bus, flown by the real InputHost, Controls, pilots, flight model, DjiRc2Device and DjiAway under a faked
// clock, so that minutes of a flight and every phase of the page's looks run in seconds. After the rig of the independent review
// of version 1.1.0 (2026-12-24).
import { vi } from 'vitest';
import { S as SIM, Sim } from '../../../../packages/sim-core/src';
import { knownProfile, recognise, seenFromHid } from '../../../../packages/input/src';
import type { Profile } from '../../../../packages/input/src';
import { RC2_HID_COLLECTIONS } from '../../../../packages/input/src/dji-duml';
import { FakeStorage } from '../../../../packages/prefs/test/helpers';
import { FakeDji, FakeUsb } from './fake-dji';
import { FloorWorld, params } from '../game-loop';

/** the page: its window in front, the page in view */
export const view = { front: true, seen: true };
const doc = { cookie: '', documentElement: { lang: '' }, get visibilityState() { return view.seen ? 'visible' : 'hidden'; }, hasFocus: () => view.front, addEventListener: () => undefined, querySelector: () => null };

export async function load() {
    vi.stubGlobal('location', { search: '', pathname: '/fly/', href: 'http://127.0.0.1/fly/', origin: 'http://127.0.0.1' });
    vi.stubGlobal('document', doc);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('localStorage', new FakeStorage());
    vi.stubGlobal('addEventListener', () => undefined);
    vi.stubGlobal('removeEventListener', () => undefined);
    vi.stubGlobal('navigator', { languages: ['en'], language: 'en', userAgent: '', getGamepads: () => [] });
    vi.stubGlobal('window', { setInterval: (f: () => void, ms: number) => setInterval(f, ms), clearInterval: (t: never) => clearInterval(t) });
    const C = await import('../../../../apps/fly/src/controls');
    const I = await import('../../../../apps/fly/src/app/input');
    const D = await import('../../../../apps/fly/src/devices/dji-rc2-source');
    const H = await import('../../../../apps/fly/src/devices/hid');
    const A = await import('../../../../apps/fly/src/play/centre-pilot');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'] });
    return { C, I, D, H, A };
}
type Mods = Awaited<ReturnType<typeof load>>;
const RC2 = (): Profile => knownProfile(recognise(seenFromHid({ vendorId: 0x2ca3, productId: 0x1021, productName: 'DJI RC 2', collections: RC2_HID_COLLECTIONS as never }))!, 'hid:2ca3:1021:DJI RC 2:12:d', 'DJI RC 2')!;
const AXIS = { roll: 0, pitch: 1, throttle: 2, yaw: 3 } as const;

export interface WorldOptions { mode?: 'angle' | 'horizon' | 'acro'; lesson?: boolean; style?: 'centred' | 'zero'; shape?: ConstructorParameters<typeof FakeDji>[1] }

export async function world(m: Mods, o: WorldOptions = {}) {
    const mode = o.mode ?? 'angle';
    view.front = view.seen = true;
    const usb = new FakeUsb();
    const at = { d: new FakeDji(usb, o.shape), armedSince: false, top: 0 };
    usb.granted = [at.d];
    const rc = new m.D.DjiRc2Device(at.d as never, { hub: usb as never });
    m.D.tellWhenLost(rc);
    const opening = rc.open();
    await vi.advanceTimersByTimeAsync(50);
    await opening;
    const hid = new m.H.HidSource();
    await hid.open(rc as never);
    const sim = new Sim(params('pavo20pro-3s', { crashOn: false }), new FloorWorld());
    sim.reset(0, 0.05, 0, 0, { soc: 1 });
    const session = { sim, paused: false, collision: null, input: (ch: ArrayLike<number>) => sim.setChannels(Float32Array.from(ch)), beforeStep: null };
    const controls = new m.C.Controls(session as never);
    const host = new m.I.InputHost({ controls, prefs: { get: () => undefined }, session } as never);
    host.use({ kind: 'hid', profile: RC2(), hid }, false);
    controls.setMode(mode);
    host.setThrottleStyle(o.style ?? 'centred');
    if (o.lesson) host.setLesson(m.A.centreAssists(mode, 'normal'));
    let last = performance.now();
    setInterval(() => {
        const now = performance.now();
        if (view.seen) controls.tick(now);
        if (session.paused) { last = now; return; }
        for (; last + 1 <= now; last++) { sim.step(); if (sim.armed) at.armedSince = true; }
        at.top = Math.max(at.top, sim.s[SIM.py]);
    }, 16);
    const told: string[] = [];
    const off = m.D.onRadioLost((why, _r, d, quiet) => { if (d === rc) told.push(quiet ? `${why} quiet` : why); });
    /** a stick out of its centre, -1..1 */
    const stick = (a: keyof typeof AXIS, v: number): void => { at.d.values[AXIS[a]] = Math.round(1024 + v * 660); };
    const run = async (ms: number, each?: (t: number) => void, dt = 5): Promise<void> => { for (let t = 0; t < ms; t += dt) { each?.(t); await vi.advanceTimersByTimeAsync(dt); } };
    const until = async (ok: () => boolean, ms: number): Promise<boolean> => { for (let t = 0; !ok() && t < ms; t += 5) await vi.advanceTimersByTimeAsync(5); return ok(); };
    /** another program comes to the front, the page stays in view, and the page lets the controller go */
    const away = async (): Promise<boolean> => {
        await run(300);
        view.front = false;
        const gone = await until(() => !at.d.opened && rc.away === 'free', 5000);
        at.armedSince = false; at.top = 0;
        return gone;
    };
    const claims = (): number => at.d.calls.filter((c) => c.startsWith('claim')).length;
    const end = (): void => { off(); hid.close(); vi.clearAllTimers(); };
    return { usb, at, rc, hid, sim, session, controls, host, told, stick, run, until, away, claims, end };
}
