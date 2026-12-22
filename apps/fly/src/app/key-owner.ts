// Whose key is it (lane m92-type, the owner's message 92: "I press W, and instead of writing, it moves me in the simulator").
// THE ONE RULE, read by every listener of the page that flies, moves a camera or runs a hotkey:
//  - focus in a field that takes text, a number or a choice: the key is the field's;
//  - a window with such a field is open (the report form, Settings, Scenes, Rooms, the Generate dialog): the key is the window's,
//    wherever its focus is. Escape closes the window. A window that nothing can be lost in may be closed by the key that opened
//    it too (KeyRouter HandlerOptions.own);
//  - lane m93-fix (M6): any other window over the flight (messages, the key list, share, a slider's window, a picker): no hotkey of
//    the simulator runs behind it either. The pause menu is no such window: it lists the hotkeys and its items run on them.
// Readers: devices/keyboard.ts (flying), app/keys.ts (hotkeys and radio switches), course/editor/view-mouse.ts (the edit camera)
// and app/builtin/course.ts (the editor's key table), the full-page key takers of the video export and Fly by Sound.
// tools/bench/test/m92-type.test.ts lists every window keydown listener: a new one has to say how it keeps this rule.

/** Inputs that take no text: a focused slider or checkbox must not swallow R, P or Esc. */
const NOT_TEXT = ['range', 'checkbox', 'radio', 'button', 'submit', 'reset'] as const;

/** Keys typed into a field (import text, settings numbers) are text, not sticks or shortcuts. */
export function typing(el: EventTarget | null): boolean {
    if (typeof HTMLInputElement === 'undefined') return false; // no page (Node tests)
    if (el instanceof HTMLInputElement) return !(NOT_TEXT as readonly string[]).includes(el.type);
    return el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el instanceof HTMLElement && el.isContentEditable);
}

/** The windows over the flight. A closed Fly by Sound start screen is hidden, not removed, so only a shown one counts. */
export const WINDOWS = '.screen.radio, .panel, .screen.drones, .screen.scenes, .sonic-start:not([hidden]), .sonic-menu';

/** Is there an element of this kind on the page? No page (Node tests), no element. */
const onPage = (sel: string): boolean => typeof document !== 'undefined' && typeof document.querySelector === 'function' && !!document.querySelector(sel);

/** A window of its own is up. The course editor is not one: the page's top-row buttons work over it. */
export function windowOpen(): boolean {
    return onPage(WINDOWS);
}

/** A field a person can fill (not a read-only link, not a honeypot, not a hidden file input), as a selector. */
const FILLABLE = `textarea:not([readonly], [tabindex="-1"]), select:not([tabindex="-1"]), input:not([readonly], [tabindex="-1"], [type="file"], [type="hidden"], ${NOT_TEXT.map((t) => `[type="${t}"]`).join(', ')})`;
/** Fly by Sound's start screen and lesson menu are left out: they take the page's keys themselves (sonic/start-screen.ts). */
/** The pause menu is no form, though it holds the video's size (a select): a key shown beside one of its items
 *  is that item (app/menu.ts), P goes on flying. With the focus in that select the key is the select's (typing). */
const FIELD_IN_WINDOW = `:is(.panel:not(.pause-menu), .screen) :is(${FILLABLE})`;

/** A window with a field to fill is up: its keys are never a hotkey, wherever the focus is. */
export function fieldWindowOpen(): boolean {
    return onPage(FIELD_IN_WINDOW);
}

/** The windows that keep the hotkeys off: every one but the pause menu. Fly by Sound's two take the page's keys themselves. */
const OVER_FLIGHT = '.panel:not(.pause-menu), .screen.radio, .screen.drones, .screen.scenes';

/** A window is over the flight: no hotkey runs behind it, but the one that opened the window may close it (KeyRouter own). */
export function hotkeysTaken(): boolean {
    return fieldWindowOpen() || onPage(OVER_FLIGHT);
}

/** The course editor's keys (its camera and its key table) stand aside: a field has the focus, or any window is over the editor. */
export function keysTakenFromEditor(target: EventTarget | null): boolean {
    return typing(target) || windowOpen();
}
