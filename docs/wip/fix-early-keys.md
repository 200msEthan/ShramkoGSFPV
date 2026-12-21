# Lane fix-early-keys (train 6)

After car 17's release, read-only live checks failed by chance: a pilot action pressed early did nothing within 240 s
(gap-gen-asked-course: the room guest's adopt, key P's generate dialog; editor-bar-overlap: Shift+B, repaired by
fix-overlap-open; p-save-msg-accept once read "Warnings: 3"). Branch cut from fix-overlap-open's head 73e3b096 merged with
origin/main (14a5120f).

## Status

- [x] S1 diagnosis (eec00c59): (1) live timing of the course list (5 fresh profiles alone, then 3 pages at once), why it is late;
  (2) local release build with LIST_DELAY_MS: each list-dependent action (P / Generate a course, Shift+G, Ctrl+Shift+G,
  room adopt, Load a course, Save list check, Shift+B) drops, lays the wrong course or waits; table under Finding.
  Probes fix-early-keys-timing.mjs and actions-press-early.mjs (the S2 check, written now); 73e3b096's page fails 8 of 10.
  Left for S2: (a) in app/flight.ts ask for the list and start the course chunk at boot, in parallel with the scan
  (course/store.ts prefetch, course-lazy.ts preload); (b) course.ts: one kept-press mechanism (named types, a pure
  module + vitest): Generate opens its dialog while a course loads, and its Build replaces that load; adopt replaces a
  load; the link or default course never replaces a course the pilot laid or is making; Shift+T, 'fly the saved course'
  and 'courses of this scene' wait for the list with a line, then do it; new keys en/es/pl/ru; (c) gap-gen-accept.mjs
  (wait for `__gsfpv.course` and the list before a press, fail on status error), p-save-msg-accept.mjs (wait for the list
  before Shift+B, fail when the row's Open was not clicked), deploy/live-checks.sh line for actions-press-early,
  negative control on 73e3b096 (done in S1, old-press.json) and on live (3 cases)
- [ ] S2 repair: (a) list asked early (or the API repaired); (b) every action of the table waits like editPress, texts in
  en/es/pl/ru; (c) gap-gen-accept.mjs and p-save-msg-accept wait for ready before a press; new check actions-press-early
  (LIST_DELAY_MS) FAILs on 73e3b096's page and on live; a vitest that fails on 73e3b096
  - [x] (a)+(b) page: course/kept-press.ts (listPress, KeptListPress, overLoad, busyForDialog), store.ts askListEarly,
    course-lazy.ts preloadCourse (called by flight.ts before FlightSession.start), course.ts wiring (busyWith, endJob,
    chosen, listAct, pilotChose), keys course.coming, course.list.coming, course.list.none; vitest kept-press.test.ts 12
    pass; neg_control on 73e3b096 NEG OK (all files: import fails; course.ts+course-lazy+flight only: 3 failed);
    69 test files that read the changed files PASS (int4-c16-menu-relabel follows toggleNow)
  - [ ] (c) gap-gen-accept.mjs, p-save-msg-accept.mjs, deploy/live-checks.sh; release build, actions-press-early local
    PASS; on live FAIL (at most 3 page loads)
- [ ] S3 local release build: gap-gen-accept 5 runs, p-save-msg-accept 3, actions-press-early 3, all PASS; MOUSE
  1536x730 click + key P at once (line, then dialog), picture U:/Temp/gsfpv-train6/shots/fix-early-keys.png; gates

Live page loads used: 8 of 15 (S1 timing). S2 may use at most 3 (actions-press-early on live, 3 cases); S3 none.

## Finding

### (1) Why the list is late (live, read-only, tools/bench/scripts/fix-early-keys-timing.mjs)

Link page `/en/fly/?scene=d752c7bd&course=d752c7bd-ca576231&render=off`, fresh profiles; ms from navigation
(evidence/2026-11-19/fix-early-keys/live-solo.json, live-par3.json):

| run | ready | list asked | list server wait | list in | course shown |
|---|---|---|---|---|---|
| solo 1 | 46465 | 46694 | 1855 | 48762 | 50202 |
| solo 2 | 5626 | 5846 | 320 | 6275 | 7691 |
| solo 3 | 58462 | 58873 | 2379 | 61633 | 64474 |
| solo 4 | 29197 | 29345 | 388 | 29824 | 31276 |
| solo 5 | 3422 | 3483 | 91 | 3652 | 5142 |
| 3 at once, p1 | 5543 | 5449 | 188 | 5995 | 7469 |
| 3 at once, p2 | 6993 | 6861 | 383 | 7624 | 9070 |
| 3 at once, p3 | 18852 | 19898 | 3404 | 23511 | 24933 |

- The cause is the page's order. The list is asked only when the course feature's chunk is in, and the page loads that
  chunk only after the whole scan (app/flight.ts installs FEATURES after `session.visible` and `loading.finish()`;
  builtin/course-lazy.ts starts `import('./course')` in install; course.ts calls `refresh()` at its end). Before the
  scan the page asks only /api/catalog (about 50 ms) and the beacon. So the list is never in at 'ready'. It arrives 0.2 to
  4.7 s after 'ready', and the course 1.5 s after that. A check, or a pilot, that presses within a few seconds of 'ready'
  presses into that gap every time.
- The API is not blocked by another request. The list takes the course lock nowhere (tracks.py `list` reads index.json),
  and the server is a ThreadingHTTPServer. curl from this machine: the list, the course file and eb5f51dc's list each
  answer in 0.19 to 0.27 s, 8 runs each. Inside the page the list's server wait (responseStart - requestStart) is 0.09
  to 3.4 s, but the course file asked right after it takes 46 ms in 7 of 8 runs. A likely cause, not verified: the
  list shares the page's one connection with the scan's own big downloads from the same origin at that moment (walls).
  Asking the list at the start makes that wait harmless.
- Three pages at once: the third page was ready later (18.9 s) and its list took 4.7 s after ready. Under the
  release's load, the gap is wider. That is the 'by chance' of the checks.
- `__gsfpv.course` (and `course.adopt`) exists only once the chunk is in. gap-gen-accept step 5's `"adopt":false` means
  the hook was not there when the check called it. openPage also takes status 'error' as done, so that cannot be ruled
  out. Either way the check waited 240 s on a press that never happened.

### (2) Which actions drop the press (73e3b096's page, local release build aaa63fa7, MOCK list and course of live)

`tools/bench/scripts/actions-press-early.mjs`, LIST_DELAY_MS 8000 (press while the list is held) or COURSE_DELAY_MS 8000
(list at once, press while the link course's file is held: the page is busy loading it). Evidence old-press.json.
The code has no key P (KEYMAP has no KeyP for a course action). The 'Generate a course' dialog opens with key Shift+G,
Ctrl+Shift+G (the same action, ctrlToo) and the pause menu. gap-gen-accept step 3 uses the menu.

| action | pressed while | 73e3b096's page | the line in the code |
|---|---|---|---|
| Shift+G (dialog) | list held | opens the dialog (PASS) | |
| Shift+G | link course loading | DROPPED: no dialog, no line, link course laid | course.ts openGenerateDialog: pressAction busy -> generate() busy -> returns (progress line only while making) |
| Ctrl+Shift+G | link course loading | DROPPED, as Shift+G | same |
| menu 'Generate a course' | link course loading | DROPPED (gap-gen step 3's 'dialog false') | same |
| room adopt | list held | WRONG COURSE: the host's course laid at 4.8 s, then the link course replaced it at 8 s | refresh(): the link's loadServer runs over a laid course |
| room adopt | link course loading | DROPPED: link course laid, host's never | generate() busy -> returns |
| Shift+T | list held | WRONG COURSE: a random g4.* course laid, the link course dropped | toggle(): no rows -> generate(random); loadServer busy && index 0 -> returns |
| menu 'fly the saved course' | list held | DOES NOTHING: item disabled until the list is in, no line | menu enabled: rows.length > 0 |
| menu 'courses of this scene' | list held | DOES NOTHING: item disabled, the list never opens | menu enabled: rows.length > 0; openList returns on no rows |
| Shift+B (editor) | list held | waits with the line, opens on the link course (PASS; fix-overlap-open) | |
| editor Save check | after Shift+B | not dropped: it acts on the course the editor holds | p-save-msg-accept's 'Warnings: 3' on live: the old live page's Shift+B laid a random course (repaired by fix-overlap-open), and the check's openRow reported `pressed:false` (the row's Open was never clicked) without failing there |

## How a pilot uses it

(S3)

## Claims

(S2, S3)

## Not verified

(S3)

## For the lead

(S3)

## Cost notes

- S1 (about 35 calls): reading course.ts around the list, the lazy chunk and the menu items took the most. Writing the S2
  check (actions-press-early) in S1 and running it on fix-overlap-open's kept old build (dist-new, fx) made the table
  in one run, with no build.

