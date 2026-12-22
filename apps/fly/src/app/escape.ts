// What Escape does (lane m93-fix, the owner's message 93: the agents walk every pilot's path before he meets it). THE ONE ORDER, for
// the whole page: Escape takes the topmost thing away, exactly one thing a press.
//  1. a small menu, a tip or a question on top (OWN_ESCAPE): it closes itself, its own listener does it;
//  2. the topmost window (app/key-owner.ts windowOpen): the window's own listener, or ui/panel-head.ts closeTop through
//     app/builtin/pause.ts;
//  3. what a feature laid over the flight without a window, in the order of ESCAPE_ORDER below: the feature says with add() how it
//     is taken away, never with a keydown listener of its own;
//  4. nothing of these is up: the key goes on to the course editor (course/editor/warn.ts escTarget) or opens the pause menu.
// The listener is on the window in the capture phase and is made with the flight, before any feature's.
import { windowOpen } from './key-owner';

/** The things of step 3, topmost first. A new one is named here, so the order is read in one place.
 *  making: a course being made (it ends); answer: the course box that says why there is no course (it closes); testFlight: the
 *  course editor's test flight (back to editing; the pause menu stays on key P). All three: app/builtin/course.ts */
export const ESCAPE_ORDER = ['making', 'answer', 'testFlight'] as const;
export type EscapeThing = (typeof ESCAPE_ORDER)[number];

/** What closes itself on Escape and lies over everything else: the mode chip's menu, a tip, the recorder's folder menu, the walls
 *  menu, the editor's menus and questions, a dialog of the browser, and the card of a scene that loads (Cancel). */
export const OWN_ESCAPE = '.mc-pop:not([hidden]), .tip:not([hidden]), .rec-menu:not([hidden]), [data-testid="walls-more"][open], .ce-menu, .life-ask-back, dialog[open], .loading[data-actions]';

const ownUp = (): boolean => typeof document !== 'undefined' && typeof document.querySelector === 'function' && !!document.querySelector(OWN_ESCAPE);

export class EscapeRule {
    private readonly things = new Map<EscapeThing, () => boolean>();

    constructor(private readonly above: () => boolean = () => ownUp() || windowOpen()) {}

    /** `take` takes the thing away and says true; false: it is not up now, the press is for what lies under it */
    add(thing: EscapeThing, take: () => boolean): () => void {
        this.things.set(thing, take);
        return () => {
            if (this.things.get(thing) === take) this.things.delete(thing);
        };
    }

    /** One press: the topmost thing of step 3 goes; null when a window lies over them or none is up. */
    press(): EscapeThing | null {
        if (this.above()) return null;
        return ESCAPE_ORDER.find((x) => this.things.get(x)?.() === true) ?? null;
    }

    attach(target: Pick<Window, 'addEventListener' | 'removeEventListener'> = window): () => void {
        const onKey = (ev: Event): void => {
            const e = ev as KeyboardEvent;
            if (e.code !== 'Escape' || e.repeat || e.defaultPrevented || this.press() === null) return;
            e.preventDefault();
            e.stopImmediatePropagation();
        };
        target.addEventListener('keydown', onKey, true);
        return () => target.removeEventListener('keydown', onKey, true);
    }
}
