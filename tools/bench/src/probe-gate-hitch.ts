// Lane gate-hitch (train 6, the owner's message 89 of 2026-12-20: "the screen freezes for a second at every ring"). The
// frames around every gate pass, measured in a drawn page on the real graphics card. The scripted pilot of
// course-finish-probe.mjs (it SETS the craft's place each physics step; no keyboard) flies through GATES gates of a course in
// order; the page records every requestAnimationFrame time, every long task (PerformanceObserver 'longtask') and the time
// `__gsfpv.course.next` moves on (the pass). Per pass: the longest frame within 0.5 s, the long tasks within 0.5 s, the light
// path's build count (course.look().path.builds) after it. TRACE=<file> also records a Chrome performance trace (CDP
// Tracing, devtools.timeline + v8.cpu_profiler) of gate TRACE_GATE's pass and names the functions inside its longest task
// (self and inclusive time, source-mapped through dist/**/*.map when the page is the local dist).
//   SITE=http://localhost:8280 npx tsx src/probe-gate-hitch.ts <out.json>
//   env SCENE=d752c7bd  COURSE=<saved id>|gen (gen: the page hook course.sound.generate(), the key Shift+G)  GATES=10  WEBGL=1 (no WebGPU)
//       TRACE=<trace.json> TRACE_GATE=3  LIMIT_MS=50  SCALE=<scene size>  SHOT=<png>  CPU=4 (CPU throttle)  OWNER=1
// Verdict (exit 1 on a FAIL): every gate of the GATES passed, and within 0.5 s of any pass no frame longer than LIMIT_MS
// and no screen freeze (the time between two DRAWN frames: SplatRenderer.framesHeld counts the frames it held) over it,
// and no pass made a canvas, a copy from a canvas, a pipeline or a shader module (madeAtPasses; WebGPU): on a busier
// or colder card that GPU work holds the picture (the owner's laptop: up to the renderer's HOLD_MAX_MS of one second).
// Read-only (runnable against the live site after a release, deploy/live-checks.sh gate-hitch): every request but GET, HEAD
// and OPTIONS is aborted and listed under 'posts'; nothing is pressed (COURSE=gen calls the page hook course.sound.generate()). Takes no GPU lock itself.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, join } from 'node:path';
import type { Page } from 'playwright';
import { launchChrome } from './browser';
import { REPO } from './evidence';

type V3 = [number, number, number];
type Q = [number, number, number, number];

const SITE = (process.env.SITE ?? 'https://gsfpv.flyreelstudio.eu').replace(/\/$/, '');
const OUT = process.argv[2] ?? '';
const SCENE = process.env.SCENE ?? 'd752c7bd';
const COURSE = process.env.COURSE ?? 'gen';
const GATES = Number(process.env.GATES ?? 10);
const LIMIT_MS = Number(process.env.LIMIT_MS ?? 50);
const WEBGL = process.env.WEBGL === '1';
const TRACE = process.env.TRACE ?? '';
const TRACE_GATE = Number(process.env.TRACE_GATE ?? 3);
const SCALE = process.env.SCALE ? Number(process.env.SCALE) : null;
const WINDOW_MS = 500;
const PASS_LEAD_MS = 150;
/** the GPU work a pass must not start: each can stall a colder or busier card (a shader compile, a cross-context copy) */
// S3: not every createTexture or canvas copy: a streamed scan (70b50d42) uploads its splat chunks' images as the drone flies,
// before a pass as much as at it; a copy FROM A CANVAS (a drawn picture, the number plate's way) is the page's own
const MADE_AT_PASS = ['canvas', 'canvasCopy', 'createRenderPipeline', 'createRenderPipelineAsync', 'createShaderModule'];
const TRACE_SKIP_MS = Number(process.env.TRACE_SKIP_MS ?? 1000);
/** CPU=4: the main thread 4x slower (CDP Emulation.setCPUThrottlingRate), a slower laptop's share of the pass's own work */
const CPU = Number(process.env.CPU ?? 1);
/** the owner's settings (R-0001: course level medium, spread wide, camera uptilt 21) and the crash on: OWNER=1 */
const OWNER = process.env.OWNER === '1';
/** MOUSE=1 (the acceptance, scripts/gate-hitch-accept.mjs): the pilot's path at 1536x730 x1.25 - the scan opened with no
 * course, Keyboard on the Controls screen by the mouse, key Escape, the pause menu's Load a course by the mouse, a click into
 * the scene (the pointer lock), key Space (arm), keys W and the arrows held through the gates; each step PASS or FAIL in r.steps */
const MOUSE = process.env.MOUSE === '1';

/** in the page before any script: the frame clock, the long tasks, the pass times; WEBGL hides WebGPU from the engine */
const RECORDER = (webgl: boolean): void => {
    if (webgl) Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined, configurable: true });
    // held: animation frames the renderer did not draw (SplatRenderer.framesHeld: the GPU had not finished the frames before;
    // the screen shows the old picture while the flight goes on, up to its HOLD_MAX_MS). rAF goes on through a hold, so the
    // picture's freeze is the gap between DRAWN frames, not the rAF delta.
    const gh = { frames: [] as number[], held: [] as number[], gpu: [] as [number, number][], passes: [] as [number, number, number][], lt: [] as [number, number][], ops: [] as [number, string, number][], on: false };
    (window as unknown as { __gh: typeof gh }).__gh = gh;
    // the GPU objects and uploads the page makes (WebGPU): a pipeline, a shader module, a texture or a canvas copy made at a
    // pass is GPU work a slower or colder card (shader compile, cross-device copy) can stall on; per pass they are counted
    const spy = (proto: any, name: string, size: (a: any[]) => number = () => 1): void => {
        const f = proto?.[name];
        if (typeof f !== 'function') return;
        proto[name] = function (this: unknown, ...a: any[]) {
            if (gh.on) {
                gh.ops.push([performance.now(), name, size(a)]);
                // a shader or pipeline: its label and who asked (S3: the first pass's compile named)
                if (/Pipeline|ShaderModule/.test(name)) gh.ops.push([performance.now(), `${name}:${String(a[0]?.label ?? '').slice(0, 80)} @ ${String(new Error().stack ?? '').split('\n').slice(2, 14).map((s) => s.trim().replace(/^at /, '')).join(' < ').slice(0, 900)}`, 0]);
            }
            return f.apply(this, a);
        };
    };
    const G = globalThis as any;
    if (!webgl) {
        for (const n of ['createRenderPipeline', 'createRenderPipelineAsync', 'createComputePipeline', 'createShaderModule', 'createTexture', 'createSampler', 'createBuffer']) spy(G.GPUDevice?.prototype, n);
        spy(G.GPUQueue?.prototype, 'copyExternalImageToTexture');
        // a copy whose source is a canvas: counted again as 'canvasCopy' (the plate's picture; a scan's chunk is an image)
        const cq = G.GPUQueue?.prototype;
        const cf = cq?.copyExternalImageToTexture;
        if (typeof cf === 'function') {
            cq.copyExternalImageToTexture = function (this: unknown, ...a: any[]) {
                const s = a[0]?.source;
                if (gh.on && (s instanceof HTMLCanvasElement || (typeof OffscreenCanvas !== 'undefined' && s instanceof OffscreenCanvas))) gh.ops.push([performance.now(), 'canvasCopy', 1]);
                return cf.apply(this, a);
            };
        }
        spy(G.GPUQueue?.prototype, 'writeBuffer', (a) => (typeof a[4] === 'number' ? a[4] : (a[2]?.byteLength ?? 0)));
        spy(G.GPUQueue?.prototype, 'writeTexture');
    }
    const ce = Document.prototype.createElement;
    Document.prototype.createElement = function (this: Document, tag: string, o?: ElementCreationOptions) { if (gh.on && String(tag).toLowerCase() === 'canvas') gh.ops.push([performance.now(), 'canvas', 1]); return ce.call(this, tag, o); } as typeof ce;
    try {
        new PerformanceObserver((l) => { for (const e of l.getEntries()) gh.lt.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
    } catch { /* no long task timing in this browser */ }
    let lastNext: number | null = null;
    let renderer: { framesHeld: number; submitDone?: number[] } | null = null;
    let lastHeld = 0;
    const tick = (t: number): void => {
        const h = (window as unknown as { __gsfpv?: { course?: { next?: number }; session?: Record<string, unknown> } }).__gsfpv;
        const c = h?.course;
        if (!renderer && h?.session) {
            for (const k of Object.keys(h.session)) {
                const v = h.session[k] as { framesHeld?: unknown } | null;
                if (v && typeof v === 'object' && typeof v.framesHeld === 'number') { renderer = v as { framesHeld: number }; lastHeld = renderer.framesHeld; break; }
            }
        }
        if (gh.on) {
            gh.frames.push(t);
            const held = renderer?.framesHeld ?? 0;
            if (held > lastHeld) gh.held.push(t);
            // the GPU's submit -> done of the last finished frame (WebGPU only; SplatRenderer.submitDone)
            const sd = renderer?.submitDone;
            if (sd && sd.length) gh.gpu.push([t, sd[sd.length - 1]!]);
            lastHeld = held;
            const n = c?.next ?? -1;
            if (lastNext !== null && n !== lastNext) gh.passes.push([t, lastNext, n]);
            lastNext = n;
        }
        requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
};

/** the scripted pilot (course-finish-probe.mjs INSTALL): the bot holds the arm, the place is set each physics step */
const PILOT = (): { bot: boolean } => {
    const w = window as unknown as Record<string, any>;
    const h = w.__gsfpv, s = h.session, sc = h.scenario;
    const cp = (w.__cp = { mode: 'idle', a: null as V3 | null, b: null as V3 | null, t0: 0, v: 8, p: null as V3 | null, q: [1, 0, 0, 0] as Q });
    const hover = s.director.hoverStick;
    if (sc && sc.bot) {
        const orig = sc.bot.update.bind(sc.bot);
        sc.bot.update = (sim: unknown) => { const ch = orig(sim); ch[4] = 1; ch[0] = 0; ch[1] = 0; ch[3] = 0; ch[2] = hover * 2 - 1; return ch; };
    }
    const setQ = (st: Float64Array): void => { st[6] = cp.q[0]; st[7] = cp.q[1]; st[8] = cp.q[2]; st[9] = cp.q[3]; if (st[35] === 0) st[34] = 1; };
    const prev = s.runner.onStep;
    s.runner.onStep = (sim: { s: Float64Array; tick: number }) => {
        prev?.(sim);
        const st = sim.s;
        if (cp.mode === 'line' && cp.a && cp.b) {
            const L = Math.max(1e-6, Math.hypot(cp.b[0] - cp.a[0], cp.b[1] - cp.a[1], cp.b[2] - cp.a[2]));
            const f = Math.min(1, (((sim.tick - cp.t0) / 1000) * cp.v) / L);
            for (let i = 0; i < 3; i++) { st[i] = cp.a[i]! + (cp.b[i]! - cp.a[i]!) * f; st[3 + i] = ((cp.b[i]! - cp.a[i]!) / L) * cp.v; }
            st[49] = 0; setQ(st);
            if (f >= 1) { cp.mode = 'hold'; cp.p = [...cp.b] as V3; }
        } else if (cp.mode === 'hold' && cp.p) {
            for (let i = 0; i < 3; i++) { st[i] = cp.p[i]!; st[3 + i] = 0; }
            st[49] = 0; setQ(st);
        }
    };
    return { bot: !!(sc && sc.bot) };
};

/** every mesh instance of the scene graph: 'entity path | material' -> the shaders it holds (MeshInstance._shaderCache) */
const SHADERS = (): Record<string, number> => {
    const s = (window as any).__gsfpv.session;
    let app: any = null;
    for (const k of Object.keys(s)) { const v = s[k]; if (v && typeof v === 'object' && v.app?.root) { app = v.app; break; } if (v?.root && v?.graphicsDevice) { app = v; break; } }
    const out: Record<string, number> = {};
    if (!app) return { 'no app found': 0 };
    const walk = (n: any, path: string): void => {
        const p = `${path}/${n.name}`.slice(-90);
        for (const c of [n.render, n.model]) for (const mi of c?.meshInstances ?? []) {
            const key = `${p} | ${mi.material?.name ?? '?'} #${mi.material?.id ?? ''}`;
            out[key] = (out[key] ?? 0) + (mi._shaderCache?.size ?? 0);
            // the engine's shader objects this instance draws with: a shader id never seen before the pass is a compile
            for (const si of mi._shaderCache?.values?.() ?? []) {
                const id = si?.shader?.id;
                if (id !== undefined) out[`shader ${id} ${String(si.shader.name ?? '').slice(0, 40)} on ${key.slice(-70)} mesh ${mi.mesh?.id ?? ''} cull ${mi.cull}`] = 1;
            }
        }
        for (const ch of n.children ?? []) walk(ch, p);
    };
    walk(app.root, '');
    return out;
};

const rot = (q: readonly number[], v: V3): V3 => {
    const [w, x, y, z] = q as Q; const [vx, vy, vz] = v;
    const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
    return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)];
};
const along = (p: readonly number[], d: V3, k: number): V3 => [p[0]! + d[0] * k, p[1]! + d[1] * k, p[2]! + d[2] * k];
const dist = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
const yawTo = (d: V3): Q => { const t = Math.atan2(-d[0], -d[2]); return [Math.cos(t / 2), 0, Math.sin(t / 2), 0]; };
const r1 = (v: number): number => Math.round(v * 10) / 10;

async function until<T>(page: Page, f: () => T, ok: (v: T) => boolean, ms: number, every = 250): Promise<T> {
    const t = Date.now();
    let v: T;
    do {
        v = (await page.evaluate(f)) as T;
        if (ok(v)) return v;
        await page.waitForTimeout(every);
    } while (Date.now() - t < ms);
    return v;
}

// ---- the trace: the functions inside the longest main-thread task near the traced pass ----
interface TraceEvent { name: string; ph: string; ts: number; dur?: number; pid: number; tid: number; id?: string; args?: any }
interface Frame { functionName: string; url: string; lineNumber: number; columnNumber: number }

/** source-maps url:line:col to the source file through dist/<path>.map (only for the local dist; null when it cannot) */
function mapper(): (f: Frame) => string {
    const req = createRequire(join(REPO, 'package.json'));
    let SMC: any = null;
    try {
        SMC = req(join(REPO, 'node_modules', '.pnpm', 'source-map-js@1.2.1', 'node_modules', 'source-map-js')).SourceMapConsumer;
    } catch { /* names stay minified */ }
    const maps = new Map<string, any>();
    return (f) => {
        const raw = `${f.functionName || '(anon)'} ${(f.url ?? '').replace(SITE, '')}:${f.lineNumber + 1}:${f.columnNumber + 1}`;
        if (!SMC || !(f.url ?? '').startsWith(SITE)) return raw;
        const path = join(process.env.MAPS ?? join(REPO, 'apps', 'fly', 'dist', 'assets'), basename(new URL(f.url).pathname)) + '.map';
        if (!maps.has(path)) maps.set(path, existsSync(path) ? new SMC(JSON.parse(readFileSync(path, 'utf8'))) : null);
        const m = maps.get(path);
        const o = m?.originalPositionFor({ line: f.lineNumber + 1, column: f.columnNumber });
        return o?.source ? `${o.name ?? f.functionName ?? '(anon)'} ${String(o.source).replace(/^.*?(apps|packages|node_modules)\//, '$1/')}:${o.line}` : raw;
    };
}

function analyseTrace(events: TraceEvent[]): Record<string, unknown> {
    const main = events.find((e) => e.ph === 'M' && e.name === 'thread_name' && e.args?.name === 'CrRendererMain');
    if (!main) return { error: 'no CrRendererMain in the trace' };
    const onMain = (e: TraceEvent): boolean => e.pid === main.pid && e.tid === main.tid;
    const from = Math.min(...events.filter((e) => e.ts > 0).map((e) => e.ts)) + TRACE_SKIP_MS * 1000;
    const tasks = events.filter((e) => onMain(e) && e.ph === 'X' && (e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask') && (e.dur ?? 0) > 0 && e.ts >= from).sort((a, b) => b.dur! - a.dur!);
    const top = tasks[0];
    if (!top) return { error: 'no task on the main thread' };
    const t0 = top.ts, t1 = top.ts + top.dur!;
    // what the task held: the timeline's own events inside it, longest first
    const inside = events.filter((e) => onMain(e) && e.ph === 'X' && e !== top && e.ts >= t0 && e.ts + (e.dur ?? 0) <= t1 && (e.dur ?? 0) > 2000)
        .sort((a, b) => b.dur! - a.dur!).slice(0, 15).map((e) => ({ name: e.name, ms: r1(e.dur! / 1000), data: e.args?.data ? JSON.stringify(e.args.data).slice(0, 160) : undefined }));
    // the CPU profile of the main thread's samples inside the task
    const nodes = new Map<number, { frame: Frame; parent?: number }>();
    const self = new Map<string, number>(), incl = new Map<string, number>();
    const name = mapper();
    const starts = new Map<string, number>();
    for (const e of events) if (e.name === 'Profile' && e.args?.data?.startTime !== undefined && e.id) starts.set(`${e.pid}:${e.id}`, e.args.data.startTime);
    const clock = new Map<string, number>();
    let samples = 0;
    for (const e of events) {
        if (e.name !== 'ProfileChunk' || !e.id || e.pid !== main.pid) continue;
        const key = `${e.pid}:${e.id}`;
        const d = e.args?.data;
        for (const n of d?.cpuProfile?.nodes ?? []) nodes.set(n.id, { frame: n.callFrame, parent: n.parent });
        const ids: number[] = d?.cpuProfile?.samples ?? [];
        const deltas: number[] = d?.timeDeltas ?? [];
        let t = clock.get(key) ?? starts.get(key) ?? 0;
        ids.forEach((id, i) => {
            t += deltas[i] ?? 0;
            if (t < t0 || t > t1) return;
            const n = nodes.get(id);
            if (!n) return;
            samples++;
            const s = name(n.frame);
            self.set(s, (self.get(s) ?? 0) + 1);
            const seen = new Set<string>();
            for (let p: number | undefined = id; p !== undefined; p = nodes.get(p)?.parent) {
                const f = nodes.get(p);
                if (!f) break;
                const k = name(f.frame);
                if (!seen.has(k)) { seen.add(k); incl.set(k, (incl.get(k) ?? 0) + 1); }
            }
        });
        clock.set(key, t);
    }
    const share = (m: Map<string, number>): { fn: string; pct: number }[] => [...m].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([fn, n]) => ({ fn, pct: samples ? r1((100 * n) / samples) : 0 }));
    return { longestTaskMs: r1(top.dur! / 1000), nextTasksMs: tasks.slice(1, 6).map((e) => r1(e.dur! / 1000)), inside, samples, self: share(self), inclusive: share(incl) };
}

/** MOUSE=1: the pilot's own path to a flying course, by the mouse and keys (1536x730 x1.25); each step into r.steps */
async function pilotPath(page: Page, r: Record<string, any>): Promise<void> {
    const box = (sel: string): Promise<{ x: number; y: number; text: string } | null> => page.evaluate((s) => {
        const e = document.querySelector(s) as HTMLButtonElement | null;
        if (!e || !e.getClientRects().length || e.closest('[hidden]') || e.disabled) return null;
        const b = e.getBoundingClientRect();
        return { x: b.left + b.width / 2, y: b.top + b.height / 2, text: (e.textContent ?? '').trim().slice(0, 80) };
    }, sel);
    const click = async (x: number, y: number, after = 700): Promise<void> => { await page.mouse.move(x, y, { steps: 4 }); await page.mouse.click(x, y); await page.waitForTimeout(after); };
    const clickSel = async (sel: string, after = 700): Promise<string | null> => { const b = await box(sel); if (!b) return null; await click(b.x, b.y, after); return b.text; };
    const menuOpen = (): Promise<boolean> => page.evaluate(() => !!document.querySelector('#ui .pause-menu') && !!document.querySelector('#ui .pause-menu')!.getClientRects().length);
    const KB = '.screen.radio [data-action="radio-keyboard"]';
    await page.waitForSelector(KB, { timeout: 15000 }).catch(() => 0);
    const kb = await clickSel(KB, 1500);
    r.steps.keyboard = { ok: kb !== null || !(await box('.screen.radio')), pressed: kb };
    // the pilot looks at the scan a moment first: the walls in (session.collision). Run 1 of S3: the menu's Load pressed
    // before the walls were in loaded nothing and said nothing (For the lead)
    const t0 = Date.now();
    for (; Date.now() - t0 < 120000; await page.waitForTimeout(500)) if (await page.evaluate(() => !!(window as any).__gsfpv.session?.collision)) break;
    r.wallsInMs = Date.now() - t0;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(900);
    const escOpened = await menuOpen();
    if (!escOpened) { await page.keyboard.press('Escape'); await page.waitForTimeout(900); }
    r.steps.escape = { ok: await menuOpen(), openedAtFirstPress: escOpened };
    if (COURSE !== 'server') {
        // the course came by its link (the courses page's Fly, a shared link): the menu's Load tries the scan's courses
        // through the walls check (S3 run 2: both saved courses of d752c7bd refused there, lane m87-fit's verdict)
        let c = { gates: 0, drawn: 0, source: '', problem: null as unknown };
        for (let t = Date.now(); Date.now() - t < 120000; await page.waitForTimeout(500)) {
            c = await page.evaluate(() => { const h = (window as any).__gsfpv.course; return { gates: h.gates, drawn: h.drawn, source: h.source, problem: h.problem, id: h.track?.id ?? h.track ?? null }; });
            if ((c.gates > 0 && c.drawn > 0) || c.problem) break;
        }
        r.steps.load = { ok: c.gates >= 8 && c.source === 'server', by: 'link', ...c };
        if (await menuOpen()) { await page.keyboard.press('Escape'); await page.waitForTimeout(800); }
        await click(768, 365, 900);
        await page.keyboard.press('Space');
        await page.waitForTimeout(600);
        const lk = await page.evaluate(() => (document.pointerLockElement ? document.pointerLockElement.tagName : null));
        r.steps.clickIntoScene = { ok: lk !== null && !(await menuOpen()), lock: lk };
        return;
    }
    const LOAD = '[data-action="pause.course.load"]';
    if (!(await box(LOAD))) await clickSel('[data-action="menu-more"]', 600);
    if (!(await box(LOAD))) await clickSel('[data-action="menu-show-all"]', 600);
    for (let i = 0; i < 20 && !(await box(LOAD)); i++) await page.waitForTimeout(500); // the list of saved courses arrives from the API
    // the item may stand below the window's fold: the mouse wheel over the menu until it is inside the window
    for (let i = 0; i < 20; i++) {
        const b = await box(LOAD);
        if (!b || (b.y > 10 && b.y < 720)) break;
        await page.mouse.move(768, 365);
        await page.mouse.wheel(0, b.y < 10 ? -300 : 300);
        await page.waitForTimeout(300);
    }
    const lb = await box(LOAD);
    const at = lb ? await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x!, y!); const b = e?.closest('[data-action]') as HTMLElement | null; return e ? `${e.tagName}.${String(e.className).slice(0, 40)} ${b?.dataset.action ?? ''}` : null; }, [lb.x, lb.y]) : null;
    r.loadAt = { box: lb, at };
    const pressed = await clickSel(LOAD, 1200);
    const menuAfterLoad = await menuOpen();
    if (menuAfterLoad) { await page.keyboard.press('Escape'); await page.waitForTimeout(800); }
    let c = { gates: 0, drawn: 0, source: '', problem: null as unknown };
    for (let t = Date.now(); Date.now() - t < 120000; await page.waitForTimeout(500)) {
        c = await page.evaluate(() => { const h = (window as any).__gsfpv.course; return { gates: h.gates, drawn: h.drawn, source: h.source, problem: h.problem, walls: (window as any).__gsfpv.walls?.state ?? null }; });
        if ((c.gates > 0 && c.drawn > 0) || c.problem) break;
    }
    r.steps.load = { ok: pressed !== null && c.gates >= 8 && c.source === 'server', pressed, menuAfterLoad, ...c,
        page: await page.evaluate(() => {
            const h = (window as any).__gsfpv;
            const w = h.walls ?? {};
            const prim = Object.fromEntries(Object.entries(h.course ?? {}).filter(([, v]) => v === null || ['number', 'string', 'boolean'].includes(typeof v)).map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, 60) : v]));
            return { course: prim, collision: !!h.session?.collision, wallsSource: w.source ?? null, wallsLine: String(w.line ?? '').slice(0, 160), boxes: [...document.querySelectorAll('.bake-box, .hud-flash, .flash')].map((e) => (e.textContent ?? '').trim().slice(0, 160)).filter(Boolean) };
        }) };
    if (await menuOpen()) { await page.keyboard.press('Escape'); await page.waitForTimeout(800); }
    await click(768, 365, 900);
    await page.keyboard.press('Space');
    await page.waitForTimeout(600);
    const lock = await page.evaluate(() => (document.pointerLockElement ? document.pointerLockElement.tagName : null));
    r.steps.clickIntoScene = { ok: lock !== null && !(await menuOpen()), lock };
}

async function main(): Promise<void> {
    if (!OUT) { console.error('usage: SITE=<origin> npx tsx src/probe-gate-hitch.ts <out.json>'); process.exit(2); }
    const r: Record<string, any> = { site: SITE, scene: SCENE, course: COURSE, gates: GATES, limitMs: LIMIT_MS, webglForced: WEBGL, errors: [] as string[], posts: [] as string[], steps: {} as Record<string, { ok: boolean }> };
    const { browser, which } = await launchChrome({ args: ['--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist'] });
    r.browser = which;
    const context = await browser.newContext({ viewport: { width: 1536, height: 730 }, deviceScaleFactor: MOUSE ? 1.25 : 1 });
    r.mouse = MOUSE;
    const page = await context.newPage();
    r.cpuThrottle = CPU;
    r.owner = OWNER;
    if (CPU > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: CPU });
    page.on('pageerror', (e) => r.errors.push(String(e.message).slice(0, 200)));
    r.console = [] as string[];
    r.apiGets = [] as string[];
    page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && r.console.length < 40) r.console.push(`${m.type()}: ${m.text()}`.slice(0, 200)); });
    page.on('request', (q) => { const u = q.url(); if (u.includes('/api/') && q.method() === 'GET' && r.apiGets.length < 40) r.apiGets.push(u.replace(SITE, '').slice(0, 120)); });
    await page.route('**/*', (route) => {
        const m = route.request().method();
        if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return route.continue();
        r.posts.push(`${m} ${route.request().url().replace(SITE, '')}`.slice(0, 160));
        return route.abort();
    });
    // tsx wraps named inner functions in __name(); the functions sent to the page need it there (accept-site.ts)
    await page.addInitScript('globalThis.__name = globalThis.__name || ((f) => f);');
    await page.addInitScript(RECORDER, WEBGL);
    const ev = <T, A>(f: (a: A) => T, a?: A): Promise<T> => page.evaluate(f as any, a) as Promise<T>;
    let ok = false;
    try {
        const course = COURSE === 'gen' || COURSE === 'server' ? '' : `&course=${COURSE}`;
        // RENDER_OFF=1: ?render=off, only to try the steps without the GPU lock (no frame measure is judged from it)
        await page.goto(`${SITE}/en/fly/?scene=${SCENE}${process.env.RENDER_OFF === '1' ? '&render=off' : ''}&nowarn=1&set.input.howToFly=false${MOUSE ? '' : '&simradio=scenario'}${OWNER ? '&set.course.level=medium&set.course.spread=wide&set.camera.uptiltDeg=21' : '&set.crash.enabled=0'}${course}`, { waitUntil: 'load', timeout: 120000 });
        await page.waitForFunction(() => ['ready', 'error'].includes((window as any).__gsfpv?.status), null, { timeout: 180000 });
        await page.waitForFunction(() => { const w = (window as any).__gsfpv?.walls; return w && w.state !== 'checking'; }, null, { timeout: 90000 }).catch(() => 0);
        await page.waitForTimeout(2000);
        if (MOUSE) await pilotPath(page, r);
        else {
            const x = page.locator('.screen.radio [data-action=radio-close]');
            if (await x.count()) { await x.first().click(); await page.waitForTimeout(800); }
        }
        r.api = await ev(() => ((window as any).__gsfpv?.flight?.renderer?.isWebGPU ?? null));
        if (SCALE) {
            await ev((s: number) => (window as any).__gsfpv.scale.set(s), SCALE);
            await page.waitForTimeout(4000);
        }
        const want = (): { gates: number; drawn: number; problem: unknown; source: string } => { const c = (window as any).__gsfpv.course; return { gates: c.gates, drawn: c.drawn, problem: c.problem, source: c.source }; };
        let c = await until(page, want, (v) => v.gates > 0 && v.drawn > 0, COURSE === 'gen' ? 5000 : 90000, 500);
        if (!(c.gates > 0) && COURSE === 'gen') {
            // the page hook's generate() (the key Shift+G's own action): a key press needs the page's focus first
            await ev(() => (window as any).__gsfpv.course.sound.generate());
            c = await until(page, want, (v) => (v.gates > 0 && v.drawn > 0) || !!v.problem, 420000, 500);
        }
        r.loaded = c;
        if (!(c.gates > 0)) throw new Error(`no course on the page: ${JSON.stringify(c.problem)}`);
        await page.waitForTimeout(3000);
        r.pilot = await ev(PILOT);
        const UNIT: number = (await ev(() => (window as any).__gsfpv.session.transform?.s ?? 1)) || 1;
        r.unit = UNIT;
        const poses: { pos: number[]; quat: number[] }[] = await ev(() => (window as any).__gsfpv.course.gatePoses());
        r.courseGates = poses.length;
        const n = Math.min(GATES, poses.length);
        r.api = await ev(() => {
            const s = (window as any).__gsfpv.session;
            for (const k of Object.keys(s)) { const v = s[k]; if (v && typeof v === 'object' && 'isWebGPU' in v) return v.isWebGPU ? 'webgpu' : 'webgl2'; }
            return null;
        });
        const go = async (a: V3, b: V3, q: Q, v: number): Promise<void> => {
            await ev(([p0, p1, qq, vv]: [V3, V3, Q, number]) => { const cp = (window as any).__cp, s = (window as any).__gsfpv.session; cp.q = qq; cp.a = p0; cp.b = p1; cp.t0 = s.sim.tick; cp.v = vv; cp.mode = 'line'; }, [a, b, q, v] as [V3, V3, Q, number]);
            await until(page, () => (window as any).__cp.mode, (m: string) => m === 'hold', 30000, 50);
        };
        const ax = poses.map((p) => rot(p.quat, [0, 0, 1]));
        // the start: in front of gate 1, held still a moment, then the recording starts
        const a0 = along(poses[0]!.pos, ax[0]!, 3 * UNIT);
        await go(a0, a0, yawTo([-ax[0]![0], 0, -ax[0]![2]]), 1);
        await page.waitForTimeout(1500);
        await ev(() => { (window as any).__gh.on = true; });
        // the pilot's keys: W (throttle) held through the gates, an arrow pressed at each approach (the scripted place still
        // carries the drone through each gate; the keys go through the page's KeyboardSource like the owner's)
        if (MOUSE) await page.keyboard.down('KeyW');
        await page.waitForTimeout(1500);
        const cdp = TRACE ? await context.newCDPSession(page) : null;
        let at = a0;
        const builds: (number | null)[] = [];
        // train 6 v1516-verify: the course HUD clock after each gate (it must run on through the rings)
        const clocks: (string | null)[] = [];
        for (let k = 0; k < n; k++) {
            const g = poses[k]!, z = ax[k]!;
            const nb = Math.min(...[k - 1, k + 1].filter((m) => m >= 0 && m < poses.length).map((m) => dist(poses[m]!.pos, g.pos)), 4 * UNIT);
            const dA = Math.min(1.5 * UNIT, 0.45 * nb);
            const a = along(g.pos, z, dA), b = along(g.pos, z, -dA);
            const q = yawTo([-z[0], 0, -z[2]]);
            const tracing = cdp && k === TRACE_GATE;
            // the profiler's own start holds the main thread a few hundred ms (V8 interrupt callbacks): it starts before the
            // approach, and the analysis skips the trace's first TRACE_SKIP_MS
            if (tracing) await cdp!.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,v8.cpu_profiler,disabled-by-default-v8.cpu_profiler,v8.execute,blink.user_timing,gpu', transferMode: 'ReturnAsStream' });
            await go(at, a, q, 10);
            if (tracing) await page.waitForTimeout(1500);
            const before = k === 0 ? await ev(SHADERS) : null;
            const arrow = MOUSE ? (k % 2 ? 'ArrowLeft' : 'ArrowUp') : null;
            if (arrow) await page.keyboard.down(arrow);
            await go(a, b, q, 6);
            if (arrow) await page.keyboard.up(arrow);
            if (before) {
                await page.waitForTimeout(400);
                const after = await ev(SHADERS);
                // the mesh instances that got a shader at the first pass (drawn for the first time, or a new variant)
                r.shaderIdsBefore = [...new Set(Object.keys(before).filter((key) => key.startsWith('shader ')).map((key) => Number(key.split(' ')[1])))].sort((a, b) => a - b);
                r.firstPassShaders = Object.entries(after).filter(([key, n]) => n > (before[key] ?? 0)).map(([key, n]) => `${key} ${before[key] ?? 'new'}->${n}`).slice(0, 20);
            }
            at = b;
            await page.waitForTimeout(700);
            if (tracing) {
                const done = new Promise<string>((res) => cdp!.once('Tracing.tracingComplete', (p: any) => res(p.stream)));
                await cdp!.send('Tracing.end');
                const stream = await done;
                let buf = '';
                for (;;) {
                    const part: any = await cdp!.send('IO.read', { handle: stream, size: 1 << 20 });
                    buf += part.base64Encoded ? Buffer.from(part.data, 'base64').toString('utf8') : part.data;
                    if (part.eof) break;
                }
                await cdp!.send('IO.close', { handle: stream });
                writeFileSync(TRACE, buf);
                const parsed = JSON.parse(buf);
                r.trace = { gate: k + 1, file: TRACE, ...analyseTrace(Array.isArray(parsed) ? parsed : parsed.traceEvents) };
            }
            builds.push(await ev(() => (window as any).__gsfpv.course.look?.()?.path?.builds ?? null));
            clocks.push(await ev(() => (window as any).__gsfpv.course.clockText?.() ?? null));
        }
        await page.waitForTimeout(800);
        if (MOUSE) {
            await page.keyboard.up('KeyW');
            r.steps.keysHeld = { ok: true, lock: await ev(() => (document.pointerLockElement ? document.pointerLockElement.tagName : null)) };
        }
        const gh: { frames: number[]; held: number[]; gpu: [number, number][]; passes: [number, number, number][]; lt: [number, number][]; ops: [number, string, number][] } = await ev(() => (window as any).__gh);
        const deltas = gh.frames.slice(1).map((t, i) => [t, t - gh.frames[i]!] as const);
        const heldAt = new Set(gh.held);
        const drawnTimes = gh.frames.filter((t) => !heldAt.has(t));
        const gaps = drawnTimes.slice(1).map((t, i) => [t, t - drawnTimes[i]!] as const);
        const sorted = deltas.map((d) => d[1]).sort((a, b) => a - b);
        r.frames = { count: deltas.length, held: gh.held.length, p50ms: r1(sorted[Math.floor(sorted.length / 2)] ?? 0), p99ms: r1(sorted[Math.floor(sorted.length * 0.99)] ?? 0), maxMs: r1(sorted[sorted.length - 1] ?? 0), maxDrawnGapMs: r1(gaps.reduce((m, d) => Math.max(m, d[1]), 0)), gpuDoneP50ms: r1(gh.gpu.map((g) => g[1]).sort((a, b) => a - b)[Math.floor(gh.gpu.length / 2)] ?? 0) };
        // a pass: next moved on from k to k + 1 (the last of an open course: to -1 or the lap's 0)
        const passes = gh.passes.filter(([, from, to]) => from >= 0 && to !== from);
        const within = (t: number, tp: number): boolean => t >= tp - WINDOW_MS && t <= tp + WINDOW_MS;
        r.table = passes.map(([tp, from, to], i) => {
            const longest = deltas.filter(([t]) => within(t, tp)).reduce((m, d) => Math.max(m, d[1]), 0);
            // the screen's own freeze: the longest time between two drawn frames (a held frame shows the picture before)
            const frozen = gaps.filter(([t]) => within(t, tp)).reduce((m, d) => Math.max(m, d[1]), 0);
            const lts = gh.lt.filter(([s, d]) => s + d >= tp - WINDOW_MS && s <= tp + WINDOW_MS).map(([, d]) => r1(d));
            // the GPU objects made around the pass (writeBuffer: bytes; the rest: calls). The window opens PASS_LEAD_MS before
            // the pass this recorder sees: its rAF callback may run before the page's own in the frame that passes.
            // opsBefore: the same length of flight just before, to compare.
            const count = (a: number, b: number): Record<string, number> => {
                const o: Record<string, number> = {};
                for (const [t, name, size] of gh.ops) if (t >= a && t < b) o[name] = (o[name] ?? 0) + size;
                return o;
            };
            const ops = count(tp - PASS_LEAD_MS, tp + WINDOW_MS);
            const made = MADE_AT_PASS.reduce((s, k) => s + (ops[k] ?? 0), 0);
            return { gate: from + 1, next: to, longestFrameMs: r1(longest), screenFrozenMs: r1(frozen), held: gh.held.filter((t) => within(t, tp)).length, gpuDoneMaxMs: r1(gh.gpu.filter(([t]) => within(t, tp)).reduce((m, g) => Math.max(m, g[1]), 0)), longTasksMs: lts, pathBuilds: builds[i] ?? null, made, ops, opsBefore: count(tp - PASS_LEAD_MS - WINDOW_MS - PASS_LEAD_MS, tp - PASS_LEAD_MS) };
        });
        // canvases, textures, canvas copies, pipelines and shader modules made at the passes (WebGPU; 0 on WebGL2)
        r.madeAtPasses = r.table.reduce((s: number, x: any) => s + x.made, 0);
        const worst = r.table.map((x: any) => Math.max(x.longestFrameMs, x.screenFrozenMs) as number).sort((a: number, b: number) => a - b);
        r.passesSeen = r.table.length;
        r.medianWorstMs = worst.length ? worst[Math.floor(worst.length / 2)] : null;
        r.worstMs = worst.length ? worst[worst.length - 1] : null;
        r.allPassed = r.table.length >= n;
        r.hitch = worst.some((w: number) => w > LIMIT_MS);
        if (MOUSE) {
            r.steps.flown = { ok: r.allPassed, passes: r.passesSeen, of: n };
            r.steps.noFreeze = { ok: !r.hitch, medianWorstMs: r.medianWorstMs, worstMs: r.worstMs, limitMs: LIMIT_MS };
            r.steps.nothingMadeAtPass = { ok: r.madeAtPasses === 0, madeAtPasses: r.madeAtPasses };
        }
        // the timer runs on: a clock after each gate, all different (it moved between every two gates)
        r.clocks = clocks;
        if (MOUSE) r.steps.timerRuns = { ok: clocks.length >= n && clocks.every((c) => !!c) && new Set(clocks).size === clocks.length, clocks: clocks.slice(0, 12) };
        const stepsOk = Object.values(r.steps as Record<string, { ok: boolean }>).every((s) => s.ok);
        ok = r.allPassed && !r.hitch && r.madeAtPasses === 0 && r.errors.length === 0 && stepsOk;
        if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    } catch (e) {
        r.failure = String((e as Error).stack ?? e).slice(0, 600);
    } finally {
        r.verdict = ok ? 'PASS' : 'FAIL';
        writeFileSync(OUT, JSON.stringify(r, null, 1));
        console.log(JSON.stringify({ verdict: r.verdict, site: SITE, steps: Object.fromEntries(Object.entries(r.steps as Record<string, { ok: boolean }>).map(([k, s]) => [k, s.ok ? 'PASS' : 'FAIL'])), api: r.api, passes: r.passesSeen, madeAtPasses: r.madeAtPasses, medianWorstMs: r.medianWorstMs, worstMs: r.worstMs, frames: r.frames, failure: r.failure, posts: r.posts.length, errors: r.errors.slice(0, 3) }));
        await browser.close();
        process.exit(ok ? 0 : 1);
    }
}

if (process.env.ANALYSE) {
    // ANALYSE=<trace.json>: only the analysis of a trace written before (SITE and DIST as when it was recorded)
    const parsed = JSON.parse(readFileSync(process.env.ANALYSE, "utf8"));
    console.log(JSON.stringify(analyseTrace(Array.isArray(parsed) ? parsed : parsed.traceEvents), null, 1));
} else void main();
