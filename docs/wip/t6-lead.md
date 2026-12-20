# Train 6 lead handoff (owner's messages 87 and 88, 2026-12-20)

Read this first after a context compaction. The plan, lanes, file ownership and the defaultCourse contract: docs/wip/t6-plan.md.

## On the live site
Release 7b5bab91 (supporters pages); last function: head-look ac84c462. Car 12b released before train 6.

## Owner's decisions (verbatim in the vault brief, messages 87 and 88)
- Plan approved 2026-12-20 ~01:25 local. "Do cars 13 and 14 at once."
- Budget: allow-zero until 2026-12-24 12:00 UTC (limit_reserve.py allow-zero, both lines lifted); 5-hour window line set to 100. After the weekly reset restore `limit_reserve.py priority --h5-line 97`.

## Lead's decisions
- A saved course is never hidden by the wall check: a warning at most.
- A scene's default course shows ON; any course of the scene (admin's or a pilot's) can be the default.
- Share with a course on always carries it, in both link kinds.
- Conductor max_parallel 7, limit_stop 100 (owner allowed full spend). Car 16 takes default-admin and default-page together or neither.

## Queue (train4.py, plan C:/dev/.gsfpv-lanes/train4.json; prompts t15-*, t16-*)
1. Car 15: m87-fit, m87-share, m87-exit, gate-hitch (opus; message 89, the freeze at every ring), fix-probes7 (sonnet), each with r-*; car15; ship-car15 (int4-car15.json).
2. Car 16: m87-default-admin, m87-default-page (opus), m87-scale (sonnet), with r-*; car16 after ship-car15; ship-car16.
3. Car 13: p-start, p-drone (priority 3, run now in parallel); car13 after ship-car16 (header rebased: base int4-car16.json, TRAIN 6 NOTE).
4. Car 14: p-start-server after ship-car13 and ship-car16 (TRAIN 6 NOTE: follow car 16's defaultCourse pattern); car14; ship-car14.

## Lead by hand
- After ship-car15: publish d752c7bd walls if m87-fit left them (steps in car 15's Deploy order, 'lead, by hand').
- After all releases: close the owner's reports R-20261219-0001..0003 on the hub (ideas_cli.py status/summary), delete U:/Temp/gsfpv-train6/live-copy, update STATE.md, vault status note, Daily, short report to the owner.

## On WAKE
- HOLD: read the review's findings (first 15 lines), add fix-<lane> (prompt t15-fix-<lane>.md, same work copy, --wake) and r-fix-<lane>; car takes it.
- FAILED: tail the run log, decide restart or fix.
- DONE ship-carN: read the ship log tail and live checks; note here.

## Log
- 2026-12-20 00:31 UTC: car 15 lanes started (4). Queue set whole.
- 2026-12-20 ~00:45 UTC: the owner's message 89 (screen freezes a second at every ring): lane gate-hitch added to car 15, priority 1, max_parallel 7.
- 2026-12-20 02:15 UTC: r-m87-scale HOLD (blocker: lane moved the packages/sonic-fpv gitlink 9ac7876 -> 53a5675; major: in-flight Reset stored the default as the pilot's own size). Lane fix-m87-scale (sonnet, on branch m87-scale) queued, r-m87-scale re-armed after it with a second-round note. Every other train 6 lane checked: pin 9ac7876. Car 15 and 16 prompts now check the pin after every merge.
- 2026-12-20 07:40 UTC: ship-car15 run 1 stopped (exit 12) on an uncommitted 2026-12-12 note in train5-lead.md (Goggles Link analytics task app-usage.md); kept both as a notes commit, ship-car15 re-armed. Walls of d752c7bd published by deploy/release-walls.sh (bin, gz, json: local = hub = site sha256, json 200; log U:/Temp/gsfpv-train6/walls-release). Catalogue flag collision of d752c7bd left false (cosmetic, scene page text only; the live admin is not entered by agents). Hub free 3.6 GB.
- 2026-12-20 09:37 UTC: CAR 15 LIVE, release 289a80fe (API server.py, nginx /s/<id>.json, page). Run 2 had stopped on CI: gitleaks flagged the walls cache hashes named "key" in evidence/2026-11-19/m87-fit/walls-time.json (false positive; 3 fingerprints in .gitleaksignore, rule added to train4-common.md item 7). Live checks PASS 30 FAIL 3: gate-hitch PASS, m87-exit-path PASS; lod-view-on-2f1ddf5f and lod-view-on-70b50d42 FAIL (missing evaluateNodeDistances: playcanvas 2.24.2 since f0e84dce 2026-11-20 has no such member, view LOD inactive on live for a month, first time these checks ran in a ship; not car 15) -> lane view-lod7 + r-view-lod7 queued into car 13; gen4-generate-dialog FAIL step 9 (Lublin cityAbove course under the top; passed in 3 earlier ships) -> re-run on live to tell flaky from real.
- 2026-12-20 10:20 UTC: live re-run: gen4-generate-dialog step 9 fails again (Lublin cityAbove nearGroundShare 1, goodShare 0; last PASS 2026-11-28 ship-car7): a real regression, not flaky -> lane gen5-lublin + r-gen5-lublin (opus) queued into car 13 beside view-lod7.
- 2026-12-20 ~10:50 UTC: the owner's message 90 (generator: min/max distance between gates in the dialog; the Here place is the moment of the Shift+G press, today it is taken when the job is sent, after the walls build and the size wait, while the drone may fly on) -> lane m90-gen + r-m90-gen (opus, priority 1) into car 13. Car 13 now waits for ship-car16 and the reviews of view-lod7, gen5-lublin, m90-gen (p-start and p-drone are reviewed).
- 2026-12-20 13:20 UTC: car 16 LIVE 83e5fe76 (admin default course, scene size, Exit). The ship chain died with exit 127 at the artifact download while release-train ran on; the lead let the release finish and ran the live checks: 32 PASS, 3 FAIL (lod-view-on-2f1ddf5f, lod-view-on-70b50d42 -> view-lod7 SHIP 8f156a08 after fix-view-lod7; gen4-generate-dialog -> gen5-lublin SHIP 01bc4eb9); m87-default-ui, m87-exit-linked, m87-exit-path, gate-hitch PASS. nginx-proxy 4 [crit] lines = one client's SSL bad record mac, not ours. ship-car16 set done by hand. B18 on main failed since 2026-12-08 on 4 Russian sound plans in docs/wip: moved to the vault (project of sound navigation, research folder), removed here. Car 13 waits for r-m90-gen only.
- 2026-12-20 14:35 UTC: r-m90-gen HOLD (blocker: frozen flight after Esc in a browser walls build, then Shift+G again; major: the drone jumps to the spawn when the walls arrive) -> fix-m90-gen (opus), r-m90-gen re-armed for a second round. car13 started at 14:26 without m90-gen (held); car14 now waits for ship-car13 and r-m90-gen only (not p-start-server: it goes to a later car when its review says SHIP) and takes m90-gen. Owner's message 91: no paths for the owner to try; the car prompts' 'What the owner should try' became 'Proved on the pilot's path' (the car's own mouse runs, local and live), train4-common 'What the owner does' became 'How a pilot uses it' (a guide, never a request). Job v1516-verify (opus, C:/dev/gsfpv-t6-verify, branch v1516-verify) proves every car 15/16 owner path itself: admin on a live-data copy with the live bundle sha, public paths on live, share with its own test link; report U:/Temp/gsfpv-train6/v1516-verify/report.md.
