// Lane fix-m90-gen S2 (review of m90-gen, findings 1-3): the pilot's path on a scan whose walls are built in the browser
// (d752c7bd has no published walls in the local release set), with the MOUSE at 1536x730 x1.25 and the pointer locked by a
// click into the scene. The drone flies by a drive that sets only its velocity and attitude each physics step, never its
// position: a walls arrival that moved the craft (to the spawn, as on 621ad004) shows here.
//   W1 fresh page, at 10 m/s: Ctrl+Shift+G, Here, Build: the course box shows at once with the walls step; the drone stays
//      within 1 m of the press until the course shows.
//   W2 fresh page, at 10 m/s: Shift+G, Here, Build, Esc 1.2 s later while the walls build: the box shows at once, Esc
//      closes it, hook problem 'cancelled', the flight goes on.
//   W3 then at once Shift+G, Here, Build again (the walls still building): a course is laid, or a box shows, within 60 s;
//      never a silent pause (on 621ad004: paused for the whole 170 s, no box). The drone stays within 1 m of this press.
// Usage: node tools/bench/scripts/fix-m90-gen-accept.mjs http://localhost:7940/en <out.json>. Prints one JSON verdict,
// exit 1 on a failure. Read only: non-GET requests aborted, nothing saved.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { pickBrowser } from '../src/chrome.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [base, outFile] = process.argv.slice(2);
if (!base || !outFile) throw new Error('usage: fix-m90-gen-accept.mjs <site>/en <out.json>');
const SCENE = 'd752c7bd';
const PARAMS = 'nowarn=1&set.input.howToFly=false&set.input.play=easy&render=off';
const ANSWER_MS = 60000, COURSE_MS = 120000;
const out = { probe: 'fix-m90-gen-accept', base, date: new Date().toISOString(), steps: [], errors: [] };
const save = () => writeFileSync(outFile, JSON.stringify(out, null, 1));
const check = (name, pass, detail) => { out.steps.push({ name, pass: !!pass, detail }); save(); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const READ = () => {
    const g = window.__gsfpv || {};
    const c = g.course;
    const s = g.session && g.session.runner ? g.session.runner.sim.s : null;
    const p = document.querySelector('[data-testid=gen-progress]');
    const box = document.querySelector('[data-testid="gen-noroom"]');
    return {
        lock: !!document.pointerLockElement, gates: c ? c.gates : 0, seed: c ? c.seed : null, problem: c ? c.problem ?? null : null,
        drone: s ? [s[0], s[1], s[2]].map((v) => Math.round(v * 100) / 100) : null, walls: g.session ? g.session.walls ?? null : null,
        dialog: !!document.querySelector('[data-testid=gen-dialog]'), progress: !!p, pt: p ? p.textContent : null, box: box ? box.textContent : null,
        hookProgress: c ? c.progress ?? null : null
    };
};
/** velocity and attitude only (no position write): off the parked start, vx, vz as asked, vy 0, level attitude */
const DRIVE = ([v]) => {
    const d = window.__drive = window.__drive || { v };
    d.v = v;
    const r = window.__gsfpv.session.runner;
    if (r.__driven) return true;
    const prev = r.onStep;
    r.onStep = (sim) => {
        prev?.(sim);
        const st = sim.s;
        st[4] = 0; st[6] = 1; st[7] = 0; st[8] = 0; st[9] = 0;
        if (d.v) { st[49] = 0; st[3] = d.v[0]; st[5] = d.v[2]; } // S.hold 49: off the parked start
    };
    r.__driven = true;
    return true;
};
const d3 = (a, b) => (a && b ? Math.round(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 100) / 100 : null);

const pick = pickBrowser({ expected: chromium.executablePath() });
const browser = await chromium.launch({ ...pick.launch, headless: true });
async function open() {
    const ctx = await browser.newContext({ viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1.25 });
    await ctx.route('**/*', (r) => (['GET', 'HEAD', 'OPTIONS'].includes(r.request().method()) ? r.continue() : r.abort()));
    const page = await ctx.newPage();
    page.on('pageerror', (e) => out.errors.push(String(e.message).slice(0, 160)));
    await page.goto(`${base}/fly/?scene=${SCENE}&${PARAMS}`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => ['ready', 'error'].includes(window.__gsfpv && window.__gsfpv.status), null, { timeout: 300000 });
    if (await page.waitForSelector('.screen.radio [data-action=radio-keyboard]', { timeout: 6000 }).then(() => true, () => false)) await page.locator('[data-action=radio-keyboard]').click();
    await page.waitForFunction(() => !document.querySelector('.screen.radio'), null, { timeout: 15000 }).catch(() => 0);
    await sleep(1500);
    await page.mouse.click(768, 440); await sleep(500);
    await page.evaluate(DRIVE, [[10, 0, 0]]); await sleep(500);
    const a = (await page.evaluate(READ)).drone; await sleep(1000);
    const b = (await page.evaluate(READ)).drone;
    return { ctx, page, flownIn1s: d3(a, b) };
}
async function poll(page, ms, ok) {
    const t0 = Date.now();
    for (;;) { const s = await page.evaluate(READ); if (ok(s) || Date.now() - t0 > ms) return { ...s, ms: Date.now() - t0 }; await sleep(200); }
}
const act = async (page, a) => { const b = page.locator(`[data-action="${a}"]`); if (!(await b.count())) return false; await b.first().click(); await sleep(250); return true; };
/** chord, Here, Build at speed: where the drone was at the press and what shows 0.6 s after Build */
async function press(page, chord) {
    const s0 = await page.evaluate(READ);
    await page.keyboard.press(chord);
    const pressed = (await page.evaluate(READ)).drone;
    const dlg = await poll(page, 3000, (s) => s.dialog);
    await sleep(500);
    await act(page, 'gen-where-here');
    await act(page, 'gen-build');
    await sleep(600);
    const atBuild = await page.evaluate(READ);
    return { s0, pressed, dialog: dlg.dialog, lock: s0.lock, atBuild };
}
/** samples until a new course or a box (or `ms`): the most the drone moved from `pressed` meanwhile */
async function follow(page, p, ms) {
    const t0 = Date.now();
    let s, maxMove = 0, paused = 0;
    const trail = [];
    for (;;) {
        s = await page.evaluate(READ);
        const fresh = s.gates > 0 && s.seed !== p.s0.seed;
        if (fresh || s.box || Date.now() - t0 > ms) break;
        maxMove = Math.max(maxMove, d3(p.pressed, s.drone) ?? 0);
        if (s.progress) paused++;
        if (trail.length < 12 && (!trail.length || d3(trail[trail.length - 1][1], s.drone) > 0.05)) trail.push([Date.now() - t0, s.drone, s.walls]);
        await sleep(250);
    }
    return { s, ms: Date.now() - t0, maxMove: Math.round(maxMove * 100) / 100, trail, course: s.gates > 0 && s.seed !== p.s0.seed, box: s.box };
}

try {
    {
        const { ctx, page, flownIn1s } = await open();
        const p = await press(page, 'Control+Shift+KeyG');
        const f = await follow(page, p, COURSE_MS);
        check('W1 fresh page at speed: Ctrl+Shift+G, Here, Build: the box shows at once with the walls step; the drone stays within 1 m of the press until the course shows',
            flownIn1s > 5 && p.lock && p.dialog && p.atBuild.progress && /walls/i.test(p.atBuild.pt ?? '') && f.course && f.maxMove <= 1,
            { flownIn1s, lock: p.lock, pressed: p.pressed, atBuild: { progress: p.atBuild.progress, pt: p.atBuild.pt, walls: p.atBuild.walls }, maxMoveM: f.maxMove, ms: f.ms, gates: f.s.gates, box: f.box, trail: f.trail, wallsAtEnd: f.s.walls });
        await ctx.close();
    }
    {
        const { ctx, page, flownIn1s } = await open();
        const p = await press(page, 'Shift+KeyG');
        await sleep(600);
        const mid = await page.evaluate(READ);
        await page.keyboard.press('Escape'); await sleep(300);
        const e1 = await page.evaluate(READ); await sleep(1500);
        const e2 = await page.evaluate(READ);
        check('W2 Esc while the walls build: the box showed at once, Esc closes it, problem cancelled, the flight goes on',
            flownIn1s > 5 && p.atBuild.progress && mid.walls !== 'on' && e1.problem === 'cancelled' && !e1.progress && !e1.dialog && (d3(e1.drone, e2.drone) ?? 0) > 5,
            { flownIn1s, pressed: p.pressed, atBuild: { progress: p.atBuild.progress, pt: p.atBuild.pt }, wallsAtEsc: mid.walls, problem: e1.problem, boxAfterEsc: e1.progress, movedIn1500ms: d3(e1.drone, e2.drone) });
        const q = await press(page, 'Shift+KeyG');
        const f = await follow(page, q, ANSWER_MS);
        check('W3 Shift+G, Here, Build again while the walls still build: a course or a box within 60 s, never a silent pause; the drone stays within 1 m of the press',
            (f.course || !!f.box) && f.ms <= ANSWER_MS && q.atBuild.progress && f.maxMove <= 1,
            { pressed: q.pressed, wallsAtPress: q.atBuild.walls, atBuild: { progress: q.atBuild.progress, pt: q.atBuild.pt }, course: f.course, gates: f.s.gates, box: f.box, ms: f.ms, maxMoveM: f.maxMove, problem: f.s.problem, trail: f.trail });
        await ctx.close();
    }
} catch (e) {
    out.errors.push(String(e && e.stack || e).slice(0, 400));
} finally {
    await browser.close();
}
out.pass = out.steps.length === 3 && out.steps.every((s) => s.pass);
save();
console.log(JSON.stringify({ pass: out.pass, steps: out.steps.map((s) => `${s.pass ? 'PASS' : 'FAIL'} ${s.name.slice(0, 60)}`), errors: out.errors.length }));
process.exit(out.pass ? 0 : 1);
