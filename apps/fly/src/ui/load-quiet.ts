// Lane c24-load: who is slow when no byte comes, the server or this page. A page whose frames take seconds takes in what
// has arrived only between them, so a long wait there says nothing about the server. The loading card's own timer is the
// measure: when it comes on time the page was free to take data, when it comes late the page was busy for the rest.

/** The card's timer period, ms. */
export const TICK_MS = 250;
/** no byte for this long is worth a line on the card */
export const QUIET_MS = 10_000;

export type SlowOne = 'server' | 'page';

export class LoadQuiet {
    private last: number;
    private since = 0;
    private free = 0;

    constructor(now: number) {
        this.last = now;
    }

    /**
     * A tick of the card's timer. `since`: when the wait began (the last byte, or the start of the stage before the first one).
     * `hidden`: the browser slows the timers of a tab nobody looks at; that is not a busy page.
     */
    tick(now: number, since: number, hidden: boolean): void {
        const dt = Math.max(0, now - this.last);
        this.last = now;
        if (since !== this.since) {
            this.since = since;
            this.free = 0;
        }
        this.free += hidden || dt <= 2 * TICK_MS ? dt : TICK_MS;
    }

    /** ms the page was free to take data since the wait began */
    get freeMs(): number {
        return this.free;
    }

    /**
     * Who is slow after `quietMs` without a byte; null: not long enough to say anything. The server only when the page was free
     * for QUIET_MS and for most of the wait (two ticks of slack: a report comes between two ticks).
     */
    slow(quietMs: number): SlowOne | null {
        if (quietMs < QUIET_MS) return null;
        return this.free + 2 * TICK_MS >= Math.max(QUIET_MS, quietMs / 2) ? 'server' : 'page';
    }
}
