// Lane gen5-lublin S1: the page's own course worker bundle (dist/fly/assets/worker-*.js, a classic worker) run in Node with
// the 'generate' message the page sends on Lublin (gen5-lublin-dump.mjs captured it): does the bundle lay what the page
// lays (the browser) or what the source lays in Node (gen5-lublin-repro.ts)?
// Usage (from tools/bench): npx tsx scripts/gen5-lublin-bundle.ts <worker.js> [seed]
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInThisContext } from 'node:vm';
import { gunzipSync } from 'node:zlib';
import { openVoxelCollision } from '@gsfpv/collision';
import type { VoxelMetadata } from '@gsfpv/collision';
import { compileParams } from '@gsfpv/sim-core';
import { REPO } from '../src/evidence';
import { forbidMap } from '../src/forbid-map';
import { DEFAULT_TEMP } from '../src/gen-quality-core';

const [file, seedArg] = process.argv.slice(2);
const seed = Number(seedArg ?? 2089677063);
const dir = 'U:/Temp/gsfpv-train3/walls/release/2f1ddf5f/v1';
const meta = JSON.parse(readFileSync(join(dir, 'scene.voxel.json'), 'utf8')) as VoxelMetadata;
let bin: Uint8Array = readFileSync(join(dir, 'scene.voxel.bin'));
if (bin[0] === 0x1f && bin[1] === 0x8b) bin = gunzipSync(bin);
const walls = openVoxelCollision(meta, bin) as unknown as { nodes: Uint32Array; leafData: Uint32Array; gridMinX: number; gridMinY: number; gridMinZ: number; voxelResolution: number; numVoxelsX: number; numVoxelsY: number; numVoxelsZ: number; leafSize: number; treeDepth: number; flipXY: boolean };
const map = await forbidMap('2f1ddf5f', join(DEFAULT_TEMP, 'cache'), walls as never);
const preset = JSON.parse(readFileSync(join(REPO, 'packages/sim-core/presets/pavo20pro-3s.json'), 'utf8'));
const craftR = compileParams(preset).boundRadius;
const g = globalThis as unknown as { self: { onmessage: ((e: { data: unknown }) => void) | null; postMessage: (m: unknown) => void } };
let done = false;
g.self = {
    onmessage: null,
    postMessage: (m) => {
        const x = m as { t: string; track?: { generator: unknown; gates: { pos: number[] }[] } | null; plan?: { stats?: unknown }; ms?: number; message?: string };
        if (x.t === 'progress') return;
        console.log(JSON.stringify({ t: x.t, ms: x.ms, gen: x.track?.generator, stats: x.plan?.stats, y: x.track?.gates.map((q) => Math.round(q.pos[1] * 100) / 100), message: x.message }));
        done = true;
    }
};
if (file!.endsWith('.ts')) await import(pathToFileURL(file!).href);
else runInThisContext(readFileSync(file!, 'utf8'), { filename: file });
const w = walls;
g.self.onmessage!({
    data: {
        t: 'generate', job: 1,
        grid: { flip: w.flipXY, min: [w.gridMinX, w.gridMinY, w.gridMinZ], res: w.voxelResolution, n: [w.numVoxelsX, w.numVoxelsY, w.numVoxelsZ], leafSize: w.leafSize, treeDepth: w.treeDepth },
        nodes: w.nodes.slice(), leaf: w.leafData.slice(),
        spawn: [92.35175715228416, 13.699999999999804, -104.01167314925216], seed, scene: { id: '2f1ddf5f', version: 1 },
        transform: [1, 0, 0, 0], created: '2026-12-20T09:59:05.290Z', elements: true, craftRadiusM: craftR,
        request: { seed, level: 'beginner', spread: 'compact', anyQuality: false, generation: 4, anchor: [92, 14, -104], forbid: 'mass' },
        density: map.density
    }
});
if (!done) console.log('no answer');
