// Lane p-start-server S3: the admin's Starts tab (apps/fly/src/admin/starts). The logic runs in Node (model.ts has no DOM and no
// words): the scans in review order and the tab's count, the corrected numbers of Edit and what Accept sends, the height over the
// ground, the page's own check that marks a start broken, the scan's own start, and the picture from above drawn from the walls.
// The tab's texts: every key it asks for exists in the four languages (packages/i18n/test/admin-parity.test.ts holds the four
// files to the same keys). The routes themselves: apps/api/tests/test_starts_api.py; the page in a browser: stage S5.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { analyticCollision } from '@gsfpv/collision';
import {
    acceptBody, editedPose, fieldsOf, headingTip, heightOverGround, ownStartOf, pixelOf, scenesOf, startHealth, tabLabel, topView, topViewRgba
} from '../../../apps/fly/src/admin/starts/model';
import type { StartOffer, StartsState } from '../../../apps/fly/src/admin/starts/model';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

// flat ground under y = 0 and a pillar 2 m wide and 10 m high round x = 5, z = 0
const PILLAR = (x: number, y: number, z: number): boolean => y < 0 || (Math.abs(x - 5) < 1 && Math.abs(z) < 1 && y < 10);
const world = analyticCollision([-40, -5, -40], [40, 20, 40], 0.25, PILLAR);

const offer = (id: string, scene: string, at: string, over: Partial<StartOffer> = {}): StartOffer =>
    ({ id, scene, v: 1, p: [0, 1.5, 0], yawDeg: 0, release: '0.40.0', at, walls: 'unchecked', ...over });

describe('the scans to review and the tab count', () => {
    const st: StartsState = {
        offers: [offer('a00000000001', 'bbbbbb', '2026-12-20T10:00:00Z'), offer('a00000000002', 'aaaaaa', '2026-12-20T09:00:00Z'), offer('a00000000003', 'bbbbbb', '2026-12-20T11:00:00Z')],
        dropped: { bbbbbb: 4 },
        unreviewed: 3,
        walls: false,
        current: { cccccc: { draft: { p: [1, 2, 3], yawDeg: 10, v: 1 }, published: null } }
    };
    it('scans with the most offers first, then a scan with only an accepted start; offers newest first; the dropped count', () => {
        const s = scenesOf(st);
        expect(s.map((x) => x.scene)).toEqual(['bbbbbb', 'aaaaaa', 'cccccc']);
        expect(s[0]!.offers.map((o) => o.id)).toEqual(['a00000000003', 'a00000000001']);
        expect(s[0]!.dropped).toBe(4);
        expect(s[2]!.draft?.yawDeg).toBe(10);
        expect(s[2]!.published).toBeNull();
    });
    it('the tab carries the count of unreviewed offers, none: the bare words', () => {
        expect(tabLabel('Starts', 3)).toBe('Starts (3)');
        expect(tabLabel('Starts', 0)).toBe('Starts');
    });
});

describe('Edit and Accept', () => {
    it('reads the numbers (a comma is a decimal point) and refuses what the server would refuse', () => {
        expect(editedPose({ x: '1,5', y: ' 2 ', z: '-3.25', yaw: '-90' })).toEqual({ ok: true, p: [1.5, 2, -3.25], yawDeg: -90 });
        expect(editedPose({ x: '', y: '2', z: '3', yaw: '0' })).toEqual({ ok: false, issue: 'number' });
        expect(editedPose({ x: 'abc', y: '2', z: '3', yaw: '0' })).toEqual({ ok: false, issue: 'number' });
        expect(editedPose({ x: '10001', y: '2', z: '3', yaw: '0' })).toEqual({ ok: false, issue: 'range' });
        expect(editedPose({ x: '1', y: '2', z: '3', yaw: '181' })).toEqual({ ok: false, issue: 'heading' });
        expect(editedPose({ x: '10000', y: '2', z: '3', yaw: '180' }).ok).toBe(true);
    });
    it('Accept sends the corrected numbers only when Edit changed them', () => {
        const o = offer('a00000000001', 'bbbbbb', '2026-12-20T10:00:00Z', { p: [1.234, 2, 3], yawDeg: 45.04 });
        const f = fieldsOf(o);
        expect(f).toEqual({ x: '1.23', y: '2.00', z: '3.00', yaw: '45.0' });
        const same = editedPose(f);
        expect(same.ok && acceptBody(o, same)).toEqual({});
        expect(acceptBody(o, null)).toEqual({});
        expect(acceptBody(o, { p: [1.234, 2.5, 3], yawDeg: 45.04 })).toEqual({ p: [1.234, 2.5, 3], yawDeg: 45.04 });
    });
});

describe('the numbers and the page check from the walls', () => {
    it('height over the ground', () => {
        expect(heightOverGround(world, [0, 1.5, 0])).toBeCloseTo(1.5, 0);
        expect(heightOverGround(world, [5, 12, 0])).toBeCloseTo(2, 0); // over the pillar's top
    });
    it('a clear place is ok, a place in the pillar is broken (wall), no walls says nothing', () => {
        expect(startHealth(world, [-10, 1.5, -10])).toBe('ok');
        expect(startHealth(world, [5, 3, 0])).toBe('wall');
        expect(startHealth(world, [5, 3, 1.1])).toBe('wall'); // the craft's sphere touches the pillar's side
        expect(startHealth(null, [5, 3, 0])).toBe('no-walls');
    });
    it('the scan own start: a camera high in the air comes down onto the scan', () => {
        const own = ownStartOf(world, { position: [-10, 15, -10], target: [-10, 0, -9] }, 33);
        expect(own[1]).toBeLessThan(5);
        expect(startHealth(world, own)).toBe('ok');
    });
});

describe('the picture from above', () => {
    const v = topView(world, [0, 1.5, 0], 60, 30);
    const at = (x: number, z: number): number => Math.floor(((z + 30) / 60) * 60) * 60 + Math.floor(((x + 30) / 60) * 60);
    it('the pillar is red (in the way at the start height), the ground grey', () => {
        const px = topViewRgba(v);
        const k = at(5, 0), g = at(-10, -10);
        expect(v.tops[k]).toBeGreaterThan(9);
        expect([px[4 * k], px[4 * k + 1]]).toEqual([220, 70]);
        expect(px[4 * g]).toBe(px[4 * g + 1]); // grey: r = g
        expect(px[4 * g]).toBeGreaterThan(100);
    });
    it('a column outside the walls is empty (NaN, dark)', () => {
        const w = topView(world, [30, 1.5, 0], 60, 30);
        const k = 30 * 60 + 59; // x = 59.5: outside the world box
        expect(Number.isNaN(w.tops[k])).toBe(true);
        expect(topViewRgba(w)[4 * k]).toBe(22);
    });
    it('the offer is in the middle, heading 0 points up the picture and 90 to the right', () => {
        expect(pixelOf(v, [0, 1.5, 0], 160)).toEqual([80, 80]);
        expect(pixelOf(v, [40, 1.5, 0], 160)).toBeNull();
        const up = headingTip(80, 80, 0, 20), right = headingTip(80, 80, 90, 20);
        expect(up[0]).toBeCloseTo(80);
        expect(up[1]).toBeCloseTo(60);
        expect(right[0]).toBeCloseTo(100);
        expect(right[1]).toBeCloseTo(80);
    });
});

describe('the tab is wired and every word it asks for exists', () => {
    const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');
    it('main.ts opens the Starts tab and puts the count on it', () => {
        const main = read('apps/fly/src/admin/main.ts');
        expect(main).toContain("'tracks', 'starts'] as const");
        expect(main).toContain('new StartsTab(api, say, startsCount');
    });
    it('the keys of tab.ts and main.ts are in en, es, pl, ru', () => {
        const src = read('apps/fly/src/admin/starts/tab.ts') + read('apps/fly/src/admin/main.ts');
        const literal = [...src.matchAll(/'(admin\.(?:starts|tab)\.[\w.-]+)'/g)].map((m) => m[1]!);
        const built = ['admin.tab.starts'].concat(['ok', 'wall', 'ground', 'air', 'no-walls'].map((k) => `admin.starts.health.${k}`))
            .concat(['number', 'range', 'heading'].map((k) => `admin.starts.issue.${k}`), ['x', 'y', 'z', 'yaw'].map((k) => `admin.starts.field.${k}`),
                ['not-found', 'not-in-catalogue', 'version', 'wall', 'outside', 'bad-pose', 'confirm', 'bad-request'].map((k) => `admin.starts.reason.${k}`));
        const keys = [...new Set([...literal.filter((k) => k.startsWith('admin.starts.') || k === 'admin.tab.starts'), ...built])];
        expect(keys.length).toBeGreaterThan(40);
        for (const l of ['en', 'es', 'pl', 'ru']) {
            const d = JSON.parse(read(`packages/i18n/locales/admin/starts/${l}.json`)) as Record<string, string>;
            expect(keys.filter((k) => !(k in d)), l).toEqual([]);
        }
    });
    it('a count reads right for one offer in every language (the number after a colon, no "1 offers")', () => {
        const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');
        for (const l of ['en', 'es', 'pl', 'ru']) {
            const d = JSON.parse(read(`packages/i18n/locales/admin/starts/${l}.json`)) as Record<string, string>;
            for (const k of ['admin.starts.offers', 'admin.starts.dropped']) expect(d[k], `${l} ${k}`).toMatch(/: \{n\}/);
        }
    });
});
