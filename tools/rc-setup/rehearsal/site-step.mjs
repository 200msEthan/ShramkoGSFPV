// The steps "site" and "siteDriver" of run.mjs: a release build of the simulator, served as the live site serves it (tools/bench/scripts/
// serve-csp.mjs, the real security policy), in the same Chrome with the same virtual DJI RC 2. What a pilot meets:
//   1. the Controls screen while the stick channel is refused: its words and picture
//   2. "Connect my controller", answered in Chrome's own choosers with the mouse
//   3. the setup program is run while the page stays open: does the page go on by itself? If not: one more press
//   4. a later visit: does the page find the controller with no press?
// "site": the channel has no driver, Chrome leaves the page's claim without an answer. "siteDriver": another program's driver is
// on it, as DJI Assistant 2 leaves it (the owner's case), and Chrome refuses the claim at once with NetworkError. Which of the
// two the page met is read from the page's own trail, so neither case can pass as the other. Each has an address of its own:
// what the pilot allowed and saved in the one is not there in the other.
// The page gets no permission from the machine: only the pick in Chrome's chooser gives it, as at a pilot's.
// Kept in <out>/site/ and <out>/siteDriver/: a picture and the visible words for each moment. The words are facts, not checks: the page's texts
// belong to the page's own tests. Checked is what must hold for any page that supports the RC 2, and more for a page that knows
// the setup program (it has the button "radio-connect-dji"): it must offer the program, go on by itself, and need no press
// later. The page runs with its own test switch render=off (apps/fly/src/app/test-modes.ts): a machine without a graphics
// card draws the scan so slowly that the page's timers would be measured and not its logic. So no picture shows the scan.

import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PORTS = { site: 47401, siteDriver: 47402 }, SCENE = '887f27aa'; // the scene the RC 2 probes of tools/bench use
const START_MS = 180000; // software drawing: the page starts slowly on a machine without a graphics card (estimate)

export async function visit(name, { SITE, ROOT, OUT, chrome, context, fresh, setup, status, until, installOtherDriver, removeOtherDriver, sleep, note, check, log, SKIP_SETUP, sh, HERE }) {
    const dir = join(OUT, name), PORT = PORTS[name], driven = name === 'siteDriver';
    const stick = (s) => s?.controllers[0]?.interfaces.find((i) => i.number === 0), driver = async () => { const c = stick(await status()); return c && { service: c.service, inf: c.inf, provider: c.provider, started: c.started, problem: c.problem }; };
    mkdirSync(dir, { recursive: true });
    const server = spawn(process.execPath, [join(ROOT, 'tools/bench/scripts/serve-csp.mjs'), join(SITE, 'dist'), String(PORT)], { env: { ...process.env, NGINX_CONF: join(SITE, 'nginx.conf') }, stdio: ['ignore', 'pipe', 'pipe'] });
    let said = '';
    for (const s of [server.stdout, server.stderr]) s.on('data', (d) => { said += d; });
    let page = null;
    try {
        await chrome();
        await fresh();
        if (driven) {
            await installOtherDriver();
            await until((s) => stick(s)?.service === 'libusb0' && stick(s).started, 'the other driver is on the stick channel');
        }
        const url = `http://localhost:${PORT}/en/fly/?scene=${SCENE}&nowarn=1&set.input.howToFly=false&render=off`;
        const errors = [];
        const open = async () => {
            page = await context().newPage();
            page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 300)));
            // the page leaves its trail in the tab when it is loaded again, and the next page takes it away: read it before that
            await page.addInitScript(() => { try { window.__trailBefore = sessionStorage.getItem('gsfpv.trail'); } catch { /* no storage on this address */ } });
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
                setup: !!document.querySelector('[data-testid=rc-setup]'), // the screen that offers the program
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
        const chooser = async (pick, shot) => {
            const r = await sh('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', join(HERE, 'chooser.ps1'), ...(pick ? ['-Pick'] : []), '-Shot', join(dir, shot)], { limit: 60000 });
            try { return JSON.parse(r.out.trim().split(/\r?\n/).pop()); } catch { return { error: (r.out + r.err).slice(-800) }; }
        };

        // 1. the channel is refused
        await open();
        await sleep(3000); // the page's own quiet search for controllers
        const first = await keep('1-controls-before');
        check('before the setup the page has no controller', first.controls && !first.wizard, first);

        // 2. the pilot's presses
        const before = await driver();
        note('driverOnTheChannel', before);
        check(driven ? 'another program\'s driver runs on the stick channel' : 'the stick channel has no driver', driven ? before?.service === 'libusb0' && before.started : before?.service === '' && before.problem === 28, before);
        const knows = await page.locator('[data-action=radio-connect-dji]').count() > 0;
        note('pageKnowsTheProgram', knows);
        const connect = async (name) => {
            const presses = [];
            for (let press = 1; press <= 3; press++) {
                const button = page.locator(knows ? '[data-action=radio-connect-dji]' : '[data-action=radio-connect]');
                if (!await button.isVisible().catch(() => false)) { presses.push('no such button now'); break; }
                await button.click();
                // the older page asks for radios and game controllers first, where the RC 2 never is, and then for USB devices
                const lists = [];
                do { lists.push(await chooser(true, `${name}-press-${press}-list-${lists.length + 1}`)); } while (lists.length < 3 && lists.at(-1).open && !lists.at(-1).picked);
                presses.push({ lists, picked: lists.at(-1).picked, under: (await look()).under });
                if (lists.at(-1).picked) break;
            }
            note(`${name}-presses`, presses);
            return !!presses.at(-1)?.picked;
        };
        check('the controller is in Chrome\'s list and can be picked', await connect('2'), 'see the pictures 2-chooser');
        if (knows) {
            const at = Date.now();
            let l;
            do { l = await look(); if (l.setup) break; await sleep(200); } while (Date.now() - at < 15000);
            check('the page offers the setup program', l.setup, { ms: Date.now() - at, words: l.words.slice(0, 400) });
        } else await sleep(5000);
        const refused = await keep('2-after-the-pick');
        note('wordsWhileRefused', refused.words.slice(0, 300));
        const still = await driver();
        check('the same driver is there while the page is refused', still?.service === before?.service, still);
        check('while the channel is refused the page has no sticks', !refused.wizard, refused);

        // 3. the program is run, the page stays open
        if (!SKIP_SETUP) {
            const r = await setup('--setup', '--quiet');
            check('Setup ends with 0', r.code === 0 && ['done', 'in-use-by-browser'].includes(r.json?.outcome) && stick(r.json)?.inf === 'winusb.inf', r);
        }
        const same = await connected(20000);
        note('goesOnByItself', same);
        await keep('3-same-page-after-setup');
        if (knows) {
            check('the page goes on by itself to the check screen', same.ok && same.wizard === 'check', same);
            // what the page met, in its own words: the first claim tells the two cases apart
            await page.reload({ waitUntil: 'load', timeout: START_MS });
            const kept = await page.evaluate(() => window.__trailBefore);
            const steps = (JSON.parse(kept ?? '{}').events ?? []).filter((e) => e.n?.startsWith('dji: ')).map((e) => ({ t: Math.round(e.t), step: e.n.slice(5) }));
            note('trail', steps);
            const claim = steps.find((s) => /claim|channel open/.test(s.step))?.step ?? 'no claim in the trail';
            note('thePageMet', `${before?.service || 'no driver'}: ${claim}`);
            check(driven ? 'Chrome refused the page at once with NetworkError' : 'Chrome left the page without an answer', claim === (driven ? 'claim refused (NetworkError)' : 'claim without an answer'), steps);
            check('and the sticks came only after that', steps.findIndex((s) => s.step === 'first sticks') > steps.findIndex((s) => s.step === claim), steps);
        }
        else if (!same.ok) {
            await connect('3-again');
            const again = await connected(10000);
            await keep('3-after-another-press');
            check('after the setup one more press connects the controller', again.ok, again);
        }
        await page.close();

        // 4. a later visit
        await open();
        const later = await connected(30000);
        note('laterVisit', later);
        const end = await keep('4-later-visit');
        if (knows) check('a later visit has the controller with no press', later.ok, { later, words: end.words.slice(0, 600) });
        note('pageErrors', errors);
        check('no errors on the page', errors.length === 0, errors);
        await page.close();
        if (driven) {
            const u = await setup('--undo', '--quiet');
            check('Undo gives the channel back to the other driver', u.code === 0 && u.json?.driverAfter === 'libusb0' && stick(u.json)?.started, u);
            await removeOtherDriver();
            await until((s) => stick(s)?.service === '', 'the other driver is gone');
        }
    } finally {
        await page?.close().catch(() => undefined);
        server.kill();
        if (said.trim()) log(`   server: ${said.trim().slice(0, 300)}`);
    }
}
