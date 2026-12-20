# m87-scale (train 6): the admin's default scene size

## Status
- [x] S1 point 1: why the owner did not see the field (below)
- [x] S1 point 3: the rule is already true on origin/main 05ef0cf7; tested in tools/bench/test/m87-scale-rule.test.ts
- [x] S1 point 4: unit test; the negative control cannot fire on the code (the rule was right), so it is the field's position test of S2
- [ ] S2 point 2: own row near the top of the editor, hint x4 languages, current value and the page's value when empty
- [ ] S2 point 5: acceptance with the mouse at 1536x730 (1.25), one JSON, one picture
- [ ] S2 point 6: gates, status parts

## Findings (point 1)
- The field is shown for EVERY scene of the catalogue (d752c7bd too): scenes-tab.ts editor() has no condition on kind or scene.
- It is hidden behind the row's "Edit" button (the editor is collapsed until pressed) and inside the editor it stands about 12th: after title, author, license, kind, four pitch fields, the walls tick, then Drop-pieces, and only then 'scale', in the middle of four small number fields (drop, scale, voxel, size). No heading, no hint.
- The label "Default scene size, 0.25-100 (empty = 1). Used on the site and from SuperSplat links, also for a hidden scene once published" is long and starts with the range rather than the meaning; it does not say it is for every pilot.
- Rule (point 3), read in packages/prefs/src/store.ts and apps/fly/src/app/builtin/scale.ts: the page's default of scene.transform is presetResolver.curatedScale (the catalogue's scale), read on every load; a pilot's [ ] writes an explicit scene value (even equal to the default); prefs.reset removes it and the default shows again. An untouched pilot stores nothing, so he gets a new default on his next visit. Already right; no code change needed. Caveat: a catalogue cached by the browser/CDN could delay it; not measured.

## Claims
(S2)

## Not verified
(S2) No person, phone or real controller took part.

## For the lead
(S2)

## Cost notes
- S1: the rule was already right and tested; reading store, scale.ts and the existing scene-scale-default test took the most turns. A one-line pointer to that test in agent-map would save them.
