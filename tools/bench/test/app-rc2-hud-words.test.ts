// What the flight view says when a DJI controller goes and comes (app/builtin/hud.ts, installed as the page does): lost and back,
// but nothing after the page's own letting go with the motors off (devices/dji-away.ts).
import { expect, it, vi } from 'vitest';
import { FakeStorage } from '../../../packages/prefs/test/helpers';
import { fakeDocument, FakeElement } from './helpers/fake-dom';

it('lost, back after the motors ran, the old helper: said for 8 s; a quiet return: nothing', async () => {
    vi.stubGlobal('location', { search: '', pathname: '/en/fly/', href: 'http://127.0.0.1/en/fly/', origin: 'http://127.0.0.1' });
    vi.stubGlobal('document', fakeDocument());
    vi.stubGlobal('navigator', { languages: ['en'], language: 'en' });
    vi.stubGlobal('screen', { width: 1600, height: 900 });
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('localStorage', new FakeStorage());
    vi.stubGlobal('addEventListener', () => undefined);
    vi.stubGlobal('removeEventListener', () => undefined);
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('Element', FakeElement);
    vi.stubGlobal('HTMLElement', FakeElement);
    const { hud } = await import('../../../apps/fly/src/app/builtin/hud');
    const D = await import('../../../apps/fly/src/devices/dji-rc2-source');
    const said: string[] = [];
    const nothing = { on: () => () => undefined };
    hud.install({
        hud: { mount: () => undefined, flash: (s: string, ms: number) => said.push(`${ms} ${s}`) }, ui: new FakeElement('div'),
        menu: { add: () => undefined }, keys: nothing, events: nothing, controls: {}, scene: { id: 'x' }
    } as never);
    const rc = { onEnd: null as ((w: 'unplug' | 'error' | 'closed') => void) | null, onBack: null as ((q: boolean) => void) | null };
    D.tellWhenLost(rc);
    rc.onBack!(true);
    rc.onEnd!('closed');
    expect(said).toEqual([]);
    rc.onEnd!('unplug');
    rc.onBack!(false);
    const helper = { onEnd: null as ((w: 'unplug' | 'error' | 'closed') => void) | null };
    D.tellWhenLost(helper);
    helper.onEnd!('error');
    expect(said).toHaveLength(3);
    expect(said[0]).toMatch(/^8000 The DJI controller stopped sending/);
    expect(said[1]).toMatch(/^8000 The DJI controller is back\. The motors stay off/);
    expect(said[2]).toMatch(/^8000 The helper program stopped sending/);
});
