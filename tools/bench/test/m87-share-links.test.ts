// Lane m87-share (the owner's message 87 of 2026-12-20: "I created a course and saved it. I send the Share link, but the person
// who opens it has no course to fly. If someone shares, he must share everything at once, the course too"). Share with a course on
// carries it in BOTH links: the picture page (POST /api/share sends the course and the scene transform; apps/api/tests/
// test_share_course.py holds the server's side) and the plain flight address (&tf= and &course=). Negative control: on the code
// before the lane the picture link is dropped for the flight address, the body has no course, and a hand-built course stays behind.
import { describe, expect, it } from 'vitest';
import { shareApiBody, shareFlyLink, shareLink } from '../../../apps/fly/src/share/links';
import type { ShareLinkInput } from '../../../apps/fly/src/share/links';
import * as FL from '../../../apps/fly/src/share/flight-link';
import type { FlownCourse } from '../../../apps/fly/src/share/flight-link';

const AT = { origin: 'https://gsfpv.example', locale: 'en' };
const SCENE = 'd752c7bd';
const SAVED = 'd752c7bd-82adfc8d';
const PICTURE = `${AT.origin}/s/AbCdEfGhIjK`;
const SID = 'AbCdEfGhIjK';
/** the owner's session transform on 2026-12-19 (R-0001): scale and offset */
const TF = [2.297396659851074, -36.43, -3.16, -3.76];
const TRACK = { format: 'shramko-sonic-track/1', id: 'mine', version: 1, gates: [] };

const input = (course: FL.LinkCourse, pictureUrl: string | null = PICTURE): ShareLinkInput =>
    ({ entry: 'pause', sceneId: SCENE, inCatalogue: true, at: AT, pictureUrl, shared: { size: 2.297 }, course, transform: TF });
const body = (course: FL.LinkCourse): Record<string, unknown> =>
    shareApiBody({ image: 'data:image/jpeg;base64,', sceneId: SCENE, title: 'T', credit: 'c', locale: 'en', drawing: {}, shared: { size: 2.297 }, course, transform: TF });

describe('m87-share: a share with a course on carries it in both links', () => {
    it('a saved course: the picture link stays, the record gets its id, the plain address names it with the transform', () => {
        const c = FL.courseOfFlight({ source: 'server', track: { id: SAVED, version: 1 } }, `?scene=${SCENE}`);
        expect(shareLink(input(c))).toBe(PICTURE);
        expect(body(c).course).toEqual({ id: SAVED, version: 1 });
        expect(body(c).transform).toEqual(TF);
        expect(shareFlyLink(input(c))).toBe(`${AT.origin}/en/fly/?scene=${SCENE}&sz=2.297&tf=2.2974,-36.43,-3.16,-3.76&course=${SAVED}.v1`);
        // without a picture page (the API down) the plain address is the link
        expect(shareLink(input(c, null))).toBe(shareFlyLink(input(c)));
    });

    it('a generated course saved for everyone from the pause menu travels by its saved id, not by the recipe', () => {
        const hook: FlownCourse = { source: 'generated', track: { id: 'gen-1', version: 1 }, saved: SAVED };
        const c = FL.courseOfFlight(hook, `?scene=${SCENE}&course=g2.k3j1.mc`);
        expect(c).toEqual({ kind: 'served', id: SAVED, version: 1 });
        expect(body(c).course).toEqual({ id: SAVED, version: 1 });
    });

    it('a generated course not saved travels by its recipe', () => {
        const c = FL.courseOfFlight({ source: 'generated', track: { id: 'gen-1', version: 1 } }, `?scene=${SCENE}&course=g2.k3j1.mc`);
        expect(body(c).course).toEqual({ link: 'g2.k3j1.mc' });
        expect(shareFlyLink(input(c))).toContain('&course=g2.k3j1.mc');
    });

    it('a course built or changed by hand rides in the record as its track; the plain address names the record', () => {
        const hook: FlownCourse = { source: 'server', track: { id: SAVED, version: 1 }, editor: { changed: true }, shareTrack: () => TRACK };
        const c = FL.courseOfFlight(hook, '');
        expect(body(c).course).toEqual({ track: TRACK });
        const after = FL.courseAfterShare(c, SID);
        expect(FL.shareNoteKey(after)).toBeNull();
        const fly = shareFlyLink(input(after));
        expect(fly).toBe(`${AT.origin}/en/fly/?scene=${SCENE}&sz=2.297&tf=2.2974,-36.43,-3.16,-3.76&course=s.${SID}`);
        // a fresh browser reads the course and the transform back
        const read = FL.readFlightLink(new URL(fly!).search);
        expect(read?.course).toEqual({ kind: 'shared', id: SID });
        expect(read?.transform).toEqual([2.2974, -36.43, -3.16, -3.76]);
        // the record could not be made: the course stays behind and the pilot is told so
        expect(FL.courseAfterShare(c, null)).toEqual(c);
        expect(FL.shareNoteKey(FL.courseAfterShare(c, null))).toBe('share.unsaved');
        expect(shareFlyLink(input(FL.courseAfterShare(c, null), null))).toBeNull();
    });

    it('no course: no course part, the picture page as before', () => {
        expect(body(null).course).toBeUndefined();
        expect(shareLink(input(null))).toBe(PICTURE);
        expect(shareFlyLink(input(null))).toBeNull();
    });
});

describe('m87-share: the scene transform as a link writes it (apps/api/server.py share_transform, fly_link)', () => {
    it('rounds as the server rounds and refuses what the server drops', () => {
        expect(FL.sceneTransformText(TF)).toBe('2.2974,-36.43,-3.16,-3.76');
        expect(FL.sceneTransformText([1, 0, 0, 0])).toBe('1,0,0,0');
        expect(FL.sceneTransformText([2.5, -0.0004, 0.0005, 10000])).toBe('2.5,0,0.001,10000');
        for (const bad of [[2.3, 0, 0], [1e9, 0, 0, 0], [2.3, Number.NaN, 0, 0], [0.1, 0, 0, 0], [2, 0, 0, 10001]]) expect(FL.sceneTransformText(bad)).toBeNull();
        expect(FL.parseSceneTransform('2.2974,-36.43,-3.16,-3.76')).toEqual([2.2974, -36.43, -3.16, -3.76]);
        for (const bad of ['2,0,0', 'a,b,c,d', '2,0,0,0,0', '1e9,0,0,0', null]) expect(FL.parseSceneTransform(bad)).toBeNull();
    });

    it('writes the same address as the server for the same record (test_share_course.py test_fly_link_writes_the_pages_order)', () => {
        const page = FL.flightLink({ sceneId: '39e63ce9', course: { kind: 'served', id: '39e63ce9-82adfc8d', version: 1 }, mode: 'normal', render: { budgetM: 8 }, shared: { size: 2.297 }, transform: [2.2974, -36.43, -3.16, -3.76] }, AT);
        expect(page).toBe(`${AT.origin}/en/fly/?scene=39e63ce9&budget=8&sz=2.297&tf=2.2974,-36.43,-3.16,-3.76&course=39e63ce9-82adfc8d.v1`);
    });
});
