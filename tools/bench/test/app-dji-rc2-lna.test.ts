// Lane rc2-lna (docs/wip/rc2-lna.md): the RC bridge from the public https site and Chrome's Local Network Access
// question ("may this site reach apps on this device"). Measured on Chrome 156: the permission that decides
// ws://127.0.0.1 is 'loopback-network'; without it the socket fails with ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS.
//  - Rc2BridgeDevice asks navigator.permissions first: 'denied' fails at once with no socket; 'prompt' tells the page
//    (asking) and connects; a failed attempt while the question is open waits for the answer and connects again at
//    once on Allow (one press); a refusal then is 'denied'; 'granted' or a browser that knows none of the names:
//    connects as before, no asking line.
//  - the helper watch (devices/helper-watch.ts): by itself it never makes Chrome ask, 'prompt' and 'denied' make no connection;
//    asked by the pilot, the page says that Chrome is asking, and Allow connects without a second press.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeStorage } from '../../../packages/prefs/test/helpers';
import { fakeDocument } from './helpers/fake-dom';

type BridgeMod = typeof import('../../../apps/fly/src/devices/dji-rc2-bridge');
type WatchMod = typeof import('../../../apps/fly/src/devices/helper-watch');
let R: BridgeMod, W: WatchMod;

class FakeSocket {
    static made: FakeSocket[] = [];
    onopen: ((e: unknown) => void) | null = null;
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onerror: ((e: unknown) => void) | null = null;
    onclose: ((e: unknown) => void) | null = null;
    closed = false;
    constructor(readonly url: string) { FakeSocket.made.push(this); }
    close(): void { this.closed = true; }
    say(m: unknown): void { this.onmessage?.({ data: JSON.stringify(m) }); }
    refuse(): void { this.onerror?.({}); this.onclose?.({}); }
    values(): void { this.onopen?.({}); this.say({ v: [1024, 1024, 1024, 1024, 1024, 1024] }); }
}

class FakePerm {
    private readonly fns = new Set<() => void>();
    constructor(public state: string) {}
    addEventListener(_t: 'change', fn: () => void): void { this.fns.add(fn); }
    removeEventListener(_t: 'change', fn: () => void): void { this.fns.delete(fn); }
    set(s: string): void { this.state = s; for (const fn of [...this.fns]) fn(); }
    get listeners(): number { return this.fns.size; }
}
/** navigator.permissions that knows only `known` (others: TypeError, as Chrome does for an unknown name) */
function perms(perm: FakePerm, known: string[] = ['loopback-network']) {
    const asked: string[] = [];
    return {
        asked,
        query: async ({ name }: { name: string }) => {
            asked.push(name);
            if (!known.includes(name)) throw new TypeError(`The provided value '${name}' is not a valid enum value`);
            return perm;
        }
    };
}

beforeAll(async () => {
    vi.stubGlobal('location', { search: '?rcbridge=1', pathname: '/en/fly/', href: 'https://gsfpv.example/en/fly/?rcbridge=1', origin: 'https://gsfpv.example' });
    vi.stubGlobal('document', fakeDocument());
    vi.stubGlobal('navigator', { languages: ['en'], language: 'en' });
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('localStorage', new FakeStorage());
    vi.stubGlobal('WebSocket', FakeSocket);
    R = await import('../../../apps/fly/src/devices/dji-rc2-bridge');
    W = await import('../../../apps/fly/src/devices/helper-watch');
});

const flush = async (n = 8): Promise<void> => { for (let i = 0; i < n; i++) await Promise.resolve(); };
const outcome = (p: Promise<void>) => { const r = { v: 'pending' }; p.then(() => { r.v = 'opened'; }, (e: { why?: string }) => { r.v = e.why ?? String(e); }); return r; };

describe('Rc2BridgeDevice and the Local Network Access question', () => {
    it('denied: fails with denied and makes no socket', async () => {
        FakeSocket.made = [];
        const d = new R.Rc2BridgeDevice({ permissions: perms(new FakePerm('denied')) });
        const asking = vi.fn();
        const r = outcome(d.open(asking));
        await flush();
        expect(r.v).toBe('denied');
        expect(FakeSocket.made).toHaveLength(0);
        expect(asking).not.toHaveBeenCalled();
    });

    it('prompt: says it is asking, connects; a refused attempt waits for the answer and Allow connects at once', async () => {
        FakeSocket.made = [];
        const perm = new FakePerm('prompt');
        const p = perms(perm);
        const d = new R.Rc2BridgeDevice({ permissions: p });
        const asking = vi.fn();
        const r = outcome(d.open(asking));
        await flush();
        expect(p.asked[0]).toBe('loopback-network');
        expect(asking).toHaveBeenCalledTimes(1);
        expect(FakeSocket.made).toHaveLength(1); // the attempt is what makes Chrome ask
        FakeSocket.made[0].refuse();
        await flush();
        expect(r.v).toBe('pending'); // the question is open: no "does not answer" yet
        perm.set('granted');
        await flush();
        expect(FakeSocket.made).toHaveLength(2);
        FakeSocket.made[1].values();
        await flush();
        expect(r.v).toBe('opened');
        expect(perm.listeners).toBe(0);
        await d.close();
    });

    it('prompt, then the pilot blocks it: denied; the socket opening while asking needs no second attempt', async () => {
        FakeSocket.made = [];
        const perm = new FakePerm('prompt');
        const r = outcome(new R.Rc2BridgeDevice({ permissions: perms(perm) }).open());
        await flush();
        FakeSocket.made[0].refuse();
        await flush();
        perm.set('denied');
        await flush();
        expect(r.v).toBe('denied');
        expect(FakeSocket.made).toHaveLength(1);
        const held = outcome(new R.Rc2BridgeDevice({ permissions: perms(new FakePerm('prompt')) }).open());
        await flush();
        FakeSocket.made[1].values();
        await flush();
        expect(held.v).toBe('opened');
        expect(FakeSocket.made).toHaveLength(2);
    });

    it('granted, or a browser that knows none of the names: connects as before, no asking; granted + no bridge: nobridge', async () => {
        FakeSocket.made = [];
        const asking = vi.fn();
        const old = perms(new FakePerm('prompt'), []);
        const a = outcome(new R.Rc2BridgeDevice({ permissions: old }).open(asking));
        await flush();
        expect(old.asked).toEqual(['loopback-network', 'local-network-access']);
        FakeSocket.made[0].refuse();
        await flush();
        expect(a.v).toBe('nobridge');
        const g = outcome(new R.Rc2BridgeDevice({ permissions: perms(new FakePerm('granted'), ['local-network-access']) }).open(asking));
        await flush();
        FakeSocket.made[1].refuse();
        await flush();
        expect(g.v).toBe('nobridge');
        expect(asking).not.toHaveBeenCalled();
    });
});

describe('the helper watch while Chrome asks', () => {
    it('while Chrome would ask: no connection, so no question; allowed elsewhere meanwhile: it connects', async () => {
        FakeSocket.made = [];
        const perm = new FakePerm('prompt');
        const flown: unknown[] = [];
        const w = new W.HelperWatch({ everyMs: 5, permissions: perms(perm), ready: (d) => flown.push(d), device: () => new R.Rc2BridgeDevice({ permissions: perms(perm) }) });
        w.start();
        await new Promise((r) => setTimeout(r, 40));
        expect(FakeSocket.made).toHaveLength(0);
        perm.set('granted');
        for (let i = 0; i < 100 && !FakeSocket.made.length; i++) await new Promise((r) => setTimeout(r, 5));
        FakeSocket.made[0].values();
        await flush();
        expect(flown).toHaveLength(1);
        w.stop();
    });
    it('asked by the pilot: the page is told that Chrome is asking; Allow connects without a second press, and the word goes away', async () => {
        FakeSocket.made = [];
        const perm = new FakePerm('prompt');
        const flown: unknown[] = [];
        const asking: boolean[] = [];
        const w = new W.HelperWatch({ permissions: perms(perm), ready: (d) => flown.push(d), asking: (on) => asking.push(on), device: () => new R.Rc2BridgeDevice({ permissions: perms(perm) }) });
        w.start(true);
        await flush();
        expect(asking).toEqual([true]);
        FakeSocket.made[0].refuse();
        await flush();
        expect(flown).toHaveLength(0);
        perm.set('granted');
        await flush();
        FakeSocket.made[1].values();
        await flush();
        expect(flown).toHaveLength(1);
        expect(asking).toEqual([true, false]);
        w.stop();
    });
    it('denied: no connection at all', async () => {
        FakeSocket.made = [];
        const w = new W.HelperWatch({ permissions: perms(new FakePerm('denied')), ready: () => undefined });
        w.start(true);
        await flush();
        w.stop();
        expect(FakeSocket.made).toHaveLength(0);
    });
});
