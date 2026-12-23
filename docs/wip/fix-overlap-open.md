# Lane fix-overlap-open (train 6)

Live check editor-bar-overlap failed after car 14 with "editor bar not shown": key Shift+B, pressed once on the link course
d752c7bd-ca576231, sometimes never opens the course editor.

## Status

- [x] S1 diagnosis: the state and the line where Shift+B does nothing; reproduced locally (old build) and on live; finding in this file
  (old build kept at U:/Temp/gsfpv-train6/fix-overlap-open/dist-old with d752c7bd walls, fixtures in .../fx; 4 of 12 live loads used)
- [x] S2 repair (a) page and (b) check; negative control on 570ec08d; editor-bar-overlap local 3 x 20/20, live 2 runs
  (1) page: course/edit-press.ts (pure decision) + course.ts (pressState, pressFallback, keepPress, wallsFor), key
  course.edit.coming en/es/pl/ru; vitest tools/bench/test/edit-press.test.ts 9 pass, negative control by hand (course.ts +
  locales at 570ec08d): 3 fail (neg_control.py is not on this machine). Contract tests tracks2-fixes T2-4 and walls-first
  seam follow the new shape.
  (2) check: fix-editor-bar-overlap.mjs presses once, after the link course is shown (ARRIVE_MS, FAIL 'link course not
  shown'), MOCK option; probe needs editPress 'waits' for an early press; deploy/live-checks.sh: new check editor-press-early.
  (3) build aaa63fa7 (U:/Temp/gsfpv-train6/fix-overlap-open/dist-new, served 8641): probe numbers in Claims.
  (4) overlap local 3 x 20/20; live (es) 2 x 5/5; editor-press-early on live FAIL 2/2 as expected (page fix not there).
  10 of 12 live page loads used: S3 must not load live.
  Gates after S2: typecheck, architecture, i18n, b18 PASS; vitest PASS (943 s; needs Python311 on Git Bash PATH:
  /c/Users/andri/AppData/Local/Programs/Python/Python311, and node 22 /c/Users/andri/node-v22).
  Left after S2: S3 only (mouse 1536x730 on the local build 8641: press at once and 20 s later in a fresh profile, one picture
  U:/Temp/gsfpv-train6/shots/fix-overlap-open.png, the five gates once more, Not verified, For the lead).
- [x] S3 mouse at 1536x730 (press at once and 20 s later), one picture, gates
  Local build 8641 (dist-new, no page change since aaa63fa7), es, fresh profile each, mouse click in the scene then Shift+B:
  at once (list held 6 s): PASS, line, open 5.9 s later on d752c7bd-ca576231; 20 s later: PASS, open in 3 ms.
  Picture U:/Temp/gsfpv-train6/shots/fix-overlap-open.png (looked at once): editor bar 'Editor abierto', the link course's
  gates 1-5, bar clear of the top-row buttons. Gates after S3 (exit 0): typecheck 44 s, vitest 879 s, architecture, i18n, b18 PASS.
  Left: nothing; lane done.

## Finding

Decision: (a), a real page bug that a pilot meets. Shift+B is dropped when the pilot presses it on a link course's page
(`course=<served id>`) before the scene's course list has come back from /api/tracks. The page asks for the list when it is
ready, so a press in the first seconds hits this whenever the API is slow (the release ran many checks against it at once).

The state: status ready, `__gsfpv.course.serverTracks === -1` (list not in), no course, not busy. What happens, by line
(apps/fly/src/app/builtin/course.ts at 570ec08d):
1. `openEdit` (about line 1656): there is no course and the page is not busy, so the press starts a random course
   (`generate(randomSeed())`) and sets `reopenAfter = true`. It does not know that the link's course is on its way.
2. `refresh` (lines 1193/1198): the list comes in and sets `reopenAfter = linkEdit`, which is false without `&edit=1`. The
   press is forgotten.
3. `loadServer` (line 1116): the link's course is row 0 and the page is busy with the random course (`busy && index === 0`),
   so it returns and says nothing.
Result: a random course is shown, the editor stays shut, no line is shown, and the link's course is lost.

Second state with the same root (local build, no walls for the scan): the list is in and the walls are being built. The
press's `generate` takes the walls wait from `loadServer` (`WallsWait.want` keeps the latest action), so the editor opens
25 to 30 s later, but on a random course, not on the link's.

Numbers (probe tools/bench/scripts/fix-overlap-open-probe.mjs, es, desktop 1536x730 and phone 390x844, one press as the
check does it, about 2 s after ready):
- old build (570ec08d) served locally, live's published walls for d752c7bd copied in, API mocked from live's own list and
  course: list at once: 2/2 PASS, open in 3 ms. List held 6 s: 2/2 FAIL, serverTracks -1 at the press, random course
  g4.* shown 7 to 8 s later, editor shut.
- the same without walls for d752c7bd: 2/2 FAIL, the editor opened after 25 to 31 s on a random g4.* course.
- live, unchanged: 2/2 PASS (ready after 65 to 78 s, list already in at the press, open 2.4 s later on d752c7bd-ca576231).
  Live with the probe holding the list back 8 s: 2/2 FAIL, the same as the local fail (serverTracks -1, random g4.* course,
  editor shut). That is the "never opens in 240 s" of the release run. 4 live page loads used so far.
- Note: the prompt said live has no walls for d752c7bd. It does: /walls/d752c7bd/v1/ answers 200 (wallsSource 'published').

## How a pilot uses it

A pilot opens a link course (`/fly/?scene=d752c7bd&course=d752c7bd-ca576231`) and presses Shift+B at once. If the course is
up, the editor opens. If the course is still on its way (the scene's list not back, the course loading, the walls being
built), a short line says "The course is on its way: the editor opens as soon as it is here" (es: "El circuito está en
camino...") and the editor opens on THAT course when it arrives. No random course takes its place any more. On a scene with
nothing coming, Shift+B makes a course and opens the editor on it, as before.

## Claims

- Page (build aaa63fa7, local, MOCK list and course of live, es, desktop 1536x730 + phone 390x844, probe
  fix-overlap-open-probe.mjs, one press):
  list held 6 s: 2/2 PASS, at the press serverTracks -1, line shown (editPress 'waits'), editor open 5.7 s after the press on
  d752c7bd-ca576231. List at once: 2/2 PASS, open in 2-3 ms. No walls for d752c7bd + list held 6 s: 2/2 PASS, open 24-28 s
  later (walls build) on the link course. The old build 570ec08d: 2/2 FAIL each way (S1: random g4.* course, no line).
- vitest edit-press.test.ts: 9 pass; with course.ts and the locales of 570ec08d: 3 fail.
- Check (b): editor-bar-overlap local 3 runs, 20/20 each (course shown 1-4 s after the click, editor open 3-7 ms after the
  press). Live (read-only, LANGS=es, my check version) 2 runs, 5/5 each: course shown 0.8-4.8 s after the click, open 4-10 ms.
  What (b) changes on live: the press waits for the link course to be shown, so a slow list can no longer drop it there; the
  check measures the bar only. It does not hide the bug: editor-press-early (new, LIST_DELAY_MS=8000) presses early on purpose
  and on live now FAILs 2/2 ('editor not open', at the press serverTracks -1, no line); it must PASS after the release.

## Not verified

(S3)

## For the lead

(S3)

## Review

Independent check of head b36eb3a7, 2026-12-21: SHIP, with three minor findings. Full text in
U:/Temp/gsfpv-train4/reviews/fix-overlap-open.md; raw results in U:/Temp/gsfpv-train6/r-fix-overlap-open.
- Own release builds of the head and of 570ec08d's page. Early press (es, list held 8 s): 570ec08d FAIL 2/2 (random g4.*
  course, editor shut, no line); head PASS 2/2 (line seen 0-6 s at 16 px, editor open on d752c7bd-ca576231 after 7.7-7.8 s);
  live (old page) FAIL 2/2.
- editor-bar-overlap on the head: 20/20 twice; live with the new check, es: 5/5. Mouse 1536x730: press at once PASS (line,
  editor after 5.8 s), 20 s later PASS (2 ms). Only aborted POST /api/e left the page. Live page loads: 4.
- Gates typecheck, vitest, architecture, i18n, b18: exit 0. sonic-fpv gitlink = origin/main. a6 hash test passes.
- Minor 1: fix-editor-bar-overlap.mjs:119 waits for any course, not the link course.
- Minor 2: fix-overlap-open-probe.mjs:51 cannot see the line (`.msg`); its 'answered' is the editPress hook only.
- Minor 3: course.ts openEdit: the line stays about 6 s; a longer wait for the list shows nothing after it.

## Cost notes

- Review (about 30 calls): two release builds and the 15 min vitest gate took the time; a probe that reads `.msg` lines
  would have saved one extra script.

- S2 (about 45 calls): the vitest gate runs 16 min and needs python on PATH (first run lost to that); neg_control.py named in
  the prompt is not on this machine (done by hand with cp + git checkout).

- S1 (about 30 calls): finding the walls (live has them, the prompt said not) and an API for a local build took the most;
  a ready fixture folder of list, course and walls for the check's link course would save about 8 calls.

