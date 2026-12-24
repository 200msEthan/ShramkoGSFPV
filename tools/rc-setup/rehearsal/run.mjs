// The rehearsal: ShramkoControllerSetup.exe, a virtual DJI controller (virtual-controller.mjs over USB/IP) and the machine's
// real Google Chrome, step by step. Only for a test machine with the USB/IP client installed (.github/workflows/
// rc2-rehearsal.yml installs it): it changes drivers, installs a service, writes a Chrome policy and trusts a test
// certificate. It refuses to run anywhere else.
//
//   node tools/rc-setup/rehearsal/run.mjs --exe <ShramkoControllerSetup.exe> --out <folder> [--steps a,b] [--skip-setup]
//        [--libusb <folder of the unpacked libusb-win32 archive>] [--site <folder of a release build>]
//
// --steps       only these steps (see the lists at the end; "core" is the owner's story from the refusal to the second Undo,
//               "allTurns" the changes between DJI's programs and the simulator, "part" what is installed and removed)
// --skip-setup  the negative control: everything as always, only the program is never run. The run must fail.
// --stop-service  the second negative control: the service is stopped after Setup, so the step "turns" must fail
// --site        the steps "site" and "siteDriver" open this release build of the simulator with the same virtual controller
// Result: <out>/result.json, one line per step on the screen, exit code 0 only when every step passed.

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { benchHeadless } from '../../bench/src/chrome.mjs';
import { turnsSteps } from './turns-steps.mjs';
import { UsbipServer, VirtualController } from './virtual-controller.mjs';

const HERE = fileURLToPath(new URL('./', import.meta.url)), ROOT = resolve(HERE, '../../..');
const arg = (name) => { const i = process.argv.indexOf(name); return i < 0 ? null : process.argv[i + 1]; };
const EXE = resolve(arg('--exe') ?? join(ROOT, 'tools/rc-setup/bin/Release/net48/ShramkoControllerSetup.exe'));
const OUT = resolve(arg('--out') ?? join(ROOT, '.cache/rc2-rehearsal'));
const LIBUSB = arg('--libusb') && resolve(arg('--libusb')), SITE = arg('--site') && resolve(arg('--site'));
const SKIP_SETUP = process.argv.includes('--skip-setup');
const PORT = 47400, RC2 = 0x1021, C5 = 0x1020;
const GUID = '{7D3B0E52-6C1E-4B0B-9B8A-2F1D6E4C9A10}';
const USBIP = 'C:\\Program Files\\USBip\\usbip.exe';
// what the program's window must say, per language: [asks, found, button, done, undo, undone]; partly: the same without the first
const WORDS = JSON.parse(readFileSync(join(HERE, 'locales/window-words.json'), 'utf8'));

if (process.platform !== 'win32' || process.env.GITHUB_ACTIONS !== 'true' || process.env.RUNNER_ENVIRONMENT !== 'github-hosted') {
    console.error('This rehearsal changes drivers and settings of the computer it runs on. It runs only on a GitHub-hosted Windows machine.');
    process.exit(4);
}
mkdirSync(OUT, { recursive: true });

// ---- helpers -----------------------------------------------------------------------------------------------------------------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const lines = [];
const log = (s) => { const l = `${((Date.now() - t0) / 1000).toFixed(1).padStart(7)}s  ${s}`; lines.push(l); console.log(l); };

/** Runs a program without blocking the virtual controller, which lives in this process. */
function sh(cmd, args, { limit = 120000 } = {}) {
    return new Promise((ok) => {
        const p = spawn(cmd, args, { windowsHide: false });
        const out = [], err = [];
        const timer = setTimeout(() => { err.push(Buffer.from(`\n[stopped after ${limit} ms]`)); p.kill(); }, limit);
        p.stdout.on('data', (d) => out.push(d));
        p.stderr.on('data', (d) => err.push(d));
        p.on('error', (e) => { clearTimeout(timer); ok({ code: -1, out: '', err: e.message }); });
        p.on('close', (code) => { clearTimeout(timer); ok({ code, out: Buffer.concat(out).toString('utf8'), err: Buffer.concat(err).toString('utf8') }); });
    });
}
const ps = (script, o) => sh('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', `$ProgressPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; ${script}`], o);

let runs = 0;
/** Runs the program and reads its JSON; every run is kept in the result. */
async function setup(...args) {
    const at = Date.now(), r = await sh(EXE, args);
    let json = null;
    try { json = JSON.parse(r.out); } catch { /* checked by the steps */ }
    const run = { n: ++runs, args, code: r.code, ms: Date.now() - at, json, ...(json ? {} : { out: r.out.slice(0, 2000), err: r.err.slice(0, 2000) }) };
    result.programRuns.push(run);
    if (args[0] !== '--status') log(`   program ${args.join(' ')}: exit ${r.code}, ${json?.outcome ?? 'no JSON'}${json?.answered ? ', answered ' + json.sticks : ''} (${run.ms} ms)${json?.why ? ' | ' + json.why : ''}`);
    return run;
}
const status = async () => (await setup('--status')).json;

/** Waits until the program's status is as asked; the last status either way. */
async function until(good, what, limit = 40000) {
    const at = Date.now();
    let s;
    do {
        s = await status();
        if (s && good(s)) { log(`   ${what} after ${Date.now() - at} ms`); return s; }
        await sleep(400);
    } while (Date.now() - at < limit);
    throw new Error(`not in ${limit} ms: ${what}; status ${JSON.stringify(s)}`);
}

/** Every device Windows has now, asked without the program: id -> "class | service | problem". */
async function tree() {
    const r = await ps("Get-CimInstance Win32_PnPEntity | ForEach-Object { '{0}\t{1} | {2} | {3}' -f $_.DeviceID,$_.PNPClass,$_.Service,$_.ConfigManagerErrorCode }");
    return new Map(r.out.split(/\r?\n/).filter(Boolean).map((l) => l.split('\t')));
}
function difference(a, b) {
    const d = {};
    for (const [k, v] of b) if (a.get(k) !== v) d[k] = `${a.get(k) ?? '(absent)'} -> ${v}`;
    for (const [k, v] of a) if (!b.has(k)) d[k] = `${v} -> (absent)`;
    return d;
}

const usbip = new UsbipServer({ log: (s) => log(`   usb: ${s}`) });
async function attach(busid) {
    // Windows' question about a device takes its time; the client answers when the device is on the bus
    usbip.cable(busid, true);
    const r = await sh(USBIP, ['attach', '-r', '127.0.0.1', '-b', busid], { limit: 60000 });
    if (r.code !== 0 && !usbip.attached(busid)) throw new Error(`usbip attach: exit ${r.code} ${r.out} ${r.err}`);
    log(`   attached ${busid}: ${r.out.trim().split(/\r?\n/).pop()}`);
}
async function detachAll() {
    for (const busid of usbip.ports.keys()) usbip.cable(busid, false);
    const r = await sh(USBIP, ['detach', '--all'], { limit: 60000 });
    log(`   detach all: exit ${r.code} ${(r.out + r.err).trim().replace(/\s+/g, ' ').slice(0, 200)}`);
}

const result = { ok: false, chromeMissedPlugIns: 0, skipSetup: SKIP_SETUP, machine: {}, steps: [], programRuns: [] };
const save = () => { writeFileSync(join(OUT, 'result.json'), JSON.stringify(result, null, 1)); writeFileSync(join(OUT, 'log.txt'), lines.join('\n') + '\n'); };

/** Facts and checks of the step that runs now. A failed check fails the step, the next checks still run. */
let step = null;
const note = (name, value) => { step.facts[name] = value; log(`   ${name}: ${typeof value === 'string' ? value : JSON.stringify(value)}`); };
function check(name, good, detail = '') {
    step.checks.push({ name, ok: !!good, ...(good ? {} : { detail: typeof detail === 'string' ? detail : JSON.stringify(detail) }) });
    log(`   ${good ? 'ok  ' : 'FAIL'} ${name}${good ? '' : ': ' + (typeof detail === 'string' ? detail : JSON.stringify(detail))}`);
    return !!good;
}

// ---- the real browser ----------------------------------------------------------------------------------------------------------

const require = createRequire(join(ROOT, 'tools/bench/package.json'));
let context = null, page = null, codec = null;

function serve() {
    codec = require('esbuild').buildSync({ entryPoints: [join(ROOT, 'packages/input/src/dji-duml.ts')], bundle: true, format: 'esm', write: false }).outputFiles[0].text;
    const s = createServer((q, a) => {
        const path = q.url.split('?')[0];
        if (path === '/') { a.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); a.end(readFileSync(join(HERE, 'page.html'))); }
        else if (path === '/dji-duml.js') { a.writeHead(200, { 'content-type': 'text/javascript' }); a.end(codec); }
        else { a.writeHead(404); a.end(); }
    });
    return new Promise((ok) => s.listen(PORT, '127.0.0.1', () => ok(s)));
}

/** The permission a pilot gives in Chrome's chooser, given here by Chrome's own policy for these addresses. */
async function allowInChrome(ports) {
    const v = JSON.stringify([{ devices: [{ vendor_id: 0x2ca3, product_id: RC2 }, { vendor_id: 0x2ca3, product_id: C5 }, { vendor_id: 0x2ca3, product_id: 0x0020 }], urls: ports.map((p) => `http://localhost:${p}`) }]);
    const r = await ps(`New-Item -Force -Path 'HKLM:\\SOFTWARE\\Policies\\Google\\Chrome' | Out-Null; Set-ItemProperty -Path 'HKLM:\\SOFTWARE\\Policies\\Google\\Chrome' -Name WebUsbAllowDevicesForUrls -Type String -Value '${v}'`);
    if (r.code !== 0) throw new Error(`Chrome policy: ${r.err}`);
}

async function chrome() {
    if (context) return;
    const { chromium } = require('playwright');
    context = await chromium.launchPersistentContext(join(OUT, 'chrome-profile'), {
        // Chrome's own list of devices exists only in a window: the workflow sets BENCH_VISIBLE=1 (tools/bench/src/chrome.mjs)
        channel: 'chrome', headless: benchHeadless(), viewport: { width: 1000, height: 640 },
        // software drawing: these machines have no graphics card
        args: ['--no-first-run', '--no-default-browser-check', '--enable-unsafe-swiftshader', `--log-file=${join(OUT, 'chrome.log')}`, '--enable-logging', '--vmodule=*usb*=2']
    });
    page = context.pages()[0] ?? await context.newPage();
    await page.goto(`http://localhost:${PORT}/`);
    await page.waitForFunction(() => window.rc);
    result.machine.chrome = context.browser()?.version() ?? await page.evaluate(() => navigator.userAgent.match(/Chrome\/([\d.]+)/)?.[1]);
    log(`   Chrome ${result.machine.chrome}`);
}
/** Calls the page; a call that never comes back fails here instead of stopping the rehearsal. */
const rc = (name, ...a) => {
    let timer;
    const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error(`the page did not answer ${name}(${a}) in 120 s`)), 120000); });
    return Promise.race([page.evaluate(([n, args]) => window.rc[n](...args), [name, a]), late]).finally(() => clearTimeout(timer));
};
/** The page holds nothing any more; a claim that Chrome keeps open ends only with a new page. */
async function letGo() {
    if (!page || await rc('letGo')) return;
    await page.reload();
    await page.waitForFunction(() => window.rc);
    log('   the page was loaded again (its claim was still pending)');
}

/** The device once the browser lists it, or null after the limit. */
async function listed(product, limit) {
    const at = Date.now();
    for (;;) {
        const d = await rc('take', product);
        if (d || Date.now() - at > limit) return d;
        await sleep(100);
    }
}
/** The cable of a bus id out, and in again after a moment. */
async function replugged(busid, pause = 0) {
    const n = (s) => s.controllers.length, was = n(await status());
    usbip.unplug(busid);
    await until((x) => n(x) < was, `${busid} has left`);
    await sleep(pause);
    await attach(busid);
}
/**
 * The page finds the controller. Chrome looks at a new device once, in the moment it comes; when Windows is still adding the
 * device's channels just then, Chrome drops it and lists it only after the next plug-in (seen on Windows Server 2025, its log:
 * "SetupDiGetDeviceProperty ... The data area passed to a system call is too small"). Then the cable goes out and in, as a
 * person would do, and the miss is counted in the result.
 */
async function take(product = RC2, limit = 8000) {
    for (let round = 0; ; round++) {
        const d = await listed(product, limit);
        if (d) return d;
        if (round === 3) throw new Error(`the browser does not list the controller: ${JSON.stringify(await rc('list'))}`);
        result.chromeMissedPlugIns++;
        log('   Chrome missed this plug-in: the cable goes out and in again');
        await replugged(product === C5 ? '1-3' : '1-1', 1000);
    }
}

function flies(r, name = 'the sticks arrive in the page') {
    note('sticks', r);
    const whole = r.perSecond.slice(0, -1); // the last second is cut short
    return check(name, r.error === null && r.answers > 0 && r.bad === 0 && whole.length > 0 && whole.every((n) => n > 0), r);
}

// ---- the steps --------------------------------------------------------------------------------------------------------------------

let rc2 = null; // the virtual RC 2 on bus id 1-1
const channel = (s, n = 0) => s.controllers[0]?.interfaces.find((i) => i.number === n);
const onWinUsb = (i) => i.service.toLowerCase() === 'winusb';
const onlyChannel = (d) => Object.keys(d).every((k) => /^USB\\VID_2CA3&PID_102[01]&MI_0[01]\\/i.test(k));

/** A clean start for a step: the RC 2 is attached, its channel has no driver of ours, the page holds nothing. */
async function fresh() {
    await chrome();
    await letGo();
    if (!rc2) { rc2 = usbip.plug('1-1', new VirtualController({ kind: 'rc2' })); rc2.play(); }
    rc2.awake = true;
    if (!usbip.attached('1-1')) await attach('1-1');
    const s = await until((x) => x.controllers.length > 0, 'the controller is there');
    if ((s.service.installed || s.controllers.some((c) => c.interfaces.some(onWinUsb))) && !SKIP_SETUP) await setup('--undo', '--quiet');
    const bare = (x) => x.controllers.length === 1 && channel(x)?.problem === 28;
    const now = await until((x) => channel(x) && (bare(x) || channel(x).started || channel(x).service === ''), 'Windows has settled');
    if (!bare(now) && !SKIP_SETUP) { // a step that broke off left the other driver behind
        await noOtherDriver();
    }
    return until(bare, 'the stick channel has no driver');
}

/** a plug-in has settled: with the service running it ends set up, without it with the driver Windows chose */
const settled = (s) => s.controllers.length === 1 && (s.service.good ? s.verdict === 'ready' : s.controllers[0].interfaces.every((i) => i.problem === 28 || i.started));

const STEPS = {
    /** a pilot's computer without DJI's program: the channel has no driver */
    async attach() {
        rc2 = usbip.plug('1-1', new VirtualController({ kind: 'rc2' }));
        rc2.play();
        await attach('1-1');
        const s = await until((x) => x.controllers.length === 1 && channel(x)?.problem === 28, 'Windows has settled');
        note('status', s);
        check('one DJI RC 2, needs setup', s.verdict === 'needs-setup' && s.controllers[0].name === 'DJI RC 2' && s.controllers[0].interfaces.length === 1, s);
        check('the stick channel has no driver (problem 28)', channel(s).service === '' && channel(s).problem === 28 && !channel(s).guid, s);
        check('the serial number is hidden', !JSON.stringify(s).includes('TESTSERIAL') && !JSON.stringify(s).includes('SN:TEST'), s);
        note('windows', [...await tree()].filter(([k]) => /VID_2CA3/i.test(k)).map(([k, v]) => `${k}: ${v}`));
    },

    /** the owner's failure of 24 December, in real Chrome */
    async refused() {
        await chrome();
        note('device', await take());
        // the positive control: Chrome itself can open this device, by its other channel, which has WinUSB from the start
        const other = await until2(() => rc('claim', 2), 15000);
        check('control: the channel beside it (FF.42.01) opens', other.ok, other);
        const r = await rc('claim', 0, 8000);
        note('chromeSays', r.error ?? 'opened');
        check('the stick channel does not open', !r.ok, r);
    },

    async setup() {
        const before = await tree();
        rc2.stats.requests = rc2.stats.otherWrites = 0;
        if (SKIP_SETUP) { log('   the program is NOT run (negative control)'); return; }
        const r = await setup('--setup', '--quiet');
        note('programLog', r.json?.log);
        // the page's claim is still pending: it may take the channel in the moment the driver starts, before the program asks
        check('ends with 0: the controller answered, or the waiting browser had the channel first', r.code === 0 && r.json?.changed === true
            && ((r.json.outcome === 'done' && r.json.answered && r.json.sticks?.length === 6) || (r.json.outcome === 'in-use-by-browser' && !r.json.answered)), r);
        const c = channel(r.json);
        note('interfaceIds', await ids());
        check('the channel has Windows\' own driver and our interface id', onWinUsb(c) && c.inf === 'winusb.inf' && c.guid && c.started && c.problem === 0, c);
        check('nothing but stick requests was sent to it', rc2.stats.otherWrites === 0, rc2.stats);
        const d = difference(before, await tree());
        note('changedInWindows', d);
        check('nothing else in Windows changed', Object.keys(d).length === 1 && onlyChannel(d), d);
    },

    /** the same page that was refused, without a reload and without a new plug-in */
    async samePage() {
        const r = await rc('poll', 0, 250, 20000);
        note('claim', r);
        check('the stick channel opens on the still open page', r.ok, r);
        if (r.ok) flies(await rc('read', 0, 3500));
    },

    /** the program is started while the pilot flies; Undo is pressed while the page holds the channel */
    async whileFlying() {
        await rc('startReading', 0, 25000);
        const before = await tree();
        const again = await setup('--setup', '--quiet');
        check('Setup: already set up, nothing changed', again.code === 0 && again.json?.outcome === 'already' && again.json.changed === false, again);
        const undo = await setup('--undo', '--quiet');
        note('undoLog', undo.json?.log);
        check('Undo: refused because the channel is in use', undo.code === 4 && undo.json?.outcome === 'busy' && undo.json.changed === false, undo);
        const s = await status();
        check('still ready', s.verdict === 'ready', s);
        check('Windows is as before', Object.keys(difference(before, await tree())).length === 0, difference(before, await tree()));
        const r = await rc('stopReading');
        flies(r, 'the sticks kept coming all the time');
        check('no gap over a second', r.longestGapMs < 1000, r.longestGapMs);
    },

    /** cable out, cable in: nothing has to be run again */
    async replug() {
        usbip.unplug('1-1');
        await until((x) => x.verdict === 'no-controller', 'the controller has left');
        await attach('1-1');
        const at = Date.now();
        const d = await take();
        const r = await rc('poll', 0, 100, 15000);
        note('claim', { ...r, sinceAttachMs: Date.now() - at, name: d.name });
        check('the channel opens with no program run', r.ok, r);
        if (r.ok) flies(await rc('read', 0, 2500));
        note('browserEvents', await page.evaluate(() => window.rc.events));
        await letGo();
        // how often Chrome misses a plug-in (see take), and that the next one cures it
        const waits = [];
        for (let i = 0; i < 12; i++) {
            await replugged('1-1', 300);
            const t = Date.now(), seen = await listed(RC2, 5000), c = seen && await rc('poll', 0, 100, 10000);
            waits.push(c?.ok ? Date.now() - t : c ? 'refused' : 'missed');
            await letGo();
        }
        note('twelveMorePlugIns', waits);
        check('a plug-in that Chrome lists always opens, and most are listed', !waits.includes('refused') && waits.filter((w) => w !== 'missed').length > 6, waits);
    },

    async undo() {
        const before = await tree();
        const r = await setup('--undo', '--quiet');
        note('programLog', r.json?.log);
        check('ends with 0 and "undone", no driver', r.code === 0 && r.json?.outcome === 'undone' && r.json.driverAfter === 'none', r);
        const c = channel(r.json);
        check('the channel is as before the setup', c?.problem === 28 && c.service === '' && !c.guid, c);
        const d = difference(before, await tree());
        note('changedInWindows', d);
        check('nothing else in Windows changed', Object.keys(d).length === 1 && onlyChannel(d), d);
        await take();
        const claim = await rc('claim', 0);
        check('Chrome is refused again', !claim.ok, claim);
        note('chromeSays', claim.error ?? 'opened');
    },

    /** as it is on the live page: it tries all the time while the pilot presses the button */
    async second() {
        await take();
        const waiting = rc('poll', 0, 250, 90000);
        await sleep(1000);
        const r = await setup('--setup', '--quiet');
        note('programLog', r.json?.log);
        check('Setup works again while the page tries: the controller answers, or the page had the channel first', r.code === 0 && r.json?.changed === true && (r.json.outcome === 'in-use-by-browser' || (r.json.outcome === 'done' && r.json.answered === true && r.json.sticks?.length === 6)), r);
        const c = await waiting;
        note('claim', c);
        check('the waiting page gets the channel', c.ok, c);
        if (c.ok) flies(await rc('read', 0, 2500));
        await letGo();
        const before = await tree(), once = await setup('--setup', '--quiet');
        check('Setup on a finished controller changes nothing and it answers', once.code === 0 && once.json?.outcome === 'already' && once.json.changed === false && once.json.answered === true, once);
        check('Windows is as before', Object.keys(difference(before, await tree())).length === 0);
    },

    /**
     * Windows 10's way. Its winusb.inf brings no interface id, so there the channel opens only after our id is written and the
     * channel is started again. These machines' winusb.inf brings one; the state is made by taking every id away.
     */
    async noId() {
        await fresh();
        await setup('--setup', '--quiet');
        await ps('Stop-Service ShramkoControllerSetup'); // the service would do it first, see below
        const gone = await ps(`Get-ChildItem 'HKLM:\\SYSTEM\\CurrentControlSet\\Enum\\USB\\VID_2CA3&PID_1021&MI_00' | ForEach-Object { Remove-ItemProperty -Path ($_.PSPath + '\\Device Parameters') -Name DeviceInterfaceGUIDs }`);
        usbip.unplug('1-1');
        await until((x) => x.verdict === 'no-controller', 'gone');
        await attach('1-1');
        const s = await until((x) => channel(x)?.started, 'back');
        check('WinUSB without any id: needs setup', onWinUsb(channel(s)) && !channel(s).guid && channel(s).otherGuids === 0 && s.verdict === 'needs-setup', { s, gone });
        await take();
        const waiting = rc('poll', 0, 250, 60000);
        await sleep(1500);
        const r = await setup('--setup', '--quiet');
        note('programLog', r.json?.log);
        check('Setup adds the id and starts the channel again', r.code === 0 && ['done', 'in-use-by-browser'].includes(r.json?.outcome) && r.json.changed && r.json.log.some((l) => l.includes('channel restarted (0/0)')), r);
        note('interfaceIds', await ids());
        const c = await waiting;
        note('claim', c);
        check('the waiting page gets the channel', c.ok, c);
        if (c.ok) flies(await rc('read', 0, 2500));
        await letGo();
        // the same with the service running: it adds the id by itself
        await ps(`Get-ChildItem 'HKLM:\\SYSTEM\\CurrentControlSet\\Enum\\USB\\VID_2CA3&PID_1021&MI_00' | ForEach-Object { Remove-ItemProperty -Path ($_.PSPath + '\\Device Parameters') -Name DeviceInterfaceGUIDs }`);
        await replugged('1-1');
        await until((x) => x.verdict === 'ready' && channel(x).guid, 'the service has added the id');
        const u = await setup('--undo', '--quiet');
        check('Undo works', u.code === 0 && u.json?.outcome === 'undone', u);
    },

    /** on USB, but its screen has not started: the driver is set, the words differ */
    async silent() {
        await fresh();
        rc2.awake = false;
        const r = await setup('--setup', '--quiet');
        check('Setup ends with 0 and says it is silent', r.code === 0 && r.json?.outcome === 'silent' && r.json.answered === false && r.json.changed === true, r);
        rc2.awake = true;
        const again = await setup('--setup', '--quiet');
        check('awake: it answers, nothing is changed', again.code === 0 && again.json?.outcome === 'already' && again.json.answered === true && again.json.changed === false, again);
    },

    /** what DJI Assistant 2 leaves: a libusb-win32 driver on the channel */
    async otherDriver() {
        if (!LIBUSB) throw new Error('--libusb is needed for this step');
        await fresh();
        await installOtherDriver();
        const s = await until((x) => channel(x)?.service === 'libusb0' && (channel(x).started || channel(x).problem), 'the other driver is on the channel');
        note('status', channel(s));
        check('the other driver runs on the channel', channel(s).started && channel(s).problem === 0 && s.verdict === 'needs-setup', s);
        await take();
        const refusal = await rc('claim', 0);
        note('chromeSays', refusal.error ?? 'opened');
        check('Chrome is refused', !refusal.ok, refusal);

        // a program that has the channel open through that driver, as DJI Assistant 2 does
        const holder = holdLibusb();
        const held = await holder.ready;
        note('holder', held);
        check('control: another program holds the channel', held.startsWith('held'), held);
        const busy = await setup('--setup', '--quiet');
        check('Setup: refused because it is in use, nothing changed', busy.code === 4 && busy.json?.outcome === 'busy' && channel(busy.json)?.service === 'libusb0', busy);
        await holder.release();

        const r = await setup('--setup', '--quiet');
        note('programLog', r.json?.log);
        check('Setup replaces it and the controller answers', r.code === 0 && r.json?.outcome === 'done' && r.json.answered === true && channel(r.json).inf === 'winusb.inf', r);
        const c = await rc('poll', 0, 250, 20000);
        check('Chrome opens the channel on the same page', c.ok, c);
        if (c.ok) flies(await rc('read', 0, 2500));
        await letGo();
        const u = await setup('--undo', '--quiet');
        note('undoLog', u.json?.log);
        check('Undo gives the channel back to the other driver and names it', u.code === 0 && u.json?.outcome === 'undone' && u.json.driverAfter === 'libusb0' && channel(u.json)?.started, u);
        // that driver is uninstalled (as with DJI Assistant 2): Windows leaves the channel without one, in a state of its own
        await removeOtherDriver();
        const left = await until((x) => channel(x) && channel(x).service === '', 'the other driver is gone');
        note('afterItsUninstall', channel(left));
        await take();
        const claim = await rc('claim', 0);
        note('chromeSaysThen', claim.pending ? 'the claim is neither opened nor refused' : claim.error ?? 'opened');
        await letGo();
        const again = await setup('--setup', '--quiet');
        note('programLogThen', again.json?.log);
        check('Setup works from there too', again.code === 0 && again.json?.outcome === 'done' && again.json.answered === true, again);
        const end = await setup('--undo', '--quiet');
        check('and Undo leaves no driver', end.code === 0 && end.json?.outcome === 'undone' && channel(await until((x) => channel(x)?.problem === 28, 'no driver'))?.problem === 28, end);
    },

    /** the cable comes out in the middle, at many moments: never half changed */
    async unplugged() {
        const seen = {};
        for (const after of [30, 60, 90, 110, 130, 150, 170, 190, 210, 240, 300, 600]) {
            await fresh();
            const running = setup('--setup', '--quiet');
            await sleep(after);
            usbip.unplug('1-1');
            const r = await running;
            await until((x) => x.verdict === 'no-controller', 'gone');
            await attach('1-1');
            const s = await until(settled, 'back');
            const c = channel(s), whole = c.service === '' ? c.problem === 28 && !c.guid : s.verdict === 'ready';
            seen[after] = `${r.code} ${r.json?.outcome} -> ${c.service || 'no driver'}, ${s.verdict}`;
            check(`cable out after ${after} ms: its own words, and the channel is whole afterwards`, whole && r.json !== null && ['done', 'already', 'unplugged', 'silent', 'no-controller', 'in-use-by-browser'].includes(r.json.outcome), { run: r, status: c });
            const next = await setup('--setup', '--quiet');
            check('the next Setup works', next.code === 0 && next.json?.answered === true, next);
        }
        note('byMoment', seen);
        check('at least one cut fell into the work', Object.values(seen).some((v) => v.includes('unplugged')), seen);
    },

    /** drones and goggles (2CA3:0020), even with a channel of the same class and even when asked by name */
    async forbidden() {
        await detachAll();
        await until((x) => x.verdict === 'no-controller', 'nothing is connected');
        await setup('--undo', '--quiet'); // nothing left from the steps before
        usbip.plug('1-2', new VirtualController({ kind: 'goggles', serial: 'TESTSERIAL0002' }));
        await attach('1-2');
        const s = await until((x) => x.otherDji, 'the other DJI device is there');
        await sleep(3000);
        check('it is no controller', s.verdict === 'no-controller' && s.controllers.length === 0, s);
        const before = await tree(), id = [...before.keys()].find((k) => /^USB\\VID_2CA3&PID_0020&MI_00\\/i.test(k));
        note('id', id);
        for (const job of ['--setup', '--undo']) {
            const all = await setup(job, '--quiet'), one = await setup(job, '--quiet', '--device', id);
            check(`${job}: no controller (2)`, all.code === 2 && all.json?.outcome === 'no-controller', all);
            check(`${job} --device <its id>: refused`, one.code === 4 && one.json?.outcome === 'not-allowed', one);
        }
        check('Windows is as before', Object.keys(difference(before, await tree())).length === 0, difference(before, await tree()));
        const bad = await setup('--setup', '--quiet', '--product', '0020');
        check('an unknown argument does nothing', bad.code === 4 && bad.json?.outcome === 'bad-arguments', bad);
        await detachAll();
        const none = await setup('--setup', '--quiet');
        check('nothing connected: 2', none.code === 2 && none.json?.outcome === 'no-controller', none);
    },

    /** an RC 2 and the second kind (two stick channels, serial ports) at the same time */
    async two() {
        await fresh();
        const c5 = usbip.plug('1-3', new VirtualController({ kind: 'c5', serial: 'TESTSERIAL0003' }));
        c5.hold([1024, 1684, 1024, 364, 1024, 1024]);
        await attach('1-3');
        const s = await until((x) => x.controllers.length === 2 && x.controllers.every((c) => c.interfaces.every((i) => i.problem === 28)), 'both are there');
        const two = s.controllers.find((c) => c.product === '1020');
        check('the second kind has two stick channels and no wrong name', two?.interfaces.length === 2 && two.name === null, s);
        await sleep(3000);
        const before = await tree(), r = await setup('--setup', '--quiet');
        note('programLog', r.json?.log);
        check('Setup does all three channels', r.code === 0 && r.json?.outcome === 'done' && r.json.state === 'ready', r);
        const d = difference(before, await tree());
        note('changedInWindows', d);
        check('only the three stick channels changed', Object.keys(d).length === 3 && onlyChannel(d), d);
        await take(C5);
        for (const n of [0, 1]) {
            const c = await rc('poll', n, 250, 15000);
            check(`Chrome opens channel ${n} of the second kind`, c.ok, c);
            if (c.ok) flies(await rc('read', n, 2200), `its sticks arrive on channel ${n}`);
        }
        await letGo();
        const u = await setup('--undo', '--quiet');
        check('Undo takes back all three', u.code === 0 && u.json?.controllers.every((c) => c.interfaces.every((i) => i.problem === 28)), u);
        check('Windows is as before the setup', Object.keys(difference(before, await tree())).length === 0, difference(before, await tree()));
        usbip.unplug('1-3');
        await until((x) => x.controllers.length === 1, 'one is left');
    },

    /**
     * Two stick channels, and the job stops between them: the second one is held by a program. The ending must say what was
     * changed; a page can fly on the first channel meanwhile; freed, the same press finishes. The same for Undo, and for a cable
     * that comes out at many moments: never "nothing was changed" when something was.
     */
    async partly() {
        await chrome();
        await detachAll();
        await until((x) => x.verdict === 'no-controller', 'nothing is connected');
        const c5 = usbip.plug('1-3', new VirtualController({ kind: 'c5', serial: 'TESTSERIAL0003' }));
        c5.play();
        await attach('1-3');
        const bare = (c) => c.problem === 28 || c.started, state = (s) => [0, 1].map((n) => channel(s, n)?.service.toLowerCase() || 'none').join(' ');
        await until((x) => x.controllers.length === 1 && x.controllers[0].interfaces.length === 2 && x.controllers[0].interfaces.every(bare), 'the controller is there');
        await take(C5); // before a program holds a channel: a plug-in that Chrome misses would pull the cable
        await installOtherDriver();
        note('before', state(await until((x) => channel(x, 1)?.service === 'libusb0' && channel(x, 1).started, 'the other driver is on the second channel')));

        const half = (r, undo) => r.code === 4 && r.json?.outcome === 'partly' && r.json.changed === true && r.json.part?.done === 1 && r.json.part.of === 2 && r.json.part.stoppedBy === 'busy' && r.json.part.usable === !undo;
        const holder = holdLibusb(), held = await holder.ready;
        check('control: a program holds the second channel', held.startsWith('held'), held);
        const r = await setup('--setup', '--quiet');
        note('programLog', r.json?.log);
        note('part', r.json?.part);
        check('Setup: one of two, changed, and the sticks answer', half(r, false) && r.json.answered === true && state(r.json) === 'winusb libusb0', r);
        const c = await rc('poll', 0, 250, 15000);
        check('a page can fly on the first channel meanwhile', c.ok, c);
        if (c.ok) flies(await rc('read', 0, 2500));
        await letGo();
        const second = await rc('claim', 1);
        check('control: the second channel is refused', !second.ok, second);
        await letGo();
        const again = await setup('--setup', '--quiet');
        check('pressed again while it is held: still one of two, this press changed nothing', again.code === 4 && again.json?.outcome === 'partly' && again.json.changed === false && again.json.part?.done === 1, again);
        const back = await setup('--undo', '--quiet');
        check('Undo from there takes everything back and leaves the held channel alone', back.code === 0 && back.json?.outcome === 'undone' && state(back.json) === 'none libusb0', back);

        // the same in the window, in two languages: the words come through the pipe of the part with rights
        for (const [lang, found, press, then, undo, taken] of Object.entries(WORDS.partly).map(([l, t]) => [l, ...t])) {
            const w = await drive(lang, `partly-${lang}-1-setup`, found, press, then);
            check(`${lang}: the window says that one can fly, what is done and what to close`, w.thenMs >= 0 && !w.error && (w.after ?? []).join(' ').includes(WORDS.oneOfTwo[lang][0]) && (w.after ?? []).join(' ').includes(WORDS.oneOfTwo[lang][1]), w);
            const u = await drive(lang, `partly-${lang}-2-undo`, found, undo, taken);
            check(`${lang}: "${undo}" takes it back`, u.thenMs >= 0 && !u.error && state(await status()) === 'none libusb0', u);
        }

        await setup('--setup', '--quiet');
        await holder.release();
        const freed = Date.now();
        await until((s) => s.verdict === 'ready', 'freed: the service finishes by itself');
        note('finishedByItselfMs', Date.now() - freed);
        const done = await setup('--setup', '--quiet');
        check('nothing is left to press', done.code === 0 && done.json?.outcome === 'already' && done.json.changed === false && done.json.answered === true, done);

        const mine = await rc('poll', 1, 250, 15000);
        check('control: the page holds the second channel', mine.ok, mine);
        const u = await setup('--undo', '--quiet');
        note('undoLog', u.json?.log);
        check('Undo while the page holds one: refused, and everything stays set up', u.code === 4 && u.json?.outcome === 'busy' && u.json.changed === false && u.json.service.good, u);
        await until((s) => s.verdict === 'ready', 'both channels are set up again');
        await letGo();
        const rest = await setup('--undo', '--quiet');
        check('freed: Undo takes everything back', rest.code === 0 && rest.json?.outcome === 'undone' && state(rest.json) === 'none libusb0', rest);

        // the cable comes out at many moments between the start and the end of a whole job, in both directions
        const cuts = {}, whole = { '--setup': (await setup('--setup', '--quiet')).ms, '--undo': (await setup('--undo', '--quiet')).ms };
        note('wholeJobMs', whole);
        for (const job of ['--setup', '--undo']) for (const part of [0.2, 0.35, 0.5, 0.65, 0.8, 0.95]) {
            const after = Math.round(whole[job] * part);
            if (job === '--undo') await setup('--setup', '--quiet');
            const from = state(await status()), running = setup(job, '--quiet');
            await sleep(after);
            usbip.unplug('1-3');
            const x = await running;
            await until((s) => s.verdict === 'no-controller', 'gone');
            await attach('1-3');
            const s = await until((s) => s.controllers[0]?.interfaces.length === 2 && settled(s), 'back'), to = state(s);
            cuts[`${job} ${after}`] = `${x.code} ${x.json?.outcome}${x.json?.part ? ` ${x.json.part.done}/${x.json.part.of}` : ''}, changed ${x.json?.changed}: ${from} -> ${to}`;
            check(`${job}, cable out after ${after} ms: what it says is true`, x.json !== null && (from === to || x.json.changed === true) && [0, 1].every((n) => channel(s, n).service === '' || channel(s, n).started), { x, s });
            const end = await setup(job, '--quiet');
            check('the next press finishes', end.code === 0 && state(end.json) === (job === '--setup' ? 'winusb winusb' : 'none libusb0'), end);
            if (job === '--setup') await setup('--undo', '--quiet');
        }
        note('cuts', cuts);
        check('control: some cuts came after a change', Object.values(cuts).some((v) => v.startsWith('4') && v.includes('changed true')), cuts);

        await removeOtherDriver();
        await until((x) => channel(x, 1)?.service === '', 'the other driver is gone');
        usbip.unplug('1-3');
        await until((x) => x.verdict === 'no-controller', 'gone');
    },

    /** another USB socket, and a controller without a serial number: new to Windows each time, set up by the service */
    async socket() {
        await fresh();
        await setup('--setup', '--quiet');
        usbip.unplug('1-1');
        await until((x) => x.verdict === 'no-controller', 'gone');
        // another device takes the first socket, so the controller comes back in the next one
        usbip.plug('1-2', new VirtualController({ kind: 'goggles', serial: 'TESTSERIAL0002' }));
        await attach('1-2');
        await attach('1-1');
        const s = await until((x) => x.verdict === 'ready', 'ready in another socket');
        note('withSerialInAnotherSocket', s.verdict);
        await detachAll();
        await until((x) => x.verdict === 'no-controller', 'gone');
        const bare = usbip.plug('1-4', new VirtualController({ kind: 'rc2', serial: null }));
        bare.play();
        await attach('1-4');
        await until((x) => x.verdict === 'ready', 'a controller without a serial number is ready with no press');
        const r = await setup('--setup', '--quiet');
        check('it answers', r.code === 0 && r.json?.outcome === 'already' && r.json.answered, r);
        await detachAll();
        await until((x) => x.verdict === 'no-controller', 'gone');
        await attach('1-4');
        const same = await until((x) => x.verdict === 'ready', 'back in the same socket');
        note('withoutSerialInTheSameSocket', same.verdict);
        await detachAll();
        await until((x) => x.verdict === 'no-controller', 'gone');
        await attach('1-2');
        await attach('1-4');
        const other = await until((x) => x.verdict === 'ready', 'back in another socket');
        note('withoutSerialInAnotherSocket', other.verdict);
        await detachAll();
        await until((x) => x.verdict === 'no-controller', 'gone');
        // Windows keeps an entry for every one of these sockets; Undo takes the driver choice off all of them
        const kept = async () => (await ps(`(Get-ChildItem 'HKLM:\\SYSTEM\\CurrentControlSet\\Enum\\USB\\VID_2CA3&PID_1021&MI_00' -ErrorAction SilentlyContinue | Where-Object { (Get-ItemProperty $_.PSPath).Service -eq 'WinUSB' } | Measure-Object).Count`)).out.trim();
        note('entriesWithOurDriver', await kept());
        const u = await setup('--undo', '--quiet');
        check('Undo with nothing connected takes them all', u.code === 0 && u.json?.outcome === 'undone' && await kept() === '0', { u, kept: await kept() });
    },

    /** the window itself: four languages, a real mouse on the green button, on "Undo" */
    async window() {
        await detachAll();
        const logFile = join(process.env.LOCALAPPDATA, 'ShramkoControllerSetup', 'log.txt');
        const w = WORDS.window;
        const empty = await drive('en', 'window-en-0-nothing', w.en[0]);
        check('no controller: it asks to connect one', empty.waitedMs >= 0 && !empty.error, empty);
        const windowWrote = existsSync(logFile);
        await fresh();
        rmSync(logFile, { force: true });
        const alone = await setup('--setup', '--quiet');
        check('with rights and without a window it writes no file (the window did), the JSON has the lines', windowWrote && !existsSync(logFile) && alone.json?.log?.length > 0, alone);
        await setup('--undo', '--quiet');
        for (const [lang, t] of Object.entries(w)) {
            const set = await drive(lang, `window-${lang}-1-setup`, t[1], t[2], t[3]);
            check(`${lang}: the button sets the controller up and says so`, set.waitedMs >= 0 && set.thenMs >= 0 && !set.error && (await status()).verdict === 'ready', set);
            const un = await drive(lang, `window-${lang}-2-undo`, t[1], t[4], t[5]);
            check(`${lang}: "${t[4]}" takes it back and says so`, un.thenMs >= 0 && !un.error && (await status()).verdict === 'needs-setup', un);
        }
        rc2.awake = false;
        const quiet = await drive('en', 'window-en-3-silent', w.en[1], w.en[2], 'does not answer yet');
        check('a silent controller has its own words', quiet.thenMs >= 0 && quiet.after?.includes('Check again'), quiet);
        rc2.awake = true;
        if (page) {
            await setup('--setup', '--quiet');
            await take();
            check('control: the page holds the channel', (await rc('poll', 0, 200, 10000)).ok);
            const busy = await drive('en', 'window-en-4-busy', w.en[1], 'Undo', 'Another program is using the controller');
            check('a channel in use has its own words', busy.thenMs >= 0, busy);
            await letGo();
        }
        const text = readFileSync(logFile, 'utf8');
        writeFileSync(join(OUT, 'program-log.txt'), text);
        check('the log has the presses and no serial number', text.includes('setup pressed') && text.includes('winusb.inf: entry') && !text.includes('TESTSERIAL') && !text.includes('SN:TEST'), text.slice(0, 1500));
    },

    /** started with an ordinary person's rights */
    async rights() {
        await fresh();
        const file = join(OUT, 'rights.json');
        const cmd = `cmd.exe /c \\"\\"${EXE}\\" --setup --quiet > \\"${file}\\" & call echo ^%errorlevel^%>> \\"${file}\\"\\"`;
        const r = await ps(`runas.exe /trustlevel:0x20000 "${cmd.replaceAll('\\"', '`"')}"`);
        await sleep(6000);
        const text = existsSync(file) ? readFileSync(file, 'utf8') : `nothing written; runas: ${r.code} ${r.out} ${r.err}`;
        note('says', text.trim());
        check('without rights: 3 and "not-elevated"', text.includes('"outcome":"not-elevated"') && /\r?\n3\s*$/.test(text), text);
        const s = await status();
        check('nothing was changed', channel(s)?.problem === 28, s);
    },

    /** the simulator itself (a release build) with this controller: the Controls screen, its words and pictures */
    async site() { await visitSite('site'); },

    /** the same with another program's driver on the stick channel, as DJI Assistant 2 leaves it: the owner's case */
    async siteDriver() {
        if (!LIBUSB) throw new Error('--libusb is needed for this step');
        await visitSite('siteDriver');
    }
};

/** the interface ids Windows has for the RC 2's stick channel, read from the registry without the program */
const ids = async () => (await ps(`(Get-ChildItem 'HKLM:\\SYSTEM\\CurrentControlSet\\Enum\\USB\\VID_2CA3&PID_1021&MI_00' | ForEach-Object { (Get-ItemProperty ($_.PSPath + '\\Device Parameters')).DeviceInterfaceGUIDs }) -join ' '`)).out.trim();

async function visitSite(name) {
    if (!SITE) throw new Error('--site is needed for this step');
    const { visit } = await import('./site-step.mjs');
    await visit(name, { SITE, ROOT, OUT, chrome, context: () => context, fresh, setup, status, until, installOtherDriver, removeOtherDriver, note, check, log, sleep, SKIP_SETUP, sh, ps, HERE, LIBUSB, hold: (v) => rc2.hold(v) });
}

async function until2(f, limit) {
    const at = Date.now();
    let r;
    do { r = await f(); if (r.ok) return r; await sleep(300); } while (Date.now() - at < limit);
    return r;
}

const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
async function drive(lang, shot, waitFor, click = '', then = '', { exe = EXE, args = '' } = {}) {
    const r = await sh('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', join(HERE, 'window.ps1'), '-Exe', exe, ...(args ? ['-More', args] : []), '-Lang', lang, '-Shot', join(OUT, shot),
        ...(waitFor ? ['-WaitFor', b64(waitFor)] : []), ...(click ? ['-Click', b64(click), '-Then', b64(then)] : [])], { limit: 150000 });
    let j = null;
    try { j = JSON.parse(r.out.trim().split(/\r?\n/).pop()); } catch { j = { error: `${r.code} ${r.out.slice(-1500)} ${r.err.slice(-1500)}` }; }
    log(`   window ${lang} ${click || 'opened'}: ${j.error ?? ((j.after ?? j.before) || []).join(' / ')}`);
    return j;
}

// ---- the other driver -----------------------------------------------------------------------------------------------------------------

async function installOtherDriver() {
    const dir = join(OUT, 'other-driver');
    rmSync(dir, { recursive: true, force: true }); // a second time in one run: the old catalogue must not be in the new one
    mkdirSync(dir, { recursive: true });
    copyFileSync(join(HERE, 'other-driver.inf'), join(dir, 'other-driver.inf'));
    copyFileSync(join(LIBUSB, 'bin/amd64/libusb0.sys'), join(dir, 'libusb0.sys'));
    // the archive's own catalogue is signed by Microsoft and vouches for libusb0.sys; ours is signed by a certificate that only
    // this machine trusts and vouches for the INF
    const r = await ps(`
$ErrorActionPreference='Stop'
pnputil.exe /add-driver '${join(LIBUSB, 'bin\\libusb0.inf')}' | Out-Host
$c = New-SelfSignedCertificate -Type CodeSigningCert -Subject 'CN=Shramko rehearsal' -CertStoreLocation Cert:\\LocalMachine\\My
foreach ($s in 'Root','TrustedPublisher') { $x = New-Object Security.Cryptography.X509Certificates.X509Store $s,'LocalMachine'; $x.Open('ReadWrite'); $x.Add($c); $x.Close() }
New-FileCatalog -Path '${dir}' -CatalogFilePath '${join(OUT, 'other-driver.cat')}' -CatalogVersion 2.0 | Out-Null
Move-Item '${join(OUT, 'other-driver.cat')}' '${dir}' -Force
(Set-AuthenticodeSignature -FilePath '${join(dir, 'other-driver.cat')}' -Certificate $c -HashAlgorithm SHA256).Status | Out-Host
pnputil.exe /add-driver '${join(dir, 'other-driver.inf')}' /install | Out-Host
exit 0`, { limit: 180000 });
    log(`   other driver: ${(r.out + r.err).trim().replace(/\s*\r?\n\s*/g, ' | ')}`);
}

async function removeOtherDriver() {
    const r = await ps(`
$names = Get-CimInstance Win32_PnPSignedDriver | Where-Object { $_.DriverProviderName -eq 'Shramko rehearsal' } | Select-Object -Expand InfName -Unique
if (-not $names) { $names = Get-ChildItem C:\\Windows\\INF\\oem*.inf | Where-Object { Select-String -Quiet -Path $_ -Pattern 'Shramko rehearsal' } | Select-Object -Expand Name }
$names | ForEach-Object { pnputil.exe /delete-driver $_ /uninstall /force | Out-Host }`, { limit: 120000 });
    log(`   other driver removed: ${(r.out + r.err).trim().replace(/\s*\r?\n\s*/g, ' | ')}`);
}

/**
 * The other driver gone and the RC 2 as new. Windows keeps the entry of a channel whose driver was uninstalled, without a driver
 * and without a problem, also over a plug-in; without the entry it looks at the channel again and finds no driver (problem 28).
 */
async function noOtherDriver() {
    await removeOtherDriver();
    const r = await ps(`Get-PnpDevice -InstanceId 'USB\\VID_2CA3&PID_1021&MI_00\\*' -ErrorAction SilentlyContinue | ForEach-Object { pnputil.exe /remove-device $_.InstanceId | Out-Host }`);
    log(`   the channel's entry: ${(r.out + r.err).trim().replace(/\s*\r?\n\s*/g, ' | ')}`);
    usbip.unplug('1-1');
    await until((x) => x.verdict === 'no-controller', 'the RC 2 has left');
    await sleep(1000);
    await attach('1-1');
}

/** Opens the first device of the libusb-win32 driver and keeps it open until told. */
function holdLibusb() {
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', `
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class K { [DllImport("kernel32.dll", SetLastError=true, CharSet=CharSet.Unicode)] public static extern IntPtr CreateFileW(string n, uint a, uint s, IntPtr x, uint d, uint f, IntPtr t);
[DllImport("kernel32.dll", CharSet=CharSet.Unicode)] public static extern uint QueryDosDeviceW(string n, char[] b, uint c); }
'@
$b = New-Object char[] 262144; $n = [K]::QueryDosDeviceW([NullString]::Value, $b, $b.Length)
$name = (New-Object string (,$b[0..$n])).Split([char]0) | Where-Object { $_ -like 'libusb0*' } | Select-Object -First 1
$h = [K]::CreateFileW('\\\\.\\' + $name, 0, 0, [IntPtr]::Zero, 3, 0x40000000, [IntPtr]::Zero)
if ($h -eq [IntPtr](-1)) { 'failed ' + $name + ' ' + [Runtime.InteropServices.Marshal]::GetLastWin32Error() } else { 'held ' + $name }
[void][Console]::In.ReadLine()`]);
    let text = '';
    const ready = new Promise((ok) => {
        p.stdout.on('data', (d) => { text += d; if (/^(held|failed)[^\n]*\n/m.test(text)) ok(text.trim()); });
        p.on('close', () => ok(text.trim() || 'ended'));
        setTimeout(() => ok(text.trim() || 'no word'), 60000);
    });
    return { ready, release: () => new Promise((ok) => { p.on('close', ok); p.stdin.end('\n'); setTimeout(() => { p.kill(); ok(); }, 5000); }) };
}

// ---- the run -------------------------------------------------------------------------------------------------------------------------------

const CORE = ['attach', 'refused', 'setup', 'samePage', 'whileFlying', 'replug', 'undo', 'second'];
const EXTRA = ['noId', 'silent', 'otherDriver', 'unplugged', 'forbidden', 'two', 'partly', 'socket', 'window', 'rights'];
const TURNS = ['turns', 'turnsPeek', 'turnsRestart', 'turnsBackground', 'turnsWhere', 'turnsLater', 'turnsWho', 'turnsQuick', 'turnsService'], PART = ['install', 'uninstall', 'guarded', 'upgrade', 'whileDji', 'cost'];
Object.assign(STEPS, turnsSteps({ HERE, OUT, LIBUSB, EXE, usbip, sh, ps, setup, status, until, tree, difference, attach, replugged, take, flies, fresh, rc, letGo, drive, note, check, log, sleep, installOtherDriver, noOtherDriver, channel, onWinUsb }));
const asked = arg('--steps') ?? (SKIP_SETUP ? 'attach,refused,setup,samePage' : 'core,extra,allTurns,part');
const names = asked.split(',').flatMap((n) => n === 'core' ? CORE : n === 'extra' ? EXTRA.filter((x) => !['otherDriver', 'partly'].includes(x) || LIBUSB) : n === 'allTurns' ? TURNS : n === 'part' ? PART : [n]);
for (const n of names) if (!STEPS[n]) { console.error(`no step ${n}; there are: core, extra, allTurns, part, ${Object.keys(STEPS).join(', ')}`); process.exit(4); }

let web = null;
try {
    const m = await ps("$o=Get-CimInstance Win32_OperatingSystem; '{0} {1}.{2}' -f $o.Caption,$o.BuildNumber,(Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion').UBR; (Get-FileHash -Algorithm SHA256 '" + EXE + "').Hash.ToLower()");
    [result.machine.windows, result.machine.exeSha256] = m.out.trim().split(/\r?\n/);
    log(`${result.machine.windows}, program ${result.machine.exeSha256}`);
    await usbip.listen();
    await allowInChrome([PORT]); // the simulator's own page gets nothing: there the chooser is answered
    web = await serve();
    for (const name of names) {
        step = { name, ok: false, ms: 0, facts: {}, checks: [] };
        result.steps.push(step);
        const at = Date.now();
        log(`== ${name}`);
        try { await STEPS[name](); } catch (e) { check(`the step ran to its end`, false, e.stack?.split('\n').slice(0, 4).join(' | ') ?? String(e)); }
        step.ms = Date.now() - at;
        step.ok = step.checks.every((c) => c.ok);
        log(`${step.ok ? 'PASS' : 'FAIL'} ${name} (${step.ms} ms)`);
        save();
        if (!step.ok && ['attach'].includes(name)) break; // nothing after it can mean anything
    }
    // the machine as it was, so the next run (the negative control) starts from a channel without a driver
    if (!SKIP_SETUP && result.steps[0]?.ok) await fresh().catch((e) => log(`   cleaning up: ${e.message}`));
    result.ok = result.steps.length === names.length && result.steps.every((s) => s.ok);
} catch (e) {
    log(`the rehearsal itself failed: ${e.stack}`);
    result.error = String(e);
}
result.guid = GUID;
log(`${result.ok ? 'PASS' : 'FAIL'}: ${result.steps.filter((s) => s.ok).length} of ${names.length} steps passed${result.steps.some((s) => !s.ok) ? '; failed: ' + result.steps.filter((s) => !s.ok).map((s) => s.name).join(', ') : ''}`);
save();
await context?.close().catch(() => undefined);
web?.close();
await sh(USBIP, ['detach', '--all'], { limit: 30000 });
process.exit(result.ok ? 0 : 1);
