// Lane m90-gen S3 (the owner's message 90 of 2026-12-20): "the moment I pressed Ctrl-Shift-G should be taken as the place to
// generate in" and "let me set the minimum distance between obstacles and the maximum". The pilot's own path with the MOUSE
// at 1536x730, device scale 1.25, on scan d752c7bd:
//   1 lock     a click into the scene takes the pointer lock
//   2 speed    the craft flies at speed (the probe's drive sets its velocity each physics step, >= 6 m/s measured)
//   3 ctrl     key Ctrl+Shift+G in flight opens the Generate dialog (on the live site before this lane: nothing, the drone
//              flew on); Esc closes it
//   4 here     key Shift+G in flight, the mouse on Here and Build: the drone stays at the pressed place while the dialog is open
//              and while the course is made (< 1 m), the course's anchor is the pressed place (< 1.5 m, whole metres), gate 1
//              within the Here bound (ANCHOR_GATE_M 10 m over the ground) of the pressed place
//   5 row      key Shift+] doubles the scene size (x2: near the owner's own x2.3 of d752c7bd; at x1 the scan holds no course
//              with 10 m between any two gates by the pressed place, measured: the not-fit box), then key Shift+G again: the row 'Distance between gates: from [ ] m to [ ] m' shows the level's values
//   6 gaps     the mouse types 10 and 20 and presses the main button: the request and the course link carry them (.d10-20),
//              every two neighbouring gates are 10 to 20 m apart (straight, flown m: plan.ts gapsHold) and every two gates at
//              least 10 m; or the not-fit box names the distances (an answer, logged, the step FAILS: no course to judge)
// Usage: node tools/bench/scripts/m90-gen-accept.mjs <base with /en> <out.json>
// env: RENDER=on draws (hold the GPU lock C:/dev/.gpu-lock around the run); SHOT=<png> one picture when step 6's course is
// shown; COURSE_MS (default 240 s). Read only: every request that is not a GET, HEAD or OPTIONS, and analytics, are aborted
// (listed in the JSON); no save button is pressed. Exit 1 on a failure.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { pickBrowser } from '../src/chrome.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [base, outFile] = process.argv.slice(2);
if (!base || !outFile) { console.error('usage: m90-gen-accept.mjs <base with /en> <out.json>'); process.exit(2); }
const RENDER = process.env.RENDER === 'on';
const SHOT = process.env.SHOT || '';
const COURSE_MS = Number(process.env.COURSE_MS ?? 240000);
const SCENE = 'd752c7bd';
const ANCHOR_GATE_M = 10;
const SPEED = 10;
const GAPS = { minM: 10, maxM: 20 };
const PARAMS = `nowarn=1&set.input.howToFly=false&set.input.play=easy${RENDER ? '' : '&render=off'}`;

const out = { probe: 'm90-gen-accept', base, scene: SCENE, live: !/localhost|127\.0\.0\.1/.test(base), render: RENDER, viewport: '1536x730@1.25', date: new Date().toISOString(), steps: [], blocked: [], errors: [] };
const save = () => writeFileSync(outFile, JSON.stringify(out, null, 1));
const check = (step, name, pass, detail) => {
    out.steps.push({ step, name, pass: !!pass, detail });
    console.log(`${step} ${name} ${pass ? 'PASS' : 'FAIL'} ${JSON.stringify(detail).slice(0, 600)}`);
    save();
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** In the page: the course, its request and link, the drone, the dialog's distance row, the not-fit box. */
const READ = () => {
    const g = window.__gsfpv || {};
    const c = g.course;
    let poses = [];
    try { poses = c && c.gatePoses ? c.gatePoses() : []; } catch { poses = []; }
    const s = g.session && g.session.runner ? g.session.runner.sim.s : null;
    const dlg = document.querySelector('[data-testid=gen-dialog]');
    const row = dlg && dlg.querySelector('[data-testid=gen-gaps]');
    const box = document.querySelector('[data-testid="gen-noroom"]');
    return {
        lock: !!document.pointerLockElement, gates: c ? c.gates : 0, drawn: c ? c.drawn : 0, seed: c ? c.seed : null,
        poses: poses.map((q) => q.pos.map((v) => Math.round(v * 1000) / 1000)),
        request: c ? c.request ?? null : null, plan: c && c.plan ? { ok: c.plan.ok, reason: c.plan.reason ?? null, closed: c.plan.stats ? c.plan.stats.closed : null } : null,
        link: new URL(location.href).searchParams.get('course'),
        drone: s ? [s[0], s[1], s[2]].map((v) => Math.round(v * 100) / 100) : null,
        dialog: !!dlg, hint: dlg ? (dlg.querySelector('[data-testid=gen-where-hint]') || {}).textContent || null : null,
        row: row ? { text: row.textContent, min: row.querySelector('[data-testid=gen-gap-min]').value, max: row.querySelector('[data-testid=gen-gap-max]').value } : null,
        box: box ? (box.querySelector('.gen-noroom-text') || box).textContent : null,
        seenAt: window.__drive ? window.__drive.seenAt : null,
        size: g.session && g.session.transform ? g.session.transform.s : null
    };
};
/** the probe's drive: each physics step the craft keeps height and level attitude and flies at `v` (m/s, flown); with `v` null
 *  it hovers where it is. The step the course's gates first show is logged (`seenAt`: the craft's place then). */
const DRIVE = ([v]) => {
    const s = window.__gsfpv.session;
    const d = window.__drive = window.__drive || { v, h: null, hold: null, seenAt: null, marked: false, seed0: null };
    d.v = v;
    d.hold = null;
    if (!d.installed) {
        const prev = s.runner.onStep;
        s.runner.onStep = (sim) => {
            prev?.(sim);
            const st = sim.s;
            if (d.h === null) d.h = st[1] + 4;
            const c = window.__gsfpv.course;
            const n = c ? c.gates : 0;
            if (d.marked && n > 0 && c.seed !== d.seed0 && !d.seenAt) d.seenAt = [st[0], st[1], st[2]].map((x) => Math.round(x * 100) / 100);
            st[1] = d.h; st[4] = 0; st[49] = 0; st[6] = 1; st[7] = 0; st[8] = 0; st[9] = 0;
            if (d.v) { st[3] = d.v[0]; st[5] = d.v[2]; }
            else { if (!d.hold) d.hold = [st[0], st[2]]; st[0] = d.hold[0]; st[2] = d.hold[1]; st[3] = 0; st[5] = 0; }
        };
        d.installed = true;
    }
    return true;
};
/** marks the course shown now, so the drive logs the step a new one first shows */
const MARK = () => { const c = window.__gsfpv.course; window.__drive.marked = true; window.__drive.seed0 = c && c.gates > 0 ? c.seed : null; window.__drive.seenAt = null; return true; };
const flat = (a, b) => (a && b ? Math.round(Math.hypot(a[0] - b[0], a[2] - b[2]) * 100) / 100 : null);
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const pick = pickBrowser({ expected: chromium.executablePath() });
const browser = await chromium.launch({ ...pick.launch, headless: true });
async function poll(page, ms, ok) {
    const t0 = Date.now();
    for (;;) {
        const s = await page.evaluate(READ);
        if (ok(s) || Date.now() - t0 > ms) return { ...s, ms: Date.now() - t0 };
        await sleep(200);
    }
}
async function press(page, act) {
    const b = page.locator(`[data-testid=gen-dialog] [data-action="${act}"]`);
    if (!(await b.count())) return false;
    await b.first().click();
    await sleep(250);
    return true;
}

try {
    const ctx = await browser.newContext({ viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1.25 });
    await ctx.route('**/*', (route) => {
        const r = route.request();
        const u = r.url();
        if (!['GET', 'HEAD', 'OPTIONS'].includes(r.method()) || /google-analytics|googletagmanager|doubleclick/.test(u)) {
            out.blocked.push(`${r.method()} ${u.slice(0, 120)}`);
            return route.abort();
        }
        return route.continue();
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => out.errors.push(String(e.message).slice(0, 160)));
    await page.goto(`${base}/fly/?scene=${SCENE}&${PARAMS}`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => ['ready', 'error'].includes(window.__gsfpv && window.__gsfpv.status), null, { timeout: 300000 });
    const kb = await page.waitForSelector('.screen.radio [data-action=radio-keyboard]', { timeout: 6000 }).then(() => true, () => false);
    if (kb) await page.locator('[data-action=radio-keyboard]').click();
    await page.waitForFunction(() => !document.querySelector('.screen.radio'), null, { timeout: 15000 }).catch(() => 0);
    await page.waitForFunction(() => { const w = window.__gsfpv && window.__gsfpv.walls; return !w || w.state !== 'checking'; }, null, { timeout: 180000 }).catch(() => 0);
    await page.waitForFunction(() => !!(window.__gsfpv && window.__gsfpv.session && window.__gsfpv.session.baseCollision), null, { timeout: 240000 }).catch(() => 0);
    await sleep(1000);

    // 1 the pointer lock by a click into the scene
    await page.mouse.click(768, 440);
    await sleep(500);
    const s1 = await page.evaluate(READ);
    check(1, 'a click into the scene takes the pointer lock', s1.lock, { lock: s1.lock, drone: s1.drone });

    // 2 flight at speed
    await page.evaluate(DRIVE, [[SPEED, 0, 0]]);
    const a = (await page.evaluate(READ)).drone;
    await sleep(1000);
    const b = (await page.evaluate(READ)).drone;
    const speed = a && b ? Math.round(flat(a, b) * 10) / 10 : 0;
    check(2, 'the craft flies at speed', speed >= 6, { from: a, to: b, mPerS: speed });

    // 3 Ctrl+Shift+G opens the dialog in flight
    await page.keyboard.press('Control+Shift+KeyG');
    const s3 = await poll(page, 3000, (s) => s.dialog);
    check(3, 'key Ctrl+Shift+G in flight opens the Generate dialog', s3.dialog, { dialog: s3.dialog, hint: s3.hint });
    if (s3.dialog) { await page.keyboard.press('Escape'); await poll(page, 3000, (s) => !s.dialog); }
    await sleep(800);

    // 4 Shift+G in flight, Here, Build: the course grows at the pressed place
    await page.evaluate(MARK);
    const before = (await page.evaluate(READ)).drone;
    await page.keyboard.press('Shift+KeyG');
    const pressed = (await page.evaluate(READ)).drone;
    const open = await poll(page, 3000, (s) => s.dialog);
    await sleep(1500);
    const waited = (await page.evaluate(READ)).drone;
    const clicks = [await press(page, 'gen-where-here'), await press(page, 'gen-build')];
    const s4 = await poll(page, COURSE_MS, (s) => (s.gates > 0 && s.drawn > 0 && !!s.seenAt) || !!s.box);
    const anchor = s4.request && s4.request.anchor ? s4.request.anchor : null;
    const gate1 = s4.poses[0] || null;
    const d = { before, pressed, open: open.dialog, afterDialog1500ms: waited, clicks, appearedAt: s4.seenAt, anchor, gate1, gates: s4.gates, box: s4.box, ms: s4.ms,
        movedWhileOpen: flat(pressed, waited), movedUntilCourse: flat(pressed, s4.seenAt), anchorFromPressed: flat(pressed, anchor), gate1FromPressed: flat(pressed, gate1), hint: open.hint };
    check(4, 'Shift+G, Here, Build: the course is laid at the pressed place', open.dialog && clicks.every(Boolean) && !s4.box && s4.gates > 0 && d.movedWhileOpen !== null && d.movedWhileOpen < 1 && d.movedUntilCourse !== null && d.movedUntilCourse < 1 && d.anchorFromPressed !== null && d.anchorFromPressed <= 1.5 && d.gate1FromPressed !== null && d.gate1FromPressed <= ANCHOR_GATE_M, d);

    // 5 the scene at x2, the distance row with the level's values
    await page.evaluate(DRIVE, [null]);
    await sleep(800);
    await page.keyboard.press('Shift+BracketRight');
    const sized = await poll(page, 20000, (s) => s.size !== null && s.size > 1.9);
    await sleep(1500);
    // the drive holds the new frame's place and height (the resize moved the craft with the scene)
    await page.evaluate(() => { window.__drive.h = null; return true; });
    await page.evaluate(DRIVE, [null]);
    await sleep(800);
    await page.evaluate(MARK);
    await page.keyboard.press('Shift+KeyG');
    const s5 = await poll(page, 3000, (s) => s.dialog);
    check(5, "x2, the dialog's row 'Distance between gates' shows the level's values", sized.size > 1.9 && !!s5.row && /Distance between gates/.test(s5.row.text) && Number(s5.row.min) >= 1 && Number(s5.row.max) > Number(s5.row.min), { size: sized.size, row: s5.row });

    // 6 type 10 and 20, build: every gap within
    await page.click('[data-testid=gen-gap-min]', { clickCount: 3 });
    await page.keyboard.type(String(GAPS.minM));
    await page.click('[data-testid=gen-gap-max]', { clickCount: 3 });
    await page.keyboard.type(String(GAPS.maxM));
    await press(page, 'gen-where-here');
    const typed = (await page.evaluate(READ)).row;
    const built = await press(page, 'gen-build');
    const s6 = await poll(page, COURSE_MS, (s) => (s.gates > 0 && s.drawn > 0 && !!s.seenAt) || !!s.box);
    const p = s6.poses;
    const legs = [];
    for (let i = 0; i + 1 < p.length; i++) legs.push(Math.round(dist3(p[i], p[i + 1]) * 100) / 100);
    if (s6.plan && s6.plan.closed && p.length > 2) legs.push(Math.round(dist3(p[p.length - 1], p[0]) * 100) / 100);
    let least = Infinity;
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) least = Math.min(least, dist3(p[i], p[j]));
    const slack = 0.01;
    const legsOk = legs.length > 0 && legs.every((l) => l <= GAPS.maxM + slack) && least >= GAPS.minM - slack;
    const asked = !!s6.request && !!s6.request.gaps && s6.request.gaps.minM === GAPS.minM && s6.request.gaps.maxM === GAPS.maxM;
    const linked = typeof s6.link === 'string' && s6.link.includes(`.d${GAPS.minM}-${GAPS.maxM}`);
    if (SHOT && !s6.box) { await sleep(1500); await page.screenshot({ path: SHOT }); }
    check(6, `distances ${GAPS.minM} to ${GAPS.maxM} m: every gap within, every two gates >= ${GAPS.minM} m, the link carries them`, built && !s6.box && legsOk && asked && linked,
        { typed, request: s6.request, link: s6.link, gates: s6.gates, legs, least: Number.isFinite(least) ? Math.round(least * 100) / 100 : null, closed: s6.plan ? s6.plan.closed : null, box: s6.box, ms: s6.ms, gate1FromPressed: flat(s6.seenAt, p[0] || null) });
} catch (e) {
    out.errors.push(String(e && e.message || e).slice(0, 300));
} finally {
    await browser.close();
}
const failed = out.steps.filter((s) => !s.pass).map((s) => s.step);
out.pass = failed.length === 0 && out.steps.length === 6;
save();
console.log(JSON.stringify({ pass: out.pass, failed, steps: out.steps.length, errors: out.errors.length }));
process.exit(out.pass ? 0 : 1);
