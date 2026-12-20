# p-start (train 5, car 13): the scan's start in the good part, the pilot's own start

Items N-20261023-0001 and R-20261121-0002 (part B). Base: origin/main 05ef0cf772c376e940019b711dda8f8626ab9e75.
The submodule packages/sonic-fpv stays at 719aaf54 (its pin 9ac7876d cannot be fetched here; not this lane's).

## Status

- [x] S1 THE NUMBERS, no repair (this commit). Tool tools/bench/scripts/p-start-table.mjs (Node, render off, GET from the
      public CDN only), evidence/2026-11-19/p-start/s1-starts.json. rank = splat mass at the start / map median (the
      generator forbids rank < FORBID_SHARE 1); clear = free sphere radius (to 3 m); sides = horizontal rays >= 5 m of 8.

      | scan | walls | from | moved m | over ground m | cam in box | rank | poor | clear m | min side m | sides |
      |---|---|---|---|---|---|---|---|---|---|---|
      | f924b0f5 a39abad1 28ad27ed 98f74d54 143e76b0 a5d25fb4 5c0f892e | none | camera (no walls: placeStart does not run) | 0 | - | - | - | - | - | - | - |
      | 5012e205 | none (GSAF, unsupported) | - | - | - | - | - | - | - | - | - |
      | 593f8c06 | shipped | camera | 0 | 1.41 | yes | 2.31 | no | 1.4 | 3.34 | 3 |
      | c67edb74 | shipped | camera | 0 | 1.03 | yes | no map (compressed PLY) | - | 0.9 | 0.95 | 4 |
      | 70b50d42 | published | camera | 0 | 2.22 | yes | 95.8 | no | 2.2 | 2.92 | 4 |
      | 2f1ddf5f | published | around | 72.9 | 1.50 | no | 10.57 | no | 0.9 | 8.25 | 8 |
      | other scans with walls (not in the scans-open list): | | | | | | | | | | |
      | 0230d903 | published | camera | 0 | 2.29 | yes | 92.4 | no | 2.2 | 11.19 | 8 |
      | 1994c65c | published | camera | 0 | 1.25 | yes | 3727 | no | 1.2 | 4.35 | 5 |
      | 9baef54b | published | camera | 0 | 3.26 | yes | 620 | no | 2.1 | 2.57 | 4 |
      | ab5efa0e | published | line | 4.1 | 1.50 | no | 0.50 | YES | 0.4 | 0.45 | 4 |
      | ba7aa29d | published | camera | 0 | 2.44 | yes | 1274 | no | 1.9 | 4.03 | 5 |
      | d10c5638 | published | line | 13.0 | 1.50 | no | 0.23 | YES | 0.3 | 0.68 | 4 |
      | eb5f51dc | published | camera | 0 | 3.49 | yes | 25844 | no | 2.9 | 5.81 | 8 |
      | 887f27aa | shipped | camera | 0 | 2.10 | yes | 281 | no | 1.2 | 1.25 | 5 |
      | 39e63ce9 | shipped | camera | 0 | 1.78 | yes | 180 | no | 0.2 | 0.66 | 1 |
      | 7a475d38 | shipped | camera | 0 | 1.25 | yes | 13615 | no | 0.4 | 0.84 | 2 |
      | b11e45d1 | shipped | camera | 0 | 2.59 | yes | 20.9 | no | 2.5 | 5.34 | 8 |

      Poor today: ab5efa0e and d10c5638 (both moved down the camera's line by tails4). No scan of the scans-open list
      starts poor. 2f1ddf5f (Lublin): the start (92.35, 13.70, -104.01) stands 1.5 m over ground y 12.2, the LOWEST ground
      40 m round it (`--ground`: p10 12.8, p50 17.0; no column 2 m lower), so it is the street, not a roof; rank 10.6.
      d10c5638's start ground (18.25) has 44 % of the columns round it more than 2 m lower: likely a roof or a floater.
      Drawn run (tools/bench/scripts/p-start-s1-shot.mjs on the LIVE site, read only, one picture
      U:/Temp/gsfpv-train4/shots/p-start-s1-2f1ddf5f-above.png): from 45 m above, the red ring (the start) sits at the
      right edge of a red tiled roof beside a street of the dense town part; the Controls screen covered the left half.
      The live page places the same start as Node (92.35, 13.7, -104.01, heading -93.4): tails4's start is live.
      THE RESET KEY on 2f1ddf5f with the default respawn.target 'rewind': key R (keymap 'respawn.start', the pause menu's
      Restart, the crash card's "Back to start" button and the toast's R hint) is session.respawnStart -> the director's
      'start' -> session.spawn, whatever respawn.target says (live: R left the craft at the spawn; headless never armed, so
      the craft had not moved: the R-after-a-flight case is S4's). respawn.target only steers the AUTOMATIC respawn after a
      crash: 'rewind' puts the craft 5 s back along its path, so a pilot who crashed soon after a bad start is put back
      into the same bad place again and again; key Y does the same by hand. The way out is one press: key R.
- [ ] S2 DECISION 1 with pure tests on recorded maps of 2f1ddf5f and one scan that starts well (must not move); negative
      control on the base; the S1 table again: no scan on a poor tile, the good starts moved at most 1 m.
- [ ] S3 DECISIONS 2 and 3 (Start here / Use the scan's own start; the one press back to the start), en es pl ru, unit
      tests with negative controls.
- [ ] S4 THE ACCEPTANCE BY MOUSE (p-start-accept.mjs, local build PASS, live FAILs 'Start here'), the live check of the
      scans' starts, gates, the status parts.

## What the owner does

(S4)

## Claims

(S4)

## Not verified

- No person, phone or real controller took part.

## For the lead

(S4)

## Cost notes
- S1: about 30 replies; most went to finding which scans have walls (only 4 of the 12 scans-open ids) and reading the
  map in Node; a list of the walled scans with their cached maps beside the catalogue would make it cheaper.
