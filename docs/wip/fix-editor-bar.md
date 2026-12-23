# Lane fix-editor-bar (train 6)

The acceptance of cars 15 and 16 (1536x730, live) found the course editor's top bar hint over the flight's top-row
buttons (Motor sound, Full screen, Messages, most of Share). The owner's rule: nothing lies over another thing.

## Status

- [x] 1. Repair: the top-row buttons go under the editor bar when the bar reaches into their columns (bar-place.ts
      rowUnderBar, top-bar.ts moveRow, editor.css #ui.ce-row-under); unit test tools/bench/test/fix-editor-bar.test.ts,
      NEG OK on b036c349. (this commit)
- [x] 2. Layout probe tools/bench/scripts/fix-editor-bar-overlap.mjs, live check editor-bar-overlap (now on the owner's link
      course: QUERY=&course=d752c7bd-ca576231, scene d752c7bd; locally no API, so the probe makes a course on 70b50d42).
      Negative control: live (b036c349 code) FAILs 'bar over' the four row buttons at 1536x730, 1920x1080, 1280x720 in all
      four languages (U:/Temp/gsfpv-train6/fix-editor-bar/live-neg.json). Run 2 repairs (9b549ed1, 8064e1e6, 663345cd,
      unit tests NEG OK on b036c349): a. bar-place.ts barBeside + --ce-shift/--ce-line-w (bar right of the OSD line);
      b. barUnder + #ui .ce-topbar.ce-under-speaker (top from --top-row-bottom + 60 px; the speaker is seen by client rects,
      a fixed box has no offsetParent); c. phone speaker and row buttons 44 px; d. an upright phone (<= 480 px) wraps the
      row from the right (max-width 100vw - 62 px). Probe on 663345cd (local4.json): 16 of 20 PASS; 390x844 FAILed 'bar over
      the editor window' (the window took the bar's bottom before moveRow's layoutTopRow moved the bar): repaired in this
      commit (place() measures the bar again after moveRow). Run 3, build 656c2c35 (local5.json): 16 of 20 PASS, 390x844 still
      'bar over the editor window' in all four languages: editor.css's max-width 520px rule put the window at row bottom
      + 60 px, the very top of a bar under the speaker. Repaired in 66777465: that window starts at max(row bottom + 60 px,
      --ce-topbar-bottom + 6 px); the unit test asserts it. Mouse probe on 656c2c35 8 of 8 PASS (mouse5.json).
- [x] 3. deploy/live-checks.sh: m87-share-recipient exactly as the report's "Checks to keep" gives it (11f0ad5e).
- [x] 4. Mouse probe tools/bench/scripts/fix-editor-bar-mouse.mjs at 1536x730 x1.25 on local release 977b8a52: 8 of 8 PASS
      (lock by a click in the scene, Shift+B, sound, full screen, mail, Share, Exit;
      evidence/2026-11-19/fix-editor-bar/mouse-local-977b8a52.json). Picture U:/Temp/gsfpv-train6/shots/fix-editor-bar.png
      looked at: bar on top (ends at x 1230 CSS), the row under it, the Course editor window under the row, nothing over
      anything.
- [x] 5. Gates typecheck,vitest,architecture,i18n,b18: all PASS, rc 0 on fa700efb (U:/Temp/gsfpv-gates-20261220-193419). The
      first run on 8f8a8949 FAILed vitest (four editor source tests still read the text before run 2; python not on PATH
      for the API tests) and b18 (pl/ru letters in the evidence JSON): repaired in fa700efb.

Probe on local release 977b8a52 (66777465 + status): fix-editor-bar-overlap.mjs 20 of 20 PASS (en es pl ru x 1536x730,
1920x1080, 1280x720, 390x844, 844x390; overlap-local-977b8a52.json). Live (b036c349 code), en, link course
d752c7bd-ca576231, editor open at every size: FAIL 'bar over' sound, full screen, mail, Share at 1536x730 and 1280x720,
sound and full screen at 1920x1080, phone faults at 390x844 and 844x390 (overlap-live-neg-b036c349.json): the live check
line fires on the old code.

## How a pilot uses it

Press Shift+B in a flight (or open a course link and its editor). The editor's bar sits on top: its buttons and the hint
end before the flight's top-right buttons, which move down under the bar when the bar reaches into their columns. Sound,
full screen, mail, Share, Settings, Feedback, Controls and Pause all answer a click. On an upright phone the row wraps from
the right, the bar goes under the lone sound button, and the Course editor window starts under the bar. Every one of those
buttons is at least 44 px on a phone. Exit stays where it was, in the bar.

## Claims

1. rowUnderBar moves the row under a bar that reaches into its columns and leaves it on a wide window or a phone:
   `npx vitest run tools/bench/test/fix-editor-bar.test.ts` 4 passed; NEG OK on b036c349.

2. The top row's Share answers in the course editor (windowOpen ignores the edit mode):
   `npx vitest run tools/bench/test/fix-editor-bar.test.ts` 5 passed; NEG OK on b036c349 (keyboard.ts, share.ts).

3. Neither the editor bar nor the top row covers the other, every button's centre answers itself, phone buttons >= 44 px, at
   1536x730, 1920x1080, 1280x720, 390x844, 844x390 in en es pl ru: `node tools/bench/scripts/fix-editor-bar-overlap.mjs
   http://127.0.0.1:8041 out.json` on the local release 977b8a52, 20 of 20 PASS; on the live site (b036c349) FAIL.

4. An upright phone's editor window starts under the bar when the bar is under the sound button: unit test (10 passed),
   the probe's 390x844 PASS in four languages (FAIL on 656c2c35).

## Not verified

- On a real phone or a real browser other than headless Chromium (the probe uses touch emulation, render off).
- The live site itself until the release: editor-bar-overlap PASS is proven only locally; live it FAILs as it must today.
- m87-share-recipient was not run here (it needs the live share record; the line is the report's own).
- Sizes other than the five named (the layout code measures, so it should hold, but only those five are probed).

## For the lead

- Found by the mouse probe, not repaired here: in the course editor, Escape with the Messages list open closed both the
  list and the editor in one press (one key, two actions).
- Live checks to add to live_only: editor-bar-overlap (read-only, about 10 min, on the link course d752c7bd-ca576231:
  expect FAIL before this car is released, PASS after), m87-share-recipient (read-only, profile B only, the report's line).
- Files outside the editor: apps/fly/src/devices/keyboard.ts, apps/fly/src/app/builtin/share.ts, apps/fly/src/fly.css
  (phone row buttons 44 px, the upright phone's row wraps), deploy/live-checks.sh.

## Cost notes

- Run 1: the probe runs (8 page loads each, about 10 min) and finding that Share was a dead control in the editor took the
  most replies; the 40-call cap came before the phone and 1280 fixes. Cheaper: run the probe with LANGS=en first.
- Run 2: three rebuilds (each probe found the next seam: stale --ce-min-top, offsetParent of a fixed box, the window measured before moveRow); cheaper: probe one phone size with LANGS=en before the full run, and read the probe's own close step before blaming the product.
- Run 3: one more rebuild (the 390x844 window: a second CSS rule, editor.css max-width 520px, overrode --ce-topbar-bottom);
  about 20 tool calls. Cheaper: grep every rule that sets .course-editor's top before the first rebuild.
- Review (independent check): about 35 tool calls; the gates (vitest 867 s) outran the default 10 min background limit
  once and had to be started again. Cheaper: start the gates with a 60 min timeout at the first call.

## Review

Independent check of a05a1f90 (reviewer did not write the lane). Verdict: SHIP, with three minors.

Runs, all on a release build of a05a1f90 served locally (8061) unless named:
- fix-editor-bar-mouse.mjs at 1536x730 x1.25 (drawn, GPU lock): 8 of 8 PASS (pointer lock, Shift+B, sound, full screen,
  mail, Share, Exit each answer a click on that very button). The picture was looked at: the bar on top, the row under it,
  the Course editor window under the row.
- fix-editor-bar-overlap.mjs, en es pl ru x 1536x730, 1920x1080, 1280x720, 390x844, 844x390: 20 of 20 PASS, 24 requests
  blocked, all POST /api/e.
- Negative control, the same probe on the live site (b036c349 code, read-only), en, link course d752c7bd-ca576231: FAIL,
  'bar over' sound, full screen, mail and Share at 1536x730 and 1280x720, sound and full screen at 1920x1080, phone faults.
- A probe of the reviewer's own (every pair of top-band boxes: row buttons, bar, bar controls, hint line, gate bar and its
  buttons, editor window, OSD line, course chip, credit line, walls box, touch hint; centre hit tests; phone 44 px),
  en es pl ru x 1536x730, 1920x1080, 1280x720, 1366x768, 390x844, 844x390: no collision among the bar, its controls, the
  row, the window or the OSD line at any size; phone buttons all at least 44 px. Its first count also flagged the walls
  box, which is 0 px wide (an empty node, not a collision).
- gates.py --only typecheck,vitest,architecture,i18n,b18: all PASS, rc 0 (U:/Temp/gsfpv-gates-20261220-200515).
- packages/sonic-fpv gitlink 9ac7876d equals origin/main's.
- Read: editor-bar-overlap and m87-share-recipient abort every request but GET, HEAD and OPTIONS (profile B only, A
  skipped by B_FLY); both lines are in deploy/live-checks.sh through run(), which honours LIVE_ONLY; the recipient line is
  the report's own. The acceptance probes (11ec06ff, ea9d10e7) touch only tools/bench; v1516-admin-copy.mjs talks only to
  127.0.0.1; m87-share-accept.mjs writes on a site only in MODE=built with profile A (one POST /api/share, by hand).

Findings:
1. minor, apps/fly/src/course/editor/gate-bar.ts:78 (not changed by this lane): at ru 390x844 the gate bar, placed at a
   gate near the bottom of the view, lay over the scene credit line (.attribution); reviewer's own probe, ru 390x844.
2. minor, tools/bench/scripts/fix-editor-bar-overlap.mjs:41-46: the live check measures the bar, the row, the OSD line and
   the window, not the gate bar, the credit line or the bar's controls against each other (the reviewer's probe found no
   such collision today, so this is coverage only).
3. minor, not verified by the reviewer: the gate bar at a desktop size (key Tab selected a gate off the view, the bar
   stayed hidden in every desktop run, drawn too).

