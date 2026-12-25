# c30-line: the editor's own line stays to be read when the pilot clicks a gate

**Fault.** In the editor, Add here with distances that do not fit says on the top bar what was built instead ("Asked 5 to 17 m between gates: a course of 11 gates fits here at 3 to 17 m, built so..."). The line has 8 seconds (START_LINE_MS), whatever the pilot does. A click on a gate in that time put "Selected. Gate 29 of 39" in its place after 0.3 s, and the notice never came back.
Found by `m92-gen-accept` (case add-other), red once in the first turn of car 28. The check clicks a fixed point of the view; with that course a gate lay under it. The same course again (seed 479003886): 10 of 10 red. 16 free courses: none.

**Cause.** `LineHold.acted()` kept to the 8 seconds, `LineHold.tell()` did not: any new text replaced the line at once.

**Change.** `apps/fly/src/course/editor/line-hold.ts`: a passing text (what an edit did) waits until the line had its time. Only the last one waits, and it is said then for its usual 3 seconds. A refusal, or a note that stays, is still said at once. Add gate and Fly set the line themselves, as before, and drop what waited.

**Tests.** Three in `m92-gen-room.test.ts`, one on the bar itself in `n-save-top-row.test.ts`; red on the old file.
`m92-gen-accept` clicks a gate on purpose now (JSON: `gateClicked`, `goneAt`), so the case is asked in every run.
