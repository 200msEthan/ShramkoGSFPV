// Lane m93-fix (the owner's message 93 of 2026-12-21: walk every pilot's path, find and repair what does not work before he meets
// it). One case a finding of docs/wip/m93-findings.md, by the MOUSE and the keyboard at 1536x730, device scale 1.25, a fresh
// profile a case (render=off: nothing here is judged by a picture of the scan):
//   m3b  Shift+B with no course: Escape ends the making, the flight is free, no late course, no late editor; the next press works
//   m3t  Shift+T with no course: the same
//   m3g  the 'no course with these distances' box, its 'Build with the level's distances': the same (the refusal is played to the
//        page in place of the worker's answer: the generator of today seldom refuses)
//   m4   the distances typed are the distances kept; the page names the one it changed, also when Build is pressed from a field
//   m6   behind every window (messages, key list, share, settings) no hotkey acts; Escape and its own key close it
// Usage: node tools/bench/scripts/m93-fix-accept.mjs <dist folder | https address> <out.json> [case,case]
// With a dist folder the probe serves it (serve-csp.mjs, PORT or 8860) and starts apps/api/server.py (API_PORT or 8861) on an
// empty DATA_DIR. With an address (the live site) it is READ ONLY: every request that is not a GET, HEAD or OPTIONS is aborted.
// env: RUNS (1), SCENE (d10c5638; on an address: the first small scan without a saved course), SOFTWARE=1 (a machine with no
// graphics card), LATE_MS (30000: how long a late course is waited for), COURSE_MS (150000). Exit 1 on a failure.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickBrowser } from '../src/chrome.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const [where, outFile, caseArg] = process.argv.slice(2);
if (!where || !outFile) { console.error('usage: m93-fix-accept.mjs <dist folder | https address> <out.json> [case,case]'); process.exit(2); }
const env = process.env;
const LOCAL = !/^https?:/.test(where);
const PORT = Number(env.PORT ?? 8860);
const API_PORT = Number(env.API_PORT ?? 8861);
const ORIGIN = LOCAL ? `http://localhost:${PORT}` : where.replace(/\/+$/, '').replace(/\/en$/, '');
const LATE_MS = Number(env.LATE_MS ?? 30000);
const COURSE_MS = Number(env.COURSE_MS ?? 150000);
const RUNS = Number(env.RUNS ?? 1);
let SCENE = env.SCENE ?? 'd10c5638'; // a small scan with walls
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const out = { probe: 'm93-fix-accept', where: LOCAL ? 'local build' : ORIGIN, live: !LOCAL, scene: SCENE, viewport: '1536x730@1.25', date: new Date().toISOString(), runs: RUNS, steps: [], errors: [] };
let run = 1;
const check = (part, name, pass, detail = {}) => {
    out.steps.push({ run, part, name, pass: !!pass, at: Math.round((Date.now() - t0) / 1000), ...detail });
    console.log(`${run} ${part} | ${name} ${pass ? 'PASS' : `FAIL ${JSON.stringify(detail).slice(0, 500)}`}`);
    return !!pass;
};

// ------------------------------------------------------------------ the page
/** what a pilot sees and what lies behind it */
const SNAP = () => {
    const g = window.__gsfpv || {};
    const c = g.course || {};
    const e = c.editor || {};
    const s = g.session && g.session.runner ? g.session.runner.sim.s : null;
    const r = (x) => Math.round(x * 100) / 100;
    const ui = document.querySelector('#ui');
    const box = c.box ? c.box() : null;
    return {
        windows: [...document.querySelectorAll('.panel, .screen, .life-ask')].filter((x) => x.getClientRects().length).map((x) => x.getAttribute('data-testid') || x.className.replace('interactive', '').replace(/\s+/g, ' ').trim()),
        course: c.source || 'none', on: !!c.on, progress: c.progress || null, box: box ? box.kind : null, editor: !!e.open,
        paused: !!(g.session && g.session.paused), size: g.session && g.session.transform ? r(g.session.transform.s) : null,
        walls: g.walls ? !!g.walls.on : null, hudOff: ui ? ui.classList.contains('hud-off') : null,
        chip: (document.querySelector('.mc-mode') || {}).textContent || null, pos: s ? [s[0], s[1], s[2]].map(r).join(' ') : null
    };
};
const snap = (page) => page.evaluate(SNAP);
async function until(page, ms, ok) {
    const end = Date.now() + ms;
    for (;;) {
        const s = await snap(page);
        if (ok(s) || Date.now() > end) return s;
        await sleep(100);
    }
}
/** The course worker answers the next ask with this plan instead of making the course (window.__refuse); after that it is itself. */
function installRefusal() {
    const Real = window.Worker;
    window.__refuse = null;
    window.Worker = class extends Real {
        set onmessage(f) { this.heard = f; super.onmessage = f; }
        get onmessage() { return this.heard; }
        postMessage(m, transfer) {
            const plan = window.__refuse;
            if (!plan || !m || m.t !== 'generate') return super.postMessage(m, transfer);
            window.__refuse = null;
            setTimeout(() => this.heard && this.heard({ data: { t: 'track', job: m.job, track: null, plan } }), 400);
        }
    };
}

const pick = pickBrowser({ expected: chromium.executablePath() });
const args = env.SOFTWARE === '1' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [];
const browser = await chromium.launch({ ...pick.launch, headless: true, args: [...(pick.launch.args ?? []), ...args] });
async function open(part) {
    const ctx = await browser.newContext({ viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1.25 });
    await ctx.route('**/*', (route) => {
        const r = route.request();
        if (!['GET', 'HEAD', 'OPTIONS'].includes(r.method()) || /google-analytics|googletagmanager|doubleclick/.test(r.url())) return route.abort();
        return route.continue();
    });
    await ctx.addInitScript(installRefusal);
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', (e) => out.errors.push(`${run} ${part}: ${String(e.message).slice(0, 200)}`));
    await page.goto(`${ORIGIN}/en/fly/?scene=${SCENE}&nowarn=1&render=off&set.input.howToFly=false&set.input.play=easy`, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction(() => ['ready', 'error'].includes(window.__gsfpv && window.__gsfpv.status), null, { timeout: 120000 });
    const radio = page.locator('.screen.radio [data-action=radio-keyboard]').first();
    if (await radio.waitFor({ state: 'visible', timeout: 1500 }).then(() => true, () => false)) await radio.click();
    await page.waitForFunction(() => { const g = window.__gsfpv; return !!(g.session && g.session.baseCollision) && !!(g.course && g.course.generateDialog); }, null, { timeout: 60000 });
    const hint = page.locator('[data-action=gpu-hint-never]').first();
    if (await hint.isVisible().catch(() => false)) await hint.click().catch(() => undefined);
    await sleep(800);
    return page;
}
const visible = (page, sel, ms = 4000) => page.locator(sel).first().waitFor({ state: 'visible', timeout: ms }).then(() => true, () => false);

// ------------------------------------------------------------------ M3
/** A making is on; Escape; the flight is free, nothing comes later. False: there was nothing to stop, so nothing was judged. */
async function stopped(page, part) {
    const on = await until(page, 20000, (s) => !!s.progress);
    if (!check(part, 'the making starts and says so', !!on.progress, on)) return false;
    await sleep(700);
    const before = await snap(page);
    if (!check(part, 'it is still being made when Escape is pressed', !!before.progress, before)) return false;
    await page.keyboard.press('Escape');
    const s = await until(page, 2000, (x) => !x.progress && !x.box && !x.paused);
    check(part, 'one Escape ends it: no line, no box, no menu, the flight goes on', !s.progress && !s.box && !s.paused && s.windows.length === 0, s);
    if (s.windows.length) await page.keyboard.press('Escape'); // the old page's pause menu
    const late = await until(page, LATE_MS, (x) => x.course !== 'none' || x.editor);
    return check(part, 'no late course and no late editor', late.course === 'none' && !late.editor && !late.progress, late);
}
async function m3b() {
    const page = await open('m3b');
    await page.keyboard.press('Shift+KeyB');
    await stopped(page, 'm3b');
    if ((await snap(page)).course === 'none') {
        await page.keyboard.press('Shift+KeyB');
        const s = await until(page, COURSE_MS, (x) => x.editor);
        check('m3b', 'the next Shift+B makes a course and the editor opens on it', s.editor && s.course !== 'none', s);
    }
    await page.context().close();
}
async function m3t() {
    const page = await open('m3t');
    await page.keyboard.press('Shift+KeyT');
    await stopped(page, 'm3t');
    await page.context().close();
}
async function m3g() {
    const page = await open('m3g');
    await page.keyboard.press('Shift+KeyG');
    await page.locator('[data-action=gen-build]').waitFor();
    await page.evaluate(() => { window.__refuse = { ok: false, reason: 'gaps', gaps: { minM: 10, maxM: 12 }, fitSize: null, tries: [] }; });
    await page.locator('[data-action=gen-build]').click();
    if (check('m3g', 'the box offers the level\'s distances', await visible(page, '[data-action=gen-noroom-grow]', 20000), await snap(page))) {
        await page.locator('[data-action=gen-noroom-grow]').click();
        await stopped(page, 'm3g');
    }
    await page.context().close();
}

// ------------------------------------------------------------------ M4
async function m4() {
    const part = 'm4';
    const page = await open(part);
    const MIN = '[data-testid=gen-gap-min]';
    const MAX = '[data-testid=gen-gap-max]';
    const LINE = '[data-testid=gen-gaps-fixed]';
    const type = async (sel, v) => { await page.locator(sel).click({ clickCount: 3 }); await page.keyboard.type(String(v)); };
    const leave = async () => { await page.locator('.gen-dialog h2').click(); await sleep(150); };
    const look = async () => ({ from: await page.locator(MIN).inputValue(), to: await page.locator(MAX).inputValue(), line: (await page.locator(LINE).isVisible()) ? await page.locator(LINE).textContent() : null });
    const dialog = async () => { await page.keyboard.press('Shift+KeyG'); await page.locator(MIN).waitFor(); };
    await dialog();
    await page.locator('[data-action=gen-level-pro]').click();
    await type(MIN, 5);
    await type(MAX, 9);
    await leave();
    let s = await look();
    check(part, '5 to 9 is kept', s.from === '5' && s.to === '9' && !s.line, s);
    await type(MIN, 15);
    await page.locator(MAX).click({ clickCount: 3 });
    s = await look();
    check(part, "'to' stands as it was while the pilot goes from 'from' to it", s.from === '15' && s.to === '9' && !s.line, s);
    await page.keyboard.type('30');
    await leave();
    s = await look();
    check(part, '15 to 30 is kept and nothing is said to be changed', s.from === '15' && s.to === '30' && !s.line, s);
    await page.locator('[data-action=gen-x]').click();
    await dialog();
    s = await look();
    check(part, 'the window opens with 15 to 30 again', s.from === '15' && s.to === '30', s);
    await type(MIN, 40);
    await leave();
    s = await look();
    check(part, "'to' below 'from' is raised, and the page names it", s.from === '40' && s.to === '40' && /'to' is now 40 m/.test(s.line ?? ''), s);
    await type(MIN, 12);
    await type(MAX, 90);
    await page.locator('[data-action=gen-build]').click();
    const b = await until(page, 10000, (x) => !!x.progress);
    const got = await page.evaluate(() => ({ gaps: window.__gsfpv.course.request?.gaps ?? null, says: /'to' is now 60 m/.test(document.body.innerText) }));
    check(part, 'Build pressed straight from the field builds with 12 to 60 and says what it changed', !!b.progress && got.gaps?.minM === 12 && got.gaps?.maxM === 60 && got.says, { ...got, progress: b.progress, windows: b.windows });
    await page.keyboard.press('Escape');
    await page.context().close();
}

// ------------------------------------------------------------------ M6
const HOTKEYS = ['Shift+KeyT', 'Shift+KeyB', 'Shift+BracketRight', 'KeyM', 'KeyC', 'KeyH', 'KeyV', 'KeyR', 'Shift+KeyG'];
async function m6() {
    const part = 'm6';
    const page = await open(part);
    const a0 = await snap(page);
    await page.keyboard.press('KeyH');
    const a1 = await until(page, 3000, (x) => x.hudOff !== a0.hudOff);
    check(part, 'control: with no window key H hides the texts of the flight', a1.hudOff !== a0.hudOff, { before: a0.hudOff, after: a1.hudOff });
    await page.keyboard.press('KeyH');
    await sleep(300);
    for (const [name, key, sel] of [['messages', 'Shift+KeyJ', '.messages-panel'], ['key list', 'KeyK', '.panel'], ['share', 'KeyL', '.panel.share'], ['settings', 'KeyO', '.panel.settings']]) {
        await page.keyboard.press(key);
        if (!check(part, `${name}: opens`, await visible(page, sel, 6000), await snap(page))) continue;
        await sleep(400);
        const before = await snap(page);
        const did = [];
        for (const k of HOTKEYS) {
            await page.keyboard.press(k);
            await sleep(350);
            const s = await snap(page);
            for (const f of Object.keys(before)) if (JSON.stringify(s[f]) !== JSON.stringify(before[f])) did.push(`${k}: ${f} ${JSON.stringify(before[f])} -> ${JSON.stringify(s[f])}`.slice(0, 160));
            if (did.length) break;
        }
        check(part, `${name}: no hotkey acts behind it`, did.length === 0, { did });
        if (did.length) { for (let i = 0; i < 4 && (await snap(page)).windows.length; i++) { await page.keyboard.press('Escape'); await sleep(300); } if ((await snap(page)).progress) await page.keyboard.press('Escape'); if ((await snap(page)).editor) break; continue; }
        await page.keyboard.press('Escape');
        let s = await until(page, 2000, (x) => x.windows.length === 0);
        check(part, `${name}: one Escape closes it and nothing else happens`, s.windows.length === 0 && !s.paused, s);
        await page.keyboard.press(key);
        await visible(page, sel, 6000);
        await sleep(400);
        // the focus out of a field first: there the key is a letter
        await page.evaluate(() => document.activeElement?.blur());
        await page.keyboard.press(key);
        s = await until(page, 2000, (x) => x.windows.length === 0);
        check(part, `${name}: its own key closes it too`, s.windows.length === 0, s);
        for (let i = 0; i < 3 && (await snap(page)).windows.length; i++) { await page.keyboard.press('Escape'); await sleep(300); }
    }
    await page.keyboard.press('KeyP');
    check(part, 'the pause menu opens', await visible(page, '.pause-menu', 4000));
    await sleep(400);
    await page.keyboard.press('KeyP');
    let s = await until(page, 3000, (x) => x.windows.length === 0);
    check(part, 'its keys work: P goes on with the flight', s.windows.length === 0 && !s.paused, s);
    if (s.windows.length === 0) { await page.keyboard.press('KeyP'); await visible(page, '.pause-menu', 4000); await sleep(400); }
    await page.keyboard.press('KeyO');
    check(part, 'its keys work: O opens the settings from it', await visible(page, '.panel.settings', 4000), await snap(page));
    await page.context().close();
}

// ------------------------------------------------------------------ run
const CASES = { m3b, m3t, m3g, m4, m6 };
const CHOSEN = (caseArg ?? Object.keys(CASES).join(',')).split(',');
for (const c of CHOSEN) if (!CASES[c]) { console.error(`no case ${c}: ${Object.keys(CASES).join(' ')}`); process.exit(2); }
const kids = [];
try {
    if (LOCAL) {
        const data = mkdtempSync(join(env.TEMP_DIR ?? tmpdir(), 'm93-fix-'));
        kids.push(spawn(process.execPath, [join(REPO, 'tools', 'bench', 'scripts', 'serve-csp.mjs'), resolve(where), String(PORT)], { env: { ...env, API_PROXY: `http://127.0.0.1:${API_PORT}` }, stdio: 'ignore' }));
        kids.push(spawn('python', [join(REPO, 'apps', 'api', 'server.py')], { env: { ...env, DATA_DIR: data, PORT: String(API_PORT), PUBLIC_ORIGIN: ORIGIN, TG_BOT_TOKEN: '', TG_CHAT_ID: '', MIN_FREE_GB: '0' }, stdio: 'ignore' }));
        let up = false;
        for (let i = 0; i < 80 && !up; i++) { up = (await Promise.all([`${ORIGIN}/en/`, `http://127.0.0.1:${API_PORT}/api/health`].map((u) => fetch(u).then(() => true, () => false)))).every(Boolean); if (!up) await sleep(250); }
        if (!up) throw new Error('the servers did not start');
    } else if (!env.SCENE) {
        // Shift+B makes a course only on a scan without a saved one
        for (const s of ['d10c5638', '2f1ddf5f', '1994c65c', '887f27aa']) {
            const list = await fetch(`${ORIGIN}/api/tracks?scene=${s}`).then((r) => r.json());
            if ((list.tracks ?? []).length === 0) { SCENE = s; break; }
        }
        out.scene = SCENE;
    }
    for (run = 1; run <= RUNS; run++) {
        for (const c of CHOSEN) await CASES[c]().catch((e) => check(c, 'the case ran to its end', false, { error: String(e.message || e).split('\n')[0].slice(0, 240) }));
    }
} finally {
    await browser.close();
    for (const k of kids) k.kill();
}
const failed = out.steps.filter((s) => !s.pass);
out.failedCases = [...new Set(failed.map((s) => s.part))];
// what a machine without a graphics card says of its own drawing is no fault of the page
const errors = out.errors.filter((e) => !/copyExternalImageToTexture|createBuffer|WebGPU|GPUDevice|GPUQueue/.test(e));
out.pass = failed.length === 0 && out.steps.length > 0 && errors.length === 0;
out.seconds = Math.round((Date.now() - t0) / 1000);
mkdirSync(dirname(resolve(outFile)), { recursive: true });
writeFileSync(outFile, JSON.stringify(out, null, 1).replace(/[^\x00-\x7f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)); // ASCII, as every file of evidence/
console.log(JSON.stringify({ pass: out.pass, steps: out.steps.length, failed: failed.length, failedCases: out.failedCases, errors: errors.slice(0, 3), seconds: out.seconds }));
process.exit(out.pass ? 0 : 1);
