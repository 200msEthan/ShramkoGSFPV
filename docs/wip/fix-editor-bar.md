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
- [~] 4. Mouse probe tools/bench/scripts/fix-editor-bar-mouse.mjs: on build 663345cd all 8 steps PASS (mouse4.json: lock,
      Shift+B, sound, full screen, mail, Share, Exit). Share had FAILed in run 1 and on 663345cd only because the probe
      closed Messages by the first .panel-x of the page (a message's .msg-x): the list stayed open and Share gave way to it
      (right). The probe now closes the opened panel's own cross and records windowsAfter (this commit).
- [ ] 5. Gates.

LEFT (exact, next run):
  1. Rebuild once (node scripts/build-release.mjs, copy U:/Temp/gsfpv-train3/walls/release/* to dist/walls, serve-csp dist
     8041; kill the old server by its Windows PID from netstat, U:/Temp/gsfpv-train6/fix-editor-bar/serve.pid).
  2. One background command: fix-editor-bar-overlap.mjs (all four langs) then fix-editor-bar-mouse.mjs against 8041; on PASS
     copy both JSONs to evidence/2026-11-19/fix-editor-bar/. Look once at U:/Temp/gsfpv-train6/shots/fix-editor-bar.png.
  3. Live, read-only, en only: LANGS=en QUERY='&course=d752c7bd-ca576231' fix-editor-bar-overlap.mjs on the live site with
     scene d752c7bd: must open the editor on the link course and FAIL 'bar over' at 1536x730 (proves the live check line).
  4. Gates typecheck,vitest,architecture,i18n,b18 (node 22: PATH=/c/Users/andri/node-v22; neg_control needs npx.cmd).
  5. Status parts (How a pilot uses it, Claims, Not verified, For the lead with live_only editor-bar-overlap,
     m87-share-recipient), delete dist/, kill the server, LANE-DONE.

## How a pilot uses it

(after stage 4)

## Claims

1. rowUnderBar moves the row under a bar that reaches into its columns and leaves it on a wide window or a phone:
   `npx vitest run tools/bench/test/fix-editor-bar.test.ts` 4 passed; NEG OK on b036c349.

2. The top row's Share answers in the course editor (windowOpen ignores the edit mode):
   `npx vitest run tools/bench/test/fix-editor-bar.test.ts` 5 passed; NEG OK on b036c349 (keyboard.ts, share.ts).

## Not verified

(after stage 4)

## For the lead

- Found by the mouse probe, not repaired here: in the course editor, Escape with the Messages list open closed both the
  list and the editor in one press (one key, two actions).
- Live checks to add to live_only: editor-bar-overlap, m87-share-recipient.
- Files outside the editor: apps/fly/src/devices/keyboard.ts, apps/fly/src/app/builtin/share.ts, deploy/live-checks.sh.

## Cost notes

- Run 1: the probe runs (8 page loads each, about 10 min) and finding that Share was a dead control in the editor took the
  most replies; the 40-call cap came before the phone and 1280 fixes. Cheaper: run the probe with LANGS=en first.
- Run 2: three rebuilds (each probe found the next seam: stale --ce-min-top, offsetParent of a fixed box, the window measured before moveRow); cheaper: probe one phone size with LANGS=en before the full run, and read the probe's own close step before blaming the product.
