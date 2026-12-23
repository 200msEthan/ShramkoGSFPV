// Lane m87-share S2 (the owner's message 87: "the course must open at that person so he can fly it at once"): the recipient's
// half of a share. (1) `tf=` puts the sender's whole scene placement, scale AND offset, into the visit layer (the link used to
// carry only sz=, the offset was lost); a scene switch strips it with the other shared settings. (2) A share record's
// hand-built course (`course=s.<id>`) is fetched from /s/<id>.json and held to the contract and the scene. (3) The course
// feature lays a link's course on a scan with no walls by bringing the walls first (wallsFirst), instead of returning at once
// and waiting for a 'session' event that a walls build never sends (diag-course.md part 1, the root cause); a course the pilot
// hid stays hidden when it is proven again. Negative control: on 5d1ea0fb (3) fails and (1), (2) have no module.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeStorage } from '../../../packages/prefs/test/helpers';
import { MemoryBackend, PrefsStore, SCHEMA } from '../../../packages/prefs/src';
import { stripSharedParams } from '../../../packages/scenes/src';

type AppPrefs = typeof import('../../../apps/fly/src/app/prefs');
type Presets = typeof import('../../../apps/fly/src/presets');
type Scale = typeof import('../../../apps/fly/src/app/builtin/scale');
type Tf = typeof import('../../../apps/fly/src/share/shared-transform');
type Course = typeof import('../../../apps/fly/src/share/shared-course');
let P: AppPrefs, PR: Presets, SC: Scale, TF: Tf, SCO: Course;

beforeAll(async () => {
    vi.stubGlobal('location', { href: 'http://127.0.0.1/fly/', search: '', pathname: '/fly/', origin: 'http://127.0.0.1' });
    vi.stubGlobal('history', { state: null, replaceState: () => undefined });
    vi.stubGlobal('document', { cookie: '', documentElement: { lang: '' } });
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('localStorage', new FakeStorage());
    P = await import('../../../apps/fly/src/app/prefs');
    PR = await import('../../../apps/fly/src/presets');
    SC = await import('../../../apps/fly/src/app/builtin/scale');
    TF = await import('../../../apps/fly/src/share/shared-transform');
    SCO = await import('../../../apps/fly/src/share/shared-course');
});

const SCENE = 'd752c7bd';
const store = (): PrefsStore => new PrefsStore(SCHEMA, new MemoryBackend(), P.presetResolver(PR.PRESETS, [], undefined), { debounceMs: 0 });

describe('m87-share: tf= carries the whole scene placement', () => {
    it('puts scale and offset into the visit layer, and the chip names the size', () => {
        const prefs = store();
        const applied = TF.applySharedTransform(prefs, SCENE, '2.2974,-36.43,-3.16,-3.76', {});
        expect(applied).toEqual({ size: 2.2974 });
        expect(SC.storedTransform(prefs, SCENE)).toEqual({ s: 2.2974, t: [-36.43, -3.16, -3.76], v: 0 });
        expect(Object.hasOwn(prefs.visitOf(SCENE), 'scene.transform')).toBe(true);
        // the pilot's own store is untouched (a visit, not a setting)
        expect(prefs.isExplicit('scene.transform', { scene: SCENE })).toBe(false);
    });
    it('a missing or bad tf= changes nothing', () => {
        const prefs = store();
        for (const bad of [null, '', '2,1,1', 'x,1,1,1', '0.1,0,0,0', '2,99999,0,0']) {
            expect(TF.applySharedTransform(prefs, SCENE, bad, { walls: 'on' })).toEqual({ walls: 'on' });
        }
        expect(Object.hasOwn(prefs.visitOf(SCENE), 'scene.transform')).toBe(false);
    });
    it('a scene switch strips tf= with the other shared settings', () => {
        const q = new URLSearchParams('scene=d752c7bd&sz=2.297&tf=2.2974,-36.43,-3.16,-3.76&course=s.abcdefghijk');
        stripSharedParams(q);
        expect([q.has('tf'), q.has('sz'), q.get('course')]).toEqual([false, false, 's.abcdefghijk']);
    });
});

const FIX = join(__dirname, '..', '..', '..', 'apps', 'api', 'tests', 'fixtures', 'tracks');
const valid = (): Record<string, unknown> => JSON.parse(readFileSync(join(FIX, 'valid-person-fork.json'), 'utf8'));
const answer = (status: number, body: unknown): typeof fetch => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;

describe('m87-share: a share record course is fetched and held to the contract', () => {
    it('the address is the record JSON', () => {
        expect(SCO.sharedCourseUrl('https://x.eu', 'abcdefghijk')).toBe('https://x.eu/s/abcdefghijk.json');
    });
    it('a valid track of this scene is taken', async () => {
        const t = valid();
        const scene = (t.scene as { id: string }).id;
        const got = await SCO.loadSharedCourse('u', scene, answer(200, t));
        expect(got.ok).toBe(true);
        if (got.ok) expect(got.track.gates.length).toBe((t.gates as unknown[]).length);
    });
    it('another scene, a broken track, a missing record and a network fault are refused with a problem', async () => {
        const t = valid();
        expect(await SCO.loadSharedCourse('u', 'ffffff00', answer(200, t))).toEqual({ ok: false, problem: 'another scene' });
        const bad = await SCO.loadSharedCourse('u', (t.scene as { id: string }).id, answer(200, { ...t, format: 'nope' }));
        expect(bad.ok === false && bad.problem.startsWith('invalid')).toBe(true);
        expect(await SCO.loadSharedCourse('u', SCENE, answer(404, {}))).toEqual({ ok: false, problem: 'http 404' });
        const down = (async () => { throw new Error('offline'); }) as typeof fetch;
        expect(await SCO.loadSharedCourse('u', SCENE, down)).toEqual({ ok: false, problem: 'offline' });
    });
});

describe('m87-share: the link course waits for walls instead of giving up', () => {
    const src = readFileSync(join(__dirname, '..', '..', '..', 'apps', 'fly', 'src', 'app', 'builtin', 'course.ts'), 'utf8');
    const body = (name: string): string => {
        const at = src.indexOf(`const ${name} = `);
        expect(at, name).toBeGreaterThan(0);
        return src.slice(at, src.indexOf('\n        };\n', at));
    };
    it('tryLink brings the walls first and never returns on missing walls', () => {
        const b = body('tryLink');
        expect(b).not.toMatch(/!ctx\.session\.collision\)\s*return;/);
        expect(b).toMatch(/wallsFirst\(tryLink\)/);
        expect(b).toMatch(/loadShared\(/);
    });
    it("refresh loads the link's saved course without waiting for walls (loadServer brings them)", () => {
        const b = body('refresh');
        expect(b).toMatch(/if \(linkServer !== null\) \{/);
        expect(b).not.toMatch(/linkServer !== null && ctx\.session\.collision/);
    });
    it('the share record course is proven on walls brought first', () => {
        expect(body('loadShared')).toMatch(/if \(!w\) return wallsFirst\(\(\) => void loadShared\(sid\), 'progress\.walls\.thenLoad'\)/);
    });
    it('a hidden course stays hidden after it is proven again', () => {
        expect(body('proveAgain')).toMatch(/on: hook\.on/);
        expect(src).toMatch(/if \(!why\.on\) \{\s*hook\.on = false;/);
    });
});

// S3 run 2 (found by the pilot's path at 1536 x 730): the flight's share request never set `transform`, so neither link carried
// tf=; and the shared-settings chip (z-index 4) lay over the Controls screen and the pause menu, so a recipient's click on
// Keyboard, or a sender's on Share, landed on the chip's Keep.
describe('m87-share: the flight share sends the placement; the scene notes yield to screens', () => {
    const fly = join(__dirname, '..', '..', '..', 'apps', 'fly', 'src');
    it('sceneTransformOf gives [scale, tx, ty, tz], nothing for the scan as published', async () => {
        const FL = await import('../../../apps/fly/src/share/flight-link');
        expect(FL.sceneTransformOf({ s: 2.297, t: [-36.43, -3.16, -3.76] })).toEqual([2.297, -36.43, -3.16, -3.76]);
        expect(FL.sceneTransformOf({ s: 2.297, t: [] })).toEqual([2.297, 0, 0, 0]);
        expect(FL.sceneTransformOf({ s: 1, t: [0, 0, 0] })).toBeUndefined();
        expect(FL.sceneTransformOf(null)).toBeUndefined();
        expect(FL.parseSceneTransform(FL.sceneTransformText(FL.sceneTransformOf({ s: 2.297, t: [-36.43, -3.16, -3.76] })))).toEqual([2.297, -36.43, -3.16, -3.76]);
    });
    it("the flight's share request carries the session transform", () => {
        const s = readFileSync(join(fly, 'app', 'builtin', 'share.ts'), 'utf8');
        expect(s).toMatch(/transform: sceneTransformOf\(ctx\.session\.transform\)/);
    });
    it('a screen or a panel hides the scene notes', () => {
        const css = readFileSync(join(fly, 'app', 'builtin', 'shared-settings.css'), 'utf8');
        expect(css).toMatch(/#ui:has\(> \.screen:not\(\[hidden\]\), > \.panel:not\(\[hidden\]\)\) > \.scene-notes \{ visibility: hidden; \}/);
    });
});
