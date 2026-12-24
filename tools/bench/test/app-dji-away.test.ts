// DJI's own programs keep working while the simulator is open (docs/wip/rc2-setup.md, "Version 1.1.0"): the page gives the
// controller back when the pilot has turned to something else and is not flying, and takes it again by itself. Here: when
// (devices/dji-away.ts, by its own clock) and how (the real DjiRc2Device and HidSource on a fake USB bus). The whole way, with
// the real flight, is in app-source-return.test.ts.
import { afterEach, describe, expect, it } from 'vitest';
import { AWAY_MS, DjiAway } from '../../../apps/fly/src/devices/dji-away';
import { DjiRc2Device, djiReading, onRadioLost, tellWhenLost } from '../../../apps/fly/src/devices/dji-rc2-source';
import { HidSource } from '../../../apps/fly/src/devices/hid';
import { FakeDji, FakeUsb } from './helpers/fake-dji';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const until = async (ok: () => boolean, ms = 3000): Promise<boolean> => { const t0 = Date.now(); while (!ok() && Date.now() - t0 < ms) await sleep(2); return ok(); };

describe('when the page lets go', () => {
    /** the page looks every 50 ms of its own clock */
    function page() {
        const s = { t: 0, here: true, motors: false, paused: false, calls: [] as string[], open: true };
        const d = { rest: (m: boolean) => { if (!s.open) return false; s.open = false; s.calls.push(`rest ${m} ${s.t}`); return true; }, lookAgain: (first?: number) => { s.open = true; s.calls.push(`again ${first}`); } };
        const a = new DjiAway({ motors: () => s.motors, paused: () => s.paused, here: () => s.here, clock: () => s.t, controllers: [d] });
        return { s, run: (ms: number) => { for (const end = s.t + ms; s.t < end; s.t += 50) a.look(); } };
    }
    it('motors off: a glance costs nothing; a second away lets go, once; back: looked for at once, once', () => {
        const { s, run } = page();
        run(500);
        s.here = false; run(AWAY_MS - 100);
        s.here = true; run(500);
        expect(s.calls).toEqual([]);
        s.here = false; run(5000);
        expect(s.calls).toEqual([`rest false ${900 + 500 + 500 + AWAY_MS}`]);
        s.here = true; run(1000);
        expect(s.calls.slice(1)).toEqual(['again 0']);
    });
    it('flying: never, however long; a second after the motors stopped it lets go', () => {
        const { s, run } = page();
        s.motors = true; run(500);
        s.here = false; run(120_000);
        expect(s.calls).toEqual([]);
        const landed = s.t;
        s.motors = false; run(5000);
        expect(s.calls).toHaveLength(1);
        expect(Number(s.calls[0]!.split(' ')[2]) - landed).toBeLessThanOrEqual(AWAY_MS);
        expect(s.calls[0]).toContain('rest false');
    });
    for (const how of ['the window in front of it', 'the tab hidden: the gate stops the motors by itself'] as const) it(`paused in the air, ${how}: a message read elsewhere costs nothing; longer lets go, and it is known that they ran`, () => {
        const { s, run } = page();
        s.motors = true; run(500);
        const turn = (): void => { s.here = false; run(50); s.paused = true; if (how.startsWith('the tab')) s.motors = false; };
        turn(); run(9800);
        expect(s.calls).toEqual([]);
        s.here = true; s.motors = true; run(200); s.paused = false; run(500);
        expect(s.calls).toEqual([]);
        turn(); run(10_500);
        expect(s.calls).toHaveLength(1);
        expect(s.calls[0]).toContain('rest true');
    });
    it('a controller that was not read is not woken', () => {
        const { s, run } = page();
        s.open = false; s.here = false; run(3000); s.here = true; run(500);
        expect(s.calls).toEqual([]);
    });
});

describe('how: the real source', () => {
    let done: (() => void)[] = [];
    afterEach(() => { for (const f of done) f(); done = []; });
    async function flight() {
        const usb = new FakeUsb();
        const d = new FakeDji(usb); usb.granted = [d];
        const rc = new DjiRc2Device(d as never, { hub: usb as never });
        tellWhenLost(rc);
        const told: string[] = [];
        const src = new HidSource();
        let frames = 0;
        src.onFrame = () => { frames++; };
        await src.open(rc as never);
        done.push(onRadioLost((why, _r, _d, quiet) => told.push(quiet ? `${why} quiet` : why)), () => src.close());
        expect(await until(() => frames > 5)).toBe(true);
        return { usb, d, rc, src, told, frames: () => frames };
    }
    it('let go: the channel and the device are given back, nothing opens it again, nobody hears an alarm; back: its frames at once, by the same reader', async () => {
        const f = await flight();
        expect(f.rc.rest(false)).toBe(true);
        await sleep(20);
        expect(f.d.opened).toBe(false);
        expect(f.d.calls.slice(-2)).toEqual(['release 0', 'close']);
        expect(f.rc.away).toBe('free');
        const calls = f.d.calls.length, n = f.frames();
        await sleep(2300); // longer than two looks for a lost controller
        expect(f.d.calls).toHaveLength(calls);
        expect(f.frames()).toBe(n);
        expect(f.told).toEqual([]);
        const t0 = Date.now();
        f.rc.lookAgain(0);
        expect(await until(() => f.frames() > n + 3)).toBe(true);
        expect(Date.now() - t0).toBeLessThan(400);
        expect(f.rc.away).toBeNull();
        expect(f.told).toEqual(['back quiet']);
        await sleep(2700); // no word later either
        expect([f.told, f.rc.away]).toEqual([['back quiet'], null]);
    });
    it('the pilot is back before the letting go is through: it still comes back', async () => {
        const f = await flight();
        const close = f.d.close.bind(f.d);
        f.d.close = async () => { await sleep(80); await close(); };
        f.rc.rest(false);
        f.rc.lookAgain(0);
        const n = f.frames();
        expect(await until(() => f.frames() > n + 3, 900)).toBe(true); // before the next look, 1 s later
        await sleep(300); // and the late close does not take it away again
        expect([f.told, f.rc.opened, f.d.opened]).toEqual([['back quiet'], true, true]);
    });
    it('the motors ran: the return is told', async () => {
        const f = await flight();
        f.rc.rest(true);
        f.rc.lookAgain(0);
        expect(await until(() => f.told.length > 0)).toBe(true);
        expect(f.told).toEqual(['back']);
    });
    it('a DJI program has it when he is back: said after a moment, not at once; the program closed: it goes on without an alarm', async () => {
        const f = await flight();
        f.rc.rest(false);
        await sleep(20);
        f.usb.driver = false;
        f.rc.lookAgain(0);
        await sleep(1500);
        expect(f.rc.away).toBeNull();
        expect(await until(() => f.rc.away === 'taken')).toBe(true);
        expect(f.told).toEqual([]);
        // he goes to that program again: the page stops asking
        f.rc.rest(false);
        await sleep(20);
        const calls = f.d.calls.length;
        await sleep(1300);
        expect(f.d.calls).toHaveLength(calls);
        expect(f.rc.away).toBe('free');
        f.rc.lookAgain(0);
        await sleep(300);
        f.usb.driver = true;
        const n = f.frames();
        expect(await until(() => f.frames() > n + 3)).toBe(true);
        expect([f.told, f.rc.away]).toEqual([['back quiet'], null]);
    }, 15_000);
    it('unplugged while he was away: lost like any other, and the return is told', async () => {
        const f = await flight();
        f.rc.rest(false);
        await sleep(20);
        f.usb.unplug(f.d);
        expect(f.told).toEqual([]);
        f.rc.lookAgain(0);
        expect(await until(() => f.told.length > 0, 4000)).toBe(true);
        expect([f.told, f.rc.away]).toEqual([['unplug'], null]);
        f.usb.replug(f.d, false);
        expect(await until(() => f.told.length > 1, 4000)).toBe(true);
        expect(f.told).toEqual(['unplug', 'back']);
    }, 15_000);
    it('no reader any more: not in the list, and never taken again', async () => {
        const f = await flight();
        expect(djiReading.has(f.rc)).toBe(true);
        f.rc.rest(false);
        f.src.close();
        expect(djiReading.has(f.rc)).toBe(false);
        await sleep(20);
        const calls = f.d.calls.length;
        f.rc.lookAgain(0);
        await sleep(200);
        expect(f.d.calls).toHaveLength(calls);
    });
});
