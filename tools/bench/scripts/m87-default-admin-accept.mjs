// Lane m87-default-admin acceptance (the owner's message 87): the admin picks a scene's default course from a list of the
// scene's courses (the admin's own and pilots'), publishes it, sees the public catalogue name it, sees the mark in the Tracks
// tab, removes it there and publishes again. With the MOUSE (Playwright's mouse clicks) at 1536 x 730, device scale 1.25,
// headless Chrome through tools/bench/src/chrome.mjs. The native drop-down of a <select> cannot be opened by a mouse in
// headless Chrome: the probe clicks the select, then chooses the option with selectOption (what the drop-down's click does).
// Everything is LOCAL: a release dist served by serve-csp.mjs with API_PROXY to apps/api/server.py on a COPY of the data
// (never the original, never the live site), logged in with a made-up TEST password; no mail or Telegram can leave.
//   node tools/bench/scripts/m87-default-admin-accept.mjs <dist> <data copy> <out.json> [shot.png]
// Prints one JSON verdict, exits 1 on a failure.
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pickBrowser } from '../src/chrome.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
const require = createRequire(ROOT + '/tools/bench/package.json');
const { chromium } = require('playwright');
const [DIST, DATA, OUT, SHOT] = process.argv.slice(2);
if (!DIST || !DATA || !OUT) { console.error('usage: m87-default-admin-accept.mjs <dist> <data copy> <out.json> [shot.png]'); process.exit(2); }
const SITE_PORT = 7540, API_PORT = 7541;
const SITE = `http://127.0.0.1:${SITE_PORT}`;
const SCENE = 'd752c7bd';
const OWNER_COURSES = ['d752c7bd-82adfc8d', 'd752c7bd-ca576231'];
const PICK = OWNER_COURSES[0];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const steps = {};
const step = (id, pass, facts = {}) => { steps[id] = { pass: !!pass, ...facts }; console.error(id, pass ? 'PASS' : 'FAIL', JSON.stringify(facts).slice(0, 300)); };

const password = `test-${randomBytes(12).toString('base64url')}`;
const hash = execFileSync('python', [join(ROOT, 'tools', 'admin', 'hash_password.py'), '--stdin'], { input: `${password}\n` }).toString().trim().slice('ADMIN_PASSWORD_HASH='.length);
const api = spawn('python', [join(ROOT, 'apps', 'api', 'server.py')], {
    env: { ...process.env, DATA_DIR: DATA, PORT: String(API_PORT), ADMIN_PASSWORD_HASH: hash, MIN_FREE_GB: '0',
        TG_BOT_TOKEN: '', TG_CHAT_ID: '', TG_API_BASE: 'http://127.0.0.1:9', GMAIL_USER: '', GMAIL_APP_PASSWORD: '', SMTP_HOST: '127.0.0.1', SMTP_PORT: '9' },
    stdio: 'ignore'
});
const site = spawn(process.execPath, [join(ROOT, 'tools', 'bench', 'scripts', 'serve-csp.mjs'), DIST, String(SITE_PORT)], { stdio: 'ignore', env: { ...process.env, API_PROXY: `http://127.0.0.1:${API_PORT}` } });
const stop = () => { api.kill(); site.kill(); };

async function publicDefault() {
    const r = await fetch(`${SITE}/api/catalog`, { headers: { 'Cache-Control': 'no-cache' } });
    const doc = await r.json();
    const s = (doc.scenes ?? []).find((x) => x.id === SCENE);
    return { status: r.status, found: !!s, defaultCourse: s?.defaultCourse ?? null };
}

let browser;
try {
    for (let i = 0; i < 60; i++) { try { if ((await fetch(`${SITE}/api/catalog`)).ok) break; } catch { /* not up yet */ } await sleep(500); }
    const before = await publicDefault();
    step('0-public-catalogue-before', before.found && before.defaultCourse === null, before);

    const pick = pickBrowser({ expected: chromium.executablePath() });
    browser = await chromium.launch({ ...pick.launch });
    const ctx = await browser.newContext({ viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1.25 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const posts = [];
    page.on('response', (r) => { if (r.request().method() === 'POST') posts.push(`${new URL(r.url()).pathname} ${r.status()}`); });
    const waitPost = (path) => page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === path, { timeout: 15000 });

    await page.goto(`${SITE}/admin/`);
    await page.waitForSelector('[data-testid=password]');
    await page.click('[data-testid=password]');
    await page.keyboard.type(password);
    await page.keyboard.press('Enter');
    await page.waitForSelector('[data-testid=scene-list] li.row', { timeout: 20000 });
    step('1-login-test-password', posts.includes('/api/admin/login 200'), { posts: [...posts] });

    const row = `[data-testid=scene-list] li.row[data-scene="${SCENE}"]`;
    await page.click(`${row} [data-action=edit]`);
    const sel = `${row} select[data-field=defaultCourse]`;
    await page.waitForSelector(`${sel}:not([disabled])`, { timeout: 15000 });
    const options = await page.$$eval(`${sel} option`, (os) => os.map((o) => ({ value: o.value, text: o.textContent ?? '' })));
    const openHiddenBefore = await page.$eval(`${row} [data-action=default-course-open]`, (a) => a.hidden);
    const label = await page.$eval(`${row} [data-testid=default-course] label span`, (e) => e.textContent);
    step('2-default-course-row-lists-owner-courses',
        label === 'Default course' && options[0]?.value === '' && OWNER_COURSES.every((id) => options.some((o) => o.value === id && /^Course \w+ - generator, .+, \d+ gates$/.test(o.text))) && openHiddenBefore,
        { label, options, openHiddenBefore });

    const draftSaved = waitPost('/api/admin/catalog/draft');
    await page.click(sel);
    await page.selectOption(sel, PICK);
    await draftSaved;
    const open = await page.$eval(`${row} [data-action=default-course-open]`, (a) => ({ hidden: a.hidden, href: a.getAttribute('href'), target: a.target }));
    const note = await page.$eval(`${row} [data-testid=default-course-note]`, (e) => e.textContent);
    step('3-pick-writes-draft-open-link', !open.hidden && open.target === '_blank' && (open.href ?? '').includes(PICK) && /Publish/.test(note ?? ''), { open, note });
    if (SHOT) await page.screenshot({ path: SHOT });

    let published = waitPost('/api/admin/catalog/publish');
    await page.click('[data-action=publish]');
    const pub1 = (await published).status();
    const after = await publicDefault();
    step('4-publish-public-catalogue-names-it', pub1 === 200 && after.defaultCourse === PICK, { publish: pub1, ...after });

    await page.click('[data-tab=tracks]');
    await page.waitForSelector('[data-testid=t-scene]');
    await page.click('[data-testid=t-scene]');
    await page.selectOption('[data-testid=t-scene]', SCENE);
    const trow = `[data-testid=t-list] li.row[data-id="${PICK}"]`;
    await page.waitForSelector(`${trow} [data-testid=t-default]`, { timeout: 15000 });
    const mark = await page.$eval(`${trow} [data-testid=t-default]`, (e) => ({ text: e.textContent, visible: e.getBoundingClientRect().width > 0 }));
    const otherMarks = await page.$$eval(`[data-testid=t-list] li.row:not([data-id="${PICK}"]) [data-testid=t-default]`, (es) => es.length);
    const makeOnOther = await page.$$eval(`[data-testid=t-list] li.row:not([data-id="${PICK}"]) [data-action=t-default-make]`, (es) => es.length);
    step('5-tracks-shows-mark', mark.visible && /Default course/.test(mark.text ?? '') && !/in the draft/.test(mark.text ?? '') && otherMarks === 0 && makeOnOther >= 1, { mark, otherMarks, makeOnOther });

    const removed = waitPost('/api/admin/catalog/draft');
    await page.click(`${trow} [data-action=t-default-remove]`);
    await removed;
    await sleep(500);
    const said = await page.evaluate(() => [...document.querySelectorAll('[role=status]')].map((e) => e.textContent).join(' | '));
    const markGoneDraft = await page.$$eval(`${trow} [data-testid=t-default]`, (es) => es.length);
    const liveOnly = await page.$$eval(`${trow} [data-testid=t-default-live]`, (es) => es.map((e) => e.textContent));
    step('6-remove-default-writes-draft', markGoneDraft === 0 && liveOnly.length === 1 && /removed in the draft\. Publish/.test(said), { said, liveOnly });

    await page.click('[data-tab=scenes]');
    await page.waitForSelector('[data-testid=scene-list] li.row', { timeout: 15000 });
    published = waitPost('/api/admin/catalog/publish');
    await page.click('[data-action=publish]');
    const pub2 = (await published).status();
    const end = await publicDefault();
    await page.click('[data-tab=tracks]');
    await page.waitForSelector('[data-testid=t-scene]');
    await page.selectOption('[data-testid=t-scene]', SCENE);
    await page.waitForSelector(`${trow}`, { timeout: 15000 });
    await sleep(300);
    const marksEnd = await page.$$eval('[data-testid=t-list] [data-testid=t-default], [data-testid=t-list] [data-testid=t-default-live]', (es) => es.length);
    step('7-publish-again-gone', pub2 === 200 && end.defaultCourse === null && marksEnd === 0, { publish: pub2, ...end, marksEnd });
    step('8-no-page-errors', errors.length === 0, { errors });
} catch (e) {
    step('run', false, { error: String(e).slice(0, 400) });
} finally {
    await browser?.close();
    stop();
}
const pass = Object.values(steps).every((s) => s.pass);
const verdict = { probe: 'm87-default-admin-accept', site: SITE, data: DATA, view: '1536x730@1.25', pass, steps };
writeFileSync(OUT, JSON.stringify(verdict, null, 2));
console.log(JSON.stringify({ pass, steps: Object.fromEntries(Object.entries(steps).map(([k, v]) => [k, v.pass ? 'PASS' : 'FAIL'])) }));
process.exit(pass ? 0 : 1);
