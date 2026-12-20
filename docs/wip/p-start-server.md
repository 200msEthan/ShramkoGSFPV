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
- [ ] S4 THE PILOT'S STEP AND THE USE: "Offer this start to everyone"; an accepted start used on load, a broken one not,
      the pilot's own outranks it; en, es, pl, ru
- [ ] S5 THE ACCEPTANCE on a local server, the gates, the hand-over parts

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

(S4, S5)

## Claims

(S5)

## Not verified

(S5)

## For the lead

(S5; known needs so far: nginx `location = /api/starts` (POST only, the real-IP lines and proxy headers of /api/tracks,
client_max_body_size 4k); the API container: STARTS_WALLS_DIR=/srv/releases/walls with releases/walls mounted read-only,
else offers stay "unchecked"; the API files starts.py, starts_admin.py, server.py, admin.py. Outside my files:
packages/i18n/test/admin-parity.test.ts names the new admin locale folder 'starts' in its list of folders.)

## Cost notes

- S1: about 25 replies; most went to reading server.py, admin.py and the p-start seam by slices. Cheaper: a short map of
  the API's route patterns in docs/agent-map.md (the public route checks, add_route, the catalogue field pattern).
- S2: about 25 replies; the most went to the walls' point lookup (reading the vendored octree, a cross-check on real walls)
  and one full api-unittest run (170 s). Cheaper: a note in docs/agent-map.md that test_admin_routes lists every admin route.
- S3: about 22 replies; the most went to finding the page's start rules (session findSpawn, pilotStartCheck, the walls' URL)
  and two test fixes (the parity test lists the admin locale folders; a literal tab key trips its negative control).
  Cheaper: a line in docs/agent-map.md that a new admin locale folder must be added to admin-parity.test.ts.
