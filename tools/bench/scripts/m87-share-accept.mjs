// Lane m87-share (train 6), stage S3: the owner's message 87 by the MOUSE at 1536 x 730, device scale 1.25. "I created a course
// and saved it. I send the Share link, but the person who opens it has no course to fly." The pilot's path:
//   A.open       profile A opens the scan (SCENE, default d752c7bd: no published walls), a click into the scene; the page lists
//                the courses the server keeps for it
//   A.loadSaved  key P, the pause menu's 'Load course' (pause.course.load) by the mouse: the owner's saved course is shown
//   A.share      key P, Share (pause.share): the panel gives the picture link (share-url, /s/<id>) and the plain flight address
//                (share-fly-url); both carry the course (the saved id) and the scene transform (tf=)
//   B.<link>.courseOn      a NEW profile (fresh storage, no walls cached) opens the link; the first-visit question, when it
//                shows, is answered by its first answer (mouse); no menu is opened: the course comes on by itself (after the
//                walls are built), the same course id and gate count as A's
//   B.<link>.beforeGate1   the drone stands on the way-in side of gate 1, near it
//   B.<link>.throughGate1  a click into the scene, then the drone is moved by the probe on a straight line from where it stands
//                to the front of gate 1 and through it (the course-finish-probe line mover, physics stepping): gate 1 counts
// <link> is 'fly' (the plain address) and 'picture' (/s/<id>, its page sends the visitor on). The picture row is drawn and
// pictured once (SHOT); profile A is drawn (the share picture needs a frame); the fly row runs with render=off.
// The probe serves the dist folder (serve-csp.mjs on PORT, default 7940, /api and /s/ to the local API) and starts the local API
// (API_DIR/server.py, default this repository's apps/api, port API_PORT 7941) on a COPY of LIVE_COPY (the live data's read-only
// copy) under TEMP_DIR, with PUBLIC_ORIGIN set to the local site. Share stores a record: never run against the live site.
//   node tools/bench/scripts/m87-share-accept.mjs <dist folder> <out.json> [tag]
// Prints one JSON verdict, exit 1 when a step fails.
import { createRequire } from 'node:module';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { pickBrowser } from '../src/chrome.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [where, outPath, tag = 'head'] = process.argv.slice(2);
// SITE mode (train 6 v1516-verify, car 15 b on the live site): <where> an https address and MODE=built only: profile A generates
// a course and does NOT save it (no track is created), Share stores the one share record any pilot's Share stores; every other
// request but GET/HEAD/OPTIONS is stopped in both profiles (no analytics, no save). B also reads the course chip and checks
// that the course clock runs after gate 1. Nothing is served or started.
const SITE = /^https?:/.test(where ?? '') ? where.replace(/\/$/, '') : null;
if (!where || !outPath || (SITE && process.env.MODE !== 'built')) {
    console.error('usage: m87-share-accept.mjs <dist folder | https site with MODE=built> <out.json> [tag] (Share stores a record)');
    process.exit(2);
}
const env = process.env;
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const API_DIR = resolve(env.API_DIR || join(REPO, 'apps', 'api'));
const PORT = Number(env.PORT || 7940), API_PORT = Number(env.API_PORT || 7941);
const SCENE = env.SCENE || 'd752c7bd';
const TEMP = env.TEMP_DIR || 'U:/Temp/gsfpv-train6/m87-share';
const LIVE_COPY = env.LIVE_COPY || 'U:/Temp/gsfpv-train6/live-copy';
const SHOT = env.SHOT || 'U:/Temp/gsfpv-train6/shots/m87-share-recipient.png';
const WAIT_MS = Number(env.WAIT_MS || 600000);
// OFF=1 (a dry run, no GPU lock): profile A with render=off too (the share may then come without its picture link)
const OFF = env.OFF === '1';
// the owner's own Scene size when he saved his courses (their transform [2.297, -36.4, -3.2, -3.8]; the share records of
// 2026-12-19 hold shared.size 2.297): profile A flies at it, as the owner's settings did (a load at size 1 is refused by the
// fit check, lane m87-fit's part)
const A_PARAMS = env.A_PARAMS ?? 'sz=2.297';
// MODE=saved (default): A loads the owner's saved course (pause.course.load); MODE=generate: A generates a course and saves it
// for everyone, then shares (the same saved-id path, for a branch where the owner's courses do not pass the load check)
const MODE = env.MODE || 'saved';
const ORIGIN = SITE ?? `http://localhost:${PORT}`;
const API = SITE ?? `http://127.0.0.1:${API_PORT}`;
const W = 1536, H = 730, VIEW = { viewport: { width: W, height: H }, deviceScaleFactor: 1.25 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T0 = Date.now();
const log = (...a) => console.error(`[${((Date.now() - T0) / 1000).toFixed(0).padStart(4)}s]`, ...a);

const res = { tag, site: ORIGIN, api: API, apiDir: API_DIR, dist: SITE ? null : resolve(where), scene: SCENE, size: [W, H], dsf: 1.25, date: new Date().toISOString(), steps: {}, facts: {}, errors: [] };
const fails = [];
const step = (name, ok, fact) => { res.steps[name] = ok ? 'PASS' : 'FAIL'; res.facts[name] = fact; if (!ok) fails.push(name); log(res.steps[name], name, JSON.stringify(fact ?? null).slice(0, 400)); };
async function until(fn, ok, ms, every = 400) {
    const t = Date.now();
    let v = await fn().catch(() => null);
    while (!(v != null && ok(v)) && Date.now() - t < ms) { await sleep(every); v = await fn().catch(() => null); }
    return { ok: v != null && !!ok(v), v, ms: Date.now() - t };
}

/** what the page says: the course (hook), the walls box and progress line, the pause menu, the drone's place */
const READ = () => {
    const g = window.__gsfpv || {}, c = g.course || null;
    const vis = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[hidden]'); };
    const box = c && c.box ? c.box() : null;
    const st = g.session && g.session.sim ? g.session.sim.s : null;
    return {
        href: location.pathname + location.search, status: g.status ?? null, scene: g.session?.scene?.id ?? null,
        on: c ? c.on : null, source: c ? c.source : null, track: c ? c.track : null, gates: c ? c.gates : 0, next: c ? c.next : null,
        serverTracks: c ? c.serverTracks : null, problem: c ? c.problem : null, progress: c ? c.progress ?? null : null,
        box: box ? JSON.stringify(box).slice(0, 240) : null, unit: g.session?.transform ? g.session.transform.s : 1,
        pause: vis(document.querySelector('.pause-menu')), locked: !!document.pointerLockElement,
        pos: st ? [st[0], st[1], st[2]] : null
    };
};

/** the course-finish-probe line mover: while cp.mode is 'line' the state follows a straight line at cp.v (physics steps on) */
const INSTALL = () => {
    const s = window.__gsfpv.session;
    if (window.__cp) return true;
    const cp = window.__cp = { mode: 'idle', a: null, b: null, t0: 0, v: 4, p: null, q: null };
    const prev = s.runner.onStep;
    s.runner.onStep = (sim) => {
        prev?.(sim);
        const st = sim.s;
        if (!cp.q) cp.q = [st[6], st[7], st[8], st[9]];
        const setQ = () => { st[6] = cp.q[0]; st[7] = cp.q[1]; st[8] = cp.q[2]; st[9] = cp.q[3]; if (st[35] === 0) st[34] = 1; };
        if (cp.mode === 'line') {
            const L = Math.max(1e-6, Math.hypot(cp.b[0] - cp.a[0], cp.b[1] - cp.a[1], cp.b[2] - cp.a[2]));
            const f = Math.min(1, ((sim.tick - cp.t0) / 1000) * cp.v / L);
            for (let i = 0; i < 3; i++) { st[i] = cp.a[i] + (cp.b[i] - cp.a[i]) * f; st[3 + i] = ((cp.b[i] - cp.a[i]) / L) * cp.v; }
            st[49] = 0; setQ();
            if (f >= 1) { cp.mode = 'hold'; cp.p = cp.b.slice(); }
        } else if (cp.mode === 'hold') {
            for (let i = 0; i < 3; i++) { st[i] = cp.p[i]; st[3 + i] = 0; }
            st[49] = 0; setQ();
        }
    };
    return true;
};
const rot = (q, v) => { const [w, x, y, z] = q; const ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2]; return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x]; };
const along = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const kids = [];
const DATA = env.DATA_REUSE || join(TEMP, `api-data-${tag}-${Date.now()}`);
// B_FLY=<link> B_PICTURE=<link> B_COURSE=<saved id> B_GATES=<n> DATA_REUSE=<api data folder of that run>: profile B only, A skipped
const B_ONLY = env.B_FLY ? { fly: env.B_FLY, picture: env.B_PICTURE || null, course: env.B_COURSE || null, gates: Number(env.B_GATES || 0) } : null;
const pick = pickBrowser({ expected: chromium.executablePath() });
let browser = null;
try {
    if (!SITE) {
    if (!env.DATA_REUSE) cpSync(LIVE_COPY, DATA, { recursive: true });
    kids.push(spawn(process.execPath, [join(REPO, 'tools', 'bench', 'scripts', 'serve-csp.mjs'), resolve(where), String(PORT)], { env: { ...env, API_PROXY: API }, stdio: 'ignore' }));
    kids.push(spawn('python', [join(API_DIR, 'server.py')], { env: { ...env, DATA_DIR: DATA, PORT: String(API_PORT), PUBLIC_ORIGIN: ORIGIN, TG_BOT_TOKEN: '', TG_CHAT_ID: '', MIN_FREE_GB: '0' }, stdio: 'ignore' }));
    if (!(await until(() => fetch(`${API}/api/health`).then((r) => r.ok), (v) => v, 30000, 300)).ok) throw new Error('the local API did not answer /api/health');
    if (!(await until(() => fetch(`${ORIGIN}/en/fly/`).then((r) => r.ok), (v) => v, 30000, 300)).ok) throw new Error('the local site did not answer');
    }
    // SITE: read-only but for the one POST /api/share of profile A
    const guard = async (ctx, allowShare) => { if (!SITE) return; res.blocked = res.blocked ?? []; await ctx.route('**/*', (route) => { const r = route.request(); const u = new URL(r.url()); if (['GET', 'HEAD', 'OPTIONS'].includes(r.method()) && !/google-analytics|googletagmanager|doubleclick/.test(u.host)) return route.continue(); if (allowShare && r.method() === 'POST' && u.origin === SITE && u.pathname === '/api/share') { res.facts.sharePosts = (res.facts.sharePosts ?? 0) + 1; return route.continue(); } res.blocked.push(`${r.method()} ${r.url().slice(0, 100)}`); return route.abort(); }); };
    browser = await chromium.launch({ ...pick.launch, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });

    const tools = (page) => {
        const read = () => page.evaluate(READ);
        const boxOf = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length || e.closest('[hidden]')) return null; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height, disabled: !!e.disabled }; }, sel);
        const click = async (x, y, after = 600) => { await page.mouse.move(x, y, { steps: 4 }); await page.mouse.click(x, y); await sleep(after); };
        /** the selector brought into view by the mouse wheel, then clicked (folded under More when it is there) */
        const menuItem = async (sel) => {
            if (!(await boxOf(sel))) { const m = await boxOf('[data-action="menu-more"]'); if (m) await click(m.x, m.y, 500); }
            for (let n = 0; n < 20; n++) {
                let b = await boxOf(sel);
                // the list scrolls smoothly: the row is clicked once it stood still for 300 ms
                for (let k = 0; k < 10 && b; k++) { await sleep(300); const c = await boxOf(sel); if (c && Math.abs(c.y - b.y) < 1) break; b = c; }
                if (b && b.y > 8 && b.y < H - 8) { await click(b.x, b.y, 800); return b; }
                await page.mouse.move(W / 2, H / 2);
                await page.mouse.wheel(0, b && b.y < 0 ? -300 : 300);
                await sleep(250);
            }
            return null;
        };
        /**
         * Escape, as the pilot pauses. A headed browser takes the first Escape over a pointer lock itself (the lock goes, the page
         * pauses on the loss); headless Chromium does not, so with the lock held the probe lets it go as that Escape would.
         * Then key P when no pause menu came.
         */
        const openPause = async () => {
            const v0 = await read();
            if (v0.pause && !v0.locked) return true;
            if (v0.locked) await page.evaluate(() => document.exitPointerLock());
            else await page.keyboard.press('Escape');
            if (!(await until(read, (v) => v.pause, 3000, 250)).ok) await page.keyboard.press('KeyP');
            return (await until(read, (v) => v.pause && !v.locked, 8000, 250)).ok;
        };
        return { read, boxOf, click, menuItem, openPause };
    };
    const firstScreen = async (page, T) => {
        const ready = await until(() => page.evaluate(() => !!document.querySelector('button.level-answer') || (window.__gsfpv?.status ?? 'loading') !== 'loading'), (v) => v, 120000, 300);
        await sleep(1200);
        const ans = await T.boxOf('button.level-answer');
        if (ans) await T.click(ans.x, ans.y, 1000);
        // the cookie card of a first visit lies over the Controls screen's lower buttons (S3 run 2: the click on Keyboard landed on it): the pilot answers it first
        const consent = await until(() => T.boxOf('[data-action="consent-decline"]'), (b) => !!b, 3000, 300);
        if (consent.ok) await T.click(consent.v.x, consent.v.y, 800);
        // the Controls screen of a new profile: Keyboard by the mouse (the pilot's own choice of controller, not a menu)
        const KB = '.screen.radio [data-action="radio-keyboard"]';
        const kb = await page.waitForSelector(KB, { timeout: 15000 }).then(() => true, () => false);
        // the button can sit below a 730 px view: the wheel brings it in sight first (menuItem), as the pilot scrolls
        if (kb) await T.menuItem(KB);
        return { ready: ready.ok, answered: !!ans, consent: consent.ok, keyboard: kb };
    };

    // ---- profile A: the owner
    let ownTrack = B_ONLY?.course ? { id: B_ONLY.course, version: 1 } : null, ownGates = B_ONLY?.gates ?? 0, L = B_ONLY ?? {}, wantCourse = B_ONLY?.course ?? null;
    if (!B_ONLY) {
    const ctxA = await browser.newContext({ ...VIEW, permissions: ['clipboard-read', 'clipboard-write'] });
    await guard(ctxA, true);
    const pageA = await ctxA.newPage();
    pageA.on('pageerror', (e) => res.errors.push(`A: ${String(e.message).slice(0, 200)}`));
    pageA.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') res.errors.push(`A console ${m.type()}: ${m.text().slice(0, 200)}`); });
    pageA.on('response', (r) => { if (new URL(r.url()).pathname.startsWith('/api/share')) res.errors.push(`A ${r.request().method()} /api/share ${r.status()}`); });
    const A = tools(pageA);
    await pageA.goto(`${ORIGIN}/en/fly/?scene=${SCENE}&nowarn=1${A_PARAMS ? `&${A_PARAMS}` : ''}${OFF ? '&render=off' : ''}`, { waitUntil: 'load', timeout: 120000 });
    const fsA = await firstScreen(pageA, A);
    // the owner's Scene size is his own setting, not a link's: sz= in A's address shows the shared-settings note (Keep / Reset),
    // which lies over the pause menu's lower rows (S3 run 2: the Share row's click landed on its Keep). Keep, by the mouse.
    const keepBtn = await until(() => A.boxOf('[data-action="shared-keep"]'), (b) => !!b, 8000, 300);
    if (keepBtn.ok) await A.click(keepBtn.v.x, keepBtn.v.y, 800);
    res.facts.keptSize = keepBtn.ok;
    await A.click(W / 2, Math.round(H * 0.6), 800);
    const listed = await until(A.read, (v) => v.scene === SCENE && v.status !== 'loading' && (v.serverTracks ?? -1) > 0, 180000, 500);
    step('A.open', listed.ok, { first: fsA, ...listed.v, ms: listed.ms });

    const pA = await A.openPause();
    const ui = () => pageA.evaluate(() => [...document.querySelectorAll('#ui > *')].filter((e) => e.getClientRects().length && !e.closest('[hidden]')).map((e) => `${e.tagName}.${e.className}`.slice(0, 80)));
    if (!pA) {
        res.facts.noPause = { ui: await ui(), read: await A.read() };
        await pageA.screenshot({ path: join(TEMP, `nopause-${tag}.png`) }).catch(() => undefined);
    }
    const seen = new Set();
    const watch = async () => { const v = await A.read(); if (v.progress) seen.add(v.progress); if (v.box) seen.add(v.box); return v; };
    if (MODE === 'saved') {
        const loadBtn = await A.menuItem('[data-action="pause.course.load"]');
        const loaded = await until(watch, (v) => (v.on && v.source === 'server' && v.gates > 0) || !!v.problem, WAIT_MS, 1000);
        const ok = !!loaded.v && loaded.v.on && loaded.v.source === 'server' && loaded.v.gates > 0;
        step('A.loadSaved', ok, { pause: pA, clicked: !!loadBtn, ms: loaded.ms, track: loaded.v?.track, gates: loaded.v?.gates, problem: loaded.v?.problem, said: [...seen].slice(0, 6) });
        if (ok) { ownTrack = loaded.v.track; ownGates = loaded.v.gates; }
    } else if (MODE === 'generate') {
        // MODE=generate: the pause menu's 'Generate a course', the dialog's Build, then 'Save for everyone' (pause.course.save)
        const genBtn = await A.menuItem('[data-action="pause.course"]');
        const dlg = await until(() => A.boxOf('[data-testid=gen-dialog] [data-action="gen-build"]'), (b) => !!b, 15000, 300);
        if (dlg.ok) await A.click(dlg.v.x, dlg.v.y, 1000);
        const made = await until(watch, (v) => (v.on && v.source === 'generated' && v.gates > 0) || !!v.problem, WAIT_MS, 1000);
        await sleep(1500);
        await A.openPause();
        const saveBtn = await A.menuItem('[data-action="pause.course.save"]');
        const saved = await until(() => pageA.evaluate(() => window.__gsfpv.course.saved), (s) => !!s, 30000, 500);
        const ok = !!made.v && made.v.on && made.v.gates > 0 && saved.ok;
        step('A.makeAndSave', ok, { pause: pA, generate: !!genBtn, build: dlg.ok, ms: made.ms, gates: made.v?.gates, problem: made.v?.problem, save: !!saveBtn, saved: saved.v, said: [...seen].slice(0, 6) });
        if (ok) { ownTrack = { id: saved.v, version: 1 }; ownGates = made.v.gates; }
    } else if (MODE === 'built') {
        // MODE=built (SITE): the pause menu's 'Generate a course', the dialog's Build; never saved
        const genBtn = await A.menuItem('[data-action="pause.course"]');
        const dlg = await until(() => A.boxOf('[data-testid=gen-dialog] [data-action="gen-build"]'), (b) => !!b, 15000, 300);
        if (dlg.ok) await A.click(dlg.v.x, dlg.v.y, 1000);
        const made = await until(watch, (v) => (v.on && v.source === 'generated' && v.gates > 0) || !!v.problem, WAIT_MS, 1000);
        const ok = !!made.v && made.v.on && made.v.source === 'generated' && made.v.gates > 0;
        step('A.build', ok, { pause: pA, generate: !!genBtn, build: dlg.ok, ms: made.ms, gates: made.v?.gates, seed: await pageA.evaluate(() => window.__gsfpv.course.seed ?? null), problem: made.v?.problem, said: [...seen].slice(0, 6) });
        if (ok) ownGates = made.v.gates;
        await sleep(1500);
    }

    await sleep(1500);
    await A.openPause();
    // diagnostics: every panel or screen added to or taken from the page from here on
    await pageA.evaluate(() => { window.__m87seen = []; new MutationObserver((ms) => { for (const m of ms) { for (const n of m.addedNodes) if (n.className && /panel|screen/.test(String(n.className))) window.__m87seen.push(`+${n.className} ${Math.round(performance.now())}`); for (const n of m.removedNodes) if (n.className && /panel|screen/.test(String(n.className))) window.__m87seen.push(`-${n.className} ${Math.round(performance.now())}`); } }).observe(document.body, { childList: true, subtree: true }); });
    // diagnostics: every press and click as the window's capture phase sees it and whether it reached the bubble phase
    await pageA.evaluate(() => {
        window.__m87clicks = [];
        const d = (e) => { const t = e.target instanceof Element ? e.target : null; return `${t ? `${t.tagName}.${String(t.className).slice(0, 30)}[${t.getAttribute('data-action') ?? ''}]` : String(e.target)}`; };
        for (const ty of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
            addEventListener(ty, (e) => window.__m87clicks.push(`cap ${ty} ${d(e)} lock=${!!document.pointerLockElement} at ${e.clientX},${e.clientY} ${Math.round(performance.now())}`), true);
            addEventListener(ty, (e) => window.__m87clicks.push(`bub ${ty} ${d(e)} prevented=${e.defaultPrevented}`), false);
        }
    });
    const shareBtn = await A.menuItem('[data-action="pause.share"]');
    const panels = () => pageA.evaluate(() => ({ now: [...document.querySelectorAll('.panel, .screen, .course-editor, .sonic-start, .sonic-menu')].map((e) => `${e.className}${e.closest('[hidden]') ? ' (hidden)' : ''}`.slice(0, 60)), seen: window.__m87seen ?? [], clicks: (window.__m87clicks ?? []).slice(-24), dialogs: [...document.querySelectorAll('.screen.radio, .panel, .screen.drones, .screen.scenes, .sonic-start:not([hidden]), .sonic-menu, .course-editor:not(.ce-flying)')].map((e) => String(e.className).slice(0, 50)), share: !!window.__gsfpv?.share?.state?.() }));
    res.facts.shareAt = { panelsAfterMenuClick: await panels() };
    // the top bar's Share (data-action share-top) when the pause menu's row opened nothing: the pilot presses the other Share in sight
    if (!(await until(() => A.boxOf('[data-testid="share"]'), (b) => !!b, 4000, 300)).ok) {
        if ((await A.read()).pause) await pageA.keyboard.press('KeyP');
        await sleep(800);
        const top = await A.boxOf('[data-action="share-top"]');
        if (top) await A.click(top.x, top.y, 800);
        res.facts.shareAt.top = !!top;
        res.facts.shareAt.panelsAfterTop = await panels();
    }
    const links = await until(() => pageA.evaluate(() => ({ picture: document.querySelector('[data-testid="share-url"]:not([hidden])')?.value || null, fly: document.querySelector('[data-testid="share-fly-url"]')?.value || null, status: document.querySelector('[data-testid="share-status"]')?.textContent || null })), (v) => !!v.picture && !!v.fly, 60000, 500);
    L = links.v ?? {};
    if (!links.ok) {
        res.facts.shareSeen = { ui: await ui(), panel: await pageA.evaluate(() => (document.querySelector('[data-testid="share"]')?.textContent ?? '').slice(0, 300)), hud: await pageA.evaluate(() => (document.querySelector('.hud')?.textContent ?? '').slice(0, 300)) };
        await pageA.screenshot({ path: join(TEMP, `noshare-${tag}.png`) }).catch(() => undefined);
    }
    const qFly = L.fly ? new URL(L.fly).searchParams : new URLSearchParams();
    const sid = /\/s\/([A-Za-z0-9_-]{11})$/.exec(L.picture ?? '')?.[1] ?? null;
    const pageHtml = sid ? await fetch(`${ORIGIN}/s/${sid}`).then((r) => r.text()).catch(() => '') : '';
    const goHref = (/id="go" href="([^"]+)"/.exec(pageHtml)?.[1] ?? '').replace(/&amp;/g, '&');
    const qGo = new URLSearchParams(goHref.split('?')[1] ?? '');
    wantCourse = ownTrack ? ownTrack.id : null;
    const carries = (q) => q.get('scene') === SCENE && (MODE === 'built' ? /^(g\d+\.|s\.)/.test(q.get('course') ?? '') : !!wantCourse && (q.get('course') ?? '').startsWith(wantCourse)) && ((MODE === 'built' && !q.get('tf')) || /^[0-9.]+,-?[0-9.]+,-?[0-9.]+,-?[0-9.]+$/.test(q.get('tf') ?? ''));
    step('A.share', !!shareBtn && carries(qFly) && !!sid && carries(qGo), { clicked: !!shareBtn, ...L, pageGo: goHref, course: wantCourse, tf: qFly.get('tf') });
    await ctxA.close();
    }

    // ---- profile B: the friend, once per link
    const rows = [['fly', L.fly ? (env.B_DRAWN === '1' ? L.fly : L.fly + (L.fly.includes('?') ? '&' : '?') + 'render=off') : null], ['picture', L.picture ?? null]].filter(([n]) => !env.B_ROWS || env.B_ROWS.split(',').includes(n));
    for (const [name, url] of rows) {
        const dir = join(TEMP, `profile-${tag}-${name}-${Date.now()}`);
        rmSync(dir, { recursive: true, force: true });
        mkdirSync(dir, { recursive: true });
        const ctx = await chromium.launchPersistentContext(dir, { ...pick.launch, headless: true, ...VIEW });
        await guard(ctx, false);
        try {
            const page = ctx.pages()[0] ?? (await ctx.newPage());
            page.on('pageerror', (e) => res.errors.push(`B.${name}: ${String(e.message).slice(0, 200)}`));
            const B = tools(page);
            if (!url) { step(`B.${name}.courseOn`, false, { why: 'no link from A' }); continue; }
            await page.goto(url, { waitUntil: 'load', timeout: 120000 });
            const fsB = await firstScreen(page, B);
            const said = new Set();
            let pauseSeen = false;
            const on = await until(async () => { const v = await B.read(); if (v.progress) said.add(v.progress); if (v.box) said.add(v.box); if (v.pause) pauseSeen = true; return v; }, (v) => v.on && v.gates > 0 && v.gates === ownGates, WAIT_MS, 1000);
            const v = on.v ?? {};
            // the chip can come a moment after the course (its fade-in): up to 8 s
            const chip = (await until(() => page.evaluate(() => { const c = document.querySelector('.course-chip'); return c && !c.hidden && c.getClientRects().length ? (c.textContent || '').trim().slice(0, 120) : null; }), (x) => !!x, 8000, 400)).v;
            step(`B.${name}.courseOn`, on.ok && !pauseSeen && (!wantCourse || v.track?.id === wantCourse || v.source === 'server'), { chip, first: fsB, href: v.href, ms: on.ms, on: v.on, source: v.source, track: v.track, gates: v.gates, problem: v.problem, menuOpened: pauseSeen, said: [...said].slice(0, 8) });
            if (!on.ok) continue;
            // the Controls screen of a new profile can come after the first screen (S3 run 2: it stood over B's flight, the sim held at tick 0): Keyboard, by the mouse
            const cLate = await B.boxOf('[data-action="consent-decline"]');
            if (cLate) await B.click(cLate.x, cLate.y, 800);
            const kbLate = await B.boxOf('.screen.radio [data-action="radio-keyboard"]');
            if (kbLate) res.facts[`B.${name}.kbHit`] = await page.evaluate(([x, y]) => { window.__m87clicks = []; for (const ty of ['pointerdown', 'click']) addEventListener(ty, (e) => window.__m87clicks.push(`${ty} ${e.target?.tagName}.${String(e.target?.className).slice(0, 30)}[${e.target?.getAttribute?.('data-action') ?? ''}]`), true); const el = document.elementFromPoint(x, y); return `${el?.tagName}.${String(el?.className).slice(0, 40)}[${el?.getAttribute('data-action') ?? ''}]`; }, [kbLate.x, kbLate.y]);
            if (kbLate) await B.menuItem('.screen.radio [data-action="radio-keyboard"]');
            res.facts[`B.${name}.controlsLate`] = kbLate;
            // the how-to-fly card opens by itself on a first visit once the scan is ready and an input is chosen (the page's own, not a
            // menu the pilot opens): its Start, by the mouse
            const htf = await until(() => B.boxOf('[data-action="htf-start"]'), (x) => !!x, 8000, 400);
            if (htf.ok) await B.menuItem('[data-action="htf-start"]');
            res.facts[`B.${name}.howToFly`] = htf.ok;
            // the chip after the first visit's cards (they may stand over it while the course comes on)
            const chip2 = await page.evaluate(() => { const c = document.querySelector('.course-chip'); return c && !c.hidden && c.getClientRects().length ? (c.textContent || '').trim().slice(0, 120) : null; });
            res.facts[`B.${name}.chipAfterCards`] = chip2;
            res.facts[`B.${name}.kbClicks`] = await page.evaluate(() => ({ clicks: window.__m87clicks ?? [], radio: !!document.querySelector('.screen.radio'), pressed: [...document.querySelectorAll('.screen.radio [aria-pressed=true], .screen.radio .selected')].map((e) => e.getAttribute('data-action')) }));
            await sleep(2500);
            if (name === 'picture') { await page.screenshot({ path: SHOT }).catch(() => undefined); res.facts.picture = SHOT; }
            await B.click(W / 2, Math.round(H * 0.6), 1000);
            await page.evaluate(INSTALL);
            const g = await page.evaluate(() => window.__gsfpv.course.gatePoses()[0]);
            const r0 = await B.read();
            const z = rot(g.quat, [0, 0, 1]);
            const u = r0.unit || 1;
            const rel = sub(r0.pos, g.pos);
            const side = dot(rel, z), dist = Math.hypot(...rel);
            step(`B.${name}.beforeGate1`, side > 0 && dist < 80 * Math.max(1, u) && (MODE !== 'built' || !!chip2), { chip: chip2, pos: r0.pos, gate: g.pos, side, dist, unit: u, next: r0.next, locked: r0.locked, sess: await page.evaluate(() => { const s = window.__gsfpv.session; return { radio: (document.querySelector(".screen.radio")?.innerText ?? "").replace(/\s+/g, " ").slice(0, 500), radioActions: [...document.querySelectorAll(".screen.radio [data-action]")].map((e) => e.getAttribute("data-action")).join(","), holds: [...(s.holds ?? [])], keys: Object.keys(window.__gsfpv).join(","), ui: [...document.querySelectorAll("#ui > *")].filter((e) => e.getClientRects().length && !e.closest("[hidden]")).map((e) => e.className).join("|").slice(0, 300), spawn: s.spawn, paused: s.paused, flying: s.flying, wallsOn: s.wallsOn, pendingWalls: !!s.pendingWalls, tick: s.sim?.tick, col: !!s.collision }; }).catch((e) => String(e)) });
            const front = along(g.pos, z, 3 * u), back = along(g.pos, z, -6 * u);
            const go = async (a, b) => { await page.evaluate(([p0, p1]) => { const cp = window.__cp, s = window.__gsfpv.session; cp.a = p0; cp.b = p1; cp.t0 = s.sim.tick; cp.mode = 'line'; }, [a, b]); return until(() => page.evaluate(() => window.__cp.mode), (m) => m === 'hold', Number(env.GO_MS || 60000), 100); };
            const n0 = (await B.read()).next;
            await go(r0.pos, front);
            await go(front, back);
            const passed = await until(B.read, (x) => x.next !== n0 && x.next !== null, 5000, 200);
            const clockOf = () => page.evaluate(() => window.__gsfpv.course.clockText?.() ?? null).catch(() => null);
            const clock1 = await clockOf();
            await sleep(1500);
            const clock2 = await clockOf();
            step(`B.${name}.throughGate1`, n0 === 0 && passed.ok && passed.v.next === 1 % Math.max(1, ownGates) && (MODE !== 'built' || (!!clock1 && clock1 !== clock2)), { nextBefore: n0, nextAfter: passed.v?.next, clock: clock1, clockLater: clock2 });
        } finally {
            await ctx.close();
        }
    }
} catch (e) {
    step('run', false, { error: String(e && e.stack || e).slice(0, 600) });
} finally {
    await browser?.close().catch(() => undefined);
    for (const k of kids) k.kill();
    res.ok = fails.length === 0;
    res.failed = fails;
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify(res, null, 2));
    console.log(JSON.stringify({ ok: res.ok, tag, steps: res.steps, failed: fails }));
    process.exit(res.ok ? 0 : 1);
}
