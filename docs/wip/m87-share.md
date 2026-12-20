# Lane m87-share (train 6, car 15)

The owner's message 87 of 2026-12-20: Share must carry the course; the recipient flies it at once; the course can be switched
on and off. Plan: docs/wip/t6-plan.md. Diagnosis: U:/Temp/gsfpv-m87/diag-course.md parts 1 and 4.

## Status

- [ ] S1 points 1, 5, 6: the share record keeps the course and the transform (server), both links carry the course, tests
  - [x] server: share_course / share_transform / share_course_token / share_track, fly_link &tf= &course=, GET /s/<id>.json, nginx route; api test test_share_course.py (6 tests)
  - [ ] page: links.ts / flight-link.ts / panel.ts carry the course in the picture link and the plain link; unit test; negative control
- [ ] S2 points 2, 3, 4: the recipient waits for walls and shows the course; the transform travels; Course show / hide for a linked course
- [ ] S3 points 7, 8: acceptance by the pilot's path, gates, status file

## Progress

Design notes: the share record's course is one of {"id","version"} (saved on the server, checked: this scene, not hidden),
{"link"} (a generated recipe), {"track"} (a hand-built or changed course, at most 24 KB, served as /s/<id>.json and named in
the link as course=s.<share id>). A wrong course part refuses the share (400/413); a wrong transform is dropped.

## What the owner does

## Claims

## Not verified

## For the lead

- API files changed: apps/api/server.py. Nginx: deploy/nginx.conf (the /s/ location also passes /s/<id>.json).

## Cost notes
