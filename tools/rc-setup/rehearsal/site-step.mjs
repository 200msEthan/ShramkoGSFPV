// The step "site" of run.mjs: a release build of the simulator, served as the live site serves it (tools/bench/scripts/
// serve-csp.mjs, the real security policy), in the same Chrome with the same virtual DJI RC 2. What a pilot meets:
//   1. the Controls screen while the stick channel is refused: its words and picture
//   2. "Connect my controller", answered in Chrome's own choosers with the mouse
//   3. the setup program is run while the page stays open: does the page go on by itself?
//   4. a later visit: the page finds the controller with no press
// Kept in <out>/site/: a picture and the visible words for each moment. The words are facts, not checks: the page's texts
// belong to the page's own tests. Checked is what must hold for any page that supports the RC 2.
//
// To add a check for a page that knows the program: work with `look()` after the moment it belongs to.

import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PORT = 47401, SCENE = '887f27aa'; // the scene the RC 2 probes of tools/bench use
const START_MS = 180000; // software drawing: the page starts slowly on a machine without a graphics card (estimate)

export async function visit({ SITE, ROOT, OUT, chrome, context, fresh, setup, sleep, note, check, log, SKIP_SETUP, sh, HERE }) {
    const dir = join(OUT, 'site');
    mkdirSync(dir, { recursive: true });
    const server = spawn(process.execPath, [join(ROOT, 'tools/bench/scripts/serve-csp.mjs'), join(SITE, 'dist'), String(PORT)], { env: { ...process.env, NGINX_CONF: join(SITE, 'nginx.conf') }, stdio: ['ignore', 'pipe', 'pipe'] });
    let said = '';
    for (const s of [server.stdout, server.stderr]) s.on('data', (d) => { said += d; });
    let page = null;
    try {
        await chrome();
        await fresh();
        const url = `http://localhost:${PORT}/en/fly/?scene=${SCENE}&nowarn=1&set.input.howToFly=false`;
        const errors = [];
        const open = async () => {
            page = await context().newPage();
            page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 300)));
            await page.goto(url, { waitUntil: 'load', timeout: START_MS });
            await page.waitForFunction(() => window.__gsfpv?.status === 'ready' && document.querySelector('.screen.radio'), null, { timeout: START_MS });
            await page.bringToFront();
        };
        const look = () => page.evaluate(() => {
            const w = window.__gsfpv?.radio?.wizard?.state, screen = document.querySelector('.screen.radio');
            return {
                controls: !!screen, wizard: w ? (w.stage ? `${w.id}/${w.stage}` : w.id) : null,
                key: window.__gsfpv?.radio?.hid?.key ?? w?.profile?.deviceKey ?? null,
                under: (document.querySelector('[data-testid=radio-connect-say]')?.textContent ?? '').trim(),
                words: (screen ?? document.body).innerText.replace(/\n{2,}/g, '\n').trim()
            };
        });
        const keep = async (name) => {
            const l = await look();
            await page.screenshot({ path: join(dir, `${name}.png`) }).catch((e) => log(`   no picture: ${e.message.split('\n')[0]}`));
            writeFileSync(join(dir, `${name}.txt`), l.words + '\n');
            log(`   ${name}: wizard ${l.wizard}, key ${l.key}, "${l.under}"`);
            return l;
        };
        /** until the page has the controller: the wizard or the check screen for the RC 2, or it has left for the flight */
        const connected = async (limit) => {
            const at = Date.now();
            let l;
            do { l = await look(); if (l.wizard || !l.controls) return { ok: true, ms: Date.now() - at, wizard: l.wizard, key: l.key }; await sleep(250); } while (Date.now() - at < limit);
            return { ok: false, ms: Date.now() - at, wizard: l.wizard, key: l.key };
        };
        const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
        const chooser = async (pick, shot) => {
            const r = await sh('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', join(HERE, 'chooser.ps1'), ...(pick ? ['-Pick', b64(pick)] : []), '-Shot', join(dir, shot)], { limit: 60000 });
            try { return JSON.parse(r.out.trim().split(/\r?\n/).pop()); } catch { return { error: (r.out + r.err).slice(-800) }; }
        };

        // 1. the channel is refused
        await open();
        await sleep(3000); // the page's own quiet search for controllers
        const first = await keep('1-controls-before');
        check('before the setup the page has no controller', first.controls && !first.wizard, first);

        // 2. the pilot's presses
        const presses = [];
        for (let press = 1; press <= 3; press++) {
            const button = page.locator('[data-action=radio-connect]');
            if (!await button.isVisible().catch(() => false)) { presses.push('no such button on this page'); break; }
            await button.click();
            // the first chooser is for radios and game controllers: the RC 2 is never in it; the second lists USB devices
            const list = await chooser('KATMAI', `2-chooser-${press}`);
            if (list.open && !list.row) await chooser('', `2-chooser-${press}-close`);
            await sleep(2500);
            const l = await look();
            presses.push({ chooser: list, under: l.under, wizard: l.wizard });
            if (list.row) break;
        }
        note('presses', presses);
        const refused = await keep('2-after-the-press');
        check('while the channel is refused the page has no sticks', !refused.wizard, refused);

        // 3. the program is run, the page stays open
        if (!SKIP_SETUP) {
            const r = await setup('--setup', '--quiet');
            check('Setup ends with 0', r.code === 0 && ['done', 'in-use-by-browser'].includes(r.json?.outcome), r);
        }
        const same = await connected(20000);
        note('goesOnByItself', same);
        await keep('3-same-page-after-setup');
        await page.close();

        // 4. a later visit
        await open();
        const later = await connected(30000);
        note('laterVisit', later);
        const end = await keep('4-later-visit');
        check('a later visit has the controller with no press', later.ok, { later, words: end.words.slice(0, 600) });
        note('pageErrors', errors);
        check('no errors on the page', errors.length === 0, errors);
    } finally {
        await page?.close().catch(() => undefined);
        server.kill();
        if (said.trim()) log(`   server: ${said.trim().slice(0, 300)}`);
    }
}
