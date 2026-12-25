// The graphics lines of the bug report (apps/fly/src/app/graphics-report.ts): the GPU hint's feature module hands
// over a reader, the report asks it. With no reader the answer is null, a reader's answer comes back as it is, and
// a reader that throws gives null, so one bad reading cannot break the whole report.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SplatRenderer } from '@gsfpv/render-pc';
import type { GraphicsReport } from '../../../apps/fly/src/app/graphics-report';

const renderer = {} as SplatRenderer;
const report: GraphicsReport = {
    name: 'Test Adapter',
    approx: false,
    kind: 'discrete',
    hint: null,
    due: false,
    reason: 'fast enough',
    memory: null,
    webgl: 'Test WebGL'
};

describe('graphicsReportOf', () => {
    let mod: typeof import('../../../apps/fly/src/app/graphics-report');

    // The module keeps its reader in a variable, so each test loads its own fresh copy.
    beforeEach(async () => {
        vi.resetModules();
        mod = await import('../../../apps/fly/src/app/graphics-report');
    });

    it('no reader registered: null', () => {
        expect(mod.graphicsReportOf(renderer)).toBeNull();
    });

    it('a registered reader gets the renderer, and its answer comes back unchanged', () => {
        const read = vi.fn(() => report);
        mod.setGraphicsReader(read);
        expect(mod.graphicsReportOf(renderer)).toBe(report);
        expect(read).toHaveBeenCalledExactlyOnceWith(renderer);
    });

    it('a reader that throws: null, not an error', () => {
        const read = vi.fn((): GraphicsReport => {
            throw new Error('context lost');
        });
        mod.setGraphicsReader(read);
        expect(mod.graphicsReportOf(renderer)).toBeNull();
        expect(read).toHaveBeenCalledOnce();
    });
});
