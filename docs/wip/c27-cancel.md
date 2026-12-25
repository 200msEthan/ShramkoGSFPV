# Lane c27-cancel (car 27, 2026-12-24)

Found by the live checks of car 26 and by its reviews.

1. **Cancel on the card of a loading scene.** A click on the view just before key N, or beside the button, captured the mouse over the card: no cursor, Cancel could not be pressed. Live site: 6 of 16 tries red, all six with the mouse
   captured, none of the ten green. `play/mouse-look.ts` CURSOR_WINDOWS now has `.loading`. On the repaired build 24 of 24. The step `mouse` of `c24-course-probe.mjs` looks at it in every release.
   After a load longer than about 5 s Chrome refuses a capture without a new click (NotAllowedError), on the live site before as now: the pill "Click to fly" is up and one click captures.
   New with this repair: a click beside the card during such a load no longer captures, so the pilot clicks once more when the scene is here.
2. **A worn stick: held back, not in car 27.** A pad that rests 0.12 to 0.14 off centre may need a second push after the page stopped the motors. Two versions of a repair were tried; both live on `lane/c28-worn-stick`, `RestFirst` is as on the live site.
   Version 1 (e8a3134a, one frame inside 0.15 is a rest): a jittery stick at 0.16 to 0.18 started the motors by itself (`E:/dev/rc2-work/review-c27.md`).
   Version 2 (058d5f3e, the mean of the frames), a second independent look (`E:/dev/rc2-work/review-rest-27.md`), live against version 2: starts by itself in all 6302 against 5595 of 17,280, but at 0.14 to 0.15 with noise 61 against 115 of 480;
   a stick held at 0.16 that creeps in to 0.13 and goes on 204 against 534 of 648; starts within ten pushes at 0.16 2605 against 550, at 0.17 1481 against 75, at 0.18 656 against 8 of 4032. First push at 0.12 to 0.14: 2443 against 2747 of 2880.
   So it gives a little to one group of pads and takes the start from another. Next: the reviewer's 4 lines (`review-rest-27-proofs/repair.diff`, a start must leave the rest by 2*STILL: 53 of 17,280 by itself) and an answer for 0.16 to 0.18, then a fresh review.
   Version 3 is live since car 28: `c28-worn-stick.md`.
   Two tests of `app-rest-first.test.ts` about 0.17 stay: they hold on the live rule and stop version 1 from coming back.
3. **n-route2-accept** was wrong, not the generator: see `c27-gate.md`.
