// DJI's own programs keep working while the simulator is open (docs/wip/rc2-setup.md, "Version 1.1.0"): only one program can
// have the controller's stick channel, and a browser that holds it stops Windows from handing it to DJI Assistant 2. So the
// page gives it back when the pilot has turned to something else, and takes it again by itself when he is back (DjiRc2Device
// rest and lookAgain). Never while he flies: motors on and the flight running. The page cannot see which program came to the
// front, so it lets go for any; a quick look at another window ends before the page does anything.
import { djiReading } from './dji-rc2-source';
import type { DjiRc2Device } from './dji-rc2-source';

/** turned away for so long with the motors off: let go (chosen: a DJI program waits no longer than that, a glance is shorter) */
export const AWAY_MS = 1000;
/**
 * The same with the flight paused in the air: after a return the motors stay off, so the drone falls when the flight goes on. A
 * message read in another tab must not cost that; whoever opens DJI Assistant 2 stays longer (estimate).
 */
export const AWAY_PAUSED_MS = 10_000;
/** how often the page looks whether the pilot is there (chosen) */
const LOOK_MS = 250;

export interface AwayOptions {
    /** the motors run */
    motors: () => boolean;
    paused: () => boolean;
    /** the page is in front and has the keyboard */
    here?: () => boolean;
    clock?: () => number;
    controllers?: Iterable<Pick<DjiRc2Device, 'rest' | 'lookAgain'>>;
}

const inFront = (): boolean => document.visibilityState === 'visible' && (typeof document.hasFocus !== 'function' || document.hasFocus());

export class DjiAway {
    /** when he turned away, or flew last while away; -1: he is here */
    private since = -1;
    /** the motors ran when he turned away: a hidden tab stops them by itself, and starts them again when he is back soon */
    private flew = false;
    private readonly rested = new Set<Pick<DjiRc2Device, 'rest' | 'lookAgain'>>();

    constructor(private readonly o: AwayOptions) {}

    /** Look now: on a timer, and at once when the window or the tab changes. */
    readonly look = (): void => {
        const o = this.o;
        if ((o.here ?? inFront)()) {
            this.since = -1;
            for (const d of this.rested) d.lookAgain(0);
            this.rested.clear();
            return;
        }
        const now = (o.clock ?? (() => performance.now()))();
        const motors = o.motors(), paused = o.paused();
        if (this.since < 0 || motors) this.flew = motors;
        else if (!paused) this.flew = false; // landed, or the hidden tab stopped them in a flight that nobody paused
        if (this.since < 0 || (motors && !paused)) { this.since = now; return; }
        if (now - this.since < (this.flew ? AWAY_PAUSED_MS : AWAY_MS)) return;
        for (const d of o.controllers ?? djiReading) if (!this.rested.has(d) && d.rest(this.flew)) this.rested.add(d);
    };
}

/** The page's own: for its whole life. */
export function letGoWhenAway(o: AwayOptions): void {
    const a = new DjiAway(o);
    window.setInterval(a.look, LOOK_MS);
    addEventListener('blur', a.look);
    addEventListener('focus', a.look);
    document.addEventListener('visibilitychange', a.look);
}
