# c30-line: the editor's own line stays to be read when the pilot clicks a gate

**Fault.** In the editor, Add here with distances that do not fit says on the top bar what was built instead ("Asked 5 to 17 m between gates: a course of 11 gates fits here at 3 to 17 m, built so..."). The line has 8 seconds (START_LINE_MS), whatever the pilot does. A click on a gate in that time put "Selected. Gate 29 of 39" in its place after 0.3 s, and the notice never came back.
Found by `m92-gen-accept` (case add-other), red once in the first turn of car 28. The check clicks a fixed point of the view; with that course a gate lay under it. The same course again (seed 479003886): 10 of 10 red. 16 free courses: none.

**Cause.** `LineHold.acted()` kept to the 8 seconds, `LineHold.tell()` did not: any new text replaced the line at once.

**Change.** `LineHold.tell()` has `waits`: a text that only says which gate is selected (by a click, a key, or a part of the editor) waits until the line had its time. Only the last one waits, and it is said then for its usual 3 seconds. Every answer to a press (added, moved, saved, refused) is said at once, as before, and drops what waited; so do Add gate and Fly.
The first version (e33c1654) let every passing text wait. It was held back before the release: Save pressed right after the course came would have answered up to 8 seconds late.

**Tests.** Four in `m92-gen-room.test.ts`, two in `n-save-top-row.test.ts` (the bar itself, and the page's three places).
`m92-gen-accept` clicks a gate on purpose now (JSON: `gateClicked`, `goneAt`), so the case is asked in every run. On the live version of car 28: 4 of 4 red, the line gone after 0.3 s.

## A click on a handle was an edit

**Fault.** A click on a turn ring, an arrow or a size box of a gate, the mouse held still, said "Turned. Gate 1 of 46" and marked the course as changed: an undo step more, the question to save at the exit, the course no longer the one its link names. Found while the line was checked (seed 1338751490: a click of the check fell on a ring of the first gate).
**Cause.** `placeInState()` compares the gate before with the gate read back from the handles. The generator writes a turn as `w < 0` as often as not, `roundQuat()` writes the same turn as `-q`. 133 of 204 generated gates (8 courses, two scales) came back different.
**Change.** `dragGate()` (`apps/fly/src/course/editor/drag.ts`): let go where the press found it, the gate is the gate before. The page gives it the pose of the press.
**Tests.** Two in `editor3-mouse.test.ts`. `m92-gen-accept` (add-other) clicks a ring with the mouse still and asks that nothing is said and nothing changed (JSON: `ring`).
