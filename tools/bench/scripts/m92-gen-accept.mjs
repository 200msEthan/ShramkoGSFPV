// Lane m92-gen (the owner's message 92 of 2026-12-21): "pressed, and it is generated: the data fits itself to the place".
// The pilot's own path with the MOUSE at 1536x730 (device scale 1.25) on scan d752c7bd with the courses another author saved,
// each case in its own fresh profile: the drone stands at a place, key Shift+G opens the dialog, the mouse types the distances
// (and the number of gates, where the page has the field) and presses the main button; or in the course editor Add here at
// another place. A case PASSES when a new course is on the screen within LIMIT_S (20 s) of the press and, when it is not what
// was asked, one line says what was changed; the progress line never returns to a step it has left.
// Usage: node tools/bench/scripts/m92-gen-accept.mjs <base with /en> <out.json> [case,case...]
// env: JOBS (pages at a time, default 3); RENDER=on draws (hold the GPU lock C:/dev/.gpu-lock); SHOT=<png> a picture of the first
// case; WATCH_S how long a case is watched (default 45: a page before this lane is given time to show its circle);
// SCENE and FIXTURES for another scan. Read only: every request that is not GET, HEAD or OPTIONS is aborted and listed, no
// save button is pressed. On localhost /api/tracks is answered from .cache/m92 (live's own list and files, read by GET).
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pickBrowser } from '../src/chrome.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [base, outFile, only] = process.argv.slice(2);
if (!base || !outFile) { console.error('usage: m92-gen-accept.mjs <base with /en> <out.json> [cases]'); process.exit(2); }
const RENDER = process.env.RENDER === 'on';
const SHOT = process.env.SHOT || '';
const JOBS = Number(process.env.JOBS ?? 3);
const LIMIT_S = 20;
const WATCH_S = Number(process.env.WATCH_S ?? 45);
/** a case's hard end: the load, the course that was there, the watch */
const CASE_S = 150 + WATCH_S;
const SCENE = process.env.SCENE || 'd752c7bd';
const FIX = process.env.FIXTURES || '.cache/m92';
const LOCAL = /localhost|127\.0\.0\.1/.test(base);

/** flown places (scene size 2.297): two by the saved courses' first gates, four in the scan's own open air (m92-gen-fit.ts) */
const PLACES = {
    savedA: [-16.9, 6.7, 19.9], savedB: [-14.2, 6.2, 23.2], open1: [128.3, 33.8, -90.8], open2: [31.8, -17.6, 88.4], open3: [-30.2, -18.5, -90.8], open4: [-23.3, 50.8, 143.5]
};
/** the first course another author saved here (his reports' address carried a course) */
const SAVED = 'd752c7bd-ca576231';
/** level, distances (null: the level's own), gates asked (null: the default), `add`: by the editor's Add here over a course */
const CASES = {
    'gaps-pro': { at: 'savedA', level: 'pro', gaps: [10, 17] },
    'circle-saved': { at: 'open3', level: 'medium', gaps: [7, 17], saved: true },
    'add-saved': { at: 'open3', level: 'medium', gaps: [7, 17], saved: true, add: true },
    'circle-level': { at: 'open3', level: 'beginner', gaps: null },
    'add-other': { at: 'open2', level: 'pro', gaps: [5, 17], saved: true, add: true, editor: true },
    'high-air': { at: 'open4', level: 'medium', gaps: null },
    'no-level': { at: 'open2', level: 'pro', gaps: [5, 17] }
};
/** S3, the lane's acceptance: at each of the six places the key and the dialog's main button with the level's own, three
 *  distances and 20 gates asked; the editor's Add here of a generated course at three other places over the saved course */
for (const at of Object.keys(PLACES)) {
    CASES[`${at}-key`] = { at, level: 'beginner', gaps: null, enter: true };
    CASES[`${at}-10-17`] = { at, level: 'pro', gaps: [10, 17] };
    CASES[`${at}-7-17`] = { at, level: 'medium', gaps: [7, 17] };
    CASES[`${at}-3-8`] = { at, level: 'pro', gaps: [3, 8] };
    CASES[`${at}-20g`] = { at, level: 'medium', gaps: [10, 17], count: 20 };
}
for (const at of ['open1', 'open4', 'savedB']) CASES[`${at}-add`] = { at, level: 'medium', gaps: null, saved: true, add: true, editor: true };
const S1_CASES = ['gaps-pro', 'circle-saved', 'add-saved', 'circle-level', 'add-other', 'high-air', 'no-level'];
/** another scan (SCENE, FIXTURES): where the drone starts, at the scene's own size */
if (SCENE !== 'd752c7bd') {
    for (const k of Object.keys(CASES)) delete CASES[k];
    CASES['start-pro'] = { at: null, level: 'pro', gaps: [10, 17] };
    CASES['start-medium'] = { at: null, level: 'medium', gaps: [7, 17] };
}
// default: the S3 matrix; 's1': the S1 cases (the four reports); else a list
const wanted = !only ? Object.keys(CASES).filter((k) => !S1_CASES.includes(k)) : only === 's1' ? S1_CASES : only.split(',');
const out = { probe: 'm92-gen-accept', base, scene: SCENE, live: !LOCAL, limitS: LIMIT_S, date: new Date().toISOString(), cases: [], blocked: [] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const READ = () => {
    const g = window.__gsfpv || {}, c = g.course || {};
    let poses = [];
    try { poses = c.gatePoses ? c.gatePoses() : []; } catch { poses = []; }
    const txt = (q) => { const e = document.querySelector(q); return e && !e.hidden ? (e.textContent || '').replace(/\s+/g, ' ').trim() : null; };
    return {
        gates: c.gates || 0, drawn: c.drawn || 0, seed: c.seed ?? null, id: c.id ?? null, source: c.source ?? null, progress: c.progress ?? null, problem: c.problem ?? null,
        poses: poses.map((q) => q.pos.map((v) => Math.round(v * 100) / 100)), request: c.request ?? null, plan: c.plan ?? null,
        dialog: !!document.querySelector('[data-testid=gen-dialog]'), count: !!document.querySelector('[data-testid=gen-count]'),
        box: txt('[data-testid="gen-noroom"]'), adapted: txt('[data-testid="gen-adapted"]') ?? (c.adapted || null),
        editor: !!(c.editor && (typeof c.editor === 'function' ? c.editor() : c.editor))
    };
};
/** holds the craft at a flown place, level, each physics step */
const HOLD = (p) => {
    const s = window.__gsfpv.session, d = window.__hold = window.__hold || {};
    d.p = p;
    if (d.on) return true;
    const prev = s.runner.onStep;
    s.runner.onStep = (sim) => { prev?.(sim); const st = sim.s; st[0] = d.p[0]; st[1] = d.p[1]; st[2] = d.p[2]; st[3] = st[4] = st[5] = 0; st[6] = 1; st[7] = st[8] = st[9] = 0; };
    d.on = true;
    return true;
};
/** the step a progress line names, without its times: 'finding the free space' */
const stepOf = (line) => (line ? line.replace(/^[^:]*:\s*/, '').split(',')[0].replace(/\d+/g, '#').trim() : null);

async function poll(page, ms, ok) {
    const t0 = Date.now();
    for (;;) {
        const s = await page.evaluate(READ);
        if (ok(s) || Date.now() - t0 > ms) return { ...s, ms: Date.now() - t0 };
        await sleep(200);
    }
}
const click = async (page, act) => {
    const b = page.locator(`[data-testid=gen-dialog] [data-action="${act}"]`);
    if (!(await b.count())) return false;
    await b.first().click();
    await sleep(150);
    return true;
};
const type = async (page, id, v) => {
    if (!(await page.locator(`[data-testid=${id}]`).count())) return false;
    await page.click(`[data-testid=${id}]`, { clickCount: 3 });
    await page.keyboard.type(String(v));
    return true;
};

/** each case has its own browser: tabs of one headless browser share the frames and starve each other */
async function runCase(name) {
    let bound = null;
    const browser = await chromium.launch({ ...pickBrowser({ expected: chromium.executablePath() }).launch, headless: true });
    const C = CASES[name], res = { name, ...C, pass: false, why: [], errors: [] };
    const ctx = await browser.newContext({ viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1.25 });
    try {
        // a page that stops answering (79a57eff ran out of memory in Add here) ends the case, never the probe's wait
        const frozen = new Promise((_, no) => { bound = setTimeout(() => no(new Error(`the page stopped answering: no end after ${CASE_S} s`)), CASE_S * 1000); });
        await Promise.race([frozen, (async () => {
        await ctx.route('**/*', (route) => {
            const r = route.request(), u = new URL(r.url());
            if (!['GET', 'HEAD', 'OPTIONS'].includes(r.method()) || /google-analytics|googletagmanager|doubleclick/.test(u.host)) {
                out.blocked.push(`${r.method()} ${u.pathname}`.slice(0, 100));
                return route.abort();
            }
            if (LOCAL && u.pathname === '/api/tracks') return route.fulfill({ json: u.searchParams.get('scene') === SCENE && existsSync(`${FIX}/list.json`) ? JSON.parse(readFileSync(`${FIX}/list.json`, 'utf8')) : { v: 1, sort: 'top', page: 1, pages: 1, tracks: [] } });
            const m = LOCAL ? /^\/api\/tracks\/([0-9a-z-]+)\/v\d+$/.exec(u.pathname) : null;
            if (m && existsSync(`${FIX}/${m[1]}.json`)) return route.fulfill({ json: JSON.parse(readFileSync(`${FIX}/${m[1]}.json`, 'utf8')) });
            return route.continue();
        });
        const page = await ctx.newPage();
        page.on('pageerror', (e) => res.errors.push(String(e.message).slice(0, 160)));
        await page.goto(`${base}/fly/?scene=${SCENE}&nowarn=1&set.input.howToFly=false&set.input.play=easy${C.at ? '&sz=2.297' : ''}${C.saved ? `&course=${SAVED}` : ''}&set.course.level=${C.level}${RENDER ? '' : '&render=off'}`, { waitUntil: 'load', timeout: 60000 });
        await page.waitForFunction(() => ['ready', 'error'].includes(window.__gsfpv && window.__gsfpv.status), null, { timeout: 60000, polling: 250 });
        if (await page.waitForSelector('.screen.radio [data-action=radio-keyboard]', { timeout: 4000 }).then(() => true, () => false)) await page.locator('[data-action=radio-keyboard]').click();
        await page.waitForFunction(() => !!(window.__gsfpv.session && window.__gsfpv.session.collision), null, { timeout: 60000, polling: 250 });
        res.size = await page.evaluate(() => { const t = window.__gsfpv.session.transform; return { s: t.s, t: [...t.t] }; });
        // the scene's own course (the author's default or the first saved one) settles before the drone goes to its place
        const s0 = await poll(page, C.saved ? 30000 : 1000, (s) => s.gates > 0 && !s.progress);
        res.shown = { gates: s0.gates, source: s0.source };
        await page.mouse.click(768, 440);
        // the places are flown metres in the frame of report R-20261221-0002: carried into the page's own offset
        const off = [-36.425, -3.163, -3.751], k = res.size.s / 2.297, p = PLACES[C.at];
        if (p) await page.evaluate(HOLD, p.map((v, i) => (v - off[i]) * k + res.size.t[i]));
        await sleep(600);
        if (C.add && s0.gates === 0) res.why.push('no course to add to');
        if (C.editor) {
            await page.keyboard.press('Shift+KeyB');
            await sleep(1500);
        }
        const before = await page.evaluate(READ);
        if (C.editor) {
            // the editor's own way: its Course menu, Generate (the question about unsaved changes answered yes)
            for (const q of ['[data-top="course"]', '.ce-menu [data-item="generate"]', '.life-ask [data-ask="yes"]'])
                await page.locator(q).first().click({ timeout: 4000 }).catch((e) => res.errors.push(`${q}: ${String(e.message).slice(0, 60)}`));
            await sleep(400);
            res.editorOpen = before.editor;
        } else await page.keyboard.press('Shift+KeyG');
        const d = await poll(page, 4000, (s) => s.dialog);
        if (!d.dialog) res.why.push('no dialog');
        // the key's case leaves the dialog as it opens (Here; Enter on a focused button presses that button, by design)
        res.where = C.enter ? true : await click(page, C.add ? 'gen-where-add' : 'gen-where-here');
        if (C.gaps) { await type(page, 'gen-gap-min', C.gaps[0]); await type(page, 'gen-gap-max', C.gaps[1]); }
        if (C.count) res.countField = await type(page, 'gen-count', C.count);
        // the key's case builds with Enter (the dialog's own key), every other with the mouse on the main button
        if (C.enter) await page.keyboard.press('Enter');
        else await click(page, 'gen-build');
        const t0 = Date.now(), steps = [];
        let s;
        for (;;) {
            s = await page.evaluate(READ);
            const st = stepOf(s.progress);
            if (st && steps[steps.length - 1] !== st) steps.push(st);
            const fresh = s.gates > 0 && !s.progress && JSON.stringify(s.poses) !== JSON.stringify(before.poses);
            if (fresh || (s.box && s.box !== before.box) || (s.problem && s.problem !== before.problem) || Date.now() - t0 > WATCH_S * 1000) { res.course = fresh; break; }
            await sleep(200);
        }
        res.seconds = Math.round((Date.now() - t0) / 100) / 10;
        res.steps = steps;
        res.returns = steps.length - new Set(steps).size;
        Object.assign(res, { gates: s.gates, before: before.gates, box: s.box, problem: s.problem, adapted: s.adapted, request: s.request, plan: s.plan && { ok: s.plan.ok, reason: s.plan.reason ?? null, changed: s.plan.changed ?? null } });
        if (!res.course) res.why.push('no course on the screen');
        if (res.seconds > LIMIT_S) res.why.push(`took over ${LIMIT_S} s`);
        if (res.returns > 0) res.why.push(`the progress line went back ${res.returns} times`);
        if (C.count && !res.countField) res.why.push('no field for the number of gates');
        if (C.add && res.course && s.gates <= before.gates) res.why.push('nothing was added');
        const made = C.add ? s.gates - before.gates : s.gates;
        if (res.course && C.count && made !== C.count && !s.adapted) res.why.push('changed without a line');
        if (res.course && s.plan && s.plan.changed && !s.adapted) res.why.push('adapted without a line');
        // measured here, not taken from the page's word: gate to gate as the course lies, against the distances asked
        const legs = s.poses.slice(1).map((q, i) => Math.hypot(...q.map((v, k) => v - s.poses[i][k])));
        res.legs = legs.length ? [Math.min(...legs), Math.max(...legs)].map((v) => Math.round(v * 100) / 100) : null;
        if (res.course && !C.add && C.gaps && res.legs && (res.legs[0] < C.gaps[0] - 0.6 || res.legs[1] > C.gaps[1] + 0.6) && !s.adapted) res.why.push(`gates ${res.legs.join(' to ')} m apart without a line`);
        // by the drone, the height counted (a course on the roof 30 m over the drone is not here), or said with its distance
        if (p && res.course) {
            const old = new Set(before.poses.map((q) => q.join())), place = p.map((v, i) => (v - off[i]) * k + res.size.t[i]);
            const fresh = C.add ? s.poses.filter((q) => !old.has(q.join())) : s.poses.slice(0, 1);
            res.awayM = Math.round(Math.min(...fresh.map((q) => Math.hypot(...q.map((v, i) => v - place[i])))) * 10) / 10;
            if (res.awayM > 14 && !(s.plan && s.plan.changed && s.plan.changed.movedM && s.adapted)) res.why.push(`the nearest new gate is ${res.awayM} m from the drone without a line`);
        }
        // Add here keeps every gate the course had
        const has = new Set(s.poses.map((q) => q.join()));
        if (res.course && C.add && !before.poses.every((q) => has.has(q.join()))) res.why.push('a kept gate moved');
        if (SHOT && name === wanted[0]) await page.screenshot({ path: SHOT });
        })()]);
    } catch (e) {
        res.why.push(String((e && e.message) || e).slice(0, 200));
    } finally {
        clearTimeout(bound);
        await Promise.race([browser.close().catch(() => undefined), sleep(10000)]);
    }
    res.pass = res.why.length === 0;
    out.cases.push(res);
    writeFileSync(outFile, JSON.stringify(out, null, 1));
    console.log(`${name} ${res.pass ? 'PASS' : 'FAIL'} ${res.seconds ?? '-'} s gates ${res.gates ?? '-'} returns ${res.returns ?? '-'} ${JSON.stringify({ why: res.why, box: res.box, problem: res.problem, adapted: res.adapted, shown: res.shown, errors: res.errors }).slice(0, 420)}`);
}

const queue = [...wanted];
await Promise.all(Array.from({ length: JOBS }, async () => { for (let n = queue.shift(); n; n = queue.shift()) await runCase(n); }));
out.pass = out.cases.length === wanted.length && out.cases.every((c) => c.pass);
writeFileSync(outFile, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ pass: out.pass, passed: out.cases.filter((c) => c.pass).length, of: wanted.length }));
process.exit(out.pass ? 0 : 1);
