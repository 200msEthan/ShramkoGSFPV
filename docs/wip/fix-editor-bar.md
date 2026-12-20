# Lane fix-editor-bar (train 6)

The acceptance of cars 15 and 16 (1536x730, live) found the course editor's top bar hint over the flight's top-row
buttons (Motor sound, Full screen, Messages, most of Share). The owner's rule: nothing lies over another thing.

## Status

- [x] 1. Repair: the top-row buttons go under the editor bar when the bar reaches into their columns (bar-place.ts
      rowUnderBar, top-bar.ts moveRow, editor.css #ui.ce-row-under); unit test tools/bench/test/fix-editor-bar.test.ts,
      NEG OK on b036c349. (this commit)
- [~] 2. Layout probe tools/bench/scripts/fix-editor-bar-overlap.mjs (11f0ad5e): written, in deploy/live-checks.sh as
      editor-bar-overlap. Negative control DONE: live (car 16 = b036c349 code) FAILs 'bar over sound-toggle,
      fullscreen-toggle, messages-open, share-top' at 1536x730, 1920x1080, 1280x720 in en, es, pl, ru
      (U:/Temp/gsfpv-train6/fix-editor-bar/live-neg.json). Local build 11f0ad5e on port 8041
      (U:/Temp/gsfpv-train6/fix-editor-bar/local.json): 1536x730 and 1920x1080 PASS in all four languages. LEFT:
      a. 1280x720 (all langs): the centred bar (l 176.8, y 8-48) lies over the OSD mode line .osd.tl (r 184.6, y 14-32.8).
         Plan: a pure barShift in bar-place.ts (shift right to osd.r + 8 when the view has room), applied by top-bar.ts
         place() through a CSS var in .ce-topbar's transform; unit test + NEG.
      b. 390x844 touch: the speaker button sits under the row at (334,90)-(374,130), not in it; the editor bar
         (top = --top-row-bottom + 4 = 86, 8..382) covers it. Plan: in place() on the phone layout, the bar starts under
         the speaker too (or the speaker is counted in --top-row-bottom); find the speaker's phone CSS first.
      c. 844x390 and 390x844 touch: .speaker is 40x40 (the other row buttons pass); make it 44 on the phone sizes.
      d. 390x844 touch: messages-open at x -30.6 (the row is wider than the view; the same on live, not caused by the
         editor). Repair (narrower row on a portrait phone) or, if out of reach, report under For the lead.
      Then rebuild once, rerun the probe locally (all four langs), save the JSON to evidence/2026-11-19/fix-editor-bar/.
- [x] 3. deploy/live-checks.sh: m87-share-recipient exactly as the report's "Checks to keep" gives it, wrapped in
      `locked` like the other drawn m87 probes (11f0ad5e).
- [~] 4. Mouse probe tools/bench/scripts/fix-editor-bar-mouse.mjs (eb6596a2). Run on build 11f0ad5e: lock, Shift+B,
      sound, full screen, mail, Exit PASS; Share FAILed: the click reached it, nothing opened, because openFlightShare
      gave way to dialogOpen(), which counts the edit mode. Repaired in eb6596a2 (devices/keyboard.ts windowOpen,
      share.ts; unit test NEG OK on b036c349). LEFT: rerun on the new build, look at the picture
      U:/Temp/gsfpv-train6/shots/fix-editor-bar.png once.
- [ ] 5. Gates typecheck,vitest,architecture,i18n,b18; then the status parts (How a pilot uses it, Claims, Not verified,
      For the lead), delete dist/.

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

