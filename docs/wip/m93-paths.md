# m93-paths (train 7): the pilot-path test system

The owner's message 93: why did nobody test making, changing and adding courses as a pilot does it; design tests that find the
faults he has not met yet. This lane builds a walker that takes random pilot paths, checks invariants after every step, and
shrinks each fault to its shortest steps. It repairs no product code.

## Status

- [x] S1 the map: `docs/course-flows.md` (states, keys, buttons, flows, storage and frames, invariants I1-I10)
- [ ] S2 the walker `tools/bench/src/explore-paths.ts`. Left, all of it:
  - live-data copy by GET into `.cache/m93/` (catalog, `/api/tracks?scene=`, each `/api/tracks/<id>/v<n>`), laid out as the
    API's DATA_DIR (`tracks/<scene>/<id>/v1.json` + `index.json`; check apps/api/tracks.py); local API from apps/api
  - local release build of 79a57eff's product code (this branch changes none), nine folders of
    U:/Temp/gsfpv-train3/walls/release into dist/walls, `serve-csp.mjs dist <port 8880-8919>` with API_PROXY
  - the walker: seed, steps by state, invariants, fault folders, the shrinker, `--replay`
  - negative control on 79a57eff: the typing leak, the generator's circle or refusal on d752c7bd, the far spawn after an
    edited start, each found without being pointed at
- [ ] S3 the hunt: 200 walks, `docs/wip/m93-findings.md`
- [ ] S4 `paths-explore-quick`, `paths-explore-full`, vitest of the shrinker and the invariant helpers, gates

### Notes for S2 (so the next run reads no product code again)

- Page ready: `__gsfpv.status` ready or error; then click `[data-action=radio-keyboard]` in `.screen.radio` when it shows; wait
  until `__gsfpv.walls.state` is not `checking` and `session.baseCollision` is there (sequence: m90-gen-accept.mjs). Address:
  `<base>/en/fly/?scene=<id>&nowarn=1&set.input.howToFly=false&set.input.play=easy`, `&render=off` where nothing is drawn.
- Drone pose: `__gsfpv.session.runner.sim.s`: position 0-2, velocity 3-5, quaternion w x y z at 6-9, throttle state 49.
  Spawn: `session.spawn` [x, y, z, yawDeg]; frame: `session.transform` {s, t}. Course: `__gsfpv.course` (gatePoses, gates, seed,
  progress, box(), dialog(), problem, request, plan, saved, source, editor {open, flying, selected, changed, problems, pose, view, said}).
- m90-gen-accept.mjs moves the drone by writing the sim state in `runner.onStep`: use it only to put the drone at a random
  free place, then let go of it, or the typing and the start checks measure the probe and not the page.
- Selectors: `[data-testid=gen-dialog]` with `gen-level-<level>`, `gen-where-here`, `gen-where-scan`, `gen-where-add`, `gen-gap-min`,
  `gen-gap-max` (testids), `gen-build`, `gen-cancel` (data-action); editor `[data-top=]`, `[data-bar=]`, `[data-item=]`, `[data-add=]`,
  `[data-exit=]`, `[data-ask=]`; report form `.panel.feedback`, `fb-message` (testid), `feedback-send`; pause menu items are
  data-action `pause.course`, `.toggle`, `.load`, `.list`, `.save`, `.edit`, `pause.feedback`; list rows `course-list-pick`.
- Also press ANY visible button of the page as a random step (not links out): that reaches windows opened over the editor.
- Playwright `keyboard.press` with a locked pointer works; mouse clicks need the lock gone (a window releases it) or they go
  to the canvas: record what the click really hit.

### Suspects read in the code (not proven; the walker must find them without a hint, S3 names them if it does)

- W A S D into another window's text field over the editor: `course/editor/view-mouse.ts:1042` asks only the editor's own
  fields (`panel.typing`). The report form can come up there from a message's report button (`app/builtin/hud.ts:25`).
- Fly inside the editor starts from the spawn that stood when the editor opened: `showEd` never calls `placeAtStart`.
- Generate limits are 120 s and 150 s, and each try goes back to 'finding the free space': I2 (30 s, 3 rounds) must fire.

## Claims

1. `docs/course-flows.md` names the flows, states, frames and invariants from the code of 79a57eff. Proof: reading only; no
   run yet.

## Findings

None yet (S3).

## Not verified

- The map is read from the code; no page was opened in S1. A row the walker shows wrong is corrected in S2.
- No person, phone or real controller took part. The owner flew with a radio (`hid`) and a gamepad; the walker uses the
  keyboard and the mouse, so a fault that needs a radio is outside it until a fake radio step is added.

## For the lead

- Live data on 2026-12-21, by GET: 15 catalogue scenes, 6 saved courses (d752c7bd 2; 887f27aa, 39e63ce9, 287fe02f and
  eb5f51dc 1 each; the other ten 0). 0 of the 20 live page loads used.
- I5 differs from the prompt: the product starts the drone up to 6 m before gate 1 by design, so the walker allows 8 m along
  the gate's axis and 2 m beside it, not 2 m from the gate.
- The page has no field for the number of gates in 79a57eff, so the walker cannot set one until m92-gen lands.

## Cost notes

- S1: about 15 tool calls; most of the context went on `app/builtin/course.ts` (2733 lines). S2 should start from the notes above.
