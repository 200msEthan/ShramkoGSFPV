// Lane m87-default-page, stage S3 (docs/wip/m87-default-page.md): the scene's default course, the on-screen Course
// on/off and the pause menu's 'Courses of this scene'. The pilot's own path with the MOUSE at 1536x730, device scale 1.25,
// a fresh browser profile:
//   open       fly/?scene=<scan> (no course=), Keyboard on the Controls screen, a click into the scene: the catalogue's
//              defaultCourse is shown ON, the drone set before gate 1 (hook course.next 0)
//   buttonOff  a click on the flight screen's Course button: the course is off, the button says off
//   reloadOff  the page opened again in the same profile: the course stays off, the button is there and says off
//   buttonOn   a click on the Course button: the default course is on again
//   list       key Escape (the pause menu), the row 'Courses of this scene': the list shows the scene's courses, the default
//              first and marked; a click on the other course loads it, on
//   node tools/bench/scripts/m87-default-page-accept.mjs <dist folder | https site> <scan> <defaultId> <otherId> <out.json> [shot.png]
// With a dist folder the probe serves it (serve-csp.mjs, port PORT or 7580) and starts the local API (apps/api/server.py,
// port API_PORT or 7581) on DATA_DIR (a copy of the catalogue whose scene entry carries defaultCourse). With an https
// address (the live site, the lane's negative control) it starts nothing: every step only reads (the off mark lives in
// the browser profile of this run). ?render=off: the scan is not drawn. One JSON verdict, exit 1 when a step fails.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { pickBrowser } from '../src/chrome.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [where, scan, defId, otherId, outPath, shotPath] = process.argv.slice(2);
// MODE=ui (car 16 S3, live check m87-default-ui): only the button and the list, no default needed (defId may be '-')
const MODE = process.env.MODE || 'full';
if (!where || !scan || !defId || !otherId || !outPath) {
    console.error('usage: m87-default-page-accept.mjs <dist folder | https site> <scan> <defaultId> <otherId> <out.json> [shot.png]');
    process.exit(2);
}
const env = process.env;
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const LIVE = /^https?:/.test(where);
const PORT = Number(env.PORT || 7580);
const API_PORT = Number(env.API_PORT || 7581);
const base = LIVE ? `${where.replace(/\/$/, '')}/en` : `http://localhost:${PORT}/en`;
const API = `http://127.0.0.1:${API_PORT}`;
const W = 1536, H = 730, DSF = 1.25;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const res = { mode: MODE, address: base, live: LIVE, api: LIVE ? null : API, dataDir: LIVE ? null : env.DATA_DIR ?? null, scan, defId, otherId, size: [W, H], dsf: DSF, date: new Date().toISOString(), steps: {} };
const fails = [];
const judge = (step, ok, why) => { res.steps[step] = { ok: !!ok, ...why }; if (!ok) fails.push(step); console.log(`${step}: ${ok ? 'PASS' : 'FAIL'} ${JSON.stringify(why).slice(0, 300)}`); };
async function until(fn, ok, ms, step = 400) {
    const t0 = Date.now();
    let v = await fn();
    while (!ok(v) && Date.now() - t0 < ms) { await sleep(step); v = await fn(); }
    return { ok: ok(v), v, ms: Date.now() - t0 };
}

const SNAP = `(() => {
    const h = window.__gsfpv || {}; const c = h.course || {};
    const b = document.querySelector('[data-testid=course-switch]');
    const shown = !!(b && !b.hidden && b.getClientRects().length);
    let off = null; try { off = localStorage.getItem('gsfpv.course.off'); } catch (x) { off = null; }
    return { status: h.status ?? null, on: !!c.on, gates: c.gates ?? null, next: c.next ?? null, track: c.track ?? null,
        source: c.source ?? null, problem: c.problem ?? null,
        button: shown ? { pressed: b.getAttribute('aria-pressed'), text: (b.textContent || '').trim(), title: b.title } : null,
        off, lock: document.pointerLockElement ? document.pointerLockElement.tagName : null };
})()`;

const kids = [];
const pick = pickBrowser({ expected: chromium.executablePath() });
let browser = null;
const log = [];
try {
    if (!LIVE) {
        if (!env.DATA_DIR) throw new Error('DATA_DIR (the local catalogue with defaultCourse) is required for a dist folder');
        kids.push(spawn(process.execPath, [join(REPO, 'tools', 'bench', 'scripts', 'serve-csp.mjs'), resolve(where), String(PORT)], { env: { ...env, API_PROXY: API }, stdio: 'ignore' }));
        kids.push(spawn('python', [join(REPO, 'apps', 'api', 'server.py')], { env: { ...env, PORT: String(API_PORT), TG_BOT_TOKEN: '', TG_CHAT_ID: '', MIN_FREE_GB: '0' }, stdio: 'ignore' }));
        const health = () => fetch(`${API}/api/health`).then((r) => r.ok).catch(() => false);
        if (!(await until(health, (v) => v, 30000, 300)).ok) throw new Error('the local API did not answer /api/health');
        if (!(await until(() => fetch(`${base}/fly/`).then((r) => r.ok).catch(() => false), (v) => v, 30000, 300)).ok) throw new Error('the local site did not answer');
    }
    res.catalogDefault = await fetch(`${base.replace(/\/en$/, '')}/api/catalog`).then((r) => r.json()).then((c) => (c.scenes || []).find((s) => s.id === scan)?.defaultCourse ?? null).catch((e) => `error ${String(e).slice(0, 80)}`);

    browser = await chromium.launch({ ...pick.launch, headless: true });
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF });
    if (LIVE) {
        // car 16 S3 (deploy/live-checks.sh): read-only on a live site, every request but GET, HEAD and OPTIONS, and
        // analytics, is aborted and listed in the JSON
        res.blocked = [];
        await ctx.route('**/*', (route) => {
            const r = route.request(); const u = r.url();
            if (!['GET', 'HEAD', 'OPTIONS'].includes(r.method()) || /google-analytics|googletagmanager|doubleclick/.test(u)) {
                res.blocked.push(`${r.method()} ${u.slice(0, 120)}`);
                return route.abort();
            }
            return route.continue();
        });
    }
    const page = await ctx.newPage();
    page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`.slice(0, 300)));
    const snap = () => page.evaluate(SNAP);
    const boxOf = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length || e.closest('[hidden]')) return null; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height, text: (e.textContent || '').trim().slice(0, 160) }; }, sel);
    const inView = (b) => b && b.y > 0 && b.y < H && b.x > 0 && b.x < W;
    async function click(x, y, after = 600) { await page.mouse.move(x, y, { steps: 4 }); await page.mouse.click(x, y); await sleep(after); }
    async function stableBox(sel, ms = 3000) {
        let a = await boxOf(sel);
        for (const t0 = Date.now(); Date.now() - t0 < ms; ) {
            await sleep(400);
            const b = await boxOf(sel);
            if (a && b && Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1) return b;
            a = b;
        }
        return a;
    }
    async function clickSel(sel, after = 800) { const b = await stableBox(sel, 2000); if (!b) return null; await click(b.x, b.y, after); return b; }
    async function wheelTo(sel, after = 800) {
        for (let n = 0; n < 20; n++) {
            const b = await stableBox(sel, 2000);
            if (inView(b)) { await click(b.x, b.y, after); return b; }
            await page.mouse.move(W / 2, H / 2);
            await page.mouse.wheel(0, b && b.y < 0 ? -300 : 300);
            await sleep(250);
        }
        return null;
    }
    async function openPage(first) {
        await page.goto(`${base}/fly/?scene=${scan}&render=off&nowarn=1`, { waitUntil: 'domcontentloaded', timeout: 120000 });
        const ready = await until(snap, (s) => s.status === 'ready' || s.status === 'error', 300000, 1000);
        const KB = '.screen.radio [data-action="radio-keyboard"]';
        if (await page.waitForSelector(KB, { timeout: first ? 15000 : 4000 }).then(() => true).catch(() => false)) await clickSel(KB, 1500);
        await click(W / 2, H / 2, 900);
        return { status: ready.v.status, ms: ready.ms };
    }
    /**
     * A mouse click on the flight screen's Course button. With the pointer locked the pilot sees no cursor: key Escape
     * lets the mouse go first (the page opens its pause menu then), and the button is clicked where it stands.
     */
    async function clickSwitch() {
        const before = await snap();
        let freed = null;
        if (before.lock) {
            await page.keyboard.press('Escape');
            const u = await until(snap, (s) => !s.lock, 4000, 200);
            freed = { unlocked: u.ok, menu: !!(await boxOf('#ui .pause-menu')) };
        }
        const b = await stableBox('[data-testid=course-switch]');
        if (!b) return { box: null, freed };
        // the element under the cursor is the button itself (nothing lies over it)
        const top = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return !!e?.closest('[data-testid=course-switch]'); }, [b.x, b.y]);
        await click(b.x, b.y, 1500);
        return { ...b, top, freed };
    }

    if (MODE === 'ui') {
        // car 16 S3, live check m87-default-ui: no default needed. The flight screen shows the Course button (the scene
        // has saved courses), the pause menu's 'Courses of this scene' lists the scene's courses (otherId among them;
        // the catalogue's default first when there is one). Nothing is clicked in the list (no course is loaded).
        const o = await openPage(true);
        const sh = await until(snap, (s) => !!s.button, 60000, 500);
        judge('shown', o.status === 'ready' && sh.ok, { page: o, catalogDefault: res.catalogDefault, course: sh.v, ms: sh.ms });
        if (o.status !== 'ready') throw new Error('page not ready');
        const menuOpen = async () => !!(await boxOf('#ui .pause-menu'));
        await page.keyboard.press('Escape');
        if (!(await until(menuOpen, (v) => v, 4000, 250)).ok) await page.keyboard.press('Escape');
        const opened = (await until(menuOpen, (v) => v, 6000, 250)).ok;
        if (!(await boxOf('[data-action="pause.course.list"]')) && (await boxOf('[data-action="menu-more"]'))) await clickSel('[data-action="menu-more"]', 500);
        const item = await wheelTo('[data-action="pause.course.list"]', 1000);
        const listUp = await until(() => page.evaluate(() => [...document.querySelectorAll('[data-testid=course-list] .course-list-row')].map((r) => ({ id: r.dataset.course, text: (r.textContent || '').trim().slice(0, 120), isDefault: r.classList.contains('default') }))), (rows) => rows.length >= 2, 15000, 400);
        const rows = listUp.v;
        if (shotPath) { mkdirSync(dirname(shotPath), { recursive: true }); await page.screenshot({ path: shotPath }); }
        const cd = typeof res.catalogDefault === 'string' && !res.catalogDefault.startsWith('error') ? res.catalogDefault : null;
        const catalogRead = !String(res.catalogDefault ?? '').startsWith('error');
        judge('list', catalogRead && opened && !!item && rows.length >= 2 && rows.some((r) => r.id === otherId) && (cd ? rows[0]?.id === cd && rows[0]?.isDefault : !rows.some((r) => r.isDefault)),
            { menu: { opened }, item, rows, catalogDefault: cd, catalogRead });
        // PICK=1 (train 6 v1516-verify, car 16 d on a live site without a default): a click on otherId's row loads it, on
        if (env.PICK === '1') {
            const row = await clickSel(`[data-testid=course-list] [data-course="${otherId}"]`, 1000);
            const on = await until(snap, (s) => (s.on && s.track?.id === otherId) || !!s.problem, 180000, 500);
            const listGone = !(await boxOf('[data-testid=course-list]'));
            judge('pick', !!row && on.ok && on.v.on && on.v.track?.id === otherId && on.v.gates > 0, { row, listGone, ms: on.ms, on: on.v.on, track: on.v.track, gates: on.v.gates, next: on.v.next, problem: on.v.problem, button: on.v.button });
        }
        throw null; // done: the shared ending below writes the verdict
    }

    // ---- open: the default course on, the drone before gate 1
    const o = await openPage(true);
    const on1 = await until(snap, (s) => (s.on && s.track?.id === defId) || !!s.problem, 120000, 500);
    judge('open', o.status === 'ready' && on1.ok && on1.v.on && on1.v.track?.id === defId && on1.v.next === 0 && on1.v.button?.pressed === 'true', { page: o, catalogDefault: res.catalogDefault, course: on1.v, ms: on1.ms });
    if (o.status !== 'ready') throw new Error('page not ready');

    // ---- the on-screen button turns it off
    const b1 = await clickSwitch();
    const off1 = await until(snap, (s) => !s.on, 5000, 250);
    judge('buttonOff', !!b1?.top && off1.ok && off1.v.button?.pressed === 'false' && String(off1.v.off ?? '').includes(scan), { button: b1, course: off1.v });

    // ---- reload: still off
    const o2 = await openPage(false);
    await sleep(8000);
    const s2 = await snap();
    judge('reloadOff', o2.status === 'ready' && !s2.on && s2.button?.pressed === 'false', { page: o2, course: s2 });

    // ---- the button on again
    const b2 = await clickSwitch();
    const on2 = await until(snap, (s) => (s.on && s.track?.id === defId) || !!s.problem, 60000, 400);
    judge('buttonOn', !!b2?.top && on2.ok && on2.v.on && on2.v.track?.id === defId && on2.v.button?.pressed === 'true', { button: b2, course: on2.v, ms: on2.ms });

    // ---- Escape, Courses of this scene, the other course
    const menuOpen = async () => !!(await boxOf('#ui .pause-menu'));
    await page.keyboard.press('Escape');
    let how = 'Escape';
    if (!(await until(menuOpen, (v) => v, 4000, 250)).ok) { await page.keyboard.press('Escape'); how = 'Escape twice (the first let the pointer lock go)'; }
    const opened = (await until(menuOpen, (v) => v, 6000, 250)).ok;
    let item = await boxOf('[data-action="pause.course.list"]');
    if (!item && (await boxOf('[data-action="menu-more"]'))) await clickSel('[data-action="menu-more"]', 500);
    item = await wheelTo('[data-action="pause.course.list"]', 1000);
    const listUp = await until(() => page.evaluate(() => [...document.querySelectorAll('[data-testid=course-list] .course-list-row')].map((r) => ({ id: r.dataset.course, text: (r.textContent || '').trim().slice(0, 120), isDefault: r.classList.contains('default') }))), (rows) => rows.length >= 2, 15000, 400);
    const rows = listUp.v;
    if (shotPath) { mkdirSync(dirname(shotPath), { recursive: true }); await page.screenshot({ path: shotPath }); }
    const row = await clickSel(`[data-testid=course-list] [data-course="${otherId}"]`, 1000);
    const on3 = await until(snap, (s) => (s.on && s.track?.id === otherId) || !!s.problem, 60000, 400);
    const listGone = !(await boxOf('[data-testid=course-list]'));
    judge('list', opened && !!item && rows.length >= 2 && rows[0]?.id === defId && rows[0]?.isDefault && rows.filter((r) => r.isDefault).length === 1 && !!row && on3.ok && on3.v.on && on3.v.track?.id === otherId,
        { menu: { opened, how }, item, rows, row, course: on3.v, ms: on3.ms, listGone });
} catch (e) {
    if (e !== null) { res.error = String(e).slice(0, 400); fails.push('error'); }
}
res.fails = fails;
res.log = log.slice(0, 30);
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(res, null, 1));
await browser?.close().catch(() => {});
for (const k of kids) k.kill();
console.log(JSON.stringify({ verdict: fails.length ? 'FAIL' : 'PASS', address: base, fails, steps: Object.fromEntries(Object.entries(res.steps).map(([k, v]) => [k, v.ok ? 'PASS' : 'FAIL'])), error: res.error ?? null }));
process.exit(fails.length ? 1 : 0);
