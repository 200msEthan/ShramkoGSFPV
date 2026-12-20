// Lane gen5-lublin S1: the live check gen4-generate-dialog step 9 without a browser. The dialog's Build on Lublin (2f1ddf5f)
// at the session spawn: Beginner, Here (spread compact), the anchor in whole metres, the generator's mass map, generation
// ROUTE_GENERATION (apps/fly/src/course/course.ts generate, the same request gen-quality.ts builds); the plan's stats per seed.
// Usage (from tools/bench): npx tsx scripts/gen5-lublin-repro.ts [--src <packages/tracks/src/index.ts of another tree>]
//   [--seeds 12] [--level beginner] [--no-map] [--generation 3|4]
// Prints one JSON line per seed and a last line {bad, seeds}: bad = seeds with underGround > 0 or nearGroundShare > 0.2.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { openVoxelCollision } from '@gsfpv/collision';
import type { VoxelMetadata } from '@gsfpv/collision';
import { compileParams } from '@gsfpv/sim-core';
import * as head from '@gsfpv/tracks';
import { REPO } from '../src/evidence';
import { forbidMap } from '../src/forbid-map';
import { askedPlace, DEFAULT_TEMP } from '../src/gen-quality-core';

const arg = (n: string): string | null => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] ?? null : null; };
const SCAN = '2f1ddf5f';
const BAKED = 'U:/Temp/gsfpv-train3/walls/release';
const src = arg('--src');
const mod = (src ? await import(pathToFileURL(src).href) : head) as typeof head;
const dir = join(BAKED, SCAN);
const v = Math.max(...readdirSync(dir).map((d) => Number(/^v(\d+)$/.exec(d)?.[1] ?? 0)));
const meta = JSON.parse(readFileSync(join(dir, `v${v}`, 'scene.voxel.json'), 'utf8')) as VoxelMetadata;
let bin: Uint8Array = readFileSync(join(dir, `v${v}`, 'scene.voxel.bin'));
if (bin[0] === 0x1f && bin[1] === 0x8b) bin = gunzipSync(bin);
const walls = openVoxelCollision(meta, bin);
const set = JSON.parse(readFileSync(join(REPO, 'tools/bench/gen-quality/set.json'), 'utf8')) as { scans: Record<string, { spawn: { pos: number[] } }> };
const spawn = set.scans[SCAN]!.spawn.pos as [number, number, number];
const preset = JSON.parse(readFileSync(join(REPO, 'packages/sim-core/presets/pavo20pro-3s.json'), 'utf8'));
const craftR = compileParams(preset).boundRadius;
{ const h = (a: ArrayBufferView): string => { const u = new Uint32Array(a.buffer, a.byteOffset, a.byteLength >> 2); let x = 2166136261; for (let i = 0; i < u.length; i++) x = Math.imul(x ^ u[i]!, 16777619) >>> 0; return x.toString(16) + ':' + u.length; }; const w = walls as unknown as { nodes: Uint32Array; leafData: Uint32Array }; console.log(JSON.stringify({ wallHash: { nodes: h(w.nodes), leaf: h(w.leafData) } })); }
const map = process.argv.includes('--no-map') ? null : await forbidMap(SCAN, arg('--cache') ?? join(DEFAULT_TEMP, 'cache'), walls);
if (map) console.log(JSON.stringify({ flip: walls.flipXY, cls: walls.constructor.name, mapHash: map.hash, level: map.level, splats: map.density.splats, craftR }));
const density = map ? map.density : null;
const T = [1, 0, 0, 0] as unknown as head.SceneTransform;
const seeds = Number(arg('--seeds') ?? 12);
const level = (arg('--level') ?? 'beginner') as head.CourseLevel;
const genArg = arg('--generation');
const generation = (genArg === 'none' ? undefined : Number(genArg ?? (mod.ROUTE_GENERATION ?? 4))) as head.CourseGeneration | undefined;
let bad = 0;
const seed0 = Number(arg("--seed0") ?? 1);
for (let seed = seed0; seed < seed0 + seeds; seed++) {
    const slow = Number(arg('--slow') ?? 1);
    const clock = (): number => performance.now() * slow;
    const t0 = clock();
    const r = mod.planCourse({ walls, transform: T, spawn, scene: { id: SCAN, version: v }, created: '2026-11-26T00:00:00.000Z', craftRadiusM: craftR, request: { seed, level, spread: 'compact', anyQuality: false, anchor: askedPlace(spawn), ...(density ? { forbid: 'mass' } : {}), ...(generation ? { generation } : {}) }, elements: !process.argv.includes('--no-elements'), ...(density ? { density } : {}) } as head.PlanInput, { deadline: { at: t0 + Number(arg('--deadline-ms') ?? 120_000), now: clock } });
    const s = r.ok ? r.stats : null;
    const fail = !s || s.underGround > 0 || s.nearGroundShare > 0.2;
    if (fail) bad++;
    const y = r.ok ? r.track.gates.map((g) => Math.round(g.pos[1] * 10) / 10) : [];
    // the shortest and longest leg between consecutive gates and gate 1's distance from the spawn, m
    const gs = r.ok ? r.track.gates.map((g) => g.pos as number[]) : [];
    const legs = gs.map((p, i) => { const q = gs[(i + 1) % gs.length]!; return Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!); });
    if (legs.length) console.log(JSON.stringify({ seed, legMin: +Math.min(...legs).toFixed(2), legMax: +Math.max(...legs).toFixed(2), gate1M: +Math.hypot(gs[0]![0]! - spawn[0], gs[0]![2]! - spawn[2]).toFixed(2) }));
    console.log(JSON.stringify({ seed, gen: r.ok ? r.track.generator : null, ok: r.ok, s: (performance.now() - t0) / 1000 | 0, gates: s?.gates, kind: s?.kind, nearGroundShare: s?.nearGroundShare, underGround: s?.underGround, underTopShare: s?.underTopShare, core: s?.startToCoreM, openingM: s?.openingM, y, reason: r.ok ? undefined : (r as { reason?: string }).reason }));
}
console.log(JSON.stringify({ bad, seeds, generation, level, map: !!map }));
process.exit(bad ? 1 : 0);
