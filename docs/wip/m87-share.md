# Lane m87-share (train 6, car 15)

The owner's message 87 of 2026-12-20: Share must carry the course; the recipient flies it at once; the course can be switched
on and off. Plan: docs/wip/t6-plan.md. Diagnosis: U:/Temp/gsfpv-m87/diag-course.md parts 1 and 4.

## Status

- [x] S1 points 1, 5, 6: the share record keeps the course and the transform (server), both links carry the course, tests (7adc182f, this commit)
  - [x] server: share_course / share_transform / share_course_token / share_track, fly_link &tf= &course=, GET /s/<id>.json, nginx route; api test test_share_course.py (6 tests)
  - [x] page: links.ts / flight-link.ts / panel.ts carry the course in the picture link (record) and the plain link (shown besides it); a generated course saved from the pause menu travels by its saved id; a hand-built track rides in the record (course=s.<share id>); unit test m87-share-links.test.ts; share-links-table rows of a course now read the plain link; NEG OK for both tests against origin/main
- [x] S2 points 2, 3, 4: the recipient waits for walls and shows the course; the transform travels; Course show / hide for a linked course (this commit)
  - [x] course.ts: tryLink and refresh's linkServer branch bring the walls first (wallsFirst, the walls box says the course comes after them) instead of returning when the scan has no walls; loadShared fetches course=s.<sid> (share/shared-course.ts), proves it and shows it as the pilot's own new course (warnings shown, the course stays); a hidden course stays hidden after proveAgain
  - [x] tf=: share/shared-transform.ts puts [scale, tx, ty, tz] into the visit layer (boot.ts, over sz=); packages/scenes SHARED_OWN_PARAMS strips tf on a scene switch, Keep and Reset
  - [x] test tools/bench/test/m87-share-recipient.test.ts (10 tests); NEG OK against 5d1ea0fb (all files, and course.ts alone); 21 related test files pass; fly typecheck and architecture ok
- [ ] S3 points 7, 8: acceptance by the pilot's path, gates, status file

## Progress

Design notes: the share record's course is one of {"id","version"} (saved on the server, checked: this scene, not hidden),
{"link"} (a generated recipe), {"track"} (a hand-built or changed course, at most 24 KB, served as /s/<id>.json and named in
the link as course=s.<share id>). A wrong course part refuses the share (400/413); a wrong transform is dropped.

## What the owner does

## Claims

## Not verified

## For the lead

- API files changed: apps/api/server.py. Nginx: deploy/nginx.conf (the /s/ location also passes /s/<id>.json); deploy/README.md row.
- S2 outside the owned files: apps/fly/src/app/boot.ts (one line: applySharedTransform after applyShared), packages/scenes/src/shared-settings.ts
  (SHARED_OWN_PARAMS gains 'tf'), apps/fly/src/app/builtin/course.ts proveAgain keeps the pilot's hide (point 4; outside the link region).
- Outside the owned files: apps/fly/src/course/hook.ts (optional `shareTrack`), apps/fly/src/app/builtin/course.ts one line
  (`hook.shareTrack`, beside hook.sound), apps/fly/src/app/builtin/share.ts (the picture's byte cap passed through),
  tools/bench/test/share-links-table.test.ts (three rows read the plain link now), packages/i18n/locales/fly/share/* (share.fly,
  share.fly.copy, share.unsaved reworded).

## Cost notes
- S1: most replies went to reading the share path (server, links, panel, flight-link) and to the course hook's track access; a map entry for 'share record -> /s/<id> -> fly link' in docs/agent-map.md would have cut five reads. S2 starts at course.ts refresh (linkServer, about 1061) and tryLink (about 2312): replace the collision guards by wallsFirst, add the s.<sid> load (fetch /s/<sid>.json, check, show as 'new'), and apply tf= (boot.ts applyShared / scene.transform).
- S2: most replies went to tracing where the walls hook and the transform's `v` are set (features order, session/index.ts); point 4 needed only the hide kept through proveAgain. S3 needs serve-csp to pass /s/<id> and /s/<id>.json to the local API: check tools/bench/scripts/serve-csp.mjs first.
