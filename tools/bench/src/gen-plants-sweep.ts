// Lane gen-plants (train 6): the plants rule over many seeds. After car 13 the live check gap-gen-accept step 3 failed once:
// on the micro-greens tray ab5efa0e at Scene size x15, Beginner, compact, one Build laid 11 gates with underTopShare 0.727
// (the rule, gen4-place-audit.ts PLANTS_UNDER_TOP: at least 0.8 of the gates under the leaves' top). Every Build draws a
// new seed, so this sweep plans the page's request for many seeds in Node, no browser:
//   - the walls: the release's baked voxels of the scan (gen4-place-audit's / gen-quality's BAKED folder), flown at x`scale`
//     the way the pause menu's slider sets it (scale.ts rescaleAround the drone parked at the spawn, a Float32 transform);
//   - the spawn: gen-quality's spawn of the scan (tools/bench/gen-quality/set.json, session findSpawn); the anchor: the
//     spawn in whole metres (apps/fly course/anchor.ts pilotAnchor of a parked drone);
//   - the request: the dialog's (courseAsk: the level, the spread, generation ROUTE_GENERATION) with the mass map
//     (forbid 'mass', the generator's map of gen-quality's cache), the page's default drone (pavo20pro boundRadius);
//   - no deadline: the plan is the same on every machine (the page's 120 s are not reached by these plans).
// Every plan's row: the gates, underTopShare, and per gate above the leaves' top its index, height over the tile's top
// and the leg it ends. The verdict: how many seeds fall under PLANTS_UNDER_TOP.
//   npx tsx src/gen-plants-sweep.ts [--ref <sha>|head] [--seeds 1-200] [--scale 15] [--level beginner] [--spread compact]
//       [--scan ab5efa0e] [--map page|x1] [--out FILE.jsonl]
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { openVoxelCollision, rescaleAround } from '@gsfpv/collision';
import type { VoxelCollision, VoxelMetadata } from '@gsfpv/collision';
import { compileParams } from '@gsfpv/sim-core';
import * as head from '@gsfpv/tracks';
import type { CourseLevel, CourseRequest, CourseSpread, PlanAnswer, PlanInput, SceneTransform } from '@gsfpv/tracks';
import { REPO } from './evidence';

/** gen4-place-audit.ts PLANTS_UNDER_TOP (gap-gen S3, G6) */
export const PLANTS_UNDER_TOP = 0.8;
export const BAKED = 'U:/Temp/gsfpv-train3/walls/release';
export const MAP_CACHE = 'U:/Temp/gsfpv-train4/w1-gentest/cache';
export const PLANTS_SCAN = 'ab5efa0e';

/** the part of @gsfpv/tracks the sweep calls (head's, or a past commit's extracted by refTracks) */
export type Tracks = Pick<typeof head, 'planCourse' | 'analyzeScan' | 'flownCollision' | 'densityFromJson' | 'scanTile' | 'ROUTE_GENERATION'>;

export interface SweepScene {
    readonly id: string;
    readonly base: VoxelCollision;
    readonly version: number;
    /** gen-quality's spawn, x1 (scan metres) */
    readonly spawn: readonly [number, number, number];
    readonly craftR: number;
    readonly densityJson: Parameters<typeof head.densityFromJson>[0];
}

/** the scan's baked walls, gen-quality's spawn and mass map, the page's default drone; null when a file is missing (CI) */
export function sweepScene(id = PLANTS_SCAN): SweepScene | null {
    const root = join(BAKED, id);
    const map = join(MAP_CACHE, `forbid-v2-${id}.json`);
    if (!existsSync(root) || !existsSync(map)) return null;
    const version = Math.max(...(readdirSync(root).map((d) => Number(/^v(\d+)$/.exec(d)?.[1] ?? 0))));
    const dir = join(root, `v${version}`);
    if (!existsSync(join(dir, 'scene.voxel.bin'))) return null;
    const meta = JSON.parse(readFileSync(join(dir, 'scene.voxel.json'), 'utf8')) as VoxelMetadata;
    let bin: Uint8Array = readFileSync(join(dir, 'scene.voxel.bin'));
    if (bin[0] === 0x1f && bin[1] === 0x8b) bin = gunzipSync(bin);
    const set = JSON.parse(readFileSync(join(REPO, 'tools/bench/gen-quality/set.json'), 'utf8')) as { scans: Record<string, { spawn: { pos: [number, number, number] } }> };
    const spawn = set.scans[id]?.spawn.pos;
    if (!spawn) return null;
    const craftR = compileParams(JSON.parse(readFileSync(join(REPO, 'packages/sim-core/presets/pavo20pro-3s.json'), 'utf8'))).boundRadius;
    const densityJson = (JSON.parse(readFileSync(map, 'utf8')) as { density: SweepScene['densityJson'] }).density;
    return { id, base: openVoxelCollision(meta, bin), version, spawn, craftR, densityJson };
}

/** the flown frame of Scene size `scale` set by the slider with the drone parked at the spawn: the spawn stays put */
export function flownFrame(scene: SweepScene, scale: number): SceneTransform {
    const t = rescaleAround({ s: 1, t: [0, 0, 0] }, scale, scene.spawn);
    return [Math.fround(t.s), Math.fround(t.t[0]), Math.fround(t.t[1]), Math.fround(t.t[2])];
}

/**
 * Which mass map a plan is handed. 'page': the one the page reads at this size (apps/fly course.ts generate:
 * densityFootprint(ctx.session.collision), the FLOWN walls, so at x15 a 90 m box of 0.7 m cells over a 6 m tray, where
 * gen-quality's map covers the x1 walls in 0.047 m cells); 'x1': gen-quality's cached map of the x1 walls.
 */
export type SweepMap = 'page' | 'x1';
export const PAGE_MAP_CACHE = 'U:/Temp/gsfpv-train6/gen-plants/maps';

/** the folder of the page's map over the flown walls `walls` (forbid-map.ts caches one map a scan a folder) */
export function pageMapDir(walls: VoxelCollision): string {
    const f = head.densityFootprint(walls);
    const r = (v: number): string => (Math.round(v * 1000) / 1000).toFixed(3);
    return join(PAGE_MAP_CACHE, `foot_${r(f.x0)}_${r(f.z0)}_${r(f.x1)}_${r(f.z1)}`);
}

/** the page's map of `scene` at `scale`: read from the splats on the public CDN once (forbid-map.ts), then from its file */
export async function ensurePageMap(scene: SweepScene, scale: number): Promise<void> {
    const walls = scale === 1 ? scene.base : head.flownCollision(scene.base, flownFrame(scene, scale));
    const { forbidMap } = await import('./forbid-map');
    mkdirSync(pageMapDir(walls), { recursive: true });
    await forbidMap(scene.id, pageMapDir(walls), walls);
}

function mapJson(scene: SweepScene, walls: VoxelCollision, map: SweepMap): SweepScene['densityJson'] | null {
    if (map === 'x1') return scene.densityJson;
    const file = join(pageMapDir(walls), `forbid-v2-${scene.id}.json`);
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { density: SweepScene['densityJson'] }).density : null;
}

export interface GateAbove { readonly i: number; readonly overM: number; readonly element: string; readonly leg: string }
export interface SweepRow {
    readonly seed: number;
    readonly ok: boolean;
    readonly gates: number;
    readonly underTopShare: number;
    readonly shrunk: boolean;
    readonly version: string | null;
    readonly above: GateAbove[];
    readonly ms: number;
}

/** a planner for one scene at one size: plan(seed) gives the page's course and its row */
/** `extra` (integration car 17): more of the request, as the page sends it (the pilot's distances `gaps`), else the dialog's */
export function plantsPlanner(T: Tracks, scene: SweepScene, scale: number, level: CourseLevel, spread: CourseSpread, map: SweepMap = 'page', extra: Partial<CourseRequest> = {}): (seed: number) => { row: SweepRow; answer: PlanAnswer } {
    const tf = flownFrame(scene, scale);
    const walls = scale === 1 ? scene.base : T.flownCollision(scene.base, tf);
    const a = T.analyzeScan(walls, tf);
    const json = mapJson(scene, walls, map);
    if (!json) throw new Error(`no page map in ${pageMapDir(walls)} (ensurePageMap first)`);
    const density = T.densityFromJson(json);
    const anchor: [number, number, number] = [Math.round(scene.spawn[0]) + 0, Math.round(scene.spawn[1]) + 0, Math.round(scene.spawn[2]) + 0];
    return (seed) => {
        const request = { seed, level, spread, anyQuality: false, anchor, forbid: 'mass', generation: T.ROUTE_GENERATION, ...extra } as CourseRequest;
        const input: PlanInput = { walls, transform: tf, spawn: [scene.spawn[0], scene.spawn[1], scene.spawn[2]], scene: { id: scene.id, version: scene.version }, created: '2026-12-20T00:00:00.000Z', craftRadiusM: scene.craftR, request, elements: true, density };
        const t0 = performance.now();
        const answer = T.planCourse(input);
        const ms = Math.round(performance.now() - t0);
        if (!answer.ok) return { answer, row: { seed, ok: false, gates: 0, underTopShare: 0, shrunk: false, version: null, above: [], ms } };
        const s = tf[0];
        const gs = answer.track.gates;
        const above: GateAbove[] = [];
        gs.forEach((g, i) => {
            const p: [number, number, number] = [s * g.pos[0]! + tf[1], s * g.pos[1]! + tf[2], s * g.pos[2]! + tf[3]];
            const sh = g.shape as { kind: string; diameter?: number; tube?: number; side?: number; bar?: number };
            const half = (sh.kind === 'ring' ? (sh.diameter ?? 0) / 2 + (sh.tube ?? 0) / 2 : (sh.side ?? 0) / 2 + (sh.bar ?? 0)) * s;
            const t = T.scanTile(a, p);
            const top = t >= 0 ? a.roofTop[t]! : NaN;
            if (Number.isFinite(top) && p[1] + half <= top + 1e-6) return;
            const prev = gs[(i + gs.length - 1) % gs.length]!;
            const climb = s * (g.pos[1]! - prev.pos[1]!);
            above.push({ i, overM: Number.isFinite(top) ? Math.round((p[1] + half - top) * 1000) / 1000 : Infinity, element: sh.kind, leg: `${i === 0 ? 'start' : 'leg'} ${(i + gs.length - 1) % gs.length}->${i} climb ${Math.round(climb * 100) / 100} m${t < 0 ? ' off-grid' : ''}` });
        });
        return { answer, row: { seed, ok: true, gates: gs.length, underTopShare: answer.stats.underTopShare, shrunk: answer.shrunk, version: answer.track.generator?.version ?? null, above, ms } };
    };
}

/** a past commit's packages/tracks/src in `cache`/ref-<sha8> (gen-quality.ts extractTracks: its deps linked to ours) */
export async function refTracks(sha: string, cache: string): Promise<Tracks> {
    const short = execFileSync('git', ['rev-parse', '--short=8', `${sha}^{commit}`], { cwd: REPO }).toString().trim();
    const root = join(cache, `ref-${short}`);
    const tracks = join(root, 'packages/tracks');
    if (!existsSync(join(tracks, 'src/index.ts'))) {
        const files = execFileSync('git', ['ls-tree', '-r', '--name-only', short, 'packages/tracks/src', 'packages/tracks/package.json'], { cwd: REPO }).toString().split('\n').filter(Boolean);
        for (const f of files) {
            mkdirSync(dirname(join(root, f)), { recursive: true });
            writeFileSync(join(root, f), execFileSync('git', ['show', `${short}:${f}`], { cwd: REPO, maxBuffer: 64 << 20 }));
        }
    }
    const pkg = JSON.parse(readFileSync(join(tracks, 'package.json'), 'utf8')) as { dependencies?: Record<string, string> };
    for (const dep of Object.keys(pkg.dependencies ?? {})) {
        const link = join(tracks, 'node_modules', dep);
        const target = [join(REPO, 'packages/tracks/node_modules', dep), join(REPO, 'node_modules', dep)].find((p) => existsSync(p));
        if (existsSync(link) || !target) continue;
        mkdirSync(dirname(link), { recursive: true });
        symlinkSync(realpathSync(target), link, 'junction');
    }
    return (await import(pathToFileURL(join(tracks, 'src/index.ts')).href)) as Tracks;
}

function arg(name: string): string | null {
    const i = process.argv.indexOf(name);
    return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : null;
}

async function main(): Promise<void> {
    const ref = arg('--ref') ?? 'head';
    const [lo, hi] = (arg('--seeds') ?? '1-200').split('-').map(Number) as [number, number];
    const scale = Number(arg('--scale') ?? 15);
    const level = (arg('--level') ?? 'beginner') as CourseLevel;
    const spread = (arg('--spread') ?? 'compact') as CourseSpread;
    const scene = sweepScene(arg('--scan') ?? PLANTS_SCAN);
    if (!scene) throw new Error(`no baked walls, spawn or mass map for the scan (${BAKED}, ${MAP_CACHE})`);
    const T = ref === 'head' ? head : await refTracks(ref, 'U:/Temp/gsfpv-train6/gen-plants/refs');
    const out = arg('--out');
    const map = (arg('--map') ?? 'page') as SweepMap;
    if (map === 'page') await ensurePageMap(scene, scale);
    const plan = plantsPlanner(T, scene, scale, level, spread, map);
    const bad: number[] = [];
    for (let seed = lo; seed <= (hi ?? lo); seed++) {
        const { row } = plan(seed);
        if (out) appendFileSync(out, JSON.stringify({ ref, scale, level, spread, ...row }) + '\n');
        if (!row.ok || row.underTopShare < PLANTS_UNDER_TOP) bad.push(seed);
        console.log(`${ref} x${scale} ${level} ${spread} seed ${seed}: ${row.ok ? `${row.gates} gates top ${Math.round(row.underTopShare * 1000) / 1000}${row.above.length ? ' above ' + row.above.map((g) => `#${g.i} +${g.overM} m (${g.leg})`).join('; ') : ''}` : 'NO COURSE'} ${row.ms} ms`);
    }
    console.log(`VERDICT ${ref} x${scale} ${level} ${spread} seeds ${lo}-${hi}: ${bad.length} below ${PLANTS_UNDER_TOP} or no course${bad.length ? ': ' + bad.join(',') : ''}`);
    process.exitCode = bad.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
