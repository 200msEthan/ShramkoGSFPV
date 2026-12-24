// Lane c27-gate: the two splat maps of a scan as the live checks n-route2-accept.mjs and w1-forbid-accept.mjs read a gate's place on
// them: G the generator's own map (forbid-v2-<id>.json `density`, packages/tracks splat-density.ts), J the judge's
// (density-<id>.json, splat-rank.ts). Plain JS, shared with the test (forbid-judge.d.mts).
//
// A map is a grid of cells of 3 m: two neighbours may hold one splat and none, so a place is asked as the course has it, never
// rounded. Both checks rounded it to a centimetre first: a gate 4 mm inside an allowed cell was read in the next one, and one
// fitted course in fifty was refused for it (76 of 4000 seeds at eb5f51dc's dark field; the live site went red on 2026-12-24).

/** the judge's poor tile: a splat rank under it (gen-quality thresholds.json poorRank) */
export const POOR_RANK = 0.2;
/** metres a gate may stand over a cell's side and still count as this side's: the course file holds whole millimetres (packages/tracks
 *  grow.ts prove, r3), so a gate laid at the side is written up to half a millimetre over it (4 of the same 4000 seeds) */
export const EDGE_M = 0.001;

/** the value of the cell of (x, z); 0 off the map */
export const cellOf = (m, x0, z0, c, nx, nz, x, z) => {
    const tx = Math.floor((x - x0) / c), tz = Math.floor((z - z0) / c);
    return tx < 0 || tz < 0 || tx >= nx || tz >= nz ? 0 : m[tz * nx + tx];
};

/** the place and the four round it within EDGE_M: every cell whose side it stands at */
const round = ([x, , z]) => [[x, z], [x - EDGE_M, z - EDGE_M], [x + EDGE_M, z - EDGE_M], [x - EDGE_M, z + EDGE_M], [x + EDGE_M, z + EDGE_M]];

/** what the maps say of a place p (x, y, z of the walls' frame) */
export function forbidJudge(G, J) {
    const sorted = J.mass.filter((_, i) => J.count[i] > 0).sort((a, b) => a - b);
    const massOf = ([x, z]) => cellOf(G.mass, G.x0, G.z0, G.cell, G.nx, G.nz, x, z);
    const rankOf = ([x, z]) => {
        const m = cellOf(J.mass, J.x0, J.z0, J.tileM, J.nx, J.nz, x, z);
        let lo = 0, hi = sorted.length;
        while (lo < hi) { const md = (lo + hi) >> 1; if (sorted[md] < m) lo = md + 1; else hi = md; }
        return Math.round((lo / sorted.length) * 1000) / 1000;
    };
    const genAt = (p) => Math.max(...round(p).map(massOf)), rankAt = (p) => Math.max(...round(p).map(rankOf));
    const genOk = (p) => genAt(p) >= G.median, judgeOk = (p) => rankAt(p) >= POOR_RANK, bothOk = (p) => genOk(p) && judgeOk(p);
    return {
        genAt, rankAt, genOk, judgeOk, bothOk,
        /** the gates (numbered from 1) either map forbids, for the check's JSON: with the course's address they can be laid again */
        refused: (places) => places.map((pos, i) => ({ gate: i + 1, pos, map: Math.round((genAt(pos) / G.median) * 100) / 100, rank: rankAt(pos) })).filter((g) => !bothOk(g.pos))
    };
}
