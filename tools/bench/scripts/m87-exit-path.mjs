// Lane m87-exit, stage S3 (docs/wip/m87-exit.md; the owner's message 87: "I press Exit and it does not exit"): the pilot's
// path out of the course editor with the MOUSE, as a person does it. Load the scan, close the Controls screen by a click,
// click into the scene (pointer lock), Shift+B opens the editor (a course is made first when there is none), then:
//   round 1: move the selected gate by its arrow (drag), Exit -> the Save / Leave / Stay dialog; Esc -> Stay (the editor
//            stays); Exit again -> the dialog (picture); Leave without saving -> the editor closed, the flight's screen back.
//   round 2 (localhost only, the save is answered by a stub of POST /api/tracks): Shift+B, move a gate, Exit -> the dialog,
//            Save with no name -> the editor stays and the name field takes the focus; type a name, Exit -> Save -> closed.
//   round 3: Shift+B, no change, ONE Exit press closes, no dialog.
//   node tools/bench/scripts/m87-exit-path.mjs <address with /en> <scan> <out.json>
// env: QUERY (more query, e.g. &render=off), COURSE_MS (wait for the course, default 480000), SHOT (picture path). LINKED=1 (car 15: the address's course must stay on, with its chip and 'Course: hide', after every close; round 2 skipped)
// Never saves, sends or creates anything on an address that is not localhost (round 2 is skipped there). Headless
// (tools/bench/src/chrome.mjs pickBrowser); takes no GPU lock itself (wrap it). Exit 1 on a FAIL.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pickBrowser } from '../src/chrome.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [base, scan, outPath] = process.argv.slice(2);
if (!base || !scan || !outPath) {
    console.error('usage: m87-exit-path.mjs <address /en> <scan> <out.json>');
    process.exit(2);
}
const env = process.env;
const W = 1536, H = 730, DSF = 1.25;
const QUERY = env.QUERY || '';
const SHOT = env.SHOT || 'U:/Temp/gsfpv-train6/shots/m87-exit-dialog.png';
const LIVE = !/localhost|127\.0\.0\.1/.test(base);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SNAP = `(() => {
    const h = window.__gsfpv || {}; const c = h.course || {}; const e = c.editor || {};
    const shown = (q) => { const x = document.querySelector(q); return !!x && x.getClientRects().length > 0 && getComputedStyle(x).visibility !== 'hidden'; };
    const tb = document.querySelector('.ce-topbar');
    const ask = document.querySelector('.ce-exit-ask');
    const act = document.activeElement;
    return { open: !!e.open, changed: !!e.changed, said: String(e.said || '').slice(0, 160), courseGates: c.gates ?? null, courseOn: !!c.on, source: c.source ?? null,
        topbar: shown('.ce-topbar'), topLine: tb ? ((tb.querySelector('.ce-tb-line') || {}).textContent || '').slice(0, 160) : null,
        panel: shown('.course-editor'), ask: shown('.ce-exit-ask'), askText: ask ? (ask.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 200) : null,
        askButtons: ask ? [...ask.querySelectorAll('button')].map((b) => (b.dataset.exit || 'x') + ':' + (b.textContent || '').trim()) : null,
        override: h.session ? !!h.session.cameraOverride : null, paused: h.session ? !!h.session.paused : null,
        active: act ? act.tagName + (act.className ? '.' + String(act.className).split(' ')[0] : '') : null, status: h.status ?? null };
})()`;

const res = { address: base, scan, size: [W, H], dsf: DSF, query: QUERY, live: LIVE, date: new Date().toISOString(), steps: {}, log: [] };
const fails = [];
function judge(step, ok, why) {
    res.steps[step] = { ok, ...why };
    if (!ok) fails.push(step);
    return ok;
}

const pick = pickBrowser({ expected: chromium.executablePath() });
const browser = await chromium.launch({ ...pick.launch, headless: true });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, hasTouch: false, isMobile: false });
const page = await ctx.newPage();
page.on('pageerror', (e) => res.log.push(`pageerror: ${e.message}`.slice(0, 300)));
page.on('console', (m) => { if (m.type() === 'error') res.log.push(`console: ${m.text()}`.slice(0, 300)); });
const posted = [];
if (LIVE) {
    // car 15 S3 (deploy/live-checks.sh): read-only on a live site, every request but GET, HEAD and OPTIONS, and
    // analytics, is aborted and listed in the JSON
    res.blocked = [];
    await ctx.route('**/*', (route) => {
        const r = route.request(); const u = r.url();
        if (!['GET', 'HEAD', 'OPTIONS'].includes(r.method()) || /google-analytics|googletagmanager|doubleclick/.test(u)) {
            res.blocked.push(`${r.method()} ${u.slice(0, 120)}`);
            return route.abort();
        }
        return route.continue();
    });
} else {
    // the save's answer as the API gives it (201, id, version, editToken); nothing leaves the machine
    await page.route('**/api/tracks', async (route) => {
        if (route.request().method() !== 'POST') return route.continue();
        posted.push((route.request().postData() || '').length);
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 'abcdef12-0123abcd', version: 1, editToken: 'f'.repeat(32) }) });
    });
}
const cdp = await ctx.newCDPSession(page);
const snap = () => page.evaluate(SNAP);
async function until(fn, ok, ms, step = 300) {
    const t0 = Date.now();
    let v = await fn();
    while (!ok(v) && Date.now() - t0 < ms) { await sleep(step); v = await fn(); }
    return { ok: ok(v), v, ms: Date.now() - t0 };
}
async function shiftB() {
    await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'ShiftLeft', key: 'Shift', windowsVirtualKeyCode: 16, modifiers: 8 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyB', key: 'B', text: 'B', unmodifiedText: 'B', windowsVirtualKeyCode: 66, modifiers: 8 });
    await sleep(60);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyB', key: 'B', windowsVirtualKeyCode: 66, modifiers: 8 });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'ShiftLeft', key: 'Shift', windowsVirtualKeyCode: 16, modifiers: 0 });
}
const boxOf = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, sel);
async function clickSel(sel, after = 800) {
    const b = await boxOf(sel);
    if (!b) return false;
    await page.mouse.move(b.x, b.y, { steps: 4 });
    await page.mouse.click(b.x, b.y);
    await sleep(after);
    return true;
}
async function openEditor(round) {
    await shiftB();
    const op = await until(snap, (s) => s.open && s.topbar, Number(env.COURSE_MS || 480000), 1000);
    await sleep(1500);
    return judge(`${round}.open`, op.ok, { ms: op.ms, topLine: op.v.topLine, gates: op.v.courseGates });
}
/** a change by the mouse: the selected gate's x arrow dragged (the view's own hit test finds it); else Add gate + a click */
async function moveGate(round) {
    const part = await page.evaluate(() => {
        const v = window.__gsfpvEditView ? window.__gsfpvEditView() : null;
        const hit = window.__gsfpvEditHit;
        if (!v || !v.stand || !hit) return null;
        const [cx, cy] = v.stand.screen;
        for (let r = 6; r <= 170; r += 2) for (let a = 0; a < 360; a += 5) {
            const x = Math.round(cx + r * Math.cos((a * Math.PI) / 180)), y = Math.round(cy + r * Math.sin((a * Math.PI) / 180));
            const p = hit(x, y);
            const same = (dx, dy) => (hit(x + dx, y + dy) || []).join('/') === (p || []).join('/');
            if (p && p[0] === 'move' && same(2, 0) && same(-2, 0) && same(0, 2) && same(0, -2)) return { at: [x, y], part: p, axes: v.axes ?? null };
        }
        return null;
    });
    let how = 'none';
    if (part) {
        how = `drag ${part.part.join('/')}`;
        const ax = part.axes && part.axes.x ? part.axes.x : [1, 0];
        const [x, y] = part.at;
        await page.mouse.move(x, y, { steps: 3 });
        await sleep(150);
        await page.mouse.down();
        await page.mouse.move(x + ax[0] * 90, y + ax[1] * 90, { steps: 12 });
        await page.mouse.up();
        await sleep(700);
    }
    let s = await snap();
    if (!s.changed && (await clickSel('.ce-topbar [data-top="add"]', 500))) {
        how += ' then add';
        const spot = await page.evaluate(([w, h]) => { for (const fy of [0.72, 0.66, 0.78, 0.6]) for (const fx of [0.5, 0.4, 0.6, 0.3]) { const e = document.elementFromPoint(w * fx, h * fy); if (e && e.tagName === 'CANVAS') return [w * fx, h * fy]; } return [w * 0.5, h * 0.72]; }, [W, H]);
        await page.mouse.click(spot[0], spot[1]);
        s = (await until(snap, (v) => v.changed, 5000)).v;
    }
    return judge(`${round}.change`, s.changed, { how, topLine: s.topLine });
}
async function exitPress() {
    const ok = await clickSel('.ce-topbar [data-top="exit"]', 900);
    return { pressed: ok, s: await snap() };
}
const closedOk = (s) => !s.open && !s.topbar && !s.panel && !s.ask && s.override === false;

// LINKED=1 (car 15, seams c and d): the address carries a course (QUERY=&course=<saved id> or a share link's course); it must
// be on before the editor opens, and after every close the same course stays on, the course chip shows, and the pause menu's
// row says 'Course: hide' (course.menu.off). Read by the eye of the page: the chip's box and the row's words.
const LINKED = env.LINKED === '1';
let linked = null;
const pauseOpen = async () => !!(await boxOf('#ui .pause-menu'));
async function courseKept(step) {
    const s = await snap();
    const chip = await page.evaluate(() => { const c = document.querySelector('.course-chip'); return c && !c.hidden && c.getClientRects().length ? (c.textContent || '').trim().slice(0, 120) : null; });
    await page.keyboard.press('Escape');
    let how = 'Esc';
    if (!(await until(pauseOpen, (v) => v, 4000, 250)).ok) { await page.keyboard.press('KeyP'); how = 'P'; }
    const open = (await until(pauseOpen, (v) => v, 6000, 250)).ok;
    const ROW = '[data-action="pause.course.toggle"]';
    if (open && !(await boxOf(ROW))) await clickSel('[data-action="menu-more"]', 500);
    const row = await page.evaluate((q) => { const e = document.querySelector(q); return e ? (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80) : null; }, ROW);
    const hideWord = await page.evaluate(() => window.__gsfpv?.t ? window.__gsfpv.t('course.menu.off') : 'Course: hide');
    await page.keyboard.press('Escape');
    await until(pauseOpen, (v) => !v, 4000, 250);
    if (await pauseOpen()) { await page.keyboard.press('KeyP'); await sleep(600); }
    await page.mouse.click(W / 2, H / 2);
    await sleep(700);
    const ok = s.courseOn && s.courseGates === linked.gates && s.source === linked.source && !!chip && open && !!row && row.includes(hideWord);
    return judge(`${step}.courseKept`, ok, { courseOn: s.courseOn, gates: s.courseGates, source: s.source, want: linked, chip, pause: { how, open, row, hideWord } });
}
const brief = (s) => ({ open: s.open, topbar: s.topbar, panel: s.panel, ask: s.ask, override: s.override, topLine: s.topLine, said: s.said });

try {
    await page.goto(`${base}/fly/?scene=${scan}&nowarn=1${QUERY}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    const ready = await until(() => page.evaluate(() => window.__gsfpv?.status ?? null), (v) => v === 'ready' || v === 'error', 300000, 1000);
    if (!judge('0.ready', ready.v === 'ready', { status: ready.v, ms: ready.ms })) throw new Error('not ready');
    await page.waitForSelector('.screen.radio [data-action="radio-keyboard"]', { timeout: 20000 }).catch(() => null);
    await clickSel('.screen.radio [data-action="radio-keyboard"]', 1500);
    await page.mouse.click(W / 2, H / 2);
    await sleep(900);
    res.lock = await page.evaluate(() => !!document.pointerLockElement);
    if (LINKED) {
        // the link's course comes on by itself (the walls first when the scan has none)
        const on = await until(snap, (v) => v.courseOn && v.courseGates > 0, Number(env.COURSE_MS || 480000), 1000);
        linked = { gates: on.v.courseGates, source: on.v.source };
        if (!judge('L.linkedOn', on.ok, { ...linked, ms: on.ms })) throw new Error('the linked course did not come on');
    }

    // round 1: change, Exit -> dialog; Esc = Stay; Exit -> dialog; Leave without saving
    // train 6 v1516-verify: the flown course's gates before the change (course.gatePoses), compared after Leave without saving
    const poses = () => page.evaluate(() => JSON.stringify((window.__gsfpv?.course?.gatePoses?.() ?? []).map((g) => [...g.pos, ...g.quat].map((n) => Math.round(n * 1000)))));
    const poses0 = await poses();
    if (!(await openEditor('1'))) throw new Error('editor did not open');
    const posesOpen = await poses();
    await moveGate('1');
    let e = await exitPress();
    if (!judge('1.exitAsks', e.pressed && e.s.ask && e.s.open, { ...brief(e.s), askText: e.s.askText, buttons: e.s.askButtons, active: e.s.active })) throw new Error('no dialog at the first Exit with changes');
    await page.keyboard.press('Escape');
    await sleep(600);
    let s = await snap();
    judge('1.escStays', !s.ask && s.open && s.topbar && s.changed, brief(s));
    // train 6 v1516-verify: the dialog's own Stay, by the mouse (the Esc above is the key's way)
    e = await exitPress();
    const stayClicked = e.s.ask ? await clickSel('.ce-exit-ask [data-exit="stay"]', 800) : false;
    s = await snap();
    judge('1.stayClickStays', e.s.ask && stayClicked && !s.ask && s.open && s.topbar && s.changed, { asked: e.s.ask, stayClicked, ...brief(s) });
    e = await exitPress();
    judge('1.exitAsksAgain', e.s.ask && e.s.open, brief(e.s));
    mkdirSync(dirname(SHOT), { recursive: true });
    await page.screenshot({ path: SHOT });
    await clickSel('.ce-exit-ask [data-exit="leave"]', 1200);
    s = await snap();
    judge('1.leaveCloses', closedOk(s), brief(s));
    // the course as it was: the same gates, places and turns as before the editor opened (or as the editor first made it)
    const posesAfter = await poses();
    const want = poses0 !== '[]' ? poses0 : posesOpen;
    judge('1.courseAsItWas', posesAfter === want && want !== '[]', { gatesBefore: JSON.parse(want).length, gatesAfter: JSON.parse(posesAfter).length, same: posesAfter === want, hadCourse: poses0 !== '[]' });
    if (LINKED) await courseKept('1');

    // round 2: Save from the dialog (localhost only)
    if (LIVE) res.steps['2.skipped'] = { ok: true, why: 'a save on the live site is not allowed' };
    else if (LINKED) res.steps['2.skipped'] = { ok: true, why: 'LINKED: a save makes another course; rounds 1 and 3 hold the linked one' };
    else {
        await openEditor('2');
        await moveGate('2');
        e = await exitPress();
        judge('2.exitAsks', e.s.ask && e.s.open, brief(e.s));
        await clickSel('.ce-exit-ask [data-exit="save"]', 1200);
        s = await snap();
        judge('2.saveNoNameStays', !s.ask && s.open && s.topbar && /ce-name/.test(s.active || ''), { ...brief(s), active: s.active });
        if (/ce-name/.test(s.active || '')) await page.keyboard.type('Probe Pilot', { delay: 20 });
        else await page.fill('.ce-name', 'Probe Pilot').catch(() => {});
        await sleep(300);
        e = await exitPress();
        judge('2.exitAsksNamed', e.s.ask && e.s.open, brief(e.s));
        await clickSel('.ce-exit-ask [data-exit="save"]', 500);
        let done = await until(snap, closedOk, 20000);
        const diag = () => page.evaluate(() => { const v = window.__gsfpvEditView ? window.__gsfpvEditView() : null; const o = document.querySelector('.ce-fix-offer'); return { s: v && v.edit4 ? { save: v.edit4.s.save, fix: v.edit4.s.fix } : null, offer: o && !o.hidden ? (o.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200) : null }; });
        const d1 = done.ok ? null : await diag();
        // a course with warnings: the n-save dialog in the window asks first; the pilot's mouse presses Save as it is
        let asIs = false;
        if (!done.ok && d1 && d1.offer) {
            asIs = await clickSel('.ce-fix-offer [data-testid="save-as-is"]', 500);
            done = await until(snap, closedOk, 20000);
        }
        judge('2.saveCloses', done.ok && posted.length > 0, { ...brief(done.v), posted: posted.length, ms: done.ms, warnings: d1, asIs });
    }

    // round 3: no change, one press closes (a round 2 that left the editor open is closed first by Leave without saving)
    if ((await snap()).open) {
        res.steps['3.closedFirst'] = { ok: true, why: 'round 2 left the editor open' };
        const e0 = await exitPress();
        if (e0.s.ask) await clickSel('.ce-exit-ask [data-exit="leave"]', 1200);
    }
    await openEditor('3');
    e = await exitPress();
    judge('3.onePressCloses', closedOk(e.s), brief(e.s));
    if (LINKED) await courseKept('3');
} catch (err) {
    res.error = String(err).slice(0, 400);
    if (!fails.length) fails.push('error');
}
res.final = await snap().catch(() => null);
res.fails = fails;
res.log = res.log.slice(0, 30);
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(res, null, 1));
console.log(JSON.stringify({ verdict: fails.length ? 'FAIL' : 'PASS', steps: Object.fromEntries(Object.entries(res.steps).map(([k, v]) => [k, v.ok ? 'PASS' : 'FAIL'])), error: res.error ?? null }));
await browser.close();
process.exit(fails.length ? 1 : 0);
