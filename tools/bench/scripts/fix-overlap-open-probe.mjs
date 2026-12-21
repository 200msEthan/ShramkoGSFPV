// Lane fix-overlap-open (train 6): does key Shift+B, pressed on the link course's page (course=<served id>), open the course
// editor on THAT course every time? The live check editor-bar-overlap pressed it once after the page was ready and in some
// runs the editor never opened. This probe opens the link page, clicks into the scene, presses Shift+B once (CDP, as the check
// does) and records every second the page's state: the course hook (source, track, serverTracks: -1 while the scene's list is
// not in, problem, progress), the editor, the walls (state, source), the screens up, the HUD line. Verdict per run: the editor
// is open on the link course within WAIT_MS of the press; a press made before that course was up (serverTracks -1, or no
// course yet) must also have been answered by the page (course.editPress 'waits', its short line), never silence.
// env: LANGS=es (comma list), PROFILES=desktop,phone, RUNS=1 (repeats of every lang x profile), WAIT_MS=60000,
//   COURSE=d752c7bd-ca576231 (the link), SCENE=d752c7bd,
//   MOCK=<fixture dir>: /api/tracks?scene=... answers <dir>/list.json and /api/tracks/<id>/v1 <dir>/course-v1.json (a local
//   build has no API); LIST_DELAY_MS=0 holds the list's answer that long (the slow API the live runs met),
//   PRESS_DELAY_MS=0: extra wait after the click before the press, RENDER=1: draw the scene (default render=off),
//   SHOT=<png>: a picture of the last run when it ends, REQUIRE_LOCK=1: the mouse click must have locked the pointer before
//   the press (int4 car 18: the pilot's path with the mouse). Read-only: every request but GET, HEAD and OPTIONS is aborted.
// usage: node fix-overlap-open-probe.mjs <site> <out.json>. One JSON verdict on stdout; exit 1 on a FAIL.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pickBrowser } from '../src/chrome.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [site, outPath] = process.argv.slice(2);
if (!site || !outPath) {
    console.error('usage: fix-overlap-open-probe.mjs <site> <out.json>');
    process.exit(2);
}
const env = process.env;
const LANGS = (env.LANGS || 'es').split(',');
const PROFS = (env.PROFILES || 'desktop,phone').split(',');
const RUNS = Number(env.RUNS || 1);
const WAIT_MS = Number(env.WAIT_MS || 60000);
const COURSE = env.COURSE || 'd752c7bd-ca576231';
const SCENE = env.SCENE || COURSE.split('-')[0];
const MOCK = env.MOCK || '';
const LIST_DELAY_MS = Number(env.LIST_DELAY_MS || 0);
const PRESS_DELAY_MS = Number(env.PRESS_DELAY_MS || 0);
const RENDER = env.RENDER === '1';
const SHOT = env.SHOT || '';
const REQUIRE_LOCK = env.REQUIRE_LOCK === '1';
const CTX = {
    desktop: { viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1.25, hasTouch: false, isMobile: false },
    phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const STATE = `(() => {
    const g = window.__gsfpv || {};
    const c = g.course || {};
    const w = g.walls || {};
    const vis = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden';
    const screens = [...document.querySelectorAll('.screen')].filter(vis).map((e) => e.className.replace(/\\s+/g, '.')).slice(0, 4);
    const flash = [...document.querySelectorAll('.hud-flash, .flash, .note, .ce-tb-line')].filter(vis).map((e) => (e.textContent || '').trim().slice(0, 100)).filter(Boolean).slice(0, 3);
    return { status: g.status, source: c.source ?? null, track: c.track ? c.track.id : null, serverTracks: c.serverTracks ?? null,
        problem: c.problem ?? null, progress: c.progress ? String(c.progress).slice(0, 80) : null, open: !!(c.editor && c.editor.open),
        bar: vis(document.querySelector('.ce-topbar')), walls: w.state ?? null, wallsSource: w.source ?? null,
        collision: !!(g.session && g.session.collision), editPress: c.editPress ?? null, locked: !!document.pointerLockElement, screens, flash };
})()`;

const res = { site, course: COURSE, scene: SCENE, mock: !!MOCK, listDelayMs: LIST_DELAY_MS, date: new Date().toISOString(), runs: [], blocked: [], log: [] };
let fails = 0;
const fx = MOCK ? { list: readFileSync(join(MOCK, 'list.json'), 'utf8'), course: readFileSync(join(MOCK, 'course-v1.json'), 'utf8') } : null;
const pick = pickBrowser({ expected: chromium.executablePath() });
const browser = await chromium.launch({ ...pick.launch, headless: true });
try {
    for (let k = 0; k < RUNS; k++) for (const lang of LANGS) for (const prof of PROFS) {
        const run = { lang, profile: prof, n: k + 1, timeline: [] };
        res.runs.push(run);
        const ctx = await browser.newContext(CTX[prof]);
        const t00 = Date.now();
        await ctx.route('**/*', async (route) => {
            const r = route.request(); const u = r.url();
            if (!['GET', 'HEAD', 'OPTIONS'].includes(r.method()) || /google-analytics|googletagmanager|doubleclick/.test(u)) {
                res.blocked.push(`${r.method()} ${u.slice(0, 120)}`);
                return route.abort();
            }
            if (fx && /\/api\/tracks\?scene=/.test(u)) {
                run.listAskedMs = Date.now() - t00;
                if (LIST_DELAY_MS) await sleep(LIST_DELAY_MS);
                run.listAnsweredMs = Date.now() - t00;
                return route.fulfill({ status: 200, contentType: 'application/json', body: fx.list }).catch(() => null);
            }
            if (fx && u.includes(`/api/tracks/${COURSE}/v1`)) return route.fulfill({ status: 200, contentType: 'application/json', body: fx.course });
            // without MOCK the site's own list (live) is held back the same way, then asked
            if (!fx && LIST_DELAY_MS && /\/api\/tracks\?scene=/.test(u) && run.listAskedMs === undefined) {
                run.listAskedMs = Date.now() - t00;
                await sleep(LIST_DELAY_MS);
            }
            return route.continue();
        });
        const page = await ctx.newPage();
        if (!fx) page.on('response', (r) => { if (/\/api\/tracks\?scene=/.test(r.url())) run.listAnsweredMs = Date.now() - t00; });
        page.on('pageerror', (e) => res.log.push(`${lang}/${prof} pageerror: ${e.message}`.slice(0, 300)));
        const cdp = await ctx.newCDPSession(page);
        try {
            await page.goto(`${site}/${lang}/fly/?scene=${SCENE}&nowarn=1${RENDER ? '' : '&render=off'}&course=${COURSE}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
            let st = null;
            while (Date.now() - t00 < 300000) { st = await page.evaluate(() => window.__gsfpv?.status ?? null); if (st === 'ready' || st === 'error') break; await sleep(500); }
            run.readyMs = Date.now() - t00;
            if (st !== 'ready') throw new Error(`status ${st}`);
            const radio = page.locator('.screen.radio [data-action="radio-keyboard"]');
            if (await radio.count()) { await radio.first().click({ timeout: 5000 }).catch(() => null); await sleep(1200); }
            await page.mouse.click(CTX[prof].viewport.width / 2, CTX[prof].viewport.height * 0.6);
            await sleep(700 + PRESS_DELAY_MS);
            const key = async (type, code, keyName, vk, mods) => cdp.send('Input.dispatchKeyEvent', { type, code, key: keyName, windowsVirtualKeyCode: vk, modifiers: mods, ...(type === 'keyDown' ? { text: keyName, unmodifiedText: keyName } : {}) });
            run.atPress = await page.evaluate(STATE);
            run.pressMs = Date.now() - t00;
            await key('rawKeyDown', 'ShiftLeft', 'Shift', 16, 8);
            await key('keyDown', 'KeyB', 'B', 66, 8);
            await sleep(60);
            await key('keyUp', 'KeyB', 'B', 66, 8);
            await key('keyUp', 'ShiftLeft', 'Shift', 16, 0);
            const t1 = Date.now();
            let m = null;
            let last = '';
            while (Date.now() - t1 < WAIT_MS) {
                m = await page.evaluate(STATE);
                const sig = JSON.stringify(m);
                // the timeline keeps a second only when the state changed (a short JSON)
                if (sig !== last) run.timeline.push({ s: Math.round((Date.now() - t1) / 100) / 10, ...m });
                last = sig;
                if (m.open && m.bar && m.track) break;
                await sleep(1000);
            }
            run.openMs = m && m.open ? Date.now() - t1 : null;
            run.final = m;
            const early = run.atPress && !run.atPress.track;
            run.answered = run.timeline.some((x) => x.editPress === 'waits');
            run.ok = !!(m && m.open && m.bar && m.track === COURSE) && (!early || run.answered) && (!REQUIRE_LOCK || !!run.atPress?.locked);
            if (!run.ok) run.why = !m || !m.open ? 'editor not open' : m.track !== COURSE ? `editor on ${m.track}, not the link course` : !m.bar ? 'bar not shown' : REQUIRE_LOCK && !run.atPress?.locked ? 'pointer not locked at the press' : 'early press got no line (editPress waits)';
        } catch (e) {
            run.ok = false;
            run.why = String(e && e.message || e).slice(0, 200);
        }
        if (SHOT) { mkdirSync(dirname(SHOT), { recursive: true }); await page.screenshot({ path: SHOT }).catch((e) => res.log.push(`shot: ${e.message}`.slice(0, 200))); }
        if (!run.ok) fails++;
        await ctx.close();
    }
} finally {
    await browser.close();
}
res.ok = fails === 0;
res.summary = res.runs.map((r) => `${r.lang}/${r.profile}#${r.n}: ${r.ok ? 'PASS' : 'FAIL ' + r.why} (press ${r.pressMs} ms, list ${r.listAnsweredMs ?? '-'} ms, open ${r.openMs ?? '-'} ms, at press serverTracks ${r.atPress?.serverTracks}, walls ${r.atPress?.walls}, locked ${r.atPress?.locked}, answered ${r.answered ?? '-'})`);
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(res, null, 1).replace(/[\u0080-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`));
console.log(JSON.stringify({ ok: res.ok, site, blocked: res.blocked.length, summary: res.summary }));
process.exit(res.ok ? 0 : 1);
