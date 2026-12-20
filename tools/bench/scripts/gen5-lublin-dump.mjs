// Lane gen5-lublin S1: what the page asks and lays in step 9 of gen4-accept-probe.mjs (Lublin, the dialog's defaults, Build),
// the same mouse path, read-only (nothing is saved or sent: the course lives only in the probe's tab). Prints one JSON:
// the request (seed, level, anchor), the session's spawn, transform and drone place at the ask, the plan's stats, the gate
// positions. Render off. Usage: node tools/bench/scripts/gen5-lublin-dump.mjs <base with /en> <out.json> [scene 2f1ddf5f]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { pickBrowser } from '../src/chrome.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [base, outFile, scene = '2f1ddf5f'] = process.argv.slice(2);
if (!base || !outFile) { console.error('usage: gen5-lublin-dump.mjs <base with /en> <out.json> [scene]'); process.exit(2); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ ...pickBrowser({ expected: chromium.executablePath() }).launch, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1.25 });
const page = await ctx.newPage();
await page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (m, ...rest) {
        try { if (m && m.t === 'generate') { const d = m.density; window.__genMsg = { ...m, nodes: m.nodes && m.nodes.length, leaf: m.leaf && m.leaf.length, density: d ? { version: d.version, x0: d.x0, z0: d.z0, cell: d.cell, nx: d.nx, nz: d.nz, median: d.median, splats: d.splats, massN: d.mass.length } : null }; } } catch { /* the probe's own note only */ }
        return post.call(this, m, ...rest);
    };
});
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 160)));
const STATE = () => {
    const g = window.__gsfpv || {};
    const s = g.session, c = g.course;
    let poses = [];
    try { poses = c && c.gatePoses ? c.gatePoses() : []; } catch { poses = []; }
    const sim = s && s.runner && s.runner.sim ? Array.from(s.runner.sim.s).slice(0, 3) : null;
    return {
        spawn: s && s.spawn ? Array.from(s.spawn) : null, transform: s ? s.transform : null, sim,
        craftR: s && s.params ? s.params.boundRadius : null,
        grid: s && s.collision ? { flip: s.collision.flipXY, min: [s.collision.gridMinX, s.collision.gridMinY, s.collision.gridMinZ], res: s.collision.voxelResolution, n: [s.collision.numVoxelsX, s.collision.numVoxelsY, s.collision.numVoxelsZ], nodes: s.collision.nodes.length, leaf: s.collision.leafData.length } : null,
        walls: g.walls ? JSON.parse(JSON.stringify(g.walls)) : null,
        density: c && c.density ? JSON.parse(JSON.stringify(c.density())) : null,
        track: c && c.shareTrack ? JSON.parse(JSON.stringify(c.shareTrack())) : null,
        gates: c ? c.gates : 0, drawn: c ? c.drawn : 0, request: c ? c.request ?? null : null, plan: c ? c.plan ?? null : null,
        poses: poses.map((p) => p.pos.map((v) => Math.round(v * 100) / 100))
    };
};
const out = { base, scene, errors };
try {
    await page.goto(`${base}/fly/?scene=${scene}&nowarn=1&set.input.howToFly=false&set.input.play=easy&render=off`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => ['ready', 'error'].includes(window.__gsfpv && window.__gsfpv.status), null, { timeout: 300000 });
    const kb = await page.waitForSelector('.screen.radio [data-action=radio-keyboard]', { timeout: 6000 }).then(() => true, () => false);
    if (kb) await page.locator('[data-action=radio-keyboard]').click();
    await page.waitForFunction(() => !document.querySelector('.screen.radio'), null, { timeout: 15000 }).catch(() => 0);
    await page.waitForFunction(() => !!(window.__gsfpv && window.__gsfpv.session && window.__gsfpv.session.baseCollision), null, { timeout: 180000 }).catch(() => 0);
    await sleep(1000);
    out.loaded = await page.evaluate(STATE);
    out.wallHash = await page.evaluate(() => { const c = window.__gsfpv.session.collision; const h = (a) => { const u = new Uint32Array(a.buffer, a.byteOffset, a.byteLength >> 2); let x = 2166136261; for (let i = 0; i < u.length; i++) { x = Math.imul(x ^ u[i], 16777619) >>> 0; } return x.toString(16) + ':' + u.length; }; return { nodes: h(c.nodes), leaf: h(c.leafData), ctor: c.constructor.name }; });
    console.log(JSON.stringify({ wallHash: out.wallHash }));
    await page.mouse.click(768, 438);
    await sleep(500);
    await page.keyboard.press('Escape');
    await page.waitForSelector('.pause-menu', { timeout: 8000 });
    await page.locator('.pause-menu [data-action="pause.course"]').first().click();
    await page.waitForSelector('[data-testid=gen-dialog]', { timeout: 4000 });
    await sleep(300);
    out.atAsk = await page.evaluate(STATE);
    await page.locator('[data-testid=gen-dialog] [data-action="gen-build"]').first().click();
    const t0 = Date.now();
    for (;;) { const s = await page.evaluate(STATE); if ((s.gates > 0 && s.drawn > 0) || Date.now() - t0 > 240000) { out.built = { ...s, ms: Date.now() - t0, msg: await page.evaluate(() => window.__genMsg || null) }; break; } await sleep(250); }
} catch (e) { out.fail = String(e).slice(0, 300); }
writeFileSync(outFile, JSON.stringify(out, null, 1));
const b = out.built || {};
console.log(JSON.stringify({ fail: out.fail ?? null, ms: b.ms, msg: b.msg, density: b.density, gen: b.track && b.track.generator, request: b.request, spawn: b.spawn, transform: b.transform, simAtAsk: out.atAsk && out.atAsk.sim, stats: b.plan && b.plan.stats, y: (b.poses || []).map((p) => p[1]) }));
await browser.close();
process.exit(out.fail ? 1 : 0);
