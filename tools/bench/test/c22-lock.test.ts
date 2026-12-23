// Car 22: a release of the captured mouse the page made itself is never the pilot's Escape. The browser takes the lock away first and
// tells of it ('pointerlockchange') with its next frame. A flight that let the mouse go and asked for it again within that frame (a Fly
// by Sound lesson that opens its world, a course made at once) lost the mark 'ours'; since lane m93-fix a lost lock is played as the key
// Escape, so the lesson menu or the pause menu came up by itself. Seen on the live site after car 21: gap-sound-start,
// tutor-air-first-flight and tutor-say-start, 3 of 3 red.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
    const g = globalThis as Record<string, unknown>;
    g.location = { pathname: '/en/', search: '', href: 'http://localhost/en/' };
    g.document ??= { cookie: '', documentElement: { lang: '' } };
});

/** a browser: the lock goes or comes at once, the page is told when the test says so */
class Browser {
    readonly documentElement = { lang: '' };
    cookie = '';
    pointerLockElement: unknown = null;
    private on: ((e: unknown) => void)[] = [];
    private untold = 0;
    private asked: (() => void)[] = [];
    readonly canvas = { requestPointerLock: (): Promise<void> => new Promise((res) => this.asked.push(() => { this.pointerLockElement = this.canvas; this.untold++; res(); })) };
    addEventListener(type: string, fn: (e: unknown) => void): void { if (type === 'pointerlockchange') this.on.push(fn); }
    removeEventListener(): void { /* not used here */ }
    exitPointerLock(): void { this.pointerLockElement = null; this.untold++; }
    querySelector(): null { return null; }
    /** the next frame: every change so far is told */
    frame(): void { for (; this.untold > 0; this.untold--) for (const f of this.on) f({}); }
    async grant(): Promise<void> { for (const g of this.asked.splice(0)) g(); await new Promise((r) => setTimeout(r, 0)); }
}

let b: Browser;
const lost: number[] = [];
const held = async (): Promise<InstanceType<typeof import('../../../apps/fly/src/play/mouse-look')['MouseLook']>> => {
    const { MouseLook } = await import('../../../apps/fly/src/play/mouse-look');
    const look = new MouseLook({ target: b.canvas as unknown as HTMLElement, onMove: () => undefined, onLost: () => lost.push(1), held: () => false });
    void look.lock();
    await b.grant();
    b.frame();
    expect(look.locked).toBe(true);
    return look;
};
beforeEach(() => {
    b = new Browser();
    lost.length = 0;
    vi.stubGlobal('Element', class { requestPointerLock(): void { /* the browser has pointer lock */ } });
    vi.stubGlobal('document', b);
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('the page lets the mouse go and takes it back within one frame', () => {
    it('told between the two: not lost; the pilot\'s own Escape after it is', async () => {
        const look = await held();
        look.unlock();
        void look.lock();
        b.frame();
        await b.grant();
        b.frame();
        expect(look.locked).toBe(true);
        expect(lost).toEqual([]);
        b.exitPointerLock();
        b.frame();
        expect(lost).toEqual([1]);
    });

    it('both told when the new lock is held: not lost; the pilot\'s own Escape after it is', async () => {
        const look = await held();
        look.unlock();
        void look.lock();
        await b.grant();
        b.frame();
        expect(look.locked).toBe(true);
        expect(lost).toEqual([]);
        b.exitPointerLock();
        b.frame();
        expect(lost).toEqual([1]);
    });

    it('three lessons in a row, and the last release has no new lock: never lost', async () => {
        const look = await held();
        for (let i = 0; i < 3; i++) {
            look.unlock();
            void look.lock();
            if (i % 2) b.frame();
            await b.grant();
            b.frame();
        }
        look.unlock();
        b.frame();
        expect(lost).toEqual([]);
    });

    it('the pilot\'s Escape and the page\'s ask in one frame: the Escape is told', async () => {
        const look = await held();
        b.exitPointerLock();
        void look.lock();
        b.frame();
        expect(lost).toEqual([1]);
    });
});

describe('app/escape.ts lockLost', () => {
    class Key { constructor(readonly type: string, readonly o: { code: string }) {} }
    const run = async (again: boolean): Promise<string[]> => {
        const sent: string[] = [];
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
        try {
            vi.stubGlobal('KeyboardEvent', Key);
            const page = { hasFocus: () => true, activeElement: null, pointerLockElement: null as unknown, body: { dispatchEvent: (e: Key) => { sent.push(e.type); return true; } }, querySelector: () => null };
            vi.stubGlobal('document', page);
            const { EscapeRule } = await import('../../../apps/fly/src/app/escape');
            new EscapeRule(() => false).lockLost(() => sent.push('other'));
            if (again) page.pointerLockElement = {};
            vi.advanceTimersByTime(1000);
        } finally { vi.useRealTimers(); }
        return sent;
    };
    it('the page holds the mouse again a moment later: no press', async () => { expect(await run(true)).toEqual([]); });
    it('the mouse stays free: the press', async () => { expect(await run(false)).toEqual(['keydown', 'keyup']); });
});
