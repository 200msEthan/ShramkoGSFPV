// The pause menu answers at once (docs/wip/c31-pause.md). The fault: each opening started the drone's 3D model by itself, and
// where the processor draws the page it stood still for 3 to 5 seconds with the menu open: a click on Settings or Continue waited.
//   node scripts/pause-answers.mjs <site/en> <out.json>
// Steps: `opens` (two openings: the longest standstill after Esc, and the time until "Settings" takes a click), `waits` (where the
// processor draws: no model by itself, the drone's name and numbers are there, "View in 3D" starts it and it draws; elsewhere it
// starts by itself, no button), `gone` (the model goes with the menu), `picker` ("Change drone": the same, by a card's button).
// Read-only on any site: every request but GET, HEAD and OPTIONS is aborted. A new throwaway browser context, render off.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickBrowser, describeBrowser } from '../src/chrome.mjs';
const require = createRequire(fileURLToPath(new URL('../package.json', import.meta.url)));
const { chromium } = require('playwright');

const [base = 'http://localhost:7560/en', outFile = 'pause-answers.json'] = process.argv.slice(2);
const STILL_MS = 1500; // the longest standstill that is let pass; measured with the model starting by itself: 3000 to 5000
const CLICK_MS = 2000;
mkdirSync(dirname(outFile), { recursive: true });
const pick = pickBrowser({ expected: chromium.executablePath() });
const browser = await chromium.launch({ ...pick.launch, headless: true });
const out = { what: 'pause-answers', base, browser: describeBrowser(pick), steps: {}, pageErrors: [], blocked: [] };
let failed = 0;
const ok = (name, pass, data) => { out.steps[name] = { pass: !!pass, ...data }; if (!pass) failed++; console.log(name, pass ? 'PASS' : 'FAIL', JSON.stringify(data).slice(0, 700)); };

try {
    const page = await (await browser.newContext({ viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1.25 })).newPage();
    page.on('pageerror', (e) => out.pageErrors.push(String(e.message).slice(0, 160)));
    await page.route('**/*', (r) => {
        if (['GET', 'HEAD', 'OPTIONS'].includes(r.request().method())) return r.continue();
        out.blocked.push(`${r.request().method()} ${r.request().url().slice(0, 120)}`);
        return r.abort();
    });
    await page.goto(`${base}/fly/?scene=39e63ce9&nowarn=1&render=off`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__gsfpv?.status === 'ready', null, { timeout: 120000 });
    if (await page.waitForSelector('.screen.radio [data-action=radio-keyboard]', { timeout: 3000 }).then(() => true, () => false)) await page.locator('[data-action=radio-keyboard]').click();
    await page.waitForTimeout(3000);

    /** frames that came late, from now on */
    const watch = () => page.evaluate(() => {
        const w = (window.__still = { t0: performance.now(), longest: 0, at: 0, on: true });
        let last = w.t0;
        const f = () => { const t = performance.now(); if (t - last > w.longest) { w.longest = Math.round(t - last); w.at = Math.round(last - w.t0); } last = t; if (w.on) requestAnimationFrame(f); };
        requestAnimationFrame(f);
    });
    const still = () => page.evaluate(() => { const w = window.__still; w.on = false; return { stillMs: w.longest, stillAt: w.at }; });
    const stages = () => page.evaluate(() => { const k = window.__gsfpvDrones3d; return k ? { created: k.created, disposed: k.disposed, live: k.live, ready: k.infos().map((i) => i.ready && !i.unavailable) } : null; });
    const drawn = () => page.waitForFunction(() => window.__gsfpvDrones3d?.infos().some((i) => i.ready && !i.unavailable), null, { timeout: 60000 }).then(() => true, () => false);
    const menu = page.locator('[data-action="pause.settings"]');
    const show = page.locator('[data-testid="your-drone"] [data-action="d3-show"]');

    const opens = [];
    let card = null;
    for (let i = 0; i < 2; i++) {
        await watch();
        const t = Date.now();
        await page.keyboard.press('Escape');
        const clickMs = await menu.click({ timeout: 15000, trial: true }).then(() => Date.now() - t, () => null);
        await page.waitForTimeout(6000);
        opens.push({ clickMs, ...(await still()) });
        if (i === 0) {
            card = await page.evaluate(() => {
                const c = document.querySelector('[data-testid="your-drone"]');
                return { software: /software/i.test(document.querySelector('[data-testid="gpu-row"]')?.textContent ?? ''), button: !!c?.querySelector('[data-action="d3-show"]'), ready: window.__gsfpvDrones3d?.infos().map((x) => x.ready) ?? null, words: (c?.textContent ?? '').replace(/\s+/g, ' ').slice(0, 200) };
            });
            await page.locator('[data-action="pause.continue"]').click({ timeout: 15000 });
            await page.waitForTimeout(1000);
        }
    }
    ok('opens', opens.every((o) => o.clickMs !== null && o.clickMs <= CLICK_MS && o.stillMs <= STILL_MS), { opens, limits: { STILL_MS, CLICK_MS } });

    const named = /\d+ g/.test(card.words) && /\d:1/.test(card.words);
    if (card.software) {
        await show.click({ timeout: 10000 });
        const isDrawn = await drawn();
        ok('waits', named && card.button && card.ready?.every((r) => r === false) && isDrawn && (await show.count()) === 0, { card, drawn: isDrawn });
    } else ok('waits', named && !card.button && (await drawn()), { card });

    await page.locator('[data-action="pause.continue"]').click({ timeout: 15000 });
    await page.waitForTimeout(1500);
    const after = await stages();
    ok('gone', after?.live === 0 && after.created === after.disposed, { stages: after });

    await page.keyboard.press('Escape');
    await page.locator('[data-action="pause.drone"]').click({ timeout: 15000 });
    const slot = page.locator('[data-testid="drone-stage-slot"]');
    await slot.locator('.d3-view').waitFor({ timeout: 30000 });
    await page.waitForTimeout(1500);
    const before = { button: await slot.locator('[data-action="d3-show"]').count(), legend: await slot.locator('.d3-row').count(), hint: await slot.locator('.d3-over').isVisible() };
    await page.locator('[data-action="drone-view3d"]').nth(1).click({ timeout: 15000 });
    const pickerDrawn = await drawn();
    const left = await slot.locator('[data-action="d3-show"]').count();
    ok('picker', before.legend > 3 && before.button === (card.software ? 1 : 0) && before.hint === !card.software && pickerDrawn && left === 0, { before, drawn: pickerDrawn, buttonLeft: left });
} catch (e) {
    ok('run', false, { error: String(e.message).slice(0, 500) });
}
if (out.pageErrors.length) ok('pageErrors', false, { errors: out.pageErrors.slice(0, 5) });
out.pass = failed === 0;
writeFileSync(outFile, JSON.stringify(out, null, 2));
console.log(JSON.stringify({ pass: out.pass, failed }));
await browser.close();
process.exit(failed ? 1 : 0);
