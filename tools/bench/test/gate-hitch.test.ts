// Lane gate-hitch (train 6; the owner's message 89: "When I fly through a ring the screen freezes for a second. Then we fly
// on."). S1 measured the gate pass: CourseStage.setNext drew a new number plate at every pass of the first lap (a canvas, a
// mipmapped texture copied to the GPU, a material) and destroyed and made again the plate entities. The repair makes every
// plate picture and both plate entities at the course's show; a pass only looks them up and moves them.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppBase, AppOptions, RenderComponentSystem, type Entity, type StandardMaterial } from '../../../apps/fly/node_modules/playcanvas/build/playcanvas/src/index.js';
import { NullGraphicsDevice } from '../../../apps/fly/node_modules/playcanvas/build/playcanvas/src/platform/graphics/null/null-graphics-device.js';
import { freeSpace, generateCourse } from '@gsfpv/tracks';
import { CourseStage } from '../../../apps/fly/src/course/view';
import { CourseRun } from '../../../apps/fly/src/course/run';
import { IDENTITY, SPAWN_A, threeRooms } from '../../../packages/tracks/test/worlds';

vi.mock('../../../apps/fly/src/i18n', () => ({ t: (k: string) => k }));

/** a document whose canvases draw nothing: the stage then makes its plates as on a page */
function fakeDocument(): { canvases: () => number } {
    let made = 0;
    const g = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? () => ({ width: 10 }) : () => undefined), set: () => true });
    vi.stubGlobal('document', {
        createElement: (tag: string) => {
            if (tag === 'canvas') made++;
            return { width: 0, height: 0, getContext: () => g };
        }
    });
    return { canvases: () => made };
}

function stage(): { stage: CourseStage; textures: () => number; app: AppBase } {
    const canvas = { width: 16, height: 16, clientWidth: 16, clientHeight: 16, getBoundingClientRect: () => ({ width: 16, height: 16, left: 0, top: 0 }), addEventListener() {}, removeEventListener() {}, style: {} };
    const device = new NullGraphicsDevice(canvas as never, {});
    let textures = 0;
    const make = device.createTextureImpl.bind(device);
    device.createTextureImpl = (t: never) => { textures++; return make(t); };
    const app = new AppBase(canvas as never);
    const opts = new AppOptions();
    opts.graphicsDevice = device;
    opts.componentSystems = [RenderComponentSystem];
    app.init(opts);
    return { stage: new CourseStage({ app, device } as never, null), textures: () => textures, app };
}

const named = (app: AppBase, name: string): Entity[] => app.root.find((n: Entity) => n.name === name) as Entity[];
const pictureOf = (e: Entity): string => ((e.render!.meshInstances[0]!.material as StandardMaterial).emissiveMap?.name ?? '');

afterEach(() => { vi.unstubAllGlobals(); });

describe('gate-hitch: a gate pass makes nothing', () => {
    it('every plate is made at show; the passes of a whole lap make no canvas, no texture and no entity', () => {
        // the app first (its init listens on a real document only when there is one), then the document the stage draws on
        const { stage: s, textures, app } = stage();
        const doc = fakeDocument();
        const walls = threeRooms();
        const course = generateCourse(freeSpace(walls, { spawn: SPAWN_A }), walls, { seed: 7, scene: { id: '39e63ce9', version: 1 }, transform: IDENTITY });
        const run = new CourseRun(course, { s: 1, t: [0, 0, 0] });
        const n = run.gates.length;
        expect(n).toBeGreaterThanOrEqual(4);
        s.show(run.gates);
        s.setNext(0, run.path, true);
        const atShow = { canvases: doc.canvases(), textures: textures(), plate: named(app, 'course-plate'), number: named(app, 'course-path-number') };
        // one picture per gate number, made before the first pass
        expect(atShow.canvases).toBeGreaterThanOrEqual(n);
        expect(atShow.plate).toHaveLength(1);
        expect(atShow.number).toHaveLength(1);
        let entities = 0;
        app.root.forEach(() => { entities++; });
        for (let next = 1; next <= n; next++) {
            const k = next % n;
            s.setNext(k, run.path, true);
            expect(s.look.plate).toBe(k);
            const plate = named(app, 'course-plate');
            expect(plate).toEqual(atShow.plate);
            expect(plate[0]!.enabled).toBe(true);
            expect(pictureOf(plate[0]!)).toBe(`course-plate:${k + 1}`);
            expect(named(app, 'course-path-number')).toEqual(atShow.number);
            expect(pictureOf(atShow.number[0]!)).toBe(`course-plate:${((k + 1) % n) + 1}`);
        }
        expect({ canvases: doc.canvases(), textures: textures() }).toEqual({ canvases: atShow.canvases, textures: atShow.textures });
        let after = 0;
        app.root.forEach(() => { after++; });
        expect(after).toBe(entities);
        // the editor's selection (no plate) hides the plate, it does not destroy it
        s.setNext(2, run.path, true, false);
        expect(atShow.plate[0]!.enabled).toBe(false);
        expect(s.look.plate).toBe(-1);
        s.dispose();
    });
});
