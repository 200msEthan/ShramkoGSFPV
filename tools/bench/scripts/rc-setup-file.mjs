// The controller setup program behind the green button (docs/wip/rc2-setup.md): the address the page links to gives a file,
// and it is the one named in apps/fly/src/devices/rc-setup.ts, by size and SHA-256. A release of the page without the
// published program would be a button to a 404. Read only.
//   node tools/bench/scripts/rc-setup-file.mjs <out.json>
// Prints one line; exit 0 only when size and hash are right.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const src = readFileSync(new URL('../../../apps/fly/src/devices/rc-setup.ts', import.meta.url), 'utf8');
const one = (re, what) => { const m = re.exec(src); if (!m) { console.error(`rc-setup.ts: no ${what}`); process.exit(2); } return m[1]; };
const version = one(/const VERSION = '([\d.]+)'/, 'version');
const file = one(/const FILE = '([\w.]+)'/, 'file name');
const url = one(/url: `(https:[^`]+)`/, 'address').replace('${VERSION}', version).replace('${FILE}', file);
const bytes = Number(one(/^\s*bytes: (\d+)/m, 'size'));
const sha256 = one(/^\s*sha256: '([0-9a-f]*)'/m, 'SHA-256');

const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(60_000) }).catch((e) => ({ ok: false, status: String(e?.cause?.code ?? e?.name ?? e) }));
const body = r.ok ? Buffer.from(await r.arrayBuffer()) : Buffer.alloc(0);
const got = { status: r.status, bytes: body.length, sha256: createHash('sha256').update(body).digest('hex') };
const pass = r.ok === true && sha256.length === 64 && got.bytes === bytes && got.sha256 === sha256;
const note = { check: 'rc-setup-file', pass, url, want: { bytes, sha256 }, got };
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(note, null, 1));
console.log(JSON.stringify(note));
process.exit(pass ? 0 : 1);
