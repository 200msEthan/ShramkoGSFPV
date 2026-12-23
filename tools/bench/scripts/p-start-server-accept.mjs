// Lane p-start-server S5: the acceptance by the MOUSE of "a pilot offers a start, the owner reviews it" (the pilots' queue
// N-20261023-0001, the server part). Everything is LOCAL: apps/api/server.py of this tree on an EMPTY data folder under the
// temp folder (the catalogue seeded from showcase.json plus a test entry of scan 2f1ddf5f v1, given by CATALOG_SEED), the
// published walls of dist/walls for the server's point check (STARTS_WALLS_DIR), a test password made up for this run, no
// Telegram and no mail; the release dist under serve-csp.mjs with API_PROXY to it. Never the live site, never the live admin.
// Headless Chrome through tools/bench/src/chrome.mjs, 1536 x 730 at device scale 1.25, ?render=off on the flight page.
// Steps, each PASS or FAIL in one JSON:
//   setup        the data folder was empty; the public catalogue lists 2f1ddf5f without an accepted start
//   lock         Controls: the keyboard, then a click into the scene takes the pointer
//   offer        a flight of 20 m, key Esc, "Start here", "Offer this start to everyone": POST /api/starts 201, the line
//                "Sent. The author of the site will look at it..." once the menu is gone
//   secondToday  "Use the scan's own start", a flight of 10 m, "Start here", "Offer this start to everyone" again the same
//                day: the line "You offered a start on this scan today..." and nothing sent; the server itself refuses that
//                pose from the same address with 429 today
//   adminOffer   the admin (test password), tab "Starts (1)": the offer with its place, height over the ground, heading,
//                distance from the scan's own start, date and release, the page's check "ok", a picture drawn from the walls
//   editAccept   Edit, the heading changed by 90 degrees, "Accept with these numbers": the draft holds the start
//   publish      "Publish in the Scenes tab", Publish: the public catalogue's 2f1ddf5f has defaultStart with the new heading
//   freshAccepted a fresh browser context opens the scan: it starts at the accepted place, turned as edited (spawnFrom accepted)
//   ownBack      the admin: "Back to the scan's own start" (two clicks), Publish: the public catalogue has no defaultStart
//   freshOwn     a fresh browser context starts at the scan's own start again
//   negative     the public request with a pose inside a wall: 422 wall; with an unknown scan id: 404 unknown-scene
//   noErrors     no page error in any context
// Usage (tsx, for the vendored walls' TypeScript):
//   cd tools/bench && npx tsx scripts/p-start-server-accept.mjs <dist> <temp folder> <out.json>
// SHOTS=<folder> writes at most three PNGs. Prints one JSON verdict; exits 1 when a step fails.
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pickBrowser } from '../src/chrome.mjs';
import { VoxelCollision } from '../../../packages/collision/src/vendor/voxel-collision.ts';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
const require = createRequire(ROOT + '/tools/bench/package.json');
const { chromium } = require('playwright');
const [DIST0, TMP0, OUT] = process.argv.slice(2);
if (!DIST0 || !TMP0 || !OUT) { console.error('usage: p-start-server-accept.mjs <dist> <temp folder> <out.json>'); process.exit(2); }
const DIST = resolve(DIST0), TMP = resolve(TMP0), DATA = join(TMP, 'data'), SHOTS = process.env.SHOTS ?? '';
const SITE_PORT = Number(process.env.SITE_PORT ?? 8240), API_PORT = Number(process.env.API_PORT ?? 8241);
const SITE = `http://127.0.0.1:${SITE_PORT}`, API = `http://127.0.0.1:${API_PORT}`;
const SCAN = '2f1ddf5f';
const W = 1536, H = 730, DSF = 1.25;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NAMES = ['setup', 'lock', 'offer', 'secondToday', 'adminOffer', 'editAccept', 'publish', 'freshAccepted', 'ownBack', 'freshOwn', 'negative', 'noErrors'];
const res = { probe: 'p-start-server-accept', site: SITE, api: API, scan: SCAN, view: `${W}x${H}@${DSF}`, at: new Date().toISOString(), steps: {}, errors: [] };
const fails = [];
const judge = (step, ok, facts = {}) => { res.steps[step] = { ok: !!ok, ...facts }; if (!ok) fails.push(step); console.error(step, ok ? 'PASS' : 'FAIL', JSON.stringify(facts).slice(0, 400)); };
const r2 = (n) => (typeof n === 'number' ? Math.round(n * 100) / 100 : n);
const across = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[2] - b[2]) : Infinity);
const turn = (a, b) => { const d = (((a - b) % 360) + 540) % 360 - 180; return Math.abs(d); };
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

// ---- the local API on an empty data folder, the page under serve-csp
// integration car 17: LIVE_COPY=<folder> (a copy of the live data: catalog.json, catalog-history/, ...) is copied into the
// empty data folder first, so the owner's admin works on the live catalogue (the scan 2f1ddf5f v1 is in it); the copy itself
// is never written
const LIVE_COPY = process.env.LIVE_COPY ? resolve(process.env.LIVE_COPY) : '';
mkdirSync(DATA, { recursive: true });
const emptyAtStart = readdirSync(DATA).length === 0;
if (LIVE_COPY && emptyAtStart) cpSync(LIVE_COPY, DATA, { recursive: true });
const show = JSON.parse(readFileSync(join(ROOT, 'apps', 'fly', 'public', 'showcase.json'), 'utf8'));
const seed = { ...show, scenes: [...show.scenes, { id: SCAN, title: 'Lublin (local test entry)', author: 'test', license: 'CC BY 4.0', kind: 'exterior', collision: true, walls: 'on', voxelCm: 5, version: 1 }] };
writeFileSync(join(TMP, 'seed.json'), JSON.stringify(seed));
const password = `test-${randomBytes(12).toString('base64url')}`;
const hash = execFileSync('python', [join(ROOT, 'tools', 'admin', 'hash_password.py'), '--stdin'], { input: `${password}\n` }).toString().trim().slice('ADMIN_PASSWORD_HASH='.length);
const blank = { TG_BOT_TOKEN: '', TG_CHAT_ID: '', TG_OWNER_BOT_TOKEN: '', TG_OWNER_CHAT_ID: '', TG_OWNER_USER_ID: '', TG_WEBHOOK_SECRET: '', TG_API_BASE: 'http://127.0.0.1:9',
    GMAIL_USER: '', GMAIL_APP_PASSWORD: '', SMTP_HOST: '127.0.0.1', SMTP_PORT: '9' };
const api = spawn('python', [join(ROOT, 'apps', 'api', 'server.py')], {
    env: { ...process.env, ...blank, DATA_DIR: DATA, CATALOG_SEED: join(TMP, 'seed.json'), STARTS_WALLS_DIR: join(DIST, 'walls'), PORT: String(API_PORT), ADMIN_PASSWORD_HASH: hash, MIN_FREE_GB: '0' },
    stdio: ['ignore', 'ignore', 'pipe']
});
let apiErr = '';
api.stderr.on('data', (d) => { apiErr = (apiErr + d).slice(-4000); });
const site = spawn(process.execPath, [join(ROOT, 'tools', 'bench', 'scripts', 'serve-csp.mjs'), DIST, String(SITE_PORT)], { stdio: 'ignore', env: { ...process.env, API_PROXY: API } });

async function post(url, body, headers = {}) {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null), retry: r.headers.get('retry-after') };
}
async function publicStart() {
    const r = await fetch(`${SITE}/api/catalog`, { headers: { 'Cache-Control': 'no-cache' } });
    const doc = await r.json();
    const s = (doc.scenes ?? []).find((x) => x.id === SCAN);
    return { status: r.status, found: !!s, version: s?.version ?? null, defaultStart: s?.defaultStart ?? null };
}

// ---- a point inside a wall of the scan, found from a pose by walking up and down in the walls' own frame
function wallPointNear(p) {
    const dir = join(DIST, 'walls', SCAN, 'v1');
    const meta = JSON.parse(readFileSync(join(dir, 'scene.voxel.json'), 'utf8'));
    const buf = readFileSync(join(dir, 'scene.voxel.bin'));
    const view = new Uint32Array(buf.buffer, buf.byteOffset, buf.byteLength >> 2);
    const col = new VoxelCollision(meta, view.slice(0, meta.nodeCount), view.slice(meta.nodeCount, meta.nodeCount + meta.leafDataCount));
    const flip = !meta.version || parseFloat(meta.version) < 1.1;
    const lo = meta.gridBounds.min, hi = meta.gridBounds.max, rs = meta.voxelResolution;
    const n = [0, 1, 2].map((i) => Math.round((hi[i] - lo[i]) / rs));
    const solid = (q0) => {
        const q = flip ? [-q0[0], -q0[1], q0[2]] : q0;
        const ix = [0, 1, 2].map((i) => Math.floor((q[i] - lo[i]) / rs));
        return !ix.some((v, i) => v < 0 || v >= n[i]) && col.isVoxelSolid(ix[0], ix[1], ix[2]);
    };
    // the middle of a voxel, so that a rounding at its face (Python and JavaScript floor 12.2 apart) cannot answer for its neighbour
    const middle = (q0) => {
        const q = flip ? [-q0[0], -q0[1], q0[2]] : q0;
        const c = [0, 1, 2].map((i) => lo[i] + (Math.floor((q[i] - lo[i]) / rs) + 0.5) * rs);
        return flip ? [-c[0], -c[1], c[2]] : c;
    };
    for (let k = 0; k * rs < 80; k++) for (const s of [-1, 1]) {
        const q = middle([p[0], p[1] + s * k * rs, p[2]]);
        if (solid(q)) return q;
    }
    return null;
}

// ---- the flight page (pattern of p-start-accept.mjs)
function pageKit(page) {
    const snap = () => page.evaluate((scan) => {
        const g = window.__gsfpv || {};
        const s = g.session;
        if (!s) return { status: g.status ?? null };
        let here = null; try { here = s.here ? s.here() : null; } catch { here = null; }
        let kept; try { kept = g.prefs?.get?.('scene.start', { scene: scan }) ?? null; } catch { kept = 'no setting'; }
        let hud = null; try { hud = s.hud ? s.hud() : null; } catch { hud = null; }
        const row = (a) => { const e = document.querySelector(`[data-action="${a}"]`); return e ? { text: e.textContent.trim(), disabled: !!e.disabled || e.getAttribute('aria-disabled') === 'true' } : null; };
        return { status: g.status ?? null, spawn: s.spawn ? [...s.spawn] : null, spawnFrom: s.spawnFrom ?? null, here: here ? [...here] : null,
            crashed: !!hud?.crashed, kept, start: row('pause.startHere'), offer: row('pause.offerStart'), lock: !!document.pointerLockElement };
    }, SCAN);
    const boxOf = (sel) => page.evaluate((s) => {
        const e = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden');
        if (!e) return null;
        const b = e.getBoundingClientRect();
        return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    }, sel);
    const clickAt = async (x, y, after = 600) => { await page.mouse.move(x, y, { steps: 4 }); await page.mouse.click(x, y); await sleep(after); };
    const press = async (sel, after = 700) => { const b = await boxOf(sel); if (b) await clickAt(b.x, b.y, after); return !!b; };
    const ready = async () => {
        await page.waitForFunction(() => window.__gsfpv?.status === 'ready' && !!window.__gsfpv.session?.runner, null, { timeout: 240000 });
        await page.waitForFunction(() => { const w = window.__gsfpv.walls; return !w || w.state !== 'checking'; }, null, { timeout: 60000 }).catch(() => 0);
    };
    const capture = async () => {
        const KB = '.screen.radio [data-action="radio-keyboard"]';
        if (await page.waitForSelector(KB, { timeout: 6000, state: 'visible' }).then(() => true, () => false)) await press(KB, 1200);
        for (let i = 0; i < 6; i++) {
            if ((await snap()).lock) return true;
            await clickAt(W / 2, H / 2 + 40, 500);
            if ((await snap()).lock) return true;
            await sleep(800);
        }
        return false;
    };
    const fly = async (m, up = 900) => {
        const a = await snap();
        await page.keyboard.down('Space'); await sleep(up); await page.keyboard.up('Space');
        await page.keyboard.down('KeyW');
        const t0 = Date.now();
        let s = await snap();
        while (Date.now() - t0 < 20000 && !s.crashed && across(s.here, a.here) < m) { await sleep(80); s = await snap(); }
        await page.keyboard.up('KeyW');
        await sleep(1500);
        s = await snap();
        return { metres: r2(across(s.here, a.here)), crashed: s.crashed, to: s.here?.map(r2) };
    };
    /** the wheel over the menu until the row is inside the window (the pause menu is taller than 730 px) */
    const rowInView = async (action) => {
        for (let n = 0; n < 6; n++) {
            const b = await page.evaluate((a) => { const r = document.querySelector(`[data-action="${a}"]`)?.getBoundingClientRect(); return r ? { top: r.top, bottom: r.bottom } : null; }, action);
            if (!b || (b.top >= 0 && b.bottom <= H)) return n;
            await page.mouse.move(W / 2, H / 2);
            await page.mouse.wheel(0, b.bottom > H ? 240 : -240);
            await sleep(300);
        }
        return 6;
    };
    const lines = () => page.evaluate(() => [...document.querySelectorAll('.msg-text')].map((e) => e.textContent.trim()));
    return { snap, press, ready, capture, fly, rowInView, lines };
}

async function openScan(browser, label) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, isMobile: false });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => res.errors.push(`${label}: ${String(e.message).slice(0, 200)}`));
    const posts = [];
    page.on('response', (r) => { if (r.request().method() === 'POST') posts.push({ path: new URL(r.url()).pathname, status: r.status() }); });
    const kit = pageKit(page);
    await page.goto(`${SITE}/en/fly/?scene=${SCAN}&nowarn=1&render=off`, { waitUntil: 'load', timeout: 120000 });
    await kit.ready();
    if (await page.waitForSelector('[data-action=consent-decline]', { timeout: 4000, state: 'visible' }).then(() => true, () => false)) await kit.press('[data-action=consent-decline]', 500);
    await sleep(1500);
    return { ctx, page, posts, ...kit };
}

let browser;
try {
    let up = false;
    for (let i = 0; i < 80 && !up; i++) { try { up = (await fetch(`${SITE}/api/catalog`)).ok; } catch { /* not up yet */ } if (!up) await sleep(500); }
    const before = await publicStart();
    judge('setup', emptyAtStart && (!LIVE_COPY || existsSync(join(DATA, 'catalog.json'))) && before.found && before.version === 1 && before.defaultStart === null, { emptyAtStart, liveCopy: LIVE_COPY || null, ...before, walls: existsSync(join(DIST, 'walls', SCAN, 'v1', 'scene.voxel.json')) });

    const pick = pickBrowser({ expected: chromium.executablePath() });
    browser = await chromium.launch({ ...pick.launch, headless: true });

    // ---- the pilot
    const A = await openScan(browser, 'pilot');
    judge('lock', await A.capture());
    const s0 = await A.snap();
    const scanStart = s0.spawn;
    const f1 = await A.fly(20);
    const pose1 = (await A.snap()).here;
    await A.page.keyboard.press('Escape');
    await sleep(900);
    await A.rowInView('pause.startHere');
    const clickedHere = await A.press('[data-action="pause.startHere"]', 900);
    const kept1 = (await A.snap()).kept;
    // a menu row closes the menu when it is picked (app/menu.ts pick): key Esc again for the next row
    await A.capture();
    await A.page.keyboard.press('Escape');
    await sleep(900);
    await A.rowInView('pause.offerStart');
    const offerRow = (await A.snap()).offer;
    const offered = A.page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/starts', { timeout: 15000 });
    const clickedOffer = await A.press('[data-action="pause.offerStart"]', 300);
    const r1 = await offered.then(async (r) => ({ status: r.status(), body: await r.json().catch(() => null) }), (e) => ({ status: 0, body: String(e).slice(0, 120) }));
    await sleep(1200);
    if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); }
    const said1 = await A.lines();
    if (SHOTS) await A.page.screenshot({ path: join(SHOTS, 'p-start-server-1-offer-line.png') });
    const offerId = r1.body?.id ?? null;
    judge('offer', f1.metres >= 20 && !f1.crashed && clickedHere && kept1?.p && clickedOffer && offerRow?.text === 'Offer this start to everyone' && r1.status === 201 && /^[0-9a-f]{12}$/.test(offerId ?? '')
        && said1.some((x) => x.startsWith('Sent. The author of the site will look at it')),
    { flight: f1, kept: kept1, row: offerRow, answer: r1, said: said1 });

    // ---- a second offer the same day
    await A.capture();
    await A.page.keyboard.press('Escape');
    await sleep(900);
    await A.rowInView('pause.startHere');
    const ownLabel = (await A.snap()).start?.text;
    await A.press('[data-action="pause.startHere"]', 900); // "Use the scan's own start": nothing kept
    await A.capture();
    const f2 = await A.fly(10, 400);
    await A.page.keyboard.press('Escape');
    await sleep(900);
    await A.rowInView('pause.startHere');
    await A.press('[data-action="pause.startHere"]', 900);
    const kept2 = (await A.snap()).kept;
    await A.capture();
    await A.page.keyboard.press('Escape');
    await sleep(900);
    await A.rowInView('pause.offerStart');
    const postsBefore = A.posts.filter((p) => p.path === '/api/starts').length;
    await A.press('[data-action="pause.offerStart"]', 1500);
    const said2 = await A.lines();
    const postsAfter = A.posts.filter((p) => p.path === '/api/starts').length;
    // the server's own limit, the browser's log aside: the same address (serve-csp passes 198.51.100.1 as nginx passes the real one)
    const srv2 = kept2?.p ? await post(`${SITE}/api/starts`, { scene: SCAN, v: kept2.v, p: kept2.p, yawDeg: kept2.yawDeg, release: 'probe' }) : { status: 0 };
    judge('secondToday', ownLabel === "Use the scan's own start" && f2.metres >= 10 && !!kept2?.p && across(kept2.p, kept1.p) > 3 && postsAfter === postsBefore
        && said2.some((x) => x.startsWith('You offered a start on this scan today')) && srv2.status === 429 && srv2.body?.error === 'today' && Number(srv2.retry) > 0,
    { ownLabel, flight: f2, kept: kept2, sentByPage: postsAfter - postsBefore, said: said2, server: srv2 });
    await A.ctx.close();

    // ---- the admin
    const actx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF });
    const ad = await actx.newPage();
    ad.on('pageerror', (e) => res.errors.push(`admin: ${String(e.message).slice(0, 200)}`));
    const waitPost = (path) => ad.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === path, { timeout: 15000 });
    const click = async (sel, after = 500) => { const b = await ad.locator(sel).first().boundingBox(); if (!b) return false; await ad.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 }); await ad.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await sleep(after); return true; };
    const scrollClick = async (sel, after = 500) => { await ad.locator(sel).first().scrollIntoViewIfNeeded(); return click(sel, after); };
    await ad.goto(`${SITE}/admin/`);
    await ad.waitForSelector('[data-testid=password]');
    await click('[data-testid=password]');
    await ad.keyboard.type(password);
    await ad.keyboard.press('Enter');
    await ad.waitForSelector('button[data-tab=starts]', { timeout: 20000 });
    await ad.waitForFunction(() => /\(1\)/.test(document.querySelector('button[data-tab=starts]')?.textContent ?? ''), null, { timeout: 10000 }).catch(() => 0);
    const tabText = await ad.$eval('button[data-tab=starts]', (e) => e.textContent);
    await click('button[data-tab=starts]');
    const row = `section.s-scene[data-scene="${SCAN}"] li.row[data-id="${offerId}"]`;
    await ad.waitForSelector(row, { timeout: 20000 });
    await ad.waitForFunction((r) => { const a = document.querySelector(`${r} [data-action=s-accept]`); const d = document.querySelector(`${r} [data-testid=s-distance]`); return a && !a.disabled && d && d.textContent; }, row, { timeout: 60000 }).catch(() => 0);
    const facts = await ad.evaluate((r) => {
        const tx = (id) => document.querySelector(`${r} [data-testid=${id}]`)?.textContent?.trim() ?? null;
        const c = document.querySelector(`${r} canvas[data-testid=s-pic]`);
        let colours = 0, yellow = 0;
        try {
            const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
            const seen = new Set();
            for (let i = 0; i < d.length; i += 4) { seen.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`); if (d[i] > 230 && d[i + 1] > 190 && d[i + 2] < 60) yellow++; }
            colours = seen.size;
        } catch { /* no picture */ }
        return { place: tx('s-place'), height: tx('s-height'), heading: tx('s-heading'), distance: tx('s-distance'), meta: tx('s-meta'), health: tx('s-health'), live: document.querySelector(`section.s-scene[data-scene] [data-testid=s-live]`)?.textContent ?? null, colours, yellow, accept: !document.querySelector(`${r} [data-action=s-accept]`)?.disabled };
    }, row);
    await ad.locator(row).scrollIntoViewIfNeeded();
    if (SHOTS) await ad.screenshot({ path: join(SHOTS, 'p-start-server-2-admin-offer.png') });
    judge('adminOffer', tabText === 'Starts (1)' && /x -?\d/.test(facts.place ?? '') && /\d+(\.\d)? m|No ground under it/.test(facts.height ?? '') && /-?\d/.test(facts.heading ?? '') && /m from the scan's own start/.test(facts.distance ?? '')
        && /\d{4}|\d{1,2}:\d{2}/.test(facts.meta ?? '') && facts.colours >= 3 && facts.yellow > 10 && facts.accept && facts.health === 'Clear of the walls',
    { tab: tabText, ...facts });

    // ---- Edit one number (the heading), Accept with these numbers
    const newYaw = Math.round(wrap(kept1.yawDeg + 90) * 10) / 10;
    await scrollClick(`${row} [data-action=s-edit]`, 600);
    await click(`${row} [data-testid=s-edit-yaw]`, 100);
    await ad.keyboard.press('Control+A');
    await ad.keyboard.type(String(newYaw));
    await ad.waitForSelector(`${row} [data-action=s-accept-edited]:not([disabled])`, { timeout: 15000 }).catch(() => 0);
    const accepted = waitPost(`/api/admin/starts/${offerId}/accept`);
    await scrollClick(`${row} [data-action=s-accept-edited]`, 300);
    const acc = await accepted.then(async (r) => ({ status: r.status(), body: await r.json().catch(() => null) }), (e) => ({ status: 0, body: String(e).slice(0, 120) }));
    await sleep(800);
    const draftText = await ad.$eval(`section.s-scene[data-scene="${SCAN}"] [data-testid=s-draft]`, (e) => e.textContent).catch(() => null);
    judge('editAccept', acc.status === 200 && new RegExp(`heading ${Math.round(newYaw)} degrees`).test(draftText ?? '') && !(await ad.$(row)), { newYaw, keptYaw: kept1.yawDeg, answer: acc.status, draft: draftText });

    // ---- Publish (the Scenes tab's)
    await scrollClick(`section.s-scene[data-scene="${SCAN}"] [data-action=s-to-scenes]`, 800);
    await ad.waitForSelector('[data-action=publish]', { timeout: 15000 });
    let published = waitPost('/api/admin/catalog/publish');
    await scrollClick('[data-action=publish]', 300);
    const pub1 = await published.then((r) => r.status(), () => 0);
    const after1 = await publicStart();
    const ds = after1.defaultStart;
    judge('publish', pub1 === 200 && !!ds && turn(ds.yawDeg, newYaw) < 0.05 && Math.hypot(ds.p[0] - kept1.p[0], ds.p[1] - kept1.p[1], ds.p[2] - kept1.p[2]) < 0.01 && ds.v === 1 && ds.offer === offerId,
        { publish: pub1, defaultStart: ds });

    // ---- a fresh context starts at the accepted place
    const B = await openScan(browser, 'fresh-accepted');
    const sb = await B.snap();
    const wantYaw = pose1[3] + (newYaw - kept1.yawDeg);
    judge('freshAccepted', sb.spawnFrom === 'accepted' && sb.kept === null && across(sb.spawn, pose1) < 0.3 && turn(sb.spawn[3], wantYaw) < 1 && across(sb.here, pose1) < 0.5,
        { spawnFrom: sb.spawnFrom, start: sb.spawn?.map(r2), craft: sb.here?.map(r2), pilotPlace: pose1.map(r2), wantYaw: r2(wantYaw), scanStart: scanStart.map(r2) });
    await B.ctx.close();

    // ---- back to the scan's own start, Publish
    await click('button[data-tab=starts]', 800);
    const own = `section.s-scene[data-scene="${SCAN}"] [data-action=s-own]`;
    await ad.waitForSelector(own, { timeout: 15000 });
    await scrollClick(own, 1100); // a person's second click: past the double-click guard (admin/tracks/model.ts CONFIRM_GUARD_MS 600)
    const asked = await ad.$eval(own, (e) => e.textContent).catch(() => null);
    const ownPost = waitPost(`/api/admin/starts/own/${SCAN}`);
    await scrollClick(own, 300);
    const ownStatus = await ownPost.then((r) => r.status(), () => 0);
    await sleep(600);
    await scrollClick(`section.s-scene[data-scene="${SCAN}"] [data-action=s-to-scenes]`, 800);
    await ad.waitForSelector('[data-action=publish]', { timeout: 15000 });
    published = waitPost('/api/admin/catalog/publish');
    await scrollClick('[data-action=publish]', 300);
    const pub2 = await published.then((r) => r.status(), () => 0);
    const after2 = await publicStart();
    judge('ownBack', /Sure/.test(asked ?? '') && ownStatus === 200 && pub2 === 200 && after2.defaultStart === null, { asked, own: ownStatus, publish: pub2, defaultStart: after2.defaultStart });

    // ---- a fresh context starts at the scan's own start
    const C = await openScan(browser, 'fresh-own');
    const sc = await C.snap();
    judge('freshOwn', sc.spawnFrom === 'scan' && across(sc.spawn, scanStart) < 0.3 && across(sc.here, scanStart) < 0.5, { spawnFrom: sc.spawnFrom, start: sc.spawn?.map(r2), scanStart: scanStart.map(r2) });
    await C.ctx.close();

    // ---- the lane's negative control: a pose inside a wall, an unknown scan id (other addresses: no "today" in the way)
    const wp = wallPointNear(scanStart.slice(0, 3)); // under the scan's own start stands ground (the offer's place may have none under it)
    const inWall = wp ? await post(`${API}/api/starts`, { scene: SCAN, v: 1, p: wp, yawDeg: 0, release: 'probe' }, { 'X-Forwarded-For': '203.0.113.21' }) : { status: 0 };
    const unknown = await post(`${API}/api/starts`, { scene: 'abcdef12', v: 1, p: kept1.p, yawDeg: 0, release: 'probe' }, { 'X-Forwarded-For': '203.0.113.22' });
    const stored = JSON.parse(readFileSync(join(DATA, 'starts', 'offers.json'), 'utf8'));
    judge('negative', inWall.status === 422 && inWall.body?.error === 'wall' && unknown.status === 404 && unknown.body?.error === 'unknown-scene' && stored.offers.length === 0,
        { wallPoint: wp?.map((x) => Math.round(x * 1000) / 1000), inWall, unknown, storedOffers: stored.offers.length });
    await actx.close();
} catch (e) {
    res.error = String(e?.message ?? e).slice(0, 400);
} finally {
    await browser?.close().catch(() => 0);
    api.kill();
    site.kill();
}
judge('noErrors', res.errors.length === 0, { errors: res.errors.slice(0, 6) });
for (const n of NAMES) if (!res.steps[n]) judge(n, false, { why: 'not reached' });
res.pass = fails.length === 0;
res.fails = fails;
if (!res.pass) res.apiLog = apiErr.slice(-1500);
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(res, null, 2));
console.log(JSON.stringify({ site: SITE, pass: res.pass, fails, steps: Object.fromEntries(NAMES.map((n) => [n, res.steps[n].ok ? 'PASS' : 'FAIL'])), error: res.error }));
process.exit(res.pass ? 0 : 1);
