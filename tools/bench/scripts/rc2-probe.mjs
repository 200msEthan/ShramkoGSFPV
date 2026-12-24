// Lane rc2 page probe (docs/wip/rc2.md, stage 3): the DJI RC 2 on the simulator page.
//   usb      a fake navigator.usb with the owner's RC 2 (USB 2CA3:1021, interface 0 FF.43.01 with bulk 1 in/out,
//            interface 2 FF.42.01, as measured on 2026-11-13) that answers every DUML stick request with a DUML stick
//            reply (the recorded frame layout, values from the probe's hands). One press of the DJI button on the
//            Controls screen: the check screen of the recognised controller, no wizard; there the roll stick moves from
//            the centre to the right and the check screen's frames follow; Fly; the left stick goes up from the centre
//            and the drone climbs (+1 m or more, armed). +1 m and 2.5 s are the estimates of centre-throttle-probe.mjs.
//   refused  Windows before the one-time setup (docs/wip/rc2-setup.md): the same device whose claimInterface rejects.
//            One press: the setup screen with one green download button; then "the driver" comes (the device returns as
//            a new USBDevice object): the check screen by itself, no second press and no second chooser.
//   later    the RC 2 granted before: nothing saved: the check screen with no press; saved (the usb run's state): the
//            flight with no press; there the motors are started, it is unplugged (they stop) and plugged in again: its
//            frames go on by themselves, the motors stay off with the sticks in the centre until the left stick goes up.
//            Before that another window comes to the front: motors off and the sticks still, the page gives the controller back, looks
//            shortly every few seconds whether a stick moved, and has it again on return or by a moved stick, with no alarm; motors
//            on, it keeps it. Then the saved setup with the channel refused:
//            the screen that names a DJI program as the likely cause, and the page goes on once the channel is free.
//            That run has ?render=off (test-modes.ts): with the scan drawn on a machine without a graphics card every
//            frame is late, and the page then never takes a silent radio for stale.
//   shots    the device choice, the setup screen of each kind and the check screen at 1920x1080, 1366x768 and 844x390
//            in en and ru; the setup must fit the screen without scrolling and its green button be the largest thing.
//   bridge   (after usb, its saved setup) the old helper program (tools/rc-bridge) must be running on
//            ws://127.0.0.1:47310: with the page allowed to reach it the check screen or the flight comes with no press.
//            With BRIDGE_EXPECT=blocked (the page served with a CSP that lacks the helper's address) the pass is the
//            reverse: nothing connects and the browser logged a CSP refusal.
//            On an https base (the live site) the probe first grants Chrome's Local Network Access permission for the
//            site (grantLoopback: what a pilot's Allow does; lane rc2-lna) and records which call worked.
//   bridge-lna  (only when named) the small link on the setup screen while Chrome asks for that permission.
// Pass needs every check of every run. Against a build of origin/main (no RC 2 support) usb and refused must fail.
// Usage: node rc2-probe.mjs <base with the locale, e.g. http://localhost:5393/en> <out.json> [usb,refused,later,shots]
// later, shots and bridge read the usb run's saved setup (<out>-state.json): run usb first, or in the same call.
// Prints ONE last line of JSON {pass, checks}; exit 0 only on pass.
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pickHarnessBrowser } from './visual-browser.mjs';
const ROOT = fileURLToPath(new URL('../../../', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
const require = createRequire(ROOT + '/tools/bench/package.json');
const { chromium } = require('playwright');
const base = process.argv[2] ?? 'http://localhost:5393/en';
const outFile = process.argv[3] ?? ROOT + '/.cache/rc2-probe.json';
const only = process.argv[4] ? process.argv[4].split(',') : ['usb', 'refused', 'later', 'shots'];
const bridgeBlocked = process.env.BRIDGE_EXPECT === 'blocked';
const fakeAnswer = process.env.RC2_FAKE_ANSWER === 'timer' ? 'timer' : 'message';
const bridgePort = Number(process.env.RC2_BRIDGE_PORT) || 0;
// a machine without a graphics card draws a frame in 1-3 s (2026-12-24, GitHub), and the stick answers then come later
// than the 100 ms the page flies on. RC2_NO_GPU=1 draws less, with the page's own ?scale= and ?budget= (millions of
// splats, its least), a small window (not for the shots) and an animation frame every 600 ms at most; the screens and the controller's code are the same
const noGpu = process.env.RC2_NO_GPU === '1';
const drawing = noGpu ? '&scale=0.15&budget=0.25' : '';
const drawMs = noGpu ? 600 : 0;
// a helper on its own port is outside the page's CSP (it allows 47310 only): the probe's contexts then bypass the CSP
const ctxOpts = { viewport: noGpu ? { width: 844, height: 390 } : { width: 1600, height: 900 }, ...(bridgePort ? { bypassCSP: true } : {}) };
const RUN_LIMIT_MS = 120000; // a run takes 30-60 s (2026-11-13 runs); twice the longest is a hang
const scene = '887f27aa'; // open sky above the spawn (centre-throttle-probe.mjs)
mkdirSync(dirname(outFile), { recursive: true });

/** In the page, before the app: the system's name, navigator.usb with one fake RC 2 and hands that follow the wizard; WebSocket counted. */
function installFakeRc2(cfg) {
    const counts = { sockets: 0, requests: 0, replies: 0, claims: 0 };
    window.__rc2Probe = counts;
    if (cfg.drawMs) {
        // every callback asked for since the last frame runs in one real frame, at most one per drawMs
        const real = window.requestAnimationFrame.bind(window);
        let ids = 0, last = 0, due = false, asked = new Map();
        const frame = (t) => { due = false; last = performance.now(); const now = asked; asked = new Map(); for (const f of now.values()) f(t); };
        window.requestAnimationFrame = (f) => {
            asked.set(++ids, f);
            if (!due) { due = true; setTimeout(() => real(frame), Math.max(0, last + cfg.drawMs - performance.now())); }
            return ids;
        };
        window.cancelAnimationFrame = (id) => { asked.delete(id); };
    }
    const RealWS = window.WebSocket;
    // RC2_BRIDGE_PORT: the page's helper address (ws://127.0.0.1:47310/) goes to the probe's own helper port (the
    // owner's real helper may hold 47310; lane connect)
    window.WebSocket = class extends RealWS { constructor(u, ...a) { super(cfg.bridgePort ? String(u).replace(':47310/', `:${cfg.bridgePort}/`) : u, ...a); counts.sockets++; } };
    // DUML (packages/input/src/dji-duml.ts): CRC-8 seed 0x77 poly 0x8c, CRC-16 seed 0x3692 poly 0x8408, both reflected
    const table = (poly) => { const t = new Uint16Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ poly : c >>> 1; t[i] = c; } return t; };
    const T8 = table(0x8c), T16 = table(0x8408);
    const crc8 = (b, n) => { let c = 0x77; for (let i = 0; i < n; i++) c = T8[(b[i] ^ c) & 0xff]; return c; };
    const crc16 = (b, n) => { let c = 0x3692; for (let i = 0; i < n; i++) c = (c >>> 8) ^ T16[(b[i] ^ c) & 0xff]; return c & 0xffff; };
    const reply = (seq, values) => {
        const p = new Uint8Array(19); // payload byte 0 = 0, then (u16 value, channel index) x 6, as recorded
        for (let i = 0; i < 6; i++) { p[1 + i * 3] = values[i] & 0xff; p[2 + i * 3] = values[i] >> 8; p[3 + i * 3] = i + 1; }
        const n = 13 + p.length, b = new Uint8Array(n), v = new DataView(b.buffer);
        b[0] = 0x55; v.setUint16(1, n | (1 << 10), true); b[3] = crc8(b, 3);
        b[4] = 0x06; b[5] = 0x0a; v.setUint16(6, seq, true); b[8] = 0x80; b[9] = 0x06; b[10] = 0x01;
        b.set(p, 11); v.setUint16(n - 2, crc16(b, n - 2), true);
        return b;
    };
    // the hands: the wizard follower of hid-source-probe.mjs; after the wizard the probe sets window.__rc2Hands.fixed
    const SLEW = 2 / 150, STIR_MIN_MS = 1700, REACT_MS = 400;
    const FN = { throttle: 'T', yaw: 'R', roll: 'A', pitch: 'E' };
    let seed = 12345;
    const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 4294967296; };
    // the RC 2's left stick springs to the centre (all six at 1024 at rest, measured in stage 1): a hand that lets go of
    // the throttle leaves it in the middle, not at the bottom as on hid-source-probe.mjs's radios
    const REST_T = 0;
    const sticks = { A: 0, E: 0, T: REST_T, R: 0 }, want = { A: 0, E: 0, T: REST_T, R: 0 };
    const hands = { fixed: null };
    window.__rc2Hands = hands;
    let arm = false, seenKey = '', seenAt = 0, doKey = '', followT0 = 0, stirStop = false, offSeenAt = NaN, lastT = NaN;
    function follow(now) {
        const dt = Number.isNaN(lastT) ? 0 : Math.max(0, Math.min(100, now - lastT));
        lastT = now;
        const st = window.__gsfpv?.radio?.wizard?.state;
        if (st) {
            const k = st.stage ? `${st.id}/${st.stage}` : st.id;
            if (k !== seenKey) { seenKey = k; seenAt = now; }
            if (doKey !== seenKey && now - seenAt >= REACT_MS) { doKey = seenKey; stirStop = false; followT0 = now; offSeenAt = NaN; }
            const [id, stage] = doKey.split('/');
            const el = now - followT0;
            const centred = () => { want.A = 0; want.E = 0; want.R = 0; };
            if (id === 'stir') {
                arm = false;
                if (stage === 'active') {
                    if (el >= STIR_MIN_MS && st.can?.next) stirStop = true;
                    if (stirStop) { centred(); want.T = REST_T; }
                    else { const a = (el / 1000) * Math.PI * 2 * 0.6; want.A = Math.cos(a); want.E = Math.sin(a); want.R = Math.cos(a * 1.3); want.T = Math.sin(a * 1.3); }
                } else { centred(); want.T = REST_T; }
            } else if (id === 'centre') { centred(); want.T = REST_T; arm = false; }
            else if (id in FN) { centred(); if (id === 'throttle') want.T = REST_T; if (stage === 'active') want[FN[id]] = 1; }
            else if (id === 'arm') {
                if (stage === 'active') {
                    const back = st.armFlip?.phase === 'off';
                    if (back && Number.isNaN(offSeenAt)) offSeenAt = now;
                    if (!back) offSeenAt = NaN;
                    arm = !(back && now - offSeenAt >= REACT_MS);
                } else arm = false;
            }
        }
        const step = SLEW * dt;
        for (const q of 'AETR') { const d = want[q] - sticks[q]; sticks[q] += d > step ? step : d < -step ? -step : d; }
    }
    const values = () => {
        follow(performance.now());
        const f = hands.fixed;
        const ch = f ? [f.A, f.E, f.T, f.R, f.arm ? 1 : -1, -1] : [sticks.A + 0.02, sticks.E + 0.02, sticks.T + 0.02, sticks.R + 0.02, arm ? 1 : -1, -1];
        // roll, pitch, throttle, yaw, left dial (the arm switch the wizard asks for), right dial: raw 364..1684, centre 1024
        return ch.map((x, i) => Math.round(1024 + Math.max(-1, Math.min(1, x + (i < 4 && !f ? (rnd() * 2 - 1) * 0.005 : 0))) * 660));
    };
    const iface = (n, sub, eps) => ({ interfaceNumber: n, alternates: [{ interfaceClass: 0xff, interfaceSubclass: sub, interfaceProtocol: 1, endpoints: eps }] });
    const bulk = [{ endpointNumber: 1, direction: 'in', type: 'bulk' }, { endpointNumber: 1, direction: 'out', type: 'bulk' }];
    if (cfg.system) {
        const [name, platform] = { windows: ['Windows', 'Win32'], linux: ['Linux', 'Linux x86_64'], mac: ['macOS', 'MacIntel'] }[cfg.system];
        Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => ({ platform: name, mobile: false, brands: [], getHighEntropyValues: async () => ({ platform: name }) }), configurable: true });
        Object.defineProperty(Navigator.prototype, 'platform', { get: () => platform, configurable: true });
    }
    const queue = [];
    let wake = null;
    const pending = [];
    const mc = new MessageChannel();
    mc.port1.onmessage = () => { if (pending.length) queue.push(pending.shift()); wake?.(); };
    // the bus: `driver` = the browser may take the channel; a replug gives a new object, the old one only throws
    const bus = { driver: !cfg.refuse, granted: [], chooser: 0, silent: !!cfg.silent, foreign: !!cfg.foreign };
    window.__rc2Usb = bus;
    const gone = () => new DOMException('The device was disconnected.', 'NotFoundError');
    const makeDev = () => ({
        vendorId: 0x2ca3, productId: cfg.foreign ? 0x1020 : 0x1021, productName: cfg.foreign ? 'C5' : 'DJI RC 2', left: false, manufacturerName: 'DJI', opened: false, configuration: null,
        configurations: [{ configurationValue: 1, interfaces: [iface(0, 0x43, bulk), iface(2, 0x42, [])] }],
        async open() { if (this.left) throw gone(); this.opened = true; },
        async close() { this.opened = false; },
        async selectConfiguration(v) { this.configuration = { configurationValue: v }; },
        async claimInterface() { counts.claims++; if (!bus.driver) throw new DOMException('Unable to claim interface.', 'NetworkError'); },
        async releaseInterface() {},
        async transferOut(_ep, d) {
            if (this.left) throw gone();
            counts.requests++;
            if (bus.silent) return { status: 'ok', bytesWritten: d.length };
            const b = reply(d[6] | (d[7] << 8), bus.foreign ? [9999, 7, 7, 7, 7, 7] : values());
            // the answer arrives as a task of its own, as a USB completion does (a message, not a timer: in flight the
            // page ran timers about 9 times a second); the real answer time was not measured
            // RC2_FAKE_ANSWER=timer: the earlier fake, the answer 2 ms after its request (estimate)
            if (cfg.answer === 'timer') setTimeout(() => { queue.push(b); wake?.(); }, 2);
            else { pending.push(b); mc.port2.postMessage(0); }
            return { status: 'ok', bytesWritten: d.length };
        },
        async transferIn() {
            while (!queue.length && !this.left) await new Promise((r) => { wake = r; });
            if (this.left) throw gone();
            counts.replies++;
            const b = queue.shift();
            return { status: 'ok', data: new DataView(b.buffer) };
        }
    });
    let dev = makeDev();
    if (cfg.granted) bus.granted.push(dev);
    const usb = new EventTarget();
    const tell = (type, device) => { const e = new Event(type); e.device = device; usb.dispatchEvent(e); };
    usb.requestDevice = async () => { bus.chooser++; if (!bus.granted.includes(dev)) bus.granted.push(dev); return dev; };
    usb.getDevices = async () => bus.granted.slice();
    bus.open = () => dev.opened;
    bus.unplug = () => { const d = dev; d.left = true; d.opened = false; bus.granted = bus.granted.filter((x) => x !== d); wake?.(); tell('disconnect', d); };
    bus.plug = () => { queue.length = 0; dev = makeDev(); bus.granted.push(dev); tell('connect', dev); };
    // Windows put its driver on the channel: the controller comes back as a new device the browser may take
    bus.install = () => { bus.unplug(); bus.driver = true; bus.plug(); };
    Object.defineProperty(Navigator.prototype, 'usb', { get: () => usb, configurable: true });
}

const state = (page) => page.evaluate(() => {
    const g = window.__gsfpv;
    const hd = g?.session?.hud?.();
    const w = g?.radio?.wizard?.state;
    const src = g?.radio?.hid;
    return {
        wizard: w ? (w.stage ? `${w.id}/${w.stage}` : w.id) : null, profileKey: w?.profile?.deviceKey ?? null,
        key: src?.key ?? null, reports: src?.reports ?? null, badReports: src?.badReports ?? null,
        armed: !!hd?.armed, crashed: !!hd?.crashed, alt: hd?.altitude ?? null, radio: !!document.querySelector('.screen.radio'),
        probe: window.__rc2Probe, chooser: window.__rc2Usb?.chooser ?? null, axes: window.__rc2Axes ?? null,
        source: g?.controls?.source ?? null, sampleAge: g?.controls ? performance.now() - g.controls.lastSampleAt : null,
        throttle: g?.throttle ? (({ resolved, setting, centre, now }) => ({ resolved, setting, centre, now }))(g.throttle()) : null,
        card: (() => { const c = document.querySelector('.arm-card'); return c && !c.classList.contains('hidden') ? (c.querySelector('.reason')?.textContent ?? '').slice(0, 200) : null; })()
    };
});
/** the Controls screen is up (a page that connected by itself is already past the device choice) */
async function controlsUp(page) {
    await page.waitForFunction(() => window.__gsfpv?.status === 'ready' && (document.querySelector('.screen.radio .choice button') || window.__gsfpv?.radio?.wizard?.state), null, { timeout: 120000 });
}
/** the setup screen as the pilot sees it: what it offers, and whether it fits the screen without scrolling */
const panelOf = (page) => page.evaluate(() => {
    const p = document.querySelector('[data-testid=rc-setup]');
    if (!p) return { kind: null };
    const shown = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const inView = (e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; };
    const btns = [...p.querySelectorAll('a, button')].filter(shown);
    const area = (e) => { const r = e.getBoundingClientRect(); return r.width * r.height; };
    const main = [...p.querySelectorAll('.rc-setup-main > *, .rc-setup-say, h1')].filter(shown);
    return {
        kind: p.dataset.kind, state: p.dataset.state, text: p.innerText.replace(/\s+/g, ' ').slice(0, 900),
        href: p.querySelector('[data-action=rc-setup-get]')?.getAttribute('href') ?? null,
        steps: p.querySelectorAll('[data-testid=rc-setup-steps] li').length,
        greens: btns.filter((b) => b.classList.contains('primary')).length,
        deadEnd: !!p.querySelector('[data-action=usb-rc2-fly]'),
        big: btns.sort((a, b) => area(b) - area(a))[0]?.dataset.action ?? null,
        fits: [...p.querySelectorAll('*')].filter(shown).every(inView), mainFits: main.every(inView),
        bottom: Math.round(p.getBoundingClientRect().bottom)
    };
});
/** the frames the check screen gets: a tap on the HID source's frame callback */
const tapFrames = (page) => page.evaluate(() => {
    const src = window.__gsfpv?.radio?.hid;
    if (!src || src.__tapped) return !!src;
    const orig = src.onFrame;
    src.__tapped = true;
    src.onFrame = (f) => { window.__rc2Axes = Array.from(f.axes.slice(0, 6)).map((x) => Math.round(x * 100) / 100); orig?.(f); };
    // the gate's view every animation frame: the age of the last sample (Controls.lastSampleAt, what the 100 ms stale
    // rule reads), the frame interval (over 80 ms the tick calls it a stalled page) and the block reasons
    const w = { maxAge: 0, ageOver100: 0, maxFrame: 0, frames: 0, blocks: {}, last: NaN };
    window.__rc2Watch = w;
    const watch = () => {
        const now = performance.now();
        const c = window.__gsfpv?.controls;
        if (c) {
            const age = now - c.lastSampleAt;
            w.maxAge = Math.max(w.maxAge, age);
            if (age > 100) w.ageOver100++;
            if (c.block) w.blocks[c.block] = (w.blocks[c.block] ?? 0) + 1;
        }
        if (w.last === w.last) w.maxFrame = Math.max(w.maxFrame, now - w.last);
        w.last = now;
        w.frames++;
        requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
    return true;
});

/** progress on stderr with the seconds since start, so a hang shows its last step */
const T0 = Date.now();
const step = (s) => process.stderr.write(`[${((Date.now() - T0) / 1000).toFixed(1)}s] ${s}\n`);
const pick = pickHarnessBrowser({ expected: chromium.executablePath() }, false);
step('launch ' + JSON.stringify(pick.launch).slice(0, 200));
const browser = await chromium.launch({ ...pick.launch, headless: true });
step('launched ' + browser.version());
const out = { what: 'rc2-probe.mjs: the DJI RC 2 on the simulator page', base, at: new Date().toISOString(), browser: browser.version(), fakeAnswer, runs: {} };
const checks = {};
const errorsOf = {};
let usbCtx = null;

async function run(name, ctx, fn) {
    step(`${name}: new page`);
    const page = await ctx.newPage();
    step(`${name}: page open`);
    // the debugger is on before the page loads: a page stuck later still answers Debugger.pause (a V8 interrupt)
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Debugger.enable');
    curCdp = cdp;
    const errors = [];
    const csp = [];
    page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
    page.on('console', (m) => { if (/Content Security Policy|Refused to connect/i.test(m.text())) csp.push(m.text().slice(0, 300)); });
    const note = {};
    out.runs[name] = note;
    // a run that does not end in RUN_LIMIT_MS (a page whose main thread is stuck: page.evaluate never returns) is
    // stopped; the debugger pauses the page's script and records where it was
    let timer;
    const limit = new Promise((r) => { timer = setTimeout(() => r('hung'), RUN_LIMIT_MS); });
    let res;
    try { res = await Promise.race([fn(page, note, csp).then(() => 'done'), limit]); } catch (e) { note.threw = String(e?.message ?? e).slice(0, 300); checks[`${name}.ran`] = false; }
    clearTimeout(timer);
    if (res === 'hung') {
        checks[`${name}.ran`] = false;
        note.hung = true;
        step(`${name}: hung, profile and pause`);
        if (note.profiling) note.profile = await profileOf(cdp);
        step(`${name}: profile ${JSON.stringify(note.profile ?? null).slice(0, 1500)}`);
        // three looks 3 s apart: the same arguments in every look = one call that has not returned
        note.hungStack = [];
        for (let i = 0; i < 3; i++) {
            if (i) await new Promise((r) => setTimeout(r, 3000));
            note.hungStack.push(await stackOf(cdp));
            step(`${name}: stack ${i} ${JSON.stringify(note.hungStack[i]).slice(0, 900)}`);
        }
    }
    note.errors = errors;
    note.csp = csp;
    errorsOf[name] = errors;
    writeFileSync(outFile, JSON.stringify(out, null, 1));
    if (res !== 'hung') await page.screenshot({ path: outFile.replace(/\.json$/, `-${name}.png`) }).catch(() => undefined);
    await Promise.race([page.close(), new Promise((r) => setTimeout(r, 5000))]);
}
/** where the page's script is now: Debugger.pause through CDP, the top frames (10 s at most) */
let curCdp = null;
/** the page's CPU profile since Profiler.start: total ms, self ms of the top functions, ms under ground/sweep */
async function profileOf(cdp) {
    const stop = cdp.send('Profiler.stop').then(({ profile }) => {
        const dt = profile.timeDeltas, byId = new Map(profile.nodes.map((n) => [n.id, n]));
        const self = new Map(), parent = new Map();
        for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
        const under = { ground: 0, sweep: 0, onFrame: 0, total: 0 };
        for (let i = 0; i < profile.samples.length; i++) {
            const ms = (dt[i] ?? 0) / 1000, n = byId.get(profile.samples[i]);
            const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`;
            self.set(k, (self.get(k) ?? 0) + ms);
            under.total += ms;
            const seen = new Set();
            for (let id = n.id; id !== undefined; id = parent.get(id)) {
                const f = byId.get(id).callFrame.functionName;
                for (const w of ['ground', 'sweep', 'onFrame']) if (!seen.has(w) && f.includes(w)) { seen.add(w); under[w] += ms; }
            }
        }
        const top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${Math.round(v)} ${k}`);
        return { msUnder: Object.fromEntries(Object.entries(under).map(([k, v]) => [k, Math.round(v)])), top };
    });
    return Promise.race([stop, new Promise((r) => setTimeout(() => r('no profile in 15 s'), 15000))]).catch((e) => 'profile: ' + String(e?.message ?? e).slice(0, 200));
}
async function stackOf(cdp) {
    // the stack, and the numeric arguments of its top 6 frames (a craft position that blew up shows here)
    const paused = new Promise((r) => cdp.once('Debugger.paused', async (e) => {
        const frames = e.callFrames.slice(0, 14).map((f) => `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.location.lineNumber + 1}:${f.location.columnNumber + 1}`);
        const args = [];
        const now = await cdp.send('Debugger.evaluateOnCallFrame', { callFrameId: e.callFrames[0].callFrameId, returnByValue: true, expression: 'Math.round(performance.now())' }).catch(() => null);
        args.push(`page ms ${now?.result?.value}`);
        for (const f of e.callFrames.slice(0, 6)) {
            const v = await cdp.send('Debugger.evaluateOnCallFrame', { callFrameId: f.callFrameId, returnByValue: true, expression: 'JSON.stringify(Array.from(arguments).map((a) => typeof a === "number" ? String(a) : a && typeof a.length === "number" ? Array.from(a).slice(0, 16).map(String) : typeof a))' }).catch((x) => ({ result: { value: 'eval: ' + x.message } }));
            args.push(`${f.functionName}: ${String(v.result?.value).slice(0, 400)}`);
        }
        cdp.send('Debugger.resume').catch(() => undefined);
        r({ frames, args });
    }));
    cdp.send('Debugger.pause').catch(() => undefined);
    return Promise.race([paused, new Promise((r) => setTimeout(() => r('no pause in 10 s (not in script?)'), 10000))]);
}

if (only.includes('usb')) usbCtx = await browser.newContext(ctxOpts);

if (only.includes('usb')) {
    await usbCtx.addInitScript(installFakeRc2, { refuse: false, system: 'windows', answer: fakeAnswer, bridgePort, drawMs });
    await run('usb', usbCtx, async (page, note) => {
        await page.goto(`${base}/fly/?scene=${scene}&nowarn=1${drawing}&set.input.howToFly=false`, { waitUntil: 'load' });
        step('usb: loaded');
        await controlsUp(page);
        const t0 = Date.now();
        await page.locator('[data-action=radio-connect-dji]').click();
        note.path = [];
        let s = await state(page);
        while (Date.now() - t0 < 40000) {
            s = await state(page);
            if (note.path[note.path.length - 1] !== s.wizard) note.path.push(s.wizard);
            if (s.wizard === 'check') break;
            await page.waitForTimeout(50);
        }
        note.checkAfterMs = Date.now() - t0;
        step(`usb: ${s.wizard} after ${note.checkAfterMs} ms, path ${note.path.join(' > ')}`);
        checks['usb.checkScreen'] = s.wizard === 'check' && s.profileKey === 'hid:2ca3:1021:DJI RC 2:12:d' && s.key === s.profileKey && s.badReports === 0;
        checks['usb.noWizard'] = note.path.filter(Boolean).join() === 'check';
        checks['usb.onePress'] = s.chooser === 1;
        note.recognised = await page.evaluate(() => (document.querySelector('.screen.radio')?.innerText ?? '').match(/[^\n]*DJI RC 2[^\n]*/g)?.slice(0, 4) ?? null);
        checks['usb.recognised'] = !!note.recognised?.some((x) => /Recognised: DJI RC 2/.test(x));
        // the sticks move on the check screen: roll from the centre to the right
        await page.evaluate(() => { window.__rc2Hands.fixed = { A: 0, E: 0, T: 0, R: 0, arm: false }; });
        await tapFrames(page);
        await page.waitForTimeout(700);
        const rest = (await state(page)).axes;
        await page.evaluate(() => { window.__rc2Hands.fixed.A = 1; });
        // a frame can take over a second on a machine without a graphics card: wait for the value, not for a fixed time
        const tRoll = Date.now();
        let moved = null;
        do { await page.waitForTimeout(100); moved = (await state(page)).axes; } while (Math.abs((moved?.[0] ?? 0) - (rest?.[0] ?? 0)) <= 0.8 && Date.now() - tRoll < 8000);
        await page.waitForTimeout(300); // and any other value that moves with it
        moved = (await state(page)).axes;
        note.rollSeenMs = Date.now() - tRoll;
        await page.evaluate(() => { window.__rc2Hands.fixed.A = 0; });
        note.axesRest = rest;
        note.axesMoved = moved;
        const diff = rest && moved ? moved.map((v, i) => Math.abs(v - rest[i])) : [];
        // roll (the first value) moved by most of its travel, the others stayed
        checks['usb.sticksMoveOnCheck'] = diff.length === 6 && diff[0] > 0.8 && diff.filter((d) => d > 0.1).length === 1;
        await page.waitForTimeout(1200); // the check screen watches where the throttle rests
        await page.locator('[data-action=wizard-done]').click();
        await page.waitForFunction(() => !document.querySelector('.screen.radio'), null, { timeout: 15000 });
        await page.waitForTimeout(1500);
        const s0 = await state(page);
        step('usb: flying, climb starts');
        await curCdp.send('Profiler.enable');
        await curCdp.send('Profiler.start');
        note.profiling = true;
        // no arm switch: the centred style starts the motors with the stick
        await page.evaluate(() => { const w = window.__rc2Watch; if (w) Object.assign(w, { maxAge: 0, ageOver100: 0, maxFrame: 0, frames: 0, blocks: {}, replies0: window.__rc2Probe?.replies ?? 0, t0: performance.now() }); window.__rc2Hands.fixed.T = 0.6; });
        note.climb = [];
        for (let i = 0; i < (noGpu ? 60 : 10); i++) {
            await page.waitForTimeout(250);
            const x = await state(page);
            note.climb.push({ alt: x.alt, motors: x.throttle?.centre?.arm ?? null, crashed: x.crashed });
            if (noGpu && x.alt - s0.alt >= 1) break; // few frames, so the flight runs slower than the clock
        }
        const s1 = await state(page);
        note.profile = await profileOf(curCdp);
        note.profiling = false;
        step(`usb: climb done, profile ${JSON.stringify(note.profile).slice(0, 1200)}`);
        note.gateWatch = await page.evaluate(() => { const w = window.__rc2Watch; const c = window.__gsfpv?.lastCrash; return { ...w, last: undefined, repliesPerS: Math.round(((window.__rc2Probe?.replies ?? 0) - w.replies0) * 1000 / (performance.now() - w.t0)), lastCrash: c ? JSON.stringify(c).slice(0, 300) : null }; });
        note.start = { alt: s0.alt, armed: s0.armed, throttle: s0.throttle, card: s0.card };
        note.up = { alt: s1.alt, armed: s1.armed, crashed: s1.crashed, throttle: s1.throttle, card: s1.card };
        // the climb: motors on (centred style: centre.arm 'on') and +1 m over the start within the 2.5 s. The drone is not
        // asked to stay up: on 2026-11-13 it rose 3 m in 1.25 s and then came down in this scene (see docs/wip/rc2.md)
        const top = Math.max(...note.climb.map((c) => c.alt ?? -Infinity));
        note.topM = s0.alt === null ? null : top - s0.alt;
        checks['usb.climbs'] = s0.alt !== null && note.topM >= 1.0 && note.climb.some((c) => c.motors === 'on') && s0.throttle?.now === 'centred';
        note.probe = s1.probe;
    });
    checks['usb.noPageErrors'] = (errorsOf.usb ?? ['not run']).length === 0;
    // the saved setup of a returning RC 2 pilot, for connect-probe.mjs
    await usbCtx.storageState({ path: outFile.replace(/\.json$/, '-state.json') });
}

if (only.includes('refused')) {
    const ctx = await browser.newContext(ctxOpts);
    await ctx.addInitScript(installFakeRc2, { refuse: true, system: 'windows', answer: fakeAnswer, bridgePort, drawMs });
    await run('refused', ctx, async (page, note) => {
        await page.goto(`${base}/fly/?scene=${scene}&nowarn=1${drawing}&set.input.howToFly=false`, { waitUntil: 'load' });
        await controlsUp(page);
        await page.locator('[data-action=radio-connect-dji]').click();
        await page.waitForSelector('[data-testid=rc-setup]', { timeout: 10000 });
        note.panel = await panelOf(page);
        checks['refused.setupScreen'] = note.panel.kind === 'setup' && note.panel.steps === 3 && /\/releases\/download\/controller-setup-v[\d.]+\/ShramkoControllerSetup\.exe$/.test(note.panel.href ?? '');
        checks['refused.oneGreenButton'] = note.panel.greens === 1 && !note.panel.deadEnd;
        checks['refused.plainWords'] = !/bridge|python/i.test(note.panel.text);
        await page.waitForTimeout(3500);
        const s = await state(page);
        note.claims = s.probe.claims;
        checks['refused.watchesQuietly'] = s.probe.claims >= 3 && s.probe.claims <= 8 && s.chooser === 1 && s.radio && s.wizard === null;
        const t0 = Date.now();
        await page.evaluate(() => window.__rc2Usb.install());
        await page.waitForFunction(() => window.__gsfpv?.radio?.wizard?.state?.id === 'check', null, { timeout: 40000 });
        note.checkAfterDriverMs = Date.now() - t0;
        const b = await state(page);
        checks['refused.goesOnByItself'] = b.wizard === 'check' && b.key === 'hid:2ca3:1021:DJI RC 2:12:d' && b.chooser === 1;
        checks['refused.flyReady'] = await page.locator('[data-action=wizard-done]').isEnabled();
    });
    checks['refused.noPageErrors'] = (errorsOf.refused ?? ['not run']).length === 0;
    await ctx.close();
}

if (only.includes('later')) {
    const stateFile = outFile.replace(/\.json$/, '-state.json');
    const fresh = await browser.newContext(ctxOpts);
    await fresh.addInitScript(installFakeRc2, { refuse: false, granted: true, system: 'windows', answer: fakeAnswer, bridgePort, drawMs });
    await run('later-fresh', fresh, async (page, note) => {
        await page.goto(`${base}/fly/?scene=${scene}&nowarn=1${drawing}&set.input.howToFly=false`, { waitUntil: 'load' });
        await page.waitForFunction(() => window.__gsfpv?.radio?.wizard?.state?.id === 'check', null, { timeout: 90000 });
        const s = await state(page);
        note.chooser = s.chooser;
        checks['later.nothingSavedNoPress'] = s.wizard === 'check' && s.chooser === 0 && s.key === 'hid:2ca3:1021:DJI RC 2:12:d';
        // the browser's own word, not a played one: focus emulation off, another tab in front, and back
        // `open`: at every look within a second (the page's own short looks at the sticks end within half a second)
        const now = () => page.evaluate(async () => { let open = true; for (let i = 0; i < 50; i++) { open &&= window.__rc2Usb.open(); await new Promise((r) => setTimeout(r, 20)); } return { visible: document.visibilityState, focus: document.hasFocus(), open }; });
        const cdp = await fresh.newCDPSession(page);
        await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false });
        const tab = { before: await now() };
        const other = await fresh.newPage();
        await other.bringToFront();
        await page.waitForTimeout(4500);
        tab.away = await now();
        await other.close();
        await page.bringToFront();
        await page.waitForTimeout(1500);
        tab.back = await now();
        note.tab = tab;
        checks['later.realTabInFrontLetsGo'] = tab.before.open && !tab.away.focus && !tab.away.open;
        checks['later.realTabComesBack'] = tab.back.focus && tab.back.open;
    });
    await fresh.close();
    const known = await browser.newContext({ ...ctxOpts, storageState: stateFile });
    await known.addInitScript(installFakeRc2, { refuse: false, granted: true, system: 'windows', answer: fakeAnswer, bridgePort });
    await run('later', known, async (page, note) => {
        await page.goto(`${base}/fly/?scene=${scene}&nowarn=1&render=off&set.input.howToFly=false`, { waitUntil: 'load' });
        await page.waitForFunction(() => window.__gsfpv?.status === 'ready' && window.__gsfpv?.controls?.source === 'hid' && !document.querySelector('.screen.radio'), null, { timeout: 80000 });
        await page.waitForTimeout(1000);
        const s = await state(page);
        checks['later.fliesWithNoPress'] = s.chooser === 0 && !s.radio && s.sampleAge < 500;
        note.frameMs = await page.evaluate(() => new Promise((r) => { const t0 = performance.now(); let n = 0; const f = () => { if (++n < 60) requestAnimationFrame(f); else r(Math.round((performance.now() - t0) / 60)); }; requestAnimationFrame(f); }));
        const stick = (T) => page.evaluate((t) => { window.__rc2Hands.fixed = { A: 0, E: 0, T: t, R: 0, arm: false }; }, T);
        /** the left stick up until the motors run, then let go: the drone holds its height */
        const start = async () => {
            if ((await state(page)).crashed) { await page.keyboard.press('KeyR'); await page.waitForTimeout(1500); }
            await stick(0.6);
            for (let i = 0; i < 40 && !(await state(page)).armed; i++) await page.waitForTimeout(100);
            await page.waitForTimeout(400);
            await stick(0);
            await page.waitForTimeout(400);
            return state(page);
        };
        await stick(0);
        await page.waitForTimeout(500);
        // DJI's own program needs the controller (docs/wip/rc2-setup.md, "Version 1.1.0"). Playwright keeps every page "in front"
        // (its focus emulation), so the window's focus is played: document.hasFocus and the event, as a window that goes behind
        const front = (on) => page.evaluate((f) => { document.hasFocus = () => f; window.dispatchEvent(new Event(f ? 'focus' : 'blur')); }, on);
        const usbOpen = () => page.evaluate(() => window.__rc2Usb.open());
        const words = () => page.evaluate(() => document.body.innerText);
        const letGo = async () => { const t0 = Date.now(); while (await usbOpen() && Date.now() - t0 < 6000) await page.waitForTimeout(50); return await usbOpen() ? null : Date.now() - t0; };
        // a sample newer than the call: the last one before the page let go is young as well
        const fresh = async () => { const t = await page.evaluate(() => performance.now()); return page.waitForFunction((t0) => window.__gsfpv.controls.lastSampleAt > t0, t, { timeout: 6000 }).then(() => true, () => false); };
        note.away = { openBefore: await usbOpen(), letGoMs: null };
        await front(false);
        note.away.letGoMs = await letGo();
        // in view behind another window for 9 s, the sticks still: how long the page has the controller each time, and the gaps
        note.away.looks = await page.evaluate(() => new Promise((res) => {
            const spans = [], gaps = [];
            let open = window.__rc2Usb.open(), at = performance.now();
            const t0 = at, w = window.__gsfpv.controls, age0 = w.lastSampleAt;
            const k = setInterval(() => {
                const o = window.__rc2Usb.open(), now = performance.now();
                if (o !== open) { (open ? spans : gaps).push(Math.round(now - at)); open = o; at = now; }
                if (now - t0 > 9000) { clearInterval(k); res({ heldMs: spans, gapsMs: gaps.slice(1), framesToFlight: w.lastSampleAt !== age0 }); }
            }, 4);
        }));
        note.away.card = (await state(page)).card;
        const quietAway = !/DJI controller (stopped sending|is back)/.test(await words());
        const tBack = Date.now();
        await front(true);
        const back = await fresh();
        note.away.backMs = Date.now() - tBack;
        note.away.armed = 0;
        for (const t1 = Date.now(); Date.now() - t1 < 2000;) { if ((await state(page)).armed) note.away.armed++; await page.waitForTimeout(50); }
        const there = await state(page);
        note.away.after = { sampleAge: there.sampleAge, card: there.card };
        const L = note.away.looks;
        checks['later.awayLetsGo'] = note.away.openBefore && note.away.letGoMs !== null && /^Hold a stick out for about three seconds, or click here/.test(note.away.card ?? '');
        checks['later.awayShortLooks'] = L.heldMs.length >= 2 && Math.max(...L.heldMs) < 700 && L.gapsMs.length >= 1 && Math.min(...L.gapsMs) >= 2950 && !L.framesToFlight;
        checks['later.awayComesBack'] = back && await usbOpen() && there.sampleAge < 500 && !/Hold a stick out/.test(there.card ?? '') && note.away.armed === 0;
        // goggles on, another program in front: no click, the left stick brings it back, read when it is a little up; the rest of that
        // push starts nothing, the next one does
        await front(false);
        note.away.letGoAgainMs = await letGo();
        const tStick = Date.now();
        await stick(0.2);
        const byStick = await fresh();
        note.away.byStickMs = Date.now() - tStick;
        note.away.byStickArmed = 0;
        await page.waitForTimeout(250);
        for (const t1 = Date.now(); Date.now() - t1 < 1500;) { await stick(0.2 + 0.4 * Math.min(1, (Date.now() - t1) / 500)); if ((await state(page)).armed) note.away.byStickArmed++; await page.waitForTimeout(50); }
        await stick(0);
        await page.waitForTimeout(400);
        const before = await state(page);
        note.away.byStick = { open: await usbOpen(), sampleAge: before.sampleAge, card: before.card };
        checks['later.awayStickBringsBack'] = note.away.letGoAgainMs !== null && byStick && note.away.byStick.open && before.sampleAge < 500 && note.away.byStickArmed === 0 && !/Hold a stick out/.test(before.card ?? '');
        checks['later.awayNoAlarm'] = quietAway && !/DJI controller (stopped sending|is back)/.test(await words());
        const flying = await start();
        // the motors on, still behind the other window: nothing is taken away
        await page.waitForTimeout(11000); // longer than a flight paused in the air is held for (10 s)
        const inFlight = await state(page);
        note.away.inFlight = { open: await usbOpen(), armed: inFlight.armed, sampleAge: inFlight.sampleAge, focus: await page.evaluate(() => document.hasFocus()) };
        await front(true);
        checks['later.awayKeptInFlight'] = flying.armed && note.away.inFlight.open && inFlight.armed && inFlight.sampleAge < 500 && !note.away.inFlight.focus;
        note.flying = { armedBefore: before.armed, armed: flying.armed, alt: flying.alt, throttle: flying.throttle };
        checks['later.armedBeforeUnplug'] = !before.armed && flying.armed && flying.throttle?.now === 'centred';
        await page.evaluate(() => window.__rc2Usb.unplug());
        await page.waitForTimeout(2500);
        const off = await state(page);
        note.offSampleAge = off.sampleAge;
        checks['later.unplugStopsMotors'] = !off.armed;
        note.saysLost = await page.evaluate(() => /DJI controller stopped sending/.test(document.body.innerText));
        const t0 = Date.now();
        await page.evaluate(() => window.__rc2Usb.plug());
        await page.waitForFunction(() => performance.now() - window.__gsfpv.controls.lastSampleAt < 300, null, { timeout: 10000 }).catch(() => undefined);
        note.backAfterMs = Date.now() - t0;
        // every look for 3 s after the return, the sticks in the centre: the motors never run
        note.back = { looks: 0, armed: 0, topAlt: -Infinity };
        for (const t1 = Date.now(); Date.now() - t1 < 3000;) {
            const x = await state(page);
            note.back.looks++;
            if (x.armed) note.back.armed++;
            note.back.topAlt = Math.max(note.back.topAlt, x.alt ?? -Infinity);
            await page.waitForTimeout(50);
        }
        const on = await state(page);
        note.onSampleAge = on.sampleAge;
        note.saysBack = await page.evaluate(() => /DJI controller is back/.test(document.body.innerText));
        checks['later.replugStops'] = off.sampleAge > 2000 && note.saysLost;
        checks['later.replugGoesOn'] = on.sampleAge < 500 && note.saysBack && !on.radio && on.chooser === 0;
        checks['later.motorsStayOffAfterReturn'] = note.back.looks > 10 && note.back.armed === 0 && !on.armed;
        const again = await start();
        note.again = { armed: again.armed, alt: again.alt, crashed: again.crashed };
        checks['later.stickStartsMotorsAgain'] = again.armed;
    });
    await known.close();
    // the controller flew in this browser and Windows' driver is DJI's now: a DJI program is open, then closed
    const taken = await browser.newContext({ ...ctxOpts, storageState: stateFile });
    await taken.addInitScript(installFakeRc2, { refuse: true, granted: true, system: 'windows', answer: fakeAnswer, bridgePort, drawMs });
    await run('later-taken', taken, async (page, note) => {
        await page.goto(`${base}/fly/?scene=${scene}&nowarn=1${drawing}&set.input.howToFly=false`, { waitUntil: 'load' });
        await page.waitForSelector('[data-testid=rc-setup]', { timeout: 90000 });
        note.kind = await page.locator('[data-testid=rc-setup]').getAttribute('data-kind');
        note.text = (await page.locator('[data-testid=rc-setup]').innerText()).replace(/\s+/g, ' ').slice(0, 600);
        checks['later.takenSaysSo'] = note.kind === 'taken' && /A DJI program \(such as DJI Assistant 2\) or another tab may be using this controller.*If no update is running, restart the computer\./.test(note.text) && await page.locator('[data-action=rc-setup-anew]').isVisible();
        await page.evaluate(() => { window.__rc2Usb.driver = true; });
        await page.waitForFunction(() => window.__gsfpv?.radio?.wizard?.state?.id === 'check', null, { timeout: 40000 }).catch(() => undefined);
        const s = await state(page);
        note.wizard = s.wizard;
        checks['later.takenGoesOn'] = s.wizard === 'check' && s.chooser === 0;
    });
    await taken.close();
    // the same page for who pressed Undo, or has the old helper program: nothing to close, the button leads to the setup
    const undone = await browser.newContext({ ...ctxOpts, storageState: stateFile });
    await undone.addInitScript(installFakeRc2, { refuse: true, granted: true, system: 'windows', answer: fakeAnswer, bridgePort, drawMs });
    await run('later-undone', undone, async (page, note) => {
        await page.goto(`${base}/fly/?scene=${scene}&nowarn=1${drawing}&set.input.howToFly=false`, { waitUntil: 'load' });
        await page.locator('[data-action=rc-setup-anew]').click({ timeout: 90000 });
        await page.waitForTimeout(2500); // two looks of the page: the setup stays
        note.kind = await page.locator('[data-testid=rc-setup]').getAttribute('data-kind');
        note.href = await page.locator('[data-action=rc-setup-get]').getAttribute('href');
        await page.evaluate(() => { window.__rc2Usb.driver = true; });
        await page.waitForFunction(() => window.__gsfpv?.radio?.wizard?.state?.id === 'check', null, { timeout: 40000 }).catch(() => undefined);
        note.wizard = (await state(page)).wizard;
        checks['later.undoneFindsTheSetup'] = note.kind === 'setup' && /ShramkoControllerSetup\.exe$/.test(note.href ?? '') && note.wizard === 'check';
    });
    await undone.close();
    checks['later.noPageErrors'] = ['later', 'later-fresh', 'later-taken', 'later-undone'].flatMap((n) => errorsOf[n] ?? ['not run']).length === 0;
}

if (only.includes('shots')) {
    const dir = outFile.replace(/\.json$/, '-shots');
    mkdirSync(dir, { recursive: true });
    out.shots = [];
    const kinds = { setup: { refuse: true, system: 'windows' }, taken: { refuse: true, system: 'windows', known: true }, rights: { refuse: true, system: 'linux' }, busy: { refuse: true, system: 'mac' }, silent: { system: 'windows', silent: true }, differs: { system: 'windows', foreign: true }, check: { system: 'windows' } };
    for (const lang of ['en', 'ru']) for (const [w, hgt] of [[1920, 1080], [1366, 768], [844, 390]]) {
        for (const [kind, cfg] of Object.entries(kinds)) {
            // every size in both languages for the setup; the other kinds at the middle size, the check screen in en
            if (kind !== 'setup' && w !== 1366) continue;
            if (kind === 'check' && lang !== 'en') continue;
            const ctx = await browser.newContext({ ...ctxOpts, viewport: { width: w, height: hgt }, colorScheme: 'dark', ...(cfg.known ? { storageState: outFile.replace(/\.json$/, '-state.json') } : {}) });
            await ctx.addInitScript(installFakeRc2, { ...cfg, answer: fakeAnswer, bridgePort, drawMs });
            await run(`shots-${kind}-${lang}-${w}`, ctx, async (page, note) => {
                const b = base.replace(/\/en$/, `/${lang}`);
                await page.goto(`${b}/fly/?scene=${scene}&nowarn=1${drawing}&set.input.howToFly=false`, { waitUntil: 'load' });
                await controlsUp(page);
                await page.waitForTimeout(700);
                if (kind === 'setup') {
                    await page.screenshot({ path: `${dir}/choice-${lang}-${w}x${hgt}.png` });
                    note.choice = await page.evaluate(() => ['radio-connect', 'radio-connect-dji'].map((a) => { const r = document.querySelector(`[data-action=${a}]`).getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), inView: r.bottom <= innerHeight && r.right <= innerWidth }; }));
                    checks[`shots.choice.${lang}.${w}`] = note.choice.every((r) => r.inView) && Math.abs(note.choice[0].w - note.choice[1].w) <= 1;
                }
                await page.locator('[data-action=radio-connect-dji]').click();
                await page.waitForSelector(kind === 'check' ? '[data-action=wizard-done]' : `[data-testid=rc-setup][data-kind=${kind}]`, { timeout: 40000 });
                await page.waitForTimeout(500);
                await page.screenshot({ path: `${dir}/${kind}-${lang}-${w}x${hgt}.png` });
                if (kind === 'check') return;
                note.panel = await panelOf(page);
                out.shots.push({ kind, lang, w, fits: note.panel.fits, big: note.panel.big, bottom: note.panel.bottom });
                // the first screen holds the whole panel; on the phone held sideways at least the button, the steps and the status line
                checks[`shots.${kind}.${lang}.${w}.fits`] = w === 844 ? note.panel.mainFits : note.panel.fits;
                if (kind === 'setup') checks[`shots.${kind}.${lang}.${w}.greenLargest`] = note.panel.big === 'rc-setup-get';
                if (kind === 'setup' && w === 1366) {
                    // the pilot has pressed the download: the help line, the line about other tabs, still on the first screen
                    await ctx.route('https://github.com/**', (r) => r.abort());
                    await page.locator('[data-action=rc-setup-get]').click();
                    await page.bringToFront();
                    await page.waitForTimeout(300);
                    await page.screenshot({ path: `${dir}/setup-help-${lang}-${w}x${hgt}.png` });
                    const p = await panelOf(page);
                    note.helpBottom = p.bottom;
                    checks[`shots.setupHelp.${lang}.${w}.fits`] = p.fits && p.big === 'rc-setup-get' && await page.locator('[data-testid=rc-setup-other]').isVisible();
                }
            });
            checks[`shots.${kind}.${lang}.${w}.noPageErrors`] = (errorsOf[`shots-${kind}-${lang}-${w}`] ?? ['not run']).length === 0;
            await ctx.close();
        }
    }
}

/**
 * On an https base Chrome's Local Network Access check stands between the page and ws://127.0.0.1 (lane rc2-lna,
 * docs/wip/rc2-lna.md: Chrome 156 asks for 'loopback-network'). A pilot answers Chrome's prompt with Allow; headless
 * nobody does, so the probe grants it for the site's origin before the press. The first call that does not throw is
 * kept: CDP Browser.setPermission {name:'loopback-network'}, then Playwright's grantPermissions(['local-network-access'])
 * (measured on 2026-11-13: both open the socket; CDP 'local-network-access' or 'local-network' alone do not).
 * http://localhost bases need no grant (the check does not apply to a local page): nothing is called there.
 */
async function grantLoopback(page, note) {
    const origin = new URL(base).origin;
    if (!base.startsWith('https:')) { note.grant = 'not needed (http base)'; return; }
    const tried = [];
    const { targetInfo } = await curCdp.send('Target.getTargetInfo');
    const bcdp = await browser.newBrowserCDPSession();
    const calls = [
        ['cdp Browser.setPermission loopback-network', () => bcdp.send('Browser.setPermission', { permission: { name: 'loopback-network' }, setting: 'granted', origin, browserContextId: targetInfo.browserContextId })],
        ['playwright grantPermissions local-network-access', () => page.context().grantPermissions(['local-network-access'], { origin })]
    ];
    for (const [name, call] of calls) {
        try { await call(); note.grant = name; break; } catch (e) { tried.push(`${name}: ${String(e?.message ?? e).split('\n')[0].slice(0, 160)}`); }
    }
    note.grantTried = tried;
    if (!note.grant) note.grant = 'none worked';
}
/** in the page: what navigator.permissions says for the candidate names (an unknown name: its TypeError) */
const permStates = (page) => page.evaluate(async () => {
    const r = {};
    for (const n of ['local-network-access', 'local-network', 'loopback-network']) {
        try { r[n] = (await navigator.permissions.query({ name: n })).state; } catch (e) { r[n] = String(e?.name ?? e); }
    }
    return r;
});

// The page tries the old helper by itself only when Chrome lets it with no question: on an http base Chrome's answer
// for 'loopback-network' is 'prompt' (measured on 2026-11-13), so the probe answers it as 'granted' or 'prompt' or
// 'denied' in the page; while it is not granted the page's sockets go to a closed port, as Chrome blocks them.
const installFakeLna = ({ mode }) => {
    const st = new EventTarget();
    st.state = mode;
    const q = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = (d) => (d && d.name === 'loopback-network' ? Promise.resolve(st) : q(d));
    window.__lnaAllow = () => { st.state = 'granted'; st.dispatchEvent(new Event('change')); };
    const Inner = window.WebSocket;
    window.WebSocket = class extends Inner { constructor(u, ...r) { super(st.state === 'granted' ? u : 'ws://127.0.0.1:9/', ...r); } };
};
if (only.includes('bridge')) {
    const ctx = await browser.newContext({ ...ctxOpts, storageState: outFile.replace(/\.json$/, '-state.json') });
    await ctx.addInitScript(installFakeRc2, { refuse: true, system: 'windows', answer: fakeAnswer, bridgePort, drawMs });
    if (!base.startsWith('https:')) await ctx.addInitScript(installFakeLna, { mode: 'granted' });
    await run('bridge', ctx, async (page, note, csp) => {
        if (!bridgeBlocked) await grantLoopback(page, note);
        await page.goto(`${base}/fly/?scene=${scene}&nowarn=1${drawing}`, { waitUntil: 'load' });
        if (base.startsWith('https:')) note.permissions = await permStates(page);
        await page.waitForFunction(() => window.__gsfpv?.status === 'ready', null, { timeout: 120000 });
        await page.waitForFunction(() => window.__gsfpv?.controls?.source === 'hid' || !!window.__gsfpv?.radio?.wizard?.state, null, { timeout: bridgeBlocked ? 5000 : 15000 }).catch(() => undefined);
        const a = await state(page);
        note.reached = a.wizard ?? (a.source === 'hid' ? 'flight' : 'controls');
        note.sampleAge = a.sampleAge;
        if (bridgeBlocked) {
            checks['bridge.blockedStaysOnControls'] = note.reached === 'controls';
            checks['bridge.blockedByCsp'] = csp.some((m) => /ws:\/\/127\.0\.0\.1:47310/.test(m));
            return;
        }
        checks['bridge.connectsWithNoPress'] = (note.reached === 'check' || note.reached === 'flight') && a.chooser === 0;
        checks['bridge.cspQuiet'] = csp.length === 0;
    });
    checks['bridge.noPageErrors'] = (errorsOf.bridge ?? ['not run']).length === 0;
    await ctx.close();
}

// bridge-lna (only when named; lane rc2-lna): a pilot with a saved RC 2 setup, so the page tries the old helper by itself, but never
// so that Chrome would ask. 'prompt': no socket; allowed meanwhile: the next quiet try connects. 'denied': no socket. The helper
// must be running, as for 'bridge'.
if (only.includes('bridge-lna')) {
    for (const mode of ['prompt', 'denied']) {
        const ctx = await browser.newContext({ ...ctxOpts, storageState: outFile.replace(/\.json$/, '-state.json') });
        await ctx.addInitScript(installFakeRc2, { refuse: true, system: 'windows', answer: fakeAnswer, bridgePort, drawMs });
        await ctx.addInitScript(installFakeLna, { mode });
        const name = `bridge-lna-${mode}`;
        await run(name, ctx, async (page, note) => {
            await page.goto(`${base}/fly/?scene=${scene}&nowarn=1${drawing}`, { waitUntil: 'load' });
            await controlsUp(page);
            await page.waitForTimeout(5000);
            note.sockets = (await state(page)).probe.sockets;
            checks[`bridgeLna.${mode}NoSocket`] = note.sockets === 0;
            if (mode === 'denied') return;
            await page.evaluate(() => window.__lnaAllow());
            await page.waitForFunction(() => window.__gsfpv?.radio?.wizard?.state?.id === 'check', null, { timeout: 15000 }).catch(() => undefined);
            note.wizard = (await state(page)).wizard;
            checks['bridgeLna.allowedConnects'] = note.wizard === 'check';
        });
        checks[`bridgeLna.${mode}.noPageErrors`] = (errorsOf[name] ?? ['not run']).length === 0;
        await ctx.close();
    }
}
if (usbCtx) await usbCtx.close();
await browser.close();
const pass = Object.keys(checks).length > 0 && Object.values(checks).every(Boolean);
out.pass = pass;
out.checks = checks;
writeFileSync(outFile, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ pass, checks }));
process.exit(pass ? 0 : 1);
