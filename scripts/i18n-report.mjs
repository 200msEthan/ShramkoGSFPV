#!/usr/bin/env node
// Read-only translation report (issue #23): for every language, the keys missing next to English, the keys whose
// text is the same as English (suspect: maybe never translated) and the keys whose {placeholders} differ.
// It covers the simulator's dictionaries (packages/i18n/locales/fly/<lang>.json and fly/<ns>/<lang>.json) and the
// site's (packages/i18n/locales/site/<lang>.json, nested objects flattened to dotted keys). It changes no file and
// never fails the build: the checks that do fail it stay in fly-parity.test.ts and apps/site/scripts/i18n-check.mjs.
//
//   pnpm i18n:report             the summary table
//   pnpm i18n:report --details   also every key, under its file
//   node scripts/i18n-report.mjs --root <dir>   another copy of packages/i18n/locales (the negative control)
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const LANGS = ['es', 'pl', 'ru'];
const args = process.argv.slice(2);
const details = args.includes('--details');
const rootArg = args.indexOf('--root');
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = rootArg >= 0 ? resolve(args[rootArg + 1]) : join(HERE, '..', 'packages', 'i18n', 'locales');

/** Nested objects and lists become dotted keys (how.steps.0.t); strings only, as t() reads them. */
function flatten(obj, prefix = '', out = {}) {
    for (const [k, v] of Object.entries(obj ?? {})) {
        const key = prefix ? `${prefix}.${k}` : k;
        if (typeof v === 'string') out[key] = v;
        else if (v && typeof v === 'object') flatten(v, key, out);
    }
    return out;
}

/** Addresses, anchors, licences and code words of the site: the same in every language (the rule of i18n-check.mjs). */
const technical = (k) => /(^|\.)(href|src|level|id)$/.test(k) || /\.license$/.test(k);

const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

function read(path) {
    return existsSync(path) ? flatten(JSON.parse(readFileSync(path, 'utf8'))) : undefined;
}

/** Every directory that holds an en.json: fly, fly/<ns>, site. */
function sets() {
    const dirs = [];
    const fly = join(ROOT, 'fly');
    if (existsSync(join(fly, 'en.json'))) dirs.push(fly);
    if (existsSync(fly)) {
        for (const ns of readdirSync(fly).sort()) {
            const d = join(fly, ns);
            if (statSync(d).isDirectory() && existsSync(join(d, 'en.json'))) dirs.push(d);
        }
    }
    const site = join(ROOT, 'site');
    if (existsSync(join(site, 'en.json'))) dirs.push(site);
    return dirs;
}

const totals = Object.fromEntries(LANGS.map((l) => [l, { missing: 0, same: 0, placeholders: 0 }]));
const lines = [];
let enKeys = 0;
for (const dir of sets()) {
    const name = relative(ROOT, dir);
    const en = read(join(dir, 'en.json'));
    enKeys += Object.keys(en).length;
    for (const l of LANGS) {
        const d = read(join(dir, `${l}.json`));
        for (const [k, s] of Object.entries(en)) {
            let what;
            if (d === undefined || !(k in d)) { totals[l].missing++; what = 'missing'; }
            else if (placeholders(s) !== placeholders(d[k])) { totals[l].placeholders++; what = `placeholders {${placeholders(s)}} vs {${placeholders(d[k])}}`; }
            else if (d[k] === s && /[A-Za-z]{3}/.test(s) && !(name === 'site' && technical(k))) { totals[l].same++; what = 'same as English'; }
            if (what && details) lines.push(`${name}/${l}.json  ${k}: ${what}`);
        }
    }
}

console.log(`Translation report for ${relative(process.cwd(), ROOT) || '.'} (${enKeys} English keys)\n`);
console.log('| Language | Missing | Same as English (suspect) | Placeholder mismatch |');
console.log('|---|---:|---:|---:|');
for (const l of LANGS) console.log(`| ${l} | ${totals[l].missing} | ${totals[l].same} | ${totals[l].placeholders} |`);
if (details) console.log(`\n${lines.join('\n') || 'Nothing to report.'}`);
else console.log('\nRun with --details for every key.');
