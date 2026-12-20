# Lane m87-share (train 6, car 15)

The owner's message 87 of 2026-12-20: Share must carry the course; the recipient flies it at once; the course can be switched
on and off. Plan: docs/wip/t6-plan.md. Diagnosis: U:/Temp/gsfpv-m87/diag-course.md parts 1 and 4.

## Status

- [x] S1 points 1, 5, 6: the share record keeps the course and the transform (server), both links carry the course, tests (7adc182f, 4d15074c)
  - [x] server: share_course / share_transform / share_course_token / share_track, fly_link &tf= &course=, GET /s/<id>.json, nginx route; api test test_share_course.py (6 tests)
  - [x] page: links.ts / flight-link.ts / panel.ts carry the course in the picture link (record) and the plain link (shown besides it); a generated course saved from the pause menu travels by its saved id; a hand-built track rides in the record (course=s.<share id>); unit test m87-share-links.test.ts; share-links-table rows of a course now read the plain link; NEG OK for both tests against origin/main
- [x] S2 points 2, 3, 4: the recipient waits for walls and shows the course; the transform travels; Course show / hide for a linked course (33e36f38)
  - [x] course.ts: tryLink and refresh's linkServer branch bring the walls first (wallsFirst, the walls box says the course comes after them) instead of returning when the scan has no walls; loadShared fetches course=s.<sid> (share/shared-course.ts), proves it and shows it as the pilot's own new course (warnings shown, the course stays); a hidden course stays hidden after proveAgain
  - [x] tf=: share/shared-transform.ts puts [scale, tx, ty, tz] into the visit layer (boot.ts, over sz=); packages/scenes SHARED_OWN_PARAMS strips tf on a scene switch, Keep and Reset
  - [x] test tools/bench/test/m87-share-recipient.test.ts; NEG OK against 5d1ea0fb (all files, and course.ts alone); 21 related test files pass; fly typecheck and architecture ok
- [x] S3 points 7, 8: acceptance by the pilot's path, gates, status file (999c8216, c784a0c4, db82bdc7, 871a5212, 91006abc, d8abe3dc, this commit)
  - [x] probe tools/bench/scripts/m87-share-accept.mjs (A shares, two fresh B profiles open both links, gate 1 by the line mover); serve-csp passes /s/<id>(.jpg|.json) to API_PROXY as nginx does
  - [x] two product faults found by the path and fixed (91006abc): the flight's share request never set `transform`, so no link carried tf= (point 3 was dead on the sender's side); the shared-settings chip (z-index 4) lay over the pause menu and the Controls screen, so at 730 px a click on Share or Keyboard landed on its Keep. Test: 3 new cases in m87-share-recipient.test.ts, NEG OK (all 3 fail with the three product files of 871a5212)
  - [x] drawn run on a release build of 91006abc: ok, every step PASS (evidence/2026-12-20/m87-share/accept-head.json); picture looked at once
  - [x] negative path on a release build of 5d1ea0fb with its own API: B sees no course (evidence/2026-12-20/m87-share/accept-base.json)
  - [x] gates: typecheck, vitest (545 files), api-unittest, architecture, i18n, leaks PASS; b18 FAIL only on files of the base (see Not verified); a6-reference holds its hash

## Progress

Done. The acceptance uses MODE=generate (a course generated, saved for everyone, then shared: the same saved-id path as the
owner's saved course). MODE=saved (the owner's own saved courses d752c7bd-82adfc8d / -ca576231) cannot pass on this branch: the
load check refuses them (at size 1 'gate g4 not clear by 0.38 m', at sz=2.297 'gate g9 axis 45 deg off the leg in (at most 35)');
that is lane m87-fit's part (a saved course always loads), to be run on the merged train.

Design notes: the share record's course is one of {"id","version"} (saved on the server, checked: this scene, not hidden),
{"link"} (a generated recipe), {"track"} (a hand-built or changed course, at most 24 KB, served as /s/<id>.json and named in
the link as course=s.<share id>). A wrong course part refuses the share (400/413); a wrong transform is dropped.

## What the owner does

1. Opens the scene d752c7bd, presses Esc, clicks 'Generate a course' (or 'Load the saved course'), then 'Save for everyone'.
2. Presses Esc, clicks Share. The share panel shows the picture link (/s/<id>) and below it the plain flight address; both name
   the course by its saved id (course=<scene>-<id>.v1) and the scene placement (tf=<scale>,<x>,<y>,<z>).
3. Sends either link. The friend opens it in a browser that never saw the scene: answers the first visit's cards (cookies,
   level, Controls: Keyboard), sees 'Walls built in this browser ... Now the course is being built', then the course is ON with
   the START / FINISH gate in front of the drone, 'Fly through START to start the clock'. No menu is opened.
4. Esc, 'Course: hide' takes the course off; Esc, 'Course: show' brings it back.

## Claims

1. Share from a flight with a saved course gives both links with the saved id and tf=; the friend's fresh browser shows the
   course on, the drone before gate 1, and passes gate 1 (next 0 -> 1), for each link, with no menu opened.
   Command: `MODE=generate node tools/bench/scripts/m87-share-accept.mjs dist <out.json> head` (release build of 91006abc, local
   API on a copy of live-copy, 1536x730 at scale 1.25, mouse only). Last result: ok, 9 of 9 steps PASS (accept-head.json).
2. On 5d1ea0fb the same path gives only a plain link with the generator recipe and no tf=, and the friend sees no course after
   150 s. Command: the same with `OFF=1 API_DIR=<api of 5d1ea0fb>` on a build of 5d1ea0fb. Last result: B.picture.courseOn FAIL
   (on false, gates 0), as expected (accept-base.json).
3. Links carry the course and the transform; the flight's share request sends the session transform; the scene notes hide
   under a screen or a panel. Command: `npx vitest run tools/bench/test/m87-share-links.test.ts tools/bench/test/m87-share-recipient.test.ts`.
   Last result: 2 files, 20 tests passed; NEG OK.
4. The server keeps and returns the course part and refuses bad ones. Command: gates api-unittest. Last result: PASS.
5. Gates: `gates.py --only typecheck,vitest,architecture,i18n,b18,leaks,api-unittest`: all PASS except b18 (base files only).
   tools/bench/test/a6-reference.test.ts: 1 passed.

## Not verified

- No person, phone or real controller took part; all runs are headless Chromium driven by the probe's mouse and keyboard.
- The owner's own saved courses (MODE=saved) were not shared end to end: this branch's load check refuses them (lane m87-fit).
- One more drawn run of the head happened at the same time on the same ports (a stale waiting task of this lane took the GPU
  lock after the clean run had begun); it failed throughGate1 for both links. The clean run alone passed every step, and the
  B-only dry run (accept-b.json) passed gate 1 too. A repeat on the merged train will tell whether gate 1 is flaky.
- b18 FAIL names only files this lane never touched (docs/wip/in-direction-spec.md, in-keys-plan.md, sonic-beacon-plan.md,
  sonic-keys-plan.md, sound2-plan.md, tools/security/untrusted_scan*.py): they come with the base 88d41c41.
- The picture shows three older lines still up under the course's line ('Loading the course saved for this scene...', 'This
  scene has a course saved by pilots: Shift+T flies it', the walls box): they fade by themselves; not changed here.

## For the lead

- API files changed: apps/api/server.py. Nginx: deploy/nginx.conf (the /s/ location also passes /s/<id>.json); deploy/README.md row.
  Deploy order: API (server.py) and nginx first, then the page.
- Live checks to run after deploy: the m87-share-accept probe against the live site is not possible (it stores a share
  record); open one fresh share link from the owner's flight in a private window and check the course is on.
- S3 outside the owned files: apps/fly/src/app/builtin/shared-settings.css (one rule: #ui with a screen or a panel up hides
  .scene-notes; the chip lay over the pause menu and the Controls screen), apps/fly/src/app/builtin/share.ts (transform sent).
- First-visit cards over the Controls screen: the cookie card covers the Controls screen's Keyboard button at 730 px (the probe
  answers it first); the how-to-fly card opens by itself and holds the flight until its Start. Not this lane's files; worth a look
  by whoever owns the first visit.
- S2 outside the owned files: apps/fly/src/app/boot.ts (one line: applySharedTransform after applyShared), packages/scenes/src/shared-settings.ts
  (SHARED_OWN_PARAMS gains 'tf'), apps/fly/src/app/builtin/course.ts proveAgain keeps the pilot's hide (point 4; outside the link region).
- S1 outside the owned files: apps/fly/src/course/hook.ts (optional `shareTrack`), apps/fly/src/app/builtin/course.ts one line
  (`hook.shareTrack`, beside hook.sound), apps/fly/src/app/builtin/share.ts (the picture's byte cap passed through),
  tools/bench/test/share-links-table.test.ts (three rows read the plain link now), packages/i18n/locales/fly/share/* (share.fly,
  share.fly.copy, share.unsaved reworded).

## Review

Independent check of head 8a715c09, by the reviewer's own runs (full file: U:/Temp/gsfpv-train4/reviews/m87-share.md). Verdict: SHIP.
- Both links carry the saved id and tf=2.297,-36.4,-3.2,-3.8; the server record holds transform and course {id, version}.
- Recipient path by the mouse at 1536x730 (release build, local API on a copy of live-copy, MODE=generate): 9 of 9 PASS, both links.
- Attack on the local share endpoint: oversize 413; bad schema, HTML in a track, another scene's id, a hidden id: 400, nothing stored.
- Negative controls: NEG OK vs 5d1ea0fb; a 5d1ea0fb build gives B no course. Old share records: pages identical to the base.
- Gates: typecheck, vitest, api-unittest, architecture, i18n PASS; b18 FAIL on base files only; a6-reference holds.
- Cross-lane: the owner's own saved courses are refused by the load check (lane m87-fit); run MODE=saved on the merged train.
- Minors: server.py:1165 accepts {link, id} (keeps the link only); course.ts:1016/1059 stale lines while a linked course is on.

## Cost notes
- S1: most replies went to reading the share path (server, links, panel, flight-link) and to the course hook's track access; a map entry for 'share record -> /s/<id> -> fly link' in docs/agent-map.md would have cut five reads. S2 starts at course.ts refresh (linkServer, about 1061) and tryLink (about 2312): replace the collision guards by wallsFirst, add the s.<sid> load (fetch /s/<sid>.json, check, show as 'new'), and apply tf= (boot.ts applyShared / scene.transform).
- S2: most replies went to tracing where the walls hook and the transform's `v` are set (features order, session/index.ts); point 4 needed only the hide kept through proveAgain. S3 needs serve-csp to pass /s/<id> and /s/<id>.json to the local API: check tools/bench/scripts/serve-csp.mjs first.
- S3 run 1: most replies went to debugging the probe one 4-minute dry run at a time (Controls screen, the owner's course refused by the fit check, Share opening nothing after a generated course); a page-side trace (MutationObserver plus click listeners) in the first dry run would have cut four runs.
- Review: the most time went to waiting on long runs (two release builds, gates vitest 20 min, four probe runs); a review that may reuse the lane's dist and a shared base build would save about 25 minutes.
- S3 run 2: one click trace (capture listeners plus elementFromPoint) named each blocker at once (the shared chip, the cookie card, the how-to-fly card); the B-only mode (B_FLY, DATA_REUSE) cut a check from 6 to 1.5 minutes. Git Bash here has no working `python` (use Python311) and Node 20 cannot run vitest 5 (use node-v22).
