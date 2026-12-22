// The strip of small notes about the scene over the flight, bottom centre (v0.9 lane C): the chip for the
// settings a shared link brought (builtin/shared-settings.ts) and the one-time macro hint (builtin/scale.ts).
// One container, so two notes at once stack instead of covering each other; each note is its own element
// with its own buttons. The HUD's flash() is one slot that the next message overwrites, which is why these
// are not flashes: the pilot decides (Keep / Reset, Got it) or the note leaves by itself after a while.
import { h } from '../ui/dom';

/** The container under `ui`, made on first use. */
export function sceneNotes(ui: HTMLElement): HTMLElement {
    let box = ui.querySelector<HTMLElement>(':scope > .scene-notes');
    if (!box) {
        box = h('div', { class: 'scene-notes' });
        ui.append(box);
    }
    return box;
}

/** how often a note's time on the screen is counted */
const TICK_MS = 250;

/** The pilot can see the note: not in the edit view (editor.css), not under a screen or a panel (shared-settings.css). */
const onScreen = (note: HTMLElement): boolean => note.getClientRects().length > 0 && getComputedStyle(note).visibility !== 'hidden';

/** Adds `note` to the strip; it leaves after `ms` on the screen (0: stays until `remove()`). Returns its remover. */
export function addSceneNote(ui: HTMLElement, note: HTMLElement, ms = 0): () => void {
    const box = sceneNotes(ui);
    note.classList.add('scene-note');
    box.append(note);
    let timer = 0;
    const remove = (): void => {
        clearInterval(timer);
        note.remove();
        if (!box.childElementCount) box.remove();
    };
    if (ms > 0) {
        // lane m94-save: only the time the note is seen counts, so one hidden by the course editor is not gone unread
        let left = ms;
        let last = performance.now();
        timer = window.setInterval(() => {
            const now = performance.now();
            if (onScreen(note)) left -= now - last;
            last = now;
            if (left <= 0) remove();
        }, TICK_MS);
    }
    return remove;
}
