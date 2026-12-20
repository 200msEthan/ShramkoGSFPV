// Lane m87-fit, point 3 (the owner's message 87: "walls are being built, step 3 of 3 hangs 2 minutes"): for a scan
// without published walls, time every step of the walls build in a fresh browser profile (the progress line's step
// changes and the build's own clock, hook walls.lastBake.ms), then load the same scan again in the same profile and
// check that the walls come from the browser's store (source 'cache', no second build, the same sha256).
//   node tools/bench/scripts/m87-fit-walls-time.mjs http://localhost:7901/en <out.json> <id>[,<id>...]
// Headless and drawn (the build needs WebGPU): wrap it in the GPU lock. Reads only; presses nothing that sends or saves.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { pickBrowser } from '../src/chrome.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [base, outFile, idsArg] = process.argv.slice(2);
if (!base || !outFile || !idsArg) { console.error('usage: m87-fit-walls-time.mjs <base with /en> <out.json> <ids>'); process.exit(2); }
const BUILD_MAX_MS = Number(process.env.BUILD_MAX_MS || 900_000);
const pick = pickBrowser({ expected: chromium.executablePath() });
const browser = await chromium.launch({ ...pick.launch, headless: true });
// in-page code as plain functions (the page's CSP forbids strings to eval)
const READ = () => {
    const g = window.__gsfpv || {};
    const w = g.walls;
    return {
        status: g.status,
        walls: w ? { state: w.state, source: w.source, voxelM: w.voxelM, sha: w.sha, bakes: w.bakes, storing: w.storing, progress: w.progress, line: w.line, cacheKind: w.cacheKind, cacheMiss: w.cacheMiss } : null
    };
};
const BAKE = () => {
    const w = window.__gsfpv && window.__gsfpv.walls;
    return w ? JSON.parse(JSON.stringify({ lastBake: w.lastBake, lastStore: w.lastStore })) : null;
};
const url = (id, extra) => `${base}/fly/?scene=${id}&nowarn=1&set.input.howToFly=false${extra}`;
const ready = async (page) => {
    await page.waitForFunction(() => ['ready', 'error'].includes(window.__gsfpv && window.__gsfpv.status), null, { timeout: 300000 });
    await page.waitForFunction(() => { const w = window.__gsfpv && window.__gsfpv.walls; return w && w.state !== 'checking'; }, null, { timeout: 60000 }).catch(() => 0);
};
const out = [];
let failed = 0;
for (const id of idsArg.split(',')) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    const r = { id, errors: [], steps: [], lines: [] };
    page.on('pageerror', (e) => r.errors.push(String(e.message).slice(0, 160)));
    try {
        // first load: a fresh profile, the build starts by itself (?bake=1, the path the course takes through walls.build)
        const t0 = Date.now();
        await page.goto(url(id, '&bake=1'), { waitUntil: 'load', timeout: 120000 });
        await ready(page);
        r.readyS = (Date.now() - t0) / 1000;
        let s = await page.evaluate(READ);
        let tb = null;
        let lastStep = null;
        while (Date.now() - t0 < BUILD_MAX_MS) {
            s = await page.evaluate(READ);
            const w = s.walls;
            if (w?.state === 'baking' && tb === null) tb = Date.now();
            const p = w?.progress;
            if (p) {
                const at = (Date.now() - (tb ?? t0)) / 1000;
                const m = /Step (\d+) of (\d+)/.exec(p);
                const step = m ? `${m[1]}/${m[2]}` : p.slice(0, 40);
                const name = p.replace(/^[^:]+: /, '').replace(/, \d+:\d\d on this step.*$/, '').replace(/\. Step.*$/, '');
                const key = `${name} ${step}`;
                if (key !== lastStep) { r.steps.push({ at, step, name }); lastStep = key; }
                if (r.lines.length === 0 || r.lines[r.lines.length - 1].text !== p) r.lines.push({ at, text: p });
            }
            if (w && tb !== null && !['baking', 'checking'].includes(w.state) && !w.storing) break;
            await page.waitForTimeout(500);
        }
        r.buildWallS = tb === null ? null : (Date.now() - tb) / 1000;
        r.first = s.walls;
        const b = await page.evaluate(BAKE);
        r.bake = b?.lastBake ? { where: b.lastBake.where, tried: b.lastBake.tried, level: b.lastBake.level, voxelM: b.lastBake.voxelM, gaussians: b.lastBake.gaussians, solidVoxels: b.lastBake.solidVoxels, ms: b.lastBake.ms, binBytes: b.lastBake.binBytes, sha: b.lastBake.collisionSha256 } : null;
        // the store key is a 64-hex hash: only its head is kept (CI's secret scanner flags 64-character values named key)
        r.store = b?.lastStore ? { ...b.lastStore, key: typeof b.lastStore.key === 'string' ? `${b.lastStore.key.slice(0, 16)}...` : b.lastStore.key } : null;
        r.lines = r.lines.filter((l, i, a) => i === 0 || i === a.length - 1 || l.text.split('.')[0] !== a[i - 1].text.split('.')[0] || i % 10 === 0).slice(0, 40);
        // second load, same profile, no ?bake=1: the walls must come from the store at once
        const t1 = Date.now();
        await page.goto(url(id, ''), { waitUntil: 'load', timeout: 120000 });
        await ready(page);
        await page.waitForTimeout(3000);
        r.second = (await page.evaluate(READ)).walls;
        r.secondS = (Date.now() - t1) / 1000;
    } catch (e) { r.fail = String(e).slice(0, 200); }
    r.pass = !!r.bake && r.first?.source === 'bake' && r.second?.source === 'cache' && r.second?.bakes === 0 && r.second?.sha === r.first?.sha && !!r.first?.sha;
    if (!r.pass) failed++;
    out.push(r);
    await ctx.close();
}
await browser.close();
writeFileSync(outFile, JSON.stringify(out, null, 1));
for (const r of out) console.log(JSON.stringify({ id: r.id, pass: r.pass, readyS: r.readyS, buildWallS: r.buildWallS, steps: r.steps.map((x) => `${x.at.toFixed(1)}s ${x.step} ${x.name}`), bake: r.bake && { where: r.bake.where, tried: r.bake.tried, level: r.bake.level, voxelM: r.bake.voxelM, g: r.bake.gaussians, ms: r.bake.ms }, store: r.store && { ms: r.store.ms, error: r.store.error }, second: r.second && { source: r.second.source, bakes: r.second.bakes, sameSha: r.second.sha === r.first?.sha }, secondS: r.secondS, errors: r.errors.length, fail: r.fail }));
process.exit(failed ? 1 : 0);
