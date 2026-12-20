// Lane m90-gen S1 (the owner's message 90, 2026-12-20: "the moment I pressed Ctrl-Shift-G should be taken as the place to
// generate in"): the place of a course is read at the PRESS (apps/fly/src/course/anchor.ts CoursePress), carried through the
// dialog, the walls build and the scene-size wait, and is the anchor the job gets even when the drone flew on meanwhile.
// Ctrl+Shift+G (the owner's chord) runs the same action as Shift+G and is kept from the browser (find previous).
// Negative control: on 289a80fe anchor.ts has no CoursePress / anchorOf and Ctrl chords are never routed.
import { beforeAll, describe, expect, it } from 'vitest';
import { S } from '@gsfpv/sim-core';
import { rescaleAround } from '@gsfpv/collision';
import { CoursePress, anchorOf, FROM_PILOT, type AnchorFrom } from '../../../apps/fly/src/course/anchor';
import { actionFor } from '../../../packages/prefs/src/keymap';
import { KeyRouter } from '../../../apps/fly/src/app/keys';

const SPAWN = [10.4, 2.6, -7.5];
const ID = { s: 1, t: [0, 0, 0] };

function sim(x: number, y: number, z: number, hold = 0): Float64Array {
    const s = new Float64Array(64);
    s[S.px] = x; s[S.py] = y; s[S.pz] = z; s[S.hold] = hold;
    return s;
}

/** the flight's hold, counted */
function flight() {
    const log: string[] = [];
    return { log, hold: { pause: () => void log.push('pause'), resume: () => void log.push('resume') } };
}

/** A job that waits like generate() does: the walls first, then the scene size, then it is sent with the anchor of then. */
function waitingJob(p: CoursePress, from: AnchorFrom, waits: (() => void)[], now: () => { s: Float64Array; frame: { s: number; t: number[] } }) {
    const sent: (readonly number[] | null)[] = [];
    const go = (): void => {
        if (!p.live(from)) return;
        const n = now();
        sent.push(anchorOf(from, n.s, SPAWN, n.frame));
    };
    // walls, then the scene size: each wait is a step the test runs later, while the drone flies on
    waits.push(() => waits.push(go));
    return sent;
}

describe('m90-gen: the course grows from the place of the press', () => {
    it('the place read at the press is the anchor the job gets after the walls and the scene-size waits, though the drone flew 80 m on', () => {
        const f = flight();
        const p = new CoursePress(f.hold);
        let drone = sim(40.6, 5.2, -7.49);
        const from = p.press(drone, SPAWN, ID);
        p.hold();
        const waits: (() => void)[] = [];
        const sent = waitingJob(p, from, waits, () => ({ s: drone, frame: ID }));
        drone = sim(120.2, 9, -30); // the flight went on (the old code read the place here)
        waits.shift()!(); // the walls came
        drone = sim(140, 9, -50);
        waits.shift()!(); // the scene size came
        expect(sent).toEqual([[41, 5, -7]]);
        // the place of now (the old rule, FROM_PILOT) would be the drone's later place
        expect(anchorOf(FROM_PILOT, drone, SPAWN, ID)).toEqual([140, 9, -50]);
        p.laid();
        expect(f.log).toEqual(['pause', 'resume']);
    });

    it('parked on the spawn at the press: the spawn', () => {
        const p = new CoursePress(flight().hold);
        const from = p.press(sim(SPAWN[0]!, SPAWN[1]!, SPAWN[2]!, 1), SPAWN, ID);
        expect(anchorOf(from, sim(99, 9, 9), SPAWN, ID)).toEqual([10, 3, -7]);
    });

    it('a Scene size set between the press and the job carries the pressed scene point into the new flown frame', () => {
        const p = new CoursePress(flight().hold);
        const from = p.press(sim(20, 4, -10), SPAWN, ID);
        // rescaled round the drone where it was pressed: that point stays where it is
        expect(anchorOf(from, sim(0, 0, 0), SPAWN, rescaleAround(ID as never, 2, [20, 4, -10]))).toEqual([20, 4, -10]);
        // rescaled round another place Q: the pressed point P goes to Q + 2 (P - Q)
        expect(anchorOf(from, sim(0, 0, 0), SPAWN, rescaleAround(ID as never, 2, [10, 0, 0]))).toEqual([30, 8, -20]);
    });

    it('Esc while the job waits: the press builds nothing and the flight goes on; a later press builds', () => {
        const f = flight();
        const p = new CoursePress(f.hold);
        const drone = sim(40, 5, -7);
        const first = p.press(drone, SPAWN, ID);
        p.hold();
        p.hold(); // one hold, however often asked
        const waits: (() => void)[] = [];
        const sent = waitingJob(p, first, waits, () => ({ s: drone, frame: ID }));
        p.cancel();
        while (waits.length) waits.shift()!();
        expect(sent).toEqual([]);
        expect(f.log).toEqual(['pause', 'resume']);
        expect(p.held).toBe(false);
        const second = p.press(drone, SPAWN, ID);
        expect(p.live(second)).toBe(true);
        expect(p.live({ kind: 'named', anchor: [1, 2, 3] })).toBe(true);
        // a link's named place stays as it is
        expect(anchorOf({ kind: 'named', anchor: [1, 2, 3] }, drone, SPAWN, ID)).toEqual([1, 2, 3]);
        expect(anchorOf({ kind: 'named', anchor: null }, drone, SPAWN, ID)).toBeNull();
    });
});

class FakeElement { isContentEditable = false; }
beforeAll(() => {
    Object.assign(globalThis, { HTMLElement: FakeElement, HTMLInputElement: class extends FakeElement {}, HTMLTextAreaElement: class extends FakeElement {}, HTMLSelectElement: class extends FakeElement {} });
});

describe('m90-gen: Ctrl+Shift+G is the course key too', () => {
    it('Ctrl+Shift+G runs course.generate; other Ctrl chords stay the browser\'s', () => {
        expect(actionFor({ code: 'KeyG', shiftKey: true, ctrlKey: true }, 'flight')).toBe('course.generate');
        expect(actionFor({ code: 'KeyG', shiftKey: true }, 'flight')).toBe('course.generate');
        expect(actionFor({ code: 'KeyR', shiftKey: false, ctrlKey: true }, 'flight')).toBeNull();
        expect(actionFor({ code: 'KeyP', shiftKey: false, ctrlKey: true }, 'flight')).toBeNull();
        expect(actionFor({ code: 'KeyG', shiftKey: true, ctrlKey: true, altKey: true }, 'flight')).toBeNull();
    });

    it('the router runs it and keeps the browser from its own use of the chord', () => {
        const r = new KeyRouter({});
        let runs = 0;
        r.on('course.generate', () => void runs++);
        let prevented = 0;
        const ev = (ctrlKey: boolean) => ({ code: 'KeyG', shiftKey: true, ctrlKey, altKey: false, metaKey: false, repeat: false, target: null, preventDefault: () => void prevented++ }) as unknown as KeyboardEvent;
        expect(r.route(ev(true))).toBe('course.generate');
        expect(prevented).toBe(1);
        expect(r.route(ev(false))).toBe('course.generate');
        expect(prevented).toBe(1);
        expect(runs).toBe(2);
    });
});
