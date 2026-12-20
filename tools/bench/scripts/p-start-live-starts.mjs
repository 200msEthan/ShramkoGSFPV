// Lane p-start S4: the live check of decision 1 ("the scan's start stands in the well scanned part"), read only, over every
// scan of the catalogue (the scans-open list, p-start-table.mjs CATALOGUE). Each scan is opened in the page (headless Chrome
// through tools/bench/src/chrome.mjs, 1536 x 730 at scale 1.25, ?render=off, nothing pressed); the start the page placed
// (session.spawn, the Scene size transform undone) is compared with the start Node places for the scan with its splat mass
// map read (p-start-table.mjs --good: placeStart, then goodStart), and the rank of that start's tile is read.
// PASS per scan: a scan without walls (placeStart does not run) or without a map (a compressed PLY: the start stays as it
// was); otherwise the page's start is Node's within 1 m and its rank >= FORBID_SHARE (the course generator's rule).
// Read only: every non-GET request to /api/ and the usage counter /api/e are aborted in the browser and listed; Node reads
// the scans' public CDN files only (GET), cached under U:/Temp/gsfpv-train4/p-start/cache.
// Usage: cd tools/bench && npx tsx scripts/p-start-live-starts.mjs <address with /en> <out.json> [--scenes a,b]
// Prints one JSON verdict; exits 1 when a scan fails.
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pickBrowser } from '../src/chrome.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
const require = createRequire(ROOT + '/tools/bench/package.json');
const { chromium } = require('playwright');
const [base0, outPath] = process.argv.slice(2);
if (!base0 || !outPath) { console.error('usage: p-start-live-starts.mjs <address /en> <out.json> [--scenes a,b]'); process.exit(2); }
const base = base0.replace(/\/$/, '');
const at = process.argv.indexOf('--scenes');
// the table tool places the start as the page does once the map is read when its argv holds --good
process.argv.push('--good');
const { CATALOGUE, startRow } = await import('./p-start-table.mjs');
const { FORBID_SHARE } = await import('@gsfpv/tracks');
const SCANS = at > 0 ? process.argv[at + 1].split(',') : CATALOGUE;
const r2 = (n) => (typeof n === 'number' ? Math.round(n * 100) / 100 : n);

const pick = pickBrowser({ expected: chromium.executablePath() });
const browser = await chromium.launch({ ...pick.launch, headless: true });
const res = { probe: 'p-start-live-starts', address: base, at: new Date().toISOString(), forbidShare: FORBID_SHARE, rows: [], sent: [] };
for (const id of SCANS) {
    const row = { scene: id };
    const ctx = await browser.newContext({ viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1.25 });
    await ctx.route((u) => u.pathname.startsWith('/api/'), (r) => {
        const q = r.request();
        if (q.method() !== 'GET' || /\/api\/e$/.test(new URL(q.url()).pathname)) { res.sent.push(`${q.method()} ${q.url().slice(0, 100)} (aborted)`); return r.abort(); }
        return r.continue();
    });
    const page = await ctx.newPage();
    try {
        await page.goto(`${base}/fly/?scene=${id}&nowarn=1&render=off`, { waitUntil: 'load', timeout: 120000 });
        await page.waitForFunction(() => ['ready', 'error'].includes(window.__gsfpv?.status) && (window.__gsfpv.status === 'error' || !!window.__gsfpv.session?.runner), null, { timeout: 240000 });
        await page.waitForFunction(() => { const w = window.__gsfpv.walls; return !w || w.state !== 'checking'; }, null, { timeout: 60000 }).catch(() => 0);
        row.page = await page.evaluate(() => {
            const g = window.__gsfpv, s = g.session;
            if (g.status !== 'ready' || !s) return { status: g.status };
            const tr = s.transform ?? { s: 1, t: [0, 0, 0] };
            const sp = s.spawn;
            return { status: g.status, walls: !!s.collision, spawnFrom: s.spawnFrom ?? null, start: [0, 1, 2].map((k) => (sp[k] - tr.t[k]) / tr.s) };
        });
    } catch (e) {
        row.threw = String(e?.message ?? e).slice(0, 200);
    }
    await ctx.close();
    let node = null;
    try { node = await startRow(id); } catch (e) { row.nodeError = String(e?.message ?? e).slice(0, 200); }
    row.node = node && { walls: node.walls, from: node.from, start: node.start ?? null, rank: node.rank ?? null, movedByMapM: node.movedByMapM ?? null };
    const p = row.page;
    if (p && p.status === 'ready' && !p.walls) row.verdict = 'no walls';
    else if (p && p.status === 'ready' && node && node.start && (node.rank === null || node.rank === undefined)) row.verdict = 'no map';
    else if (p && p.status === 'ready' && node && node.start) {
        const d = Math.hypot(p.start[0] - node.start[0], p.start[2] - node.start[2]);
        row.metres = r2(d);
        row.verdict = d < 1 && Math.abs(p.start[1] - node.start[1]) < 1 && node.rank >= FORBID_SHARE ? 'good' : d >= 1 ? 'not the good start' : 'poor tile';
    } else row.verdict = node && node.walls === 'none' && p?.status === 'error' ? 'does not open (no walls)' : 'not read';
    row.pass = ['no walls', 'no map', 'good'].includes(row.verdict) || (row.verdict === 'does not open (no walls)');
    if (p?.start) p.start = p.start.map(r2);
    res.rows.push(row);
    console.error(JSON.stringify({ scene: id, verdict: row.verdict, rank: row.node?.rank ?? null, metres: row.metres ?? null }));
}
await browser.close();
res.fails = res.rows.filter((r) => !r.pass).map((r) => r.scene);
res.pass = res.fails.length === 0;
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(res, null, 1));
console.log(JSON.stringify({ address: base, pass: res.pass, fails: res.fails, rows: res.rows.map((r) => `${r.scene}:${r.verdict}`) }));
process.exit(res.pass ? 0 : 1);
