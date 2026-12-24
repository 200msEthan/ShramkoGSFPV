// The old helper program for DJI controllers (tools/rc-bridge) for those who have it (docs/wip/rc2-setup.md): no button,
// the page tries it by itself while the Controls screen is open. Quietly: only while no question of Chrome can come (its
// permission to reach this computer's programs is granted, or this browser has none).
import { Rc2BridgeDevice, lnaStatus } from './dji-rc2-bridge';
import type { PermissionsLike } from './dji-rc2-bridge';

/** the pause between two tries while the program is not running (chosen, not measured) */
export const HELPER_MS = 2000;

export interface HelperOptions {
    ready: (d: Rc2BridgeDevice) => void;
    everyMs?: number;
    permissions?: PermissionsLike | null;
    device?: () => Rc2BridgeDevice;
}

export class HelperWatch {
    private timer: ReturnType<typeof setTimeout> | undefined;
    private trying: Rc2BridgeDevice | null = null;
    private busy = false;
    private stopped = false;
    private readonly permissions: PermissionsLike | null;

    constructor(private readonly o: HelperOptions) {
        this.permissions = o.permissions === undefined ? ((globalThis.navigator as unknown as { permissions?: PermissionsLike } | undefined)?.permissions ?? null) : o.permissions;
    }

    /** Try now and then every `everyMs`, until it connects or stop(). */
    start(): void {
        if (this.stopped || this.busy) return;
        clearTimeout(this.timer);
        void this.once().then((ok) => {
            if (ok || this.stopped || this.busy) return;
            this.timer = setTimeout(() => this.start(), this.o.everyMs ?? HELPER_MS);
        });
    }

    /** One try; true when the sticks come. */
    async once(): Promise<boolean> {
        if (this.stopped || this.busy) return false;
        this.busy = true;
        try {
            const st = await lnaStatus(this.permissions).catch(() => null);
            if (this.stopped || st?.state === 'denied' || st?.state === 'prompt') return false;
            const d = this.o.device?.() ?? new Rc2BridgeDevice();
            this.trying = d;
            await d.open();
            if (this.trying !== d) { void d.close(); return false; }
            this.trying = null;
            this.stop();
            this.o.ready(d);
            return true;
        } catch {
            return false; // not running, or no controller on it
        } finally {
            this.trying = null;
            this.busy = false;
        }
    }

    stop(): void {
        this.stopped = true;
        clearTimeout(this.timer);
        const d = this.trying;
        this.trying = null;
        void d?.close();
    }
}
