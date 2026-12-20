# Lane fix-overlap-open (train 6)

Live check editor-bar-overlap failed after car 14 with "editor bar not shown": key Shift+B, pressed once on the link course
d752c7bd-ca576231, sometimes never opens the course editor.

## Status

- [x] S1 diagnosis: the state and the line where Shift+B does nothing; reproduced locally (old build) and on live; finding in this file
  (old build kept at U:/Temp/gsfpv-train6/fix-overlap-open/dist-old with d752c7bd walls, fixtures in .../fx; 4 of 12 live loads used)
- [ ] S2 repair: page and/or check; negative control on 570ec08d; editor-bar-overlap local 3 x 20/20, live 2 runs
  Done (1): page fix, course/edit-press.ts + course.ts (pressState, pressFallback, keepPress, wallsFor), key course.edit.coming
  en/es/pl/ru, vitest tools/bench/test/edit-press.test.ts (9 pass; negative control by hand, course.ts + locales at 570ec08d:
  3 fail; neg_control.py is not on this machine). Old plan of (1) kept below for reference.
  Done (2): fix-editor-bar-overlap.mjs presses once, after the link course is shown (ARRIVE_MS, FAIL 'link course not
  shown'), MOCK option; probe also needs editPress 'waits' for an early press; deploy/live-checks.sh: new check
  editor-press-early (probe, LIST_DELAY_MS=8000).
  Done (3): new build aaa63fa7 (U:/Temp/gsfpv-train6/fix-overlap-open/dist-new, walls copied, served 8641): probe MOCK list
  held 6 s 2/2 PASS (line, open 5.7 s after the press on d752c7bd-ca576231); list at once 2/2 PASS (3 ms); no walls for
  d752c7bd + list held 2/2 PASS (open 24-28 s on the link course). Old build: 2/2 FAIL (S1).
  Left: (1) course.ts: a named "course on its way" state (link list pending, link/shared/default load waiting for walls or in
  flight); openEdit then sets reopenAfter, shows a short line (new key in fly en/es/pl/ru) and does not make a random course;
  refresh keeps a pending press (`reopenAfter ||= linkEdit`). Pure decision in a small module with a vitest.
  (2) check (b): fix-editor-bar-overlap.mjs waits for the link course to be shown before its press when QUERY names one
  (fails if it never shows); the early press is the new probe's job; add the probe to deploy/live-checks.sh.
  (3) negative control: probe MOCK + LIST_DELAY_MS=6000 on dist-old FAILs (done in S1), on the new build PASSes; vitest via neg_control.py.
  (4) build, overlap check local 3 x 20/20 (serve with API mocked? the check has no MOCK: local /api answers 204, so add MOCK too), live 2 runs.
- [ ] S3 mouse at 1536x730 (press at once and 20 s later), one picture, gates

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

(S2)

## Claims

(S2)

## Not verified

(S3)

## For the lead

(S3)

## Cost notes

- S1 (about 30 calls): finding the walls (live has them, the prompt said not) and an API for a local build took the most;
  a ready fixture folder of list, course and walls for the check's link course would save about 8 calls.

