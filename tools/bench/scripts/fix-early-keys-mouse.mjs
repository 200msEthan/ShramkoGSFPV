// Lane fix-early-keys (train 6), stage S3: the pilot's own early press with the MOUSE at 1536x730, device scale 1.25, a
// fresh profile, the page drawn (no render=off: the picture is judged; run it under the GPU lock). The link course's file
// /api/tracks/<COURSE>/v<n> is held COURSE_DELAY_MS from its request, so the page is still busy loading the course when the
// pilot acts (the moment 73e3b096's page dropped the press: no dialog, no line). As soon as the page says 'ready': Keyboard on
// the Controls screen, a click into the scene and key Shift+G at once (the code has no key P for a course: KEYMAP's
// 'Generate a course' is Shift+G). PASS: the 'Generate a course' dialog is up within 2.5 s of the press (or a new line in the
// messages within 2.5 s and the dialog after it), it is still up 3 s later, no page error. One picture SHOT once the dialog
// is up. env: MOCK=<dir with list.json, course-v1.json> (a local build has no course of live), COURSE_DELAY_MS=8000,
// COURSE=d752c7bd-ca576231, SHOT=<png>. Read-only: every request but GET, HEAD and OPTIONS is aborted.
// usage: node fix-early-keys-mouse.mjs <site> <out.json>. One JSON verdict on stdout; exit 1 on a FAIL.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pickBrowser } from '../src/chrome.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [site, outPath] = process.argv.slice(2);
if (!site || !outPath) { console.error('usage: fix-early-keys-mouse.mjs <site> <out.json>'); process.exit(2); }
const env = process.env;
const COURSE = env.COURSE || 'd752c7bd-ca576231';
const SCENE = COURSE.split('-')[0];
const COURSE_DELAY_MS = Number(env.COURSE_DELAY_MS || 8000);
const SHOT = env.SHOT || '';
const W = 1536, H = 730;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fx = env.MOCK ? { list: readFileSync(join(env.MOCK, 'list.json'), 'utf8'), course: readFileSync(join(env.MOCK, 'course-v1.json'), 'utf8') } : null;
const STATE = `(() => {
    const g = window.__gsfpv || {}; const c = g.course || null;
    const vis = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    return { status: g.status ?? null, serverTracks: c ? c.serverTracks : null, track: c && c.track ? c.track.id : null,
        dialog: vis(document.querySelector('[data-testid=gen-dialog]')),
        lines: [...document.querySelectorAll('.msg-stack .msg-text')].map((e) => (e.textContent || '').trim().slice(0, 120)) };
})()`;

const res = { site, course: COURSE, courseDelayMs: COURSE_DELAY_MS, size: [W, H], dsf: 1.25, date: new Date().toISOString(), errors: [], blocked: [], timeline: [] };
const pick = pickBrowser({ expected: chromium.executablePath() });
const browser = await chromium.launch({ ...pick.launch, headless: true });
try {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.25 });
    const t00 = Date.now();
    await ctx.route('**/*', async (route) => {
        const q = route.request(); const u = q.url();
        if (!['GET', 'HEAD', 'OPTIONS'].includes(q.method()) || /google-analytics|googletagmanager|doubleclick/.test(u)) {
            res.blocked.push(`${q.method()} ${u.slice(0, 120)}`);
            return route.abort();
        }
        if (/\/api\/tracks\?scene=/.test(u)) {
            res.listAskedMs ??= Date.now() - t00;
            if (fx) return route.fulfill({ status: 200, contentType: 'application/json', body: fx.list }).catch(() => null);
        }
        if (u.includes(`/api/tracks/${COURSE}/v`)) {
            res.courseAskedMs ??= Date.now() - t00;
            await sleep(COURSE_DELAY_MS);
            res.courseAnsweredMs ??= Date.now() - t00;
            if (fx) return route.fulfill({ status: 200, contentType: 'application/json', body: fx.course }).catch(() => null);
        }
        return route.continue().catch(() => null);
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => res.errors.push(String(e.message).slice(0, 200)));
    await page.goto(`${site}/en/fly/?scene=${SCENE}&nowarn=1&set.input.howToFly=false&course=${COURSE}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    let st = null;
    while (Date.now() - t00 < 300000) { st = await page.evaluate(() => window.__gsfpv?.status ?? null); if (st === 'ready' || st === 'error') break; await sleep(100); }
    res.readyMs = Date.now() - t00;
    if (st !== 'ready') throw new Error(`page status ${st}`);
    const radio = page.locator('.screen.radio [data-action="radio-keyboard"]');
    if (await radio.count()) await radio.first().click({ timeout: 5000 }).catch(() => null);
    const before = await page.evaluate(STATE);
    res.atPress = { ...before, lines: undefined, ms: Date.now() - t00 };
    await page.mouse.click(W / 2, H * 0.6);
    await page.keyboard.down('Shift');
    await page.keyboard.press('KeyG');
    await page.keyboard.up('Shift');
    const tp = Date.now();
    const seen = new Set(before.lines);
    let last = '';
    while (Date.now() - tp < 15000) {
        const m = await page.evaluate(STATE);
        const ms = Date.now() - tp;
        const fresh = m.lines.filter((l) => !seen.has(l));
        if (fresh.length && res.lineMs === undefined) { res.lineMs = ms; res.line = fresh[0]; }
        for (const l of m.lines) seen.add(l);
        if (m.dialog && res.dialogMs === undefined) {
            res.dialogMs = ms;
            if (SHOT) { mkdirSync(dirname(SHOT), { recursive: true }); await page.screenshot({ path: SHOT }); res.shot = SHOT; }
        }
        const sig = JSON.stringify({ ...m, lines: m.lines.length });
        if (sig !== last) res.timeline.push({ s: Math.round(ms / 100) / 10, ...m, lines: undefined });
        last = sig;
        if (res.dialogMs !== undefined && ms - res.dialogMs >= 3000) break;
        await sleep(100);
    }
    res.final = await page.evaluate(STATE);
    res.final.lines = res.final.lines.slice(-3);
    res.pressedWhileLoading = res.courseAskedMs !== undefined && res.atPress.ms < (res.courseAnsweredMs ?? Infinity);
    const answered = res.dialogMs !== undefined && (res.dialogMs <= 2500 || (res.lineMs !== undefined && res.lineMs <= 2500));
    res.ok = answered && res.final.dialog && res.errors.length === 0;
    if (!res.ok) res.why = res.dialogMs === undefined ? 'no dialog in 15 s' : !answered ? 'no line while it waited' : !res.final.dialog ? 'the dialog closed' : 'page error';
    await ctx.close();
} catch (e) {
    res.ok = false;
    res.why = String(e && e.message || e).slice(0, 200);
} finally {
    await browser.close();
}
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(res, null, 1));
console.log(JSON.stringify({ ok: res.ok, why: res.why, readyMs: res.readyMs, courseAskedMs: res.courseAskedMs, atPress: res.atPress, pressedWhileLoading: res.pressedWhileLoading, lineMs: res.lineMs, line: res.line, dialogMs: res.dialogMs, errors: res.errors.length }));
process.exit(res.ok ? 0 : 1);
