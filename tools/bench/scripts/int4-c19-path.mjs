// Integration car 19 (train 6), 'Proved on the pilot's path': the pilot acts while the page is still waiting for the
// scene's course list, with the MOUSE at 1536x730 (device scale 1.25), a fresh profile per case, the pointer locked by a
// click into the scene before the press. The list /api/tracks?scene=<SCENE> is held until LIST_DELAY_MS after the PRESS (a
// probe-side hold in the browser: nothing on the server changes; counted from its request, a slow page, 5-78 s to 'ready'
// on live, had the list in before the press, because the page asks it with the scan). The scene page has no course link.
// Cases (CASES, comma list; default all), each in every language of LANGS (default en,es,pl,ru):
//   pause-gen  key P (the pause menu), the mouse on 'Generate a course': the 'Generate a course' dialog is up (at once, or
//              a short line and then the dialog) and still up 3 s later
//   shift-g    key Shift+G: the dialog (at once or after a line); the mouse on Here and Build: a course is made whose
//              anchor is the drone's place at the press (<= 1.5 m) and it stays when the list comes in (4 s after it)
//   load       key P, the mouse on 'Fly the course saved for this scene': a line, then the list's first course is laid,
//              never another one laid after the press
//   adopt      a room guest's adopt (course.adopt, as app/builtin/rooms.ts hands the host's course: seed 4242 pro wide)
//              while the list loads: the host's course is laid and stays 4 s after the list is in; the saved course
//              never replaces it
// A press whose result is not there 1 s later must have been answered by a new line in the messages (.msg-text) or by the
// course's progress box (gen-progress, walls box) within 2.5 s. REQUIRE_EARLY (default 1 when LIST_DELAY_MS > 0): the
// held list must not have answered at the press. REQUIRE_LOCK (default 1): the pointer must be locked at the press.
// env: LANGS, CASES, LIST_DELAY_MS=8000, WAIT_MS=60000, SCENE=d752c7bd, RENDER=1 (draw the scene; default render=off).
// Read-only: every request but GET, HEAD and OPTIONS is aborted. usage: node int4-c19-path.mjs <site> <out.json>.
// One JSON verdict on stdout; exit 1 on a FAIL.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pickBrowser } from '../src/chrome.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [site, outPath] = process.argv.slice(2);
if (!site || !outPath) { console.error('usage: int4-c19-path.mjs <site> <out.json>'); process.exit(2); }
const env = process.env;
const SCENE = env.SCENE || 'd752c7bd';
const LIST_DELAY_MS = Number(env.LIST_DELAY_MS ?? 8000);
const WAIT_MS = Number(env.WAIT_MS || 60000);
const LANGS = (env.LANGS || 'en,es,pl,ru').split(',');
const ALL = ['pause-gen', 'shift-g', 'load', 'adopt'];
const CASES = env.CASES ? env.CASES.split(',') : ALL;
const REQUIRE_EARLY = (env.REQUIRE_EARLY ?? (LIST_DELAY_MS > 0 ? '1' : '0')) === '1';
const REQUIRE_LOCK = (env.REQUIRE_LOCK ?? '1') === '1';
const HOST = { seed: 4242, level: 'pro', spread: 'wide', anyQuality: false };
const W = 1536, H = 730;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const STATE = `(() => {
    const g = window.__gsfpv || {}; const c = g.course || null;
    const vis = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const s = g.session && g.session.runner ? g.session.runner.sim.s : null;
    const bake = document.querySelector('[data-testid=bake-status]');
    const r = c && c.request ? c.request : null;
    return { status: g.status ?? null, serverTracks: c ? c.serverTracks : null, track: c && c.track ? c.track.id : null,
        source: c ? c.source ?? null : null, gates: c ? c.gates : 0,
        request: r ? { seed: r.seed, level: r.level, spread: r.spread, anchor: r.anchor ? [...r.anchor].map((v) => Math.round(v * 100) / 100) : null } : null,
        dialog: vis(document.querySelector('[data-testid=gen-dialog]')), menu: !!document.querySelector('.pause-menu'),
        locked: !!document.pointerLockElement, drone: s ? [s[0], s[1], s[2]].map((v) => Math.round(v * 100) / 100) : null,
        box: vis(document.querySelector('[data-testid=gen-progress]')) || (vis(bake) && !!(bake.textContent || '').trim())
            || vis(document.querySelector('[data-testid=walls-busy]')),
        lines: [...document.querySelectorAll('.msg-stack .msg-text')].map((e) => (e.textContent || '').trim().slice(0, 140)) };
})()`;
const flat = (a, b) => (a && b ? Math.round(Math.hypot(a[0] - b[0], a[2] - b[2]) * 100) / 100 : null);

const res = { site, scene: SCENE, listDelayMs: LIST_DELAY_MS, size: [W, H], dsf: 1.25, requireEarly: REQUIRE_EARLY, requireLock: REQUIRE_LOCK, date: new Date().toISOString(), runs: [], blocked: [], log: [] };
const pick = pickBrowser({ expected: chromium.executablePath() });
const browser = await chromium.launch({ ...pick.launch, headless: true });

/** the first course id of the scene's list, whatever the list's wrapping */
function firstId(body) {
    try {
        const j = JSON.parse(body);
        const arr = Array.isArray(j) ? j : j.tracks || j.items || j.rows || j.list || [];
        const r = arr[0];
        return r ? r.id ?? r.trackId ?? null : null;
    } catch { return null; }
}

async function runCase(lang, what) {
    const r = { lang, case: what, timeline: [] };
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.25, locale: lang });
    const t00 = Date.now();
    let markPressed = () => undefined;
    /** the time of the press; also resolved when the case ends without one, so that no answer is held for ever */
    const pressed = new Promise((resolve) => { markPressed = () => resolve(Date.now()); });
    await ctx.route('**/*', async (route) => {
        const q = route.request(); const u = q.url();
        if (!['GET', 'HEAD', 'OPTIONS'].includes(q.method()) || /google-analytics|googletagmanager|doubleclick/.test(u)) {
            res.blocked.push(`${q.method()} ${u.slice(0, 120)}`);
            return route.abort();
        }
        if (/\/api\/tracks\?scene=/.test(u)) {
            r.listAskedMs ??= Date.now() - t00;
            const resp = await route.fetch().catch(() => null);
            if (!resp) return route.abort().catch(() => null);
            const body = await resp.text();
            r.listFirst ??= firstId(body);
            if (LIST_DELAY_MS > 0) await sleep(Math.max(0, (await pressed) + LIST_DELAY_MS - Date.now()));
            r.listAnsweredMs ??= Date.now() - t00;
            return route.fulfill({ response: resp, body }).catch(() => null);
        }
        return route.continue().catch(() => null);
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => res.log.push(`${lang}/${what} pageerror: ${e.message}`.slice(0, 300)));
    const menuClick = async (id) => {
        await page.waitForSelector('.pause-menu', { timeout: 8000 });
        const more = page.locator('.pause-menu [data-action="menu-more"]');
        let b = page.locator(`.pause-menu [data-action="${id}"]`);
        if ((await b.count()) && !(await b.first().isVisible()) && (await more.count())) { await more.first().click(); await sleep(300); b = page.locator(`.pause-menu [data-action="${id}"]`); }
        r.item = { id, found: (await b.count()) > 0, enabled: (await b.count()) > 0 && (await b.first().isEnabled()) };
        if (!r.item.found) return;
        // a slow page draws a frame in seconds: after 3 s without the scroll the click went below the window, closed the menu and read as a lost press (car 28)
        await b.first().scrollIntoViewIfNeeded({ timeout: 30000 }).catch(() => { throw new Error(`the menu item ${id} did not come into view in 30 s`); });
        const bb = await b.first().boundingBox();
        if (!bb) return;
        r.item.label = ((await b.first().textContent()) || '').trim().slice(0, 80);
        await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
        r.item.clickedMs = Date.now() - t00;
    };
    const dialogClick = async (act) => {
        const b = page.locator(`[data-testid=gen-dialog] [data-action="${act}"]`);
        if (!(await b.count())) return false;
        const bb = await b.first().boundingBox();
        if (!bb) return false;
        await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
        await sleep(250);
        return true;
    };
    try {
        await page.goto(`${site}/${lang}/fly/?scene=${SCENE}&nowarn=1${env.RENDER === '1' ? '' : '&render=off'}&set.input.howToFly=false`, { waitUntil: 'domcontentloaded', timeout: 120000 });
        let st = null;
        while (Date.now() - t00 < 300000) { st = await page.evaluate(() => window.__gsfpv?.status ?? null); if (st === 'ready' || st === 'error') break; await sleep(100); }
        r.readyMs = Date.now() - t00;
        if (st !== 'ready') throw new Error(`page status ${st}`);
        const radio = page.locator('.screen.radio [data-action="radio-keyboard"]');
        if (await radio.count()) { await radio.first().click({ timeout: 5000 }).catch(() => null); await sleep(300); }
        await page.mouse.click(W / 2, H * 0.6);
        await sleep(150);
        const before = await page.evaluate(STATE);
        r.atPress = { ...before, lines: undefined };
        r.pressMs = Date.now() - t00;
        // early: the held list had not answered yet (the probe's own knowledge; an old page without the course hook reads
        // serverTracks null, the new one -1)
        r.early = r.listAnsweredMs === undefined;
        markPressed();
        if (what === 'pause-gen' || what === 'load') {
            await page.keyboard.press('KeyP');
            await menuClick(what === 'load' ? 'pause.course.load' : 'pause.course');
        } else if (what === 'shift-g') {
            await page.keyboard.down('Shift'); await page.keyboard.press('KeyG'); await page.keyboard.up('Shift');
        } else {
            r.adoptHook = await page.evaluate((h) => { const c = window.__gsfpv.course; if (!c || !c.adopt) return false; c.adopt({ seed: h.seed, request: { ...h } }); return true; }, HOST);
        }
        const tp = Date.now();
        const seen = new Set(before.lines);
        let m = null, last = '', wrong = null, built = false;
        const done = (s) => {
            if (what === 'pause-gen') return s.dialog;
            if (what === 'shift-g') return built && s.gates > 0 && !!s.request && !!s.request.anchor && !s.dialog;
            if (what === 'load') return !!r.listFirst && s.track === r.listFirst;
            return !!s.request && s.request.seed === HOST.seed && s.request.level === HOST.level && s.request.spread === HOST.spread && !!s.track && s.track !== r.listFirst;
        };
        while (Date.now() - tp < WAIT_MS) {
            m = await page.evaluate(STATE);
            const ms = Date.now() - tp;
            const fresh = m.lines.filter((l) => !seen.has(l));
            if (fresh.length && r.lineMs === undefined) { r.lineMs = ms; r.line = fresh[0]; }
            if (m.box && r.boxMs === undefined) r.boxMs = ms;
            if (m.dialog && r.dialogMs === undefined) r.dialogMs = ms;
            for (const l of m.lines) seen.add(l);
            if (what === 'shift-g' && m.dialog && !built) {
                r.clicks = [await dialogClick('gen-where-here'), await dialogClick('gen-build')];
                built = r.clicks.every(Boolean);
                r.builtMs = Date.now() - tp;
                continue;
            }
            // a course laid after the press that is not the asked one
            if (what === 'load' && m.track && m.track !== before.track && r.listFirst && m.track !== r.listFirst && !wrong) wrong = m.track;
            if ((what === 'adopt' || what === 'shift-g') && r.listFirst && m.track === r.listFirst && !wrong) wrong = m.track;
            const sig = JSON.stringify({ ...m, lines: m.lines.length, drone: undefined });
            if (sig !== last) r.timeline.push({ s: Math.round(ms / 100) / 10, ...m, lines: undefined, drone: undefined });
            last = sig;
            const listIn = r.listAnsweredMs !== undefined;
            const hold = what === 'pause-gen' ? 3000 : what === 'load' ? 0 : 4000;
            if (done(m)) {
                r.doneMs ??= ms;
                // adopt and shift-g: the course must outlive the list's arrival (the saved course never replaces it)
                const sinceList = listIn ? Date.now() - t00 - r.listAnsweredMs : -1;
                if (ms - r.doneMs >= hold && (what === 'pause-gen' || what === 'load' || sinceList >= 4000)) break;
            } else r.doneMs = undefined;
            await sleep(200);
        }
        r.final = { ...m, lines: m?.lines.slice(-3) };
        const ok = !!m && done(m);
        if (what === 'shift-g') {
            r.anchor = m?.request?.anchor ?? null;
            r.anchorFromPressed = flat(before.drone, r.anchor);
        }
        const firstAnswer = what === 'pause-gen' || what === 'shift-g' ? r.dialogMs : r.doneMs;
        r.answered = (firstAnswer !== undefined && firstAnswer <= 1000) || (r.lineMs !== undefined && r.lineMs <= 2500) || (r.boxMs !== undefined && r.boxMs <= 2500);
        const placeOk = what !== 'shift-g' || (r.anchorFromPressed !== null && r.anchorFromPressed <= 1.5);
        r.ok = ok && !wrong && r.answered && placeOk && (!REQUIRE_EARLY || r.early) && (!REQUIRE_LOCK || !!before.locked);
        if (!r.ok) {
            r.why = REQUIRE_LOCK && !before.locked ? 'pointer not locked at the press'
                : REQUIRE_EARLY && !r.early ? `the list was in before the press (answered ${r.listAnsweredMs} ms, press ${r.pressMs} ms)`
                : !ok ? `not done in ${WAIT_MS} ms${r.item && !r.item.enabled ? ' (menu item disabled)' : ''}${r.item && !r.item.found ? ' (menu item not found)' : ''}`
                : wrong ? `wrong course ${wrong} laid` : !placeOk ? `course not at the pressed place (${r.anchorFromPressed} m)` : 'no line while it waited';
        }
        if (wrong) r.wrong = wrong;
    } catch (e) {
        r.ok = false;
        r.why = String(e && e.message || e).slice(0, 200);
    }
    markPressed();
    await ctx.close();
    return r;
}

try {
    for (const lang of LANGS) {
        for (const c of CASES) {
            if (!ALL.includes(c)) { res.runs.push({ lang, case: c, ok: false, why: 'unknown case' }); continue; }
            res.runs.push(await runCase(lang, c));
            mkdirSync(dirname(outPath), { recursive: true });
            writeFileSync(outPath, JSON.stringify(res, null, 1));
        }
    }
} finally {
    await browser.close();
}
res.ok = res.runs.length > 0 && res.runs.every((c) => c.ok);
res.summary = res.runs.map((c) => `${c.lang}/${c.case}: ${c.ok ? 'PASS' : 'FAIL ' + c.why} (press ${c.pressMs ?? '-'} ms, list in ${c.listAnsweredMs ?? '-'} ms, locked ${c.atPress?.locked ?? '-'}, line ${c.lineMs ?? '-'} ms '${(c.line || '').slice(0, 60)}', dialog ${c.dialogMs ?? '-'} ms, done ${c.doneMs ?? '-'} ms, final ${c.final?.track ?? '-'}${c.anchorFromPressed != null ? `, anchor ${c.anchorFromPressed} m from the press` : ''})`);
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(res, null, 1).replace(/[\u0080-￿]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`));
console.log(JSON.stringify({ ok: res.ok, site, blocked: res.blocked.length, summary: res.summary }));
process.exit(res.ok ? 0 : 1);
