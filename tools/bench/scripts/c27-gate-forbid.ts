// Lane c27-gate: how often a new course has a gate the splat maps forbid (the live check n-route2-accept, step 5 poorEdge), in
// Node over many seeds: the scan's real walls, the generator's map (forbid-v2-<id>.json) and the judge's (density-<id>.json).
// Each gate is asked three ways: `cm` rounded to a centimetre, as the checks read it before this lane; `exact` where the course file
// has it; `check` as they read it now (src/forbid-judge.mjs: exact, a millimetre over a cell's side allowed). One line a gate
// refused in any way, and a last line: the courses with such a gate of each way, the gates and the seconds. NOMAP=1 the control:
// the courses are laid without the map ('.n') and judged by it, so every way must refuse most of them.
//   npx tsx scripts/c27-gate-forbid.ts <scan> <grow|plan|press> <from seed> <seeds> [x,y,z | spawn | good | poor] [level] [K 1]
//   ... <scan> link <address>[;<address>...]: the courses of those addresses, as a page lays them
//     (env CACHE the folder of the maps; WALLS the folder of <scan>/v<n>/scene.voxel.*; TRACKS=<packages/tracks/src/index.ts of
//      another tree>; AGAIN=1 every course laid again from its own link, the gates compared; OUT=<a json file of every course's address and gates>)
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { openVoxelCollision } from '@gsfpv/collision';
import type { VoxelMetadata } from '@gsfpv/collision';
import { compileParams } from '@gsfpv/sim-core';
import * as head from '@gsfpv/tracks';
import type { CourseLevel, CourseRequest, PlanInput } from '@gsfpv/tracks';
import { PRESS_WORK_MS } from '../../../apps/fly/src/course/progress';
import { REPO } from '../src/evidence';
import { askedPlace } from '../src/gen-quality-core';
import { pressOnce } from '../src/gen-quality-press';
import { forbidJudge } from '../src/forbid-judge.mjs';
import { rankAt, scannedSorted } from '../src/splat-rank';
import type { Density } from '../src/splat-rank';

const tracks = (process.env.TRACKS ? await import(pathToFileURL(process.env.TRACKS).href) : head) as typeof head;
const [id = 'eb5f51dc', how = 'grow', from = '1', n = '20', place = '-430,-20,218', level = 'beginner', k = '1'] = process.argv.slice(2);
const CACHE = process.env.CACHE ?? 'U:/Temp/gsfpv-train4/w1-forbid/cache', WALLS = process.env.WALLS ?? 'U:/Temp/gsfpv-train3/walls/release';
/** the check's own line (n-route2-accept.mjs POOR_RANK) */
const POOR_RANK = 0.2;
const dir = join(WALLS, id), v = Math.max(...readdirSync(dir).map((d) => Number(/^v(\d+)$/.exec(d)?.[1] ?? 0)));
const read = (f: string): Buffer => readFileSync(join(dir, `v${v}`, f));
let bin: Uint8Array = existsSync(join(dir, `v${v}`, 'scene.voxel.bin')) ? read('scene.voxel.bin') : read('scene.voxel.bin.gz');
if (bin[0] === 0x1f && bin[1] === 0x8b) bin = gunzipSync(bin);
const walls = openVoxelCollision(JSON.parse(read('scene.voxel.json').toString()) as VoxelMetadata, bin);
const density = tracks.densityFromJson((JSON.parse(readFileSync(join(CACHE, `forbid-v2-${id}.json`), 'utf8')) as { density: Parameters<typeof head.densityFromJson>[0] }).density);
const judge = JSON.parse(readFileSync(join(CACHE, `density-${id}.json`), 'utf8')) as Density, sorted = scannedSorted(judge), check = forbidJudge(density, judge);
const craftRadiusM = compileParams(JSON.parse(readFileSync(join(REPO, 'packages/sim-core/presets/pavo20pro-3s.json'), 'utf8')) as never).boundRadius;
const set = (JSON.parse(readFileSync(join(REPO, 'tools/bench/gen-quality/set.json'), 'utf8')) as { scans: Record<string, Record<string, { pos: number[] }>> }).scans[id];
const at = askedPlace((/,/.test(place) ? place.split(',').map(Number) : set![place]!.pos) as [number, number, number]);
const transform = [1, 0, 0, 0] as const;
const analysis = tracks.analyzeScan(walls, transform);
const K = Number(k), now = (): number => K * performance.now();
const input = (request: CourseRequest): PlanInput => ({ walls, transform, spawn: [at[0], at[1], at[2]], scene: { id, version: v }, created: '2026-12-24T00:00:00.000Z', craftRadiusM, request, elements: true, keep: null, density, analysis });
/** the generator's map at p in medians, the judge's rank, and what both say, as the course file has the place */
const mapAt = (p: readonly number[]): number => tracks.massAt(density, p[0]!, p[2]!) / density.median;
const exactOk = (p: readonly number[]): boolean => mapAt(p) >= 1 && rankAt(judge, sorted, p) >= POOR_RANK;
const cm = (p: readonly number[]): number[] => p.map((q) => Math.round(q * 100) / 100);
const forbid = process.env.NOMAP ? 'none' as const : 'mass' as const;
/** metres to the nearest side of the map's cell */
const edge = (x: number, x0: number): number => { const u = (x - x0) / density.cell, f = u - Math.floor(u); return density.cell * Math.min(f, 1 - f); };

const courses: { seed: number; id: string; gates: number[][]; s: number }[] = [];
let none = 0, mapless = 0, gates = 0, other = 0, seconds = 0, most = 0;
const byGen: Record<string, number> = {}, refused = { cm: 0, exact: 0, check: 0 }, seen = { cm: 0, exact: 0, check: 0 };
const links = how === 'link' ? from.split(';') : null, seeds = links ? links.length : Number(n);
for (let i = 0; i < seeds; i++) {
    const named = links ? tracks.parseCourseLink(links[i]!) : null;
    if (links && named?.kind !== 'request') throw new Error(`${links[i]} names no course`);
    const seed = Math.imul(Number(from) + i, 0x9e3779b1) >>> 0;
    const asked: CourseRequest = named?.kind === 'request' ? named.request : { seed, level: level as CourseLevel, spread: 'compact', anyQuality: false, generation: 4, anchor: at, forbid };
    const t0 = now();
    const a = links && asked.generation === 5 ? tracks.layGrown(input(asked)) : how === 'press' ? pressOnce(tracks, input(asked), false, PRESS_WORK_MS, now).answer : how === 'grow' ? tracks.layGrowing(input(asked), { deadline: { at: t0 + PRESS_WORK_MS, now } }) : tracks.planCourse(input(asked), { deadline: { at: t0 + tracks.FIT_BUDGET_MS, now } });
    const s = Math.round(now() - t0) / 1000;
    seconds += s;
    most = Math.max(most, s);
    if (!a.ok) { none++; console.log(`${seed.toString(36)} none ${s} s`); continue; }
    const request = 'request' in a ? a.request : asked, link = a.track.id, poses = a.track.gates.map((g) => [...g.pos]);
    courses.push({ seed, id: link, gates: poses, s });
    gates += poses.length;
    byGen[`g${request.generation}${request.forbid === 'mass' ? '' : '.n'}`] = (byGen[`g${request.generation}${request.forbid === 'mass' ? '' : '.n'}`] ?? 0) + 1;
    if (forbid === 'mass' && request.forbid !== 'mass') { mapless++; continue; }
    const bad = poses.map((p) => ({ cm: !exactOk(cm(p)), exact: !exactOk(p), check: !check.bothOk(p) }));
    for (const w of ['cm', 'exact', 'check'] as const) { const m = bad.filter((q) => q[w]).length; seen[w] += m; if (m) refused[w]++; }
    if (forbid === 'mass') for (const [j, p] of poses.entries()) {
        const q = bad[j]!, c = cm(p);
        if (q.cm || q.exact || q.check) console.log(`${link} gate ${j + 1} of ${poses.length}, refused by ${(['cm', 'exact', 'check'] as const).filter((w) => q[w]).join('+')}: ${p.join(',')} map ${mapAt(p).toFixed(2)} rank ${rankAt(judge, sorted, p).toFixed(2)}; to a centimetre ${c.join(',')} map ${mapAt(c).toFixed(2)} rank ${rankAt(judge, sorted, c).toFixed(2)}; from the cell's sides ${(1000 * edge(p[0]!, density.x0)).toFixed(1)} and ${(1000 * edge(p[2]!, density.z0)).toFixed(1)} mm`);
    }
    if (process.env.AGAIN) {
        const l = tracks.parseCourseLink(link), r = l?.kind === 'request' ? (l.request.generation === 5 ? tracks.layGrown : tracks.planCourse)(input(l.request)) : null;
        if (!r?.ok || JSON.stringify(r.track.gates) !== JSON.stringify(a.track.gates)) { other++; console.log(`${link} its link lays OTHER gates`); }
    }
}
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(courses));
console.log(JSON.stringify({ id, how, at, level, K, seeds, none, mapless, byGen, refused, refusedGates: seen, gates: courses.length ? Math.round((100 * gates) / courses.length) / 100 : 0, seconds: Math.round((100 * seconds) / seeds) / 100, most, ...(process.env.AGAIN ? { other } : {}) }));
