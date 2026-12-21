# Lane fix-c19-checks (train 7)

Two live checks failed after car 19's release (79a57eff): tutor-say-start step askK (also after car 18) and actions-press-early
('page status null' ten times). Branch fix-c19-checks, base 79a57eff.

## Status

- [ ] S1 causes and repairs
  - [x] tutor-say-start askK: the PAGE is wrong (Finding 1). Repair apps/fly/src/sonic/speech-turns.ts, used by audio.ts;
        vitest tools/bench/test/sonic-speech-turns.test.ts; the step askK judges the whole list, K pressed into a lesson's line
  - [x] actions-press-early: the CHECK is wrong (Finding 2). PAGE_LANG in place of LANG, a page that is not the simulator ends
        the run, `measured: n of 10` in the verdict
  - [ ] the new askK step on a local release build of 79a57eff (must FAIL) and of this branch (must PASS)
- [ ] S2 proof

## Finding

1. askK. Key K hands about 24 lines (over a minute of speech) to the sound package's voice at once. The package
   (packages/sonic-fpv/src/audio/speech.ts) ends each line at the latest at twice its estimated length and 4 s, counted from the
   hand-over, not from its start. So about 20 s after K every line had "ended" while two thirds of them still waited: the flight went
   on under the help. When K had been pressed while the lesson was speaking, the page then said that cut line again, and it cut the
   rest of the list (car 18 and 19 logs: seven key lines, then 'Target hum: ...'). When the lesson was silent at the press, the
   list ran on and the old step passed, although the flight already went on under it. The chance was only where K fell.
2. actions-press-early. The check took the page's language from the environment variable LANG. A login shell sets it to its locale
   (en_US.UTF-8), so the check opened /en_US.UTF-8/fly/, which the site answers with its 404 page and status 200: no simulator, status
   null for 300 s, ten times. The lane's and the car's own runs had LANG empty.
