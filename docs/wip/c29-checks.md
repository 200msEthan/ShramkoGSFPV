# Lane c29-checks (2026-12-25): two live checks that were red by turns

1. **int4-c19-path** (red in the first turn of cars 27 and 28, green in the second). The check opens the pause menu, scrolls to an item, clicks its place with the mouse. It gave the scroll 3 s and clicked all the same when that had not come:
   the item stood at y 1320 or 1455 in a window of 730, the click closed the menu, nothing ran, "not done in 60000 ms". Measured on GitHub's machines, the scroll's limit against clicks out of sight and red: 30 ms 16 of 16, 3 s 6 of 64, 30 s 0 of 64.
   In none of 96 further runs did the menu move by more than 3 px between the scroll and the click. The page is right; `int4-c19-path.mjs` and `actions-press-early.mjs` wait 30 s now and say so when the item does not come.
   `tools/bench/src/accept-site.ts` keeps its 3 s: it walks over controls that never come into view.
2. **m92-gen-accept** (red once in the first turn of car 28): courses are drawn anew in every run. `circle-saved` laid 6 gates where one of its tries had 7 (the rule: no press ends with fewer than it had found); `add-other` lost the editor's line within 4.5 s of a click.
   Both green in the second turn. Not looked into: the address of the red course is not kept, so write it into the JSON first.
