# Lane m93-fix (train 7): the faults of the pilot paths that no other lane covers

The list is docs/wip/m93-findings.md of lane m93-paths. Start of this lane: 0a8e4693 (m92-gen with m92-type). No browser starts on
the owner's computer: every page run below is a run of `.github/workflows/pages.yml` on GitHub's machines (5 runs at most).

## Status

- [ ] S1
  - [x] the covered faults replayed on the start's build (run 1, 51047593382): the table below
  - [x] M3, M4, M6 repaired, unit tests `tools/bench/test/m93-fix.test.ts`; negative control on 0a8e4693: NEG OK, 10 of 11 fail
  - [ ] run 2: `tools/bench/scripts/m93-fix-accept.mjs` on the head (3 runs) and on the start (must fail), the replays of M3, B3, B4
- [ ] S2 N1, N2, N3, N4, what the list gained, the gates

### S1: the covered faults on the start's build (the walker's own paths, 2 walks each)

| Fault | Came again | Steps done | Verdict |
|---|---|---|---|
| B1 page stands while a course is made | 0 of 2 | 6 of 8 | gone |
| B2 'finding the free space' without an end | 0 of 2 | 4 of 4 | gone |
| B3 letters lost in the form over the editor | 0 of 2 | 6 of 6, the editor did not open | not judged by this run, see run 2 |
| B4 the form over the test flight cannot be closed | 0 of 2 | 6 of 10, the editor did not open | not judged by this run, see run 2 |
| M2, M2b Escape closes no window | 0 of 2, 0 of 2 | all | gone |
| M5 gaps with room for them refused | 0 of 2 | 2 of 2 | gone |
| M6, M6b hotkeys behind Share | 0 of 2, 0 of 2 | all | not shown by this path; the unit test shows the rule missing on the start |
| M3 Escape does not stop a making | 2 of 2 | 6 of 6 | still there, repaired here |
| M4 by the walker's path | 0 of 2 | all | not shown by this path; the unit test shows 'to' changed under the pilot's hands |
| N1, N2, N3 | 0 of 2 each | N3: the editor did not open | S2 |

The editor did not open in run 1 because the walker was started with Chrome's software WebGPU, which cannot copy pictures there.

## The place of the rules

- Escape: `apps/fly/src/app/escape.ts`. The header names the whole order; `ESCAPE_ORDER` is the list of what lies over the flight
  without being a window. A feature says with `ctx.escape.add(thing, take)` how its thing goes, and has no Escape listener.
- Hotkeys and windows: `apps/fly/src/app/key-owner.ts` `hotkeysTaken`, read by `app/keys.ts` (`windowOver`). A handler with `own` may
  close the window it opened.

## Claims

1. `npx vitest run tools/bench/test/m93-fix.test.ts`: 11 of 11; on 0a8e4693's sources 10 of 11 fail (neg_control.py: NEG OK).

## Not verified

- No person, phone or real controller took part.

## For the lead

- `tools/bench/test/m92-type.test.ts` lists the new listener `app/escape.ts`; `tools/bench/test/m90-gaps-dialog.test.ts` follows the new
  line (the text `course.gen.gapsFixed` is replaced by five `course.gen.gapsNow.*`).

## Cost notes

- S1: most replies went to reading course.ts, 2800 lines in one function; the replays cost one command and no wait.
