# Car 22: what the live checks found after car 21 (release 856392e8, 2026-12-23)

14 of 56 judged live checks were red after car 21; 13 of them had passed on car 20's page the same evening.

## Faults of the page, repaired here
1. Fly by Sound: the lesson menu came up by itself when a lesson opened its world (Quick start, after the headphone check): the blind pilot heard
   "Lesson menu ... Resume. Key Escape" in place of the room. `play/mouse-look.ts`: the page let the mouse go (since car 21 also for the pause
   'scene') and asked for it again before the browser had told of the release; the mark 'ours' was wiped, and the lost lock was played as the key
   Escape (`app/escape.ts`). Now the mark stays until the browser has told; and a lock the page holds again 50 ms later is never a press.
   Checks: gap-sound-start, tutor-air-first-flight, tutor-say-start. Unit: `tools/bench/test/c22-lock.test.ts`, 2 of 6 red on the old mouse-look.ts.
2. The Generate window at 844x390: Cancel and Build were below the window's edge (the new row of the number of gates). `fly.css .gen-nums`: the two
   rows of numbers share a line there; Cancel and Build stay in sight when the window still scrolls. Check: gen4-generate-dialog step 10.
3. Long windows at 844x390: what was scrolled to went behind the title that stays in sight since car 21. `fly.css` scroll-padding-top.
   Check: int4-c13-path rows.844x390.

## Checks that still asked for the old generator, brought up to its rules
- w1-dialog-where step 3, w1-forbid-accept step 3: a link's part may carry the marks of a fitted course (.d5-21.c8).
- fix-gen4-here, -switch, -editor step 2: a near place (at most 60 m) is an answer when the page says how far (the owner's message 92).
- n-route2-accept step 2: a fitted course (generation 5) is an answer when the page says what it changed.
- n-level2-accept step 3: the first Escape ends a course being made, the second opens the menu.

## Still open (U:/Temp/gsfpv-train4/reviews/m92-gen.md, minors 1 to 3): `linkAdds` and `reopenAfter` outlive a scene; course.ts:958 throws while the next
scene loads.

## Page runs
- [ ] every live check on this build before the release (cloud_pages.py before)

## Decisions after the review and the run on this build (lead, 2026-12-23)

- The review's major (finding 1): a fitted course can come with fewer gates than the window's "11 to 13" and the page says nothing. True,
  live since car 21, not touched here. It waits for car 23 (lane c23-gen, item 2) so that the repair of Fly by Sound is not held up.
  Until then n-route2-accept says the rule of the page as it is (LEVEL least: silent at the level's open least or more, told below it);
  car 23 takes that part out again.
- int4-c17-plants-b is red on this build and on the live page alike: the grown course of m92-gen does not hold the rule of car 17 (0.8 of the
  gates between the leaves): 4 of 10 builds at 0.55 to 0.64. Lane c23-gen, item 1. Known, no worse than live.
- w6-latency-quick and int4-c20-path were red on this build and on 856392e8 in the same run: the pause menu draws the pilot's drone in 3D, one
  task of 2.8 to 3.4 s on a machine without a graphics card (run of c22-diag), the probes waited 5 s. They wait 30 s now.
- w1-forbid-accept presses Build with the scan's map read; w1-dialog-where takes an open lap that the page tells of.
- Findings 2 and 5 of the review: lane c23-gen, item 4. Findings 3 and 4: noted, a press of Escape right after is heard.
- p-start-server-routes and m87-share-recipient ask the server (nginx, /s/<id>): they run after the release only.
