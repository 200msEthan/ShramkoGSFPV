// Lane m87-fit, stage S3 (the owner's message 87 of 2026-12-20: "I enabled the saved course, it says walls are being
// built, step 3 of 3 hangs 2 minutes, then: The saved course does not fit the walls here, so it is not shown."). The
// pilot's own path with the MOUSE at 1536x730, device scale 1.25, fresh browser profile, against a local release build and
// a local API whose DATA_DIR is a copy of the live data (the scene's two saved courses):
//   open     fly/?scene=<scan>, Keyboard on the Controls screen, a click into the scene
//   menu     key Esc opens the pause menu (key P when Esc did not), the item 'Course: fly the course saved for this scene'
//            clicked by the mouse
//   progress while the walls are built in the browser the line names the step in plain words and the time on it
//            ('..., 0:12 on this step. Step 3 of 3 ...')
//   shown    the saved course is shown (course source 'server', gates > 0) and no line says 'not shown'
//   node tools/bench/scripts/m87-fit-accept.mjs <dist> <scan> <out.json> [shot.png]
// PORT (7902) serves the dist folder (serve-csp.mjs); API_PORT (7903) runs apps/api/server.py on a fresh copy of LIVE_COPY
// (U:/Temp/gsfpv-train6/live-copy, never written) under TEMP_DIR. Drawn (the walls build needs WebGPU): run it inside the
// GPU lock. Nothing is saved or sent. Prints one JSON verdict, exit 1 when a step fails.
import { createRequire } from 'node:module';
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { pickBrowser } from '../src/chrome.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [where, scan, outPath, shot] = process.argv.slice(2);
// SITE mode (train 6 v1516-verify): <where> an https address (the live site): nothing is served or started, every POST of the
// page is stopped (read-only); 'progress' then also passes when the walls come published and the course shows within
// AT_ONCE_S seconds of the click (no build, so no step lines); 'shown' also asks for all the gates of the loaded track.
const SITE = /^https?:/.test(where ?? '') ? where.replace(/\/$/, '') : null;
if (!where || !scan || !outPath) {
    console.error('usage: m87-fit-accept.mjs <dist folder | https site> <scan> <out.json> [shot.png]');
    process.exit(2);
}
const env = process.env;
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const API_DIR = resolve(env.API_DIR || join(REPO, 'apps', 'api'));
const PORT = Number(env.PORT || 7902);
const API_PORT = Number(env.API_PORT || 7903);
const TEMP = env.TEMP_DIR || 'U:/Temp/gsfpv-train6/m87-fit';
const LIVE = env.LIVE_COPY || 'U:/Temp/gsfpv-train6/live-copy';
const LOAD_MAX_MS = Number(env.LOAD_MAX_MS || 600_000);
const base = SITE ? `${SITE}/en` : `http://localhost:${PORT}/en`;
const API = SITE ?? `http://127.0.0.1:${API_PORT}`;
const AT_ONCE_S = Number(env.AT_ONCE_S || 30);
const W = 1536, H = 730, DSF = 1.25;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const res = { address: base, api: API, dist: SITE ? null : resolve(where), scan, size: [W, H], dsf: DSF, date: new Date().toISOString(), steps: {}, lines: [] };
const fails = [];
const judge = (step, ok, why) => { res.steps[step] = { ok: !!ok, ...why }; if (!ok) fails.push(step); console.log(`${step}: ${ok ? 'PASS' : 'FAIL'} ${JSON.stringify(why).slice(0, 300)}`); };
async function until(fn, ok, ms, step = 400) {
    const t0 = Date.now();
    let v = await fn();
    while (!ok(v) && Date.now() - t0 < ms) { await sleep(step); v = await fn(); }
    return { ok: ok(v), v, ms: Date.now() - t0 };
}
// in-page code as plain functions (the page's CSP forbids strings to eval)
const SNAP = () => {
    const g = window.__gsfpv || {};
    const c = g.course || {};
    const w = g.walls || {};
    const msgs = [...document.querySelectorAll('.msg')].filter((e) => e.getClientRects().length).map((e) => (e.textContent || '').trim().slice(0, 300));
    return { status: g.status ?? null, source: c.source ?? null, track: c.track ?? null, gates: c.gates ?? 0, problem: c.problem ?? null, cprog: c.progress ?? null,
        walls: w.state ?? null, wsource: w.source ?? null, wprog: w.progress ?? null, msgs,
        // the walls box: its lead line (data-testid no-collision) and its status line (bake-status: the build's last line with
        // what comes next, 'Now the course is loaded and checked against the walls.')
        box: ['[data-testid=no-collision]', '[data-testid=bake-status]'].map((q) => document.querySelector(q)).filter((e) => e && e.getClientRects().length).map((e) => (e.textContent || '').trim().slice(0, 300)).filter(Boolean),
        lock: document.pointerLockElement ? document.pointerLockElement.tagName : null };
};

const kids = [];
const DATA = join(TEMP, `api-data-${Date.now()}`);
const pick = pickBrowser({ expected: chromium.executablePath() });
let browser = null;
const log = [];
try {
    if (!SITE) {
    cpSync(LIVE, DATA, { recursive: true });
    kids.push(spawn(process.execPath, [join(REPO, 'tools', 'bench', 'scripts', 'serve-csp.mjs'), resolve(where), String(PORT)], { env: { ...env, API_PROXY: API }, stdio: 'ignore' }));
    kids.push(spawn('python', [join(API_DIR, 'server.py')], { env: { ...env, DATA_DIR: DATA, PORT: String(API_PORT), TG_BOT_TOKEN: '', TG_CHAT_ID: '', MIN_FREE_GB: '0' }, stdio: 'ignore' }));
    if (!(await until(() => fetch(`${API}/api/health`).then((r) => r.ok).catch(() => false), (v) => v, 30000, 300)).ok) throw new Error('the local API did not answer /api/health');
    if (!(await until(() => fetch(`${base}/fly/`).then((r) => r.ok).catch(() => false), (v) => v, 30000, 300)).ok) throw new Error('the local site did not answer');
    }
    res.serverTracks = await fetch(`${API}/api/tracks?scene=${scan}`).then((r) => r.json()).then((j) => (j.tracks || []).map((t) => t.id)).catch(() => null);

    browser = await chromium.launch({ ...pick.launch, headless: true });
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF });
    if (SITE) await ctx.route('**/*', (r) => (r.request().method() === 'GET' || r.request().method() === 'HEAD' ? r.continue() : (res.blocked = [...(res.blocked ?? []), `${r.request().method()} ${r.request().url()}`.slice(0, 120)], r.abort())));
    const page = await ctx.newPage();
    page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`.slice(0, 300)));
    const snap = () => page.evaluate(SNAP);
    const boxOf = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length || e.closest('[hidden]')) return null; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, text: (e.textContent || '').trim().slice(0, 120) }; }, sel);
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
    const inView = (b) => b && b.y > 0 && b.y < H && b.x > 0 && b.x < W;
    async function wheelTo(sel) {
        for (let n = 0; n < 20; n++) {
            const b = await stableBox(sel, 2000);
            if (inView(b)) { await click(b.x, b.y, 800); return b; }
            await page.mouse.move(W / 2, H / 2);
            await page.mouse.wheel(0, b && b.y < 0 ? -300 : 300);
            await sleep(250);
        }
        return null;
    }

    // ---- open
    const t0 = Date.now();
    await page.goto(`${base}/fly/?scene=${scan}&nowarn=1`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    const ready = await until(snap, (s) => s.status === 'ready' || s.status === 'error', 300000, 1000);
    const KB = '.screen.radio [data-action="radio-keyboard"]';
    if (await page.waitForSelector(KB, { timeout: 15000 }).then(() => true).catch(() => false)) { const b = await stableBox(KB); if (b) await click(b.x, b.y, 1500); }
    await click(W / 2, H / 2, 900);
    judge('open', ready.v.status === 'ready', { status: ready.v.status, ms: ready.ms, lock: (await snap()).lock, serverTracks: res.serverTracks });
    if (ready.v.status !== 'ready') throw new Error('page not ready');

    // ---- menu: Esc, then the item by the mouse
    const panelOpen = async () => !!(await boxOf('#ui .pause-menu'));
    await page.keyboard.press('Escape');
    let how = 'Esc';
    if (!(await until(panelOpen, (v) => v, 4000, 250)).ok) { await page.keyboard.press('KeyP'); how = 'P'; }
    const open = (await until(panelOpen, (v) => v, 6000, 250)).ok;
    const ITEM = '[data-action="pause.course.load"]';
    if (open && !(await boxOf(ITEM))) { const more = await stableBox('[data-action="menu-more"]', 2000); if (more) await click(more.x, more.y, 500); }
    const item = open ? await wheelTo(ITEM) : null;
    const tClick = Date.now();
    judge('menu', open && !!item, { how, open, item });
    if (!item) throw new Error('the menu item was not found');

    // ---- progress and the verdict: every distinct line until the course shows or a line refuses it
    const seen = new Set();
    const refusedRe = /not shown/i;
    const outcome = await until(async () => {
        const s = await snap();
        for (const text of [s.wprog, s.cprog, ...s.msgs, ...s.box]) {
            if (text && !seen.has(text)) { seen.add(text); res.lines.push({ s: Math.round((Date.now() - tClick) / 100) / 10, text }); }
        }
        return s;
    }, (s) => (s.source === 'server' && s.gates > 0) || s.msgs.some((m) => refusedRe.test(m)), LOAD_MAX_MS, 500);
    await sleep(2500);
    const after = await snap();
    for (const text of [...after.msgs, ...after.box]) if (!seen.has(text)) { seen.add(text); res.lines.push({ s: Math.round((Date.now() - tClick) / 100) / 10, text }); }
    const stepLines = res.lines.filter((l) => /on this step\. Step \d of \d/.test(l.text));
    const wallsStepLines = stepLines.filter((l) => /^Walls:/.test(l.text));
    const sShown = Math.round((Date.now() - tClick) / 1000) - 2.5;
    const atOnce = !!SITE && stepLines.length === 0 && after.source === 'server' && after.gates > 0 && sShown <= AT_ONCE_S;
    // a build: the box's last line says what follows the walls (the saved course is loaded and checked, not built)
    const thenLoad = res.lines.find((l) => /loaded and checked against the walls/.test(l.text))?.text ?? null;
    judge('progress', (stepLines.length > 0 && !!thenLoad) || atOnce, { atOnce, thenLoad, sShown, wallsSource: after.wsource, stepLines: stepLines.length, wallsStepLines: wallsStepLines.length, first: stepLines[0]?.text ?? null, last: stepLines.at(-1)?.text ?? null });
    const refused = res.lines.filter((l) => refusedRe.test(l.text)).map((l) => l.text);
    const trackGates = after.track ? await fetch(`${API}/api/tracks/${after.track.id}/v${after.track.version ?? 1}`).then((r) => r.json()).then((j) => (j.gates || j.track?.gates || []).length).catch(() => null) : null;
    judge('shown', after.source === 'server' && after.gates > 0 && refused.length === 0 && (trackGates == null || trackGates === after.gates),
        { track: after.track, trackGates, source: after.source, gates: after.gates, problem: after.problem, walls: after.walls, wallsSource: after.wsource, refused, shownLine: after.msgs.find((m) => /^Course for everyone/.test(m)) ?? null, sFromClick: Math.round((Date.now() - tClick) / 1000), sFromOpen: Math.round((Date.now() - t0) / 1000) });
    if (shot) { mkdirSync(dirname(shot), { recursive: true }); await page.screenshot({ path: shot }); res.shot = shot; }
} catch (e) {
    res.error = String(e).slice(0, 400);
    fails.push('error');
}
res.fails = fails;
res.log = log.slice(0, 30);
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(res, null, 1));
await browser?.close().catch(() => {});
for (const k of kids) k.kill();
console.log(JSON.stringify({ verdict: fails.length ? 'FAIL' : 'PASS', address: base, dist: res.dist, fails, steps: Object.fromEntries(Object.entries(res.steps).map(([k, v]) => [k, v.ok ? 'PASS' : 'FAIL'])), error: res.error ?? null }));
process.exit(fails.length ? 1 : 0);
