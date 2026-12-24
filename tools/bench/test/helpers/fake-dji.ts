// A fake DJI controller on a fake navigator.usb for the Node tests of the one-time setup (docs/wip/rc2-setup.md). The
// controller answers the stick request on its channel(s) FF.43.01 as the owner's RC 2 did; whether the browser may take
// a channel is the bus's `driver` (Windows without the driver refuses the claim), and `replug()` gives a new USBDevice
// object, as the browser does when the device came anew.
import { RC2, buildFrame, parseFrame } from '../../../../packages/input/src/dji-duml';
import type { DumlFrame } from '../../../../packages/input/src/dji-duml';

export const CENTRE = [1024, 1024, 1024, 1024, 1024, 1024];
const sticks = (n: number) => ({ interfaceNumber: n, alternates: [{ interfaceClass: 0xff, interfaceSubclass: 0x43, interfaceProtocol: 0x01, endpoints: [{ endpointNumber: n + 1, direction: 'in' as const, type: 'bulk' }, { endpointNumber: n + 1, direction: 'out' as const, type: 'bulk' }] }] });
const adb = (n: number) => ({ interfaceNumber: n, alternates: [{ interfaceClass: 0xff, interfaceSubclass: 0x42, interfaceProtocol: 0x01, endpoints: [] }] });

export interface FakeDjiShape {
    productId?: number;
    productName?: string;
    serial?: string;
    /** the interface numbers of class FF.43.01 */
    channels?: number[];
    /** the one that answers (default the first) */
    answers?: number;
    /** 'other': the stick request is answered in another layout, a serial number in it */
    layout?: 'ours' | 'other';
}

export class FakeDji {
    readonly vendorId = 0x2ca3;
    readonly productId: number;
    readonly productName: string;
    readonly serialNumber: string | undefined;
    readonly configurations;
    opened = false;
    configuration: { configurationValue: number } | null = null;
    readonly calls: string[] = [];
    values = CENTRE.slice();
    silent = false;
    /** the answers come this long after their request (a busy page reads them late) */
    delayMs = 0;
    /** this object belongs to a device that left the bus: every call fails */
    stale = false;
    private claimed: number | null = null;
    /** a claim that the browser neither takes nor refuses (FakeUsb.hangs) */
    hanging: { res(): void; rej(e: unknown): void } | null = null;
    private queue: Uint8Array[] = [];
    private wake: (() => void) | null = null;

    constructor(readonly bus: FakeUsb, readonly shape: FakeDjiShape = {}) {
        this.productId = shape.productId ?? 0x1021;
        this.productName = shape.productName ?? 'DJI RC 2';
        this.serialNumber = shape.serial;
        this.configurations = [{ configurationValue: 1, interfaces: [...(shape.channels ?? [0]).map(sticks), adb(9)] }];
    }

    private left(): void { if (this.stale) throw Object.assign(new Error('The device was disconnected.'), { name: 'NotFoundError' }); }
    async open(): Promise<void> { this.left(); this.calls.push('open'); this.opened = true; }
    async close(): Promise<void> { this.calls.push('close'); this.opened = false; this.claimed = null; this.queue = []; }
    async selectConfiguration(v: number): Promise<void> { this.left(); this.configuration = { configurationValue: v }; }
    async claimInterface(n: number): Promise<void> {
        this.left();
        this.calls.push(`claim ${n}`);
        if (this.hanging) throw Object.assign(new Error('An operation that changes interface state is in progress.'), { name: 'InvalidStateError' });
        if (!this.bus.driver && this.bus.hangs) {
            await new Promise<void>((res, rej) => { this.hanging = { res, rej }; }).finally(() => { this.hanging = null; });
            this.claimed = n;
            return;
        }
        if (!this.bus.driver) throw Object.assign(new Error('Unable to claim interface.'), { name: 'NetworkError' });
        this.claimed = n;
    }
    async releaseInterface(n: number): Promise<void> { this.calls.push(`release ${n}`); }
    async transferOut(_ep: number, data: Uint8Array): Promise<unknown> {
        this.left();
        const req = parseFrame(data) as DumlFrame;
        if (this.silent || this.claimed !== (this.shape.answers ?? (this.shape.channels ?? [0])[0])) return { status: 'ok' };
        let p = new Uint8Array(19);
        if (this.shape.layout === 'other') p = Uint8Array.from([0, 7, 9, ...new TextEncoder().encode('1ZNBJ5E00C123456'), 1, 2]);
        else this.values.forEach((v, i) => { p[1 + i * 3] = v & 0xff; p[2 + i * 3] = v >> 8; p[3 + i * 3] = i + 1; });
        const give = (): void => { this.queue.push(buildFrame({ sender: RC2.RC, receiver: RC2.PC, seq: req.seq, type: 0x80, set: 6, id: 1, payload: p })); this.wake?.(); };
        if (this.delayMs > 0) setTimeout(give, this.delayMs); else give();
        return { status: 'ok' };
    }
    async transferIn(): Promise<{ status: string; data: DataView }> {
        while (!this.queue.length && !this.stale && this.opened) await new Promise<void>((r) => { this.wake = r; });
        this.left();
        if (!this.queue.length) throw Object.assign(new Error('The transfer was cancelled.'), { name: 'AbortError' });
        return { status: 'ok', data: new DataView(this.queue.shift()!.buffer as ArrayBuffer) };
    }
    leave(tell = true): void {
        this.stale = true; this.opened = false; this.wake?.();
        if (tell) this.hanging?.rej(Object.assign(new Error('The device was disconnected.'), { name: 'NotFoundError' }));
    }
}

type Listener = (e: { device: unknown }) => void;

/** navigator.usb: the devices this site may open, and what the chooser gives */
export class FakeUsb {
    /** without the driver a claim stays open until the driver comes (Chrome 159 on Windows, a channel with no driver at all) */
    hangs = false;
    private hasDriver = true;
    /** the browser may take a channel (Windows' own driver is on it) */
    get driver(): boolean { return this.hasDriver; }
    set driver(v: boolean) { this.hasDriver = v; if (v) for (const d of this.granted) d.hanging?.res(); }
    /** the devices granted to the site and on the bus */
    granted: FakeDji[] = [];
    /** the next chooser's pick; null: closed without a choice */
    pick: FakeDji | null = null;
    /** the filters of every chooser that opened */
    readonly asked: unknown[] = [];
    private fns: { type: string; fn: Listener }[] = [];

    requestDevice(o: unknown): Promise<FakeDji> {
        this.asked.push(o);
        if (!this.pick) return Promise.reject(Object.assign(new Error('No device selected.'), { name: 'NotFoundError' }));
        if (!this.granted.includes(this.pick)) this.granted.push(this.pick);
        return Promise.resolve(this.pick);
    }
    getDevices(): Promise<FakeDji[]> { return Promise.resolve(this.granted.slice()); }
    addEventListener(type: string, fn: Listener): void { this.fns.push({ type, fn }); }
    removeEventListener(type: string, fn: Listener): void { this.fns = this.fns.filter((x) => x.type !== type || x.fn !== fn); }
    emit(type: 'connect' | 'disconnect', device: FakeDji): void { for (const x of this.fns.filter((f) => f.type === type)) x.fn({ device }); }
    listening(type: string): number { return this.fns.filter((x) => x.type === type).length; }

    /** the device leaves the bus */
    unplug(d: FakeDji, tell = true): void { this.granted = this.granted.filter((x) => x !== d); d.leave(tell); this.emit('disconnect', d); }
    /** the same controller comes anew: another USBDevice object */
    replug(d: FakeDji, tell = true): FakeDji {
        if (!d.stale) this.unplug(d);
        const n = new FakeDji(this, d.shape);
        this.granted.push(n);
        if (tell) this.emit('connect', n);
        return n;
    }
}
