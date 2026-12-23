# Lane c24-load: a scan opens on a weak machine as fast as its files arrive

Branch c24-load from origin/main 370e0caf (car 23, live as fae71f52).

## Status

- [x] 0 the experiment: run 51254043951 on the released build (branch ctl-c24-load, never merged), numbers below
- [x] 1 the walls are read, stored and digested in a worker (apps/fly/src/session/walls-read*.ts)
- [x] 2 the card says who is slow (apps/fly/src/ui/load-quiet.ts)
- [x] 3 live check w-load-weak in deploy/live-checks.sh
- [x] 4 the small old faults of c23-gen.md
- [ ] 5 gates, vitest, the run of the live checks on GitHub

## The experiment (before the repair)

The address of the brief, drawn, four cores and no graphics card, seconds since the address was opened. "bytes": the card shows the whole
body as read; "walls": the flight has them.

| Run on fae71f52 | bytes | walls | course on |
|---|---|---|---|
| as released, 1 | 255.5 | 327.9 | 353.4 |
| as released, 2 | 2.5 | 2.6 | 39.5 |
| as released, 3 | 204.5 | 248.0 | 266.8 |
| no drawn frame until the walls are stored, 1 to 3 | 1.1, 2.2, 1.2 | 1.3, 2.5, 1.5 | 21.6, 35.5, 36.3 |
| body read in a worker, the rest on the page, 1 | 1.6 | not in 420 s | - |
| body read in a worker, the rest on the page, 2 and 3 | 1.8, 2.9 | 4.9, 11.1 | 21.8, 39.6 |
| both, 1 and 2 | 1.2, 1.3 | 1.5, 1.6 | 21.6, 27.3 |

So the lead's reading is right: the machine and the network give the 40.9 MB in 1 to 3 s, and drawn frames starve the page's reading of them.
One thing more: reading the body in a worker is not enough. The page then stored it in Cache Storage and read it back, both through
the same starved pipes (72 and 44 s between "bytes" and "walls" in the released runs, over 420 s in one worker run). The repair moves the whole
way into the worker: fetch, count, Cache Storage with the ETag, digest. The page gets one message with the finished bytes. Fewer drawn frames
were not needed, so nothing changes in what is drawn.
