// Car 15 (train 6), seam m87-exit x edit4s: the Exit dialog's 'Leave without saving' is a loss the pilot confirmed. Found by
// m87-exit-path LINKED=1 on the release build: move a gate, Exit, Leave without saving; the editor opened again brought the left
// changes back ("Your unsaved course ... is back") and the next Exit with no change asked again - the owner's "Exit does not
// exit" of message 87 by another road. Now the keeper keeps that course marked dropped (Versions still has it), so the next open
// starts from the course flown and one Exit press closes. NEG: on 5516a487 exitEditor has no drop and 'exit-leave' is no drop step.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { TrackFile } from '@shramko/sonic-fpv';
import { DRAFT_DEBOUNCE_MS, type DraftStorage } from '../../../apps/fly/src/course/editor/drafts';
import { DraftKeeper, type KeepHost } from '../../../apps/fly/src/course/editor/parts/keep';
import { exitEditor } from '../../../apps/fly/src/course/editor/exit-ask';

vi.mock('../../../apps/fly/src/i18n', () => ({ t: (k: string, v?: Record<string, unknown>) => k + (v ? JSON.stringify(v) : '') }));

class MemStorage implements DraftStorage {
    readonly m = new Map<string, string>();
    get length(): number { return this.m.size; }
    key(i: number): string | null { return [...this.m.keys()][i] ?? null; }
    getItem(k: string): string | null { return this.m.get(k) ?? null; }
    removeItem(k: string): void { this.m.delete(k); }
    setItem(k: string, v: string): void { this.m.set(k, v); }
}

const track = (x: number, id = 'd752c7bd-ca576231'): TrackFile =>
    ({ id, title: 'Course', laps: 1, start: null, gates: [{ id: 'g1', pos: [x, 1, 0] }, { id: 'g2', pos: [x, 1, 5] }] }) as unknown as TrackFile;

describe('car 15: Leave without saving does not come back at the next open', () => {
    let store: MemStorage;
    let now: number;
    let cur: TrackFile;
    let restored: TrackFile[];
    const host = (): KeepHost => ({
        sceneId: () => 'd752c7bd',
        trackNow: () => cur,
        sourceId: () => 'd752c7bd-ca576231',
        restore: (tr) => { restored.push(tr); cur = tr; },
        say: () => {},
        hook: () => {},
        versions: () => {},
    });
    beforeEach(() => {
        vi.useFakeTimers();
        store = new MemStorage();
        now = Date.UTC(2026, 11, 20, 6, 43, 0);
        restored = [];
    });
    afterEach(() => vi.useRealTimers());

    it('a saved course by link: move a gate, Exit, Leave; the next open restores nothing, Versions keeps it', async () => {
        const flown = track(0);
        cur = flown;
        const a = new DraftKeeper(host(), store, () => now);
        a.opened({ source: 'server', track: flown, madeAt: now - 3_600_000 });
        cur = track(4);
        a.changed('move');
        now += DRAFT_DEBOUNCE_MS;
        vi.advanceTimersByTime(DRAFT_DEBOUNCE_MS);
        const order: string[] = [];
        const outcome = await exitEditor({
            changed: () => true,
            ask: async () => 'leave',
            save: async () => false,
            close: () => { order.push('close'); a.dispose(); cur = flown; },
            drop: () => { order.push('drop'); a.beforeLoss('exit-leave'); },
        });
        expect(outcome).toBe('left');
        expect(order).toEqual(['drop', 'close']);
        const b = new DraftKeeper(host(), store, () => now);
        expect(b.opened({ source: 'server', track: flown, madeAt: now - 3_600_000 })).toBeNull();
        expect(restored).toHaveLength(0);
        expect(b.list().some((e) => e.track.gates[0]!.pos[0] === 4)).toBe(true);
        b.dispose();
    });

    it('a page that hides keeps its draft as before (only the confirmed Leave drops)', () => {
        const flown = track(0);
        cur = flown;
        const a = new DraftKeeper(host(), store, () => now);
        a.opened({ source: 'server', track: flown, madeAt: now - 3_600_000 });
        cur = track(6);
        a.changed('move');
        a.dispose(); // the editor closed by Esc or the page hid: the waiting draft is written, not dropped
        cur = flown;
        const b = new DraftKeeper(host(), store, () => now + 1000);
        expect(b.opened({ source: 'server', track: flown, madeAt: now - 3_600_000 })?.track.gates[0]!.pos[0]).toBe(6);
        b.dispose();
    });

    it('the editor hands exitEditor the drop', () => {
        const course = readFileSync(join(__dirname, '..', '..', '..', 'apps/fly/src/app/builtin/course.ts'), 'utf8');
        expect(course).toMatch(/exitEditor\(\{[^\n]*drop: \(\) => keeper\?\.beforeLoss\('exit-leave'\)/);
    });
});
