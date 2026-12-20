# Train 6 plan (the owner's message 87 of 2026-12-20, approved in message 88)

The owner's words: vault brief, messages 87 and 88. Diagnoses the lanes start from (read them, do not redo them):
- U:/Temp/gsfpv-m87/diag-course.md (share without the course, the false 'does not fit the walls', step 3 of 3, the editor's Exit)
- U:/Temp/gsfpv-m87/admin-courses.md (admin scene fields, server courses, the queued lanes)
The owner's reports: R-20261219-0001, -0002, -0003 (scene d752c7bd, release 7b5bab91); their diagnostics: U:/Temp/gsfpv-m87/R-000{1,2,3}.json.

## Cars and lanes

| Car | Lane | Work copy | Model | What |
|---|---|---|---|---|
| 15 | m87-fit | C:/dev/gsfpv-t7-n-route | opus | a saved course always loads: the load check accepts route courses like the editor does; never hidden, a warning line at most; step 3 timed and honest; walls for scenes that have courses |
| 15 | m87-share | C:/dev/gsfpv-t7-n-save | opus | Share carries the course; the recipient flies it at once; the link waits for walls; the scene offset travels |
| 15 | m87-exit | C:/dev/gsfpv-t7-hot | opus | the editor's Exit closes on the first press; unsaved changes ask Save / Leave without saving / Stay; the bar never stays behind |
| 15 | fix-probes7 | C:/dev/gsfpv-t7-n-level | sonnet | the 7 stale live checks of 2026-12-06 judged and repaired |
| 15 | gate-hitch | C:/dev/gsfpv-t6-eye-view | opus | the owner's message 89: the screen freezes for a second at every ring; measure, name the culprit, repair, read-only live check gate-hitch (branched from 52e3ab53) |
| 16 | m87-default-admin | C:/dev/gsfpv-t6-gap-ui | opus | admin: a scene's default course picked from a list of the scene's courses (admin's and pilots') |
| 16 | m87-default-page | C:/dev/gsfpv-t6-gap-save | opus | the page loads the scene's default course, on; an on-screen Course on/off; the pause menu's list of the scene's courses |
| 16 | m87-scale | C:/dev/gsfpv-t6-gap-editor | sonnet | the admin's default scene size easy to find; the rule between the admin's default and the pilot's own scale |
| 13 | p-start, p-drone | as queued in train 5 | opus | unchanged prompts; car 13's base is car 16's release |
| 14 | p-start-server | as queued in train 5 | opus | unchanged, it follows car 16's defaultCourse pattern for a catalogue field written through draft and publish |

Integration: C:/dev/gsfpv-v13-int, branch train4. Releases in order: car 15, car 16, car 13, car 14 (each by ship_handover.py from its hand-over).

## File ownership (one owner per region; the integration merges)

- apps/fly/src/course/worker.ts and the fit verdict -> message mapping: m87-fit.
- apps/fly/src/share/** and the share record in apps/api/server.py: m87-share. In apps/fly/src/course/course.ts: the load by link (the `course=` parameter path, about lines 1061 and 2313 on 5d1ea0fb) and its wait for walls: m87-share.
- course.ts closeEdit and the editor's top bar; apps/fly/src/course/editor*.ts: m87-exit.
- course.ts load of the scene's default course on scene open, the on-screen course toggle, the pause menu's list of courses: m87-default-page.
- apps/api/admin.py clean_scene (the new field), apps/api/tracks_admin.py, apps/fly/src/admin/** (scenes tab course picker, tracks tab marks): m87-default-admin. m87-scale touches only the scale field's place and label in apps/fly/src/admin/scenes-tab.ts and packages/i18n/locales/admin/*, plus apps/fly/src/app/prefs.ts: it merges after m87-default-admin.
- tools/bench/** and deploy/live-checks.sh probe bodies: fix-probes7 (other lanes ADD their own new checks to live-checks.sh, they do not edit the seven).
- course.ts gate-pass handler and what it calls (gate material, pass sound, lap and split clock, records, storage, effects): gate-hitch.
- Texts for people only in packages/i18n/locales/** in en, es, pl, ru.

## Contract: the scene's default course (car 16; car 14 reuses the pattern)

- Catalogue scene entry, optional field `defaultCourse`: a string, the id of a saved course on the server for THAT scene (DATA_DIR/tracks/<scene>/<id>/), or absent. Absent means no default (today's behaviour).
- Written only by the admin through the scene's draft and publish, like every other scene field. admin.py clean_scene keeps it only when the course exists for that scene and is not hidden or deleted; otherwise drops it. Hiding or deleting the default course in the Tracks tab clears the field in the draft and says so.
- The page reads it from the published catalogue. On a scene open with no `course=` in the address and a `defaultCourse`, the page loads that course through the existing saved-course path (the same one 'fly the course saved for this scene' uses, with walls first) and shows it ON. A course that cannot be fetched is ignored without an error message.
- The pilot's switch: an on-screen Course on/off (and the pause menu row). Off is remembered per scene in the pilot's browser; a link with `course=` always shows its course.

## Decisions of the lead (2026-12-20)

- A saved course is never hidden by the wall check; a gate that touches a wall gives a warning line, the course stays.
- A scene's default course is ON when the scene opens; one on-screen press turns it off.
- Any course of the scene can be the default: the admin's or a pilot's.
- Share with a course on always carries the course.
- Budget: the owner allowed the subscription to zero until the weekly reset 2026-12-24 12:00 UTC (limit_reserve allow-zero, h5-line 100).

## Car 13 additions (2026-12-20, after car 15's release 289a80fe)

| Lane | Work copy | Why | Owns |
|---|---|---|---|
| view-lod7 | C:/dev/gsfpv-t7-hot | live checks lod-view-on-*: playcanvas 2.24.2 (since 2026-11-20) has no evaluateNodeDistances, view LOD inactive | packages/render-pc/src/view-lod.ts and tests |
| gen5-lublin | C:/dev/gsfpv-t7-n-route | live check gen4-generate-dialog step 9: Lublin city course with every gate near the ground (last PASS 2026-11-28) | packages/tracks/src height and band logic |
| m90-gen | C:/dev/gsfpv-t7-n-save | the owner's message 90: the course grows from the place of the Shift+G press; the pilot sets min and max distance between gates | course request fields, leg and spacing params, generate-dialog.ts, anchor.ts, course.ts openGenerateDialog and generate() |

plan.ts is touched by gen5-lublin and m90-gen: car 13 merges gen5-lublin first, then m90-gen, by the regions m90-gen's For the lead names.
