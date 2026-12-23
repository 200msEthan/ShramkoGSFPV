// Lane c23-gen: the page's side. (1) the one line says that some gates stand over the leaves, in every language. (3) a course that comes while
// the next scene loads is not shown on the flight that is gone; a link's parts and "open the editor after" end with their scene.
// The two last read course.ts as text, as m92-fix3.test.ts does: the feature needs a page.
// NEG: 682a3383's adapt-line.ts, course.ts and locales.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { adaptLine } from '../../../apps/fly/src/course/adapt-line';

const read = (p: string): string => readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const course = read('apps/fly/src/app/builtin/course.ts');

describe('c23-gen 1: the line', () => {
    it.each(['en', 'es', 'pl', 'ru'])('%s: the leaves are named, before what to do for more', (lang) => {
        const words = JSON.parse(read(`packages/i18n/locales/fly/course/${lang}.json`)) as Record<string, string>;
        const t = (k: string, v: Record<string, string | number> = {}): string => (words[k] ?? k).replace(/\{(\w+)\}/g, (_, n: string) => String(v[n]));
        expect(words['course.adapt.overLeaves']).toBeTruthy();
        expect(adaptLine({ overLeaves: true }, t)).toBe(words['course.adapt.overLeaves']);
        const both = adaptLine({ gates: { asked: 11, made: 6 }, overLeaves: true }, t);
        expect(both.indexOf(words['course.adapt.overLeaves']!)).toBeGreaterThan(0);
        expect(both.endsWith(words['course.adapt.more']!)).toBe(true);
    });
});

describe('c23-gen 3: the scene changes', () => {
    /** the text of course.ts from `head` to `end` */
    const part = (head: string, end: string): string => {
        const from = course.indexOf(head);
        expect(from).toBeGreaterThan(0);
        return course.slice(from, course.indexOf(end, from));
    };

    it('a course that comes while the next scene loads: no answer is read on a flight that is gone, nor after its warning', () => {
        const answer = part('const onMessage = (m: FromCourseWorker): void => {', "if (m.t === 'progress')");
        expect(answer).toMatch(/if \(m\.job !== job \|\| ctx\.session\.disposed\) return;/);
        expect(part('const show = (): void => {\n                if (mine', 'setTrack(tr')).toMatch(/^const show = \(\): void => \{\s*if \(mine !== job \|\| ctx\.session\.disposed\) return;/);
    });

    it.each(['linkAdds = [];', 'reopenAfter = false;'])('the new scene clears it before a link of its own is tried: %s', (line) => {
        expect(part("ctx.events.on('session', () => {", 'tryLink();')).toContain(line);
    });
});
