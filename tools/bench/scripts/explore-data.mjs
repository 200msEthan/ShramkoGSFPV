// Lane m93-paths: a copy of the live data the path walker walks on, read by GET only: the catalogue and every saved course of
// every catalogue scene, laid out as the API's DATA_DIR (apps/api/tracks.py: tracks/<scene>/<id>/v<n>.json; the API rebuilds the
// index and the meta itself). Usage: node tools/bench/scripts/explore-data.mjs <DATA_DIR> [origin]. Refuses a folder that holds
// anything but a copy of its own (the marker file), so it never writes over other data.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [dir, origin = 'https://gsfpv.flyreelstudio.eu'] = process.argv.slice(2);
if (!dir) {
    console.error('usage: explore-data.mjs <DATA_DIR> [origin]');
    process.exit(2);
}
const MARK = 'explore-data.json';
if (existsSync(dir) && readdirSync(dir).length > 0 && !existsSync(join(dir, MARK))) {
    console.error(`${dir} holds something else (no ${MARK}): nothing written`);
    process.exit(2);
}
const get = async (path) => {
    const r = await fetch(origin + path);
    if (!r.ok) throw new Error(`GET ${path}: ${r.status}`);
    return r.json();
};
mkdirSync(dir, { recursive: true });
const catalog = await get('/api/catalog');
writeFileSync(join(dir, 'catalog.json'), JSON.stringify(catalog));
const courses = (await Promise.all(catalog.scenes.map(async (s) => {
    const first = await get(`/api/tracks?scene=${s.id}`);
    const rows = [...first.tracks];
    for (let p = 2; p <= (first.pages ?? 1); p++) rows.push(...(await get(`/api/tracks?scene=${s.id}&page=${p}`)).tracks);
    return Promise.all(rows.map(async (r) => {
        const at = join(dir, 'tracks', s.id, r.id);
        mkdirSync(at, { recursive: true });
        for (let n = 1; n <= r.version; n++) {
            const t = await get(`/api/tracks/${r.id}/v${n}`).catch(() => null); // a deleted version
            if (t) writeFileSync(join(at, `v${n}.json`), JSON.stringify(t));
        }
        return { scene: s.id, id: r.id, version: r.version, gates: r.gates };
    }));
}))).flat();
writeFileSync(join(dir, MARK), JSON.stringify({ origin, at: new Date().toISOString(), scenes: catalog.scenes.map((s) => s.id), courses }, null, 1));
console.log(JSON.stringify({ dir, scenes: catalog.scenes.length, courses: courses.length }));
