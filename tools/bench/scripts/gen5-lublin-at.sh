#!/bin/sh
# Lane gen5-lublin S1: packages/tracks of commit $1 as a scratch copy under U:/Temp/gsfpv-train6/gen5-lublin/ref-<sha>
# (git archive: the repository is only read; its two dependencies are junctions to this work tree's packages), then
# gen5-lublin-repro.ts on it with the generation the page of that commit asks ($2: 'none' for a page that asked none).
# Usage (from the work copy): sh tools/bench/scripts/gen5-lublin-at.sh <sha> <generation|none> [seeds]
set -e
sha=$(git rev-parse --short=8 "$1")
root="U:/Temp/gsfpv-train6/gen5-lublin/ref-$sha"
if [ ! -f "$root/packages/tracks/src/index.ts" ]; then
    mkdir -p "$root"
    git archive "$sha" packages/tracks/src packages/tracks/package.json | tar -x -C "$root"
    mkdir -p "$root/packages/tracks/node_modules/@gsfpv" "$root/packages/tracks/node_modules/@shramko"
    here=$(pwd -W)
    node -e "const fs=require('fs');const [r,h]=process.argv.slice(1);fs.symlinkSync(h+'/packages/collision',r+'/packages/tracks/node_modules/@gsfpv/collision','junction');fs.symlinkSync(h+'/packages/sonic-fpv',r+'/packages/tracks/node_modules/@shramko/sonic-fpv','junction')" "$root" "$here"
fi
cd tools/bench
gen="--generation $2"
npx tsx scripts/gen5-lublin-repro.ts --src "$root/packages/tracks/src/index.ts" --seeds "${3:-4}" $gen
