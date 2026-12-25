# Lane c28-worn-stick (car 28, 2026-12-25)

`RestFirst` in `apps/fly/src/play/lesson-pilot.ts`, third version. It replaces point 2 of `c27-cancel.md`. Versions 1 (e8a3134a) and 2 (a59e89b2) were worse than the live site (5cc3bf18) for somebody:
`E:/dev/rc2-work/review-c27.md`, `review-rest-27.md`. The aim now: nobody worse off than live. No shared limit is changed (`REST_OFF`, `STILL`, `REST_OFF_MS`, `QUICK_MS` are local to the file).

## The rule now: the live rule and two additions
1. **A start has to leave the place where the stick rests** (the mean of the frames there) by more than 2 * STILL. Noise at rest makes quick moves, but stays near. This can only take starts away, and a real push loses nothing: it starts a few frames later.
2. **A rest seen only by the mean counts from the second time on**, after a push has gone out (4 * STILL, three frames in a row) and come back. So a pad that rests 0.12 to 0.14 off centre starts by the second push at the latest, not the third or fourth.

A frame that is no number is left out of the mean; it costs no push.

## Measured (rows of one rest, one noise, one frame time of 4 to 300 ms; the same frames for all; exact paired sign test, 0.05 divided by the number of rows)
| | runs | live | version 2 | now | rows worse than live now |
|---|---|---|---|---|---|
| 1. starts by itself, nobody pushes, rest 0 to 0.2 | 543,760 | 89,486 | 78,353 | 29,300 | 0 of 2702, not one run |
| 2. one push, held or not | 1,915,200 | 551,705 | 499,942 (433 rows worse) | 551,077 | 0 of 7476, not one run |
| 3. first push, rest 0.12 to 0.14, let go, no noise, 4 to 33 ms | 5760 | 78 % | 98.5 % | 78 % | 0 |
| 3. the same, first or second push | 5760 | 92.2 % | 99.6 % | 99.5 % | 0 |
| 3. first push, rest 0 to 0.14, all noises, 300 ms a frame | 84,480 | 87.9 % | 86.0 % (82 of 176 rows less) | 87.9 % | 3 of 176, by one run each |
| 4. within ten pushes, rest 0.145 to 0.2 | 430,080 | 196,802 | 118,644 (494 rows worse) | 203,336 | 8 of 896, by one or two runs of 480, none beyond chance |

"By itself" is now 0 for even noise up to 0.04, bell-shaped noise up to 0.0125 and jumps up to 0.08; what is left are the harshest noises (one-sided, jumps of 0.15, snapping back by 0.1, one bad frame). One bad frame of 0.3 still starts the motors, as on live: at 200 to 300 ms a frame a real push is
often seen in one frame only.
A start by noise while nobody pushes is not counted as a push that works. The reviewers' counter does count it, so there a noisy row can show live a little ahead.
Generators: `r29-bench.ts`, `r29-an.py` and copies of the reviewers' own (`r29-rev-*`), untracked in the work copy E:/dev/gsfpv-r-c27. No real worn pad was used.

## The conflict: the first push cannot be repaired without making held pushes worse
"Let go from 0.8, at rest at 0.14 for 1.5 s, then a push" and "one push, held at 0.14 on its way for 1.5 s, then on" are the same frames. A rule that starts the first starts the second. Rows in conflict: held at 0.11 to 0.145, reached from further out.
At 0.14 with no or little noise: live 2616 of 5040, version 2 3406, now 2611. So the first push stays as it is live, and the second push takes the gain.
The one line `this.rested = near` instead of `near && (at || this.left)` gives the first push back and brings the held pushes with it.

## Cost notes
Most turns went into waiting for the rows (about 8 minutes a round, four rounds). Cheaper: try the few harsh rows (one-sided noise, creep and jump) with many runs first, then the whole table once.

## The independent look at 505fb60c: SHIP (`E:/dev/rc2-work/review-rest-28.md`)

Same frames for live and for this version. No pilot whose sticks come to rest and who pushes by more than about 0.1 of the travel is worse off: such pushes 15,317 of 16,416 on live, 15,315 now, two by a later push.
Worse than live, known and left as it is:
- A stick that creeps in from 0.33 or further to 0.09 to 0.14 with nobody touching it, jumps back and repeats: starts by itself in 2770 of 6000 runs on live, 3492 now. It never rests and steers the drone by itself in flight too. A repair of 5 lines is in the report, not run on the big tables.
- A nudge of 0.05 to 0.115 out of the rest started the motors by luck (2763 of 6480), now 2377 by the same nudge. A push further out starts at once.
The look found three conditions no test guarded (the push that came back is forgotten at a new stop and at a new rest; a move inside the zone is no push): they are now three tests of `app-rest-first.test.ts`, each red with its condition broken. `quick` kept by `start()` cannot be seen from outside: the next rest clears it.
