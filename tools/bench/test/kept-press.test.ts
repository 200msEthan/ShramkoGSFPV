// Lane fix-early-keys (train 6): a course press made early is never dropped and never answered with a random course
// (apps/fly/src/course/kept-press.ts), and the scene's course list is asked while the scan loads (course/store.ts
// askListEarly, builtin/course-lazy.ts preloadCourse, app/flight.ts). Fails on 73e3b096: kept-press.ts and askListEarly did
// not exist, the menu's list items were disabled before the list, and the Generate press saw a load as a making.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { busyForDialog, KeptListPress, listPress, overLoad } from '../../../apps/fly/src/course/kept-press';
import { askListEarly, CourseStore, type Fetch } from '../../../apps/fly/src/course/store';

const src = (p: string): string => readFileSync(new URL(`../../../apps/fly/src/${p}`, import.meta.url), 'utf8');
const listBody = (id: string): Response => new Response(JSON.stringify({ v: 1, tracks: [{ id: `${id}-ca576231`, version: 1 }] }), { status: 200 });

describe('listPress: Shift+T and the menu list items before the list', () => {
    const pending = { listPending: true, laid: false, courseComing: false };
    it('keeps the press with a line while the list is on its way (it laid a random course, or the item said nothing)', () => {
        for (const a of ['toggle', 'load', 'list'] as const) expect(listPress(a, pending)).toEqual({ kind: 'keep', line: 'course.list.coming' });
    });
    it('Shift+T with the link course on its way lets it come (no random course in its place)', () => {
        expect(listPress('toggle', { ...pending, courseComing: true })).toEqual({ kind: 'coming', line: 'course.coming' });
    });
    it('Shift+T on a laid course hides it at once; with the list in, every press is done now', () => {
        expect(listPress('toggle', { ...pending, laid: true })).toEqual({ kind: 'now' });
        for (const a of ['toggle', 'load', 'list'] as const) expect(listPress(a, { listPending: false, laid: false, courseComing: false })).toEqual({ kind: 'now' });
    });
    it('the kept press is the latest one, given back once', () => {
        const k = new KeptListPress();
        k.keep('load');
        k.keep('list');
        expect(k.waiting).toBe('list');
        expect(k.take()).toBe('list');
        expect(k.take()).toBeNull();
        k.keep('toggle');
        k.drop();
        expect(k.take()).toBeNull();
    });
});

describe('overLoad: a chosen course over a job in progress', () => {
    it('a load gives way to the pilot and to the room (the room\'s course was dropped while the link course loaded)', () => {
        expect(overLoad('load', 'pilot')).toBe('replace');
        expect(overLoad('load', 'room')).toBe('replace');
    });
    it('the pilot\'s own making goes on; the room\'s course replaces it; a free page lays at once', () => {
        expect(overLoad('make', 'pilot')).toBe('wait');
        expect(overLoad('make', 'room')).toBe('replace');
        expect(overLoad('none', 'pilot')).toBe('go');
    });
    it('the Generate dialog opens over a load (Shift+G said nothing), not over a making', () => {
        expect(busyForDialog('load')).toBe(false);
        expect(busyForDialog('none')).toBe(false);
        expect(busyForDialog('make')).toBe(true);
    });
});

describe('askListEarly: the list asked while the scan loads', () => {
    it('the first list() takes the early answer without a second request, once; a fresh one asks again', async () => {
        let early = 0, late = 0;
        askListEarly('d752c7bd', new CourseStore((async () => { early++; return listBody('d752c7bd'); }) as Fetch));
        const store = new CourseStore((async () => { late++; return listBody('d752c7bd'); }) as Fetch);
        expect((await store.list('d752c7bd')).map((r) => r.id)).toEqual(['d752c7bd-ca576231']);
        expect([early, late]).toEqual([1, 0]);
        await store.list('d752c7bd');
        expect(late).toBe(1);
        askListEarly('eb5f51dc', new CourseStore((async () => { early++; return listBody('eb5f51dc'); }) as Fetch));
        await store.list('eb5f51dc', true);
        expect([early, late]).toEqual([2, 2]);
    });
    it('a scene id the server does not keep is not asked', async () => {
        let n = 0;
        askListEarly('Not-A-Scene', new CourseStore((async () => { n++; return listBody('x'); }) as Fetch));
        expect(n).toBe(0);
    });
    it('the page asks it before the scan (flight.ts preloadCourse before FlightSession.start; the chunk passes it on)', () => {
        const flight = src('app/flight.ts');
        expect(flight).toMatch(/preloadCourse\(sceneId\)/);
        expect(flight.indexOf('preloadCourse(sceneId)')).toBeLessThan(flight.indexOf('FlightSession.start('));
        expect(src('app/builtin/course-lazy.ts')).toMatch(/askListEarly\(sceneId\)/);
        expect(src('app/builtin/course.ts')).toMatch(/export \{ askListEarly \} from '..\/..\/course\/store'/);
    });
});

describe('course.ts wiring (73e3b096: the items were disabled before the list, the adopt and the build did not end a load)', () => {
    const c = src('app/builtin/course.ts');
    it('the menu list items take the press before the list and keep it', () => {
        expect(c).toMatch(/run: \(\) => listAct\('load'\), enabled: \(\) => \(rows\.length > 0 \|\| hook\.serverTracks === -1\) && !busy/);
        expect(c).toMatch(/run: \(\) => listAct\('list'\), enabled: \(\) => rows\.length > 0 \|\| hook\.serverTracks === -1/);
        expect(c).toMatch(/const kept = keptList\.take\(\);/);
    });
    it('the room\'s adopt, the dialog\'s build and the Generate press go through the one decision', () => {
        expect(c).toMatch(/hook\.adopt = \(c\) => \{[\s\S]{0,400}chosen\('room'\);/);
        expect(c).toMatch(/pressAction\(\{ busy: busyForDialog\(busyWith\(\)\)/);
        expect(c).toMatch(/if \(pilotChose\) linkServer = null;/);
    });
});
