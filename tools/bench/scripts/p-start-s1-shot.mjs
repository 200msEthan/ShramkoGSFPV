// Lane p-start S1: one drawn run of 2f1ddf5f (Lublin). Opens the scan in the page (nothing saved or sent), reads the start
// the page placed (session.spawn) and where the craft is, presses key R (the reset to the start; the setting
// respawn.target stays at its default 'rewind') and reads the craft again, then looks at the start from straight above
// (the camera H m over the start, so the start is the middle of the picture: a red ring marks it) and saves one picture.
// Usage: node p-start-s1-shot.mjs <base with the locale> <out.json> <shot.png> [H metres, default 45]
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { pickHarnessBrowser } from './visual-browser.mjs';
const ROOT = fileURLToPath(new URL('../../../', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
const require = createRequire(ROOT + '/tools/bench/package.json');
const { chromium } = require('playwright');
const [base = 'http://localhost:8200/en', outFile = 'p-start-s1-shot.json', shot = 'p-start-s1.png', hArg = '45'] = process.argv.slice(2);
const H = Number(hArg);
const pick = pickHarnessBrowser({ expected: chromium.executablePath() }, true);
const browser = await chromium.launch({ ...pick.launch, headless: true });
const out = { what: 'p-start S1: the start of 2f1ddf5f from above and what key R does', base, H };
const ctx = await browser.newContext({ viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1.25 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
const read = () => page.evaluate(() => {
    const s = window.__gsfpv.session, st = s.runner.sim.s, sp = s.spawn, col = s.collision;
    const g = (x, y, z) => { const h = col ? col.queryRay(x, y, z, 0, -1, 0, 1000) : null; return h ? Math.round((y - h.y) * 100) / 100 : null; };
    const r = (a) => a.map((n) => Math.round(n * 100) / 100);
    return { spawn: r(sp.slice(0, 4)), craft: r([st[0], st[1], st[2]]), spawnOverGround: g(sp[0], sp[1], sp[2]), target: window.__gsfpv.prefs?.get?.('respawn.target') ?? null, tick: s.runner.sim.tick };
});
try {
    await page.goto(`${base}/fly/?scene=2f1ddf5f&nowarn=1&set.input.howToFly=false`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__gsfpv?.status === 'ready' && !!window.__gsfpv.session?.runner, null, { timeout: 240000 });
    out.loaded = await read();
    await page.mouse.click(768, 365);
    await page.waitForTimeout(1500);
    out.afterClick = await read();
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(1500);
    out.afterR = await read();
    out.rAtSpawn = Math.hypot(out.afterR.craft[0] - out.afterR.spawn[0], out.afterR.craft[2] - out.afterR.spawn[2]) < 0.5;
    await page.evaluate((H) => {
        const s = window.__gsfpv.session, sp = s.spawn;
        s.cameraOverride = true;
        s.renderer.setCameraLookAt(sp[0], sp[1] + H, sp[2] + 0.01, sp[0], sp[1], sp[2]);
        const c = s.renderer.app.graphicsDevice.canvas.getBoundingClientRect();
        const ring = document.createElement('div');
        ring.style.cssText = `position:fixed;z-index:99999;pointer-events:none;width:28px;height:28px;border:4px solid #f00;border-radius:50%;left:${c.left + c.width / 2 - 18}px;top:${c.top + c.height / 2 - 18}px`;
        document.body.append(ring);
    }, H);
    await page.waitForTimeout(12000);
    await page.screenshot({ path: shot });
    out.shot = shot;
} catch (e) {
    out.threw = String(e?.message ?? e).slice(0, 300);
}
out.errors = errors;
await browser.close();
writeFileSync(outFile, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out));
