// DJI's own programs keep working while the simulator is open (docs/wip/rc2-setup.md, "Version 1.1.0"): only one program can
// have the controller's stick channel, and a browser that holds it stops Windows from handing it to DJI Assistant 2. So the
// page gives it back when the pilot has turned to something else, and takes it again by itself when he is back (DjiRc2Device
// rest and lookAgain). Never while he flies: motors on and the flight running. The page cannot see which program came to the
// front, so it lets go for any; a quick look at another window ends before the page does anything.
//
// In view without the keyboard is another case than a hidden tab: a pilot in goggles, or one who streams, flies there with a
// program for that in front and cannot click. His sticks tell the two apart: the page lets go only when they stand still, and
// looks every few seconds whether they moved (peek); a stick moved brings the controller back with no click.
import { djiReading } from './dji-rc2-source';
import type { DjiRc2Device } from './dji-rc2-source';

/** turned away for so long with the motors off: let go (chosen: a DJI program waits no longer than that, a glance is shorter) */
export const AWAY_MS = 1000;
/**
 * The same with the flight paused in the air: after a return the motors stay off, so the drone falls when the flight goes on. A
 * message read in another tab must not cost that; whoever opens DJI Assistant 2 stays longer (estimate).
 */
export const AWAY_PAUSED_MS = 10_000;
/** in view but not in front: let go only when no stick or dial has moved for so long (chosen by the lead, 2026-12-24) */
export const STILL_MS = 3000;
/**
 * And between two looks at them so long at least, counted from the end of one to the start of the next: the setup program's service
 * looks once a second whether it may hand the channel over (chosen by the lead).
 */
export const PEEK_EVERY_MS = 3000;
/** how often the page looks whether the pilot is there (chosen) */
const LOOK_MS = 250;

export interface AwayOptions {
    /** the motors run */
    motors: () => boolean;
    paused: () => boolean;
    /** the page is in front and has the keyboard */
    here?: () => boolean;
    /** it is in view at least */
    seen?: () => boolean;
    clock?: () => number;
    controllers?: Iterable<Controller>;
}
type Controller = Pick<DjiRc2Device, 'rest' | 'lookAgain' | 'peek' | 'stillMs'>;

const inView = (): boolean => document.visibilityState === 'visible';
const inFront = (): boolean => inView() && (typeof document.hasFocus !== 'function' || document.hasFocus());

export class DjiAway {
    /** when he turned away, or flew last while away; -1: he is here */
    private since = -1;
    /** the motors ran when he turned away: a hidden tab stops them by itself, and starts them again when he is back soon */
    private flew = false;
    /** the controllers let go of, and when to look at their sticks next (Infinity: during such a look) */
    private readonly rested = new Map<Controller, number>();
    private readonly clock: () => number;

    constructor(private readonly o: AwayOptions) {
        this.clock = o.clock ?? (() => performance.now());
    }

    /** Look now: on a timer, and at once when the window or the tab changes. */
    readonly look = (): void => {
        const o = this.o;
        if ((o.here ?? inFront)()) {
            this.since = -1;
            for (const d of this.rested.keys()) d.lookAgain(0);
            this.rested.clear();
            return;
        }
        const now = this.clock();
        const seen = (o.seen ?? inView)();
        if (seen) for (const [d, at] of this.rested) if (now >= at) void this.peek(d);
        const motors = o.motors(), paused = o.paused();
        if (this.since < 0 || motors) this.flew = motors;
        else if (!paused) this.flew = false; // landed, or the hidden tab stopped them in a flight that nobody paused
        if (this.since < 0 || (motors && !paused)) { this.since = now; return; }
        if (now - this.since < (this.flew ? AWAY_PAUSED_MS : AWAY_MS)) return;
        for (const d of o.controllers ?? djiReading) {
            if (this.rested.has(d) || (seen && d.stillMs < STILL_MS)) continue;
            if (d.rest(this.flew)) this.rested.set(d, now + PEEK_EVERY_MS);
        }
    };

    private async peek(d: Controller): Promise<void> {
        this.rested.set(d, Infinity);
        const kept = await d.peek();
        if (this.rested.get(d) !== Infinity) return; // the pilot came back meanwhile
        if (kept) this.rested.delete(d);
        else this.rested.set(d, this.clock() + PEEK_EVERY_MS);
    }
}

/** the flight the page is in; while a scan loads there is none, so nothing flies */
const flight: Pick<AwayOptions, 'motors' | 'paused'> = { motors: () => false, paused: () => false };
const page = new DjiAway({ motors: () => flight.motors(), paused: () => flight.paused() });
let timer: number | undefined;

/** The page's own, for its whole life: from the first look for a controller on, and with `f` once the flight is there. */
export function letGoWhenAway(f?: Pick<AwayOptions, 'motors' | 'paused'>): void {
    if (f) Object.assign(flight, f);
    window.clearInterval(timer);
    timer = window.setInterval(page.look, LOOK_MS);
    // the same function a second time is not added again
    addEventListener('blur', page.look);
    addEventListener('focus', page.look);
    document.addEventListener('visibilitychange', page.look);
}
