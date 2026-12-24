// The one-time setup of a DJI controller and the way it connects (docs/wip/rc2-setup.md). A fake navigator.usb whose
// claim is refused until "the driver" is there, as on Windows before the setup program ran.
//  - DjiWatch (devices/dji-connect.ts): the refused controller is taken again by itself, as the same USBDevice object
//    and as a new one; a USB device that comes and the window's focus make it look at once; silent, then switched on;
//    no chooser is ever opened by it; the steps say how far it got;
//  - a controller with two stick channels: each is tried; one that answers in another layout says so and what it sent,
//    without a serial number; product 0020 (drones, goggles) is never opened;
//  - the Controls screen as the pilot lives it: one press on the DJI button, one pick, the setup screen, the driver
//    comes, the check screen of the DJI RC 2 with Fly, no wizard and no second press; Linux and other systems;
//    a granted controller with no saved setup needs no press at all;
//  - in flight: unplugged and plugged in again, the frames go on by themselves.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Profile } from '../../../packages/input/src';
import { FakeStorage } from '../../../packages/prefs/test/helpers';
import { FakeElement, fakeDocument } from './helpers/fake-dom';
import { FakeDji, FakeUsb } from './helpers/fake-dji';

type SourceMod = typeof import('../../../apps/fly/src/devices/dji-rc2-source');
type ConnectMod = typeof import('../../../apps/fly/src/devices/dji-connect');
type SetupMod = typeof import('../../../apps/fly/src/devices/rc-setup');
type PanelMod = typeof import('../../../apps/fly/src/ui/rc-setup-panel');
type LookMod = typeof import('../../../apps/fly/src/devices/usb-look');
type RadioMod = typeof import('../../../apps/fly/src/ui/radio');
type HidMod = typeof import('../../../apps/fly/src/devices/hid');
let S: SourceMod, K: ConnectMod, U: SetupMod, P: PanelMod, L: LookMod, V: RadioMod, H: HidMod;

const nav: Record<string, unknown> = { languages: ['en'], language: 'en', userAgentData: { platform: 'Windows' }, platform: 'Win32', userAgent: 'Windows NT 10.0' };
/** the window's listeners (focus, keydown) */
const win = new EventTarget();

beforeAll(async () => {
    vi.stubGlobal('location', { search: '', pathname: '/en/fly/', href: 'http://127.0.0.1/en/fly/', origin: 'http://127.0.0.1' });
    vi.stubGlobal('document', Object.assign(fakeDocument(), { addEventListener: () => undefined }));
    vi.stubGlobal('navigator', nav);
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
    vi.stubGlobal('localStorage', new FakeStorage());
    vi.stubGlobal('addEventListener', win.addEventListener.bind(win));
    vi.stubGlobal('removeEventListener', win.removeEventListener.bind(win));
    vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => setTimeout(() => f(performance.now()), 16) as unknown as number);
    vi.stubGlobal('cancelAnimationFrame', (n: number) => clearTimeout(n));
    vi.stubGlobal('Element', FakeElement);
    vi.stubGlobal('HTMLElement', FakeElement);
    vi.stubGlobal('window', globalThis);
    S = await import('../../../apps/fly/src/devices/dji-rc2-source');
    K = await import('../../../apps/fly/src/devices/dji-connect');
    U = await import('../../../apps/fly/src/devices/rc-setup');
    P = await import('../../../apps/fly/src/ui/rc-setup-panel');
    L = await import('../../../apps/fly/src/devices/usb-look');
    V = await import('../../../apps/fly/src/ui/radio');
    H = await import('../../../apps/fly/src/devices/hid');
    // what the check screen reads of its own elements beyond the fake DOM's part
    const kids = (e: FakeElement): FakeElement[] => e.children.filter((c): c is FakeElement => c instanceof FakeElement);
    Object.defineProperties(FakeElement.prototype, {
        clientWidth: { value: 1200, writable: true, configurable: true },
        firstElementChild: { get(this: FakeElement) { return kids(this)[0] ?? null; }, configurable: true },
        lastElementChild: { get(this: FakeElement) { return kids(this).at(-1) ?? null; }, configurable: true },
        parentElement: { get(this: FakeElement) { return this.parentNode; }, configurable: true }
    });
});

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const until = async (ok: () => boolean, ms = 4000): Promise<boolean> => { const t0 = Date.now(); while (!ok() && Date.now() - t0 < ms) await sleep(5); return ok(); };
/** a browser in which the RC 2 has flown: its setup is saved, and it was the last input */
async function flewHere(): Promise<void> {
    const C = await import('../../../apps/fly/src/controls');
    const box = { items: {} as Record<string, unknown>, last: null as unknown };
    C.useStore(() => ({ collection: () => box, updateCollection: (_n: string, f: (d: typeof box) => void) => f(box), get: () => undefined }) as never);
    const key = 'hid:2ca3:1021:DJI RC 2:12:d';
    const axis = (index: number) => ({ index, invert: false, center: 0, min: -1, max: 1 });
    C.saveProfile({ version: 1, deviceKey: key, deviceName: 'DJI RC 2', deadband: 0, created: '2026-12-24T00:00:00.000Z', mode: 2, wizard: 2, axes: { roll: axis(0), pitch: axis(1), throttle: axis(2), yaw: axis(3) }, arm: { kind: 'key' }, angleMode: null } as never);
    C.saveLastInput({ kind: 'hid', key });
}
const focusWindow = (): void => { win.dispatchEvent(new Event('focus')); };

function watch(usb: FakeUsb, device: FakeDji, o: { everyMs?: number; claimMs?: number } = {}) {
    const states: string[] = [];
    const ready: InstanceType<SourceMod['DjiRc2Device']>[] = [];
    const steps = new K.DjiSteps();
    const w = new K.DjiWatch({
        device: device as never, steps, hub: usb as never, everyMs: o.everyMs ?? 5, claimMs: o.claimMs,
        say: (s, e) => { const x = e ? `${s} ${e}` : s; if (states[states.length - 1] !== x) states.push(x); },
        ready: (d) => ready.push(d),
        // the controller's first answer is waited for 1.5 s; here a tenth of it
        make: (d, hub) => new S.DjiRc2Device(d, { hub: hub as never, wait: (ms) => sleep(ms / 10) })
    });
    w.now();
    return { w, states, ready, steps };
}

describe('the watch: a refused controller is taken again by itself', () => {
    it('the same USBDevice object: refused until the driver is there, then open; no chooser', async () => {
        const usb = new FakeUsb(); usb.driver = false;
        const d = new FakeDji(usb); usb.granted = [d];
        const { states, ready, steps } = watch(usb, d);
        expect(await until(() => d.calls.filter((c) => c === 'claim 0').length >= 4)).toBe(true);
        expect(ready).toHaveLength(0);
        expect(states).toEqual(['refused NetworkError']);
        usb.driver = true;
        expect(await until(() => ready.length === 1)).toBe(true);
        expect(ready[0].usb).toBe(d);
        expect(usb.asked).toEqual([]);
        const [line] = steps.lines();
        expect(line).toMatch(/^Steps: claim refused \(NetworkError\) \d+\.\d s x\d+, channel open \d+\.\d s, first sticks \d+\.\d s$/);
        const claims = d.calls.filter((c) => c.startsWith('claim')).length;
        await sleep(60);
        expect(d.calls.filter((c) => c.startsWith('claim')).length).toBe(claims); // open: the watch has ended
        expect(usb.listening('connect')).toBe(0);
        await ready[0].close();
    });
    it('a new USBDevice object after the driver change: the new one is opened, the old one is not touched again', async () => {
        const usb = new FakeUsb(); usb.driver = false;
        const old = new FakeDji(usb); usb.granted = [old];
        const { ready, states } = watch(usb, old);
        expect(await until(() => old.calls.length > 3)).toBe(true);
        usb.unplug(old);
        expect(await until(() => states.includes('absent'))).toBe(true);
        usb.driver = true;
        const n = usb.replug(old, false);
        expect(await until(() => ready.length === 1)).toBe(true);
        expect(ready[0].usb).toBe(n);
        await ready[0].close();
    });
    it('a claim without an answer (Chrome on Windows, no driver at all): counts as refused after a moment, is kept, and opens when the driver comes', async () => {
        const usb = new FakeUsb(); usb.driver = false; usb.hangs = true;
        const d = new FakeDji(usb); usb.granted = [d];
        const { states, ready, steps } = watch(usb, d, { claimMs: 20 });
        expect(await until(() => states.length === 1, 1000)).toBe(true);
        expect(states).toEqual(['refused NoAnswer']);
        await sleep(60);
        expect(d.calls.filter((c) => c === 'claim 0')).toHaveLength(1); // the same claim is waited for
        expect(ready).toHaveLength(0);
        usb.driver = true;
        expect(await until(() => ready.length === 1)).toBe(true);
        expect(steps.lines()[0]).toMatch(/^Steps: claim without an answer \d+\.\d s x\d+, channel open \d+\.\d s, first sticks \d+\.\d s$/);
        await ready[0].close();
    });
    it('a claim without an answer and the controller comes as a new object: the new one is opened, even if the old claim never ends', async () => {
        const usb = new FakeUsb(); usb.driver = false; usb.hangs = true;
        const old = new FakeDji(usb); usb.granted = [old];
        const { states, ready } = watch(usb, old, { claimMs: 20 });
        expect(await until(() => states.length === 1, 1000)).toBe(true);
        usb.unplug(old, false);
        expect(await until(() => states.includes('absent'), 1000)).toBe(true);
        usb.driver = true;
        const n = usb.replug(old);
        expect(await until(() => ready.length === 1)).toBe(true);
        expect(ready[0].usb).toBe(n);
        await ready[0].close();
    });
    it('left while the claim has no answer, then tried again: the late claim is given back and the new watch opens it', async () => {
        const usb = new FakeUsb(); usb.driver = false; usb.hangs = true;
        const d = new FakeDji(usb); usb.granted = [d];
        const first = watch(usb, d, { claimMs: 20 });
        expect(await until(() => first.states.length === 1, 1000)).toBe(true);
        first.w.stop();
        const second = watch(usb, d, { claimMs: 20 });
        expect(await until(() => second.states.length === 1, 1000)).toBe(true);
        expect(second.states[0]).toBe('refused InvalidStateError');
        usb.driver = true;
        expect(await until(() => second.ready.length === 1)).toBe(true);
        expect(first.ready).toHaveLength(0);
        await second.ready[0].close();
    });
    it('let go while it waits for the first sticks: the next owner of the device keeps it', async () => {
        const usb = new FakeUsb();
        const d = new FakeDji(usb); usb.granted = [d]; d.silent = true;
        const first = new S.DjiRc2Device(d as never, { hub: usb as never, wait: (ms) => sleep(ms / 10) }); // gives up after 150 ms
        const gaveUp = first.open().catch(() => undefined);
        await sleep(40);
        await first.close();
        d.silent = false;
        const second = new S.DjiRc2Device(d as never, { hub: usb as never });
        await second.open();
        const closed = d.calls.filter((c) => c === 'close').length;
        await gaveUp;
        await sleep(100);
        expect(d.calls.filter((c) => c === 'close')).toHaveLength(closed);
        expect(d.opened).toBe(true);
        await second.close();
    });
    it('a USB device that comes and the window\'s focus: looked at once, not at the next second', async () => {
        for (const how of ['connect', 'focus'] as const) {
            const usb = new FakeUsb(); usb.driver = false;
            const d = new FakeDji(usb); usb.granted = [d];
            const { ready, w, states } = watch(usb, d, { everyMs: 60_000 });
            expect(await until(() => states.length === 1)).toBe(true);
            await sleep(20);
            usb.driver = true;
            await sleep(40);
            expect(ready).toHaveLength(0); // control: without the event nothing happens for a minute
            if (how === 'connect') usb.emit('connect', d); else focusWindow();
            expect(await until(() => ready.length === 1, 1000), how).toBe(true);
            await ready[0].close();
            w.stop();
        }
    });
    it('the driver is there but the controller is off: silent, the watch goes on, and it opens once it is switched on', async () => {
        const usb = new FakeUsb();
        const d = new FakeDji(usb); d.silent = true; usb.granted = [d];
        const { ready, states, steps } = watch(usb, d);
        expect(await until(() => states.includes('silent'))).toBe(true);
        expect(states).toEqual(['opening', 'silent']);
        expect(steps.last).toBe('no sticks');
        d.silent = false;
        expect(await until(() => ready.length === 1)).toBe(true);
        await ready[0].close();
    });
    it('a busy page reads the answers too late: still "opening", never "switch it on"; it opens once the page is quick again', async () => {
        const usb = new FakeUsb();
        const d = new FakeDji(usb); d.delayMs = 120; usb.granted = [d]; // answers older than 100 ms are not flown
        const steps = new K.DjiSteps();
        const states: string[] = [];
        const ready: InstanceType<SourceMod['DjiRc2Device']>[] = [];
        const w = new K.DjiWatch({ device: d as never, steps, hub: usb as never, everyMs: 5, say: (x) => states.push(x), ready: (r) => ready.push(r),
            make: (x, hub) => new S.DjiRc2Device(x, { hub: hub as never, wait: (ms) => sleep(ms >= 1000 ? ms / 4 : ms) }) });
        w.now();
        expect(await until(() => steps.last === 'answers come too late')).toBe(true);
        expect(new Set(states)).toEqual(new Set(['opening']));
        d.delayMs = 0;
        expect(await until(() => ready.length === 1)).toBe(true);
        await ready[0].close();
    });
    it('stopped (another screen): nothing is opened any more and the channel is given back', async () => {
        const usb = new FakeUsb(); usb.driver = false;
        const d = new FakeDji(usb); usb.granted = [d];
        const { w, ready } = watch(usb, d);
        expect(await until(() => d.calls.length > 3)).toBe(true);
        w.stop();
        await sleep(20);
        const n = d.calls.length;
        usb.driver = true;
        usb.emit('connect', d);
        focusWindow();
        await sleep(40);
        expect(d.calls.length).toBe(n);
        expect(ready).toHaveLength(0);
        expect(d.opened).toBe(false);
    });
});

describe('controllers with two stick channels (reports R-20261206-0001, R-20261209-0001)', () => {
    const open = async (shape: ConstructorParameters<typeof FakeDji>[1]) => {
        const usb = new FakeUsb();
        const d = new FakeDji(usb, shape);
        const rc = new S.DjiRc2Device(d as never, { hub: usb as never, wait: (ms) => sleep(ms / 10) });
        const err = await rc.open().then(() => null, (e: unknown) => e as { why: string });
        return { d, rc, err };
    };
    it('the sticks on the second channel: the first is given back and the second is read; control: a lone silent channel is silent', async () => {
        const { d, rc, err } = await open({ productId: 0x1020, productName: 'C5', channels: [3, 5], answers: 5 });
        expect(err).toBeNull();
        expect(d.calls.filter((c) => c !== 'open' && c !== 'close')).toEqual(['claim 3', 'release 3', 'claim 5']);
        expect(rc.replies).toBeGreaterThan(0);
        await rc.close();
        const alone = await open({ channels: [3], answers: 5 });
        expect(alone.err?.why).toBe('silent');
        expect(alone.d.opened).toBe(false);
    });
    it('another layout: "differs", with what it sent in hex and no serial number; the watch says so and asks five times as rarely', async () => {
        const { rc, err } = await open({ productId: 0x1020, productName: 'C5', layout: 'other' });
        expect(err?.why).toBe('differs');
        expect(rc.heard).toHaveLength(1);
        expect(rc.heard[0]).toMatch(/06\.01 21 bytes: 00 07 09 \[16 letters\] 01 02$/);
        const usb = new FakeUsb();
        const d = new FakeDji(usb, { productId: 0x1020, productName: 'C5_SN:1ZNBJ5E00C123456', layout: 'other' }); usb.granted = [d];
        const { states, steps, w } = watch(usb, d);
        expect(await until(() => states.includes('differs'))).toBe(true);
        const text = L.reportText(L.lookAt(d as never), (k, p) => `${k} ${p?.name ?? ''}`, steps.lines());
        expect(text).toContain('answers in another layout');
        expect(text).toContain('Answer: ');
        expect(text).not.toContain('1ZNBJ5E00C');
        expect(steps.last).toBe('answers in another layout');
        w.stop();
    });
    it('an answer of another kind only while it starts up: the watch looks on, and its sticks are taken', async () => {
        const usb = new FakeUsb();
        const d = new FakeDji(usb, { layout: 'other' }); usb.granted = [d];
        const { states, ready, steps } = watch(usb, d);
        expect(await until(() => states.includes('differs'))).toBe(true);
        await sleep(400);
        expect(states).toEqual(['opening', 'differs']); // the looks in between say nothing new
        expect(steps.lines()[0]).toMatch(/channel open [\d.]+ s, answers in another layout [\d.]+ s x\d+$/);
        (d.shape as { layout?: string }).layout = 'ours';
        expect(await until(() => ready.length === 1)).toBe(true); // no USB event, no focus
        await ready[0].close();
    });
    it('a drone or goggles (product 0020) are never opened, even with such a channel', () => {
        const usb = new FakeUsb();
        expect(S.hasStickChannel(new FakeDji(usb, { productId: 0x0020, productName: 'Avata360-xyz' }) as never)).toBe(false);
        expect(S.hasStickChannel(new FakeDji(usb) as never)).toBe(true);
    });
});

describe('the Controls screen as the pilot lives it', () => {
    let screen: InstanceType<RadioMod['RadioScreen']> | null = null;
    let root: FakeElement;
    beforeEach(() => { nav.userAgentData = { platform: 'Windows' }; root = new FakeElement('div'); });
    afterEach(async () => { try { screen?.remove(); } catch { /* the fake page has no more than it needs */ } screen = null; delete nav.usb; delete nav.permissions; vi.stubGlobal('WebSocket', undefined); (await import('../../../apps/fly/src/controls')).useStore(() => null); vi.stubGlobal('localStorage', new FakeStorage()); });
    const el = (sel: string): FakeElement | null => root.querySelector(sel);
    const show = (usb: FakeUsb, report?: (t: string) => void): void => { nav.usb = usb; screen = new V.RadioScreen(root as never, null, { report }); };

    it('Windows, first time: one press, one pick, the setup screen; the driver comes: the check screen with Fly, by itself', async () => {
        const usb = new FakeUsb(); usb.driver = false;
        usb.pick = new FakeDji(usb);
        show(usb);
        const dji = el('[data-action="radio-connect-dji"]')!;
        expect(dji.className).toBe(el('[data-action="radio-connect"]')!.className); // equally visible
        dji.click();
        expect(await until(() => el('[data-testid="rc-setup"]') !== null)).toBe(true);
        expect(usb.asked).toEqual([{ filters: [{ vendorId: 0x2ca3 }] }]);
        const get = el('[data-action="rc-setup-get"]')!;
        expect(get.getAttribute('href')).toBe('https://github.com/AndriiShramko/ShramkoGSFPV/releases/download/controller-setup-v1.1.0/ShramkoControllerSetup.exe');
        expect(get.getAttribute('rel')).toBe('noopener');
        expect(root.querySelectorAll('.btn.primary')).toEqual([get]); // one big green button
        expect(el('[data-testid="rc-setup-steps"]')!.querySelectorAll('li')).toHaveLength(3);
        expect(el('[data-testid="rc-setup-say"]')!.textContent).toBe('Waiting for the setup to finish…');
        expect(root.textContent).toContain('DJI\'s own programs keep working');
        expect(root.textContent).not.toMatch(/will not see/);
        expect(el('[data-action="usb-rc2-fly"]')).toBeNull(); // no button that can only fail again
        expect(root.textContent).not.toMatch(/bridge|python/i);
        usb.driver = true;
        usb.replug(usb.pick);
        expect(await until(() => el('[data-action="wizard-done"]') !== null)).toBe(true);
        expect(el('[data-testid="rc-setup"]')).toBeNull();
        expect(root.textContent).toContain('Recognised: DJI RC 2');
        expect((el('[data-action="wizard-done"]') as unknown as { disabled: boolean }).disabled).toBe(false);
        expect(usb.asked).toHaveLength(1); // no second chooser
        let flown: { kind: string; profile: Profile | null } | null = null;
        screen!.onDone = (c) => { flown = c as never; };
        el('[data-action="wizard-done"]')!.click();
        expect(flown!.kind).toBe('hid');
        expect(flown!.profile).toMatchObject({ known: 'dji-rc-2', deviceKey: 'hid:2ca3:1021:DJI RC 2:12:d', arm: { kind: 'key' } });
    });

    it('on the check screen, the controller let go of by the page itself: its line says how it goes on; then who may have it; then as before', async () => {
        const usb = new FakeUsb();
        usb.pick = new FakeDji(usb);
        show(usb);
        el('[data-action="radio-connect-dji"]')!.click();
        expect(await until(() => el('[data-action="wizard-done"]') !== null)).toBe(true);
        const rc = [...S.djiReading].find((x) => x.usb === (usb.pick as never))!;
        const hint = (): string => { const h = el('.wz-hint')!; return h.hidden ? '' : h.textContent; };
        await sleep(60);
        const usual = hint();
        for (const [away, words] of [['free', /^Hold a stick out for about three seconds, or click here/], ['taken', /^A DJI program or another tab may be using the controller\./]] as const) {
            rc.away = away;
            expect(await until(() => words.test(hint()), 500), away).toBe(true);
        }
        rc.away = null;
        expect(await until(() => hint() === usual, 500)).toBe(true);
    });

    it('a pilot of the old helper program whose Chrome would ask again: the setup screen offers it, and only his press makes Chrome ask', async () => {
        const made: unknown[] = [];
        vi.stubGlobal('WebSocket', class { onopen = null; onmessage = null; onerror = null; onclose = null; constructor(u: string) { made.push(u); } send(): void { /* the program is not running */ } close(): void { /* nothing */ } });
        nav.permissions = { query: () => Promise.resolve({ state: 'prompt', addEventListener: () => undefined, removeEventListener: () => undefined }) };
        await flewHere();
        const usb = new FakeUsb(); usb.driver = false;
        usb.pick = new FakeDji(usb);
        show(usb);
        el('[data-action="radio-connect-dji"]')!.click();
        expect(await until(() => el('[data-testid="rc-setup"]') !== null)).toBe(true);
        expect(el('[data-testid="rc-setup"]')!.getAttribute('data-kind')).toBe('taken');
        const link = (): FakeElement => el('[data-action="rc-setup-helper"]')!;
        expect(await until(() => !link().hidden)).toBe(true);
        expect(made).toEqual([]);
        link().click();
        expect(await until(() => made.length === 1)).toBe(true);
        expect(await until(() => !el('[data-testid="rc-setup-helper-say"]')!.hidden)).toBe(true);
    });

    it('Windows without DJI Assistant 2: Chrome never answers the claim; the setup screen comes all the same, and the page goes on by itself', async () => {
        const usb = new FakeUsb(); usb.driver = false; usb.hangs = true;
        usb.pick = new FakeDji(usb, { productName: 'KATMAI-IDP _SN:TEST0001' }); // the board's name, as the RC 2 says it
        show(usb);
        el('[data-action="radio-connect-dji"]')!.click();
        expect(await until(() => el('[data-testid="rc-setup"]') !== null)).toBe(true);
        expect(root.querySelector('h1')!.textContent).toContain('DJI RC 2');
        expect(root.textContent).not.toMatch(/KATMAI|_SN|TEST0001/);
        usb.driver = true;
        expect(await until(() => el('[data-action="wizard-done"]') !== null)).toBe(true);
        expect(root.textContent).toContain('Recognised: DJI RC 2');
        expect(usb.asked).toHaveLength(1);
    });

    it('the browser may take it (macOS, Windows after the setup): straight to the check screen, no setup screen', async () => {
        const usb = new FakeUsb();
        usb.pick = new FakeDji(usb);
        show(usb);
        el('[data-action="radio-connect-dji"]')!.click();
        let setup = false;
        expect(await until(() => { setup ||= el('[data-testid="rc-setup"]') !== null; return el('[data-action="wizard-done"]') !== null; })).toBe(true);
        expect(setup).toBe(false);
        expect(root.textContent).toContain('Recognised: DJI RC 2');
    });

    it('a later visit with nothing saved: the granted controller opens with no press; not plugged in yet: when it comes', async () => {
        const usb = new FakeUsb();
        usb.granted = [new FakeDji(usb)];
        show(usb);
        expect(await until(() => el('[data-action="wizard-done"]') !== null)).toBe(true);
        expect(usb.asked).toEqual([]);
        screen!.remove(); root = new FakeElement('div');
        const later = new FakeUsb();
        show(later);
        await sleep(60);
        expect(el('[data-action="radio-connect-dji"]')).not.toBeNull();
        const d = new FakeDji(later); later.granted = [d]; later.emit('connect', d);
        expect(await until(() => el('[data-action="wizard-done"]') !== null)).toBe(true);
        expect(later.asked).toEqual([]);
    });

    it('Linux: the access rule to paste, with this controller\'s product id; no program for Windows; it goes on by itself too', async () => {
        nav.userAgentData = { platform: 'Linux' };
        const usb = new FakeUsb(); usb.driver = false;
        usb.pick = new FakeDji(usb);
        show(usb);
        el('[data-action="radio-connect-dji"]')!.click();
        expect(await until(() => el('[data-testid="rc-setup-rule"]') !== null)).toBe(true);
        const rule = el('[data-testid="rc-setup-rule"]')!.textContent;
        expect(rule).toContain('ATTR{idVendor}=="2ca3", ATTR{idProduct}=="1021", TAG+="uaccess"');
        expect(rule).toContain('/etc/udev/rules.d/70-');
        expect(el('[data-action="rc-setup-get"]')).toBeNull();
        expect(root.textContent).not.toContain('.exe');
        usb.driver = true;
        usb.replug(usb.pick);
        expect(await until(() => el('[data-action="wizard-done"]') !== null)).toBe(true);
    });

    it('another system: close other programs and press again; no program, no rule', async () => {
        nav.userAgentData = { platform: 'macOS' };
        const usb = new FakeUsb(); usb.driver = false;
        usb.pick = new FakeDji(usb);
        show(usb);
        el('[data-action="radio-connect-dji"]')!.click();
        expect(await until(() => el('[data-action="rc-setup-again"]') !== null)).toBe(true);
        expect(root.textContent).toContain('Another program or tab may be using this controller');
        expect(el('[data-action="rc-setup-get"]')).toBeNull();
        expect(el('[data-testid="rc-setup-rule"]')).toBeNull();
    });

    it('another layout: says it is connected but speaks differently; "Send this list" carries the steps and the answer', async () => {
        const usb = new FakeUsb();
        usb.pick = new FakeDji(usb, { productId: 0x1020, productName: 'C5', layout: 'other' });
        const sent: string[] = [];
        show(usb, (t) => sent.push(t));
        el('[data-action="radio-connect-dji"]')!.click();
        expect(await until(() => el('[data-testid="rc-setup"]')?.getAttribute('data-kind') === 'differs')).toBe(true);
        expect(root.textContent).toContain('Connected: C5');
        const list = el('[data-testid="rc-setup-list"]')!.textContent; // what will be sent is on the screen
        expect(list).toContain('USB 2CA3:1020 "C5" FF.43.01');
        expect(list).toMatch(/Answer: .*\[16 letters\]/);
        el('[data-action="usb-look-send"]')!.click();
        expect(sent).toHaveLength(1);
        expect(sent[0]).toContain('USB 2CA3:1020 "C5" if: FF.43.01');
        expect(sent[0]).toMatch(/Steps: picked .*channel open .*answers in another layout/);
        expect(sent[0]).toContain('[16 letters]');
        expect(sent[0]).not.toContain('1ZNBJ5E00C');
    });
});

describe('the flight\'s own RC 2, lost, picked again and still refused (another tab has it)', () => {
    const axis = (index: number, center = 0) => ({ index, invert: false, center, min: -1, max: 1 });
    const profile = { version: 1, deviceKey: 'hid:2ca3:1021:DJI RC 2:12:d', deviceName: 'DJI RC 2', deadband: 0, mode: 2, wizard: 2, known: 'dji-rc-2', axes: { roll: axis(0), pitch: axis(1), throttle: axis(2, -1), yaw: axis(3) }, arm: { kind: 'key' }, angleMode: null } as unknown as Profile;
    afterEach(() => { delete nav.usb; });
    for (const end of ['closed on the setup screen', 'another way, then Fly with the radio in use'] as const) it(`${end}: its source looks again and the flight gets its sticks`, async () => {
        const root = new FakeElement('div');
        const usb = new FakeUsb();
        const d = new FakeDji(usb); usb.granted = [d]; nav.usb = usb;
        const rc = new S.DjiRc2Device(d as never, { hub: usb as never });
        const src = new H.HidSource();
        await src.open(rc as never);
        let frames = 0;
        const flight = (): void => { frames++; };
        src.onFrame = flight;
        const back = usb.replug(d, false); usb.driver = false; usb.pick = back;
        const screen = new V.RadioScreen(root as never, { kind: 'hid', profile, hid: src }, {});
        screen.onClose = () => screen.remove();
        screen.onDone = (c) => { screen.remove(); if (c.hid === src) src.onFrame = flight; };
        root.querySelector('[data-action="radio-connect-dji"]')!.click();
        expect(await until(() => root.querySelector('[data-testid="rc-setup"]') !== null, 6000)).toBe(true);
        if (end === 'closed on the setup screen') screen.close();
        else {
            root.querySelector('[data-action="rc-setup-back"]')!.click();
            root.querySelector('[data-action="radio-keep"]')!.click();
        }
        frames = 0;
        usb.driver = true; // the other tab is closed
        expect(await until(() => frames > 20, 5000)).toBe(true);
        expect(rc.opened).toBe(true);
        const claims = back.calls.filter((c) => c === 'claim 0').length;
        await sleep(1300);
        expect(back.calls.filter((c) => c === 'claim 0')).toHaveLength(claims); // one look, ended when it was back
        src.close();
    }, 20_000);
});

describe('a later visit with the setup saved (the page load, app/input.ts resumeInput)', () => {
    afterEach(() => { delete nav.usb; delete nav.hid; delete nav.getGamepads; });
    const saved = async (): Promise<typeof import('../../../apps/fly/src/app/input')> => {
        const C = await import('../../../apps/fly/src/controls');
        const I = await import('../../../apps/fly/src/app/input');
        const box = { items: {} as Record<string, unknown>, last: null as unknown };
        C.useStore(() => ({ collection: () => box, updateCollection: (_n: string, f: (d: typeof box) => void) => f(box), get: () => undefined }) as never);
        const key = 'hid:2ca3:1021:DJI RC 2:12:d';
        const axis = (index: number) => ({ index, invert: false, center: 0, min: -1, max: 1 });
        const p = { version: 1, deviceKey: key, deviceName: 'DJI RC 2', deadband: 0, created: '2026-12-24T00:00:00.000Z', mode: 2, wizard: 2, axes: { roll: axis(0), pitch: axis(1), throttle: axis(2), yaw: axis(3) }, arm: { kind: 'key' }, angleMode: null } as unknown as Profile;
        C.saveProfile(p);
        C.saveProfile({ ...p, deviceKey: 'gp:Some pad:4:0:', deviceName: 'Some pad' });
        C.saveLastInput({ kind: 'hid', key });
        nav.hid = { getDevices: () => Promise.resolve([]) };
        nav.getGamepads = () => [{ id: 'Some pad', index: 0, connected: true, timestamp: performance.now(), axes: [0, 0, 0, 0], buttons: [], mapping: '' }];
        return I;
    };
    for (const way of ['driver', 'refused', 'no answer'] as const) it(`the channel: ${way}`, async () => {
        const I = await saved();
        const usb = new FakeUsb(); usb.driver = way === 'driver'; usb.hangs = way === 'no answer';
        const d = new FakeDji(usb); usb.granted = [d]; nav.usb = usb;
        let got: Awaited<ReturnType<typeof I.resumeInput>> | undefined;
        void I.resumeInput().then((c) => { got = c; });
        expect(await until(() => got !== undefined, 4000)).toBe(true);
        expect(got?.kind).toBe(way === 'driver' ? 'hid' : 'gamepad'); // the RC 2 cannot be had: the next source flies
        I.release(got!);
        if (way !== 'no answer') return;
        usb.driver = true; // the late claim is given back, so the Controls screen can have the controller
        expect(await until(() => d.calls.includes('close'))).toBe(true);
        expect(d.calls.filter((c) => c === 'claim 0')).toHaveLength(1);
        expect(d.opened).toBe(false);
    });
});

describe('while the scan loads (no flight yet), the pilot turns to a DJI program', () => {
    const doc = (): { visibilityState: string; hasFocus?: () => boolean } => document as never;
    afterEach(() => { doc().visibilityState = 'visible'; delete doc().hasFocus; delete nav.usb; });
    for (const how of ['the tab hidden', 'in view behind it'] as const) it(`${how}: the controller opened by the page load is given back, and read again on his return`, async () => {
        const I = await import('../../../apps/fly/src/app/input');
        await flewHere();
        const usb = new FakeUsb(), d = new FakeDji(usb);
        usb.granted = [d]; nav.usb = usb;
        const got = await I.resumeInput();
        expect([got?.kind, d.opened]).toEqual(['hid', true]);
        if (how === 'the tab hidden') doc().visibilityState = 'hidden'; else doc().hasFocus = () => false;
        expect(await until(() => !d.opened, 4500)).toBe(true);
        doc().visibilityState = 'visible'; delete doc().hasFocus;
        expect(await until(() => d.opened, 1500)).toBe(true);
        I.release(got);
        await sleep(20);
        expect(d.opened).toBe(false);
    }, 10_000);
});

describe('the flight has the RC 2, the pilot opens Controls and picks it again with the DJI button', () => {
    /** as Chrome: a closed device's transfers fail */
    const strict = (d: FakeDji): FakeDji => {
        const out = d.transferOut.bind(d), close = d.close.bind(d);
        d.transferOut = async (ep, data) => { if (!d.opened) throw Object.assign(new Error('The device must be opened first.'), { name: 'InvalidStateError' }); return out(ep, data); };
        d.close = async () => { await close(); (d as unknown as { wake: (() => void) | null }).wake?.(); };
        return d;
    };
    const profile = { version: 1, deviceKey: 'hid:2ca3:1021:DJI RC 2:12:d', deviceName: 'DJI RC 2', deadband: 0, mode: 2, wizard: 2, known: 'dji-rc-2', axes: { roll: { index: 0, invert: false, center: 0, min: -1, max: 1 }, pitch: { index: 1, invert: false, center: 0, min: -1, max: 1 }, throttle: { index: 2, invert: false, center: -1, min: -1, max: 1 }, yaw: { index: 3, invert: false, center: 0, min: -1, max: 1 } }, arm: { kind: 'key' }, angleMode: null } as unknown as Profile;
    afterEach(() => { delete nav.usb; });
    for (const end of ['Fly', 'Close', 'picked while it was lost'] as const) it(end, async () => {
        const root = new FakeElement('div');
        const usb = new FakeUsb();
        let d = strict(new FakeDji(usb)); usb.granted = [d]; nav.usb = usb;
        const rc = new S.DjiRc2Device(d as never, { hub: usb as never });
        S.tellWhenLost(rc);
        const src = new H.HidSource();
        await src.open(rc as never);
        const told: string[] = [];
        const off = S.onRadioLost((w) => told.push(w));
        if (end === 'picked while it was lost') { // no serial number: Chrome has forgotten it, only the pick gives it back
            usb.unplug(d);
            d = strict(new FakeDji(usb));
        }
        usb.pick = d;
        let frames = 0;
        const flight = (): void => { frames++; };
        src.onFrame = flight;
        const screen = new V.RadioScreen(root as never, { kind: 'hid', profile, hid: src }, {});
        let next: { hid?: InstanceType<HidMod['HidSource']> } | null = null;
        screen.onDone = (c) => { screen.remove(); if (c.hid !== src) { src.onFrame = null; src.close(); } c.hid!.onFrame = flight; next = c; };
        screen.onClose = () => screen.remove();
        root.querySelector('[data-action="radio-connect-dji"]')!.click();
        expect(await until(() => root.querySelector('[data-action="wizard-done"]') !== null)).toBe(true);
        told.length = 0;
        if (end === 'Close') screen.close(); else root.querySelector('[data-action="wizard-done"]')!.click();
        if (end !== 'Close') expect(next!.hid).toBe(src); // one source on one device
        const n = frames;
        await sleep(1300);
        expect(told).toEqual([]); // neither lost nor back
        expect(frames - n).toBeGreaterThan(20);
        src.close();
        off();
    });
});

describe('the setup screen', () => {
    const panel = (o: Partial<Parameters<PanelMod['rcSetupPanel']>[0]> = {}) => P.rcSetupPanel({ name: 'DJI RC 2', product: 0x1021, system: 'windows', close: new FakeElement('button') as never, again: () => undefined, pick: () => undefined, back: () => undefined, ...o });
    const at = (p: ReturnType<typeof panel>, id: string): FakeElement => (p.el as unknown as FakeElement).querySelector(`[data-testid="${id}"]`)!;
    it('about two minutes of waiting add one line of help; before, it is not there', async () => {
        expect(P.HELP_AFTER_MS).toBe(120_000);
        const p = panel({ helpAfterMs: 40 });
        p.show('refused');
        expect(at(p, 'rc-setup-help').hidden).toBe(true);
        expect(await until(() => !at(p, 'rc-setup-help').hidden, 1000)).toBe(true);
        for (const word of ['Downloads', 'Windows protected your PC', 'More info', 'Run anyway']) expect(at(p, 'rc-setup-help').textContent).toContain(word);
        p.stop();
    });
    it('the press on the download brings the line about Windows\' blue window at once', () => {
        const p = panel();
        p.show('refused');
        expect(at(p, 'rc-setup-help').hidden).toBe(true);
        (p.main() as unknown as FakeElement).click();
        expect(at(p, 'rc-setup-help').hidden).toBe(false);
        expect(at(p, 'rc-setup-help').textContent).toContain('Run anyway');
        p.show('silent');
        expect(at(p, 'rc-setup-help').hidden).toBe(true);
        p.stop();
    });
    it('the first time: the line about other tabs and programs comes with the help, Windows only', () => {
        const p = panel();
        p.show('refused', 'NetworkError');
        expect(p.kind).toBe('setup');
        expect(at(p, 'rc-setup-other').hidden).toBe(true); // the first time there is one thing to do
        (p.main() as unknown as FakeElement).click();
        expect(at(p, 'rc-setup-other').hidden).toBe(false);
        expect(at(p, 'rc-setup-other').textContent).toMatch(/close other tabs and programs/);
        const linux = panel({ system: 'linux', known: true });
        linux.show('refused', 'NetworkError');
        expect([linux.kind, at(linux, 'rc-setup-other').hidden]).toEqual(['rights', true]);
        for (const x of [p, linux]) x.stop();
    });
    it('it flew in this browser and is refused now: words that hold in every case, and the setup as a button on the same screen', () => {
        const p = panel({ known: true });
        const root = p.el as unknown as FakeElement;
        const q = (a: string): FakeElement | null => root.querySelector(`[data-action="${a}"]`);
        p.show('refused', 'NetworkError');
        expect(p.kind).toBe('taken');
        // a DJI program or another tab (1.0.0 set up here: only that can be), and else the setup (Undo pressed, the old helper's people)
        expect(root.textContent).toContain('A DJI program (such as DJI Assistant 2) or another tab may be using this controller. Close it and this page goes on by itself.');
        expect(root.textContent).toContain('Nothing like that is open? Then set the controller up on this computer. It is one step.');
        // its window closed, a part of DJI Assistant 2 can go on in the background and keep the controller
        expect(at(p, 'rc-setup-hidden').hidden).toBe(false);
        expect(at(p, 'rc-setup-hidden').textContent).toBe('Still nothing a minute after you closed it? A DJI program can leave a part running in the background. If no update is running, restart the computer.');
        expect(root.textContent).not.toMatch(/most likely/i);
        expect(at(p, 'rc-setup-say').textContent).toBe('Waiting until the controller is free\u2026');
        const go = q('rc-setup-anew')!;
        expect([go.className, go.textContent]).toEqual(['btn', 'Set the controller up']);
        p.show('opening'); // it goes on: the same screen until the check screen comes
        expect(p.kind).toBe('taken');
        // the setup itself, and the watch's next look does not take it away
        go.click();
        expect(p.kind).toBe('setup');
        p.show('refused', 'NetworkError');
        expect(p.kind).toBe('setup');
        expect(q('rc-setup-get')!.getAttribute('href')).toBe(U.RC_SETUP.url);
        expect([q('rc-setup-anew'), at(p, 'rc-setup-other').hidden, at(p, 'rc-setup-hidden').hidden]).toEqual([null, false, true]);
        p.stop();
        // a claim without an answer: no driver on the channel at all, so nothing has it
        const none = panel({ known: true });
        none.show('refused', 'NoAnswer');
        expect(none.kind).toBe('setup');
        none.stop();
    });
    it('the old helper program: offered only when Chrome would ask, on the setup screens; the press makes it ask, and the page says so', () => {
        let asked = 0;
        const p = panel({ known: true, helper: () => { asked++; } });
        const link = (p.el as unknown as FakeElement).querySelector('[data-action="rc-setup-helper"]')!;
        p.show('refused', 'NetworkError');
        expect(link.hidden).toBe(true);
        p.mayAsk();
        expect([link.hidden, link.textContent]).toEqual([false, 'I use the older helper program: connect to it']);
        link.click();
        p.asking(true);
        expect([asked, link.hidden, at(p, 'rc-setup-helper-say').hidden]).toEqual([1, true, false]);
        expect(at(p, 'rc-setup-helper-say').textContent).toMatch(/^Chrome is asking whether .* Press Allow/);
        p.asking(false);
        expect(at(p, 'rc-setup-helper-say').hidden).toBe(true);
        p.stop();
    });
    it('"Write to us" is there wherever a pilot may be stuck: setup, rights, busy, silent', () => {
        let sent = 0;
        for (const [system, state] of [['windows', 'refused'], ['linux', 'refused'], ['other', 'refused'], ['windows', 'silent']] as const) {
            const p = panel({ system, send: () => { sent++; } });
            p.show(state);
            const tell = (p.el as unknown as FakeElement).querySelector('[data-action="rc-setup-tell"]')!;
            expect(tell.hidden, p.kind).toBe(false);
            tell.click();
            p.stop();
        }
        expect(sent).toBe(4);
    });
    it('the driver is there, no sticks: the setup goes away, "switch it on" stays; opening keeps what is shown', () => {
        const p = panel();
        p.show('refused');
        p.show('opening');
        expect(p.kind).toBe('setup');
        expect(at(p, 'rc-setup-say').textContent).toBe('The controller answers, opening it…');
        p.show('silent');
        expect(p.kind).toBe('silent');
        expect((p.el as unknown as FakeElement).querySelector('[data-action="rc-setup-get"]')).toBeNull();
        expect(at(p, 'rc-setup-say').textContent).toContain('Switch it on');
        p.stop();
    });
    it('gone for a while: Chrome may have forgotten it, so it can be picked again, and the line says why; not before', async () => {
        const p = panel({ pickAfterMs: 30 });
        const pick = (p.el as unknown as FakeElement).querySelector('[data-action="rc-setup-pick"]')!;
        p.show('refused'); p.show('absent');
        expect(pick.hidden).toBe(true);
        expect(at(p, 'rc-setup-say').textContent).toContain('this page goes on by itself');
        expect(at(p, 'rc-setup-say').textContent).toContain('Take the cable out and put it in again');
        await sleep(40);
        p.show('absent');
        expect(pick.hidden).toBe(false);
        expect(at(p, 'rc-setup-say').textContent).toContain('pick it again: Chrome may have forgotten it');
        expect(at(p, 'rc-setup-say').textContent).not.toContain('by itself');
        p.show('refused');
        expect(pick.hidden).toBe(true);
        p.stop();
    });
});

describe('in flight: unplugged and plugged in again', () => {
    it('a new USBDevice object is read again by the same source: frames go on, the flight view hears lost and back', async () => {
        const usb = new FakeUsb();
        const d = new FakeDji(usb); usb.granted = [d];
        const rc = new S.DjiRc2Device(d as never, { hub: usb as never, wait: (ms) => sleep(ms / 20) });
        S.tellWhenLost(rc);
        const told: string[] = [];
        const off = S.onRadioLost((why, returns) => told.push(`${why} ${returns}`));
        const src = new H.HidSource();
        let frames = 0;
        src.onFrame = () => { frames++; };
        await src.open(rc as unknown as HIDDevice);
        expect(await until(() => frames > 3)).toBe(true);
        usb.unplug(d);
        const n = frames;
        await sleep(150);
        expect(frames).toBe(n);
        const back = usb.replug(d, false);
        back.values = [1684, 1024, 1024, 1024, 1024, 1024];
        expect(await until(() => frames > n + 3)).toBe(true);
        expect(told).toEqual(['unplug true', 'back true']);
        expect(rc.usb).toBe(back);
        // let go for good: a controller that comes again is not taken
        src.close();
        await sleep(20);
        const third = usb.replug(back, false);
        await sleep(200);
        expect(third.calls).toEqual([]);
        off();
    });
});

describe('the program and the systems', () => {
    it('one fixed version of the program by its tag, never "latest"; size and SHA-256 together or not at all', () => {
        const s = U.RC_SETUP;
        expect(s.url).toBe(`https://github.com/AndriiShramko/ShramkoGSFPV/releases/download/controller-setup-v${s.version}/${s.file}`);
        expect(s.url).not.toContain('latest');
        expect(s.bytes > 0).toBe(s.sha256 !== '');
        if (s.sha256) expect(s.sha256).toMatch(/^[0-9a-f]{64}$/);
        expect(U.setupFacts({ ...s, bytes: 0, sha256: '' })).toBe('1.1.0');
        expect(U.setupFacts({ ...s, bytes: 1_234_567, sha256: 'a'.repeat(64) })).toBe('1.1.0, 1.2 MB');
    });
    it('Windows, Linux, and the rest', () => {
        expect(U.systemOf({ userAgentData: { platform: 'Windows' } })).toBe('windows');
        expect(U.systemOf({ platform: 'Win32', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' })).toBe('windows');
        expect(U.systemOf({ userAgentData: { platform: 'Linux' } })).toBe('linux');
        expect(U.systemOf({ platform: 'Linux x86_64', userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' })).toBe('linux');
        expect(U.systemOf({ userAgentData: { platform: 'Chrome OS' }, platform: 'Linux x86_64' })).toBe('other');
        expect(U.systemOf({ platform: 'Linux x86_64', userAgent: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0)' })).toBe('other');
        expect(U.systemOf({ userAgentData: { platform: 'Android' } })).toBe('other');
        expect(U.systemOf({ userAgentData: { platform: 'macOS' } })).toBe('other');
        expect(U.systemOf({ platform: 'MacIntel', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Darwin' })).toBe('other');
    });
    it('no serial number in a name the page shows or sends', () => {
        expect(L.maskSerial('DJI RC 2')).toBe('DJI RC 2');
        expect(L.maskSerial('USB Composite Device')).toBe('USB Composite Device');
        expect(L.maskSerial('DJI Smart Controller_SN:1ZNBJ5E00C123456')).toBe('DJI Smart Controller_SN:...');
        expect(L.shownName({ id: '2CA3:1021', name: 'USB Composite Device' })).toBe('DJI RC 2');
        expect(L.shownName({ id: '2CA3:1020', name: 'C5 _SN:...' })).toBe('C5');
        expect(L.shownName({ id: '2CA3:1020', name: '' })).toBe('2CA3:1020');
        expect(L.maskSerial('Goggles3-1234567')).toBe('Goggles3-...');
        expect(L.maskSerial('Neo-1581F7XYZ123')).toBe('Neo-...');
        expect(L.maskSerial('DJI RC 2 1ZNBJ5E00C1234')).toBe('DJI RC 2 ...');
        expect(L.maskSerial('RC_SN_1ZNBJ5E00C')).toBe('RC_SN_...');
        expect(L.shownName({ id: '2CA3:1020', name: 'Neo-...' })).toBe('Neo');
        for (const model of ['KATMAI-IDP', 'Mavic3Enterprise', 'RadiomasterTX16S', 'Smart Controller Enterprise']) expect(L.maskSerial(model)).toBe(model);
    });
});

describe('the words in four languages', () => {
    const read = (l: string): Record<string, string> => JSON.parse(readFileSync(resolve(__dirname, `../../../packages/i18n/locales/fly/usb/${l}.json`), 'utf8'));
    it('every setup text is translated, short, and says neither "bridge" nor Python; the program\'s green button without its label', () => {
        const en = read('en');
        const keys = Object.keys(en).filter((k) => k.startsWith('usb.setup.') || k.startsWith('usb.connect.dji') || k.startsWith('usb.rc2.'));
        expect(keys.length).toBeGreaterThan(35);
        for (const l of ['es', 'pl', 'ru']) {
            const d = read(l);
            for (const k of keys) if (k !== 'usb.connect.dji') expect([l, k, d[k] !== en[k] && d[k].length > 0]).toEqual([l, k, true]);
        }
        for (const l of ['en', 'es', 'pl', 'ru']) {
            const d = read(l);
            // "most" is a bridge in Polish and an ordinary word in English
            expect(Object.values(d).join(' ')).not.toMatch(l === 'en' ? /bridge|python/i : /bridge|python|\u043c\u043e\u0441\u0442|puente|\bmost\b/i);
            // the program speaks the language of Windows, which may be another than the page's: no label of the green button,
            // and the link by the page's word with the English one
            expect(d['usb.setup.step2']).not.toMatch(/Set up my controller|["\u201c\u00ab\u201e](?!\u0414\u0430)/);
            expect(d['usb.setup.honest']).toContain({ en: '\u201cUndo\u201d', es: '\u00abDeshacer\u00bb (Undo)', pl: '\u201eCofnij\u201d (Undo)', ru: '\u00ab\u041e\u0442\u043c\u0435\u043d\u0438\u0442\u044c\u00bb (Undo)' }[l]!);
            // the page cannot see who has the controller: maybe, never "most likely"; a DJI program or a tab, and the way on
            const maybe = { en: /\bmay be using\b.*\bgoes on by itself\./, es: /^Puede que .*\bsigue sol[oa]\./, pl: /mo\u017ce u\u017cywa\u0107.*\bruszy dalej sam/, ru: /^\u0412\u043e\u0437\u043c\u043e\u0436\u043d\u043e, .*\u043f\u0440\u043e\u0434\u043e\u043b\u0436\u0438\u0442 \u0441\u0430\u043c/ }[l]!;
            const tab = { en: 'another tab', es: 'otra pesta\u00f1a', pl: 'inna karta', ru: '\u0434\u0440\u0443\u0433\u043e\u0439 \u0432\u043a\u043b\u0430\u0434\u043a\u043e\u0439' }[l]!;
            for (const k of ['usb.setup.lead.taken', 'usb.rc2.taken']) { expect(d[k]).toMatch(maybe); expect(d[k]).toContain(tab); expect(d[k]).toContain('DJI'); }
            // the hidden part of DJI's program: the same words on the setup screen and in the flight
            // a restart in the middle of an update can harm the controller: never without the condition
            expect(d['usb.rc2.hidden']).toMatch({ en: /background\. If no update is running, restart the computer\.$/, es: /segundo plano\. Si no hay ninguna actualizaci\u00f3n en marcha, reinicia el ordenador\.$/, pl: /w tle\. Je\u015bli nie trwa \u017cadna aktualizacja, uruchom komputer ponownie\.$/, ru: /\u0432 \u0444\u043e\u043d\u0435\. \u0415\u0441\u043b\u0438 \u043e\u0431\u043d\u043e\u0432\u043b\u0435\u043d\u0438\u0435 \u043d\u0435 \u0438\u0434\u0451\u0442, \u043f\u0435\u0440\u0435\u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u0435 \u043a\u043e\u043c\u043f\u044c\u044e\u0442\u0435\u0440\.$/ }[l]!);
            expect(d['usb.rc2.taken']).toContain(d['usb.rc2.hidden']);
            // a look every 3 s: a short flick is not seen, so the words ask for a stick held (measured: tools/bench/test/app-rc2-return.test.ts)
            expect(d['usb.rc2.away']).toMatch({ en: /^Hold a stick out for about three seconds/, es: /^Mant\u00e9n .* tres segundos/, pl: /^Przytrzymaj .* trzy sekundy/, ru: /^\u041f\u043e\u0434\u0435\u0440\u0436\u0438\u0442\u0435 .* \u0442\u0440\u0451\u0445 \u0441\u0435\u043a\u0443\u043d\u0434/ }[l]!);
            // "is back" is true in every mode and style: it names no stick
            expect(d['usb.rc2.back']).not.toMatch(/stick|palanca|dr\u0105\u017c|\u0441\u0442\u0438\u043a/i);
            for (const k of ['usb.setup.step1', 'usb.setup.step2', 'usb.setup.step3']) expect(d[k].length).toBeLessThan(90);
        }
    });
});
