// Lane fix-editor-bar (train 6): the course editor's top bar and the page's top-row buttons never lie over each other.
// The acceptance of cars 15 and 16 measured at 1536x730 the centred bar's hint over Motor sound, Full screen, Messages and
// Share. rowUnderBar (bar-place.ts) says where the row goes; top-bar.ts moves it there (editor.css #ui.ce-row-under).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LINE_FULL_PX, LINE_MIN_PX, ROW_GAP_PX, barBeside, barUnder, rowUnderBar } from '../../../apps/fly/src/course/editor/bar-place';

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

describe('fix-editor-bar run 2: the bar keeps clear of the OSD mode line and the lone sound button', () => {
    // 1280x720, en, as the layout probe measured it: the centred bar 926.4 wide (left 176.8), the OSD line 44..184.6 x 14..32.8
    const osd = box(44, 14, 184.6, 32.8);
    const placed = (viewW: number, fullW: number, r: { shift: number; line: number }) => {
        const w = fullW - (LINE_FULL_PX - r.line);
        const left = (viewW - w) / 2 + r.shift;
        return box(left, 8, left + w, 48);
    };

    it('moves the bar right of the OSD line at 1280x720, inside the view, the hint whole', () => {
        const r = barBeside(1280, 926.4, 8, 48, osd);
        expect(r.line).toBe(LINE_FULL_PX);
        expect(r.shift).toBeGreaterThan(0);
        const b = placed(1280, 926.4, r);
        expect(meets(b, osd)).toBe(false);
        expect(b.right).toBeLessThanOrEqual(1280 - 8);
    });

    it('cuts the hint line when the view has no room to move it (1000 px), never under LINE_MIN_PX', () => {
        const r = barBeside(1000, 926.4, 8, 48, osd);
        expect(r.line).toBeLessThan(LINE_FULL_PX);
        expect(r.line).toBeGreaterThanOrEqual(LINE_MIN_PX);
        const b = placed(1000, 926.4, r);
        expect(meets(b, osd)).toBe(false);
        expect(b.right).toBeLessThanOrEqual(1000 - 8 + 1);
    });

    it('moves nothing on a wide view, when the line is not at the bar\'s height, or hidden', () => {
        expect(barBeside(1536, 926.4, 8, 48, osd)).toEqual({ shift: 0, line: LINE_FULL_PX });
        expect(barBeside(1280, 926.4, 8, 48, box(44, 60, 184.6, 80))).toEqual({ shift: 0, line: LINE_FULL_PX });
        expect(barBeside(1280, 926.4, 8, 48, null)).toEqual({ shift: 0, line: LINE_FULL_PX });
    });

    it('puts the phone bar under the sound button it reached into (390x844), stable once moved', () => {
        const speaker = box(334, 90, 374, 130);
        const top = barUnder(box(8, 86, 382, 138), speaker);
        expect(top).toBe(138);
        const moved = box(8, top!, 382, top! + 52);
        expect(meets(moved, speaker)).toBe(false);
        expect(barUnder(moved, speaker)).toBe(top);
        // 844x390: the bar ends at x 434, the speaker stands at 788: nothing moves
        expect(barUnder(box(8, 109, 434.1, 161), box(788, 90, 828, 130))).toBeNull();
    });

    it('the CSS reads the vars, the phone speaker is 44 px and an upright phone wraps the row', () => {
        const css = readFileSync(join(__dirname, '../../../apps/fly/src/course/editor/editor.css'), 'utf8');
        const fly = readFileSync(join(__dirname, '../../../apps/fly/src/fly.css'), 'utf8');
        expect(css).toMatch(/translateX\(calc\(-50% \+ var\(--ce-shift, 0px\)\)\)/);
        expect(css).toMatch(/width: var\(--ce-line-w, 420px\)/);
        expect(css).toMatch(/\.ce-topbar\.ce-under-speaker \{ top: max\(calc\(var\(--top-row-bottom, 78px\) \+ 60px\)/);
        // run 3: an upright phone's window starts under the bar's bottom edge when the bar went under the speaker
        expect(css).toMatch(/\.course-editor \{ top: max\(calc\(var\(--top-row-bottom, 78px\) \+ 60px\), calc\(var\(--ce-topbar-bottom, 0px\) \+ 6px\)\); \}/);
        expect(fly).toMatch(/\.top-actions \.btn \{ min-width: 44px; min-height: 44px; \}/);
        expect(fly).toMatch(/\.btn\.speaker \{ position: fixed;[^}]*width: 44px; height: 44px; min-height: 44px;/);
        expect(fly).toMatch(/@media \(max-width: 480px\) \{ \.top-actions \{ flex-wrap: wrap;/);
    });
});
