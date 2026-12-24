// Lane connect, stage C2 (docs/wip/connect.md "The flow"): "Connect my controller" routes by itself.
//  - the routing rule (devices/usb-look.ts routeOf): a joystick part goes the HID way, DJI's stick channel the WebUSB
//    way, anything else to the report;
//  - a DJI controller with the stick channel under another product id is tried the same way and named untested;
//  - the block (ui/usb-look-block.ts pickDji): a stick channel is handed over at once (the screen opens it or shows the
//    one-time setup, app-rc2-setup.test.ts); anything else is shown and brought into view;
//  - the old helper program for those who have it (devices/helper-watch.ts): no button, it connects by itself once it
//    runs; a quiet try never runs while Chrome's question about this device's apps would come ('prompt').
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeStorage } from '../../../packages/prefs/test/helpers';
import { fakeDocument } from './helpers/fake-dom';
import type { FakeElement } from './helpers/fake-dom';

type LookMod = typeof import('../../../apps/fly/src/devices/usb-look');
type BlockMod = typeof import('../../../apps/fly/src/ui/usb-look-block');
type BridgeMod = typeof import('../../../apps/fly/src/devices/dji-rc2-bridge');
type WatchMod = typeof import('../../../apps/fly/src/devices/helper-watch');
let L: LookMod, B: BlockMod, R: BridgeMod, W: WatchMod;
const nav: { languages: string[]; language: string; usb?: unknown } = { languages: ['en'], language: 'en' };

beforeAll(async () => {
    vi.stubGlobal('location', { search: '', pathname: '/en/fly/', href: 'http://127.0.0.1/en/fly/', origin: 'http://127.0.0.1' });
    vi.stubGlobal('document', fakeDocument());
    vi.stubGlobal('navigator', nav);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('localStorage', new FakeStorage());
    L = await import('../../../apps/fly/src/devices/usb-look');
    B = await import('../../../apps/fly/src/ui/usb-look-block');
    R = await import('../../../apps/fly/src/devices/dji-rc2-bridge');
    W = await import('../../../apps/fly/src/devices/helper-watch');
});

const iface = (n: number, c: number, s = 0, p = 0) => ({ interfaceNumber: n, alternates: [{ interfaceClass: c, interfaceSubclass: s, interfaceProtocol: p }] });
const dji = (pid: number, name: string, ifs: ReturnType<typeof iface>[]) => ({ vendorId: 0x2ca3, productId: pid, productName: name, configurations: [{ configurationValue: 1, interfaces: ifs }] });
const RC2 = dji(0x1021, 'DJI RC 2', [iface(0, 0xff, 0x43, 0x01), iface(2, 0xff, 0x42, 0x01)]);
const OTHER = dji(0x1030, 'DJI RC N3', [iface(0, 0xff, 0x43, 0x01)]);
const JOY = dji(0x1021, 'DJI Virtual Joystick', [iface(0, 0x03)]);
const DRONE = dji(0x0020, 'Avata360-xyz', [iface(0, 0xe0, 0x01, 0x03), iface(1, 0x08, 0x06, 0x50)]);

/** the helper's socket: `up()` says whether the program runs now; running, it sends the sticks at rest */
class FakeSocket {
    onopen: ((e: unknown) => void) | null = null;
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onerror: ((e: unknown) => void) | null = null;
    onclose: ((e: unknown) => void) | null = null;
    constructor(up: boolean) {
        setTimeout(() => {
            if (!up) { this.onerror?.({}); return; }
            this.onopen?.({});
            this.onmessage?.({ data: JSON.stringify({ v: [1024, 1024, 1024, 1024, 1024, 1024] }) });
        }, 1);
    }
    close(): void { /* closed */ }
}

const btn = (el: FakeElement, action: string) => el.querySelector(`[data-action="${action}"]`) as unknown as { click(): void } | null;
const until = async (ok: () => boolean, ms = 2000): Promise<boolean> => {
    const t0 = Date.now();
    while (!ok() && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 5));
    return ok();
};

describe('the routing rule', () => {
    it('a joystick part: the HID way; the stick channel: WebUSB; the drone and anything else: the report', () => {
        expect(L.routeOf(L.lookAt(JOY))).toBe('hid');
        expect(L.routeOf(L.lookAt(RC2))).toBe('rc2usb');
        expect(L.routeOf(L.lookAt(OTHER))).toBe('rc2usb');
        expect(L.routeOf(L.lookAt(DRONE))).toBe('report');
    });
    it('another DJI product id with the stick channel is the same route, named as untested; the RC 2 is not', () => {
        expect(L.lookAt(OTHER)).toMatchObject({ verdict: 'rc2', untested: true });
        expect(L.lookAt(RC2)).toMatchObject({ verdict: 'rc2', untested: false });
        expect(L.lookAt(JOY).untested).toBe(false);
    });
});

describe('a controller found by itself opens the route of its saved setup (review CN-4)', () => {
    // a TX16S: on the Gamepad API by itself when plugged in, granted over WebHID earlier, its setup saved under hid:
    const TX = { vendorId: 0x1209, productId: 0x4f54, productName: 'Radiomaster TX16S Joystick' };
    const PAD = { key: 'gp:Radiomaster TX16S Joystick (Vendor: 1209 Product: 4f54):8:32:', known: false };
    const MOUSE = { vendorId: 0x046d, productId: 0xc077, productName: 'USB Mouse' };
    it('a saved HID setup beats a new gamepad wizard; a saved pad setup beats a granted HID device with none', async () => {
        const A = await import('../../../apps/fly/src/devices/auto-route');
        const hidKey = 'hid:1209:4f54:Radiomaster TX16S Joystick:19';
        expect(A.autoRoute({ pad: PAD, hid: [MOUSE, TX], saved: [hidKey] })).toEqual({ kind: 'hid', index: 1 });
        expect(A.autoRoute({ pad: PAD, hid: [TX], saved: [PAD.key] })).toEqual({ kind: 'pad' });
        expect(A.autoRoute({ pad: { ...PAD, known: true }, hid: [TX], saved: [] })).toEqual({ kind: 'pad' });
        // nothing saved: the granted HID device (its own reports) is the better way into the wizard
        expect(A.autoRoute({ pad: PAD, hid: [TX], saved: [] })).toEqual({ kind: 'hid', index: 0 });
        expect(A.autoRoute({ pad: PAD, hid: [], saved: [hidKey] })).toEqual({ kind: 'pad' });
        expect(A.autoRoute({ pad: null, hid: [], saved: [] })).toBeNull();
        // another device's saved setup with the same ids but another name is not this one's
        expect(A.autoRoute({ pad: PAD, hid: [TX], saved: ['hid:1209:4f54:Radiomaster Pocket Joystick:19', PAD.key] })).toEqual({ kind: 'pad' });
    });
});

describe('the DJI chooser hands a controller over at once', () => {
    it('the stick channel: to `open`, with what was seen; nothing is shown and no second button', async () => {
        nav.usb = { requestDevice: () => Promise.resolve(OTHER) };
        const opened: { d: unknown; id: string }[] = [];
        const blk = B.usbLookBlock(() => undefined, (d, l) => opened.push({ d, id: l.id }));
        expect(await blk.pickDji()).toBe('opening');
        expect(opened).toEqual([{ d: OTHER, id: '2CA3:1030' }]);
        const el = blk.el as unknown as FakeElement;
        expect(btn(el, 'usb-rc2-fly')).toBeNull();
        expect(el.getAttribute('open')).toBeNull();
    });
    it('anything else: shown in the details block, which opens and comes into view (review CN-5); nothing is opened', async () => {
        nav.usb = { requestDevice: () => Promise.resolve(DRONE) };
        const opened: unknown[] = [];
        const blk = B.usbLookBlock(() => undefined, (d) => opened.push(d));
        const proto = Object.getPrototypeOf(blk.el) as { scrollIntoView?: unknown };
        const seen: string[] = [];
        proto.scrollIntoView = function (this: FakeElement) { seen.push(this.getAttribute('data-testid') ?? ''); };
        try {
            expect(await blk.pickDji()).toBe('shown');
        } finally { delete proto.scrollIntoView; }
        const el = blk.el as unknown as FakeElement;
        expect(seen).toEqual(['usb-look']);
        expect(el.getAttribute('open')).toBe('');
        expect(el.querySelector('[data-testid="usb-look-verdict"]')!.getAttribute('data-verdict')).toBe('drone');
        expect(opened).toEqual([]);
    });
    it('the chooser closed, no WebUSB, and a chooser that wants a fresh press after the first one', async () => {
        nav.usb = { requestDevice: () => Promise.reject(Object.assign(new Error('none'), { name: 'NotFoundError' })) };
        expect(await B.usbLookBlock().pickDji()).toBe('none');
        nav.usb = { requestDevice: () => Promise.reject(Object.assign(new Error('press'), { name: 'SecurityError' })) };
        expect(await B.usbLookBlock().pickDji(true)).toBe('gesture');
        expect(await B.usbLookBlock().pickDji(false)).toBe('failed');
        delete nav.usb;
        expect(await B.usbLookBlock().pickDji()).toBe('noapi');
    });
    it('the block offers no program and no file: no helper section with a saved setup or without', () => {
        const el = B.usbLookBlock(() => undefined, () => undefined).el as unknown as FakeElement;
        expect(btn(el, 'usb-rc2-bridge')).toBeNull();
        expect(el.querySelector('[data-testid="usb-helper-file"]')).toBeNull();
        expect(el.textContent).not.toMatch(/bridge|python|helper/i);
    });
});

describe('the old helper program for those who have it (devices/helper-watch.ts)', () => {
    const perm = (state: string) => ({ query: async () => ({ state, addEventListener: () => undefined, removeEventListener: () => undefined }) });
    function helper(o: { up: () => boolean; state?: string }) {
        let made = 0;
        const flown: { close(): Promise<void> }[] = [];
        const permissions = o.state ? perm(o.state) : null;
        const asked: (boolean | 'may ask')[] = [];
        const w = new W.HelperWatch({ everyMs: 15, permissions, ready: (d) => flown.push(d), asking: (on) => asked.push(on), mayAsk: () => asked.push('may ask'),
            device: () => { made++; return new R.Rc2BridgeDevice({ socket: () => new FakeSocket(o.up()) as never, permissions }); } });
        return { w, flown, asked, made: () => made };
    }
    it('not running yet: tried quietly again and again, connects by itself once it runs, then stops', async () => {
        let up = false;
        const x = helper({ up: () => up });
        x.w.start();
        expect(await until(() => x.made() >= 3)).toBe(true);
        expect(x.flown).toHaveLength(0);
        up = true;
        expect(await until(() => x.flown.length === 1)).toBe(true);
        const n = x.made();
        await new Promise((r) => setTimeout(r, 60));
        expect(x.made()).toBe(n);
        await x.flown[0]!.close();
    });
    it('quiet tries only when no question can come: prompt makes no socket and says that Chrome would ask, granted connects, denied none; asked by the pilot, the question may come', async () => {
        const quiet = helper({ up: () => true, state: 'prompt' });
        expect(await quiet.w.once()).toBe(false);
        expect(quiet.made()).toBe(0);
        const granted = helper({ up: () => true, state: 'granted' });
        expect(await granted.w.once()).toBe(true);
        expect(granted.made()).toBe(1);
        await granted.flown[0]!.close();
        const denied = helper({ up: () => true, state: 'denied' });
        expect(quiet.asked).toEqual(['may ask']);
        expect(await quiet.w.once(true)).toBe(true);
        expect(quiet.asked).toEqual(['may ask', true, false]);
        await quiet.flown[0]!.close();
        expect(await denied.w.once(true)).toBe(false);
        expect(denied.made()).toBe(0);
    });
    it('the pilot asks while a quiet try is under way: his ask is not lost, the next try may bring the question', async () => {
        const x = helper({ up: () => true, state: 'prompt' });
        x.w.start(); // quiet: 'prompt', so no socket
        x.w.start(true);
        expect(await until(() => x.flown.length === 1)).toBe(true);
        expect(x.asked).toEqual(['may ask', true, false]);
        await x.flown[0]!.close();
    });
    it('stopped while a try is under way (another screen, a controller over USB): it hands nothing over', async () => {
        const x = helper({ up: () => true });
        x.w.start();
        x.w.stop();
        await new Promise((r) => setTimeout(r, 60));
        expect(x.flown).toHaveLength(0);
    });
});
