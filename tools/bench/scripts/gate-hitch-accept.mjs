// Lane gate-hitch, stage S3 (docs/wip/gate-hitch.md; the owner's message 89: "I pass a ring and the screen freezes for a
// second"). The pilot's own path with the MOUSE at 1536x730, device scale 1.25, on a drawn page (the real graphics card):
//   keyboard          Keyboard on the Controls screen, by the mouse
//   escape            key Escape opens the pause menu
//   load              the owner's saved course by its link (COURSE, default d752c7bd-ca576231, 8 gates or more, source server);
//                     COURSE=server: the pause menu's Load a course by the mouse (the walls check may refuse the scan's courses)
//   clickIntoScene    a click into the scene (the pointer lock), key Space (arm)
//   keysHeld          key W held, the arrows pressed at each gate, while the scripted place carries the drone through GATES gates
//   flown             every one of the GATES gates passed
//   noFreeze          no frame and no held screen over 50 ms within 0.5 s of any pass (the frame table in the JSON)
//   nothingMadeAtPass no canvas, texture, canvas copy, pipeline or shader module made at a pass (WebGPU)
// The steps and the measure are src/probe-gate-hitch.ts with MOUSE=1 (Chrome through src/chrome.mjs); nothing is saved or
// sent (every request but GET, HEAD and OPTIONS is aborted). A local address only: the live site is not probed by this lane.
//   node tools/bench/scripts/gate-hitch-accept.mjs http://localhost:8282 <out.json>
//   env SCENE=d752c7bd GATES=8 SHOT=U:/Temp/gsfpv-train6/shots/gate-hitch.png OWNER=1 (the owner's settings, the crash on)
// Prints one JSON verdict (the probe's last line), exit 1 on a FAIL. Hold the GPU lock around it (train4-common.md).
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [site, out] = process.argv.slice(2);
if (!site || !out || !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(site)) {
    console.error('usage: gate-hitch-accept.mjs http://localhost:<port> <out.json> (a local release build only)');
    process.exit(2);
}
const BENCH = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const env = {
    ...process.env,
    SITE: site,
    MOUSE: '1',
    SCENE: process.env.SCENE ?? 'd752c7bd',
    // the owner's saved course by its link; COURSE=server: the pause menu's Load a course by the mouse instead
    COURSE: process.env.COURSE ?? 'd752c7bd-ca576231',
    GATES: process.env.GATES ?? '8',
    OWNER: process.env.OWNER ?? '1',
    SHOT: process.env.SHOT ?? 'U:/Temp/gsfpv-train6/shots/gate-hitch.png'
};
const r = spawnSync('npx', ['tsx', join('src', 'probe-gate-hitch.ts'), resolve(out)], { cwd: BENCH, env, stdio: ['ignore', 'pipe', 'inherit'], shell: true, encoding: 'utf8', timeout: 900000 });
const last = String(r.stdout ?? '').trim().split('\n').pop() ?? '';
console.log(last || JSON.stringify({ verdict: 'FAIL', failure: r.error ? String(r.error) : `no output (exit ${r.status})` }));
process.exit(r.status === 0 ? 0 : 1);
