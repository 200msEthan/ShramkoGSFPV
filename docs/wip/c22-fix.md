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
