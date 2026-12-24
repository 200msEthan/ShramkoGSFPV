// The DJI RC 2 (the controller with a screen that ships with the Avata 360) as an input source over WebUSB (lane rc2,
// stage 2, docs/wip/rc2.md). The controller has no HID interface; its sticks answer a DUML request on the vendor bulk
// interface FF.43.01 (packages/input/src/dji-duml.ts). DjiRc2Device opens the device, selects the configuration,
// claims that interface, asks for the sticks about 100 times a second and hands each answer over as a HID input report
// of the shape RC2_HID_COLLECTIONS describes. So HidSource reads it as it reads any HID joystick: the same frames into
// Controls (code map: "Where a frame goes"), the same wizard and check screen, the same profiles
// ("hid:2ca3:1021:DJI RC 2:12:d"). Its left stick springs to the centre (1024 measured at rest), so throttleStyle auto
// resolves to 'centred' from the rest the wizard and the rest watch see, as for the DJI FPV Remote Controller 3.
//
// On Windows the claim fails unless the interface uses Windows' generic USB driver (WinUSB); with DJI Assistant 2
// installed it uses DJI's libusb0 driver (measured in stage 1), without it none, and after the setup DJI's again while a DJI
// program is open (devices/dji-away.ts). The page then offers the one-time setup
// and waits for it (devices/dji-connect.ts, ui/rc-setup-panel.ts, docs/wip/rc2-setup.md).
// Unplugged, or a transfer that fails: the source stops and sends nothing more; Controls disarms a radio that went
// silent (the stale rule of ArmGate, 100 ms), and onEnd tells the owner. While someone still reads it (the flight, the
// check screen) it looks for the same controller once a second and goes on when it is back, as a gamepad does.

import { DumlReader, RC2, RC2_HID_COLLECTIONS, frameNote, isStickReply, rc2Report, stickRequest, stickValues } from '../../../../packages/input/src/dji-duml';
import type { Profile } from '@gsfpv/input';
import { HidSource } from './hid';
import type { Reconnected } from './reconnect';

export const RC2_VENDOR = 0x2ca3;
/** the stick channel: vendor class FF, subclass 43, protocol 01 (interface 0 on the owner's RC 2, measured) */
export const RC2_STICK_IFACE = { cls: 0xff, sub: 0x43, proto: 0x01 } as const;
/** HIDDevice.productName of the source (part of the profile key; the USB product string is not used) */
export const RC2_NAME = 'DJI RC 2';
/** one stick request every 10 ms: the reference's default rate of 100 Hz (rc2_joystick.py --rate); not measured here */
export const RC2_POLL_MS = 10;
/** a request with no answer after this is given up (its slot freed): estimate (stage 1 saw every answer within 100 ms) */
export const RC2_REPLY_MS = 100;
/**
 * Requests out at once. The next request does not wait for the answer of the last one: on a busy page (measured with
 * tools/bench/scripts/rc2-probe.mjs on 2026-11-13: about 20 frames a second, frames up to 180 ms) a request-answer
 * chain that waits for each answer delivered one frame every 100-210 ms, the arm gate's stale rule (100 ms) cut the
 * motors and the drone fell. With requests already out, each answer is one task of its own. 4 is an estimate: the
 * reference sends one at a time and the controller's queue depth was not measured.
 */
export const RC2_INFLIGHT = 4;
/** no stick answer this long after the claim: the controller is silent (estimate) */
export const RC2_FIRST_MS = 1500;
/**
 * A claim that has said nothing for so long counts as refused, and is kept: on a channel without any driver Chrome 159 for
 * Windows neither takes nor refuses it until a driver comes, and then it is taken (the setup program's rehearsal, GitHub's
 * Windows machines, 2026-12-24). Meanwhile Chrome lets nobody claim or close the device, so a new try could only fail. The
 * time is the rehearsal's own.
 */
export const CLAIM_MS = 1500;
/**
 * After the first answer: requests unanswered this long, with nothing heard since the first of them was sent, end the
 * source ('error'), so a controller that stays on the bus but goes silent is said lost (review GR-4). Estimate.
 */
export const RC2_SILENT_MS = 1000;
/** a controller lost while it is read is looked for this often (chosen, not measured) */
export const RC2_RETURN_MS = 1000;
/**
 * Let go by the page itself (devices/dji-away.ts) and not open again so long after the pilot is back: said on the page. Between
 * two looks. The setup program gives the channel back about 2 s after a DJI program was closed (estimate, its contract).
 */
export const RC2_TAKEN_MS = 2500;
/**
 * A stick or dial moved when one of the six values (364..1684, centre 1024) went further than this from where it was. The owner's
 * RC 2 at rest says exactly 1024 (685 answers in frames-rest*.json: no noise at all). 53 is the pilots' own deadband (STICK_DEADBAND
 * 0.08 of 660): seen earlier, a slow push would still be in it, a stick resting in the centre to them (play/lesson-pilot.ts RestFirst),
 * and its way on would start the motors.
 */
export const RC2_STILL = 53;
/** peek(): so many answers with nothing moved, or so long after the channel was taken, and it is given back (estimates) */
export const RC2_PEEK_FRAMES = 5;
export const RC2_PEEK_MS = 500;
/** the frames kept for a report about a controller that answers in another layout */
const HEARD_MAX = 4;
/** bytes asked for per bulk read: the endpoint's max packet size, 512 (measured) */
const READ_BYTES = 512;

// The WebUSB parts this module uses (USBDevice and friends), so tests can hand over a fake.
export interface UsbEndpointLike { endpointNumber: number; direction: 'in' | 'out'; type: string }
export interface UsbAlternateLike { interfaceClass: number; interfaceSubclass: number; interfaceProtocol: number; endpoints?: readonly UsbEndpointLike[] }
export interface UsbInterfaceLike { interfaceNumber: number; alternates: readonly UsbAlternateLike[] }
export interface UsbConfigurationLike { configurationValue: number; interfaces: readonly UsbInterfaceLike[] }
export interface UsbDeviceLike {
    vendorId: number;
    productId: number;
    productName?: string | null;
    serialNumber?: string | null;
    opened: boolean;
    configuration?: { configurationValue: number } | null;
    configurations: readonly UsbConfigurationLike[];
    open(): Promise<void>;
    close(): Promise<void>;
    selectConfiguration(value: number): Promise<void>;
    claimInterface(n: number): Promise<void>;
    releaseInterface(n: number): Promise<void>;
    transferOut(ep: number, data: Uint8Array): Promise<unknown>;
    transferIn(ep: number, length: number): Promise<{ status?: string; data?: DataView | null }>;
}
/** navigator.usb as far as this module needs it */
export interface UsbHub {
    getDevices?(): Promise<UsbDeviceLike[]>;
    addEventListener?(type: 'disconnect', fn: (e: { device: unknown }) => void): void;
    removeEventListener?(type: 'disconnect', fn: (e: { device: unknown }) => void): void;
}

export interface StickChannel { config: number; iface: number; epIn: number; epOut: number }

/** Where the sticks may be: every interface FF.43.01, with its configuration and bulk endpoints (1 in and out when not listed). */
export function stickChannels(d: Pick<UsbDeviceLike, 'configurations'>): StickChannel[] {
    const out: StickChannel[] = [];
    for (const c of d.configurations ?? []) {
        for (const i of c.interfaces) {
            const a = i.alternates[0];
            if (!a || a.interfaceClass !== RC2_STICK_IFACE.cls || a.interfaceSubclass !== RC2_STICK_IFACE.sub || a.interfaceProtocol !== RC2_STICK_IFACE.proto) continue;
            const bulk = (dir: 'in' | 'out'): number => a.endpoints?.find((e) => e.direction === dir && e.type === 'bulk')?.endpointNumber ?? 1;
            out.push({ config: c.configurationValue, iface: i.interfaceNumber, epIn: bulk('in'), epOut: bulk('out') });
        }
    }
    return out;
}

/** 2CA3:0020: DJI's drones and goggles, never a controller; they are not opened even with such an interface */
const DRONE_PRODUCT = 0x0020;

/** A DJI device with the stick channel (the RC 2; other DJI controllers with a screen if they have it too). */
export function hasStickChannel(d: Pick<UsbDeviceLike, 'vendorId' | 'productId' | 'configurations'>): boolean {
    return d.vendorId === RC2_VENDOR && d.productId !== DRONE_PRODUCT && stickChannels(d).length > 0;
}

/**
 * Why the source could not start: the browser could not take the interface, the controller did not answer, or it
 * answers the stick request in another layout ('differs', DjiRc2Device.heard has the frames); over
 * the RC bridge (dji-rc2-bridge.ts): nothing answers on its port, the bridge runs but has no controller, or the pilot
 * blocked Chrome's Local Network Access question for this site ('denied', no connection made).
 */
export type Rc2Why = 'claim' | 'silent' | 'differs' | 'nobridge' | 'nocontroller' | 'denied';
export class Rc2Error extends Error {
    constructor(readonly why: Rc2Why, readonly cause?: unknown) {
        super(`DJI RC 2: ${why}`);
        this.name = 'Rc2Error';
    }
}

/** open()'s progress: the channel is taken, the first sticks came */
export type Rc2Step = 'open' | 'sticks';

type ReportListener = (e: { reportId: number; data: DataView; timeStamp: number }) => void;

export interface Rc2Options {
    /** navigator.usb (its disconnect event), default the page's */
    hub?: UsbHub | null;
    clock?: () => number;
    wait?: (ms: number) => Promise<void>;
    /** the ask loop's pause between requests (default: a plain timer) */
    pace?: (ms: number) => Promise<void>;
}

const defaultHub = (): UsbHub | null => (globalThis.navigator as unknown as { usb?: UsbHub } | undefined)?.usb ?? null;
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** the controllers somebody reads now, open or looked for (devices/dji-away.ts) */
const reading = new Set<DjiRc2Device>();
export const djiReading: ReadonlySet<DjiRc2Device> = reading;

/** The RC 2 shaped as a WebHID device for HidSource (see the header). */
export class DjiRc2Device {
    readonly vendorId: number;
    readonly productId: number;
    readonly productName = RC2_NAME;
    readonly collections = RC2_HID_COLLECTIONS;
    opened = false;
    /** stick answers and requests that went unanswered (tests, the report) */
    replies = 0;
    unanswered = 0;
    /** answers dropped because their request was given up or is older than RC2_REPLY_MS (old stick data never flies) */
    late = 0;
    /** stick answers dropped because their payload is not in the recorded layout (stickValues) */
    bad = 0;
    /** what the controller sent before its first good stick answer, for a report (frameNote: no serial number) */
    heard: string[] = [];
    /** the source stopped: 'unplug' (the device left), 'error' (a transfer failed), 'closed' (let go) */
    onEnd: ((why: 'unplug' | 'error' | 'closed') => void) | null = null;
    /** read again after an unplug, an error or rest(). `quiet`: the page had let go of it with the motors off, nobody missed it */
    onBack: ((quiet: boolean) => void) | null = null;
    /**
     * Not read now by the page's own doing (rest): 'free' for a DJI program while the pilot is with something else (peek changes
     * nothing of it); 'taken' he is back and the browser may not have it: such a program has it, another tab, or the setup is missing.
     * The flight view and the check screen say it.
     */
    away: 'free' | 'taken' | null = null;
    /** the last end was rest()'s: nobody was told of it; `hush` with the motors off */
    private mine = false;
    private hush = false;
    /** rest()'s letting go, waited for before the device is opened again */
    private resting: Promise<void> = Promise.resolve();
    /** peek() under way: its answers go to no reader. `stay`: the pilot came back meanwhile; `kept`: it is read on */
    private glance: { still: number; stay: boolean; kept: boolean; end: () => void } | null = null;
    /** where the sticks and dials were when they last moved, and when that was */
    private stood: number[] | null = null;
    private movedAt = 0;
    /** the channel that gave the last sticks: tried first */
    private good = -1;
    /** the next request's number; it goes on over a new opening, so an answer left over from the last one is never taken for a new one */
    private seq = 1;
    /** bytes came and no DUML frame was in them */
    private strange = false;
    /** open() calls and close(): an open() under way sees that it was let go */
    private tries = 0;
    /** the look for the controller after it was lost, if any */
    private returning = false;
    /** counts those looks: one that was ended does not go on beside the next */
    private looks = 0;
    private readonly listeners = new Set<ReportListener>();
    private readonly hub: UsbHub | null;
    private readonly clock: () => number;
    private readonly wait: (ms: number) => Promise<void>;
    private readonly pace: (ms: number) => Promise<void>;
    private ch: StickChannel | null = null;
    private gen = 0;
    /** open()'s wait for the first stick answer */
    private answered: (() => void) | null = null;
    /** the sequence number of each request that is out and when it was sent, oldest first */
    private inflight: { seq: number; at: number }[] = [];
    /** when the first request sent since the controller was last heard went out (null: heard since the last send) */
    private unheardSince: number | null = null;

    /** the browser's device; another object after a replug */
    usb: UsbDeviceLike;

    constructor(usb: UsbDeviceLike, o: Rc2Options = {}) {
        this.usb = usb;
        this.vendorId = usb.vendorId;
        this.productId = usb.productId;
        this.hub = o.hub === undefined ? defaultHub() : o.hub;
        this.clock = o.clock ?? (() => performance.now());
        this.wait = o.wait ?? sleep;
        // a plain timer: an animation-frame wake (a1b43eb1) only added requests, frames and work on a busy page
        // (rc2-probe.mjs pass 3, docs/wip/rc2.md), so it was taken out
        this.pace = o.pace ?? this.wait;
    }

    /**
     * Open, select the configuration, claim a stick channel, start asking; resolves at the first stick answer. A
     * controller with two such channels (2CA3:1020 "C5", 2CA3:1021 "USB Composite Device", pilots' reports): each is
     * tried until sticks answer. Nothing answered: 'differs' (stick answers, but not in our layout), 'claim' (a channel
     * the browser could not take, `cause` its error) or 'silent'.
     */
    async open(onStep?: (step: Rc2Step) => void): Promise<void> {
        if (this.opened) return;
        const channels = stickChannels(this.usb).sort((a, b) => Number(b.iface === this.good) - Number(a.iface === this.good));
        if (!channels.length) throw new Rc2Error('claim');
        const usb = this.usb;
        const wasOpen = usb.opened;
        const my = ++this.tries;
        this.heard = [];
        this.bad = 0;
        this.strange = false;
        let refused: { cause: unknown } | null = null;
        let foreign = false;
        for (const ch of channels) {
            try {
                if (!this.usb.opened) await this.usb.open();
                if (this.usb.configuration?.configurationValue !== ch.config) await this.usb.selectConfiguration(ch.config);
                await this.usb.claimInterface(ch.iface);
            } catch (e) {
                // let go meanwhile: the other channel is not touched, and the device is not left open
                if (my !== this.tries) { if (!(this.opened && this.usb === usb)) await usb.close().catch(() => undefined); throw new Rc2Error('silent'); }
                refused = { cause: e };
                if (!this.usb.opened) break; // the device itself did not open: the other channel cannot either
                continue;
            }
            // let go while the browser was busy (close): the channel is given back
            if (my !== this.tries) { await this.letGo(ch); throw new Rc2Error('silent'); }
            onStep?.('open');
            this.ch = ch;
            this.opened = true;
            if (!this.glance) this.away = null;
            const gen = ++this.gen;
            this.hub?.addEventListener?.('disconnect', this.onDisconnect);
            const first = new Promise<boolean>((res) => { this.answered = () => res(true); void this.wait(RC2_FIRST_MS).then(() => res(false)); });
            void this.readLoop(gen);
            void this.askLoop(gen);
            if (await first) { this.good = ch.iface; onStep?.('sticks'); return; }
            foreign ||= this.bad > 0 || this.strange;
            if (gen === this.gen) await this.stop('closed', false); // else it ended meanwhile and may be open again by now
            if (my !== this.tries) break; // let go meanwhile
        }
        // let go meanwhile: the device may have another owner by now
        if (my === this.tries && !wasOpen && this.usb.opened) await this.usb.close().catch(() => undefined);
        if (foreign) throw new Rc2Error('differs');
        if (refused) throw new Rc2Error('claim', refused.cause);
        throw new Rc2Error('silent');
    }

    addEventListener(type: string, fn: ReportListener): void {
        if (type !== 'inputreport') return;
        this.listeners.add(fn);
        reading.add(this);
    }

    /** The last reader gone (HidSource.close): the channel is let go, so nothing polls in the background. */
    removeEventListener(type: string, fn: ReportListener): void {
        if (type !== 'inputreport' || !this.listeners.delete(fn)) return;
        if (this.listeners.size > 0) return;
        reading.delete(this);
        this.returning = false;
        this.glance?.end();
        if (this.opened) void this.close();
    }

    close(): Promise<void> {
        this.tries++;
        this.returning = false;
        return this.stop('closed', true);
    }

    /** Ended by close() while its reader still listens (the Controls screen tried the device itself): looked for again. */
    lookAgain(first = RC2_RETURN_MS): void {
        if (this.glance) { this.glance.stay = true; return; } // open for a look already: read on
        if (this.opened || this.listeners.size === 0) return;
        this.away = null;
        void this.lookForReturn(first);
    }

    /** ms since a stick or dial moved; for ever while it is not read: a look for its return is no pilot at the sticks */
    get stillMs(): number {
        return this.opened && !this.returning ? this.clock() - this.movedAt : Infinity;
    }

    /**
     * After rest(), the page in view but not in front: a short look whether the pilot moved a stick or a dial since. Moved: true,
     * and it is read on as after any return. Else, or when the browser may not have it (a DJI program has), it is given back and
     * nobody hears of it. Nothing but the stick request is sent.
     */
    async peek(): Promise<boolean> {
        if (this.opened || this.returning || this.glance || this.listeners.size === 0) return false;
        let end = (): void => undefined;
        const over = new Promise<void>((r) => { end = r; });
        const g = this.glance = { still: 0, stay: false, kept: false, end };
        await this.resting;
        const d = await this.find();
        if (d) {
            this.usb = d;
            this.open((s) => { if (s === 'open') void this.wait(RC2_PEEK_MS).then(end); }).catch(end);
            void this.wait(CLAIM_MS).then(() => { if (!this.opened) end(); }); // a claim without an answer: given back when it comes
            await over;
        }
        if (g.kept) return true;
        // "hold a stick" only while that can bring it back; not on the bus it cannot
        if (!d) this.away = null;
        else if (g.still > 0) this.away = 'free';
        this.glance = null;
        this.resting = this.close();
        await this.resting;
        if (g.stay) this.lookAgain(0);
        return false;
    }

    /** The same controller among the devices this site may open now: the same object, else (a replug) one of its kind, its serial number first. */
    private async find(): Promise<UsbDeviceLike | null> {
        const list = await this.hub?.getDevices?.().catch(() => [] as UsbDeviceLike[]) ?? [];
        const alike = list.filter((x) => x.vendorId === this.vendorId && x.productId === this.productId && hasStickChannel(x));
        return alike.find((x) => x === this.usb) ?? alike.find((x) => x.serialNumber === this.usb.serialNumber) ?? alike[0] ?? null;
    }

    /** Read again: said to the owner before its frames go on. */
    private isBack(): void {
        const quiet = this.hush;
        this.mine = this.hush = false;
        this.away = null;
        this.onBack?.(quiet);
    }

    /** Did a stick or a dial move? The first values are where they stand. In a look one in the centre did not, wherever it came from. */
    private moved(v: number[]): boolean {
        const mid = (x: number): boolean => this.glance !== null && Math.abs(x - 1024) <= RC2_STILL;
        const was = this.stood?.map((x, i) => (mid(v[i]!) ? v[i]! : x)) ?? null;
        if (was && v.every((x, i) => Math.abs(x - was[i]!) <= RC2_STILL)) { this.stood = was; return false; }
        this.stood = v;
        this.movedAt = this.clock();
        return was !== null;
    }

    /**
     * The pilot turned to something else (devices/dji-away.ts): the channel is given back and not looked for until lookAgain(),
     * or Windows could not hand it to DJI's own program. `motors`: they were on, so the return is told. False: it was not read.
     */
    rest(motors: boolean): boolean {
        if (!this.opened && !this.returning) return false;
        if (this.opened && !this.returning) { this.mine = true; this.hush = !motors; }
        if (this.mine) this.away = 'free';
        this.resting = this.close();
        return true;
    }

    private async letGo(ch: StickChannel): Promise<void> {
        await this.usb.releaseInterface(ch.iface).catch(() => undefined);
        await this.usb.close().catch(() => undefined);
    }

    /**
     * Lost while it is read: the same controller (vendor, product) back among the devices this site may open is opened
     * again, by itself, and its frames go on to the same reader. The motors stay off until the pilot starts them.
     */
    private async lookForReturn(first = RC2_RETURN_MS): Promise<void> {
        if (this.returning || !this.hub?.getDevices) return;
        this.returning = true;
        const my = ++this.looks;
        const on = (): boolean => this.returning && my === this.looks;
        // the last look: it is there and the browser may not have it, or the claim gets no answer (no driver for the moment)
        let held = false;
        let since = this.clock() + first;
        const see = (h: boolean): void => { if (h !== held) { held = h; since = this.clock(); } };
        if (this.mine) void this.sayWhatLasts(on, () => ({ held, since }));
        await this.resting;
        for (let ms = first; on(); ms = RC2_RETURN_MS) {
            await this.wait(ms);
            if (!on()) return;
            const d = await this.find();
            if (!d) see(false);
            if (!d || !on()) continue;
            this.usb = d;
            let answered = false;
            void this.wait(CLAIM_MS).then(() => { if (!answered) see(true); });
            try {
                await this.open((s) => { if (s === 'open') { answered = true; see(false); } });
            } catch (e) {
                answered = true;
                see(e instanceof Rc2Error && e.why === 'claim');
                continue; // still starting up, or not free yet: the next look
            }
            if (!on()) { void this.stop('closed', false); return; }
            this.returning = false;
            this.isBack();
        }
    }

    /**
     * Let go by the page itself and not back at once: said only when it has been so for RC2_TAKEN_MS without a change, for Windows may
     * be handing the channel over. There and not to be had: 'taken'. Else (unplugged, switched off), also after 'taken': lost like any other.
     */
    private async sayWhatLasts(on: () => boolean, now: () => { held: boolean; since: number }): Promise<void> {
        while (on() && this.mine) {
            const { held, since } = now();
            const left = since + RC2_TAKEN_MS - this.clock();
            if (left > 0) await this.wait(left);
            else if (held) { this.away = 'taken'; await this.wait(RC2_RETURN_MS); } else {
                this.mine = this.hush = false;
                this.away = null;
                this.onEnd?.('unplug');
            }
        }
    }

    private onDisconnect = (e: { device: unknown }): void => {
        if (e.device === this.usb) void this.stop('unplug', true);
    };

    private async stop(why: 'unplug' | 'error' | 'closed', tell: boolean): Promise<void> {
        if (!this.opened) return;
        const starting = this.answered !== null; // open() still waits for the first answer: it says what is wrong itself
        this.opened = false;
        this.gen++;
        this.answered = null;
        this.inflight = [];
        this.hub?.removeEventListener?.('disconnect', this.onDisconnect);
        const ch = this.ch;
        this.ch = null;
        if (why !== 'unplug' && ch) await this.letGo(ch);
        if (this.glance) { this.glance.end(); return; } // it left during a look nobody knows of
        if (!tell || starting) return;
        this.onEnd?.(why);
        if (why !== 'closed' && this.listeners.size > 0) void this.lookForReturn();
    }

    /** Bulk reads: every stick answer becomes one input report. */
    private async readLoop(gen: number): Promise<void> {
        const reader = new DumlReader();
        while (gen === this.gen && this.ch) {
            let r: { status?: string; data?: DataView | null };
            try {
                r = await this.usb.transferIn(this.ch.epIn, READ_BYTES);
            } catch {
                if (gen === this.gen) void this.stop('error', true);
                return;
            }
            if (gen !== this.gen) return;
            if (!r.data || r.status === 'stall') continue;
            const frames = reader.feed(new Uint8Array(r.data.buffer, r.data.byteOffset, r.data.byteLength));
            this.strange = frames.length === 0 && reader.skipped > 0 && this.heard.length === 0;
            for (const f of frames) {
                if (this.answered && this.heard.length < HEARD_MAX) {
                    const note = frameNote(f);
                    if (!this.heard.includes(note)) this.heard.push(note);
                }
                if (!isStickReply(f) || f.receiver !== RC2.PC) continue; // the controller's unasked frames
                this.unheardSince = null; // it answers (late or not): not silent
                // only the answer to a request still out and younger than RC2_REPLY_MS: the report is stamped on
                // arrival, so an older answer would pass the stale rule with old stick data
                const i = this.inflight.findIndex((q) => q.seq === f.seq);
                const q = i < 0 ? null : this.inflight.splice(i, 1)[0]!;
                if (!q || this.clock() - q.at >= RC2_REPLY_MS) {
                    this.late++;
                    continue;
                }
                const v = stickValues(f);
                if (!v) {
                    this.bad++;
                    continue;
                }
                this.replies++;
                const a = this.answered;
                this.answered = null;
                a?.();
                const moved = this.moved(v);
                const g = this.glance;
                if (g) {
                    if (!g.stay && !moved) { if (++g.still >= RC2_PEEK_FRAMES) g.end(); continue; }
                    g.kept = true;
                    this.glance = null;
                    this.isBack();
                    g.end();
                }
                const ev = { reportId: 0, data: new DataView(rc2Report(v).buffer), timeStamp: this.clock() };
                for (const fn of this.listeners) fn(ev);
            }
        }
    }

    /**
     * A request every RC2_POLL_MS while fewer than RC2_INFLIGHT are out; a request with no answer after RC2_REPLY_MS
     * is given up (counted in unanswered) and frees its slot. Answers do not pace the requests (see RC2_INFLIGHT).
     */
    private async askLoop(gen: number): Promise<void> {
        let last = this.clock();
        this.inflight = [];
        this.unheardSince = null;
        while (gen === this.gen && this.ch) {
            const t0 = this.clock();
            while (this.inflight.length && t0 - this.inflight[0]!.at >= RC2_REPLY_MS) {
                this.inflight.shift();
                this.unanswered++;
            }
            // before the first answer open()'s RC2_FIRST_MS decides (answered is set until then); measured from the
            // first unheard request, so a page whose timers wake rarely (a hidden tab) is not called silent
            if (this.answered === null && this.unheardSince !== null && t0 - this.unheardSince >= RC2_SILENT_MS) {
                void this.stop('error', true);
                return;
            }
            // one request a wake; a wake that came late (a busy page may wake this loop only once a frame) fills every
            // free slot at once, so the answers of one late wake keep coming during the next frame
            const late = t0 - last > 2 * RC2_POLL_MS;
            last = t0;
            const out: Promise<unknown>[] = [];
            while (this.inflight.length < RC2_INFLIGHT && (late || out.length === 0)) {
                this.inflight.push({ seq: this.seq, at: t0 });
                if (this.unheardSince === null) this.unheardSince = t0;
                out.push(this.usb.transferOut(this.ch.epOut, stickRequest(this.seq)));
                this.seq = (this.seq + 1) & 0xffff;
            }
            if (out.length) {
                try {
                    await Promise.all(out);
                } catch {
                    if (gen === this.gen) void this.stop('error', true);
                    return;
                }
                if (gen !== this.gen) return;
            }
            const left = RC2_POLL_MS - (this.clock() - t0);
            if (left > 0) await this.pace(left);
        }
    }
}

/**
 * Review R10: an RC 2 (WebUSB or the RC bridge) that stops on its own, unplugged, switched off or the bridge closed,
 * says so once on the flight view. The stale rule has already stopped the motors; this only names the cause.
 * The flight view listens (app/builtin/hud.ts: hud.flash with usb.rc2.lost, .lostHelper, .back); 'closed' (the page let go) says nothing.
 */
type LostListener = (why: 'unplug' | 'error' | 'back', returns: boolean, device: unknown, quiet: boolean) => void;
const lostListeners = new Set<LostListener>();

export function onRadioLost(fn: LostListener): () => void {
    lostListeners.add(fn);
    return () => { lostListeners.delete(fn); };
}

/**
 * Sets the device's onEnd so that an end the pilot did not choose reaches onRadioLost's listeners, and 'back' when the
 * controller is read again. `returns`: this source looks for the controller by itself (WebUSB; the helper does not). `quiet`: a
 * return with nothing to say (DjiRc2Device.onBack).
 */
export function tellWhenLost(d: { onEnd: ((why: 'unplug' | 'error' | 'closed') => void) | null; onBack?: ((quiet: boolean) => void) | null }): void {
    const returns = 'onBack' in d;
    const tell = (why: 'unplug' | 'error' | 'back', quiet = false): void => { for (const fn of [...lostListeners]) fn(why, returns, d, quiet); };
    d.onEnd = (why) => { if (why !== 'closed') tell(why); };
    if (returns) d.onBack = (quiet) => tell('back', quiet);
}

/**
 * Does a saved profile key name the RC 2 (hidProfileKey: `hid:<vid>:<pid>:DJI RC 2:...`)? Only then a later visit
 * looks for it with findSavedRc2, so no other granted DJI device is opened and asked on page load (review GR-5).
 */
export function namesRc2(keys: readonly string[]): boolean {
    return keys.some((k) => k.startsWith('hid:') && k.includes(`:${RC2_NAME}:`));
}

/**
 * A later visit: an RC 2 the browser already may open (navigator.usb.getDevices(), no chooser, no user gesture) whose
 * profile key has a saved setup. Returns it as a HID choice (HidSource over DjiRc2Device), or null.
 */
export async function findSavedRc2(lookup: (key: string) => Profile | null, hub: UsbHub | null = defaultHub(), claimMs = CLAIM_MS): Promise<Reconnected | null> {
    if (!hub?.getDevices) return null;
    let list: UsbDeviceLike[];
    try {
        list = await hub.getDevices();
    } catch {
        return null;
    }
    for (const d of list.filter(hasStickChannel)) {
        const src = new HidSource();
        try {
            const rc = new DjiRc2Device(d, { hub });
            tellWhenLost(rc);
            // a claim without an answer (no driver on the channel) must not hold the page: given back when it comes, and on
            let claimed = false;
            const opening = rc.open(() => { claimed = true; });
            opening.catch(() => undefined);
            const late = await Promise.race([opening.then(() => false), sleep(claimMs).then(() => !claimed)]);
            if (late) { void rc.close(); continue; }
            await opening;
            await src.open(rc as unknown as HIDDevice);
            const profile = lookup(src.key);
            if (profile) return { kind: 'hid', profile, hid: src };
        } catch { /* claimed elsewhere or silent: the Controls screen handles it */ }
        src.close();
    }
    return null;
}
