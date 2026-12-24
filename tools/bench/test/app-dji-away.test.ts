// DJI's own programs keep working while the simulator is open (docs/wip/rc2-setup.md, "Version 1.1.0"): the page gives the
// controller back when the pilot has turned to something else and is not flying, and takes it again by itself. Here: when
// (devices/dji-away.ts, by its own clock) and how (the real DjiRc2Device and HidSource on a fake USB bus). The whole way, with
// the real flight, is in app-source-return.test.ts.
import { afterEach, describe, expect, it } from 'vitest';
import { AWAY_MS, DjiAway, PEEK_EVERY_MS } from '../../../apps/fly/src/devices/dji-away';
import { DjiRc2Device, djiReading, onRadioLost, tellWhenLost } from '../../../apps/fly/src/devices/dji-rc2-source';
import { HidSource } from '../../../apps/fly/src/devices/hid';
import { FakeDji, FakeUsb } from './helpers/fake-dji';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const until = async (ok: () => boolean, ms = 3000): Promise<boolean> => { const t0 = Date.now(); while (!ok() && Date.now() - t0 < ms) await sleep(2); return ok(); };

describe('when the page lets go', () => {
    /** the page looks every 50 ms of its own clock; `still`: since when no stick moved */
    function page() {
        const s = { t: 0, here: true, seen: true, motors: false, paused: false, calls: [] as string[], open: true, still: -60_000, stick: false, looks: [] as number[], lookMs: 100 };
        const d = {
            get stillMs() { return s.open ? s.t - s.still : 0; },
            rest: (m: boolean) => { if (!s.open) return false; s.open = false; s.calls.push(`rest ${m} ${s.t}`); return true; },
            lookAgain: (first?: number) => { s.open = true; s.calls.push(`again ${first}`); },
            peek: async () => {
                s.looks.push(s.t);
                for (const end = s.t + s.lookMs; s.t < end;) await Promise.resolve();
                if (s.stick) { s.open = true; s.still = s.t; s.calls.push(`stick ${s.t}`); }
                return s.stick;
            }
        };
        const a = new DjiAway({ motors: () => s.motors, paused: () => s.paused, here: () => s.here, seen: () => s.seen, clock: () => s.t, controllers: [d] });
        const run = (ms: number): void => { for (const end = s.t + ms; s.t < end; s.t += 50) a.look(); };
        /** the same with room for the short looks, which take time */
        const live = async (ms: number, each?: () => void): Promise<void> => { for (const end = s.t + ms; s.t < end; s.t += 50) { each?.(); a.look(); for (let i = 0; i < 8; i++) await Promise.resolve(); } };
        return { s, run, live };
    }
    it('motors off: a glance costs nothing; a second away lets go, once; back: looked for at once, once', () => {
        const { s, run } = page();
        run(500);
        s.here = false; run(AWAY_MS - 100);
        s.here = true; run(500);
        expect(s.calls).toEqual([]);
        s.here = false; run(2500);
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
        s.motors = false; run(2500);
        expect(s.calls).toHaveLength(1);
        expect(Number(s.calls[0]!.split(' ')[2]) - landed).toBeLessThanOrEqual(AWAY_MS);
        expect(s.calls[0]).toContain('rest false');
    });
    for (const how of ['the window in front of it', 'the tab hidden: the gate stops the motors by itself'] as const) it(`paused in the air, ${how}: a message read elsewhere costs nothing; longer lets go, and it is known that they ran`, () => {
        const { s, run } = page();
        s.motors = true; run(500);
        const turn = (): void => { s.here = false; run(50); s.paused = true; if (how.startsWith('the tab')) { s.motors = false; s.seen = false; } };
        turn(); run(9800);
        expect(s.calls).toEqual([]);
        s.here = s.seen = true; s.motors = true; run(200); s.paused = false; run(500);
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
    it('in view without the keyboard, the sticks moving: kept, however long; still for 3 s: let go. A hidden tab does not ask the sticks', () => {
        const { s, run } = page();
        run(500);
        s.here = false;
        for (let i = 0; i < 40; i++) { s.still = s.t; run(1500); } // a minute with a stick moved every 1.5 s
        expect(s.calls).toEqual([]);
        const last = s.still;
        run(2500);
        expect(s.calls).toEqual([`rest false ${last + 3000}`]);
        const h = page();
        h.run(500);
        h.s.here = h.s.seen = false; h.s.still = h.s.t; h.run(AWAY_MS + 100);
        expect(h.s.calls).toEqual([`rest false ${500 + AWAY_MS}`]);
    });
    it('let go while in view: a short look every few seconds with at least 3 s between them; a moved stick is read on, still again it is let go again', async () => {
        const { s, live } = page();
        await live(500);
        s.here = false;
        await live(30_000);
        expect(s.looks.length).toBeGreaterThanOrEqual(8);
        const gaps = s.looks.slice(1).map((t, i) => t - s.looks[i]! - s.lookMs);
        expect(Math.min(...gaps)).toBeGreaterThanOrEqual(PEEK_EVERY_MS);
        expect(PEEK_EVERY_MS).toBeGreaterThanOrEqual(3000);
        expect(Math.max(...gaps)).toBeLessThanOrEqual(3200);
        expect(s.calls).toHaveLength(1);
        s.stick = true;
        const t0 = s.t;
        await live(3400);
        expect(s.calls).toHaveLength(2);
        expect(Number(s.calls[1]!.split(' ')[1]) - t0).toBeLessThanOrEqual(3300);
        const n = s.looks.length;
        s.stick = false;
        await live(s.still + 2900 - s.t);
        expect([s.calls.length, s.looks.length]).toEqual([2, n]); // read: no looks
        await live(400);
        expect(s.calls[2]).toContain('rest false');
    });
    it('a hidden tab is not looked at; in view again it is; the pilot back in the middle of a look: the source is told, and nothing after that', async () => {
        const { s, live } = page();
        await live(500);
        s.here = s.seen = false;
        await live(20_000);
        expect([s.calls.length, s.looks.length]).toEqual([1, 0]);
        s.seen = true;
        await live(100);
        expect(s.looks).toHaveLength(1);
        s.here = true;
        await live(5000);
        expect(s.calls.slice(1)).toEqual(['again 0']);
        expect(s.looks).toHaveLength(1);
    });
});

describe('how: the real source', () => {
    let done: (() => void)[] = [];
    afterEach(() => { for (const f of done) f(); done = []; });
    async function flight(shape: ConstructorParameters<typeof FakeDji>[1] = {}) {
        const usb = new FakeUsb();
        const d = new FakeDji(usb, shape); usb.granted = [d];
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
    /** when the device was open since now, ms */
    function holds(d: FakeDji): { spans: number[]; stop: () => number[] } {
        const spans: number[] = [];
        let since = d.opened ? performance.now() : -1;
        const t = setInterval(() => {
            if (d.opened && since < 0) since = performance.now();
            if (!d.opened && since >= 0) { spans.push(performance.now() - since); since = -1; }
        }, 1);
        return { spans, stop: () => { clearInterval(t); if (since >= 0) spans.push(performance.now() - since); return spans; } };
    }
    it('a short look, nothing moved: a few answers, then given back; the reader gets none of them and nobody hears of it', async () => {
        const f = await flight();
        f.rc.rest(false);
        await sleep(20);
        const n = f.frames(), h = holds(f.d);
        const asked: number[] = [], send = f.d.transferOut.bind(f.d);
        f.d.transferOut = (ep, b) => { asked.push(b[6]! | (b[7]! << 8)); return send(ep, b); };
        f.d.values = [1024, 1030, 1024, 1024, 1010, 1024]; // under RC2_STILL
        for (let i = 0; i < 3; i++) { expect(await f.rc.peek()).toBe(false); expect(f.d.opened).toBe(false); await sleep(20); }
        const spans = h.stop();
        expect(spans).toHaveLength(3);
        expect(Math.max(...spans)).toBeLessThan(400);
        expect([f.frames(), f.rc.away, f.told, f.rc.stillMs]).toEqual([n, 'free', [], Infinity]); // not read: nobody is at the sticks
        // the numbers of the requests go on: an answer left over from the last look is none to a new request
        expect(asked.length).toBeGreaterThan(10);
        expect(asked[0]).toBeGreaterThan(5);
        expect(asked).toEqual(asked.map((_x, i) => asked[0]! + i));
    });
    it('a stick or a dial moved meanwhile: read on by the same reader, back without a word', async () => {
        for (const i of [2, 4]) { // the throttle, the left dial
            const f = await flight();
            f.rc.rest(false);
            await sleep(20);
            const n = f.frames();
            f.d.values[i] = 1024 + 60;
            expect(await f.rc.peek()).toBe(true);
            expect(await until(() => f.frames() > n + 20)).toBe(true);
            await sleep(700); // longer than a look
            expect([f.d.opened, f.rc.away, f.told]).toEqual([true, null, ['back quiet']]);
            expect(f.rc.stillMs).toBeGreaterThan(500);
            f.d.values[i] = 1024;
            expect(await until(() => f.rc.stillMs < 100)).toBe(true);
        }
    });
    it('refused in such a look (a DJI program has it): no alarm, the next look the same; free again and a stick moved: back', async () => {
        const f = await flight();
        f.rc.rest(false);
        await sleep(20);
        f.usb.driver = false;
        f.d.values[0] = 1500;
        for (let i = 0; i < 3; i++) expect(await f.rc.peek()).toBe(false);
        await sleep(3000); // no look of its own, no word later
        expect([f.told, f.rc.away, f.d.opened, f.d.calls.filter((c) => c === 'claim 0').length]).toEqual([[], 'free', false, 4]);
        f.usb.driver = true;
        expect(await f.rc.peek()).toBe(true);
        expect(f.told).toEqual(['back quiet']);
    });
    it('a claim without an answer (no driver at all) does not hold the looks up', async () => {
        const f = await flight();
        f.rc.rest(false);
        await sleep(20);
        f.usb.driver = false; f.usb.hangs = true;
        const t0 = Date.now();
        expect(await f.rc.peek()).toBe(false);
        expect(Date.now() - t0).toBeLessThan(2000);
        f.usb.driver = true; // the late claim is given back
        await sleep(50);
        expect([f.d.opened, f.told]).toEqual([false, []]);
        f.d.values[0] = 1500;
        expect(await f.rc.peek()).toBe(true);
    }, 8000);
    it('switched off, unplugged before or during a look: no alarm, and not held longer than the look', async () => {
        const f = await flight();
        f.rc.rest(false);
        await sleep(20);
        const h = holds(f.d);
        f.d.silent = true;
        expect(await f.rc.peek()).toBe(false);
        expect(Math.max(...h.stop())).toBeLessThan(800);
        f.d.silent = false;
        const had = f.rc.replies, looking = f.rc.peek();
        expect(await until(() => f.rc.replies > had)).toBe(true); // its first answer is there, the look goes on
        expect(f.d.opened).toBe(true);
        f.usb.unplug(f.d);
        expect(await looking).toBe(false);
        expect(await f.rc.peek()).toBe(false);
        await sleep(1300);
        expect([f.told, f.rc.away]).toEqual([[], null]); // not on the bus: a stick would not bring it back
        const d = f.usb.replug(f.d, false);
        d.values[1] = 700;
        expect(await f.rc.peek()).toBe(true); // the same controller as another object
        expect(f.told).toEqual(['back quiet']);
    });
    it('the pilot is back in the middle of a look: read on; after a look without an answer it is opened again and stays open', async () => {
        const f = await flight();
        f.rc.rest(false);
        await sleep(20);
        const opens = (): number => f.d.calls.filter((c) => c === 'open').length;
        const n = opens();
        const looking = f.rc.peek();
        f.rc.lookAgain(0);
        expect(await looking).toBe(true);
        expect([opens() - n, f.told]).toEqual([1, ['back quiet']]);
        f.rc.rest(false);
        await sleep(20);
        f.d.silent = true;
        const second = f.rc.peek();
        await sleep(50);
        f.rc.lookAgain(0);
        f.d.silent = false;
        expect(await second).toBe(true);
        // a look that ended without an answer, then the return: the old opening's own wait (1.5 s) must not close the new one
        f.rc.rest(false);
        await sleep(20);
        f.d.silent = true;
        expect(await f.rc.peek()).toBe(false);
        f.d.silent = false;
        f.rc.lookAgain(0);
        const m = f.frames();
        expect(await until(() => f.frames() > m + 3, 900)).toBe(true);
        const closes = f.d.calls.filter((c) => c === 'close').length;
        await sleep(1600);
        expect(f.d.calls.filter((c) => c === 'close')).toHaveLength(closes);
        expect(f.told).toEqual(['back quiet', 'back quiet', 'back quiet']);
    }, 15_000);
    it('sticks on the second of two channels: the look asks that one', async () => {
        const f = await flight({ channels: [0, 1], answers: 1 });
        f.rc.rest(false);
        await sleep(20);
        const n = f.d.calls.length;
        f.d.values[3] = 1300;
        expect(await f.rc.peek()).toBe(true);
        expect(f.d.calls.slice(n).filter((c) => c.startsWith('claim'))).toEqual(['claim 1']);
    });
    it('the reader is gone in the middle of a look: given back', async () => {
        const f = await flight();
        f.rc.rest(false);
        await sleep(20);
        f.d.values[0] = 1500;
        const looking = f.rc.peek();
        f.src.close();
        expect(await looking).toBe(false);
        await sleep(50);
        expect([f.d.opened, f.told]).toEqual([false, []]);
    });
});
