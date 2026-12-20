# Lane p-start-server (train 5, car 14): starts offered by pilots, reviewed by the owner

Item N-20261023-0001 of the pilots' queue, the server part. Base: origin/main 21fd3b0a (holds lane p-start, car 13).

## Status

- [x] S1 THE READ AND THE CONTRACT: patterns, the store's shape, the two requests, the catalogue field (below); the store and
      its pure checks with Python unit tests (apps/api/tests/test_starts.py: 15 tests OK; NEG OK against 21fd3b0a for
      starts.py + admin.py, and for admin.py alone on CatalogField). Commit: `git log --grep "p-start-server S1"`.
- [ ] S2 THE API: the public request with its limits, the admin's requests behind the session and the CSRF token, a test for
      every refusal, `gates.py --only api-unittest`
- [ ] S3 THE ADMIN'S PAGE: the part "Starts" (three actions, the picture), its texts, accept through draft and publish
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
([0-9A-Za-z._+-], at most 40). The walls: see S2 (the server reads the published walls when it can; else "unchecked" and the
admin's page checks).
Difference from the p-start contract: it says the server can run @gsfpv/collision; the API is Python and its container
holds no walls (nginx serves releases/walls/). S2 decides the server's walls check (a point lookup in the published walls
read from a folder given by STARTS_WALLS_DIR, a read-only mount: a deploy line for the lead) or leaves it to the admin's page.

The two requests:
- POST /api/starts  {scene, v, p, yawDeg, release}  (JSON, at most 1 KB)
  201 {ok: true, id}                  stored as an offer (nothing changes for anyone)
  200 {ok: true, id, same: true}      the same pose of that scan was offered already: not stored twice
  refusals {ok: false, error}: 400 bad-json | bad-scene | bad-pose | bad-release, 404 unknown-scene, 409 version,
  422 wall | outside (S2), 413 (too big), 415 content-type, 403 cross-site, 429 (Retry-After; error "today" when this
  client offered a start of this scan within 24 h), 507 disk-full.
- the admin (behind the session and X-CSRF, audit action starts.<what>):
  GET  /api/admin/starts                     -> {ok, offers: [rows], dropped: {scene: n}, unreviewed: n}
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

(S5)

## Cost notes

- S1: about 25 replies; most went to reading server.py, admin.py and the p-start seam by slices. Cheaper: a short map of
  the API's route patterns in docs/agent-map.md (the public route checks, add_route, the catalogue field pattern).
