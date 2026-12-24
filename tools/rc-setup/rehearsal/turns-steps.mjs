// The steps of version 1.1: DJI's programs and the simulator take turns with the controller, and the part that stays comes and
// goes cleanly. run.mjs hands over its helpers (x). The DJI program is a stand-in (stand-in/StandIn.cs): nothing of DJI's.

import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FOLDER = 'C:\\Program Files\\Shramko Controller Setup', SERVICE = 'ShramkoControllerSetup';
const ENTRY = 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\ShramkoControllerSetup';
const DA2 = 'C:\\Program Files (x86)\\DJI Product\\DJI Assistant 2 (Rehearsal)';
const V1 = { url: 'https://github.com/AndriiShramko/ShramkoGSFPV/releases/download/controller-setup-v1.0.0/ShramkoControllerSetup.exe', sha: 'e7a51709e8850def52f99fc668be74dbbb628fd82e5336ada8e4253388b79658' };

let count = 0; // stand-ins started in this run, each has a file of its own

/** The stand-in for a DJI program: assistant() with a window, background() without, start() for any other place and maker. */
export function standIn({ HERE, OUT, LIBUSB, sh, sleep }) {
    let built = null;

    /** Compiles the stand-in with a maker's name in the file (or none), once for each. */
    async function build(maker) {
        built ??= {};
        if (built[maker]) return built[maker];
        const dir = join(OUT, 'stand-in');
        mkdirSync(dir, { recursive: true });
        const info = join(dir, `maker-${Object.keys(built).length}.cs`), exe = info.replace(/\.cs$/, '.exe');
        writeFileSync(info, maker ? `[assembly: System.Reflection.AssemblyCompany("${maker}")]\n` : '\n');
        const r = await sh('C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe', ['/nologo', '/target:winexe', '/platform:x64', '/r:System.Windows.Forms.dll', `/out:${exe}`, join(HERE, 'stand-in\\StandIn.cs'), info]);
        if (r.code !== 0) throw new Error(`the stand-in was not compiled: ${r.out} ${r.err}`);
        return built[maker] = exe;
    }

    /** Starts a copy of the stand-in from this place. events: [ms since its start, words]. */
    async function start(path, { maker = '', args = ['--window', '--reads'] } = {}) {
        const from = await build(maker), dir = path.slice(0, path.lastIndexOf('\\'));
        mkdirSync(dir, { recursive: true });
        copyFileSync(from, path);
        copyFileSync(join(LIBUSB, 'bin/amd64/libusb0.dll'), join(dir, 'libusb0.dll'));
        const file = join(OUT, `stand-in-${++count}.txt`), at = Date.now();
        const p = spawn(path, [...args, '--log', file], { windowsHide: false });
        const ended = new Promise((ok) => { p.on('close', ok); p.on('error', ok); });
        const events = () => (existsSync(file) ? readFileSync(file, 'utf8') : '').split(/\r?\n/).filter(Boolean).map((l) => [Number(l.slice(0, 13)) - at, l.slice(14)]);
        const one = {
            at, events, pid: p.pid,
            /** the time of the first event with these words after `after` ms, or null */
            async when(words, limit, after = -1) {
                for (const end = Date.now() + limit; ;) {
                    const e = events().find(([t, w]) => t > after && w.startsWith(words));
                    if (e) return e[0];
                    if (Date.now() > end) return null;
                    await sleep(25);
                }
            },
            async close() { const t = Date.now(); p.stdin.end(); await Promise.race([ended, sleep(5000)]); if (p.exitCode === null) p.kill(); return t; }
        };
        return one;
    }
    const assistant = (o) => start(`${DA2}\\DJIEngine\\DJIBrowser\\DJIBrowser.exe`, { maker: 'GitHub, Inc.', ...o }); // as DJI Assistant 2's window says it
    const background = (args) => start(`${DA2}\\DJIEngine\\DJIService.exe`, { args });
    return { start, assistant, background };
}

export function turnsSteps(x) {
    const { OUT, EXE, usbip, sh, ps, setup, status, until, tree, difference, attach, replugged, take, flies, fresh, rc, letGo, drive, note, check, log, sleep, installOtherDriver, noOtherDriver, channel, onWinUsb } = x;
    const theirs = (s) => channel(s)?.service === 'libusb0' && channel(s).started, ours = (s) => s.verdict === 'ready';
    const middle = (a) => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)];
    const { start, assistant, background } = standIn(x);

    const serviceLog = async () => { try { return readFileSync(`${FOLDER}\\log.txt`, 'utf8'); } catch { return ''; } };
    const serviceOf = async () => JSON.parse((await ps(`Get-CimInstance Win32_Service -Filter "Name='${SERVICE}'" | Select-Object Name,State,StartMode,StartName,PathName,ProcessId | ConvertTo-Json -Compress`)).out || 'null');

    /** DJI's driver is there, the program was run, the page has the channel or could have it. */
    async function together() {
        await fresh();
        await installOtherDriver();
        await until(theirs, 'the other driver is on the channel');
        const r = await setup('--setup', '--quiet');
        check('Setup: done, the service runs', r.code === 0 && r.json?.outcome === 'done' && r.json.service.good, r);
        if (process.argv.includes('--stop-service')) {
            log('   the service is stopped (negative control)');
            await ps(`Stop-Service ${SERVICE}`);
        }
        await until((s) => channel(s) && onWinUsb(channel(s)), 'the channel has Windows\' driver');
    }
    async function apart() {
        await letGo();
        note('serviceLog', (await serviceLog()).split(/\r?\n/).slice(-60));
        await setup('--undo', '--quiet');
        await noOtherDriver();
    }
    /** What stays of a DJI program's folder goes, too. */
    const clean = () => rmSync('C:\\Program Files (x86)\\DJI Product', { recursive: true, force: true });

    /** Snapshot of what an installation can leave: driver packages, services, folders, the list of apps, devices. */
    async function computer() {
        const r = await ps(`
Get-ChildItem C:\\Windows\\System32\\DriverStore\\FileRepository | ForEach-Object { 'package ' + $_.Name }
Get-ChildItem HKLM:\\SYSTEM\\CurrentControlSet\\Services | ForEach-Object { 'service ' + $_.PSChildName }
foreach ($d in 'C:\\Program Files','C:\\Program Files (x86)','C:\\ProgramData','C:\\Windows\\System32\\drivers') { Get-ChildItem -Force $d | ForEach-Object { 'folder ' + $_.FullName } }
foreach ($k in 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall','HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall','HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall') { Get-ChildItem $k -ErrorAction SilentlyContinue | ForEach-Object { 'app ' + $_.Name } }
foreach ($k in 'Run','RunOnce') { foreach ($h in 'HKLM','HKCU') { (Get-Item "$($h):\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\$k" -ErrorAction SilentlyContinue).Property | ForEach-Object { "autostart $h $k " + $_ } } }
(Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager').PendingFileRenameOperations | Where-Object { $_ -match 'Shramko' } | ForEach-Object { 'pending ' + $_ }
Get-ScheduledTask -ErrorAction SilentlyContinue | ForEach-Object { 'task ' + $_.TaskPath + $_.TaskName }`);
        const all = new Map(r.out.split(/\r?\n/).filter(Boolean).map((l) => [l, 'there']));
        for (const [k, v] of await tree()) if (/VID_2CA3/i.test(k)) all.set(`device ${k}`, v);
        return all;
    }

    return {
        /**
         * The owner's wish: the page flies; a DJI program starts and has the controller; it is closed and the page goes on. First the
         * page holds the channel (nobody is pushed), then five turns with nobody holding, for the times.
         */
        async turns() {
            await together();
            await take();
            const mine = await rc('poll', 0, 250, 20000);
            check('the page flies', mine.ok, mine);
            const session = (await ps('(Get-Process -Id $PID).SessionId')).out.trim();
            note('sessionOfTheRehearsal', session);

            await rc('startReading', 0, 9000);
            let a = await assistant();
            check('its window opened', await a.when('window', 15000) !== null, a.events());
            await sleep(6000);
            const flying = await rc('stopReading');
            flies(flying, 'the page that holds the controller keeps it: the sticks kept coming');
            check('no gap over a second while the service asked for the channel', flying.longestGapMs < 1000, flying.longestGapMs);
            check('and the DJI program waits', await a.when('sticks', 0) === null, a.events());
            const freed = Date.now() - a.at;
            await letGo();
            const got = await a.when('sticks', 20000);
            note('afterThePageLetGoMs', got === null ? null : got - freed);
            check('the page lets go: the DJI program gets the sticks', got !== null, a.events());
            const s = await status();
            check('--status says who has it', s.verdict === 'with-dji' && s.dji.work === 'yes' && s.dji.program === 'DJI Assistant 2 (Rehearsal)' && theirs(s), s);
            if (got === null) { await a.close(); await apart(); return; }

            const waiting = rc('poll', 0, 250, 60000), closed = await a.close();
            const back = await waiting;
            note('pageAgainAfterCloseMs', Date.now() - closed);
            check('it is closed: the waiting page opens the channel by itself', back.ok, back);
            if (back.ok) flies(await rc('read', 0, 2500), 'and flies again');
            await letGo();

            const there = [], again = [];
            for (let i = 0; i < 5; i++) {
                a = await assistant();
                there.push(await a.when('sticks', 20000));
                await sleep(1500);
                const t = await a.close();
                await until(ours, 'the simulator\'s turn');
                again.push(Date.now() - t);
                await sleep(10000); // more than six turns in a minute and the service rests, see turnsQuick
            }
            note('fromStartToSticksMs', there);
            note('fromCloseToReadyMs', again);
            check('five more turns, all of them', !there.includes(null), there);
            check('the DJI program has the sticks about two seconds after its start (middle of five)', middle(there.map((v) => v ?? 1e9)) < 3000, there);
            await apart();
        },

        /** a page behind another window takes the channel for a moment every few seconds: the hand-over must fit into its gaps */
        async turnsPeek() {
            await together();
            await take();
            check('control: the page can have the channel', (await rc('poll', 0, 250, 20000)).ok);
            await letGo();
            const there = [], back = [];
            for (const wait of [200, 1500, 3000]) {
                await rc('startPeeks', 0, 3000, 400);
                await sleep(1500 + wait);
                const a = await assistant(), got = await a.when('sticks', 30000);
                there.push(got);
                await sleep(8000);
                const taken = a.events().filter(([, w]) => w.startsWith('lost')).length;
                check(`the page looked again and again and took nothing from the DJI program (${wait})`, got !== null && taken === 0, a.events().slice(-6));
                const t = await a.close();
                let open = null;
                for (const end = Date.now() + 30000; Date.now() < end && !(open = (await rc('peeks')).find(([at, w]) => at > t && w === 'open'));) await sleep(100);
                back.push(open ? open[0] - t : null);
                await rc('stopPeeks');
                await letGo();
            }
            note('fromStartToSticksMs', there);
            note('pageAgainAfterCloseMs', back);
            check('every turn, there and back', !there.includes(null) && !back.includes(null), { there, back });
            await apart();
        },

        /** an update restarts the controller while DJI's program is at work */
        async turnsRestart() {
            await together();
            const a = await assistant();
            check('the DJI program has the sticks', await a.when('sticks', 20000) !== null, a.events());
            const back = [];
            for (let i = 0; i < 4; i++) {
                const n = a.events().filter(([, w]) => w === 'sticks').length;
                await replugged('1-1', [0, 500, 2000, 8000][i]);
                const at = Date.now();
                const again = await until((s) => theirs(s), 'back with the other driver');
                check(`restart ${i + 1}: it comes back as DJI's`, again.verdict === 'with-dji', again);
                for (const end = Date.now() + 20000; Date.now() < end && a.events().filter(([, w]) => w === 'sticks').length === n;) await sleep(50);
                back.push(a.events().filter(([, w]) => w === 'sticks').length > n ? Date.now() - at : null);
            }
            note('sticksAgainAfterRestartMs', back);
            check('it has the sticks after every restart', !back.includes(null), a.events());
            const text = await serviceLog();
            check('the service changed nothing meanwhile', !text.split('DJI: open').pop().includes('to the simulator'), text.slice(-3000));
            await a.close();
            await until(ours, 'closed: the simulator\'s turn');
            await apart();
        },

        /** DJI Assistant 2 can leave a part without a window behind */
        async turnsBackground() {
            await together();
            await sleep(30000); // the controller is there for longer than the service leaves a new one alone
            const idle = await background(['--loads']), a = await assistant();
            check('the DJI program has the sticks', await a.when('sticks', 20000) !== null, a.events());
            let t = await a.close();
            await until(ours, 'a background part that holds nothing: the simulator\'s turn');
            note('withAnIdleBackgroundPartMs', Date.now() - t);
            await idle.close();

            const b = await assistant();
            check('the next turn', await b.when('sticks', 20000) !== null, b.events());
            const holder = await background(['--reads']); // it waits for the channel and has it as soon as the window's part ends
            await sleep(1000);
            await b.close();
            check('control: the background part holds the channel', await holder.when('sticks', 20000) !== null, holder.events());
            await sleep(25000);
            const s = await status();
            check('it keeps it: no lost answers, no other driver', theirs(s) && !holder.events().some(([, w]) => w.startsWith('lost')), { s, e: holder.events().slice(-5) });
            t = await holder.close();
            await until(ours, 'it lets go: the simulator\'s turn');
            note('afterTheBackgroundPartEndedMs', Date.now() - t);
            await apart();
        },

        /** the pilot sets the controller up first and installs DJI's program afterwards */
        async turnsLater() {
            await fresh();
            const r = await setup('--setup', '--quiet');
            check('Setup without DJI\'s driver', r.json?.outcome === 'done' && r.json.service.good, r);
            await installOtherDriver();
            await sleep(3000);
            note('afterTheInstallation', (await status()).controllers[0].interfaces[0]);
            await until(ours, 'the simulator can still fly');
            const a = await assistant(), got = await a.when('sticks', 20000);
            note('fromStartToSticksMs', got);
            check('its first start: it has the sticks', got !== null, a.events());
            await a.close();
            await until(ours, 'closed: the simulator\'s turn');
            await apart();
            clean();
        },

        /** which programs count: by folder, by maker and USB library, never by name alone */
        async turnsWho() {
            await together();
            const seen = {};
            for (const [name, path, maker, args, counts] of [
                ['a DJI program elsewhere that reads the controller', 'C:\\Rehearsal\\DJI Virtual Flight\\Game.exe', 'Shenzhen DJI Technology Co.,Ltd', ['--window', '--reads'], true],
                ['a DJI program without a USB library (as DJI Studio)', 'C:\\Rehearsal\\DJI Studio\\DJI Studio.exe', 'DJI', ['--window'], false],
                ['a program that only has the name', 'C:\\Rehearsal\\x\\DJI Assistant 2.exe', 'Somebody', ['--window', '--loads'], false]
            ]) {
                const p = await start(path, { maker, args });
                await p.when('window', 15000);
                if (counts) seen[name] = await p.when('sticks', 25000);
                else { await sleep(6000); seen[name] = (await status()).verdict; }
                check(`${name}: ${counts ? 'gets the controller' : 'changes nothing'}`, counts ? seen[name] !== null : seen[name] === 'ready', { seen, events: p.events() });
                await p.close();
                await until(ours, 'the simulator\'s turn');
            }
            note('seen', seen);
            await apart();
        },

        /** a program that opens and closes all the time: the driver must not go back and forth without an end */
        async turnsQuick() {
            await together();
            for (let i = 0; i < 9; i++) { const a = await assistant(); await a.when('window', 15000); await sleep(1200); await a.close(); await sleep(2600); }
            const text = await serviceLog(), turns = text.split('to DJI: done').length - 1;
            note('turnsInNineStarts', turns);
            check('it rests with DJI after six turns in a minute', turns === 6 && text.includes('too many changes'), text.slice(-3000));
            check('and it is DJI\'s then', theirs(await status()), await status());
            await until(ours, 'later the simulator\'s again', 90000);
            await apart();
        },

        /** the service ends by a fault, is stopped and started: the next turn works as before */
        async turnsService() {
            await together();
            const before = await serviceOf();
            await ps(`Stop-Process -Id ${before.ProcessId} -Force`);
            const at = Date.now();
            let now;
            do { await sleep(250); now = await serviceOf(); } while ((now.State !== 'Running' || now.ProcessId === before.ProcessId) && Date.now() - at < 30000);
            note('runsAgainAfterAFaultMs', Date.now() - at);
            check('Windows starts it again after a fault', now.State === 'Running' && now.ProcessId !== before.ProcessId, now);
            let a = await assistant();
            check('and it hands over', await a.when('sticks', 20000) !== null, a.events());
            // restarted in the middle of DJI's turn
            await ps(`Restart-Service ${SERVICE}`);
            await sleep(4000);
            check('restarted while the DJI program is open: it stays DJI\'s', theirs(await status()) && !a.events().some(([, w]) => w.startsWith('lost')), a.events().slice(-5));
            // stopped while DJI's program ends, started later
            await ps(`Stop-Service ${SERVICE}`);
            await a.close();
            await sleep(4000);
            check('control: without the service nothing changes back', theirs(await status()), await status());
            await ps(`Start-Service ${SERVICE}`);
            await until(ours, 'started: the simulator\'s turn');
            a = await assistant();
            check('the next turn', await a.when('sticks', 20000) !== null, a.events());
            await a.close();
            await until(ours, 'closed');
            await apart();
        },

        /** what the service costs: nothing connected, a controller connected, a DJI program open */
        async cost() {
            await together();
            const seen = {};
            const measure = async (name, seconds = 60) => {
                const id = (await serviceOf()).ProcessId;
                const r = JSON.parse((await ps(`$p=Get-Process -Id ${id}; $a=$p.TotalProcessorTime.TotalMilliseconds; $w=[Diagnostics.Stopwatch]::StartNew(); Start-Sleep ${seconds}; $p.Refresh(); $b=$p.TotalProcessorTime.TotalMilliseconds;
@{ cpuMs=[math]::Round($b-$a,1); percentOfOneCore=[math]::Round(100*($b-$a)/$w.ElapsedMilliseconds,3); workingSetMB=[math]::Round($p.WorkingSet64/1MB,1); privateMB=[math]::Round($p.PrivateMemorySize64/1MB,1); threads=$p.Threads.Count; handles=$p.HandleCount } | ConvertTo-Json -Compress`)).out);
                seen[name] = r;
                note(name, r);
            };
            await sleep(5000);
            await measure('controllerConnected');
            const a = await assistant();
            await a.when('sticks', 20000);
            await measure('djiProgramOpen', 30);
            await a.close();
            await until(ours, 'closed');
            usbip.unplug('1-1');
            await until((s) => s.verdict === 'no-controller', 'nothing is connected');
            await sleep(65000); // it looks often for a minute after a device has come or gone
            await measure('nothingConnected');
            check('it sleeps when nothing is connected: under 0.1 % of one processor', seen.nothingConnected.percentOfOneCore < 0.1, seen);
            check('connected: under 2 % of one processor', seen.controllerConnected.percentOfOneCore < 2, seen);
            await attach('1-1');
            await until(ours, 'woken by the plug-in');
            await apart();
        },

        /** everything the button installs, who may change it, and that Undo leaves the computer as it was */
        async install() {
            await fresh();
            const before = await computer();
            const r = await setup('--setup', '--quiet');
            note('programLog', r.json?.log);
            check('Setup', r.json?.outcome === 'done' && r.json.service.good && r.json.service.version === '1.1.0', r);
            const d = difference(before, await computer());
            note('added', d);
            const other = Object.keys(d).filter((k) => !/^device USB\\VID_2CA3&PID_1021&MI_00\\/i.test(k));
            check('a service, a folder, an entry in the list of apps, and nothing else', other.sort().join('|') === ['app HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\ShramkoControllerSetup', `folder ${FOLDER}`, `service ${SERVICE}`].join('|'), d);
            const facts = (await ps(`
(Get-Acl '${FOLDER}').Sddl; (Get-Acl '${FOLDER}\\ShramkoControllerSetup.exe').Sddl; (Get-ChildItem '${FOLDER}').Name -join ' '
(Get-FileHash '${FOLDER}\\ShramkoControllerSetup.exe').Hash.ToLower(); (Get-FileHash '${EXE}').Hash.ToLower()
sc.exe qc ${SERVICE}; sc.exe qprivs ${SERVICE}; sc.exe qfailure ${SERVICE}; sc.exe qdescription ${SERVICE}; sc.exe sdshow ${SERVICE}
Get-ItemProperty '${ENTRY}' | Select-Object * -ExcludeProperty PS* | ConvertTo-Json`)).out;
            note('facts', facts.split(/\r?\n/).filter((l) => l.trim()));
            const [folder, exe, files, h1, h2] = facts.split(/\r?\n/);
            check('only Windows and administrators can change folder and file', [folder, exe].every((l) => /^O:BA.*D:P/.test(l) && [...l.matchAll(/\(A;[^;]*;([^;]*);;;([^)]*)\)/g)].every(([, right, who]) => ['SY', 'BA'].includes(who) || (who === 'BU' && right === '0x1200a9'))), [folder, exe]);
            check('the copy is this program, with nothing beside it but the log', h1 === h2 && files.trim() === 'log.txt ShramkoControllerSetup.exe', files);
            const s = await serviceOf();
            check('the service starts with Windows, from that folder, path in quotes', s.State === 'Running' && s.StartMode === 'Auto' && s.PathName === `"${FOLDER}\\ShramkoControllerSetup.exe" --service`, s);
            check('it has two privileges and no more', (facts.match(/Se\w+Privilege/g) ?? []).sort().join() === 'SeChangeNotifyPrivilege,SeLoadDriverPrivilege', facts);
            const ports = await ps(`Get-NetTCPConnection -OwningProcess ${s.ProcessId} -ErrorAction SilentlyContinue | Out-String; Get-NetUDPEndpoint -OwningProcess ${s.ProcessId} -ErrorAction SilentlyContinue | Out-String; [IO.Directory]::GetFiles('\\\\.\\pipe\\') -match 'Shramko'; (Get-Process -Id ${s.ProcessId}).Modules.ModuleName -match 'ws2_32|winhttp|wininet|Forms' `);
            check('no connection, no port, no pipe, no network or window library', ports.out.trim() === '', ports.out);
            // an ordinary person can neither change the file nor stop the service
            const file = join(OUT, 'person.txt'), batch = join(OUT, 'person.cmd');
            rmSync(file, { force: true });
            writeFileSync(batch, ['@echo off', `call :all > "${file}" 2>&1`, 'exit /b', ':all', `sc.exe stop ${SERVICE}`, `echo x> "${FOLDER}\\ShramkoControllerSetup.exe.config"`, `copy /y C:\\Windows\\win.ini "${FOLDER}\\ShramkoControllerSetup.exe"`, `del "${FOLDER}\\log.txt"`, 'echo end', ''].join('\r\n'));
            await ps(`runas.exe /trustlevel:0x20000 '${batch}'`);
            await sleep(5000);
            const tried = existsSync(file) ? readFileSync(file, 'utf8') : '';
            note('anOrdinaryPersonTries', tried.trim());
            check('an ordinary person cannot change or stop it', (await serviceOf()).State === 'Running' && !existsSync(`${FOLDER}\\ShramkoControllerSetup.exe.config`) && (tried.match(/denied|FAILED 5/gi) ?? []).length >= 4 && /end\s*$/.test(tried), tried);

            const once = await setup('--setup', '--quiet');
            check('Setup again touches nothing', once.json?.outcome === 'already' && !once.json.changed && (await serviceOf()).ProcessId === s.ProcessId, once);
            const u = await setup('--undo', '--quiet');
            note('undoLog', u.json?.log);
            check('Undo', u.code === 0 && u.json?.outcome === 'undone' && !u.json.service.installed, u);
            check('the computer is as before', Object.keys(difference(before, await computer())).length === 0, difference(before, await computer()));
            const second = await setup('--undo', '--quiet');
            check('a second Undo finds nothing', second.code === 0 && second.json?.outcome === 'nothing-to-undo' && !second.json.changed, second);

            // a controller that is not connected keeps its driver choice in Windows: Undo takes that back too
            await setup('--setup', '--quiet');
            usbip.unplug('1-1');
            await until((q) => q.verdict === 'no-controller', 'the controller has left');
            const away = await setup('--undo', '--quiet');
            note('undoLogWithoutController', away.json?.log);
            check('Undo without a controller', away.code === 0 && away.json?.outcome === 'undone' && !away.json.service.installed, away);
            await attach('1-1');
            const s2 = await until((q) => channel(q) && (channel(q).problem === 28 || channel(q).started), 'the controller is back');
            check('plugged in again it has no driver of ours', channel(s2).problem === 28 && s2.verdict === 'needs-setup', s2);
            check('the computer is as before then, too', Object.keys(difference(before, await computer())).length === 0, difference(before, await computer()));
        },

        /** "Uninstall" in Windows' list of apps: the program's own Undo, started from the folder that goes */
        async uninstall() {
            await fresh();
            const before = await computer();
            await setup('--setup', '--quiet');
            const text = (await ps(`(Get-ItemProperty '${ENTRY}').UninstallString; (Get-ItemProperty '${ENTRY}').QuietUninstallString`)).out.trim().split(/\r?\n/);
            check('the entry names the program in its folder', text[0] === `"${FOLDER}\\ShramkoControllerSetup.exe" --uninstall` && text[1] === `"${FOLDER}\\ShramkoControllerSetup.exe" --undo --quiet`, text);
            const w = await drive('en', 'uninstall', 'Taken back', '', '', { exe: `${FOLDER}\\ShramkoControllerSetup.exe`, args: '--uninstall' });
            check('it takes everything back at once and says so, with no button left', w.waitedMs >= 0 && !w.error && !w.before.includes('Set up my controller'), w);
            for (const end = Date.now() + 20000; Date.now() < end && Object.keys(difference(before, await computer())).length;) await sleep(500);
            check('the computer is as before, the folder too', Object.keys(difference(before, await computer())).length === 0, difference(before, await computer()));

            await setup('--setup', '--quiet');
            const quiet = await sh(`${FOLDER}\\ShramkoControllerSetup.exe`, ['--undo', '--quiet']);
            check('the quiet one ends with 0', quiet.code === 0 && quiet.out.includes('"outcome":"undone"'), quiet);
            for (const end = Date.now() + 20000; Date.now() < end && Object.keys(difference(before, await computer())).length;) await sleep(500);
            check('and leaves nothing either', Object.keys(difference(before, await computer())).length === 0, difference(before, await computer()));
        },

        /** a computer with the setup of the published version 1.0.0 */
        async upgrade() {
            await fresh();
            await installOtherDriver(); // before the setup: a DJI program installed later puts its own driver on the channel at once
            await until(theirs, 'the other driver is on the channel');
            const old = join(OUT, 'v1.0.0', 'ShramkoControllerSetup.exe');
            mkdirSync(join(OUT, 'v1.0.0'), { recursive: true });
            const r = await ps(`Invoke-WebRequest '${V1.url}' -OutFile '${old}'; (Get-FileHash '${old}').Hash.ToLower()`);
            if (r.out.trim() !== V1.sha) { rmSync(old, { force: true }); throw new Error(`version 1.0.0 has another SHA-256: ${r.out} ${r.err}`); }
            const first = JSON.parse((await sh(old, ['--setup', '--quiet'])).out);
            check('version 1.0.0 sets it up', first.version === '1.0.0' && first.outcome === 'done', first);
            const s = await status();
            check('1.1.0 says "one more step", not "done"', s.verdict === 'one-more-step' && !s.service.installed, s);
            const w = await drive('en', 'upgrade', 'One more step', 'Set up my controller', 'Done. Go back to the browser');
            check('the same green button does it', w.waitedMs >= 0 && w.thenMs >= 0 && !w.error, w);
            const now = await status();
            check('all set', now.verdict === 'ready' && now.service.good, now);
            const a = await assistant();
            check('a DJI program has the sticks now', await a.when('sticks', 20000) !== null, a.events());
            const shown = await drive('en', 'with-dji', 'DJI Assistant 2 (Rehearsal) has the controller now');
            check('the window names it', shown.waitedMs >= 0 && !shown.error && !shown.before.includes('Set up my controller'), shown);
            await a.close();
            await until(ours, 'closed: the simulator\'s turn');
            await apart();
            clean();
        },

        /** the button pressed while a DJI program is open: it is not disturbed, the service does the rest later */
        async whileDji() {
            await fresh();
            await installOtherDriver();
            await until(theirs, 'the other driver is on the channel');
            const a = await assistant();
            check('the DJI program has the sticks', await a.when('sticks', 20000) !== null, a.events());
            const w = await drive('en', 'while-dji', 'DJI RC 2 found', 'Set up my controller', 'Done. A DJI program has the controller now');
            check('the window says so', w.thenMs >= 0 && !w.error, w);
            await sleep(3000);
            check('the DJI program lost nothing', !a.events().some(([, e]) => e.startsWith('lost')), a.events().slice(-5));
            const u = await setup('--undo', '--quiet');
            check('Undo meanwhile removes the part and leaves the DJI program alone', u.json?.outcome === 'undone' && !u.json.service.installed && !a.events().some(([, e]) => e.startsWith('lost')), u);
            const again = await setup('--setup', '--quiet');
            check('--setup says with-dji', again.code === 0 && again.json?.outcome === 'with-dji', again);
            const t = await a.close();
            await until(ours, 'closed: the simulator\'s turn, for the first time');
            note('firstTimeMs', Date.now() - t);
            await apart();
            clean();
        }
    };
}
