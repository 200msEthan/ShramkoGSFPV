// Lane p-start S4: the acceptance by the MOUSE of the two pilots' asks (the pilots' queue N-20261023-0001, R-20261121-0002 B):
// a scan's start stands in the well scanned part, and a pilot can keep his own start on a scan ("Start here" in the pause
// menu, kept in this browser). Headless Chrome through tools/bench/src/chrome.mjs, 1536 x 730 at device scale 1.25, a fresh
// profile, ?render=off (no picture judged). Scan 2f1ddf5f (Lublin, the second pilot's scan). The keyboard's game keys (the
// default for a keyboard): Space climbs, W flies forward, letting go holds the place.
// Steps, each PASS or FAIL in one JSON:
//   lock          Controls: the keyboard (a click), then a click into the scene takes the pointer (first)
//   startGood     the page's start (session.spawn) is the start Node places for the scan with its splat mass map read
//                 (p-start-table.mjs --good: placeStart, then goodStart) within 1 m, and its tile's rank is >= FORBID_SHARE
//   fly20         Space and W: the craft flies 20 m from the start and is not crashed
//   resetToStart  key R: the craft is back at the scan's start (0.5 m across, heading within 3 degrees)
//   startHere     after a second 20 m: key Esc, the wheel over the menu until the row is in the window (at 730 px it
//                 stands below the edge), a click on the menu item pause.startHere (its label "Start here"): the
//                 pose is kept for this scan (scene.start), the start is that pose, the line "Key R and your next visit
//                 start here" is shown when the menu is gone (the row's second label is judged in useScanStart)
//   resetToMine   Continue, the pointer again, a flight of 5 m away, key R: the craft is at his place, turned as he was
//   reload        the page loaded again: the start is his place, the craft stands there turned as he was
//   useScanStart  key Esc, a click on pause.startHere ("Use the scan's own start"): nothing kept, the start and the craft
//                 are the scan's start again
// Read only on any site: a local setting is not a save on the server; every non-GET request to /api/ and the usage counter
// /api/e are aborted in the browser and listed (the live site without this lane has no "Start here": its FAIL is the
// lane's negative control). Usage (tsx: the Node side reads the scan's map with the table tool's TypeScript):
//   cd tools/bench && npx tsx scripts/p-start-accept.mjs <address with /en> <out.json>
// Prints one JSON verdict; exits 1 when a step fails.
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pickBrowser } from '../src/chrome.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
const require = createRequire(ROOT + '/tools/bench/package.json');
const { chromium } = require('playwright');
const [base0, outPath] = process.argv.slice(2);
if (!base0 || !outPath) { console.error('usage: p-start-accept.mjs <address /en> <out.json>'); process.exit(2); }
const base = base0.replace(/\/$/, '');
// the table tool places the start as the page does once the map is read when its argv holds --good
process.argv.push('--good');
const { startRow } = await import('./p-start-table.mjs');
const { FORBID_SHARE } = await import('@gsfpv/tracks');

const SCAN = '2f1ddf5f';
const W = 1536, H = 730, DSF = 1.25;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NAMES = ['lock', 'startGood', 'fly20', 'resetToStart', 'startHere', 'resetToMine', 'reload', 'useScanStart'];
const res = { probe: 'p-start-accept', address: base, scan: SCAN, view: `${W}x${H}@${DSF}`, live: !/localhost|127\.0\.0\.1/.test(base), at: new Date().toISOString(), steps: {}, errors: [], sent: [] };
const fails = [];
const judge = (step, ok, facts = {}) => { res.steps[step] = { ok: !!ok, ...facts }; if (!ok) fails.push(step); };
const r2 = (n) => (typeof n === 'number' ? Math.round(n * 100) / 100 : n);
const across = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[2] - b[2]) : Infinity);
const turn = (a, b) => { const d = (((a - b) % 360) + 540) % 360 - 180; return Math.abs(d); };

const pick = pickBrowser({ expected: chromium.executablePath() });
const browser = await chromium.launch({ ...pick.launch, headless: true });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, isMobile: false });
await ctx.route((u) => u.pathname.startsWith('/api/'), (r) => {
    const q = r.request();
    if (q.method() !== 'GET' || /\/api\/e$/.test(new URL(q.url()).pathname)) { res.sent.push(`${q.method()} ${q.url().slice(0, 100)} (aborted)`); return r.abort(); }
    return r.continue();
});
const page = await ctx.newPage();
page.on('pageerror', (e) => res.errors.push(String(e.message).slice(0, 200)));

/** the page now: the start, the craft's pose (session.here: x, y, z, heading), crashed, the kept start, the row's label */
const snap = () => page.evaluate((scan) => {
    const g = window.__gsfpv || {};
    const s = g.session;
    if (!s) return { status: g.status ?? null };
    let here = null; try { here = s.here ? s.here() : null; } catch { here = null; }
    const st = s.shownSim?.s ?? s.runner?.sim?.s;
    let kept; try { kept = g.prefs?.get?.('scene.start', { scene: scan }) ?? null; } catch { kept = 'no setting'; }
    const row = document.querySelector('[data-action="pause.startHere"]');
    let hud = null; try { hud = s.hud ? s.hud() : null; } catch { hud = null; }
    return { status: g.status ?? null, spawn: s.spawn ? [...s.spawn] : null, scanStart: s.scanStart ? [...s.scanStart] : null, spawnFrom: s.spawnFrom ?? null,
        here: here ? [...here] : st ? [st[0], st[1], st[2], null] : null, crashed: !!hud?.crashed, armed: !!hud?.armed, alt: hud?.altitude ?? null,
        kept, row: row ? row.textContent.trim() : null, lock: !!document.pointerLockElement };
}, SCAN);
const boxOf = (sel) => page.evaluate((s) => {
    const e = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden');
    if (!e) return null;
    const b = e.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
}, sel);
async function clickAt(x, y, after = 600) { await page.mouse.move(x, y, { steps: 4 }); await page.mouse.click(x, y); await sleep(after); }
async function press(sel, after = 700) { const b = await boxOf(sel); if (b) await clickAt(b.x, b.y, after); return !!b; }
async function ready() {
    await page.waitForFunction(() => window.__gsfpv?.status === 'ready' && !!window.__gsfpv.session?.runner, null, { timeout: 240000 });
    await page.waitForFunction(() => { const w = window.__gsfpv.walls; return !w || w.state !== 'checking'; }, null, { timeout: 60000 }).catch(() => 0);
}
/** Controls: the keyboard when the screen asks, then a click into the scene until the pointer is held */
async function capture() {
    const KB = '.screen.radio [data-action="radio-keyboard"]';
    if (await page.waitForSelector(KB, { timeout: 6000, state: 'visible' }).then(() => true, () => false)) await press(KB, 1200);
    for (let i = 0; i < 6; i++) {
        if ((await snap()).lock) return true;
        await clickAt(W / 2, H / 2 + 40, 500);
        if ((await snap()).lock) return true;
        await sleep(800);
    }
    return false;
}
/** Space (climb `up` ms) then W until the craft is `m` metres from where it began, or it crashed, or 20 s passed */
async function fly(m, up = 900) {
    const a = await snap();
    await page.keyboard.down('Space'); await sleep(up); await page.keyboard.up('Space');
    await page.keyboard.down('KeyW');
    const t0 = Date.now();
    let s = await snap();
    while (Date.now() - t0 < 20000 && !s.crashed && across(s.here, a.here) < m) { await sleep(80); s = await snap(); }
    await page.keyboard.up('KeyW');
    await sleep(1500); // letting go holds the place
    s = await snap();
    return { from: a.here?.map(r2), to: s.here?.map(r2), metres: r2(across(s.here, a.here)), crashed: s.crashed, ms: Date.now() - t0 };
}
/** the row below the window's edge (the pause menu is taller than 730 px): the wheel over the menu, as a person scrolls it
 *  (at most 6 turns); the turns it took */
async function rowInView() {
    let n = 0;
    for (; n < 6; n++) {
        const b = await page.evaluate(() => { const e = document.querySelector('[data-action="pause.startHere"]'); const r = e?.getBoundingClientRect(); return r ? { top: r.top, bottom: r.bottom } : null; });
        if (!b || (b.top >= 0 && b.bottom <= H)) break;
        await page.mouse.move(W / 2, H / 2);
        await page.mouse.wheel(0, b.bottom > H ? 240 : -240);
        await sleep(300);
    }
    return n;
}
/** the lines on the flight view now (ui/messages.ts: a window over the flight holds them back until it closes) */
const lines = () => page.evaluate(() => [...document.querySelectorAll('.msg-text')].map((e) => e.textContent.trim()));

try {
    await page.goto(`${base}/fly/?scene=${SCAN}&nowarn=1&render=off`, { waitUntil: 'load', timeout: 120000 });
    await ready();
    const c = await page.waitForSelector('[data-action=consent-decline]', { timeout: 4000, state: 'visible' }).then(() => true, () => false);
    if (c) await press('[data-action=consent-decline]', 500);

    // 1 the pointer first
    judge('lock', await capture());

    // 2 the start stands in the well scanned part: the page's start is Node's start with the map read, on a good tile
    const row = await startRow(SCAN);
    const s0 = await snap();
    const dStart = across(s0.spawn, row.start);
    judge('startGood', dStart < 1 && Math.abs(s0.spawn[1] - row.start[1]) < 1 && row.rank !== null && row.rank >= FORBID_SHARE,
        { pageStart: s0.spawn?.map(r2), nodeStart: row.start, from: row.from, rank: row.rank, forbidShare: FORBID_SHARE, metres: r2(dStart), spawnFrom: s0.spawnFrom });
    const scanStart = s0.spawn;

    // 3 a flight of 20 m
    const f1 = await fly(20);
    judge('fly20', f1.metres >= 20 && !f1.crashed, f1);

    // 4 key R: back to the scan's start
    await page.keyboard.press('KeyR');
    await sleep(600);
    let s = await snap();
    judge('resetToStart', across(s.here, scanStart) < 0.5 && turn(s.here[3], scanStart[3]) < 3, { craft: s.here?.map(r2), start: scanStart.map(r2) });

    // 5 a second 20 m, key Esc, "Start here" by the mouse
    const f2 = await fly(20);
    const pose = (await snap()).here;
    await page.keyboard.press('Escape');
    await sleep(900);
    const label0 = (await snap()).row;
    // what the session would answer now (read only: pilotStartHere keeps nothing)
    const would = await page.evaluate(() => { try { const r = window.__gsfpv.session.pilotStartHere?.(); return r ? (r.ok ? 'ok' : r.why) : 'none'; } catch (e) { return String(e.message).slice(0, 80); } });
    // what the pointer meets at the row's middle (a row behind "More" or under another layer would not be the row)
    const hit = await page.evaluate(() => {
        const e = [...document.querySelectorAll('[data-action="pause.startHere"]')].find((x) => x.getClientRects().length);
        if (!e) return null;
        const b = e.getBoundingClientRect();
        const t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        return { lock: !!document.pointerLockElement, menus: document.querySelectorAll('[data-action="pause.startHere"]').length, rect: [b.left, b.top, b.width, b.height].map(Math.round), top: t ? `${t.tagName}.${t.className}` : null, action: t?.closest('[data-action]')?.getAttribute('data-action') ?? null };
    });
    res.rowHit = hit;
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    res.wheels = await rowInView();
    res.rowAfterWheel = await page.evaluate(() => { const r = document.querySelector('[data-action="pause.startHere"]')?.getBoundingClientRect(); return r ? [Math.round(r.top), Math.round(r.bottom)] : null; });
    const clicked = await press('[data-action="pause.startHere"]', 900);
    s = await snap();
    // Continue: the line the row said shows once the menu is gone
    await press('[data-action="pause.continue"]', 800);
    const said = await lines();
    const line = said.some((x) => x.includes('Key R and your next visit start here'));
    const keptOk = !!s.kept && typeof s.kept === 'object' && Array.isArray(s.kept.p);
    judge('startHere', clicked && label0 === 'Start here' && keptOk && across(s.spawn, pose) < 0.3 && turn(s.spawn[3], pose[3]) < 1 && line,
        { flight: f2, would, said, clicked, label: label0, labelAfter: s.row, kept: s.kept, start: s.spawn?.map(r2), pose: pose?.map(r2), line });
    // his place is the pose he flew to (not whatever the start says)
    const mine = keptOk ? pose : null;

    // 6 the pointer, 5 m away, key R: at his place, turned as he was
    if (!(await snap()).lock) await capture();
    const f3 = await fly(5, 300);
    await page.keyboard.press('KeyR');
    await sleep(600);
    s = await snap();
    judge('resetToMine', !!mine && across(s.here, mine) < 0.5 && turn(s.here[3], mine[3]) < 3 && f3.metres >= 5,
        { flight: f3, craft: s.here?.map(r2), mine: mine?.map(r2) });

    // 7 the page again: his start, the craft there
    await page.reload({ waitUntil: 'load', timeout: 120000 });
    await ready();
    await sleep(1500);
    s = await snap();
    const usedLine = (await lines()).some((x) => x.includes('You start at your own place on this scan'));
    judge('reload', !!mine && across(s.spawn, mine) < 0.3 && across(s.here, mine) < 0.5 && turn(s.here[3], mine[3]) < 3,
        { start: s.spawn?.map(r2), craft: s.here?.map(r2), mine: mine?.map(r2), usedLine, kept: s.kept, spawnFrom: s.spawnFrom });

    // 8 key Esc (the pointer first), "Use the scan's own start"
    await capture();
    await page.keyboard.press('Escape');
    await sleep(900);
    const label1 = (await snap()).row;
    res.wheels2 = await rowInView();
    const clicked2 = await press('[data-action="pause.startHere"]', 900);
    s = await snap();
    judge('useScanStart', clicked2 && label1 === "Use the scan's own start" && s.kept === null && across(s.spawn, scanStart) < 0.3 && across(s.here, scanStart) < 0.5,
        { clicked: clicked2, label: label1, labelAfter: s.row, kept: s.kept, start: s.spawn?.map(r2), craft: s.here?.map(r2), scanStart: scanStart.map(r2) });
} catch (e) {
    res.error = String(e?.message ?? e).slice(0, 400);
} finally {
    await browser.close();
}
for (const n of NAMES) if (!res.steps[n]) judge(n, false, { why: 'not reached' });
res.pass = fails.length === 0;
res.fails = fails;
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(res, null, 2));
console.log(JSON.stringify({ address: base, pass: res.pass, fails, steps: Object.fromEntries(NAMES.map((n) => [n, res.steps[n].ok ? 'PASS' : 'FAIL'])), error: res.error }));
process.exit(res.pass ? 0 : 1);
