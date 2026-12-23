// v1516-verify S1 (train 6): the owner's admin paths of car 16 (a), (b), (c) end to end on an EXACT local copy of
// production, with the MOUSE at 1536x730, device scale 1.25, headless Chrome through tools/bench/src/chrome.mjs:
//   phase admin   login with the TEST password, Scenes, d752c7bd, Edit: 'Default scene size' is the second row and its
//                 hint names the keys [ and ]; 'Default course' lists the scene's courses (title, who, date, gates);
//                 pick one, type the size 1.5, Publish: GET /api/catalog names the course and 1.5.
//   phase pilot   a FRESH profile opens fly/?scene=d752c7bd: the size is 1.5; key ] (pointer locked) makes the pilot's
//                 own size (stored), a reload keeps his own, the pause menu's Reset brings back 1.5 and stores nothing.
//   phase page    the page side of (a) and (d): tools/bench/scripts/m87-default-page-accept.mjs on the same dist and data
//                 (fresh profile: course on before gate 1, 'Course: on', click off, reload stays off, click on, the list).
//   phase tracks  Tracks: the mark 'Default course of this scene'; Make default on the other course says draft + Publish,
//                 Publish makes it live; Remove default says draft, Publish clears it; hiding the default course and
//                 deleting the default course each remove it from the draft (catalog-draft.json read from the copy).
// Never the live site: a release dist served by serve-csp.mjs (the admin CSP) with API_PROXY to apps/api/server.py on a
// COPY of the data, Telegram and Gmail empty, their hosts a closed local port. The copy is changed (that is the point);
// throw it away afterwards.
//   node tools/bench/scripts/v1516-admin-copy.mjs <dist> <data copy> <secret.json {password,hash}> <out.json> [shot-dir]
// Prints one JSON verdict, exits 1 on a failure.
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pickBrowser } from '../src/chrome.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
const require = createRequire(ROOT + '/tools/bench/package.json');
const { chromium } = require('playwright');
const [DIST, DATA, SECRET, OUT, SHOTS] = process.argv.slice(2);
if (!DIST || !DATA || !SECRET || !OUT) { console.error('usage: v1516-admin-copy.mjs <dist> <data copy> <secret.json> <out.json> [shot-dir]'); process.exit(2); }
const secret = JSON.parse(readFileSync(SECRET, 'utf8'));
const SITE_PORT = Number(process.env.PORT || 8040), API_PORT = Number(process.env.API_PORT || 8041);
const SITE = `http://127.0.0.1:${SITE_PORT}`, API = `http://127.0.0.1:${API_PORT}`;
const SCENE = 'd752c7bd', PICK = 'd752c7bd-82adfc8d', OTHER = 'd752c7bd-ca576231', SIZE = 1.5;
const W = 1536, H = 730, DSF = 1.25;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const steps = {};
const step = (id, pass, facts = {}) => { steps[id] = { pass: !!pass, ...facts }; console.error(id, pass ? 'PASS' : 'FAIL', JSON.stringify(facts).slice(0, 300)); };
const errors = [];

let api, site;
async function up() {
    api = spawn('python', [join(ROOT, 'apps', 'api', 'server.py')], {
        env: { ...process.env, DATA_DIR: DATA, PORT: String(API_PORT), ADMIN_PASSWORD_HASH: secret.hash, MIN_FREE_GB: '0',
            TG_BOT_TOKEN: '', TG_CHAT_ID: '', TG_OWNER_BOT_TOKEN: '', TG_OWNER_CHAT_ID: '', TG_OWNER_USER_ID: '', TG_WEBHOOK_SECRET: '',
            TG_API_BASE: 'http://127.0.0.1:9', GMAIL_USER: '', GMAIL_APP_PASSWORD: '', SMTP_HOST: '127.0.0.1', SMTP_PORT: '9' },
        stdio: 'ignore' });
    site = spawn(process.execPath, [join(ROOT, 'tools', 'bench', 'scripts', 'serve-csp.mjs'), DIST, String(SITE_PORT)], { stdio: 'ignore', env: { ...process.env, API_PROXY: API } });
    for (let i = 0; i < 80; i++) { try { if ((await fetch(`${SITE}/api/catalog`)).ok) return; } catch { /* not up yet */ } await sleep(500); }
    throw new Error('servers not up');
}
const down = () => { api?.kill(); site?.kill(); };
async function catalogScene() {
    const doc = await (await fetch(`${API}/api/catalog`, { cache: 'no-store' })).json();
    const s = (doc.scenes ?? []).find((x) => x.id === SCENE);
    return { defaultCourse: s?.defaultCourse ?? null, scale: s?.scale ?? null };
}
const draftDefault = () => {
    const f = join(DATA, 'catalog-draft.json');
    if (!existsSync(f)) return 'no-draft';
    const s = JSON.parse(readFileSync(f, 'utf8')).scenes.find((x) => x.id === SCENE);
    return s?.defaultCourse ?? null;
};
const said = (page) => page.evaluate(() => [...document.querySelectorAll('[role=status]')].map((e) => (e.textContent || '').trim()).filter(Boolean).join(' | '));

async function adminLogin(browser) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`admin: ${String(e).slice(0, 200)}`));
    const posts = [];
    page.on('response', (r) => { if (r.request().method() === 'POST') posts.push(`${new URL(r.url()).pathname} ${r.status()}`); });
    await page.goto(`${SITE}/admin/`);
    await page.waitForSelector('[data-testid=password]');
    await page.click('[data-testid=password]');
    await page.keyboard.type(secret.password);
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-testid=scene-list] li.row', { timeout: 20000 });
    return { ctx, page, posts, waitPost: (p) => page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === p, { timeout: 15000 }) };
}
async function publish(a, want) {
    await a.page.click('[data-tab=scenes]').catch(() => undefined);
    await a.page.waitForSelector('[data-action=publish]', { timeout: 10000 });
    const done = a.waitPost('/api/admin/catalog/publish');
    await a.page.click('[data-action=publish]');
    const status = (await done).status();
    let got = await catalogScene();
    for (let i = 0; i < 20 && !want(got); i++) { await sleep(300); got = await catalogScene(); }
    return { status, ...got };
}

async function phaseAdmin(browser) {
    const a = await adminLogin(browser);
    const { page } = a;
    step('A1-login-test-password', a.posts.includes('/api/admin/login 200'), { posts: [...a.posts] });
    const row = `[data-testid=scene-list] li.row[data-scene="${SCENE}"]`;
    await page.click(`${row} [data-action=edit]`);
    await page.waitForSelector(`${row} [data-row=scale]`, { timeout: 15000 });
    const g = await page.evaluate((id) => {
        const li = document.querySelector(`li.row[data-scene="${id}"]`);
        const ed = li.querySelector('.editor');
        const kids = [...ed.children].filter((k) => k.getClientRects().length);
        const r = li.querySelector('[data-row=scale]');
        return { index: kids.indexOf(r), rows: kids.length, first: (kids[0]?.textContent || '').trim().slice(0, 40), text: (r.textContent || '').trim().slice(0, 300) };
    }, SCENE);
    step('A2-size-row-second-hint-names-keys', g.index === 1 && /Default scene size \(0\.25.100\)/.test(g.text) && /\[/.test(g.text) && /\]/.test(g.text) && /key/i.test(g.text), g);
    const sel = `${row} select[data-field=defaultCourse]`;
    await page.waitForSelector(`${sel}:not([disabled])`, { timeout: 15000 });
    const options = await page.$$eval(`${sel} option`, (os) => os.map((o) => ({ value: o.value, text: o.textContent ?? '' })));
    step('A3-default-course-lists-courses', options[0]?.value === '' && [PICK, OTHER].every((id) => options.some((o) => o.value === id && /^Course \w+ - .+, .+, \d+ gates$/.test(o.text))), { options });
    const draft1 = a.waitPost('/api/admin/catalog/draft');
    await page.click(sel);
    await page.selectOption(sel, PICK);
    await draft1;
    const input = page.locator(`${row} [data-row=scale] input`);
    await input.scrollIntoViewIfNeeded();
    await input.click();
    await input.fill('');
    const draft2 = a.waitPost('/api/admin/catalog/draft');
    await page.keyboard.type(String(SIZE));
    await page.keyboard.press('Tab');
    await draft2.catch(() => undefined);
    await sleep(800);
    if (SHOTS) await page.screenshot({ path: join(SHOTS, 'v1516-admin-row.png') });
    const pub = await publish(a, (c) => c.defaultCourse === PICK && c.scale === SIZE);
    step('A4-publish-catalogue-names-course-and-size', pub.status === 200 && pub.defaultCourse === PICK && pub.scale === SIZE, pub);
    await a.ctx.close();
}

async function pilotPage(ctx) {
    const fly = await ctx.newPage();
    fly.on('pageerror', (e) => errors.push(`pilot: ${String(e).slice(0, 200)}`));
    await fly.route('**/api/catalog*', (r) => r.continue({ headers: { ...r.request().headers(), 'cache-control': 'no-cache' } }));
    return fly;
}
async function enter(fly) {
    await fly.waitForFunction(() => ['ready', 'error'].includes(window.__gsfpv?.status), null, { timeout: 300000 }).catch(() => undefined);
    const KB = '.screen.radio [data-action="radio-keyboard"]';
    if (await fly.waitForSelector(KB, { timeout: 8000 }).then(() => true).catch(() => false)) { await fly.click(KB); await sleep(1200); }
    await fly.mouse.move(W / 2, H / 2, { steps: 4 });
    await fly.mouse.click(W / 2, H / 2);
    await sleep(900);
}
const sizeNow = (fly) => fly.evaluate(() => window.__gsfpv?.scale?.size?.() ?? null).catch(() => null);
const waitSize = async (fly, ok, ms = 30000) => { let z = null; for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(400)) { z = await sizeNow(fly); if (typeof z === 'number' && ok(z)) break; } return z; };
const storedOwn = (fly) => fly.evaluate((id) => {
    const raw = localStorage.getItem('gsfpv.prefs.v1');
    const doc = raw ? JSON.parse(raw) : {};
    return Object.keys(doc.settings?.scene?.[id] ?? {}).filter((k) => k.includes('transform'));
}, SCENE);

async function phasePilot(browser) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF });
    const fly = await pilotPage(ctx);
    const url = `${SITE}/en/fly/?scene=${SCENE}&render=off&nowarn=1`;
    await fly.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await enter(fly);
    const first = await waitSize(fly, (z) => Math.abs(z - SIZE) < 1e-6, 60000);
    const lock = await fly.evaluate(() => !!document.pointerLockElement);
    step('P1-fresh-profile-opens-at-admin-size', first === SIZE && (await storedOwn(fly)).length === 0, { size: first, lock });
    await fly.keyboard.press('BracketRight');
    const own = await waitSize(fly, (z) => z > SIZE + 1e-6, 10000);
    await sleep(1500);
    const kept = await storedOwn(fly);
    step('P2-key-]-sets-pilots-own-size-stored', typeof own === 'number' && own > SIZE && kept.length === 1, { own, kept, lock });
    await fly.reload({ waitUntil: 'domcontentloaded' });
    await enter(fly);
    const again = await waitSize(fly, (z) => Math.abs(z - own) < 1e-6, 60000);
    step('P3-reload-keeps-pilots-own', again === own, { again, own });
    await fly.keyboard.press('KeyP');
    const reset = fly.locator('[data-testid=scene-size] [data-action=scale-reset]');
    let shown = await reset.waitFor({ timeout: 6000 }).then(() => true).catch(() => false);
    if (!shown) { await fly.keyboard.press('Escape'); shown = await reset.waitFor({ timeout: 6000 }).then(() => true).catch(() => false); }
    // the pause menu slides in: click where the button has come to rest (two equal boxes 400 ms apart)
    let b = shown ? await reset.boundingBox() : null;
    for (let i = 0; shown && i < 15; i++) {
        await sleep(400);
        const n = await reset.boundingBox();
        if (b && n && Math.abs(n.x - b.x) < 0.5 && Math.abs(n.y - b.y) < 0.5) break;
        b = n;
    }
    const atClick = b ? await fly.evaluate(([x, y]) => ({ lock: !!document.pointerLockElement, hit: document.elementFromPoint(x, y)?.closest('[data-action]')?.getAttribute('data-action') ?? document.elementFromPoint(x, y)?.tagName ?? null }), [b.x + b.width / 2, b.y + b.height / 2]) : null;
    if (b) { await fly.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 }); await fly.mouse.click(b.x + b.width / 2, b.y + b.height / 2); }
    const back = await waitSize(fly, (z) => Math.abs(z - SIZE) < 1e-6, 10000);
    await sleep(1500);
    const left = await storedOwn(fly);
    const prefs = await fly.evaluate((id) => { try { return JSON.parse(localStorage.getItem('gsfpv.prefs.v1') || '{}').settings?.scene?.[id] ?? null; } catch { return 'unreadable'; } }, SCENE);
    if (SHOTS) await fly.screenshot({ path: join(SHOTS, 'v1516-pilot-reset.png') });
    step('P4-reset-returns-admin-size-stores-nothing', !!b && back === SIZE && left.length === 0, { resetShown: !!b, atClick, back, left, prefs });
    if (!(back === SIZE)) { // diagnosis only: a second press, then the scene opened again
        if (b) await fly.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
        const back2 = await waitSize(fly, (z) => Math.abs(z - SIZE) < 1e-6, 5000);
        await sleep(1500);
        const left2 = await storedOwn(fly);
        await fly.reload({ waitUntil: 'domcontentloaded' });
        await enter(fly);
        const afterReload = await waitSize(fly, () => true, 60000);
        steps['P4-reset-returns-admin-size-stores-nothing'].diagnosis = { secondPress: back2, left2, afterReload };
    }
    await ctx.close();
}

function phasePage() {
    const out = OUT.replace(/\.json$/, '') + '-page.json';
    const r = spawnSync(process.execPath, [join(ROOT, 'tools', 'bench', 'scripts', 'm87-default-page-accept.mjs'), DIST, SCENE, PICK, OTHER, out],
        { env: { ...process.env, DATA_DIR: DATA, PORT: String(SITE_PORT + 2), API_PORT: String(API_PORT + 2) }, encoding: 'utf8', timeout: 900000 });
    let res = null; try { res = JSON.parse(readFileSync(out, 'utf8')); } catch { /* no verdict */ }
    const s = res?.steps ?? {};
    step('G1-page-default-course-on-off-memory-list', r.status === 0, { exit: r.status, evidence: out, steps: Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.ok ? 'PASS' : 'FAIL'])) });
}

async function phaseTracks(browser) {
    const a = await adminLogin(browser);
    const { page } = a;
    const openTracks = async () => {
        await page.click('[data-tab=tracks]');
        await page.waitForSelector('[data-testid=t-scene]');
        await page.click('[data-testid=t-scene]');
        await page.selectOption('[data-testid=t-scene]', SCENE);
        await page.waitForSelector(`[data-testid=t-list] li.row[data-id="${PICK}"]`, { timeout: 15000 });
        await sleep(400);
    };
    const tr = (id) => `[data-testid=t-list] li.row[data-id="${id}"]`;
    const act = async (id, action, clicks = 1) => {
        const path = action === 't-hide' ? `/api/admin/tracks/${id}/hide` : action === 't-delete' ? `/api/admin/tracks/${id}/delete` : '/api/admin/catalog/draft';
        const done = page.waitForResponse((r) => r.request().method() === 'POST' && decodeURIComponent(new URL(r.url()).pathname) === path, { timeout: 15000 }).catch(() => null);
        // the second press of a confirm counts only after the double-click guard (admin/tracks/model.ts CONFIRM_GUARD_MS 600)
        for (let i = 0; i < clicks; i++) { await page.click(`${tr(id)} [data-action=${action}]`); await sleep(clicks > 1 ? 900 : 400); }
        await done;
        await sleep(700);
        return said(page);
    };
    await openTracks();
    const mark = await page.$eval(`${tr(PICK)} [data-testid=t-default]`, (e) => (e.textContent || '').trim()).catch(() => null);
    const otherMark = await page.$$eval(`${tr(OTHER)} [data-testid=t-default]`, (es) => es.length);
    step('T1-mark-default-course-of-this-scene', /Default course of this scene/.test(mark ?? '') && otherMark === 0, { mark, otherMark });
    const s1 = await act(OTHER, 't-default-make');
    step('T2-make-default-says-draft', /draft/i.test(s1) && /Publish/.test(s1) && draftDefault() === OTHER, { said: s1, draft: draftDefault() });
    const p1 = await publish(a, (c) => c.defaultCourse === OTHER);
    step('T3-publish-makes-it-live', p1.status === 200 && p1.defaultCourse === OTHER, p1);
    await openTracks();
    const s2 = await act(OTHER, 't-default-remove');
    step('T4-remove-default-says-draft', /draft/i.test(s2) && /Publish/.test(s2) && draftDefault() === null, { said: s2, draft: draftDefault() });
    const p2 = await publish(a, (c) => c.defaultCourse === null);
    step('T5-publish-clears-it', p2.status === 200 && p2.defaultCourse === null, p2);
    await openTracks();
    await act(PICK, 't-default-make');
    const before = draftDefault();
    const s3 = await act(PICK, 't-hide');
    step('T6-hide-default-clears-draft', before === PICK && draftDefault() === null, { before, said: s3, after: draftDefault() });
    await act(PICK, 't-hide'); // shown again: the copy keeps both courses visible
    await act(OTHER, 't-default-make');
    const before2 = draftDefault();
    const s4 = await act(OTHER, 't-delete', 2);
    const gone = await page.$$eval(tr(OTHER), (es) => es.length);
    step('T7-delete-default-clears-draft', before2 === OTHER && draftDefault() === null && gone === 0, { before: before2, said: s4, after: draftDefault(), rowLeft: gone });
    if (SHOTS) await page.screenshot({ path: join(SHOTS, 'v1516-tracks.png') });
    await a.ctx.close();
}

let browser;
try {
    const pick = pickBrowser({ expected: chromium.executablePath() });
    browser = await chromium.launch({ ...pick.launch });
    await up();
    const only = process.env.PHASES ? process.env.PHASES.split(',') : ['admin', 'pilot', 'page', 'tracks'];
    if (only.includes('admin')) await phaseAdmin(browser);
    if (only.includes('pilot')) await phasePilot(browser);
    if (only.includes('page')) { down(); await sleep(1500); phasePage(); await up(); }
    if (only.includes('tracks')) await phaseTracks(browser);
    step('Z-no-page-errors', errors.length === 0, { errors });
} catch (e) {
    step('run', false, { error: String(e).slice(0, 400) });
} finally {
    await browser?.close();
    down();
}
const pass = Object.values(steps).every((s) => s.pass);
writeFileSync(OUT, JSON.stringify({ probe: 'v1516-admin-copy', site: SITE, dist: DIST, data: DATA, view: `${W}x${H}@${DSF}`, date: new Date().toISOString(), pass, steps }, null, 2));
console.log(JSON.stringify({ pass, steps: Object.fromEntries(Object.entries(steps).map(([k, v]) => [k, v.pass ? 'PASS' : 'FAIL'])) }));
process.exit(pass ? 0 : 1);
