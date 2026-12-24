// The DJI RC 2 taken back while another program is in front, or after the page let go of it (docs/wip/rc2-setup.md, "Version 1.1.0"),
// under a faked clock:
//  - the push of a stick that brings the controller back starts no motors, wherever on its way it is first read; after a rest of the
//    sticks the next push does, in every mode, in a lesson and in the from-zero style;
//  - who holds the channel when a DJI program has it, when the controller is silent, gone, or has no driver, and what is said;
//  - the right one of two controllers of a kind.
import { beforeAll, describe, expect, it } from 'vitest';
import { FakeDji } from './helpers/fake-dji';
import { load, view, world } from './helpers/rc2-world';

let m: Awaited<ReturnType<typeof load>>;
beforeAll(async () => { m = await load(); });
/** every so many ms a new flight with the push begun later against the page's looks (one every 3 s and a bit) */
const PHASES = Array.from({ length: 32 }, (_x, i) => i * 100);

describe('one push brings the controller back and starts nothing; the next one starts the motors', () => {
    const ramp = (to: number, T: number) => (t: number): number => to * Math.min(1, t / T);
    /** acro's start: down to the bottom, held, let go: the spring takes the throttle to the centre, half power */
    const pull = (T: number) => (t: number): number => (t < T ? -t / T : t < T + 300 ? -1 : t < T + 400 ? -1 + (t - T - 300) / 100 : 0);
    const rows = [
        ['angle', 'throttle', 'up in 0.6 s', ramp(0.9, 600), 600],
        ['angle', 'throttle', 'up in 2 s', ramp(0.9, 2000), 2000],
        ['angle', 'pitch', 'out in 2 s', ramp(0.9, 2000), 2000],
        ['angle', 'throttle', 'up in 5 s', ramp(0.9, 5000), 5000],
        ['angle', 'pitch', 'out in 6 s', ramp(0.9, 6000), 6000],
        ['angle', 'pitch', 'out in 15 s', ramp(0.9, 15_000), 15_000],
        ['horizon', 'throttle', 'up in 1 s', ramp(0.9, 1000), 1000],
        ['acro', 'throttle', 'down in 0.5 s and let go', pull(500), 500],
        ['acro', 'throttle', 'down in 1 s and let go', pull(1000), 1000]
    ] as const;
    for (const [mode, axis, name, at, T] of rows) it(`${mode}, the ${axis} ${name}, begun at ${PHASES.length} moments between two looks`, async () => {
        const started: number[] = [];
        let back = 0;
        for (const phase of PHASES) {
            const f = await world(m, { mode });
            expect(await f.away()).toBe(true);
            await f.run(phase);
            await f.run(T + 3500, (t) => f.stick(axis, at(t)));
            if (f.told.length > 0) back++;
            if (f.at.armedSince) started.push(phase);
            f.end();
        }
        expect(started).toEqual([]);
        // a pull that is let go again may fall between two looks; a stick held out never does
        expect(back).toBeGreaterThanOrEqual(mode === 'acro' ? 8 : PHASES.length);
    }, 30_000);

    for (const [name, rest] of [['in the centre', 0], ['0.09 off it, worn', 0.09]] as const) it(`a stick let go from one side, at rest ${name}, then out to the other in 3 s: no start on its way through the centre`, async () => {
        const started: number[] = [];
        // a look on its way past the centre: every 20 ms of it (16 moments over the whole way did not see the fault they are for)
        for (const phase of Array.from({ length: 88 }, (_x, i) => 1650 + 20 * i)) {
            const f = await world(m);
            f.host.stopMotors(); // no start by this push
            f.stick('pitch', 0.8); await f.run(200);
            await f.run(400, (t) => f.stick('pitch', rest + (0.8 - rest) * (1 - (t + 5) / 400)));
            expect(await f.away()).toBe(true);
            await f.run(phase);
            await f.run(3000, (t) => f.stick('pitch', rest - (0.9 + rest) * t / 3000));
            await f.run(3500);
            expect(f.told).toEqual(['back quiet']);
            if (f.at.armedSince) started.push(phase);
            f.end();
        }
        expect(started).toEqual([]);
    }, 30_000);
    it('held out when the page let the controller go, let go, then held out the same way: read again', async () => {
        const f = await world(m, { style: 'zero' });
        f.stick('throttle', -1);
        expect(await f.away()).toBe(true);
        f.stick('throttle', 0); await f.run(4000);
        expect(f.rc.away).toBe('free');
        f.stick('throttle', -1);
        expect(await f.until(() => f.rc.away === null, 4000)).toBe(true);
        f.end();
    });

    for (const [name, o, held, on] of [
        ['angle: the throttle a little up, then on up', { mode: 'angle' }, 0.2, 0.6],
        ['a lesson: the same', { mode: 'angle', lesson: true }, 0.2, 0.6],
        ['a lesson: the throttle down, then up through the centre', { mode: 'angle', lesson: true }, -0.6, 0.6],
        ['acro: the throttle a little down, then to the bottom', { mode: 'acro' }, -0.3, -1],
        ['acro in a lesson: the throttle a little up, then on up', { mode: 'acro', lesson: true }, 0.2, 0.6]
    ] as const) it(`${name}: held until it is read, no start; rested for 0.2 s, the next push starts`, async () => {
        const f = await world(m, o);
        expect(await f.away()).toBe(true);
        f.stick('throttle', held);
        expect(await f.until(() => f.rc.away === null, 4000)).toBe(true);
        await f.run(300);
        // on its way, over the centre too, without a rest there
        await f.run(300, (t) => f.stick('throttle', held + (on - held) * Math.min(1, t / 100)));
        await f.run(1500);
        expect(f.at.armedSince).toBe(false);
        expect(f.at.top).toBeLessThan(0.3);
        // a rest too short is none
        f.stick('throttle', 0); await f.run(120);
        f.stick('throttle', on); await f.run(400);
        expect(f.at.armedSince).toBe(false);
        f.stick('throttle', 0); await f.run(260);
        f.stick('throttle', on); await f.run(400);
        expect(f.at.armedSince).toBe(true);
        f.end();
    });

    it('a lesson flown by a radio whose throttle has no spring: at the bottom it rests, a push of the other stick starts as before', async () => {
        const f = await world(m, { lesson: true, style: 'zero' });
        f.stick('throttle', -1);
        expect(await f.away()).toBe(true);
        f.stick('pitch', 0.5);
        expect(await f.until(() => f.rc.away === null, 4000)).toBe(true);
        await f.run(600);
        expect(f.at.armedSince).toBe(false);
        f.stick('pitch', 0); await f.run(260);
        f.stick('pitch', 0.5); await f.run(400);
        expect(f.at.armedSince).toBe(true);
        f.end();
    });
    it('no lesson, from zero: the arm press with the throttle at the bottom starts them after a return as before; never by a stick', async () => {
        const f = await world(m, { style: 'zero' });
        f.stick('throttle', -1);
        expect(await f.away()).toBe(true);
        view.front = true;
        expect(await f.until(() => f.rc.away === null && f.at.d.opened, 1000)).toBe(true);
        await f.run(100);
        f.stick('pitch', 0.5); await f.run(400); f.stick('pitch', 0); await f.run(100);
        expect(f.at.armedSince).toBe(false);
        f.controls.toggleArm();
        await f.run(300);
        expect(f.at.armedSince).toBe(true);
        f.end();
    });
});

describe('who holds the channel, and what is said', () => {
    it('refused after his return, then he goes to the DJI program again with the page in view: a look every 3 s, no more; hidden: none', async () => {
        for (const seen of [true, false]) {
            const f = await world(m);
            expect(await f.away()).toBe(true);
            f.usb.driver = false;
            view.front = true;
            await f.run(4000);
            expect(f.rc.away).toBe('taken');
            view.front = false; view.seen = seen;
            await f.run(3000);
            const n = f.claims();
            await f.run(30_000);
            expect(f.claims() - n).toBeGreaterThanOrEqual(seen ? 8 : 0);
            expect(f.claims() - n).toBeLessThanOrEqual(seen ? 10 : 0);
            expect([f.rc.away, f.told]).toEqual(['free', []]);
            f.end();
        }
    });
    it('plugged in again with another program in front, still starting up: the channel is free most of the time, 3 s at a stretch', async () => {
        const f = await world(m);
        await f.run(300);
        f.usb.unplug(f.at.d);
        await f.run(1500);
        view.front = false;
        await f.run(2000);
        f.at.d = f.usb.replug(f.at.d);
        f.at.d.silent = true;
        let open = 0, gap = 0;
        const gaps: number[] = [];
        await f.run(20_000, () => { if (f.at.d.opened) { open += 5; if (gap) gaps.push(gap); gap = 0; } else gap += 5; });
        expect(open).toBeLessThan(20_000 * 0.2);
        expect(Math.min(...gaps.slice(1))).toBeGreaterThanOrEqual(2900);
        // it answers now: he is told that a stick brings it back, and it does
        f.at.d.silent = false;
        await f.run(3500);
        expect([f.at.d.opened, f.rc.away, f.controls.view().away]).toEqual([false, 'free', 'free']);
        f.stick('pitch', 0.7);
        expect(await f.until(() => f.told.includes('back'), 3500)).toBe(true);
        f.end();
    });
    it('"taken", then the controller is unplugged: lost like any other; gone for a second only (Windows changes the driver): nothing is said', async () => {
        const f = await world(m);
        expect(await f.away()).toBe(true);
        f.usb.driver = false;
        view.front = true;
        await f.run(4000);
        expect(f.rc.away).toBe('taken');
        f.usb.unplug(f.at.d);
        await f.run(1200);
        f.at.d = f.usb.replug(f.at.d);
        await f.run(6000);
        expect([f.rc.away, f.told]).toEqual(['taken', []]);
        f.usb.unplug(f.at.d);
        await f.run(5000);
        expect([f.rc.away, f.told]).toEqual([null, ['unplug']]);
        f.usb.driver = true;
        f.at.d = f.usb.replug(f.at.d);
        await f.run(1500);
        expect(f.told).toEqual(['unplug', 'back']);
        f.end();
    });
    it('a claim without an answer when he is back (no driver for the moment): no alarm, the word about another program; the driver comes: back', async () => {
        const f = await world(m);
        expect(await f.away()).toBe(true);
        f.usb.driver = false; f.usb.hangs = true;
        view.front = true;
        await f.run(6000);
        expect([f.rc.away, f.told]).toEqual(['taken', []]);
        f.usb.driver = true;
        await f.run(1500);
        expect([f.rc.away, f.told, f.at.d.opened]).toEqual([null, ['back quiet'], true]);
        f.end();
    });
    it('switched off when he is back: said after 2.5 s, as before', async () => {
        const f = await world(m);
        expect(await f.away()).toBe(true);
        f.at.d.silent = true;
        view.front = true;
        await f.run(2000);
        expect(f.told).toEqual([]);
        await f.run(1500);
        expect([f.rc.away, f.told]).toEqual([null, ['unplug']]);
        f.end();
    });
    it('a claim refused after it was given up: the device is not left open', async () => {
        const f = await world(m);
        expect(await f.away()).toBe(true);
        f.usb.driver = false; f.usb.hangs = true;
        expect(await f.until(() => f.at.d.hanging !== null, 4000)).toBe(true);
        await f.run(2000);
        f.usb.hangs = false;
        f.at.d.hanging!.rej(Object.assign(new Error('Unable to claim interface.'), { name: 'NetworkError' }));
        await f.run(20);
        let open = 0;
        await f.run(10_000, () => { if (f.at.d.opened) open += 5; });
        expect(open).toBeLessThan(100);
        f.end();
    });
    it('unplugged in view behind another window: the card does not promise that a stick brings it back', async () => {
        const f = await world(m);
        expect(await f.away()).toBe(true);
        f.usb.unplug(f.at.d);
        await f.run(3500);
        expect([f.controls.view().away, f.told]).toEqual([null, []]);
        f.at.d = f.usb.replug(f.at.d);
        await f.run(3500);
        expect(f.controls.view().away).toBe('free');
        f.end();
    });
});

describe('two controllers of the same kind', () => {
    it('the one he flew is read again, after another window and after a replug', async () => {
        const f = await world(m, { shape: { serial: 'B' } });
        const other = new FakeDji(f.usb, { serial: 'A' });
        f.usb.granted = [other, f.at.d];
        await f.away();
        view.front = true;
        await f.run(1000);
        expect([f.rc.usb === (f.at.d as never), f.at.d.opened, other.calls]).toEqual([true, true, []]);
        // both leave the bus (a hub), and come as new objects, the other one first
        f.usb.unplug(f.at.d); f.usb.unplug(other);
        await f.run(1500);
        const again = f.usb.replug(other);
        f.at.d = f.usb.replug(f.at.d);
        await f.run(1500);
        expect([f.rc.usb === (f.at.d as never), again.calls]).toEqual([true, []]);
        f.end();
    });
});
