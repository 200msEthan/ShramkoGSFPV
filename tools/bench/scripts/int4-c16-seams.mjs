// Integration car 16 (train 6, the owner's message 87), the seams of the lanes m87-default-admin, m87-scale and
// m87-default-page with each other and with car 15's share link and load check. With the MOUSE at 1536 x 730, device
// scale 1.25, headless Chrome (tools/bench/src/chrome.mjs). Everything LOCAL: a release dist served by serve-csp.mjs with
// API_PROXY to apps/api/server.py on a COPY of the data (never the original, never the live site), a made-up TEST
// password; no mail or Telegram can leave.
//   d-admin   Scenes, Edit d752c7bd: the size row stands above the 'Default course' row in the same editor; the size is
//             set to SIZE, the default course picked, ONE Publish: the public catalogue carries both (seam d)
//   a-open    a fresh profile opens fly/?scene=d752c7bd (no course=): the default course is on, the drone before gate 1,
//             the page's size is SIZE (seams a, d)
//   c-check   the default course came through car 15's load check (the server path, 'named': never refused): source
//             'server', no refusal line, the plan 'load' (seam c)
//   e-agree   the on-screen Course button off -> the pause row says 'Course: show'; the row pressed -> the course on and
//             the button says on; the button off again -> the row says 'Course: show' (seam e)
//   b-link    a fresh profile opens the share link's form fly/?scene=d752c7bd&course=<other>: the other course is shown,
//             the default is not loaded (the plan says 'link') (seam b)
//   node tools/bench/scripts/int4-c16-seams.mjs <dist> <data copy> <out.json> [shot.png]   (SITE_PORT 6180, API_PORT 6181)
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pickBrowser } from '../src/chrome.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
const require = createRequire(ROOT + '/tools/bench/package.json');
const { chromium } = require('playwright');
const [DIST, DATA, OUT, SHOT] = process.argv.slice(2);
if (!DIST || !DATA || !OUT) { console.error('usage: int4-c16-seams.mjs <dist> <data copy> <out.json> [shot.png]'); process.exit(2); }
const SITE_PORT = Number(process.env.SITE_PORT || 6180), API_PORT = Number(process.env.API_PORT || 6181);
const SITE = `http://127.0.0.1:${SITE_PORT}`;
const SCENE = 'd752c7bd', PICK = 'd752c7bd-82adfc8d', OTHER = 'd752c7bd-ca576231', SIZE = 1.5;
const W = 1536, H = 730;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const steps = {};
const step = (id, pass, facts = {}) => { steps[id] = { pass: !!pass, ...facts }; console.error(id, pass ? 'PASS' : 'FAIL', JSON.stringify(facts).slice(0, 400)); };
async function until(fn, ok, ms, every = 400) {
    const t0 = Date.now();
    let v = await fn();
    while (!ok(v) && Date.now() - t0 < ms) { await sleep(every); v = await fn(); }
    return { ok: ok(v), v, ms: Date.now() - t0 };
}

const password = `test-${randomBytes(12).toString('base64url')}`;
const hash = execFileSync('python', [join(ROOT, 'tools', 'admin', 'hash_password.py'), '--stdin'], { input: `${password}\n` }).toString().trim().slice('ADMIN_PASSWORD_HASH='.length);
const api = spawn('python', [join(ROOT, 'apps', 'api', 'server.py')], {
    env: { ...process.env, DATA_DIR: DATA, PORT: String(API_PORT), ADMIN_PASSWORD_HASH: hash, MIN_FREE_GB: '0', PUBLIC_ORIGIN: SITE,
        TG_BOT_TOKEN: '', TG_CHAT_ID: '', TG_OWNER_BOT_TOKEN: '', TG_OWNER_CHAT_ID: '', TG_OWNER_USER_ID: '', TG_WEBHOOK_SECRET: '',
        TG_API_BASE: 'http://127.0.0.1:9', GMAIL_USER: '', GMAIL_APP_PASSWORD: '', SMTP_HOST: '127.0.0.1', SMTP_PORT: '9' },
    stdio: 'ignore'
});
const site = spawn(process.execPath, [join(ROOT, 'tools', 'bench', 'scripts', 'serve-csp.mjs'), DIST, String(SITE_PORT)], { stdio: 'ignore', env: { ...process.env, API_PROXY: `http://127.0.0.1:${API_PORT}` } });
const stop = () => { api.kill(); site.kill(); };

const SNAP = `(() => {
    const h = window.__gsfpv || {}; const c = h.course || {};
    const b = document.querySelector('[data-testid=course-switch]');
    const shown = !!(b && !b.hidden && b.getClientRects().length);
    const row = document.querySelector('[data-action="pause.course.toggle"]');
    return { status: h.status ?? null, on: !!c.on, next: c.next ?? null, track: c.track?.id ?? null, source: c.source ?? null,
        problem: c.problem ?? null, plan: c.defaultCourse ?? null, size: h.scale?.size?.() ?? null,
        button: shown ? { pressed: b.getAttribute('aria-pressed'), text: (b.textContent || '').trim() } : null,
        row: row && row.getClientRects().length ? (row.textContent || '').trim() : null,
        lines: [...document.querySelectorAll('[role=status], .hud-line, .toast')].map((e) => (e.textContent || '').trim()).filter(Boolean).slice(-4),
        lock: !!document.pointerLockElement };
})()`;

async function publicScene() {
    const r = await fetch(`${SITE}/api/catalog`, { headers: { 'Cache-Control': 'no-cache' } });
    const s = ((await r.json()).scenes ?? []).find((x) => x.id === SCENE);
    return { status: r.status, defaultCourse: s?.defaultCourse ?? null, scale: s?.scale ?? null };
}

let browser;
const errors = [];
try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(`${SITE}/api/catalog`)).ok) break; } catch { /* not up yet */ } await sleep(500); }
    const before = await publicScene();
    const pick = pickBrowser({ expected: chromium.executablePath() });
    browser = await chromium.launch({ ...pick.launch });

    // ---- (d) the admin: the size row and the course row in one editor, one Publish
    {
        const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.25 });
        const page = await ctx.newPage();
        page.on('pageerror', (e) => errors.push(`admin: ${e}`.slice(0, 300)));
        const waitPost = (path) => page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === path, { timeout: 15000 });
        await page.goto(`${SITE}/admin/`);
        await page.waitForSelector('[data-testid=password]');
        await page.click('[data-testid=password]');
        await page.keyboard.type(password);
        await page.keyboard.press('Enter');
        await page.waitForSelector('[data-testid=scene-list] li.row', { timeout: 20000 });
        const row = `[data-testid=scene-list] li.row[data-scene="${SCENE}"]`;
        await page.click(`${row} [data-action=edit]`);
        const sel = `${row} select[data-field=defaultCourse]`;
        await page.waitForSelector(`${sel}:not([disabled])`, { timeout: 15000 });
        const order = await page.evaluate((id) => {
            const li = document.querySelector(`li.row[data-scene="${id}"]`);
            const ed = li.querySelector('.editor');
            const scale = li.querySelector('[data-row=scale]');
            const course = li.querySelector('[data-testid=default-course]');
            const all = [...ed.querySelectorAll('*')];
            return { scaleIn: !!scale && ed.contains(scale), courseIn: !!course && ed.contains(course), scaleFirst: all.indexOf(scale) < all.indexOf(course),
                scaleTop: Math.round(scale.getBoundingClientRect().top - ed.getBoundingClientRect().top) };
        }, SCENE);
        const input = `${row} [data-row=scale] input`;
        await page.click(input);
        const sizeDraft = waitPost('/api/admin/catalog/draft').catch(() => null);
        await page.fill(input, String(SIZE));
        await page.$eval(input, (i) => i.dispatchEvent(new Event('change', { bubbles: true })));
        const d1 = await sizeDraft;
        const courseDraft = waitPost('/api/admin/catalog/draft');
        await page.click(sel);
        await page.selectOption(sel, PICK);
        const d2 = (await courseDraft).status();
        if (SHOT) await page.screenshot({ path: SHOT });
        const published = waitPost('/api/admin/catalog/publish');
        await page.click('[data-action=publish]');
        const pub = (await published).status();
        const after = await publicScene();
        step('d-admin', order.scaleIn && order.courseIn && order.scaleFirst && order.scaleTop < 150 && d2 === 200 && pub === 200
            && after.defaultCourse === PICK && after.scale === SIZE, { before, order, sizeDraft: d1?.status() ?? null, courseDraft: d2, publish: pub, after });
        await ctx.close();
    }

    const pilot = async () => {
        const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.25 });
        const page = await ctx.newPage();
        page.on('pageerror', (e) => errors.push(`fly: ${e}`.slice(0, 300)));
        await page.route('**/api/catalog*', (r) => r.continue({ headers: { ...r.request().headers(), 'cache-control': 'no-cache' } }));
        return { ctx, page, snap: () => page.evaluate(SNAP) };
    };
    const open = async (page, snap, query) => {
        await page.goto(`${SITE}/en/fly/?scene=${SCENE}&render=off&nowarn=1${query}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
        const ready = await until(snap, (s) => s.status === 'ready' || s.status === 'error', 300000, 1000);
        const KB = '.screen.radio [data-action="radio-keyboard"]';
        if (await page.waitForSelector(KB, { timeout: 15000 }).then(() => true).catch(() => false)) {
            const b = await page.$eval(KB, (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
            await page.mouse.click(b.x, b.y);
            await sleep(1500);
        }
        await page.mouse.click(W / 2, H / 2);
        await sleep(900);
        return ready.v.status;
    };
    const boxOf = (page, s) => page.evaluate((q) => { const e = document.querySelector(q); if (!e || !e.getClientRects().length || e.closest('[hidden]')) return null; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, s);
    const menuOpen = async (page) => !!(await boxOf(page, '#ui .pause-menu'));
    const freeMouse = async (page, snap) => {
        if ((await snap()).lock) { await page.keyboard.press('Escape'); await until(snap, (s) => !s.lock, 4000, 200); }
    };
    const clickButton = async (page, snap) => {
        await freeMouse(page, snap);
        const b = await boxOf(page, '[data-testid=course-switch]');
        if (!b) return false;
        await page.mouse.click(b.x, b.y);
        await sleep(1500);
        return true;
    };
    const pauseRow = async (page, snap) => {
        await freeMouse(page, snap);
        if (!(await menuOpen(page))) { await page.keyboard.press('Escape'); await until(() => menuOpen(page), (v) => v, 4000, 250); }
        if (!(await boxOf(page, '[data-action="pause.course.toggle"]')) && (await boxOf(page, '[data-action="menu-more"]'))) {
            const m = await boxOf(page, '[data-action="menu-more"]');
            await page.mouse.click(m.x, m.y);
            await sleep(500);
        }
        for (let n = 0; n < 20; n++) {
            const b = await boxOf(page, '[data-action="pause.course.toggle"]');
            if (b && b.y > 0 && b.y < H) return b;
            await page.mouse.move(W / 2, H / 2);
            await page.mouse.wheel(0, b && b.y < 0 ? -300 : 300);
            await sleep(250);
        }
        return null;
    };

    // ---- (a), (c): a fresh profile, no course=
    {
        const { ctx, page, snap } = await pilot();
        const status = await open(page, snap, '');
        const on = await until(snap, (s) => (s.on && s.track === PICK && typeof s.size === 'number') || !!s.problem, 120000, 500);
        await sleep(2500); // a rescale's re-check ('again') would come now
        const s = await snap();
        step('a-open', status === 'ready' && s.on && s.track === PICK && s.next === 0 && s.button?.pressed === 'true' && Math.abs((s.size ?? 0) - SIZE) < 1e-6, { status, ms: on.ms, course: s });
        step('c-check', s.source === 'server' && s.plan?.kind === 'load' && s.plan?.id === PICK && !s.lines.some((l) => /saved course (belongs to another scan|did not load)/i.test(l)), { source: s.source, plan: s.plan, problem: s.problem, lines: s.lines });

        // ---- (e): the button and the pause row agree
        const e = {};
        e.b1 = await clickButton(page, snap);
        e.s1 = await snap();
        const r1 = await pauseRow(page, snap);
        e.row1 = (await snap()).row;
        if (r1) { await page.mouse.click(r1.x, r1.y); await sleep(1500); }
        const back = await until(snap, (x) => x.on && x.track === PICK, 30000, 400);
        e.s2 = back.v;
        if (await menuOpen(page)) { await page.keyboard.press('Escape'); await sleep(800); }
        e.b2 = await clickButton(page, snap);
        e.s3 = await snap();
        await pauseRow(page, snap);
        e.row3 = (await snap()).row;
        step('e-agree', e.b1 && !e.s1.on && e.s1.button?.pressed === 'false' && /^Course: show/.test(e.row1 ?? '') && !!r1
            && e.s2.on && e.s2.button?.pressed === 'true' && e.b2 && !e.s3.on && e.s3.button?.pressed === 'false' && /^Course: show/.test(e.row3 ?? ''),
            { b1: e.b1, after1: { on: e.s1.on, button: e.s1.button }, row1: e.row1, afterRow: { on: e.s2.on, button: e.s2.button }, b2: e.b2, after3: { on: e.s3.on, button: e.s3.button }, row3: e.row3 });
        await ctx.close();
    }

    // ---- (b): the share link's course wins over the default
    {
        const { ctx, page, snap } = await pilot();
        const status = await open(page, snap, `&course=${OTHER}`);
        const got = await until(snap, (s) => (s.on && !!s.track) || !!s.problem, 120000, 500);
        await sleep(4000);
        const s = await snap();
        step('b-link', status === 'ready' && s.on && s.track === OTHER && s.plan?.kind === 'skip' && s.plan?.why === 'link', { status, ms: got.ms, course: s });
        await ctx.close();
    }
    step('no-page-errors', errors.length === 0, { errors });
} catch (e) {
    step('run', false, { error: String(e).slice(0, 400) });
} finally {
    await browser?.close();
    stop();
}
const pass = Object.values(steps).length > 0 && Object.values(steps).every((s) => s.pass);
const verdict = { probe: 'int4-c16-seams', site: SITE, data: DATA, view: '1536x730@1.25', date: new Date().toISOString(), pass, steps };
writeFileSync(OUT, JSON.stringify(verdict, null, 1));
console.log(JSON.stringify({ probe: verdict.probe, pass, steps: Object.fromEntries(Object.entries(steps).map(([k, v]) => [k, v.pass ? 'PASS' : 'FAIL'])) }));
process.exit(pass ? 0 : 1);
