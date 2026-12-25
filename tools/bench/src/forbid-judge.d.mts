// Types of forbid-judge.mjs (plain JS, shared with the live checks).
export interface GenMap { x0: number; z0: number; cell: number; nx: number; nz: number; mass: ArrayLike<number>; median: number }
export interface JudgeMap { x0: number; z0: number; tileM: number; nx: number; nz: number; mass: number[]; count: number[] }
type Place = readonly number[];
export const POOR_RANK: number;
export const EDGE_M: number;
export function cellOf(m: ArrayLike<number>, x0: number, z0: number, c: number, nx: number, nz: number, x: number, z: number): number;
export function forbidJudge(G: GenMap, J: JudgeMap): {
    genAt: (p: Place) => number;
    rankAt: (p: Place) => number;
    genOk: (p: Place) => boolean;
    judgeOk: (p: Place) => boolean;
    bothOk: (p: Place) => boolean;
    refused: (places: readonly Place[]) => { gate: number; pos: Place; map: number; rank: number }[];
};
