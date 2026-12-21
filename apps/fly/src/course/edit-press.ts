/**
 * Lane fix-overlap-open (train 6): what the edit key (Shift+B) does when the editor cannot open at once.
 *
 * The fault it repairs: on a link course's page (`course=<served id>`) a press made before the scene's course list came
 * back started a random course, the list then forgot the press (`reopenAfter = linkEdit`) and the link's course was
 * dropped because the page was busy with the random one: no editor, no line, the wrong course. A press made while the
 * link's course waited for the walls took the walls' wait from the load the same way.
 *
 * Now a course that is on its way (the link's, a share record's, the scene's default, or a load waiting for the walls)
 * is waited for: the press is kept, a short line says the editor opens when the course is in, and it opens then.
 * Pure: the page passes its state, nothing here reads the DOM.
 */

/** The page's state at the press, as course.ts knows it. */
export interface EditPressState {
    /** the editor is open already */
    editing: boolean;
    /** the Fly by Sound mode: the editor is not offered */
    sonic: boolean;
    /** the scan's walls are in */
    walls: boolean;
    /** a course is laid */
    laid: boolean;
    /** a course is being made, loaded or checked now */
    busy: boolean;
    /** a load (link, share record, default course) waits for the walls to come in */
    loadWaitsWalls: boolean;
    /** the link names a served course and the scene's course list has not come in yet */
    linkListPending: boolean;
    /** the link names a course recipe or a share record that is not laid yet (it waits for the walls) */
    linkWaiting: boolean;
    /** the scene has a default course that will be laid when the list comes in (default-course.ts defaultPlan, list pending) */
    defaultPending: boolean;
}

/**
 * - `none`: nothing to do (the editor is open, or the mode has no editor)
 * - `open`: open the editor on the course laid now
 * - `wait`: keep the press; the editor opens on the course that comes. `line`: the key of the short line to show
 *   (`course.edit.coming` for a course on its way, `course.generating` for one being made); null when a line shows already
 * - `generate`: no course is coming: make one and open the editor on it (the press's old way)
 */
export type EditPressPlan =
    | { kind: 'none' }
    | { kind: 'open' }
    | { kind: 'wait'; line: 'course.edit.coming' | 'course.generating' | null }
    | { kind: 'generate' };

/** A course on its way that the press must wait for instead of making a random one. */
export function courseComing(s: EditPressState): boolean {
    return s.loadWaitsWalls || s.linkListPending || s.linkWaiting || s.defaultPending;
}

export function editPress(s: EditPressState, checking: boolean): EditPressPlan {
    if (s.editing || s.sonic) return { kind: 'none' };
    if (s.walls && s.laid) return { kind: 'open' };
    if (s.busy) return { kind: 'wait', line: checking ? null : courseComing(s) ? 'course.edit.coming' : 'course.generating' };
    if (courseComing(s)) return { kind: 'wait', line: 'course.edit.coming' };
    return { kind: 'generate' };
}

/** When the list came in: a press kept for the list survives it (it was `reopenAfter = linkEdit`, which forgot it). */
export function keepPress(pressed: boolean, linkEdit: boolean): boolean {
    return pressed || linkEdit;
}
