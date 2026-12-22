# Lane m92-log (train 7): a bug report that can be replayed

Base: 79a57eff. The owner's messages 92 and 93: a report must hold what the lead needs to replay the fault.

## Status

- [x] S1 what is there: the table below
- [x] S2 the trail: core, page watcher, flight watcher, editor watcher, the report, the reader, texts (14c5a43a, 36d05959, 3935b940)
- [ ] S3 the proof: vitests, m92-log-accept.mjs 3 of 3, the three reports of the owner, gates

## What a report carries today (S1)

Collector: `apps/fly/src/app/diagnostics.ts` `collectDiagnostics`, called by the form's submit in `app/builtin/feedback.ts`,
only when the pilot ticked the box (`fb-consent`); without it the page sends no diagnostics, and the API drops any that come
(`apps/api/server.py` `parse_report`: kind bug, `diagnosticsConsent` true).

There is no field `log` in the reports: the form's list names an item 'log', and that is the field `flightLog`. It is not a
ring that was cleared. It is the input log of the current life (one record for every radio or gamepad sample), and it is
dropped whole by a size cap in the page: `LOG_MAX_CHARS` = 300 000 characters.

| Report | records | characters | a record | what was sent |
|---|---|---|---|---|
| 0001 | 50 641 | 2 436 726 | 48.1 | `{omitted, chars, records}` |
| 0002 | 15 089 | 730 227 | 48.4 | `{omitted, chars, records}` |
| 0003 | 49 564 | 2 385 026 | 48.1 | `{omitted, chars, records}` |

So the cap holds about 6 200 records: a life longer than that is never sent, which is nearly every real report. Even a whole
flight log would not hold a key, a dialog, a line or a course: it is stick input alone.

| Field | What it holds | Limit |
|---|---|---|
| release, page | sha, build time; path, names of the switches (not their values) | 20 switches |
| browser | agent, GPU, screen, canvas, input kind | - |
| scene | id, version, title, transform | - |
| walls | on or off, voxel statistics | - |
| settings | the settings changed by the pilot | - |
| errors | `console.error`, uncaught errors, rejections, with the time of day | 20 lines of 400 characters, 2 lines of stack; no warnings |
| frames, lod | frame times, levels of detail | - |
| flightLog | the current life's input log | dropped above 300 000 characters |
| screenshot | 480 px JPEG, when ticked | - |

Size limits on the way: the page sends gzip where the browser has it; nginx `location = /api/report` 512k; the API
`MAX_UPLOAD` 512 KB on the wire, `MAX_INFLATED` 2 MB unpacked, `MAX_BODY` 8 KB for everything but the diagnostics,
`REPORTS_CAP_BYTES` 1 GB for the folder. The three reports were 32 to 36 KB: the way has room for a trail as it is.

What the lead needs for each fault of message 92, and what the reports hold of it:

| Fault | Needed to replay it | In the report today |
|---|---|---|
| The generator goes round in a circle | the press (key, dialog or the editor's Add), the drone's place then, level, gaps, where, the course on screen, the request with its seed, every progress line with its time, each attempt and why it was refused (section 'generator', lane m92-gen) | level and gaps as remembered settings, nothing else |
| The drone starts 1.5 km from an edited start | the gate edited, its pose before and after, the course's id and source, the fly press, the drone's pose before and after it (section 'start', lane m92-start) | nothing; three console errors, cut at 400 characters |
| Typing W flies the drone | which field had the focus, how many keys were pressed in it and how many characters it got, who took the keys, which dialog was open, pointer lock, input kind | the input kind |
| 'No course of this level fits here' | the drone's place, the request, the line with its key, the walls state | the remembered settings, walls on or off |

## How a pilot uses it

Nothing new to press. In the bug form (Report a bug) tick the technical details, as before, and send. The list under the box
now also names "your steps of the last 15 minutes". The page never writes down what is typed: for a text field it keeps
the field's name, how many keys were pressed in it and how many characters it holds. Without the tick nothing is sent.

## Claims

Written in S3.

## Not verified

Written in S3.

## For the lead

**Reading a report** (the hub's ordinary pull, then the reader; from the repository root, `<id>` as `R-20261221-0001`):

```bash
python tools/ideas/ideas.py pull && node tools/bench/scripts/report-read.mjs tools/ideas/inbox/reports/<id>.json
```

`--head` leaves the timeline out, `--poses` adds the pose of every second of the last 3 minutes, `--kind line,course,editor`
keeps some kinds. A report of an older page prints "NO TRAIL in this report" and what little it has.

**Release:** the page only. No file of `apps/api`, no nginx rule and no limit changed, so the API does not restart.
The page keeps a report within the limits by itself: over 480 KB on the wire or 1900 KB unpacked it drops the flight log
first, then the older half of the trail, again until it fits (`apps/fly/src/app/trail/fit.ts`).

**Sibling lanes:** a module adds its own record with one call, `trail.section('generator', () => ring)` or
`trail.section('start', () => record)` from `apps/fly/src/app/trail/trail.ts`; it becomes a field of the diagnostics with that
name, is asked only when a report is made, and is printed by the reader as `SECTION generator`. No other file changes.

**Shared files touched:** `apps/fly/src/app/diagnostics.ts`, `i18n.ts`, `app/keys.ts`, `app/features.ts`, `main.ts` (one import),
`app/builtin/course.ts` (one import, one line), `tools/bench/scripts/serve-csp.mjs` (the local proxy now passes
`Content-Encoding`, as nginx does: without it every gzipped report was answered 400 in a local check).

**Live check after the release:** none can prove the trail read-only, because only a sent report shows it. The next real report
does: the reader prints a TIMELINE. The bug form's list must name nine items (eight before).

## Cost notes

- S1: one recursive grep over drive U: took more than two minutes; `git grep` over tracked files answers in a second.
