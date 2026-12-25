// Lane c24-load (4): three small faults of the course on the page, render=off, nothing saved or sent (only GET, HEAD, OPTIONS).
//   unread   an address whose course cannot be read: one line says so, and the address drops it
//   next     key N, then key Shift+G while the next scene loads: no error, and its window opens in the new scene; the link of
//            the course of the scene that went is not kept
//   cancel   the same press, then the load is cancelled and the scene list closed: the old scene is back and no window opens by itself
//   mouse    a click on the view captures the mouse, key N: it is free over the loading card, and captured again once the scene is
//            here; Cancel and the old scene back: captured again too (lane c27-cancel: a capture over the card hid the cursor)
//   again    a scene whose walls lie on SuperSplat's CDN opened twice in the same browser: the second time they are asked by their
//            ETag ("not modified"); the test server of with-site.mjs sends no ETag, so walls of the site itself cannot show it there
//   node tools/bench/scripts/c24-course-probe.mjs <site> <out.json>
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pickBrowser } from '../src/chrome.mjs';

const { chromium } = createRequire(fileURLToPath(new URL('../package.json', import.meta.url)))('playwright');
const [site, out] = process.argv.slice(2);
if (!site || !out) { console.error('usage: c24-course-probe.mjs <site> <out.json>'); process.exit(2); }
const SCENE = 'd752c7bd', LINK = 'g4.a4dlrk.bc.5.6.4.m2', ON_CDN = '7a475d38';
const browser = await chromium.launch({ ...pickBrowser({ expected: chromium.executablePath() }).launch, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1.25 });
const errors = [], bins = [], steps = [];
let slowS = 0, slowAll = false;
await ctx.route('**/*', async (route) => {
    const r = route.request(), u = new URL(r.url());
    if (/google-analytics|googletagmanager|doubleclick/.test(u.host) || !['GET', 'HEAD', 'OPTIONS'].includes(r.method())) return route.abort();
    // the walls of the next scene held for a while, so that the press falls into its load on every machine
    if (slowS && (u.pathname.endsWith('.voxel.bin') || slowAll && u.pathname.endsWith('.voxel.json'))) await new Promise((ok) => setTimeout(ok, slowS * 1000));
    return route.continue().catch(() => undefined);
});
ctx.on('response', (r) => { if (r.url().endsWith('.voxel.bin')) bins.push([new URL(r.url()).pathname.split('/').slice(-3).join('/'), r.status()]); });
const check = (name, pass, seen) => { steps.push({ name, pass: !!pass, ...seen }); console.log(pass ? 'PASS' : 'FAIL', name, JSON.stringify(seen)); };
const open = async (course, scene = SCENE) => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 160)));
    await page.goto(`${site.replace(/\/$/, '')}/en/fly/?scene=${scene}&nowarn=1&set.input.howToFly=false&set.input.play=easy&set.course.level=beginner&render=off${course ? `&course=${course}` : ''}`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__gsfpv?.status === 'ready' && !!window.__gsfpv.session?.collision, null, { timeout: 90000, polling: 200 });
    // a new pilot is asked how to fly: the message lines wait under that screen until it is answered
    const keyboard = page.locator('.screen.radio [data-action=radio-keyboard]');
    if (await keyboard.waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false)) await keyboard.click();
    return page;
};
/** a line of the message stack that a pilot sees now */
const SAID = (words) => [...document.querySelectorAll('.msg')].some((m) => m.checkVisibility() && m.textContent.includes(words));
const LINES = () => [...document.querySelectorAll('.msg')].map((m) => m.textContent.slice(0, 90));
const wait = (page, f, ms, arg = null) => page.waitForFunction(f, arg, { timeout: ms, polling: 50 }).then(() => true, () => false);
try {
    // 1 an address whose course cannot be read
    let page = await open('g4.a4dlrk.bc.5.6');
    const said = await wait(page, SAID, 8000, 'course in this link is damaged');
    check('unread', said && !page.url().includes('course='), { said, lines: await page.evaluate(LINES), address: new URL(page.url()).search.slice(0, 120) });
    await page.close();
    // 2 a scene opened again: the walls come from this browser
    page = await open(null, ON_CDN);
    await page.close();
    page = await open(null, ON_CDN);
    const mine = bins.filter((b) => b[0].startsWith(ON_CDN)).map((b) => b[1]);
    check('again', mine.length === 2 && mine[0] === 200 && mine[1] === 304, { bins: bins.slice() });
    await page.close();
    page = await open(LINK);
    // 3 the next scene, and Shift+G while it loads
    const linked = await wait(page, () => (window.__gsfpv.course?.gates ?? 0) > 0, 60000);
    const link = await page.evaluate(() => window.__gsfpv.course.link ?? null);
    await page.evaluate(() => { for (let e = document.querySelector('.gh-address'); e; e = e.parentElement) { const b = e.querySelectorAll('button'); if (b.length >= 3) { b[1].click(); break; } } });
    await page.mouse.click(768, 440);
    slowS = 6;
    await page.keyboard.press('KeyN');
    const gone = await wait(page, () => window.__gsfpv.session?.disposed === true, 40000);
    await page.keyboard.press('Shift+KeyG');
    const line = await wait(page, SAID, 4000, 'The next scan is loading');
    const lines = await page.evaluate(LINES);
    const early = await page.evaluate(() => !!window.__gsfpv.course.dialog?.());
    const came = await wait(page, () => window.__gsfpv.session?.disposed === false, 90000);
    const dialog = await wait(page, () => !!window.__gsfpv.course.dialog?.(), 5000);
    const after = await page.evaluate(() => ({ scene: window.__gsfpv.session.scene.id, link: window.__gsfpv.course.link ?? null, gates: window.__gsfpv.course.gates }));
    check('next', linked && !!link && gone && line && !early && came && dialog && after.scene !== SCENE && (after.link === null || after.gates > 0 && after.link !== link), { linked, link, gone, line, lines, early, came, dialog, ...after });
    await page.close();
    // 4 the same press, then Cancel: it was for the scene that does not come
    slowS = 0;
    page = await open(null);
    await page.mouse.click(768, 440);
    slowS = 20;
    slowAll = true;
    await page.keyboard.press('KeyN');
    const left = await wait(page, () => window.__gsfpv.session?.disposed === true, 40000);
    await page.keyboard.press('Shift+KeyG');
    const kept = await wait(page, SAID, 4000, 'The next scan is loading');
    await page.locator('[data-action=load-cancel]').click({ timeout: 10000 });
    const list = await page.locator('[data-testid=scenes-in-flight]').waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false);
    slowS = 0;
    await page.keyboard.press('Escape');
    const back = await wait(page, () => window.__gsfpv.session?.disposed === false, 60000);
    const opened = await wait(page, () => !!window.__gsfpv.course.dialog?.(), 5000);
    const scene = await page.evaluate(() => window.__gsfpv.session.scene.id);
    check('cancel', left && kept && list && back && !opened && scene === SCENE, { left, kept, list, back, opened, scene });
    await page.close();
    // 5 the mouse: captured, free while the card is up, captured again
    const LOCKED = () => document.pointerLockElement !== null, FREE = () => document.pointerLockElement === null;
    page = await open(null);
    await page.mouse.click(768, 440);
    const had = await wait(page, LOCKED, 5000);
    // a short load: Chrome lets a page capture again without a new click only for about 5 s after the last one
    slowS = 1;
    slowAll = false;
    await page.keyboard.press('KeyN');
    await page.locator('[data-action=load-cancel]').waitFor({ state: 'visible', timeout: 40000 });
    const free = await wait(page, FREE, 1500);
    await page.mouse.click(300, 600); // beside the card: the cursor stays
    const clicked = Date.now();
    await page.waitForTimeout(500);
    const stays = await page.evaluate(FREE);
    const here = await wait(page, () => window.__gsfpv.session?.disposed === false && !document.querySelector('.loading'), 90000);
    const sinceClickMs = Date.now() - clicked;
    const again = await wait(page, LOCKED, 3000);
    // a slow machine: the load outlasted the click, Chrome refuses, and the line under the view asks for one
    const asked = await page.evaluate(() => [...document.querySelectorAll('#ui *')].some((e) => !e.children.length && e.checkVisibility() && e.textContent.startsWith('Click to fly')));
    slowS = 20;
    slowAll = true;
    await page.keyboard.press('KeyN');
    await page.locator('[data-action=load-cancel]').click({ timeout: 40000 });
    await page.locator('[data-testid=scenes-in-flight]').waitFor({ state: 'visible', timeout: 15000 });
    slowS = 0;
    await page.keyboard.press('Escape');
    const home = await wait(page, () => window.__gsfpv.session?.disposed === false && !document.querySelector('.loading'), 60000);
    const afterCancel = await wait(page, LOCKED, 3000);
    check('mouse', had && free && stays && here && (again || sinceClickMs > 4500 && asked) && home && afterCancel, { had, free, stays, here, sinceClickMs, again, asked, home, afterCancel });
} catch (e) {
    check('run', false, { error: String(e.message).slice(0, 300) });
}
check('no page error', errors.length === 0, { errors });
await Promise.race([browser.close().catch(() => 0), new Promise((r) => setTimeout(r, 8000))]);
const pass = steps.every((s) => s.pass) && steps.length === 6;
writeFileSync(out, JSON.stringify({ check: 'c24-course-probe', pass, steps }, null, 1));
process.exit(pass ? 0 : 1);
