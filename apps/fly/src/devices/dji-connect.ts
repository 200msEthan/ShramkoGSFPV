// Connecting a DJI controller with a screen, without a second press (docs/wip/rc2-setup.md). DjiWatch takes the granted
// device again and again, about once a second and at once when the browser says a USB device came or the window gets the
// focus, until its stick channel opens and sticks come; the screen (ui/rc-setup-panel.ts) only shows its state. The
// device is asked for anew every time (getDevices): after Windows changed the driver the old USBDevice object may be
// stale, or still be the right one. DjiSteps is the memory of how far it got: the page's trail and the report say it.
// No DOM: the window's focus comes in through `focus`.
import { trail } from '../app/trail/trail';
import { DjiRc2Device, Rc2Error, hasStickChannel } from './dji-rc2-source';
import type { UsbDeviceLike, UsbHub } from './dji-rc2-source';
import { lookAt, maskSerial } from './usb-look';

/** the pause between two looks (chosen, not measured) */
export const WATCH_MS = 1000;
/**
 * A claim that has said nothing for so long counts as refused, and is kept: on a channel without any driver Chrome 159 for
 * Windows neither takes nor refuses it until a driver comes, and then it is taken (the setup program's rehearsal, GitHub's
 * Windows machines, 2026-12-24). Meanwhile Chrome lets nobody claim or close the device, so a new try could only fail. The
 * time is the rehearsal's own.
 */
export const CLAIM_MS = 1500;
/** an open channel whose attempt never ends (a device leaving at that moment) is given up after this (estimate) */
export const ATTEMPT_MS = 10_000;

/** navigator.usb as the watch needs it */
export interface WatchHub {
    getDevices?(): Promise<UsbDeviceLike[]>;
    addEventListener?(type: 'connect' | 'disconnect', fn: (e: { device: unknown }) => void): void;
    removeEventListener?(type: 'connect' | 'disconnect', fn: (e: { device: unknown }) => void): void;
}

/**
 * What is true now. 'refused': the browser cannot take the channel. 'absent': this site has no such controller now
 * (unplugged, switched off, restarting). 'opening': the channel is ours, no sticks yet. 'silent': it stayed so.
 * 'differs': it answers in a layout we do not read.
 */
export type DjiState = 'refused' | 'absent' | 'opening' | 'silent' | 'differs';

/** The name of the browser's error behind a refused channel (NetworkError, SecurityError), for the report. */
export function errorName(e: unknown): string {
    const c = e instanceof Rc2Error ? e.cause : e;
    return String((c as { name?: string } | undefined)?.name ?? 'Error');
}

/** The steps of one try to connect, each once in a row with how long it lasted; also written into the page's trail. */
export class DjiSteps {
    private readonly list: { step: string; at: number; n: number }[] = [];
    /** what the controller answered when it was no stick answer of ours (DjiRc2Device.heard) */
    heard: readonly string[] = [];
    private readonly t0: number;
    constructor(private readonly clock: () => number = () => performance.now()) { this.t0 = clock(); }

    /** A step reached. The same one again (the watch, once a second) is only counted. */
    add(step: string, d: Record<string, unknown> = {}): void {
        const last = this.list[this.list.length - 1];
        if (last?.step === step) { last.n++; return; }
        this.list.push({ step, at: this.clock() - this.t0, n: 1 });
        trail.add('input', `dji: ${step}`, d);
    }

    get last(): string { return this.list[this.list.length - 1]?.step ?? ''; }

    /** The report's lines: "Steps: picked 0.0 s, claim refused (NetworkError) 0.1 s x14". */
    lines(): string[] {
        if (!this.list.length) return [];
        const steps = this.list.slice(-12).map((s) => `${s.step} ${(s.at / 1000).toFixed(1)} s${s.n > 1 ? ` x${s.n}` : ''}`);
        return [`Steps: ${steps.join(', ')}`, ...this.heard.map((h) => `Answer: ${maskSerial(h)}`)];
    }
}

/** Is this a controller to open: DJI's stick channel, and by its name no goggles. */
export function isDjiController(d: UsbDeviceLike): boolean {
    return hasStickChannel(d) && lookAt(d).verdict === 'rc2';
}

const defaultHub = (): WatchHub | null => (globalThis.navigator as unknown as { usb?: WatchHub } | undefined)?.usb ?? null;

/** The controllers this site may open now, with no question. */
export async function grantedDji(hub: WatchHub | null = defaultHub()): Promise<UsbDeviceLike[]> {
    if (!hub?.getDevices) return [];
    return (await hub.getDevices().catch(() => [] as UsbDeviceLike[])).filter(isDjiController);
}

export interface WatchOptions {
    /** the controller the pilot picked, or one granted before */
    device: UsbDeviceLike;
    steps: DjiSteps;
    /** the state changed, or an attempt ended the same way */
    say: (s: DjiState, error: string | null) => void;
    /** sticks came: the open device, ready for HidSource */
    ready: (d: DjiRc2Device) => void;
    hub?: WatchHub | null;
    everyMs?: number;
    claimMs?: number;
    attemptMs?: number;
    /** the window's focus (default the page's window) */
    focus?: { addEventListener(t: 'focus', fn: () => void): void; removeEventListener(t: 'focus', fn: () => void): void } | null;
    make?: (d: UsbDeviceLike, hub: WatchHub | null) => DjiRc2Device;
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export class DjiWatch {
    private device: UsbDeviceLike;
    private readonly hub: WatchHub | null;
    private readonly focus: WatchOptions['focus'];
    private timer: ReturnType<typeof setTimeout> | undefined;
    private trying: DjiRc2Device | null = null;
    private busy = false;
    private again = false;
    /** a claim without an answer: look at the bus now, not at the next second */
    private wake: (() => void) | null = null;
    private stopped = false;
    state: DjiState | null = null;

    constructor(private readonly o: WatchOptions) {
        this.device = o.device;
        this.hub = o.hub === undefined ? defaultHub() : o.hub;
        this.focus = o.focus === undefined ? (typeof addEventListener === 'function' ? (globalThis as unknown as NonNullable<WatchOptions['focus']>) : null) : o.focus;
        this.hub?.addEventListener?.('connect', this.now);
        this.focus?.addEventListener('focus', this.now);
    }

    /** Look now (a press, a USB device that came, the window in front again); during a look: once more right after it. */
    readonly now = (): void => {
        if (this.stopped) return;
        if (this.busy) { this.again = true; this.wake?.(); return; }
        clearTimeout(this.timer);
        void this.look();
    };

    stop(): void {
        if (this.stopped) return;
        this.stopped = true;
        clearTimeout(this.timer);
        this.hub?.removeEventListener?.('connect', this.now);
        this.focus?.removeEventListener('focus', this.now);
        const d = this.trying;
        this.trying = null;
        void d?.close(); // a claim still without an answer: given back when the browser takes it (DjiRc2Device.open)
    }

    private set(s: DjiState, error: string | null = null): void {
        this.state = s;
        this.o.say(s, error);
    }

    /** The picked controller as the browser has it now; without getDevices the object of the pick. */
    private async find(): Promise<UsbDeviceLike | null> {
        if (!this.hub?.getDevices) return this.device;
        const list = await grantedDji(this.hub);
        const same = (d: UsbDeviceLike): boolean => d.vendorId === this.device.vendorId && d.productId === this.device.productId;
        return list.find((d) => d === this.device) ?? list.find(same) ?? null;
    }

    private async look(): Promise<void> {
        this.busy = true;
        this.again = false;
        const d = await this.find();
        if (this.stopped) return;
        if (!d) { this.o.steps.add('not on USB'); this.set('absent'); } else {
            this.device = d;
            await this.attempt(d);
        }
        if (this.stopped) return;
        this.busy = false;
        if (this.again) { this.now(); return; }
        // it answered in another layout: it will again, until it is plugged in anew
        if (this.state !== 'differs') this.timer = setTimeout(this.now, this.o.everyMs ?? WATCH_MS);
    }

    private async attempt(d: UsbDeviceLike): Promise<void> {
        const steps = this.o.steps;
        const rc = this.o.make?.(d, this.hub) ?? new DjiRc2Device(d, { hub: this.hub as UsbHub | null });
        this.trying = rc;
        try {
            let openAt = 0;
            const done = rc.open((s) => {
                if (this.trying !== rc) return;
                openAt ||= performance.now();
                steps.add(s === 'open' ? 'channel open' : 'first sticks');
                if (s === 'open' && this.state !== 'silent') this.set('opening');
            });
            const ended = done.then(() => true, () => true);
            for (let ms = this.o.claimMs ?? CLAIM_MS; ; ms = this.o.everyMs ?? WATCH_MS) {
                if (await Promise.race([ended, sleep(ms).then(() => false), new Promise<false>((r) => { this.wake = () => r(false); })])) break;
                if (this.trying !== rc) return; // stopped
                if (!openAt) {
                    steps.add('claim without an answer');
                    this.set('refused', 'NoAnswer');
                    if (await this.find() === d || this.trying !== rc) continue;
                } else if (performance.now() - openAt < (this.o.attemptMs ?? ATTEMPT_MS)) continue;
                else { steps.add('no end of the attempt'); this.set('refused', 'Timeout'); }
                // the device left the bus or came as another object: this attempt can only fail
                this.trying = null;
                void rc.close();
                this.again ||= !openAt;
                return;
            }
            await done;
            if (this.trying !== rc) { void rc.close(); return; }
            this.trying = null;
            this.stop();
            this.o.ready(rc);
        } catch (e) {
            if (this.trying !== rc) return;
            const why = e instanceof Rc2Error ? e.why : 'claim';
            if (why === 'silent' && rc.late > 0) {
                // it does answer, but the page is too busy to read the answers in time (a scan still loading): not a
                // controller to switch on, only another look
                steps.add('answers come too late');
                this.set('opening');
            } else if (why === 'silent' || why === 'differs') {
                steps.heard = rc.heard;
                steps.add(why === 'silent' ? 'no sticks' : 'answers in another layout');
                this.set(why);
            } else {
                const name = errorName(e);
                steps.add(`claim refused (${name})`, { error: name });
                this.set('refused', name);
            }
        } finally {
            this.wake = null;
            if (this.trying === rc) this.trying = null;
        }
    }
}
