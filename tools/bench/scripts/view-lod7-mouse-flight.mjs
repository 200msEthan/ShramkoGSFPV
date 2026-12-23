// Lane view-lod7, stage S3 (docs/wip/view-lod7.md): the pilot's own flight with the MOUSE on a streamed scan, with the view
// LOD (packages/render-pc/src/view-lod.ts, D91) on engine 2.24.2. Load the scan at 1536x730 (device scale 1.25), take the
// keyboard on the Controls screen by a click, click into the scene (pointer lock), Space to take off, then 20 s of flight:
// key W held in bursts while the mouse turns the view left and right. Every second: the view LOD's stats (active, calls),
// the camera's place and heading, the craft's state. One picture at the end.
//   node tools/bench/scripts/view-lod7-mouse-flight.mjs <address with /en> <scan> <out.json>
// env: QUERY (more query), FLY_S (20), SHOT (picture path). Headless (tools/bench/src/chrome.mjs pickBrowser); takes no GPU
// lock itself (wrap it). Only reads and presses keys: nothing is saved, sent or created. Exit 1 on a FAIL.
// Steps: ready, lock (pointer lock after the click), active (view LOD on, nothing missing, not failed), counted (calls rose
// during the flight), turned (the camera's heading changed by more than 30 degrees), moved (the camera moved more than 2 m),
// noErrors (no page error and no console error beyond the scene loader's expected CDN lookups, EXPECTED_CONSOLE; both
// counts printed).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pickBrowser } from '../src/chrome.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [base, scan, outPath] = process.argv.slice(2);
if (!base || !scan || !outPath) {
    console.error('usage: view-lod7-mouse-flight.mjs <address /en> <scan> <out.json>');
    process.exit(2);
}
const env = process.env;
const W = 1536, H = 730, DSF = 1.25;
const QUERY = env.QUERY || '';
const FLY_S = Number(env.FLY_S || 20);
const SHOT = env.SHOT || 'U:/Temp/gsfpv-train6/shots/view-lod7.png';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** In the page: the view LOD, the camera and the craft. */
const READ = `(() => {
    const h = window.__gsfpv || {}; const s = h.session || {}; const r = s.renderer || {}; const sim = s.sim || null;
    const v = typeof r.viewLodStats === 'function' ? r.viewLodStats() : null;
    let pos = null, yaw = null;
    try { const p = r.camera.getPosition(); const f = r.camera.forward; pos = [p.x, p.y, p.z]; yaw = Math.atan2(f.x, -f.z) * 180 / Math.PI; } catch { /* not yet */ }
    return { status: h.status ?? null, locked: document.pointerLockElement !== null,
        view: v ? { active: v.active, missing: v.missing, failed: v.failed, calls: v.calls, asked: v.asked, inFrame: v.inFrame, ring: v.ring, out: v.out, lastMs: v.lastMs, turnDegS: v.turnDegS } : null,
        pos, yaw, armed: sim ? !!sim.armed : null, crashed: sim ? !!sim.crashed : null };
})()`;

const res = { address: base, scan, size: [W, H], dsf: DSF, query: QUERY, flyS: FLY_S, date: new Date().toISOString(), steps: {}, samples: [], log: [] };
const fails = [];
function judge(step, ok, why) {
    res.steps[step] = { ok, ...why };
    if (!ok) fails.push(step);
    return ok;
}
async function until(fn, ok, ms, step = 500) {
    const t0 = Date.now();
    let v = await fn();
    while (!ok(v) && Date.now() - t0 < ms) { await sleep(step); v = await fn(); }
    return { ok: ok(v), v, ms: Date.now() - t0 };
}

const pick = pickBrowser({ expected: chromium.executablePath() });
const browser = await chromium.launch({ ...pick.launch, headless: true });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, hasTouch: false, isMobile: false });
const page = await ctx.newPage();
/**
 * Console errors that are expected (review of view-lod7, finding 3): the scene loader looks for the scan's version on the
 * CDN (packages/scenes/src/index.ts probeSettings: CDN/<id>/v<N>/settings.json over VERSION_WINDOWS) and for its walls
 * (CDN/<id>/v<N>/scene.voxel.json); a version or a walls file that is not there answers 403 or 404, and the browser logs
 * "Failed to load resource" for each; the content files are looked up the same way (packages/scenes/src/content.ts
 * CONTENT_FILES: lod-meta.json, meta.json; a streamed scan has no meta.json). The same lines come with the view LOD off.
 * Also expected: the browser's own request for /favicon.ico on the page's host (the release has no favicon; not the page's
 * code). Any other console error fails noErrors.
 */
const EXPECTED_CONSOLE = [
    /^https:\/\/d28zzqy0iyovbz\.cloudfront\.net\/[0-9a-z]+\/v\d+\/settings\.json(\?.*)?$/,
    /^https:\/\/d28zzqy0iyovbz\.cloudfront\.net\/[0-9a-z]+\/v\d+\/scene\.voxel\.json(\?.*)?$/,
    /^https:\/\/d28zzqy0iyovbz\.cloudfront\.net\/[0-9a-z]+\/v\d+\/(lod-)?meta\.json(\?.*)?$/,
    new RegExp(`^${new URL(base).origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/favicon\\.ico$`)
];
const consoleErrors = { expected: 0, other: 0 };
function expectedConsole(m) {
    const url = (m.location && m.location().url) || '';
    return /^Failed to load resource: the server responded with a status of 40[34]\b/.test(m.text()) && EXPECTED_CONSOLE.some((re) => re.test(url));
}
page.on('pageerror', (e) => res.log.push(`pageerror: ${e.message}`.slice(0, 300)));
page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const ok = expectedConsole(m);
    consoleErrors[ok ? 'expected' : 'other']++;
    const url = (m.location && m.location().url) || '';
    res.log.push(`console${ok ? ' (expected)' : ''}: ${m.text()} ${url}`.slice(0, 300));
});
page.on('response', (r) => { if (r.status() >= 400) res.log.push(`http ${r.status()}: ${r.url()}`.slice(0, 200)); });
const read = () => page.evaluate(READ);
const wrap = (d) => ((d + 540) % 360) - 180;

try {
    await page.goto(`${base}/fly/?scene=${scan}&nowarn=1${QUERY}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    const ready = await until(() => page.evaluate(() => window.__gsfpv?.status ?? null), (v) => v === 'ready' || v === 'error', 300000, 1000);
    if (!judge('ready', ready.v === 'ready', { status: ready.v, ms: ready.ms })) throw new Error('not ready');
    const kb = await page.waitForSelector('.screen.radio [data-action="radio-keyboard"]', { timeout: 20000 }).catch(() => null);
    if (kb) { await kb.click(); await sleep(1500); }
    await page.mouse.move(W / 2, H / 2, { steps: 4 });
    await page.mouse.click(W / 2, H / 2);
    await sleep(900);
    const s0 = await read();
    judge('lock', s0.locked, { locked: s0.locked });
    // Space: the motors start and the craft climbs
    await page.keyboard.down('Space');
    await sleep(1500);
    await page.keyboard.up('Space');
    const a = await read();
    res.start = a;
    const t0 = Date.now();
    let sec = 0;
    let turned = 0;
    let prevYaw = a.yaw;
    while (Date.now() - t0 < FLY_S * 1000) {
        // a second of flight: W held for the first half, the mouse turns (left for 3 s, right for 3 s, ...) in ten steps
        const dir = Math.floor(sec / 3) % 2 === 0 ? 1 : -1;
        await page.keyboard.down('KeyW');
        for (let i = 0; i < 10; i++) {
            if (i === 5) await page.keyboard.up('KeyW');
            await page.evaluate(([dx, dy]) => { document.dispatchEvent(new MouseEvent('mousemove', { movementX: dx, movementY: dy, bubbles: true })); }, [dir * 14, i % 2 ? 1 : -1]);
            await sleep(90);
        }
        const s = await read();
        if (s.yaw !== null && prevYaw !== null) turned += Math.abs(wrap(s.yaw - prevYaw));
        prevYaw = s.yaw;
        res.samples.push([sec, s.view ? s.view.calls : null, s.view ? s.view.inFrame : null, s.yaw === null ? null : Math.round(s.yaw), s.pos ? s.pos.map((x) => Math.round(x * 10) / 10) : null, s.locked, s.crashed ? 'X' : s.armed ? 'A' : '-']);
        sec++;
    }
    const b = await read();
    res.end = b;
    mkdirSync(dirname(SHOT), { recursive: true });
    await page.screenshot({ path: SHOT });
    const v = b.view || {};
    judge('active', v.active === true && !v.failed && (v.missing || []).length === 0, { active: v.active, missing: v.missing, failed: v.failed });
    const c0 = a.view ? a.view.calls : 0;
    judge('counted', typeof v.calls === 'number' && v.calls > c0, { callsAtStart: c0, callsAtEnd: v.calls, asked: v.asked });
    judge('turned', turned > 30, { headingTurnedDeg: Math.round(turned) });
    const moved = a.pos && b.pos ? Math.hypot(b.pos[0] - a.pos[0], b.pos[1] - a.pos[1], b.pos[2] - a.pos[2]) : 0;
    judge('moved', moved > 2, { movedM: Math.round(moved * 10) / 10 });
} catch (e) {
    judge('run', false, { error: String(e && e.message ? e.message : e).slice(0, 300) });
} finally {
    const pageErrors = res.log.filter((l) => l.startsWith('pageerror')).length;
    judge('noErrors', pageErrors === 0 && consoleErrors.other === 0, { pageErrors, consoleExpected: consoleErrors.expected, consoleOther: consoleErrors.other, logLines: res.log.length });
    await browser.close().catch(() => null);
    res.fails = fails;
    res.pass = fails.length === 0;
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify(res, null, 1));
    console.log(JSON.stringify({ pass: res.pass, fails, steps: Object.fromEntries(Object.entries(res.steps).map(([k, x]) => [k, x.ok])), pageErrors: res.steps.noErrors?.pageErrors, consoleErrors }));
    process.exit(res.pass ? 0 : 1);
}
