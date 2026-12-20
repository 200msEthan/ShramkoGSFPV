// m87-scale acceptance, with the MOUSE (viewport 1536x730, device scale 1.25) on a release build against a LOCAL
// API on a copy of the catalogue and a test password of our own (never the live admin):
//   admin login -> Scenes -> d752c7bd -> Edit: the size row stands near the top -> type 1.5 -> Publish ->
//   a fresh profile opens fly/?scene=d752c7bd -> the page's scene size is 1.5 (window.__gsfpv.scale.size()).
//   DIST=<release dist> DATA=<data copy> SECRET=<json {password,hash}> OUT=<json path> SHOT=<png path> PY=<python> npx tsx src/m87-scale-accept.ts
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launchChrome } from './browser';
import { REPO } from './evidence';

const env = (k: string): string => { const v = process.env[k]; if (!v) throw new Error(`${k} missing`); return v; };
const DIST = env('DIST'), DATA = env('DATA'), OUT = env('OUT'), SHOT = env('SHOT'), PY = env('PY');
const secret = JSON.parse(readFileSync(env('SECRET'), 'utf8')) as { password: string; hash: string };
const SITE_PORT = 7620, API_PORT = 7621, SCENE = 'd752c7bd', WANT = 1.5;
const SITE = `http://127.0.0.1:${SITE_PORT}`, API = `http://127.0.0.1:${API_PORT}`;
const steps: { step: string; pass: boolean; got?: unknown }[] = [];
const step = (name: string, pass: boolean, got?: unknown): void => { steps.push({ step: name, pass, ...(got === undefined ? {} : { got }) }); console.log(pass ? 'PASS' : 'FAIL', name, got ?? ''); };
const children: ChildProcess[] = [];
const until = async (url: string): Promise<void> => { for (let i = 0; i < 100; i++) { try { if ((await fetch(url)).status < 500) return; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 300)); } throw new Error(`no ${url}`); };

async function main(): Promise<void> {
    children.push(spawn(PY, [join(REPO, 'apps', 'api', 'server.py')], {
        env: { ...process.env, DATA_DIR: DATA, PORT: String(API_PORT), ADMIN_PASSWORD_HASH: secret.hash, MIN_FREE_GB: '0',
            TG_BOT_TOKEN: '', TG_CHAT_ID: '', TG_OWNER_BOT_TOKEN: '', TG_OWNER_CHAT_ID: '', TG_OWNER_USER_ID: '', TG_WEBHOOK_SECRET: '',
            TG_API_BASE: 'http://127.0.0.1:9', GMAIL_USER: '', GMAIL_APP_PASSWORD: '', SMTP_HOST: '127.0.0.1', SMTP_PORT: '9' },
        stdio: 'ignore'
    }));
    children.push(spawn(process.execPath, [join(REPO, 'tools', 'bench', 'scripts', 'serve-csp.mjs'), DIST, String(SITE_PORT)], { stdio: 'ignore', env: { ...process.env, API_PROXY: API } }));
    await until(`${API}/api/health`);
    await until(`${SITE}/admin/`);
    const { browser } = await launchChrome({});
    try {
        const admin = await browser.newContext({ viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1.25 });
        const page = await admin.newPage();
        await page.goto(`${SITE}/admin/`);
        await page.waitForSelector('[data-testid=password]');
        await page.click('[data-testid=password]');
        await page.keyboard.type(secret.password);
        await page.keyboard.press('Enter');
        await page.waitForSelector('[data-testid=scene-list] li.row', { timeout: 20000 });
        step('admin login with the test password', true);
        const row = page.locator(`li.row[data-scene="${SCENE}"]`);
        step(`scene ${SCENE} is in the list`, (await row.count()) === 1);
        await row.locator('[data-action=edit]').first().click().catch(async () => { await row.getByRole('button', { name: /edit/i }).first().click(); });
        const scaleRow = row.locator('[data-row=scale]');
        await scaleRow.waitFor({ timeout: 5000 });
        const g = await page.evaluate((id) => {
            const li = document.querySelector(`li.row[data-scene="${id}"]`)!;
            const ed = li.querySelector('.editor')!.getBoundingClientRect();
            const r = li.querySelector('[data-row=scale]')!.getBoundingClientRect();
            const kids = [...li.querySelector('.editor')!.children];
            return { fromEditorTop: Math.round(r.top - ed.top), index: kids.indexOf(li.querySelector('[data-row=scale]')!), children: kids.length, visible: r.top >= 0 && r.bottom <= innerHeight };
        }, SCENE);
        step('the size row is near the top of the editor (second block, under 150 px from its top)', g.index <= 1 && g.fromEditorTop < 150, g);
        const input = scaleRow.locator('input');
        const before = await input.inputValue();
        const nowText = await scaleRow.locator('[data-scale-now]').textContent();
        step('the empty field says what the page uses', before === '' && /1/.test(nowText ?? ''), { before, nowText });
        await input.scrollIntoViewIfNeeded();
        await input.click();
        await page.keyboard.type(String(WANT));
        const after = await scaleRow.locator('[data-scale-now]').textContent();
        step('the row shows the value now set for every pilot', (after ?? '').includes(String(WANT)), after);
        await scaleRow.scrollIntoViewIfNeeded();
        await page.screenshot({ path: SHOT });
        await page.locator('[data-action=publish]').click();
        await page.waitForFunction(() => /published|publicad|opublik|опублик/i.test(document.querySelector('[data-testid=draft-status]')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => undefined);
        const cat = (await (await fetch(`${API}/api/catalog`)).json()) as { scenes?: { id: string; scale?: number }[] };
        const live = cat.scenes?.find((s) => s.id === SCENE)?.scale;
        step('the published catalogue carries the scale', live === WANT, live);
        await admin.close();

        const pilot = await browser.newContext({ viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1.25 });
        const fly = await pilot.newPage();
        fly.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 200)));
        fly.on('requestfailed', (r) => console.log('reqfail', r.url().slice(0, 120)));
        await fly.goto(`${SITE}/fly/?scene=${SCENE}`);
        await fly.locator('.level-answer').first().click({ timeout: 30000 }).catch(() => undefined);
        let size: unknown = null;
        const t0 = Date.now();
        while (Date.now() - t0 < 60000) {
            size = await fly.evaluate(() => (window as unknown as { __gsfpv?: { scale?: { size(): number } } }).__gsfpv?.scale?.size?.() ?? null).catch(() => null);
            if (typeof size === 'number') break;
            await fly.waitForTimeout(1000);
        }
        const why = size === WANT ? undefined : await fly.evaluate(() => { const h = (window as unknown as { __gsfpv?: { status?: string; events?: unknown[] } }).__gsfpv; return { status: h?.status, last: (h?.events ?? []).slice(-3), body: document.body.innerText.slice(0, 200) }; }).catch(() => null);
        step('a fresh profile opens the scene at the admin default', size === WANT, why ?? size);
        await pilot.close();
    } finally {
        await browser.close();
    }
}

main().catch((e) => step('run', false, String(e))).finally(() => {
    for (const c of children) c.kill();
    const pass = steps.length > 0 && steps.every((s) => s.pass);
    writeFileSync(OUT, JSON.stringify({ lane: 'm87-scale', viewport: '1536x730@1.25', pass, steps }, null, 2));
    console.log(pass ? 'ALL PASS' : 'SOME FAIL');
    process.exit(pass ? 0 : 1);
});
