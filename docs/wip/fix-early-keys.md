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
- [x] S2 repair (6d9786e7 page, 9e20f0a3 checks, probe fix in the commit after it, this commit evidence): (a) the list asked
  with the scan (the order was the cause; no API change); (b) every action of the table waits or replaces a load, texts in
  en/es/pl/ru; (c) gap-gen-accept.mjs and p-save-msg-accept wait for a settled course state before a press; new check
  actions-press-early in deploy/live-checks.sh; vitest kept-press.test.ts fails on 73e3b096
  - [x] (a)+(b) page: course/kept-press.ts (listPress, KeptListPress, overLoad, busyForDialog), store.ts askListEarly,
    course-lazy.ts preloadCourse (called by flight.ts before FlightSession.start), course.ts wiring (busyWith, endJob,
    chosen, listAct, pilotChose), keys course.coming, course.list.coming, course.list.none; vitest kept-press.test.ts 12
    pass; neg_control on 73e3b096 NEG OK (all files: import fails; course.ts+course-lazy+flight only: 3 failed);
    69 test files that read the changed files PASS (int4-c16-menu-relabel follows toggleNow)
  - [x] (c) gap-gen-accept.mjs openPage: status 'error' throws; waits up to 90 s for `__gsfpv.course.adopt`, serverTracks >= 0
    and the default course laid or answered. p-save-msg-accept.mjs openPage: the same wait before Shift+B
    (serverTracks in its result); the step after openRow throws when the row's Open was not clicked. live-checks.sh: new
    `run actions-press-early` after editor-press-early (gap-gen and p-save-msg command lines unchanged).
  - [x] release build 9e20f0a3 (page as 6d9786e7), kept at U:/Temp/gsfpv-train6/fix-early-keys/dist with the walls of
    dist-new (d752c7bd too), serve on 8681. actions-press-early MOCK=U:/Temp/gsfpv-train6/fix-overlap-open/fx:
    new build 10/10 PASS (new-press.json); old build aaa63fa7 (73e3b096's page) 8/10 FAIL (old-press2.json); live
    (read-only, no MOCK) gen-key-load, adopt-list, load-list 3/3 FAIL (live-press.json). Live page loads now 11 of 15.
  - Probe fix found while doing it: the pause menu's course items sit below the 730 px fold, and S1's probe clicked them
    off-screen. Now it scrolls the item into view (item.hit names what was under the pointer) and takes the progress
    box as an answer (a room's course is made with the box, no line). With the fix the old page still drops the menu's
    'Generate a course' (gen-menu-load FAIL, hit 'pause.course'), so table (2) stands.
- Left for S3 (exactly): serve U:/Temp/gsfpv-train6/fix-early-keys/dist (rebuild only if a page file changed after
  6d9786e7); gap-gen-accept.mjs 5 runs; p-save-msg-accept 3 runs (it needs the local API: read its header); actions-press-early
  3 runs (MOCK as above); MOUSE 1536x730 x1.25 fresh profile: click in the scene and key Shift+G at once (the prompt's key P
  is not a course key, see table (2)): line, then the dialog; one picture U:/Temp/gsfpv-train6/shots/fix-early-keys.png;
  gates typecheck,vitest,api-unittest,architecture,i18n,b18; How a pilot uses it, Claims, Not verified, For the lead;
  delete the dist folder at the end. No live page loads in S3.
- [x] S3 local release build (dist of 9e20f0a3, page as 6d9786e7; no page file changed since, no rebuild), served by
  serve-csp.mjs on 8681 with the local API (apps/api/server.py, empty DATA_DIR, 8682); evidence
  evidence/2026-12-21/fix-early-keys/s3-summary.json (mouse.json, press-s3-1.json):
  - gap-gen-accept.mjs 5 runs: 5/5 PASS, steps 1-5 PASS in each, no page error
  - p-save-msg-accept.mjs eb5f51dc 3 runs (its own server and API on 8683/8684): 3/3 PASS, all 8 steps
  - actions-press-early.mjs (MOCK fix-overlap-open/fx, LIST_DELAY_MS and COURSE_DELAY_MS 8000) 3 runs: 10/10 cases PASS each
  - MOUSE (fix-early-keys-mouse.mjs, drawn, GPU lock, fresh profile 1536x730 x1.25): ready 3967 ms, the link course
    asked at 3954 ms and held 8 s, the click into the scene and Shift+G at 4123 ms (while the course loads): the 'Generate
    a course' dialog up 2 ms after the press, still up 3 s later, no line (the dialog itself is the answer), no page error.
    The gap-gen, p-save and press runs went at the same time (the checks' load) and passed.
  - gates typecheck,vitest,api-unittest,architecture,i18n,b18: exit 0, all PASS (logs U:/Temp/gsfpv-gates-20261221-051355)
  - servers stopped by PID; the dist folder deleted. Left: nothing (lane done).
  - deploy/live-checks.sh: only actions-press-early's comment corrected (8 of 10 was the local old build; live was 3 of 3)

Live page loads used: 11 of 15 (S1 timing 8, S2 actions-press-early 3). S3 none.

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

A pilot opens a scene, or a course link, and acts at once without waiting for the course:
- Shift+G, Ctrl+Shift+G or the pause menu's 'Generate a course' while the link course is still loading: the dialog
  opens straight away. Its Build replaces that load; Cancel leaves the link course to arrive.
- Shift+T, 'Fly the course saved for this scene' and 'Courses of this scene' before the scene's list is in: the line
  "The list of this scene's courses is on its way: what you pressed happens as soon as it is here." (en/es/pl/ru), then
  the link course is laid or the list opens. A random course is never laid in place of the asked one. If the scene has
  no saved course: "No course is saved for this scene yet. Key Shift+G builds one" (the Generate key).
- Joining a room before the list or while a course loads: the host's course is laid and stays. The link or default
  course never replaces a course the pilot (or the room) asked for.
- Shift+B before the list (fix-overlap-open): the line, then the editor opens on the link course.
- The list is now asked with the scan, not after it, so on a normal connection it is in before 'ready'. The waits above
  are only for a slow list.

## Claims

- The course list was late because of the page's order of work, not the API: it was asked only after the scan and the
  course chunk (S1 table (1), 8 live page loads). Repaired in app/flight.ts, course/store.ts askListEarly and
  course-lazy.ts preloadCourse. No API change.
- On 73e3b096's page, 8 of 10 early presses were dropped, did nothing or laid the wrong course (local build, old-press2.json),
  and 3 of 3 failed on live (live-press.json). On this branch all 10 pass, 3 runs of 10 plus S2's run (new-press.json, s3-summary.json).
- vitest apps/fly kept-press.test.ts (12 tests) fails on 73e3b096 (neg_control NEG OK).
- gap-gen-accept and p-save-msg-accept now press only once the course state has settled, and they fail on a page in
  status 'error' or on a row's Open that was not clicked: 5/5 and 3/3 PASS on the local release build under load.
- MOUSE: click + Shift+G while the link course loads opens the dialog in 2 ms (picture
  U:/Temp/gsfpv-train6/shots/fix-early-keys.png: the skull scene, the 'Generate a course' dialog fading in at the centre,
  the top bar's 'Course: off' since the link course is still loading).

## Not verified

- Key P: the code has no key P for a course action (KEYMAP), so the prompt's 'key P' was checked as Shift+G, the
  dialog's key. No line shows for Shift+G pressed early, because the dialog opens at once and nothing waits.
- The fixed page on live: it is not released, and live was used only for S1 timing and the S2 negative control (11 of 15
  page loads).
- Why the list's server wait inside the live page reached 3.4 s while curl answers in 0.2 s (likely the one connection
  shared with the scan's walls). Asking it early makes the wait harmless; the reason was not measured.
- A real room (rooms service) adopting a course: only the hook rooms.ts calls (course.adopt) was driven.

## For the lead

- Keep in live_only: gap-gen-asked-course, p-save-msg-accept, editor-bar-overlap, editor-press-early, and the new
  actions-press-early (read-only, 10 fresh pages, one per case).
- deploy/live-checks.sh: one new line `run actions-press-early env LIST_DELAY_MS=8000 COURSE_DELAY_MS=8000 WAIT_MS=60000
  node scripts/actions-press-early.mjs "$SITE" "$OUT/actions-press-early.json"` (after editor-press-early). The command
  lines of gap-gen-asked-course and p-save-msg-accept are unchanged; only their probes changed.
- No apps/api file changed: the release does not need an API restart for this lane.
- Expect actions-press-early to FAIL on the live site until the release (live 2026-12-21: 3 of 3 FAIL).

## Review

Independent check of head 34a238cd (2026-12-21): SHIP with three minors. Own release builds of the head and of 14a5120f's
page, no live page load (logs U:/Temp/gsfpv-train6/r-fix-early-keys, full text U:/Temp/gsfpv-train4/reviews/fix-early-keys.md).
- (1) Diagnosis agrees: old page asks the list 14-40 ms after ready, head at 0.4-0.5 s, before ready; with LIST_DELAY_MS
  8000 the old list is in at ready+8.1 s, the head's at ask+8 s.
- (2) actions-press-early: 14a5120f's page 9 of 10 FAIL; head 9 of 10 PASS, adopt-list failed only on the probe's answer rule
  (minor 1); the asked course is laid in every case, never a random one.
- (3) gap-gen-accept 3 of 3 PASS, p-save-msg-accept 2 of 2 PASS on the head. (4) no apps/api change.
- (5) gates typecheck,vitest,api-unittest,architecture,i18n,b18 exit 0; sonic gitlink 9ac7876d = origin/main; a6-reference
  PASS; m90-gen-accept PASS 6 of 6.
- minor 1: tools/bench/scripts/actions-press-early.mjs:58 does not take the walls box (bake-status) as an answer, so adopt-list
  FAILS where the walls are built in the page (live serves d752c7bd's walls, so not hit there today).
- minor 2: apps/fly/src/app/builtin/course.ts:1242 shows the 'course saved by pilots: Shift+T flies it' offer while a room's
  course is coming.
- minor 3: this file's 'How a pilot uses it' gives Shift+T before the list the list line; on a link page it says
  'The course is on its way: it shows in a moment.'

## Cost notes

- S2 (about 50 calls): the submodule was not checked out in this copy (typecheck failed until `git submodule update
  --init`), neg_control.py needs `npx.cmd` on Windows, and a run from the wrong folder read a stale JSON. The probe's
  off-screen menu click cost 3 runs; a probe that records what is under the pointer from the start would have saved them.

- S1 (about 35 calls): reading course.ts around the list, the lazy chunk and the menu items took the most. Writing the S2
  check (actions-press-early) in S1 and running it on fix-overlap-open's kept old build (dist-new, fx) made the table
  in one run, with no build.

- S3 (about 35 calls): `python` is not on Git Bash's PATH (prepend Python311; p-save-msg-accept spawns `python` itself),
  which cost 4 calls. Running gap-gen, p-save and press in parallel, plus gates in the background, kept the stage to about 40 min
  of wall time; vitest alone took 16 min on the shared machine.


- Review (about 30 calls): two release builds (about 10 min each) and the 16 min vitest set the wall time; building the old page by checking out only the 10 diffed page files avoided a second work copy.
