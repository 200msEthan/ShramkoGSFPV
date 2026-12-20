# Lane gen-plants (train 6)

The plants rule at the owner's size: a plant tray's course keeps its gates between the leaves for every seed
(underTopShare >= 0.8, gen4-place-audit.ts PLANTS_UNDER_TOP), so the live check gap-gen-accept step 3 never fails by chance.

## Status

- [ ] S1 diagnosis: seed sweep 1-200 on origin/main and on 83e5fe76 (tools/bench/src/gen-plants-sweep.ts), table, cause
- [ ] S2 repair: planCourse keeps underTopShare >= 0.8 at x15 for every seed; vitest of 40 seeds; negative control
- [ ] S3 release build, gap-gen-accept 5 of 5, mouse picture, gates

## How a pilot uses it

(written in S3)

## Claims

(written as stages finish)

## Not verified

(written in S3)

## For the lead

(written in S3)

## Cost notes
