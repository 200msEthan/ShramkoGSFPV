// v1516-verify S1: proves a local release dist IS what the live site serves. For each page (the landing, the
// simulator in two locales, the admin page) it fetches the live HTML by its public URL (no login), takes every script
// and style sheet the page names from this site (src=, href=, modulepreload), fetches each and compares its sha256 with
// the same path in the dist; the HTML pages themselves are compared too. Read-only: GET only.
//   node tools/bench/scripts/v1516-dist-sha.mjs <dist> <https site> <out.json>
// Prints one JSON verdict, exits 1 when a file differs or is missing.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [DIST, SITE, OUT] = process.argv.slice(2);
if (!DIST || !SITE || !OUT) { console.error('usage: v1516-dist-sha.mjs <dist> <https site> <out.json>'); process.exit(2); }
const base = SITE.replace(/\/$/, '');
// /fly/ answers 302 to /en/fly/ (not a file). The landing (/en/, Next export) is only compared with LANDING=1: its
// chunk names and contents come from each Next build, not from the simulator, and differ between builds.
const PAGES = ['/en/fly/', '/es/fly/', '/admin/', ...(process.env.LANDING ? ['/en/'] : [])];
const sha = (b) => createHash('sha256').update(b).digest('hex');
const distFile = (p) => { const f = join(DIST, decodeURIComponent(p)); return existsSync(f) && !f.endsWith('/') ? f : join(f, 'index.html'); };
const files = {};
const pages = {};
async function get(path) {
    const r = await fetch(base + path, { headers: { 'Accept-Encoding': 'identity', 'Cache-Control': 'no-cache' } });
    return { status: r.status, body: Buffer.from(await r.arrayBuffer()) };
}
function compare(path, live) {
    const f = distFile(path);
    const local = existsSync(f) ? sha(readFileSync(f)) : null;
    const l = sha(live.body);
    return { status: live.status, live: l, local, same: local === l };
}
for (const p of PAGES) {
    const page = await get(p);
    pages[p] = compare(p.endsWith('/') ? `${p}index.html` : p, page);
    const html = page.body.toString('utf8');
    const refs = new Set();
    for (const m of html.matchAll(/(?:src|href)=["']([^"'#?]+\.(?:js|mjs|css))(?:\?[^"']*)?["']/g)) {
        let u = m[1];
        if (/^https?:/.test(u)) { if (!u.startsWith(base)) continue; u = u.slice(base.length); }
        if (!u.startsWith('/')) u = new URL(u, base + p).pathname;
        refs.add(u);
    }
    pages[p].assets = [...refs];
    for (const u of refs) if (!files[u]) files[u] = compare(u, await get(u));
}
// every file of the simulator's and the admin's bundle (also the lazy chunks no page names): the same path on the site
for (const n of readdirSync(join(DIST, 'fly', 'assets'))) {
    if (!/\.(js|mjs|css|wasm)$/.test(n)) continue;
    const u = `/fly/assets/${n}`;
    if (!files[u]) files[u] = compare(u, await get(u));
}
const bad = [...Object.entries(pages), ...Object.entries(files)].filter(([, v]) => !v.same).map(([k]) => k);
const assets = Object.keys(files).length;
const pass = bad.length === 0 && assets >= PAGES.length;
writeFileSync(OUT, JSON.stringify({ probe: 'v1516-dist-sha', site: base, dist: DIST, date: new Date().toISOString(), pass, assets, differ: bad, pages, files }, null, 2));
console.log(JSON.stringify({ pass, pages: Object.fromEntries(Object.entries(pages).map(([k, v]) => [k, v.same])), assets, differ: bad }));
process.exit(pass ? 0 : 1);
