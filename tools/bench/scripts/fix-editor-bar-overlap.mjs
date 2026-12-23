// Lane fix-editor-bar (train 6): the course editor's top bar and the flight's top-right row never lie over each other.
// The acceptance of cars 15 and 16 (1536x730, live) measured the editor's hint over Motor sound, Full screen, Messages and
// most of Share. For every language (en, es, pl, ru) the page is opened once as a desktop (1536x730 x1.25, 1920x1080,
// 1280x720, by resizing) and once as a phone (touch, 844x390 and 390x844), the editor is opened with key Shift+B (a course is
// made first when there is none; QUERY=&course=<id> opens a saved or link course) and at each size:
//   - the bar's box (its background, so its text and controls too) meets no top-row button, nor the OSD mode line, nor the
//     editor's window; the row's buttons meet none of those either;
//   - the centre of every top-row button and every editor-bar button answers elementFromPoint with that button;
//   - on the phone sizes every one of those buttons is at least 44 x 44 px.
// Read-only: every request but GET, HEAD and OPTIONS, and analytics, is aborted and listed ('blocked'); render off (no GPU
// lock needed). usage: node fix-editor-bar-overlap.mjs <site> <out.json> [scene]; env LANGS=en,ru, QUERY. Exit 1 on a FAIL.
// Lane fix-overlap-open (train 6): with QUERY naming a course (&course=<id>) the press comes only when the page shows a
// course (window.__gsfpv.course.track; ARRIVE_MS, default 240 s, else FAIL 'link course not shown'): this check measures the
// bar, it does not race the course list (a press made before the course is up is fix-overlap-open-probe.mjs's job, run beside
// it). The key is pressed ONCE, never repeated. env MOCK=<dir>: /api/tracks?scene= answers <dir>/list.json and
// /api/tracks/<id>/v1 <dir>/course-v1.json (a local build has no API); live needs no MOCK.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pickBrowser } from '../src/chrome.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [site, outPath, scene = '70b50d42'] = process.argv.slice(2);
if (!site || !outPath) {
    console.error('usage: fix-editor-bar-overlap.mjs <site> <out.json> [scene]');
    process.exit(2);
}
const env = process.env;
const LANGS = (env.LANGS || 'en,es,pl,ru').split(',');
const QUERY = env.QUERY || '';
const LINK = (/[?&]course=([^&]+)/.exec(QUERY) || [])[1] || null;
const ARRIVE_MS = Number(env.ARRIVE_MS || 240000);
const FX = env.MOCK ? { list: readFileSync(join(env.MOCK, 'list.json'), 'utf8'), course: readFileSync(join(env.MOCK, 'course-v1.json'), 'utf8') } : null;
const PROFILES = [
    { name: 'desktop', ctx: { viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1.25, hasTouch: false, isMobile: false },
        sizes: [[1536, 730], [1920, 1080], [1280, 720]] },
    { name: 'phone', ctx: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
        sizes: [[390, 844], [844, 390]] }
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// every box of the top band, CSS px, and the hit test at each button's centre
const MEASURE = `(() => {
    const vis = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none';
    const box = (e) => { const b = e.getBoundingClientRect(); return { l: Math.round(b.left * 10) / 10, t: Math.round(b.top * 10) / 10, r: Math.round(b.right * 10) / 10, b: Math.round(b.bottom * 10) / 10 }; };
    const name = (e) => (e.dataset.top || e.dataset.action || e.getAttribute('aria-label') || e.className || e.tagName).toString().slice(0, 40);
    const hit = (e) => { const b = e.getBoundingClientRect(); const x = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!x && (x === e || e.contains(x)); };
    const bar = document.querySelector('.ce-topbar');
    const row = [...document.querySelectorAll('#ui > .top-actions > button, #ui > .top-actions > a')].filter(vis);
    const ctrls = bar ? [...bar.querySelectorAll('.ce-tb')].filter(vis) : [];
    const line = bar && bar.querySelector('.ce-tb-line');
    const osd = document.querySelector('.osd.tl');
    const win = document.querySelector('.course-editor');
    return { w: innerWidth, h: innerHeight, open: !!(window.__gsfpv && window.__gsfpv.course && window.__gsfpv.course.editor && window.__gsfpv.course.editor.open),
        bar: vis(bar) ? box(bar) : null, line: vis(line) ? { ...box(line), text: (line.textContent || '').slice(0, 140) } : null,
        osd: vis(osd) ? box(osd) : null, win: vis(win) ? box(win) : null,
        row: row.map((e) => ({ id: name(e), ...box(e), hit: hit(e) })), ctrls: ctrls.map((e) => ({ id: name(e), ...box(e), hit: hit(e) })) };
})()`;

const meets = (a, b) => !!a && !!b && a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
function judgeSize(m, phone) {
    const bad = [];
    if (!m.open || !m.bar) bad.push('editor bar not shown');
    if (m.row.length < 3) bad.push(`only ${m.row.length} top-row buttons`);
    for (const b of m.row) {
        if (meets(m.bar, b)) bad.push(`bar over ${b.id}`);
        if (meets(m.osd, b)) bad.push(`osd over ${b.id}`);
        if (meets(m.win, b)) bad.push(`window over ${b.id}`);
        if (!b.hit) bad.push(`${b.id} centre answers another element`);
        if (phone && (b.r - b.l < 43.5 || b.b - b.t < 43.5)) bad.push(`${b.id} under 44 px`);
    }
    if (meets(m.bar, m.osd)) bad.push('bar over the OSD mode line');
    if (meets(m.bar, m.win)) bad.push('bar over the editor window');
    for (const c of m.ctrls) {
        if (!c.hit) bad.push(`editor ${c.id} centre answers another element`);
        if (phone && (c.r - c.l < 43.5 || c.b - c.t < 43.5)) bad.push(`editor ${c.id} under 44 px`);
    }
    return bad;
}

const res = { site, scene, query: QUERY, date: new Date().toISOString(), langs: LANGS, runs: [], blocked: [], log: [] };
let fails = 0;
const pick = pickBrowser({ expected: chromium.executablePath() });
const browser = await chromium.launch({ ...pick.launch, headless: true });
try {
    for (const lang of LANGS) for (const prof of PROFILES) {
        const run = { lang, profile: prof.name, sizes: [] };
        res.runs.push(run);
        const ctx = await browser.newContext(prof.ctx);
        await ctx.route('**/*', (route) => {
            const r = route.request(); const u = r.url();
            if (!['GET', 'HEAD', 'OPTIONS'].includes(r.method()) || /google-analytics|googletagmanager|doubleclick/.test(u)) {
                res.blocked.push(`${r.method()} ${u.slice(0, 120)}`);
                return route.abort();
            }
            if (FX && /\/api\/tracks\?scene=/.test(u)) return route.fulfill({ status: 200, contentType: 'application/json', body: FX.list });
            if (FX && LINK && u.includes(`/api/tracks/${LINK}/v1`)) return route.fulfill({ status: 200, contentType: 'application/json', body: FX.course });
            return route.continue();
        });
        const page = await ctx.newPage();
        page.on('pageerror', (e) => res.log.push(`${lang}/${prof.name} pageerror: ${e.message}`.slice(0, 300)));
        const cdp = await ctx.newCDPSession(page);
        try {
            await page.goto(`${site}/${lang}/fly/?scene=${scene}&nowarn=1&render=off${QUERY}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
            const t0 = Date.now();
            let st = null;
            while (Date.now() - t0 < 300000) { st = await page.evaluate(() => window.__gsfpv?.status ?? null); if (st === 'ready' || st === 'error') break; await sleep(1000); }
            run.ready = st;
            if (st !== 'ready') throw new Error(`status ${st}`);
            const radio = page.locator('.screen.radio [data-action="radio-keyboard"]');
            if (await radio.count()) { await radio.first().click({ timeout: 5000 }).catch(() => null); await sleep(1200); }
            await page.mouse.click(prof.ctx.viewport.width / 2, prof.ctx.viewport.height * 0.6);
            await sleep(700);
            if (LINK) {
                // the link's course on the screen first (the bar is measured on it); never a second press
                const ta = Date.now();
                let tr = null;
                while (Date.now() - ta < ARRIVE_MS) { tr = await page.evaluate(() => window.__gsfpv?.course?.track?.id ?? null); if (tr) break; await sleep(500); }
                run.courseMs = Date.now() - ta;
                run.course = tr;
                if (!tr) throw new Error(`link course not shown in ${Math.round(ARRIVE_MS / 1000)} s`);
            }
            const key = async (type, code, keyName, vk, mods) => cdp.send('Input.dispatchKeyEvent', { type, code, key: keyName, windowsVirtualKeyCode: vk, modifiers: mods, ...(type === 'keyDown' ? { text: keyName, unmodifiedText: keyName } : {}) });
            await key('rawKeyDown', 'ShiftLeft', 'Shift', 16, 8);
            await key('keyDown', 'KeyB', 'B', 66, 8);
            await sleep(60);
            await key('keyUp', 'KeyB', 'B', 66, 8);
            await key('keyUp', 'ShiftLeft', 'Shift', 16, 0);
            const t1 = Date.now();
            let m = null;
            while (Date.now() - t1 < Number(env.COURSE_MS || 240000)) { m = await page.evaluate(MEASURE); if (m.open && m.bar) break; await sleep(1000); }
            run.openMs = Date.now() - t1;
            for (const [w, h] of prof.sizes) {
                await page.setViewportSize({ width: w, height: h });
                await sleep(900);
                m = await page.evaluate(MEASURE);
                const bad = judgeSize(m, prof.name === 'phone');
                if (bad.length) fails++;
                run.sizes.push({ size: `${w}x${h}`, ok: bad.length === 0, bad, ...m });
            }
        } catch (e) {
            fails++;
            run.error = String(e && e.message || e).slice(0, 200);
        }
        await ctx.close();
    }
} finally {
    await browser.close();
}
res.ok = fails === 0;
res.summary = res.runs.flatMap((r) => r.error ? [`${r.lang}/${r.profile}: ERROR ${r.error}`] : r.sizes.map((s) => `${r.lang} ${s.size}: ${s.ok ? 'PASS' : 'FAIL ' + s.bad.slice(0, 4).join('; ')}`));
mkdirSync(dirname(outPath), { recursive: true });
// non-ASCII as \u escapes: the pages' texts in pl and ru may be committed as evidence (B18: no such letters outside locales/)
writeFileSync(outPath, JSON.stringify(res, null, 1).replace(/[\u0080-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`));
console.log(JSON.stringify({ ok: res.ok, site, blocked: res.blocked.length, summary: res.summary }));
process.exit(res.ok ? 0 : 1);
