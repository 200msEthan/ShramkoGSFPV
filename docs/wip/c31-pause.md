# c31-pause: the pause menu stands still for seconds where the processor draws

Found by `w6-mode3`, red in 2 of 40 repeats on GitHub's machines (car 29's checks): "Settings" in the open pause menu did not
take a click within 5 s.

## What was measured (GitHub's machines, SwiftShader, 1536x730 at 1.25, render off)

- 48 openings of the pause menu of 29b63021: after Esc the page draws no frame for 3.2 to 5.0 s, every time. The menu is on the
  screen, no button answers.
- The same openings with the drone's 3D chunk (`drones3d`) kept from loading: no gap over 120 ms (12 of 12). With it: 3.0 to
  4.6 s at the first and at the second opening (12 of 12).
- CPU profile: 15.5 s of 23 s in the browser's own drawing ("program"), about 1 s in `getProgramParameter` (WebGL waits for the
  shaders).

So the pause menu's "Your drone" card is the cause: it makes its own graphics device and draws a lit model at each opening.

## The repair

`StageOptions.byHand` (drones3d/viewer.ts): the stage shows its words at once and a button "View in 3D" where the picture will be;
the model starts when the pilot presses it. The pause menu, the settings row and the drone picker ask for it where the page's own
reading of the graphics is `software` (the same reading as the menu's line "Graphics: ..."). With a graphics card nothing changes.

## Not measured

- A computer with a graphics card: v0.9's own acceptance (V9) recorded about a second at the first opening only. Not repeated here.
- An old graphics chip on WebGL2, where the shaders are compiled while the page waits.

## Checks

- `tools/bench/test/c31-model-by-hand.test.ts` (8).
- `tools/bench/scripts/pause-answers.mjs`, in the release list as `pause-answers`: no standstill over 1.5 s after Esc, "Settings"
  takes a click within 2 s, the model draws after the press, in the menu and in the picker.
- `m92-start-accept` presses the button, so the editor still opens over a live drone card.

## Seen in the browser (GitHub, e4a2ecbd)

`pause-answers`: this branch 8 of 8 green, "Settings" takes a click after 73 to 192 ms, the longest standstill 73 ms. The live
version as control: 3 of 3 red, standstill 3.3 to 3.8 s, the click of the second opening after 3.6 to 4.1 s.

## The other red of the 40 repeats: the check's own fault

`w6-mode3` step `fly2same`, once: the craft "tilted" to (0.38, -0.39) instead of (1, 0). 80 recorded flights show why. The craft
meets the scan 0.3 m above its spawn 59 to 100 ticks into the pitch push; before the contact it leans to its nose by 0.22 to 0.37
(80 of 80, cosine to the nose 1.00), the bounce then turns it the OTHER way, to 1.0. The check read the tilt after the bounce, which
is the same in both stick modes as long as the reading does not fall into the contact itself. It reads the last frame before the
contact now and also asks that the craft leans to its own nose, which the old reading would have failed.
