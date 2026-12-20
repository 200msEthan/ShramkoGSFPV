// m87-scale: the "Default scene size" field has its own row near the top of the scene editor (the owner did not
// find it as the 12th of a row of small number fields). Position test on the source of editor(): the row comes
// right after the refresh block, before title, and the field is no longer in the small-numbers list.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync('apps/fly/src/admin/scenes-tab.ts', 'utf8');
const body = src.slice(src.indexOf("return h('div', { class: 'editor' }"));
const LANGS = ['en', 'es', 'pl', 'ru'];

describe('m87-scale: the default scene size row', () => {
    it('stands second in the editor, before the title', () => {
        const order = [...body.matchAll(/this\.refreshBlock|this\.scaleRow|text\('title'|text\('author'|number\('dropFloaters'/g)].map((m) => m[0]);
        expect(order.slice(0, 3)).toEqual(['this.refreshBlock', 'this.scaleRow', "text('title'"]);
    });
    it('is not one of the small number fields any more', () => {
        expect(body).not.toMatch(/number\('scale'/);
    });
    it('has a label, a hint and both value lines in en es pl ru', () => {
        for (const l of LANGS) {
            const j = JSON.parse(readFileSync(`packages/i18n/locales/admin/${l}.json`, 'utf8')) as Record<string, string>;
            for (const k of ['admin.field.scale', 'admin.scale.hint', 'admin.scale.empty', 'admin.scale.set']) expect(j[k], `${l} ${k}`).toBeTruthy();
            expect(j['admin.scale.hint']).toContain('[');
            expect(j['admin.scale.set']).toContain('{value}');
        }
        expect(readdirSync('packages/i18n/locales/admin').length).toBeGreaterThanOrEqual(4);
    });
});
