# m93-paths (train 7): the pilot-path test system

The owner's message 93: why did nobody test making, changing and adding courses as a pilot does it; design tests that find the
faults he has not met yet. This lane builds a walker that takes random pilot paths, checks invariants after every step, and
shrinks each fault to its shortest steps. It repairs no product code.

## Status

- [x] S1 the map: `docs/course-flows.md` (states, keys, buttons, flows, storage and frames, invariants I1-I10)
- [x] S2 the walker `tools/bench/src/explore-paths.ts` with `explore/page.ts` (the eyes), `explore/steps.ts` (the steps),
  `explore/rules.ts` (judges, shrinker; `tools/bench/test/explore-rules.test.ts`). Negative control passed (Claims 2).
- [ ] S3 the hunt. Running since 2026-12-22 06:15 local time: seeds 1-100, log `<out>/h1.log`, summary `<out>/h1.json` (written after
  every walk). Left, in this order:
  - when h1 ended (or stopped: `grep -c " seed " h1.log`), seeds up to 200 with `--name h2`: h1 runs without commit "the way home
    presses the cross ...", so its I7 `no-way-back@home` over a form is the walker's own fault, not the page's
  - `I3:page-stands` (seeds 1, 13, 16, 23, 24; three scenes): the page's thread stood for 90 s. NOT known to be the page's: the
    walks draw on the processor. Replay one with `--gpu --pages 1` under C:/dev/.gpu-lock before it is called a fault
  - the same doubt for every I9 (freeze, long-frame) and for I2 `long` that stands in one step (reading the scan)
  - `--shrink-only <out>/h1.json` for each distinct fault (`--only <part of the name>` for one), then docs/wip/m93-findings.md
- [ ] S4 `paths-explore-quick`, `paths-explore-full`, vitest of the shrinker and the invariant helpers, gates

### How to run it (from tools/bench, python and node on PATH)

- `npx tsx src/explore-paths.ts --build <dist> --seeds 1-100 --verbose --name h1`: the hunt; log to a file of its own, summary
  in `<out>/h1.json`, faults in `<out>/faults/`. `<out>` is U:/Temp/gsfpv-train7/m93-paths.
- `--prepare --gpu --pages 1` builds the walls profiles (only 287fe02f builds walls in the page; under C:/dev/.gpu-lock).
- `bash U:/Temp/gsfpv-train7/m93-paths/stop.sh` ends a run and its servers (killing npx alone leaves them).

### What made the walker see wrongly (repaired; keep it so)

- Browser data belongs to an address with its port: every worker's page is http://localhost:8890, mapped to its own server.
- The live site ships walls of d752c7bd that U:/Temp/gsfpv-train3/walls/release has not: they are read by GET into the build.
- The owner flies d752c7bd at his own size (2.297): the step `returning` puts a pilot's stored size in the browser.
- A share link of a record goes on to a page without `render=off`, which drew the scan and ended the browser.
- The software renderer's note lay over the middle of the scene and took the clicks; a time limit of one step fired in a later one.
- F6 is the way into the editor's window, Space flies the course.

### Suspects read in the code (not proven; the walker must find them without a hint, S3 names them if it does)

- W A S D into another window's text field over the editor: `course/editor/view-mouse.ts:1042` asks only the editor's own
  fields (`panel.typing`). The report form can come up there from a message's report button (`app/builtin/hud.ts:25`).
- Fly inside the editor starts from the spawn that stood when the editor opened: `showEd` never calls `placeAtStart`.
- Generate limits are 120 s and 150 s, and each try goes back to 'finding the free space': I2 (30 s, 3 rounds) must fire.

## Claims

1. `docs/course-flows.md` names the flows, states, frames and invariants from the code of 79a57eff. Proof: reading only.
2. The walker is not blind (negative control, 79a57eff's product code, seeds from 1 up, all catalogue scenes, no hint):
   - far spawn after an edited start: seed 9, ba7aa29d at size 4: 988.85 m from gate 1, turned 143 degrees; seed 7,
     887f27aa: 16.65 m, turned 41 degrees (the drone stands where it stood before the editor);
   - typing leak: seed 9, report form over the editor: 'We was generating here, press P and G' became
     'gnrtng hr pr P n G', and the edit camera flew;
   - generator circle on d752c7bd with its saved courses: seed 28, level pro, add, gaps 10 to 17 m: 7 rounds of 'finding the free space' in 36 s;
   - the same circle elsewhere: seed 2, 887f27aa (a saved course): 24 rounds of 'finding the free space' in 36 s.
   Command: `npx tsx src/explore-paths.ts --build <dist of 79a57eff> --seeds 1-28`.

## Findings (first ones; the full list goes to docs/wip/m93-findings.md in S3)

- Escape closes no window (report form, share, settings, rooms, course list): `apps/fly/src/ui/panel-head.ts:112` takes the
  hidden cross of the folded walls menu (`getClientRects` counts what a closed `details` hides) and presses that one.
  Proven by a click log on the page: three presses of Escape, three clicks on `voxpanel-close`.
- The page stands for over 90 s after 'Build with the level's distances': seed 1, eb5f51dc at size 2.3, level pro. Twice, but with the picture drawn on the processor: to be
  repeated on the graphics card before it counts (see S3).
- The report form at 1536x730: scrolled to Send, its cross is out of sight.
- Escape in the editor's test flight only brings the pause menu and takes it away; 'Back to editing' leads back (seed 8).
- The gap fields: a 'from' over the present 'to' and the 'to' typed next is lost (15 to 30 became 15 to 16).

## Not verified

- No finding of S2 is shrunk or replayed three times yet, except the page's Escape (click log) and the page that stands.

- The map is read from the code; no page was opened in S1. A row the walker shows wrong is corrected in S2.
- No person, phone or real controller took part. The owner flew with a radio (`hid`) and a gamepad; the walker uses the
  keyboard and the mouse, so a fault that needs a radio is outside it until a fake radio step is added.

## For the lead

- Live data on 2026-12-21, by GET: 15 catalogue scenes, 6 saved courses (d752c7bd 2; 887f27aa, 39e63ce9, 287fe02f and
  eb5f51dc 1 each; the other ten 0). 1 of the 20 live page loads used.
- I5 differs from the prompt: the product starts the drone up to 6 m before gate 1 by design, so the walker allows 8 m along
  the gate's axis and 2 m beside it, not 2 m from the gate.
- The page has no field for the number of gates in 79a57eff, so the walker cannot set one until m92-gen lands.

## Cost notes

- S1: about 15 tool calls; most of the context went on `app/builtin/course.ts` (2733 lines). S2 should start from the notes above.
- S2: over 40 calls. Most went on restarting the hunt after each thing the walker itself saw wrongly. Cheaper: look at the
  screenshots of the first ten faults at once, repair all, then start the long run.
