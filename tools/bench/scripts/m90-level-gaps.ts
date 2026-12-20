// Lane m90-gen: measures the distances between gates of each level's path-first loops (route layouts at scale 1, the 5 inch
// craft), the numbers LEVEL_GAPS in packages/tracks/src/plan.ts is written from. Prints JSON: per level the least and
// greatest neighbouring gap and the least pair distance over seeds 0..199 and every variant, closed and open.
// Run: npx tsx tools/bench/scripts/m90-level-gaps.ts
import { ROUTE_VARIANTS, routeLayout } from '../../../packages/tracks/src/plan';
import { levelLimits } from '../../../packages/tracks/src/route';
import type { CourseLevel } from '../../../packages/tracks/src/request';

const out: Record<string, unknown> = {};
for (const level of ['beginner', 'medium', 'pro'] as CourseLevel[]) {
    const legs: number[] = [];
    const pairs: number[] = [];
    for (const open of [false, true]) {
        const limits = levelLimits(level, 1, !open);
        for (let seed = 0; seed < 200; seed++)
            for (let v = 0; v < ROUTE_VARIANTS; v++) {
                const L = routeLayout(level, seed, v, limits, 1, 1, open);
                if (!L) continue;
                const g = L.gates.map((x) => x.pos);
                const d = (a: number, b: number): number => Math.hypot(g[a]![0] - g[b]![0], g[a]![1] - g[b]![1], g[a]![2] - g[b]![2]);
                for (let i = 0; i + 1 < g.length; i++) legs.push(d(i, i + 1));
                if (!open) legs.push(d(g.length - 1, 0));
                let pm = Infinity;
                for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) pm = Math.min(pm, d(i, j));
                pairs.push(pm);
            }
    }
    legs.sort((a, b) => a - b);
    pairs.sort((a, b) => a - b);
    const q = (xs: number[], f: number): number => Math.round(xs[Math.min(xs.length - 1, Math.floor(f * xs.length))]! * 10) / 10;
    out[level] = { legs: legs.length, legMin: q(legs, 0), legP10: q(legs, 0.1), legP50: q(legs, 0.5), legP90: q(legs, 0.9), legMax: q(legs, 1), pairMin: q(pairs, 0), pairP10: q(pairs, 0.1), pairP50: q(pairs, 0.5) };
}
console.log(JSON.stringify(out, null, 1));
