// Lane c24-load (4): three small faults of the course on the page, render=off, nothing saved or sent (only GET, HEAD, OPTIONS).
//   unread   an address whose course cannot be read: one line says so, and the address drops it
//   next     key N, then key Shift+G while the next scene loads: no error, and its window opens in the new scene; the link of
//            the course of the scene that went is not kept
//   again    the same scene opened a second time in the same browser: the walls are asked by their ETag ("not modified")
//   node tools/bench/scripts/c24-course-probe.mjs <site> <out.json>
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pickBrowser } from '../src/chrome.mjs';

const { chromium } = createRequire(fileURLToPath(new URL('../package.json', import.meta.url)))('playwright');
const [site, out] = process.argv.slice(2);
if (!site || !out) { console.error('usage: c24-course-probe.mjs <site> <out.json>'); process.exit(2); }
const SCENE = '7a475d38', LINK = 'g1.abc';
const browser = await chromium.launch({ ...pickBrowser({ expected: chromium.executablePath() }).launch, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1.25 });
const errors = [], bins = [], steps = [];
let slowS = 0;
await ctx.route('**/*', async (route) => {
    const r = route.request(), u = new URL(r.url());
    if (/google-analytics|googletagmanager|doubleclick/.test(u.host) || !['GET', 'HEAD', 'OPTIONS'].includes(r.method())) return route.abort();
    // the walls of the next scene held for a while, so that the press falls into its load on every machine
    if (slowS && u.pathname.endsWith('.voxel.bin')) await new Promise((ok) => setTimeout(ok, slowS * 1000));
    return route.continue().catch(() => undefined);
});
ctx.on('response', (r) => { if (r.url().endsWith('.voxel.bin')) bins.push([new URL(r.url()).pathname.split('/').slice(-3).join('/'), r.status()]); });
const check = (name, pass, seen) => { steps.push({ name, pass: !!pass, ...seen }); console.log(pass ? 'PASS' : 'FAIL', name, JSON.stringify(seen)); };
const open = async (course) => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 160)));
    await page.goto(`${site.replace(/\/$/, '')}/en/fly/?scene=${SCENE}&nowarn=1&set.input.howToFly=false&set.input.play=easy&set.course.level=beginner&render=off${course ? `&course=${course}` : ''}`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__gsfpv?.status === 'ready' && !!window.__gsfpv.session?.collision, null, { timeout: 90000, polling: 200 });
    return page;
};
const wait = (page, f, ms) => page.waitForFunction(f, null, { timeout: ms, polling: 50 }).then(() => true, () => false);
try {
    // 1 an address whose course cannot be read
    let page = await open('g4.a4dlrk.bc.5.6');
    const said = await wait(page, () => document.body.innerText.includes('course in this link could not be read'), 8000);
    check('unread', said && !page.url().includes('course='), { said, address: new URL(page.url()).search.slice(0, 120) });
    await page.close();
    // 2 the same scene again: the walls come from this browser
    const before = bins.length;
    page = await open(LINK);
    check('again', bins.slice(before).every((b) => b[1] === 304) && bins.length > before, { bins: bins.slice() });
    // 3 the next scene, and Shift+G while it loads
    const linked = await wait(page, () => (window.__gsfpv.course?.gates ?? 0) > 0, 60000);
    const link = await page.evaluate(() => window.__gsfpv.course.link ?? null);
    if (await page.locator('.screen.radio [data-action=radio-keyboard]').isVisible().catch(() => false)) await page.locator('.screen.radio [data-action=radio-keyboard]').click();
    await page.evaluate(() => { for (let e = document.querySelector('.gh-address'); e; e = e.parentElement) { const b = e.querySelectorAll('button'); if (b.length >= 3) { b[1].click(); break; } } });
    await page.mouse.click(768, 440);
    slowS = 6;
    await page.keyboard.press('KeyN');
    const gone = await wait(page, () => window.__gsfpv.session?.disposed === true, 40000);
    await page.keyboard.press('Shift+KeyG');
    const line = await wait(page, () => document.body.innerText.includes('The next scan is loading'), 3000);
    const early = await page.evaluate(() => !!window.__gsfpv.course.dialog?.());
    const came = await wait(page, () => window.__gsfpv.session?.disposed === false, 90000);
    const dialog = await wait(page, () => !!window.__gsfpv.course.dialog?.(), 5000);
    const after = await page.evaluate(() => ({ scene: window.__gsfpv.session.scene.id, link: window.__gsfpv.course.link ?? null, gates: window.__gsfpv.course.gates }));
    check('next', linked && !!link && gone && line && !early && came && dialog && after.scene !== SCENE && (after.link === null || after.gates > 0 && after.link !== link), { linked, link, gone, line, early, came, dialog, ...after });
} catch (e) {
    check('run', false, { error: String(e.message).slice(0, 300) });
}
check('no page error', errors.length === 0, { errors });
await Promise.race([browser.close().catch(() => 0), new Promise((r) => setTimeout(r, 8000))]);
const pass = steps.every((s) => s.pass) && steps.length === 4;
writeFileSync(out, JSON.stringify({ check: 'c24-course-probe', pass, steps }, null, 1));
process.exit(pass ? 0 : 1);
