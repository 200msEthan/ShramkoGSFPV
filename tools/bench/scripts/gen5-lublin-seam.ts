// Lane gen5-lublin S3: the course int4-car11-seams.test.ts lays on the synthetic cityFromAbove world (seed 4242, anchor
// [27, 3, -27], compact, generation 3, forbid mass), printed so the head and 289a80fe's plan.ts can be compared.
// Usage: cd tools/bench && npx tsx scripts/gen5-lublin-seam.ts [level pro]
import { planCourse } from '../../../packages/tracks/src';
import type { CourseRequest, PlanInput } from '../../../packages/tracks/src';
import { IDENTITY } from '../../../packages/tracks/test/worlds';
import { cityFromAbove } from '../../../packages/tracks/test/scan-worlds';

const level = (process.argv[2] ?? 'pro') as CourseRequest['level'];
const walls = cityFromAbove();
const request: CourseRequest = { seed: 4242, level, spread: 'compact', anyQuality: false, anchor: [27, 3, -27], generation: 3, forbid: 'mass' };
const input: PlanInput = { walls, transform: IDENTITY, spawn: [0, 1, 0], scene: { id: 'abcdef12', version: 1 }, created: '2026-12-03T00:00:00.000Z', craftRadiusM: 0.0425, request, elements: false };
const r = planCourse(input) as { track?: { gates: { pos: number[]; openingM?: number; size?: number }[]; route?: unknown; laps: number }; stats?: unknown };
const t = r.track;
if (!t) { console.log(JSON.stringify({ level, track: null })); process.exit(1); }
const meta: Record<string, unknown> = {};
for (const [k, v] of Object.entries(t)) if (k !== 'gates') meta[k] = v;
console.log(JSON.stringify({ level, stats: r.stats, meta, gates: t.gates.map((g) => g.pos.map((x) => Math.round(x * 100) / 100)) }));
