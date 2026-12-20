// Lane fix-editor-bar (train 6), the pilot's path by the MOUSE at 1536x730 x1.25: the pointer locked by a click into the
// scene, key Shift+B opens the course editor, then a mouse click on each top-row button (Motor sound, Full screen,
// Messages, Share) and on the editor's Exit. Each answers: the click lands on that very button (a capture listener reads
// its target) and the page changes (the button's state, a panel, full screen, the editor closed). Each opened thing is
// closed again before the next. One picture (SHOT) with the editor open. Read-only: every request but GET, HEAD and
// OPTIONS is aborted. usage: node fix-editor-bar-mouse.mjs <site> <out.json> [scene]. Exit 1 on a FAIL.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pickBrowser } from '../src/chrome.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [site, outPath, scene = '70b50d42'] = process.argv.slice(2);
if (!site || !outPath) {
    console.error('usage: fix-editor-bar-mouse.mjs <site> <out.json> [scene]');
    process.exit(2);
}
const W = 1536, H = 730;
const SHOT = process.env.SHOT || 'U:/Temp/gsfpv-train6/shots/fix-editor-bar.png';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const res = { site, scene, size: [W, H], dsf: 1.25, date: new Date().toISOString(), steps: {}, blocked: [], log: [] };
const fails = [];
const judge = (name, ok, why) => { res.steps[name] = { ok, ...why }; if (!ok) fails.push(name); return ok; };

const pick = pickBrowser({ expected: chromium.executablePath() });
const browser = await chromium.launch({ ...pick.launch, headless: true });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.25, hasTouch: false, isMobile: false });
await ctx.route('**/*', (route) => {
    const r = route.request();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(r.method()) || /google-analytics|googletagmanager|doubleclick/.test(r.url())) {
        res.blocked.push(`${r.method()} ${r.url().slice(0, 120)}`);
        return route.abort();
    }
    return route.continue();
});
const page = await ctx.newPage();
page.on('pageerror', (e) => res.log.push(`pageerror: ${e.message}`.slice(0, 300)));
const cdp = await ctx.newCDPSession(page);
const editorOpen = () => page.evaluate(() => !!window.__gsfpv?.course?.editor?.open);
const sig = (sel) => page.evaluate((s) => {
    const b = document.querySelector(s);
    const shown = [...document.querySelectorAll('#ui *, body > *')].filter((e) => e.getClientRects().length > 0).length;
    return JSON.stringify({ shown, fs: !!document.fullscreenElement, cls: b ? b.className : null, pressed: b ? b.getAttribute('aria-pressed') : null,
        label: b ? b.getAttribute('aria-label') : null, dialogs: document.querySelectorAll('[role="dialog"], .panel, .msg-panel').length,
        // the windows Share gives way to (devices/keyboard.ts DIALOGS, windowOpen)
        wins: [...document.querySelectorAll('.screen.radio, .panel, .screen.drones, .screen.scenes, .sonic-start:not([hidden]), .sonic-menu')].map((e) => String(e.className).slice(0, 48) + (e.getClientRects().length ? '' : ' (hidden)')) });
}, sel);
const centre = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, sel);

try {
    await page.goto(`${site}/en/fly/?scene=${scene}&nowarn=1&render=off`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    let st = null;
    for (let t0 = Date.now(); Date.now() - t0 < 300000; await sleep(1000)) { st = await page.evaluate(() => window.__gsfpv?.status ?? null); if (st === 'ready' || st === 'error') break; }
    if (!judge('0.ready', st === 'ready', { status: st })) throw new Error('not ready');
    const radio = page.locator('.screen.radio [data-action="radio-keyboard"]');
    if (await radio.count()) { await radio.first().click({ timeout: 5000 }).catch(() => null); await sleep(1200); }
    await page.mouse.click(W / 2, H * 0.6);
    await sleep(800);
    judge('1.lock', await page.evaluate(() => !!document.pointerLockElement), {});
    const key = (type, code, k, vk, mods) => cdp.send('Input.dispatchKeyEvent', { type, code, key: k, windowsVirtualKeyCode: vk, modifiers: mods, ...(type === 'keyDown' ? { text: k, unmodifiedText: k } : {}) });
    await key('rawKeyDown', 'ShiftLeft', 'Shift', 16, 8); await key('keyDown', 'KeyB', 'B', 66, 8); await sleep(60);
    await key('keyUp', 'KeyB', 'B', 66, 8); await key('keyUp', 'ShiftLeft', 'Shift', 16, 0);
    let open = false;
    for (let t0 = Date.now(); Date.now() - t0 < 240000 && !open; await sleep(1000)) open = await editorOpen();
    await sleep(1200);
    if (!judge('2.editor', open, { lockAfter: await page.evaluate(() => !!document.pointerLockElement) })) throw new Error('editor did not open');
    mkdirSync(dirname(SHOT), { recursive: true });
    await page.screenshot({ path: SHOT });
    await page.evaluate(() => { window.__febHit = []; addEventListener('click', (e) => { const b = e.target instanceof Element ? e.target.closest('button') : null; window.__febHit.push(b ? (b.dataset.action || b.dataset.top || b.className) : (e.target && e.target.tagName)); }, true); });
    const buttons = [['sound', '[data-action="sound-toggle"]'], ['fullscreen', '[data-action="fullscreen-toggle"]'], ['mail', '[data-action="messages-open"]'], ['share', '[data-action="share-top"]']];
    for (const [name, sel] of buttons) {
        const at = await centre(sel);
        if (!at) { judge(`3.${name}`, false, { why: 'not shown' }); continue; }
        const before = await sig(sel);
        await page.evaluate(() => { window.__febHit = []; });
        await page.mouse.move(at[0], at[1], { steps: 4 });
        await page.mouse.click(at[0], at[1]);
        await sleep(900);
        const after = await sig(sel);
        const hit = await page.evaluate(() => window.__febHit.slice());
        const want = sel.match(/"(.+)"/)[1];
        judge(`3.${name}`, hit[0] === want && after !== before, { at: at.map(Math.round), hit, changed: after !== before, before: JSON.parse(before), after: JSON.parse(after) });
        // close what it opened: full screen and sound by the same button, a panel by Escape
        if (name === 'fullscreen') await page.evaluate(() => document.fullscreenElement ? document.exitFullscreen() : null).catch(() => null);
        else if (name === 'sound') await page.mouse.click(at[0], at[1]);
        else {
            // a panel by its own cross (.panel-x, as the pause menu's closeTop finds it): Escape over the editor also closed
            // the editor (noted for the lead)
            // the opened panel's own cross: the first .panel-x of the page was a message's (.msg-x), so the Messages list stayed
            // open and Share rightly gave way to it (run 2)
            const x = await centre('.panel .panel-x:not(.msg-x)');
            res.steps[`3.${name}`].closedBy = x ? 'cross' : 'Escape';
            if (x) await page.mouse.click(x[0], x[1]); else await page.keyboard.press('Escape');
        }
        await sleep(700);
        res.steps[`3.${name}`].editorAfter = await editorOpen();
        res.steps[`3.${name}`].windowsAfter = JSON.parse(await sig(sel)).wins;
        if (!res.steps[`3.${name}`].editorAfter) { judge(`3.${name}.editorKept`, false, {}); break; }
    }
    const ex = await centre('.ce-topbar [data-top="exit"]');
    if (ex) {
        await page.evaluate(() => { window.__febHit = []; });
        await page.mouse.move(ex[0], ex[1], { steps: 4 });
        await page.mouse.click(ex[0], ex[1]);
        await sleep(1200);
        const asked = await page.evaluate(() => !!document.querySelector('.ce-exit-ask') && document.querySelector('.ce-exit-ask').getClientRects().length > 0);
        const closed = !(await editorOpen());
        judge('4.exit', (await page.evaluate(() => window.__febHit[0])) === 'exit' && (closed || asked), { closed, asked, hit: await page.evaluate(() => window.__febHit.slice()) });
    } else judge('4.exit', false, { why: 'Exit not shown' });
} catch (e) {
    res.error = String(e && e.message || e).slice(0, 200);
    fails.push('error');
} finally {
    await browser.close();
}
res.ok = fails.length === 0;
res.fails = fails;
mkdirSync(dirname(outPath), { recursive: true });
// non-ASCII as \u escapes: the pages' texts in pl and ru may be committed as evidence (B18: no such letters outside locales/)
writeFileSync(outPath, JSON.stringify(res, null, 1).replace(/[\u0080-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`));
console.log(JSON.stringify({ ok: res.ok, site, fails, blocked: res.blocked.length, steps: Object.fromEntries(Object.entries(res.steps).map(([k, v]) => [k, v.ok])) }));
process.exit(res.ok ? 0 : 1);
