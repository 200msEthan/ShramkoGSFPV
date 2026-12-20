// The pilot's own start on a scan (lane p-start, decision 2; the pilots' queue N-20261023-0001, R-20261121-0002 B).
// One row of the pause menu, beside "Choose a scan" (pause.ts adds it): "Start here" keeps the craft's place and
// heading for THIS scan in this browser (the setting scene.start, per scan); key R, the automatic respawn 'start' and
// the next visit of the scan start there. Once he has one, the row reads "Use the scan's own start" and drops it.
// A place inside a wall, over no scan or in a closed pocket is refused with the reason and the next step. Nothing is
// sent anywhere: a start offered to every pilot (with the owner's review) is the server lane's (docs/wip/p-start.md,
// "For the lead": the contract).
import type { PilotStart, PrefsStore } from '@gsfpv/prefs';
import type { FlightSession, PilotStartRefusal } from '../../session';
import { t } from '../../i18n';
import type { FlightContext } from '../context';

/** the setting that keeps the pilot's own start, per scan (packages/prefs defs/scene.ts) */
export const START_SETTING = 'scene.start';

/** what the row did, or why not (each one a line of the start namespace: startHereText) */
export type StartHereResult =
    | { did: 'kept'; start: PilotStart; course?: true }
    | { did: 'dropped'; course?: true }
    | { did: 'refused'; why: PilotStartRefusal | 'version' };

/** what a visit did with a kept start: used, nothing kept, a course's start stands, or not used (and why) */
export type KeptStartResult =
    | { did: 'used' }
    | { did: 'none' }
    | { did: 'course' }
    | { did: 'not-used'; why: PilotStartRefusal | 'version' };

/** the session's side of the row (FlightSession; a fake in the tests) */
export type StartHereSession = Pick<FlightSession, 'pilotStartHere' | 'usePilotStart' | 'respawnStart' | 'rebuildSim' | 'spawnFrom' | 'presetId' | 'overrides'> & { scene: { id: string } };

/** the pilot's own start kept for scan `sceneId`, or null */
export function keptStart(prefs: Pick<PrefsStore, 'get'>, sceneId: string): PilotStart | null {
    return prefs.get<PilotStart | null>(START_SETTING, { scene: sceneId }) ?? null;
}

/** the row's label key: "Start here", or "Use the scan's own start" once he has a start of his own on this scan */
export function startHereLabelKey(prefs: Pick<PrefsStore, 'get'>, sceneId: string): 'start.here' | 'start.useScan' {
    return keptStart(prefs, sceneId) ? 'start.useScan' : 'start.here';
}

/**
 * The row picked. No start of his own: the craft's pose now is kept for this scan and becomes the start (the craft stays
 * where it is), or the refusal. A start of his own: it is dropped and the craft goes to the scan's own start (key R's
 * 'start' respawn), so he sees where that is. Integration car 13 (the seam with car 16's courses): while a course is on,
 * key R starts before its gate 1 as before, so the choice is kept or dropped for the time without a course while the
 * craft and key R's start stay where they are (course: true; the line says so); startWithoutCourse applies it then.
 */
export function pressStartHere(s: StartHereSession, prefs: Pick<PrefsStore, 'get' | 'set' | 'reset'>): StartHereResult {
    const id = s.scene.id;
    const courseOn = s.spawnFrom === 'course';
    if (keptStart(prefs, id)) {
        prefs.reset(START_SETTING, { scene: id });
        if (courseOn) return { did: 'dropped', course: true };
        s.usePilotStart(null);
        s.respawnStart();
        return { did: 'dropped' };
    }
    const here = s.pilotStartHere();
    if (!here.ok) return { did: 'refused', why: here.why };
    if (courseOn) {
        prefs.set(START_SETTING, here.start, { scene: id });
        return { did: 'kept', start: keptStart(prefs, id) ?? here.start, course: true };
    }
    const why = s.usePilotStart(here.start);
    if (why) return { did: 'refused', why };
    prefs.set(START_SETTING, here.start, { scene: id });
    // what was kept, as the setting's validator stored it
    return { did: 'kept', start: keptStart(prefs, id) ?? here.start };
}

/**
 * A session on a scan (the first one, a scene switch, a reload): the kept start becomes the start and the first life
 * starts there. A course already placed keeps its start before gate 1. A start that does not pass the checks now is
 * left kept (the pilot's work is not deleted without asking) and the scan's own start is used; the line says so.
 */
export function useKeptStart(s: StartHereSession, prefs: Pick<PrefsStore, 'get'>): KeptStartResult {
    const kept = keptStart(prefs, s.scene.id);
    if (!kept) return { did: 'none' };
    if (s.spawnFrom === 'course') return { did: 'course' };
    const why = s.usePilotStart(kept);
    if (why) return { did: 'not-used', why };
    s.rebuildSim(s.presetId, s.overrides);
    return { did: 'used' };
}

/**
 * Integration car 13: the course went off (Course off, a course the pilot hid, a course closed). Key R's start was the
 * course's straight before gate 1; it goes back to the pilot's own start of this scan when he kept one that passes the
 * checks now, else to the scan's own. The craft does not move. Nothing happens when the start is not a course's.
 */
export function startWithoutCourse(s: Pick<StartHereSession, 'spawnFrom' | 'usePilotStart'> & { scene: { id: string } }, prefs: Pick<PrefsStore, 'get'>): void {
    if (s.spawnFrom !== 'course') return;
    const kept = keptStart(prefs, s.scene.id);
    if (kept && s.usePilotStart(kept) === null) return;
    s.usePilotStart(null);
}

/** the one line the page shows for a result (packages/i18n/locales/fly/start) */
export function startHereText(r: StartHereResult | KeptStartResult): string | null {
    switch (r.did) {
        case 'kept': return t(r.course ? 'start.keptCourse' : 'start.kept');
        case 'dropped': return t(r.course ? 'start.droppedCourse' : 'start.dropped');
        case 'refused': return t(`start.refused.${r.why}`);
        case 'used': return t('start.used');
        case 'not-used': return t(r.why === 'version' ? 'start.notUsed.version' : 'start.notUsed.place');
        default: return null;
    }
}

/** how long the line stays (ms): long enough to read a sentence and its next step */
const SAY_MS = 7000;

/** The row (pause.ts puts it in the menu, beside "Choose a scan") and the use of the kept start in every session. */
export function addStartHereRow(ctx: FlightContext): () => void {
    const attach = (s: FlightSession): void => {
        const r = useKeptStart(s, ctx.prefs);
        const text = startHereText(r);
        if (text) ctx.hud.flash(text, SAY_MS);
    };
    attach(ctx.session);
    const offSession = ctx.events.on('session', attach);
    const offItem = ctx.menu.add({
        id: 'pause.startHere', action: null, labelKey: 'start.here', order: 31, section: 'scene',
        label: () => t(startHereLabelKey(ctx.prefs, ctx.session.scene.id)),
        run: () => {
            const text = startHereText(pressStartHere(ctx.session, ctx.prefs));
            if (text) ctx.hud.flash(text, SAY_MS);
        }
    });
    return () => {
        offItem();
        offSession();
    };
}
