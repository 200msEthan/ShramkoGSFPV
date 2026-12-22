// Lane m92-gen: the route is held off the walls as they are flown. The scan of the test is flown at a Scene size and an
// offset (as the owner's d752c7bd at x2.297); the walls given are the flown ones, as the page and the worker give them.
import { describe, expect, it } from 'vitest';
import { analyticCollision, transformCollision } from '@gsfpv/collision';
import { levelLimits, route } from '../src';

const T = [2.5, 40, -3, 10] as const;
/** a wall across x = 0 in the scan's frame, 1 m thick; flown: x from 38.75 to 41.25 */
const flown = transformCollision(analyticCollision([-20, -5, -20], [20, 15, 20], 0.25, (x) => x > -0.5 && x < 0.5), T[0], [T[1], T[2], T[3]]);
const gate = (x: number, z: number) => ({ pos: [x, 5, z] as [number, number, number], normal: [0, 0, -1] as [number, number, number], openingM: 1 });
const legs = (x: number) => route([gate(x, 20), gate(x, 0)], levelLimits('medium', 1, false), { col: flown, transform: [...T] }).legs;

describe('m92-gen: the route asks the flown walls', () => {
    it('a leg beside the wall is free where the wall is not', () => {
        expect(legs(50)[0]!.feasible).toBe(true);
    });
    it('a leg along the inside of the wall is not', () => {
        expect(legs(40)[0]!.feasible).toBe(false);
    });
    it('a leg where the wall would stand if it were carried twice is free', () => {
        // T applied twice puts the wall round x = 2.5 * 40 + 40 = 140; the grid flown ends at x = 90, so 140 is open air
        expect(legs(140)[0]!.feasible).toBe(true);
    });
});
