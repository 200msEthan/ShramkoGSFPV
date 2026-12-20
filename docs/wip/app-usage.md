# app-usage: flights that come from Shramko Goggles Link (task for the simulator lead)

From: the Goggles Link analytics lane (session of lead 38 of Shramko Goggles Link), 12.12.2026, revised the same day
after an independent EU/Polish law review. Not started; no branch yet. Design of the whole analytics: the vault note
"Shramko Goggles Link, usage analytics (project)" and the law review next to it, in the vault's Shramko Goggles Link
project folder (file names in Russian). The hub side lives in the drony-bydgoszcz repo, branch `site-analytics`
(worktree `C:/dev/ggl-wt/site-analytics`, status `docs/wip/site-analytics.md`).

## Owner's words (Andrii, 12.12.2026 ~14:10 UTC, to lead 38; verbatim in Russian in the Goggles Link brief, last section)
In English: he wants analytics in the admin page and Google Analytics on what people press, "in particular we also
have the simulator": how many users pressed that button, whether it can be counted that they used it and flew, and how
much time they spent in the simulator, so that he can show potential investors how much and how the program is used.

## What is there today (read 12.12.2026)
- The program's Simulator tab opens `/en/fly/`, `/en/` or `/en/sound/` with
  `utm_source=shramko_goggles_link&utm_medium=app&utm_campaign=...&utm_content=sim_<fly|more|sound>&utm_term=v<version>`
  (Goggles Link `gui/sim.py`, `gui/links.py`). Only the simulator's GA4 (`G-E7X0ES0QBE`, after consent) sees these.
- The cookieless counter (`app/env.ts` `beacon()` -> `/api/e`, `apps/api/server.py` EVENTS) has `scene_open`,
  `scene_loaded`, `arm`, `crash`...; `session_end {flight_s_bucket}` is whitelisted but nothing sends it. No event
  knows that the visit came from the program, and no flight time is measured.

## What changes on the program side (Goggles Link 1.7.1, for your information)
- The Simulator buttons open `https://drony-bydgoszcz.flyreelstudio.eu/go/sim-<fly|more|sound>`; the hub counts the
  press (no consent needed: the press itself is the request) and answers 302 to the same simulator pages with
  `utm_source=shramko_goggles_link&utm_medium=app&utm_campaign=sim&utm_content=sim_<kind>` (no `utm_term`, no
  version). So "how many opened the simulator from the program" is counted on the hub; you do not count opens.
- The hub passes on only two flags: `stats=1` when the person said yes to "Send usage statistics" in the program,
  `t=1` on our own test PCs.

## Law constraints (from the review; why the task looks like this)
ePrivacy art. 5(3) as the EDPB reads it (Guidelines 2/2023 v2.0) and Polish PKE art. 399 (no exemption for
statistics): a script that sends data from the visitor's device needs consent unless strictly necessary for the
service. So flight time and anything tagged as "from the program" are sent only with consent, and stored as day
totals only (the publisher also holds the download log; small timestamped rows could single a person out).

## The task (the contract the hub reads; internals are yours)
1. **Origin and consent, read once at load** (`app/env.ts`, the only reader of the address): `via = 'app'` when
   `utm_source=shramko_goggles_link` AND (`stats=1` OR the site's own banner consent for analytics is given);
   `via = 'app_test'` when also `t=1`. Otherwise no `via` and nothing below happens. Memory only for the page
   (scene switches keep it): no cookie, no localStorage, no sessionStorage for this.
2. **Flight time:** with `via`, send `session_end` once per page at `pagehide` (fallback your call), with
   `flight_s_bucket` = seconds armed in this page (sum of arm -> disarm / crash / respawn intervals; an interval still
   open counts up to the send), rounded to 10 s, capped at 43200 (12 h). A page that never armed sends 0. Also with
   `via`: `scene_loaded` and `arm` carry `via` (so "loaded" and "armed" are known for consenting visits).
3. **Day totals only for `via` events:** the API does NOT write them as timestamped lines into `events-*.jsonl`;
   it adds them to a per-day total file (e.g. `app-usage-YYYY-MM-DD.json`: loaded, arms, sessions, flew, flight_s,
   buckets, and the same under `test`). Delete day files older than 25 months. Other visits stay byte for byte as today.
4. **Day totals for the hub, behind a key:** `GET /api/app-usage?days=N` (N 1..400, default 120). Requires header
   `X-Usage-Key` equal (constant-time compare) to env `APP_USAGE_KEY`; env not set -> 404; wrong key -> 403; its own
   rate limit. The key is made at deploy time, stored in the vault's secrets note and in both servers' env, never in
   git. Answer `Cache-Control: private, max-age=600`:
   ```json
   {"schema": 1, "generated": "2026-12-20T10:00:00Z",
    "days": [{"day": "2026-12-19", "loaded": 0, "arms": 0, "sessions": 0, "flew": 0, "flight_s": 0,
              "buckets": {"0": 0, "10-50": 0, "60-290": 0, "300-890": 0, "900+": 0},
              "test": {"loaded": 0, "arms": 0, "sessions": 0, "flew": 0, "flight_s": 0}}]}
   ```
   `flew` = sessions with flight seconds > 0, `flight_s` = their sum, `buckets` = sessions by flight seconds. Newest
   first, days without data left out; never a line, a timestamp or a scene id.
5. **Privacy notice** (`/xx/privacy/`, 4 languages): one paragraph: when a page is opened from Shramko Goggles Link
   and the person agreed in the program (or on this site's banner), the site counts that the page loaded, was armed,
   and how many seconds were flown; day totals only, kept 25 months; shared with the Goggles Link site
   (same publisher) as day totals.
6. **Tests:** no `via` without `stats=1` or banner consent; `via` refused unless in the set; `session_end` once per
   page; no `via` event reaches `events-*.jsonl`; the endpoint's sums from a fixture (test apart); key required
   (no env -> 404, wrong -> 403); negative control (a mutation that sets `via` without consent must FAIL).
7. Optional: `via` as a GA4 parameter of the same events (only after banner consent, as everything in GA4).
8. Later, optional (it brings back an estimate on the hub page): in each day also `"by": {"<utm_content>|<stats or
   banner>": {"loaded", "arms", "sessions", "flew", "flight_s"}}`, for example `"sim_fly|stats"`, still day totals. The
   hub's ratio "flights on all Fly presses" is only sound against the `sim_fly|stats` part: today's totals mix all three
   buttons, banner consent and old direct links, so the hub shows no estimate until `by` exists (hub review s2 #2).

## Separate finding of the review, for you to decide (not part of this task)
The cookieless counter itself (`beacon()` via `sendBeacon`, no consent today) is, by the same EDPB reading, access to
the device; the review suggests putting it behind the banner or counting on the server from the page requests.
Lowest-risk reading, not settled law; the EU "Digital Omnibus" (art. 88a, own aggregated audience measurement) may
change it.

## Done when
`https://gsfpv.flyreelstudio.eu/api/app-usage` answers schema 1 with the key and 403 without it; a page opened with
`?utm_source=shramko_goggles_link&stats=1&t=1` and a 30-second flight shows in `test.flew` and `test.flight_s`; the
same page without `stats=1` adds nothing. Then the hub page `/admin/analytics` of drony-bydgoszcz shows the
simulator rows (env `SIM_USAGE_URL` and `SIM_USAGE_KEY` on the hub, server to server, cached 10 min; without the key
it says the simulator is not connected).
