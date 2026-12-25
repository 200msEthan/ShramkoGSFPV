// Car 30 (docs/wip/c31-pause.md): on a page the processor draws, the drone's 3D model starts by the pilot's press.
// The fault: each opening of the pause menu started the model by itself, and the page stood still for 3 to 5 seconds
// with the menu open (48 of 48 openings on GitHub's machines): Settings, Continue, everything waited.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDocument, FakeElement } from './helpers/fake-dom';
import { PRESETS } from '../../../apps/fly/src/presets';

const made: string[] = [];
const mounted: { mode: string; byHand?: boolean }[] = [];
let shows = 0;
class FakeStudio {
    frames = 0; gpuReleased = true; halfRate = false; onLost: unknown = null; onFrame: unknown = null;
    static async create(): Promise<FakeStudio> { made.push('studio'); return new FakeStudio(); }
    setModel(): void {} setView(): void {} setActive(): void {} dispose(): void {}
    tally(): null { return null; }
    extent(): null { return null; }
    whenReleased(): Promise<boolean> { return Promise.resolve(true); }
}
vi.mock('../../../apps/fly/src/drones3d/studio', () => ({ Studio: FakeStudio }));
vi.mock('../../../apps/fly/src/drones3d', () => ({
    mountStage: (_h: unknown, o: { mode: string; byHand?: boolean }) => { mounted.push({ mode: o.mode, byHand: o.byHand }); return { dispose: () => undefined, setDrone: () => undefined, show: () => { shows++; } }; }
}));

let frames: (() => void)[] = [];
const frame = (): void => { const f = frames; frames = []; for (const g of f) g(); };
const settle = async (): Promise<void> => { for (let i = 0; i < 6; i++) await Promise.resolve(); await new Promise((r) => setTimeout(r, 0)); };
/** the sight of a row: every observer is told at once that its element is in view */
class SeenAtOnce { constructor(private readonly f: (es: { isIntersecting: boolean }[]) => void) {} observe(): void { queueMicrotask(() => this.f([{ isIntersecting: true }])); } disconnect(): void {} }

beforeEach(() => {
    made.length = 0; mounted.length = 0; shows = 0; frames = [];
    const doc = fakeDocument();
    doc.body = new FakeElement('body');
    doc.addEventListener = () => undefined;
    doc.removeEventListener = () => undefined;
    doc.createElement = (tag: string) => {
        const e = new FakeElement(tag) as FakeElement & Record<string, unknown>;
        e.scrollIntoView = () => undefined;
        e.toggleAttribute = () => false;
        if (tag === 'canvas') e.getContext = () => null;
        return e;
    };
    vi.stubGlobal('document', doc);
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('addEventListener', () => undefined);
    vi.stubGlobal('screen', { width: 1536, height: 730 });
    vi.stubGlobal('removeEventListener', () => undefined);
    vi.stubGlobal('location', { search: '', pathname: '/en/fly/', href: 'http://127.0.0.1/en/fly/', origin: 'http://127.0.0.1' });
    vi.stubGlobal('navigator', { languages: ['en'], language: 'en', userAgent: 'Chrome' });
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined }));
    vi.stubGlobal('MutationObserver', class { observe(): void {} disconnect(): void {} });
    vi.stubGlobal('IntersectionObserver', SeenAtOnce);
    vi.stubGlobal('requestAnimationFrame', (f: () => void) => { frames.push(f); return frames.length; });
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
});

const el = (x: unknown): FakeElement => x as FakeElement;
async function stageOf(mode: 'card' | 'full', byHand?: boolean) {
    const { mountStage } = await import('../../../apps/fly/src/drones3d/viewer');
    const host = new FakeElement('div');
    const stage = mountStage(host as unknown as HTMLElement, { presets: PRESETS, droneId: Object.keys(PRESETS)[0], mode, byHand });
    return { host, stage, ask: () => el(host).querySelector('[data-action="d3-show"]'), canvas: el(host).querySelector('canvas')!, status: el(host).querySelector('.d3-status')! };
}

describe('the drone\'s model where the processor draws the page', () => {
    it.each(['card', 'full'] as const)('%s: nothing starts by itself, the words are there, one press starts it once', async (mode) => {
        const s = await stageOf(mode, true);
        for (let i = 0; i < 5; i++) { frame(); await settle(); }
        expect(made).toEqual([]);
        expect(s.ask()?.textContent).toBe('View in 3D');
        expect(s.canvas.hidden).toBe(true);
        expect(s.status.hidden, 'no "Loading" while nothing loads').toBe(true);
        expect(el(s.host).textContent).toContain('151 g');
        s.ask()!.click();
        expect(s.ask()).toBeNull();
        expect(s.canvas.hidden).toBe(false);
        expect(s.status.hidden).toBe(false);
        expect(made, '"Loading the 3D model..." is painted before the page stands still').toEqual([]);
        frame(); expect(made).toEqual([]);
        frame(); await settle();
        expect(made).toEqual(['studio']);
        s.stage.show(); frame(); frame(); await settle();
        expect(made).toEqual(['studio']);
    });

    it('a menu that closed before the press took effect starts nothing', async () => {
        const s = await stageOf('card', true);
        s.ask()!.click();
        s.stage.dispose();
        frame(); frame(); await settle();
        expect(made).toEqual([]);
    });

    it('with a graphics card the model starts by itself as before, without a button', async () => {
        const s = await stageOf('card');
        await settle();
        expect(made).toEqual(['studio']);
        expect(s.ask()).toBeNull();
        expect(s.canvas.hidden).toBe(false);
    });
});

describe('who says that the model waits', () => {
    const ctx = { renderer: {}, prefs: { get: (k: string) => (k === 'drone.current' ? Object.keys(PRESETS)[0] : 'system') } };
    // the page's own reading of the graphics (builtin/gpu-hint.ts, sonic-gpuhint.test.ts), as the line "Graphics: ..." of the menu says it
    it.each([['software', true], ['integrated', false], ['other', false]])('the settings row, graphics read as "%s"', async (kind, wants) => {
        const { setGraphicsReader } = await import('../../../apps/fly/src/app/graphics-report');
        setGraphicsReader(() => ({ kind }) as never);
        const { droneRow } = await import('../../../apps/fly/src/app/builtin/drone');
        droneRow(ctx as never, { el: new FakeElement('div') as unknown as HTMLElement, refresh: () => undefined });
        await settle();
        await vi.waitFor(() => expect(mounted).toEqual([{ mode: 'card', byHand: wants }]));
    });

    it('the picker hands it on, and "View in 3D" on a card is the press', async () => {
        const { DronePicker } = await import('../../../apps/fly/src/ui/drone');
        const d = new DronePicker(new FakeElement('div') as unknown as HTMLElement, Object.keys(PRESETS)[0], { byHand: true });
        await vi.waitFor(() => expect(mounted).toEqual([{ mode: 'full', byHand: true }]));
        await settle();
        expect(shows).toBe(0);
        el(d.root).querySelectorAll('[data-action="drone-view3d"]')[1].click();
        expect(shows).toBe(1);
    });
});
