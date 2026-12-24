// The DJI RC 2 as a recognised controller (docs/wip/rc2-setup.md): its entry in known-devices.ts against the owner's
// recorded session of 2026-11-13, so that no pilot has to run the wizard for it.
//  - matched on DJI's vendor id, the product id and the name its source gives, six axes and no buttons; never the RC 3
//    (the same USB id), never on the Gamepad API;
//  - the known sticks are the ones the wizard measured with the owner's hands: the same channels, nothing reversed;
//  - his pushes, second by second as the wizard asked for them, come out in the asked direction through the known setup;
//  - the throttle rests in the centre: the centred style, no arm switch; a setup saved before gets no offer.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { knownOffer, knownProfile, mapFrame, profileStyle, recognise, seenFromGamepad, seenFromHid } from '../src';
import { CalibrationWizard } from '../src/calib';
import type { Profile } from '../src';
import { RC2_HID_COLLECTIONS } from '../src/dji-duml';

const FIX = fileURLToPath(new URL('./fixtures/dji-rc2/owner-session-2026-11-13.jsonl', import.meta.url));
const ROWS: { t: number; v: number[] }[] = readFileSync(FIX, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
const norm = (raw: number): number => (raw - 1024) / 660;
const KEY = 'hid:2ca3:1021:DJI RC 2:12:d';
const RC2 = { vendorId: 0x2ca3, productId: 0x1021, productName: 'DJI RC 2', collections: RC2_HID_COLLECTIONS as never };

const match = recognise(seenFromHid(RC2));
const known = (): Profile => knownProfile(match!, KEY, 'DJI RC 2')!;
const frame = (v: number[]) => ({ t: 0, axes: Float32Array.from(v.map(norm)), buttons: 0 });

/** the wizard over the record, as owner-rc2-session.test.ts runs it */
function wizard(): Profile {
    const w = new CalibrationWizard(KEY, 'DJI RC 2');
    w.auto = true;
    w.start(1000);
    for (const r of ROWS) if (w.feed({ t: 1000 + r.t, axes: Float32Array.from(r.v.map(norm)), buttons: 0 }).id === 'check') break;
    return w.state.profile!;
}

describe('the DJI RC 2 is recognised', () => {
    it('by its ids, its name, six axes and no buttons', () => {
        expect(match?.device.id).toBe('dji-rc-2');
        expect(match?.device.name).toBe('DJI RC 2');
    });
    it('control: another name, another product, fewer axes or the Gamepad API is not it; the RC 3 with the same id stays the RC 3', () => {
        const id = (d: unknown): string | undefined => recognise(seenFromHid(d as never))?.device.id;
        expect(id({ ...RC2, productName: 'DJI Virtual Joystick' })).not.toBe('dji-rc-2');
        expect(id({ ...RC2, productName: undefined })).not.toBe('dji-rc-2');
        expect(id({ ...RC2, productId: 0x1020 })).toBeUndefined();
        expect(id({ ...RC2, collections: [] })).not.toBe('dji-rc-2');
        const pad = (axes: number, buttons: number) => recognise(seenFromGamepad({ id: 'DJI RC 2 (Vendor: 2ca3 Product: 1021)', axes: { length: axes }, buttons: { length: buttons } }))?.device.id;
        expect(pad(6, 0)).toBeUndefined();
        expect(pad(5, 24)).toBe('dji-virtual-joystick');
    });
});

describe('its sticks, proven on the owner\'s record', () => {
    const w = wizard();
    it('the same channel and direction for every stick as the wizard measured with his hands', () => {
        const p = known();
        for (const fn of ['roll', 'pitch', 'throttle', 'yaw'] as const) {
            expect([fn, p.axes[fn].index, p.axes[fn].invert]).toEqual([fn, w.axes[fn].index, w.axes[fn].invert]);
        }
    });
    it('each push he was asked for comes out in that direction: throttle down and up, yaw right, pitch forward, roll right', () => {
        const p = known();
        // the seconds of the record in which the wizard asked for the move (owner-rc2-session.test.ts walks the same record)
        const moves: [string, number, number, 0 | 1 | 2 | 3, 1 | -1][] = [
            ['throttle down', 13, 14.4, 2, -1], ['throttle up', 16, 17.4, 2, 1],
            ['yaw right', 23, 24.4, 3, 1], ['pitch forward', 27, 28.4, 1, 1], ['roll right', 30, 31.4, 0, 1]
        ];
        const out = new Float32Array(8);
        for (const [what, from, to, ch, sign] of moves) {
            let top = 0;
            for (const r of ROWS) {
                if (r.t < from * 1000 || r.t > to * 1000) continue;
                mapFrame(p, frame(r.v), out);
                if (out[ch] * sign > top) top = out[ch] * sign;
            }
            expect([what, top > 0.95]).toEqual([what, true]);
        }
    });
    it('at rest: sticks 0, the throttle in its middle; the centred style, no switch asked for', () => {
        const p = known();
        const out = mapFrame(p, frame([1024, 1024, 1024, 1024, 1024, 1024]), new Float32Array(8));
        expect(Array.from(out.slice(0, 4), (v) => Math.abs(v))).toEqual([0, 0, 0, 0]);
        expect(profileStyle(p, null)).toEqual({ style: 'centred', why: 'table' });
        expect(p.arm.kind).toBe('key');
        expect(p.angleMode).toBeNull();
        expect(p.channels).toHaveLength(6);
        expect(p.known).toBe('dji-rc-2');
    });
    it('a setup saved before it was known flies on with no question; control: without the mark the offer would come', () => {
        const saved: Profile = { ...w, deviceKey: KEY };
        expect(knownOffer(saved, match)).toBeNull();
        const asking = { ...match!, device: { ...match!.device, keepSaved: undefined } };
        expect(knownOffer(saved, asking)?.known).toBe('dji-rc-2');
    });
});
