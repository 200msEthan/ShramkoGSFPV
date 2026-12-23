// Lane c23-gen: what a PRESS lays in a plant tray (packages/tracks adapt.ts layCourse, the page's one worker with its own limits), in Node,
// no browser: the walls, the start and the page's mass map of gen-plants-sweep.ts. That sweep asks the planner alone (planCourse).
//   plants   a press with the pilot's distances at Scene size --scale: a row a seed (gates, the share under the leaves' top, ms, what the
//            page would say), then the sums. The rule: PLANTS_UNDER_TOP of the gates under the leaves' top, else the page says so.
//   same     presses on the scans of every kind on a clock that counts its own looks (TICKS a press: the same on every machine), each laid
//            by --ref and by head: the courses must be equal
//            byte for byte (a plant tray at a size of its own is the one place where head lays another).
//   npx tsx src/c23-leaves.ts plants [--ref <sha>|head] [--seeds 1-40] [--scale 15] [--level beginner] [--gaps 3-8|none] [--count N] [--out F.jsonl]
//   npx tsx src/c23-leaves.ts same --ref <sha> [--scans a,b] [--seeds 1-5]
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compileParams } from '@gsfpv/sim-core';
import { readFileSync } from 'node:fs';
import * as head from '@gsfpv/tracks';
import type { CourseGaps, CourseLevel, CourseRequest, LayAnswer, PlanInput } from '@gsfpv/tracks';
import { PRESS_MORE_MS, PRESS_WORK_MS } from '../../../apps/fly/src/course/progress';
import { REPO } from './evidence';
import { loadScene } from './scenes';
import { MAP_CACHE, PLANTS_SCAN, PLANTS_UNDER_TOP, ensurePageMap, flownFrame, pageMapDir, refTracks, sweepScene } from './gen-plants-sweep';
import type { SweepScene, Tracks } from './gen-plants-sweep';

type Press = Tracks & Pick<typeof head, 'layCourse' | 'growCourse'>;

/** `same`: the looks at the clock a press has */
const TICKS = 3_000;
const ticks = (): (() => number) => { let n = 0; return () => n++; };

/** the page's press in a scene at a size: press(seed) lays a course as the page's worker does */
export function presser(T: Press, scene: SweepScene, scale: number, ask: Partial<CourseRequest>, map: SweepScene['densityJson'] | null, limits: { workMs: number; moreMs: number } | null): (seed: number) => { answer: LayAnswer; ms: number } {
    const tf = flownFrame(scene, scale);
    const walls = scale === 1 ? scene.base : T.flownCollision(scene.base, tf);
    const density = map ? T.densityFromJson(map) : null;
    const anchor: [number, number, number] = [Math.round(scene.spawn[0]) + 0, Math.round(scene.spawn[1]) + 0, Math.round(scene.spawn[2]) + 0];
    return (seed) => {
        const request = { seed, level: 'beginner', spread: 'compact', anyQuality: false, anchor, forbid: density ? 'mass' : 'none', generation: T.ROUTE_GENERATION, ...ask } as CourseRequest;
        const input: PlanInput = { walls, transform: tf, spawn: [scene.spawn[0], scene.spawn[1], scene.spawn[2]], scene: { id: scene.id, version: scene.version }, created: '2026-12-23T00:00:00.000Z', craftRadiusM: scene.craftR, request, elements: true, density };
        const t0 = performance.now(), now = (): number => performance.now();
        const answer = T.layCourse(input, { deadline: limits ? { at: t0 + limits.workMs, now, more: { at: t0 + limits.moreMs } } : { at: TICKS, now: ticks() } });
        return { answer, ms: Math.round(performance.now() - t0) };
    };
}

/** the page's map of a plant tray at a size, from the sweep's cache */
export function pageMap(scene: SweepScene, scale: number): SweepScene['densityJson'] | null {
    const file = join(pageMapDir(scale === 1 ? scene.base : head.flownCollision(scene.base, flownFrame(scene, scale))), `forbid-v2-${scene.id}.json`);
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { density: SweepScene['densityJson'] }).density : null;
}

const args = process.argv.slice(3);
const opt = (n: string, d: string): string => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] ? args[i + 1]! : d; };
const gapsOf = (s: string): CourseGaps | null => { const m = /^(\d+)-(\d+)$/.exec(s); return m ? { minM: Number(m[1]), maxM: Number(m[2]) } : null; };
const versionOf = async (ref: string): Promise<Press> => (ref === 'head' ? head : ((await refTracks(ref, 'U:/Temp/gsfpv-train7/c23-gen/refs')) as Press));
const mid = (v: number[]): number => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 0;

async function plants(): Promise<void> {
    const ref = opt('ref', 'head'), scale = Number(opt('scale', '15')), level = opt('level', 'beginner') as CourseLevel, gaps = gapsOf(opt('gaps', '3-8')), count = Number(opt('count', '0')), out = opt('out', '');
    const seeds = opt('seeds', '1-40').split(',').flatMap((s) => { const [a, b] = s.split('-').map(Number) as [number, number?]; return Array.from({ length: (b ?? a) - a + 1 }, (_, i) => a + i); });
    const scene = sweepScene(opt('scan', PLANTS_SCAN));
    if (!scene) throw new Error('no baked walls, start or map of the scan');
    await ensurePageMap(scene, scale);
    const press = presser(await versionOf(ref), scene, scale, { level, ...(gaps ? { gaps } : {}), ...(count ? { count } : {}) }, pageMap(scene, scale), { workMs: PRESS_WORK_MS, moreMs: PRESS_MORE_MS });
    const rows = seeds.map((seed) => {
        const { answer: a, ms } = press(seed);
        const row = a.ok
            ? { seed, gates: a.track.gates.length, share: Math.round(a.stats.underTopShare * 1000) / 1000, ms, id: a.track.id, changed: a.changed, how: a.tries.map((t) => `${t.how}:${t.gaps ? `${t.gaps.minM}-${t.gaps.maxM}` : ''}:${t.got}:${t.ms}`).join(' ') }
            : { seed, gates: 0, share: 0, ms, id: null, changed: null, how: 'refused' };
        if (out) appendFileSync(out, JSON.stringify({ ref, scale, level, gaps, ...row }) + '\n');
        return row;
    });
    const low = rows.filter((r) => r.share < PLANTS_UNDER_TOP);
    console.log(JSON.stringify({ ref, scale, level, gaps, count, seeds: rows.length, underLeaves: rows.length - low.length, low: low.slice(0, 12).map((r) => `${r.seed}:${r.gates}:${r.share}:${r.changed && 'overLeaves' in r.changed ? 'said' : 'SILENT'}`), gates: rows.map((r) => r.gates).join(' '), ms: { mid: mid(rows.map((r) => r.ms)), max: Math.max(...rows.map((r) => r.ms)), sum: rows.reduce((n, r) => n + r.ms, 0) } }));
}

/** the scans of the comparison: gen-quality's set (its walls and starts), whatever their kind */
async function same(): Promise<void> {
    const old = await versionOf(opt('ref', '')), craftR = compileParams(JSON.parse(readFileSync(join(REPO, 'packages/sim-core/presets/pavo20pro-3s.json'), 'utf8'))).boundRadius;
    const set = (JSON.parse(readFileSync(join(REPO, 'tools/bench/gen-quality/set.json'), 'utf8')) as { scans: Record<string, { spawn: { pos: [number, number, number] } }> }).scans;
    const ids = opt('scans', '') ? opt('scans', '').split(',') : Object.keys(set).filter((k) => k !== PLANTS_SCAN);
    const [lo, hi] = opt('seeds', '1-5').split('-').map(Number) as [number, number];
    let equal = 0, other = 0;
    for (const id of ids) {
        const baked = sweepScene(id), base = baked?.base ?? (await loadScene(id)).collision, mapFile = join(MAP_CACHE, `forbid-v2-${id}.json`);
        const map = existsSync(mapFile) ? (JSON.parse(readFileSync(mapFile, 'utf8')) as { density: SweepScene['densityJson'] }).density : null;
        const scene: SweepScene = { id, base, version: baked?.version ?? 1, spawn: set[id]!.spawn.pos, craftR, densityJson: map! };
        const asks: Partial<CourseRequest>[] = [{ level: 'beginner', gaps: { minM: 3, maxM: 8 }, count: 10 }, { level: 'pro', gaps: { minM: 4, maxM: 12 }, count: 12 }, { level: 'medium', count: 12 }];
        for (const scale of id === PLANTS_SCAN ? [1] : [1, 2]) for (const ask of asks) {
            const sums = [old, head as Press].map((T) => {
                const press = presser(T, scene, scale, ask, scale === 1 ? map : null, null);
                return Array.from({ length: hi - lo + 1 }, (_, i) => { const { answer: a } = press(lo + i); return a.ok ? createHash('sha256').update(JSON.stringify(a.track)).digest('hex').slice(0, 12) + ':' + a.track.gates.length : 'none'; });
            });
            const kind = head.analyzeScan(scale === 1 ? scene.base : head.flownCollision(scene.base, flownFrame(scene, scale)), flownFrame(scene, scale)).kind;
            const eq = sums[0]!.filter((s, i) => s === sums[1]![i]).length;
            equal += eq;
            other += sums[0]!.length - eq;
            console.log(`${id} ${kind} x${scale} ${ask.level} ${eq}/${sums[0]!.length} equal, gates ${sums[1]!.map((s) => s.split(':')[1] ?? '-').join(' ')}`);
        }
    }
    console.log(`SAME ${equal} equal, ${other} other`);
    process.exitCode = other ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await (process.argv[2] === 'same' ? same() : plants());
