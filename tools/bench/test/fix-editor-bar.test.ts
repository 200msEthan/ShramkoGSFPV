// Lane fix-editor-bar (train 6): the course editor's top bar and the page's top-row buttons never lie over each other.
// The acceptance of cars 15 and 16 measured at 1536x730 the centred bar's hint over Motor sound, Full screen, Messages and
// Share. rowUnderBar (bar-place.ts) says where the row goes; top-bar.ts moves it there (editor.css #ui.ce-row-under).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROW_GAP_PX, rowUnderBar } from '../../../apps/fly/src/course/editor/bar-place';

const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });
const meets = (a: ReturnType<typeof box>, b: ReturnType<typeof box>) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

describe('fix-editor-bar: the top row under the editor bar', () => {
    // 1536x730, en, as the acceptance measured it (CSS px): the bar 305..1230 x 8..58, the row 968..1520 x 38..78
    const bar = box(305, 8, 1230, 58);
    const row = box(968, 38, 1520, 78);

    it('moves the row under a bar that reaches into its columns, and the row then meets the bar nowhere', () => {
        const top = rowUnderBar(bar, row);
        expect(top).toBe(58 + ROW_GAP_PX);
        const moved = box(row.left, top!, row.right, top! + (row.bottom - row.top));
        expect(meets(bar, moved)).toBe(false);
        // stable: the moved row keeps the same answer (no flicker between two places)
        expect(rowUnderBar(bar, moved)).toBe(top);
    });

    it('leaves the row where it is when the bar ends before it (a wide window)', () => {
        expect(rowUnderBar(box(500, 8, 1340, 58), box(1352, 38, 1904, 78))).toBeNull();
    });

    it('keeps the gap: a bar ending 3 px before the row still moves it', () => {
        expect(rowUnderBar(box(300, 8, 965, 58), row)).toBe(64);
    });

    it('moves nothing when the bar already sits under the row (a phone) or is hidden', () => {
        expect(rowUnderBar(box(8, 82, 380, 130), box(8, 38, 382, 78))).toBeNull();
        expect(rowUnderBar(box(0, 0, 0, 0), row)).toBeNull();
        expect(rowUnderBar(bar, box(0, 0, 0, 0))).toBeNull();
    });
});

describe('fix-editor-bar: the top row\'s Share answers in the edit mode', () => {
    it('windowOpen counts real windows only, not the editor; the Share button gives way to windowOpen', async () => {
        const kb = await import('../../../apps/fly/src/devices/keyboard');
        const g = globalThis as { document?: unknown };
        const old = g.document;
        const present = new Set<string>();
        g.document = { querySelector: (sel: string) => (sel.split(',').some((s) => present.has(s.trim())) ? {} : null) };
        try {
            present.add(kb.EDIT_MODE);
            expect(kb.dialogOpen()).toBe(true);
            expect(kb.windowOpen()).toBe(false);
            present.add('.panel');
            expect(kb.windowOpen()).toBe(true);
        } finally {
            g.document = old;
        }
        const share = readFileSync(join(__dirname, '../../../apps/fly/src/app/builtin/share.ts'), 'utf8');
        const open = share.slice(share.indexOf('export function openFlightShare'), share.indexOf('function mmss'));
        expect(open).toMatch(/if \(windowOpen\(\) && !ctx\.menu\.isOpen\) return;/);
    });
});
