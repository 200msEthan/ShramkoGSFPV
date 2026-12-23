// Lane p-start-server: the server's point lookup in the published walls (apps/api/starts.py VoxelWalls) gives the same
// answer as the vendored VoxelCollision (packages/collision/src/vendor/voxel-collision.ts) on real walls.
// Run (tsx, for the .ts import):  npx tsx tools/bench/scripts/p-start-server-walls.mjs <walls release folder> [points]
// For every scan folder <id>/v<N> it draws points in the grid (half of them next to a solid voxel), asks VoxelCollision
// (isVoxelSolid at the point's voxel, the grid box for "outside", x and y negated for format 1.0) and starts.VoxelWalls
// (python), and prints one JSON verdict; exit 1 on any difference or when no solid point was drawn.
import { readFileSync, readdirSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { VoxelCollision } from '../../../packages/collision/src/vendor/voxel-collision.ts';

const root = resolve(process.argv[2] ?? 'U:/Temp/gsfpv-train3/walls/release');
const per = Number(process.argv[3] ?? 4000);
let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

const cases = [];
const summary = [];
for (const id of readdirSync(root)) {
  if (!/^[0-9a-f]{6,32}$/.test(id)) continue;
  for (const vd of readdirSync(join(root, id))) {
    const dir = join(root, id, vd);
    if (!/^v\d+$/.test(vd) || !existsSync(join(dir, 'scene.voxel.json'))) continue;
    const meta = JSON.parse(readFileSync(join(dir, 'scene.voxel.json'), 'utf8'));
    const buf = readFileSync(join(dir, 'scene.voxel.bin'));
    const view = new Uint32Array(buf.buffer, buf.byteOffset, buf.byteLength >> 2);
    const col = new VoxelCollision(meta, view.slice(0, meta.nodeCount), view.slice(meta.nodeCount, meta.nodeCount + meta.leafDataCount));
    const flip = !meta.version || parseFloat(meta.version) < 1.1;
    const lo = meta.gridBounds.min, hi = meta.gridBounds.max, res = meta.voxelResolution;
    const n = [0, 1, 2].map((i) => Math.round((hi[i] - lo[i]) / res));
    const answer = (p) => {
      const q = flip ? [-p[0], -p[1], p[2]] : p;
      const ix = [0, 1, 2].map((i) => Math.floor((q[i] - lo[i]) / res));
      if (ix.some((v, i) => v < 0 || v >= n[i])) return 'outside';
      return col.isVoxelSolid(ix[0], ix[1], ix[2]) ? 'wall' : 'ok';
    };
    let solid = 0;
    for (let k = 0; k < per; k++) {
      // a point anywhere in (a little beyond) the grid; every second one walks a ray down to the first solid voxel
      const q = [0, 1, 2].map((i) => lo[i] - res + rnd() * (hi[i] - lo[i] + 2 * res));
      let p = flip ? [-q[0], -q[1], q[2]] : q;
      if (k % 2) {
        for (let y = p[1]; y > lo[1] - 2; y -= res / 2) {
          const t = [p[0], y, p[2]];
          if (answer(t) === 'wall') { p = [t[0] + (rnd() - 0.5) * res, t[1] + (rnd() - 0.5) * res, t[2]]; break; }
        }
      }
      const a = answer(p);
      if (a === 'wall') solid++;
      cases.push({ scene: id, v: Number(vd.slice(1)), p, ts: a });
    }
    summary.push({ scene: id, v: vd, flip, solid });
  }
}
const tmp = mkdtempSync(join(tmpdir(), 'pss-walls-'));
writeFileSync(join(tmp, 'cases.json'), JSON.stringify(cases));
const py = `
import json, sys
sys.path.insert(0, sys.argv[1])
import starts
w = starts.VoxelWalls(lambda: sys.argv[2])
cases = json.load(open(sys.argv[3]))
bad = [c for c in cases if w(c["scene"], c["v"], c["p"]) != c["ts"]]
print(json.dumps({"n": len(cases), "bad": bad[:5], "nbad": len(bad)}))
`;
const r = spawnSync('python', ['-X', 'utf8', '-c', py, resolve('apps/api'), root, join(tmp, 'cases.json')], { encoding: 'utf8' });
rmSync(tmp, { recursive: true, force: true });
let out;
try { out = JSON.parse(r.stdout.trim().split('\n').pop()); } catch { out = { error: r.stderr.slice(-800) }; }
const solidAll = summary.reduce((s, x) => s + x.solid, 0);
const pass = out.nbad === 0 && solidAll > 0;
console.log(JSON.stringify({ check: 'p-start-server-walls', pass, points: cases.length, solid: solidAll, scans: summary, python: out }));
process.exit(pass ? 0 : 1);
