// Integration car 17 (train 6), the pilot's path of lane gen-plants with the MOUSE at 1536x730, device scale 1.25:
// the micro-greens tray ab5efa0e at Scene size x15 (the pause menu's own slider), then FIVE Builds, each by key P (the pause
// menu, after a click into the scene took the pointer), 'Generate a course', Beginner, Here (compact), Build:
//   (a) MODE=leaves (default): every Build lays a course of >= 5 gates, no refusal, and keeps its gates between the leaves
//       (the plan's stats: underTopShare >= 0.8, none outside the scan); the share is named per Build
//   (b) MODE=gaps: the same, with the pilot's own least and greatest gate distance typed into the dialog's row (GAPS=3-8 by
//       default): every Build lays a course whose neighbouring gates stand within the distances (flown, gate centre to gate
//       centre) and every two gates at least the least apart, with the share under the leaves >= 0.8; or the not-fit box
//       (the pilot is told no course keeps his distances there). A course that keeps one rule without the other FAILS.
// Every Build draws a new seed (a new course: its seed differs from the last). Read only on any site: every request that is
// not GET, HEAD or OPTIONS is aborted and listed; no save button is pressed; the size and the course live in the tab only.
// Usage: node tools/bench/scripts/int4-c17-plants-path.mjs <base with /en> <out.json>
// env: MODE=leaves|gaps, GAPS=<min>-<max>, BUILDS (default 5), COURSE_MS (default 240000). Exit 1 on a failure.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { pickBrowser } from '../src/chrome.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [base, outFile] = process.argv.slice(2);
if (!base || !outFile) { console.error('usage: int4-c17-plants-path.mjs <base with /en> <out.json>'); process.exit(2); }
const MODE = process.env.MODE === 'gaps' ? 'gaps' : 'leaves';
const [GMIN, GMAX] = (process.env.GAPS || '3-8').split('-').map(Number);
const BUILDS = Number(process.env.BUILDS ?? 5);
const COURSE_MS = Number(process.env.COURSE_MS ?? 240000);
const SCENE = 'ab5efa0e', SIZE = 15, GATES_MIN = 5, UNDER_TOP_MIN = 0.8;
const REFUSAL = /No course fits|No gate your drone passes fits|distances/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { base, mode: MODE, gaps: MODE === 'gaps' ? { minM: GMIN, maxM: GMAX } : null, viewport: '1536x730@1.25', steps: [], builds: [], aborted: [], errors: [] };
const check = (step, name, pass, detail) => {
    out.steps.push({ step, name, pass, detail });
    console.log(`${step} ${name} ${pass ? 'PASS' : 'FAIL'} ${JSON.stringify(detail).slice(0, 400)}`);
};

const READ = () => {
    const g = window.__gsfpv || {};
    const c = g.course;
    let poses = [];
    try { poses = c && c.gatePoses ? c.gatePoses() : []; } catch { poses = []; }
    const shown = (el) => !!el && !el.hidden && (el.offsetParent !== null || getComputedStyle(el).position === 'fixed');
    const boxEl = document.querySelector('[data-testid="gen-noroom"]');
    const texts = Array.from(document.querySelectorAll('.hud-note, [data-testid=gen-noroom-text], .toast, [role=status], [role=alert]'))
        .filter(shown).map((el) => (el.textContent || '').trim().slice(0, 200)).filter(Boolean);
    const dlg = document.querySelector('[data-testid=gen-dialog]');
    const row = dlg && dlg.querySelector('[data-testid=gen-gaps]');
    return {
        lock: !!document.pointerLockElement, menu: !!document.querySelector('.pause-menu'), dialog: !!dlg,
        gates: c ? c.gates : 0, drawn: c ? c.drawn : 0, seed: c ? c.seed ?? null : null,
        poses: poses.map((q) => q.pos.map((v) => Math.round(v * 1000) / 1000)),
        request: c ? c.request ?? null : null,
        stats: c && c.plan && c.plan.ok ? c.plan.stats : null, planOk: c && c.plan ? c.plan.ok : null, reason: c && c.plan ? c.plan.reason ?? null : null,
        closed: c && c.plan && c.plan.stats ? c.plan.stats.closed : null,
        box: boxEl && shown(boxEl) ? (boxEl.querySelector('.gen-noroom-text') || boxEl).textContent.trim().slice(0, 240) : null,
        row: row ? { min: row.querySelector('[data-testid=gen-gap-min]').value, max: row.querySelector('[data-testid=gen-gap-max]').value } : null,
        texts, scale: g.scale ? g.scale.size() : null
    };
};
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const pick = pickBrowser({ expected: chromium.executablePath() });
const browser = await chromium.launch({ ...pick.launch, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1.25 });
await ctx.route('**/*', (r) => {
    const m = r.request().method();
    if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return r.continue();
    out.aborted.push(`${m} ${r.request().url().slice(0, 120)}`);
    return r.abort();
});
const page = await ctx.newPage();
page.on('pageerror', (e) => out.errors.push(String(e.message).slice(0, 160)));
try {
    await page.goto(`${base}/fly/?scene=${SCENE}&nowarn=1&set.input.howToFly=false&set.input.play=easy&render=off`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => ['ready', 'error'].includes(window.__gsfpv && window.__gsfpv.status), null, { timeout: 300000 });
    const kb = await page.waitForSelector('.screen.radio [data-action=radio-keyboard]', { timeout: 6000 }).then(() => true, () => false);
    if (kb) await page.locator('[data-action=radio-keyboard]').click();
    else { const x = page.locator('.screen.radio [data-action=radio-close]'); if (await x.count()) await x.first().click(); }
    await page.waitForFunction(() => !document.querySelector('.screen.radio'), null, { timeout: 15000 }).catch(() => 0);
    await page.waitForFunction(() => { const w = window.__gsfpv && window.__gsfpv.walls; return !w || w.state !== 'checking'; }, null, { timeout: 120000 }).catch(() => 0);
    await page.waitForFunction(() => !!(window.__gsfpv && window.__gsfpv.session && window.__gsfpv.session.baseCollision), null, { timeout: 180000 }).catch(() => 0);
    const hint = page.locator('[data-action=macro-hint-ok]');
    if (await hint.count()) await hint.first().click().catch(() => 0);
    await sleep(1000);

    /** a click into the scene (the pointer lock), then key P: the pause menu */
    const menuByP = async () => {
        await page.mouse.click(768, Math.round(730 * 0.6));
        await sleep(500);
        const lock = await page.evaluate(() => !!document.pointerLockElement);
        await page.keyboard.press('KeyP');
        const menu = await page.waitForSelector('.pause-menu', { timeout: 8000 }).then(() => true, () => false);
        return { lock, menu };
    };

    // 1 Scene size x15 with the pause menu's slider
    const how = await menuByP();
    const sl = page.locator('[data-testid=scene-size-slider]');
    let size = null;
    if (await sl.count()) {
        await sl.first().scrollIntoViewIfNeeded();
        const b = await sl.first().boundingBox();
        const [lo, hi] = await sl.first().evaluate((el) => [Number(el.min), Number(el.max)]);
        await page.mouse.click(b.x + 8 + ((Math.log2(SIZE) - lo) / (hi - lo)) * (b.width - 16), b.y + b.height / 2);
        await sleep(700);
        for (let i = 0; i < 60; i++) {
            const s = await page.evaluate(() => window.__gsfpv.scale.size());
            if (Math.abs(s - SIZE) / SIZE <= 0.01) break;
            await page.keyboard.press(s < SIZE ? 'ArrowRight' : 'ArrowLeft');
            await sleep(200);
        }
        await sleep(800);
        size = await page.evaluate(() => window.__gsfpv.scale.size());
    }
    check(1, `key P opens the pause menu after a click took the pointer; Scene size x${SIZE} by the slider`, how.lock && how.menu && size !== null && Math.abs(size - SIZE) / SIZE <= 0.01, { ...how, size });
    await page.keyboard.press('Escape');
    await sleep(600);

    let lastSeed = null;
    for (let k = 1; k <= BUILDS; k++) {
        const m = await page.evaluate(() => !!document.querySelector('.pause-menu')) ? { lock: true, menu: true } : await menuByP();
        const item = page.locator('.pause-menu [data-action="pause.course"]');
        if (await item.count()) await item.first().click();
        const dialog = await page.waitForSelector('[data-testid=gen-dialog]', { timeout: 6000 }).then(() => true, () => false);
        const pressed = [];
        const press = async (act) => {
            const b = page.locator(`[data-testid=gen-dialog] [data-action="${act}"]`);
            const n = await b.count();
            if (n) { await b.first().click(); await sleep(250); }
            pressed.push(`${act}:${n > 0}`);
            return n > 0;
        };
        await press('gen-level-beginner');
        await press('gen-where-here');
        let typed = null;
        if (MODE === 'gaps' && dialog) {
            await page.click('[data-testid=gen-gap-min]', { clickCount: 3 });
            await page.keyboard.type(String(GMIN));
            await page.click('[data-testid=gen-gap-max]', { clickCount: 3 });
            await page.keyboard.type(String(GMAX));
            await press('gen-where-here');
            typed = (await page.evaluate(READ)).row;
        }
        await press('gen-build');
        const t0 = Date.now();
        let s;
        for (;;) {
            s = await page.evaluate(READ);
            const fresh = s.gates > 0 && s.drawn > 0 && s.seed !== lastSeed;
            const refused = !!s.box || (s.planOk === false && !s.dialog);
            if (fresh || refused || Date.now() - t0 > COURSE_MS) break;
            await sleep(250);
        }
        await sleep(1500);
        s = await page.evaluate(READ);
        const fresh = s.gates > 0 && s.drawn > 0 && s.seed !== lastSeed && !s.box;
        const p = s.poses;
        const legs = [];
        for (let i = 0; i + 1 < p.length; i++) legs.push(Math.round(dist3(p[i], p[i + 1]) * 100) / 100);
        if (s.closed && p.length > 2) legs.push(Math.round(dist3(p[p.length - 1], p[0]) * 100) / 100);
        let least = Infinity;
        for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) least = Math.min(least, dist3(p[i], p[j]));
        const share = s.stats ? s.stats.underTopShare : null;
        const leaves = fresh && !!s.stats && s.stats.outside === 0 && share >= UNDER_TOP_MIN && s.gates >= GATES_MIN;
        const g = s.request && s.request.gaps ? s.request.gaps : null;
        const slack = 0.01;
        const within = !!g && legs.length > 0 && legs.every((l) => l >= g.minM - slack && l <= g.maxM + slack) && least >= g.minM - slack;
        const row = { build: k, lock: m.lock, menu: m.menu, dialog, pressed, typed, seed: s.seed, gates: s.gates, underTopShare: share, outside: s.stats ? s.stats.outside : null,
            requestGaps: g, legs, least: Number.isFinite(least) ? Math.round(least * 100) / 100 : null, box: s.box, reason: s.reason, ms: Date.now() - t0 };
        out.builds.push(row);
        if (MODE === 'leaves') {
            check(1 + k, `Build ${k}: a course of >= ${GATES_MIN} gates, no refusal, gates between the leaves (share ${share === null ? '-' : share.toFixed(3)})`,
                m.lock && m.menu && dialog && leaves && !s.box, row);
        } else {
            const asked = !!g && g.minM >= GMIN && g.maxM <= GMAX && g.maxM > g.minM;
            const boxed = !!s.box && !fresh;
            check(1 + k, `Build ${k} with ${GMIN}-${GMAX} m: ${boxed ? 'the not-fit box' : `a course, distances ${within ? 'kept' : 'BROKEN'}, share ${share === null ? '-' : share.toFixed(3)}`}`,
                m.lock && m.menu && dialog && asked && (boxed || (leaves && within)), row);
        }
        if (s.seed !== null && fresh) lastSeed = s.seed;
        // the box or the flight: back to the scene
        const ok = page.locator('[data-testid="gen-noroom"] button');
        if (s.box && (await ok.count())) await ok.first().click().catch(() => 0);
        if (await page.evaluate(() => !!document.querySelector('.pause-menu'))) { await page.keyboard.press('Escape'); await sleep(500); }
        await sleep(600);
    }
    // the page's own visit counter (/api/e, aborted too) is no save; any other POST is
    const saves = out.aborted.filter((x) => !/\/api\/(e|events)(\?|$)|analytics|beacon/i.test(x));
    check(2 + BUILDS, 'read only: nothing but GET, HEAD and OPTIONS left the page (visit counts aborted); no page error', saves.length === 0 && out.errors.length === 0, { aborted: out.aborted, errors: out.errors });
} catch (e) {
    out.errors.push(`probe: ${String(e && e.message).slice(0, 300)}`);
    check(99, 'the probe ran to its end', false, { error: String(e && e.message).slice(0, 300) });
}
await browser.close();
const failed = out.steps.filter((q) => !q.pass).map((q) => q.step);
out.verdict = failed.length ? `FAIL ${failed.join(',')}` : 'PASS';
writeFileSync(outFile, JSON.stringify(out, null, 2));
console.log(`INT4-C17-PLANTS ${MODE} ${out.verdict}`);
process.exit(failed.length ? 1 : 0);
