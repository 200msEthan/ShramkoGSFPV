# Lane fix-editor-bar (train 6)

The acceptance of cars 15 and 16 (1536x730, live) found the course editor's top bar hint over the flight's top-row
buttons (Motor sound, Full screen, Messages, most of Share). The owner's rule: nothing lies over another thing.

## Status

- [x] 1. Repair: the top-row buttons go under the editor bar when the bar reaches into their columns (bar-place.ts
      rowUnderBar, top-bar.ts moveRow, editor.css #ui.ce-row-under); unit test tools/bench/test/fix-editor-bar.test.ts,
      NEG OK on b036c349. (this commit)
- [ ] 2. Layout probe tools/bench/scripts/fix-editor-bar-overlap.mjs: 5 sizes x 4 languages, boxes and elementFromPoint;
      negative control on the live site (car 16 = b036c349); live check editor-bar-overlap in deploy/live-checks.sh.
- [ ] 3. deploy/live-checks.sh: m87-share-recipient as the report's "Checks to keep" gives it.
- [ ] 4. Mouse at 1536x730 x1.25, pointer lock, Shift+B, click sound, full screen, mail, Share and Exit; one picture.
- [ ] 5. Gates typecheck,vitest,architecture,i18n,b18.

## How a pilot uses it

(after stage 4)

## Claims

1. rowUnderBar moves the row under a bar that reaches into its columns and leaves it on a wide window or a phone:
   `npx vitest run tools/bench/test/fix-editor-bar.test.ts` 4 passed; NEG OK on b036c349.

## Not verified

(after stage 4)

## For the lead

(after stage 4)

## Cost notes

