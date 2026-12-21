# Lane p-start-server (train 5, car 14): starts offered by pilots, reviewed by the owner

Item N-20261023-0001 of the pilots' queue, the server part. Base: origin/main 21fd3b0a (holds lane p-start, car 13).

## Status

- [x] S1 THE READ AND THE CONTRACT: patterns, the store's shape, the two requests, the catalogue field (below); the store and
      its pure checks with Python unit tests (apps/api/tests/test_starts.py: 15 tests OK; NEG OK against 21fd3b0a for
      starts.py + admin.py, and for admin.py alone on CatalogField). Commit: `git log --grep "p-start-server S1"`.
- [x] S2 THE API: POST /api/starts in server.py Handler._starts (limits, refusals with codes), starts_admin.py (GET list,
      accept with edited numbers into the draft, reject, back to the own start) behind the session and X-CSRF, the walls'
      point lookup starts.VoxelWalls. apps/api/tests/test_starts_api.py (18 tests: too big, too often, today, bad numbers,
      unknown scan, version, wall, outside, content type, cross-site, no session, wrong token, version moved on accept);
      NEG OK against 77064687 for starts.py + server.py + starts_admin.py. gates api-unittest: 538 tests, one FAIL
      (test_admin_routes lists every wired admin route: the four starts routes added there), then that file + the starts
      and defaultCourse tests: 42 OK. Walls lookup = the vendored TS on real walls: p-start-server-walls.mjs, 27000 points
      on 9 scans, 0 differences, 2365 inside walls. Commit: `git log --grep "p-start-server S2"`.
- [x] S3 THE ADMIN'S PAGE: a tab "Starts" (apps/fly/src/admin/starts: model.ts pure, api.ts, walls.ts, tab.ts; main.ts wires it
      and puts the count of unreviewed offers on the tab). A tab, not a part of the Scenes tab's editor: offers come for many
      scans at once and the count belongs on a tab, as the Tracks tab does for courses pilots send. Per scan: live and draft
      start, "Back to the scan's own start" (two clicks), the dropped count; per offer: place, height over the ground,
      heading, distance from the present start (the live accepted start of that version, else the scan's own start as the
      flight page places it), date, release, the page's check (pilotStartCheck, radius 0.25 m) and a 160 px picture from
      above drawn by the page from the scan's walls (72x72 rays down; red = walls at the start's height); Accept, Edit (four
      fields, live check, "Accept with these numbers"), Reject (two clicks). A broken offer cannot be accepted as it is; a
      live accepted start that fails the check is shown broken. Texts: locales/admin/starts/{en,es,pl,ru}.json.
      tools/bench/test/p-start-server-admin.test.ts 13 tests + admin-parity 4: 17 OK; NEG OK against 3391a065 (model.ts,
      main.ts, the four locale files); fly typecheck OK; architecture ok. Commit: `git log --grep "p-start-server S3"`.
- [x] S4 THE PILOT'S STEP AND THE USE: packages/scenes catalog.ts CatalogStart + readStart (the server's clean_start checks;
      CATALOG_SCENE_FIELDS, admin.key.defaultStart in the four admin locales); session useAcceptedStart (SpawnFrom 'accepted';
      usePilotStart(null) and the walls' swap go back to it, one in a wall or of another version is not used);
      start-here.ts useSceneStarts (accepted before the scan's own, the pilot's own outranks it, a course keeps its start)
      and the row "Offer this start to everyone" (pause.offerStart, order 32, level first, enabled only on a catalogue scan
      with a kept start); start-offer.ts (POST /api/starts, the browser's log: the same pose never twice, one a scan a day;
      the server's answers as one line). Texts: locales/fly/start start.offer.* in en, es, pl, ru.
      tools/bench/test/p-start-server-page.test.ts 11 tests + p-start-here 9 + menu4-menus + admin-parity + catalog + S3's:
      45 OK; NEG OK against 036b477f (catalog.ts, session, start-here.ts, start-offer.ts, the four start locales; menu-levels.ts
      on menu4-menus; the four admin locales on admin-parity); typecheck fly and bench OK. Commit: `git log --grep "p-start-server S4"`.
- [x] S5 THE ACCEPTANCE on a local server: tools/bench/scripts/p-start-server-accept.mjs, 12 of 12 steps PASS
      (evidence/2026-11-19/p-start-server/s5-accept-local.json; release build of 02d7ab7c, the API of this tree on an empty
      data folder, a test password made for the run). Found and repaired on the way: "Sending your start..." was said before
      the 'today' line of an offer that is not sent (start-offer.ts sending(), test, NEG OK); "1 offers to review" (the admin's
      counts as "Offers to review: {n}", test, NEG OK); the offer log key gsfpv.startOffers.v1 was not classified in
      packages/prefs migrate.ts (the vitest gate's only failure, 2 tests of migrate.test.ts; repaired, NEG OK, file 27/27).
      Gates: typecheck, api-unittest, architecture, i18n, catalog, b18, leaks PASS; vitest FAIL only on migrate.test.ts (above,
      repaired after the run, that file re-run: 27 OK). dist and the test data folder removed. Commits: `git log --grep "p-start-server S5"`.

## Contract (S1)

Patterns followed, by file and function:
- the store: apps/api/tracks.py TrackStore (a callable DATA_DIR, an RLock, durable writes, the disk guard, TrackError with
  status and code); LIMITS as one dict of numbers.
- the public route: server.py Handler._tracks (a JSON content type, no cross-site fetch, the per-client and all-clients
  counts `_rate`/`_full`/`_give_back`/`_retry_s` with Retry-After, the body limit read before anything else, the refusal
  as {"ok": false, "error": <code>}).
- the admin: tracks_admin.TracksAdmin.register (AdminApi.add_route behind the session and the X-CSRF token, audit of every
  action); the catalogue field: admin.clean_scene `defaultCourse` (car 16): kept only when it passes its check, written
  only through CatalogStore.save_draft and publish, so it has history and restore.

The store: DATA_DIR/starts/offers.json (made on the first offer; absent = no offers):
  {"v": 1, "offers": [row...], "dropped": {"<scene>": n}}
  row = {"id": 12 hex, "scene": id, "v": scan version, "p": [x, y, z], "yawDeg": -180..180, "release": text,
         "at": "YYYY-MM-DDTHH:MM:SSZ", "walls": "ok" | "unchecked"}
  Nothing about the sender is stored (no address, no hash of one; /api/tracks stores a salted address hash for votes, this
  store needs none: the per-client counts live in RAM only). At most LIMITS offers_per_scene rows a scan: a new one pushes
  the oldest out and dropped[scene] counts it (the admin says so). The same pose of the same scan twice is one row.

The pose is lane p-start's (packages/prefs defs/scene.ts validatePilotStart): p metres in the scan's own coordinates
(walls' frame, before Scene size), yawDeg -180..180, v the scan version (integer). The server checks AGAIN: three finite
numbers within 10000 m, a finite heading within -180..180, an integer version 1..999999, a scan id of the PUBLISHED
catalogue that is not hidden, the version equal to the catalogue's `version` when the entry has one, a release text
([0-9A-Za-z._+-], at most 40). The walls (decided in S2): the server looks the point up in the published walls when
STARTS_WALLS_DIR holds <scene>/v<N>/scene.voxel.json + .bin (starts.VoxelWalls, a Python reading of the vendored octree by
seeks, nothing loaded whole); else the offer is "unchecked" and the admin's page runs the page's own sphere check (S3).
Difference from the p-start contract: it says the server can run @gsfpv/collision; the API is Python and its container
holds no walls (nginx serves releases/walls/). S2 decides the server's walls check (a point lookup in the published walls
read from a folder given by STARTS_WALLS_DIR, a read-only mount: a deploy line for the lead) or leaves it to the admin's page.

The two requests:
- POST /api/starts  {scene, v, p, yawDeg, release}  (JSON, at most 1 KB)
  201 {ok: true, id}                  stored as an offer (nothing changes for anyone)
  200 {ok: true, id, same: true}      the same pose of that scan was offered already: not stored twice
  refusals {ok: false, error}: 400 bad-json | bad-scene | bad-pose | bad-release, 404 unknown-scene, 409 version,
  422 wall | outside, 413 too-large, 400 bad-length, 415 content-type, 403 cross-site, 429 too-often (6 an hour a client,
  120 an hour all clients) | today (this client's offer of this scan was stored within 24 h; a refused or a "same" one does
  not count), every 429 with Retry-After; 507 disk-full; 500 io.
- the admin (behind the session and X-CSRF, audit action starts.<what>):
  GET  /api/admin/starts                     -> {ok, offers: [rows], dropped: {scene: n}, unreviewed: n, walls: bool,
                                                current: {scene: {draft: defaultStart|null, published: defaultStart|null}}}
       refusals {ok: false, reason}: 400 bad-request | confirm | bad-pose, 404 not-found | not-in-catalogue,
       409 version (the draft's scan has another version), 422 wall | outside (the edited numbers)
  POST /api/admin/starts/<id>/accept  {p?, yawDeg?}  the offer (corrected numbers if given) becomes the DRAFT catalogue's
       `defaultStart` of its scan, the offer leaves the queue; Publish (the Scenes tab's) makes it live
  POST /api/admin/starts/<id>/reject  {confirm: true}  the offer goes
  POST /api/admin/starts/own/<scene>  {confirm: true}  the draft's scan loses `defaultStart` (back to the scan's own start)

The catalogue field (packages/scenes/src/catalog.ts CatalogScene, apps/api/admin.py clean_scene):
  defaultStart?: {p: [x, y, z], yawDeg, v, offer?: 12 hex}  kept only when the pose passes the checks above and v equals
  the entry's version (when it has one): a new version of the scan drops it, and the page uses the scan's own start.

## How a pilot uses it

(S5 proves it by the mouse.) Fly to a good place over the scan, key Esc, "Start here": the start is kept for this browser.
Key Esc again (picking a row closes the menu), "Offer this start to everyone": "Sending your start...", then "Sent. The author of the site will look at it;
once accepted, every pilot starts here. Your own start already works for you." Pressed again: "This start was offered
already..." (nothing sent); another start of the same scan the same day: "You offered a start on this scan today. You can
offer another one tomorrow..." (nothing sent; the server refuses it too). Once the owner accepts it, every pilot who opens that scan starts there; a pilot's own Start
here still wins for that pilot, and "Use the scan's own start" brings the craft to the accepted start.

## What the owner does

1. Admin, tab "Starts (n)": n is the count of offers waiting; each scan has a card, each offer a row with a picture from above
   (yellow dot and line: the offer and its heading; blue ring: the present start; red: walls at that height) and its numbers.
2. Accept: the offer becomes the scan's start in the DRAFT; then "Publish in the Scenes tab", Publish: every pilot starts there.
3. Edit: correct x, y, z or the heading (the page checks the walls as you type), "Accept with these numbers", then Publish.
4. Reject (click, then "Sure? Click again"): the offer is deleted; nothing changes for pilots.
5. "Back to the scan's own start" (two clicks), then Publish: the accepted start is removed (the catalogue's history restores it).

## Claims

1. A pilot offers a kept start from the pause menu and is told in one line; a second offer of that scan the same day is
   refused honestly by the page and by the server (429 today); the admin shows the offer with place, height over the ground
   (or "No ground under it"), heading, distance, date, release, the page's check and a picture drawn from the walls; Edit,
   Accept, Publish make it the scan's start for a fresh browser (spawnFrom accepted, the edited heading); Back to the scan's
   own start and Publish give the scan's own start to a fresh browser. Proof: `cd tools/bench && npx tsx
   scripts/p-start-server-accept.mjs ../../dist <temp> <out.json>` after `node scripts/build-release.mjs` and the nine walls
   copied into dist/walls; last result 12/12 PASS (s5-accept-local.json).
2. The lane's negative control: POST /api/starts with a pose inside a wall answers 422 wall, with an unknown scan id 404
   unknown-scene, and nothing is stored (step negative of the same run: 0 offers in the store).
3. Server refusals (too big, too often, today, bad numbers, unknown scan, version, wall, outside, content type, cross-site, no
   session, wrong token): `cd apps/api && python -m unittest tests.test_starts tests.test_starts_api`; gate api-unittest PASS.
4. The page's rules (an accepted start is used; a broken one is not; the pilot's own outranks it; "Sending" only when sent):
   `npx vitest run tools/bench/test/p-start-server-page.test.ts tools/bench/test/p-start-server-admin.test.ts` 11 + 13 OK.

Pictures (U:/Temp/gsfpv-train4/shots): p-start-server-1-offer-line.png: the flight view (render off) with the line "Sent. The
author of the site will look at it; once accepted, every pilot starts here. Your own start already works for you." over
"Sending your start...". p-start-server-2-admin-offer.png: the admin's tab "Starts (1)", the Lublin card, one offer row with
the picture from above (yellow dot with its heading line, the blue ring of the scan's own start at the right edge), the
numbers and Accept, Edit, Reject.

## Not verified

- No person, phone or real controller took part; every step was a script's mouse and keys in headless Chrome.
- The live admin was not entered and nothing was offered on the live site: a live run of the probe would store an offer, so
  the live negative control is not run; the live site simply has no "Offer this start to everyone" row and no /api/starts.
- The acceptance ran on the release build of 02d7ab7c; the three small repairs after it (the "Sending" line, the count words,
  the prefs key list) are proven by unit tests with negative controls, not by a second drawn run (one build a stage).
- The full vitest gate was not run again after the prefs key repair (16 minutes on the shared machine); its only failures were
  the two tests of migrate.test.ts, which pass now.
- The Telegram card for a new offer is not built (see For the lead).
- The local seed of scan 2f1ddf5f was a test entry (the repo's showcase.json lacks it); the live catalogue's own entry and
  version were not read.

## For the lead

- Deploy order: the API first (apps/api/starts.py, starts_admin.py, server.py, admin.py; restart gsfpv-api), then nginx, then
  the page. An old page against the new API is fine (no one offers); a new page against the old API gets 404 and says "failed".
- nginx NEEDS a block: no generic /api/ location exists, so add `location = /api/starts` like `^~ /api/tracks` (limit_except
  POST; the real-IP lines; client_max_body_size 4k; proxy_set_header X-Forwarded-For $remote_addr; Cookie and Authorization
  cleared). Without it the request is 404; without the real-IP lines every pilot shares one rate bucket. The admin's
  /api/admin/starts... goes through the existing `^~ /api/admin/` block.
- The API container: mount releases/walls read-only and set STARTS_WALLS_DIR to it (config.env); unset, offers are stored as
  "unchecked" and only the admin's page checks the walls. Nothing else in config.env.
- Data: DATA_DIR/starts/offers.json, made on the first offer; it starts absent (= no offers). No address is stored.
- Limits: body 1024 bytes; 6 offers an hour a client; 1 stored offer a scan a client a day; 120 an hour all clients; 20
  unreviewed a scan (the oldest falls out, counted in the admin); disk guard 1 GB; coordinates within 10000 m.
- Live checks, read only: `curl -s $SITE/api/catalog` (no defaultStart until the owner accepts); `curl -s -o /dev/null -w
  "%{http_code}" $SITE/api/admin/starts` = 401 (the route is wired, no session); `cd tools/bench && npx tsx
  scripts/p-start-accept.mjs "$SITE/en" o.json` (aborts every non-GET: proves scans still start right). Nothing is offered.
- Files outside my list: packages/i18n/test/admin-parity.test.ts (the folder 'starts'), apps/fly/src/session/index.ts
  (useAcceptedStart, SpawnFrom 'accepted'), apps/fly/src/app/menu-levels.ts, tools/bench/test/menu4-menus.test.ts (counts),
  packages/prefs/src/migrate.ts + test (gsfpv.startOffers.v1 machine-local), evidence/2026-11-19/p-start-server/.
- Not verified: no person; the live admin not entered. Telegram card for a new offer: not built; recommended later as one
  line to the owner's bot (scan, place, a link to the Starts tab), since otherwise offers wait until he opens the admin.

## Cost notes

- S1: about 25 replies; most went to reading server.py, admin.py and the p-start seam by slices. Cheaper: a short map of
  the API's route patterns in docs/agent-map.md (the public route checks, add_route, the catalogue field pattern).
- S2: about 25 replies; the most went to the walls' point lookup (reading the vendored octree, a cross-check on real walls)
  and one full api-unittest run (170 s). Cheaper: a note in docs/agent-map.md that test_admin_routes lists every admin route.
- S3: about 22 replies; the most went to finding the page's start rules (session findSpawn, pilotStartCheck, the walls' URL)
  and two test fixes (the parity test lists the admin locale folders; a literal tab key trips its negative control).
  Cheaper: a line in docs/agent-map.md that a new admin locale folder must be added to admin-parity.test.ts.
- S4: about 30 replies; the most went to finding where the scene's catalogue entry reaches the session (ctx.scene.meta) and
  one test failure: diagnostics.ts (releaseId) registers the page's test hook on window, so start-here.ts loads it lazily.
  Cheaper: releaseId in a small module of its own without the test hook.
- S5: about 40 replies; the most went to four probe runs (a picked menu row closes the menu; the two-click guard of 600 ms; a
  wall point on a voxel face) and the full vitest gate (16 min) failing on an unclassified storage key. Cheaper: a line in
  docs/agent-map.md that a new localStorage key goes into packages/prefs migrate.ts MACHINE_LOCAL_KEYS and its fixture.
- Review (independent check): about 35 tool calls; the most went to one attack script against a local API (15 checks) and one
  mouse acceptance on a fresh release build. Cheaper: the acceptance probe's ports taken from SITE_PORT/API_PORT (done here).

## Review

Verdict: SHIP (independent check, 2026-12-20). The public POST /api/starts and the admin's starts routes were attacked on a
local API with an empty data folder and a test password (U:/Temp/gsfpv-train4/r-p-start-server/attack.py, 15 of 15 checks):
NaN, Infinity, 1e308, strings, a 900-digit version, ../ scene ids, an unknown and a hidden scan, a markup release, a 5 MB
body, a lying Content-Length, 200 offers from one address (1 stored, 199 x 429), 200 from 200 addresses (95 passed the
all-clients cap, 20 kept for the scan, 75 counted as dropped, 2925 bytes on disk), every admin route without a session (401),
with the session but without or with a wrong X-CSRF and a forged Origin (403); Accept writes only the draft, Publish makes
it live, Restore from history brings it back. No address is stored. The mouse acceptance on a release build of de776356:
12 of 12 PASS. Repaired: a junk scene string no longer becomes a key of the in-memory day counts (server.py Handler._starts,
test_starts_api test_a_junk_scene_leaves_no_key_in_the_day_counts, NEG OK). Deploy: the rate limit by address holds only
with the nginx block of For the lead (proxy_set_header X-Forwarded-For $remote_addr after the real-IP lines); the API trusts
that header as it does for /api/tracks. Full review: U:/Temp/gsfpv-train4/reviews/p-start-server.md.
