// A DJI controller that exists only as a program: a USB/IP server (protocol 1.1.1, Node's standard library) whose devices a
// Windows machine with a USB/IP client attaches as real USB devices, with real drivers. For the rehearsal on GitHub's
// machines (run.mjs). It never touches a real device.
//
// Kinds:
//   rc2    2CA3:1021, "KATMAI-IDP _SN:TEST": interface 0 FF.43.01 (the stick channel), 1 06.01.01 (files over MTP),
//          2 FF.42.01 with a Microsoft OS descriptor "WINUSB", as measured on the owner's RC 2 (docs/wip/rc2.md)
//   c5     2CA3:1020, "C5": two FF.43.01 and two serial ports (the second kind seen in the users' reports)
//   goggles 2CA3:0020 with an FF.43.01: a device the setup program must never touch
// The stick channel answers the DUML stick request as the recorded controller did (same layout, the request's sequence
// echoed) and sends the two frames a second it sends unasked, byte for byte from the recording.
//
// By hand: node virtual-controller.mjs [rc2|c5|goggles] [port]   then on Windows: usbip attach -r 127.0.0.1 -b 1-1

import { createServer } from 'node:net';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const FIXTURES = new URL('../../../packages/input/test/fixtures/dji-rc2/', import.meta.url);

// ---- DUML, as packages/input/src/dji-duml.ts ---------------------------------------------------------------------------

const table = (poly) => {
    const t = new Uint16Array(256);
    for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ poly : c >>> 1;
        t[i] = c;
    }
    return t;
};
const T8 = table(0x8c), T16 = table(0x8408);
const crc8 = (b, n) => { let c = 0x77; for (let i = 0; i < n; i++) c = T8[(b[i] ^ c) & 0xff]; return c; };
const crc16 = (b, n) => { let c = 0x3692; for (let i = 0; i < n; i++) c = (c >>> 8) ^ T16[(b[i] ^ c) & 0xff]; return c & 0xffff; };

/** The sequence number of a stick request with right checksums, or null for anything else. */
export function stickRequestSeq(b) {
    if (b.length !== 13 || b[0] !== 0x55 || crc8(b, 3) !== b[3] || crc16(b, 11) !== b.readUInt16LE(11)) return null;
    if (b[4] !== 0x0a || b[5] !== 0x06 || b[8] !== 0x40 || b[9] !== 0x06 || b[10] !== 0x01) return null;
    return b.readUInt16LE(6);
}

export function stickReply(seq, values) {
    const b = Buffer.alloc(32);
    b[0] = 0x55;
    b.writeUInt16LE(32 | (1 << 10), 1);
    b[3] = crc8(b, 3);
    b[4] = 0x06; b[5] = 0x0a;
    b.writeUInt16LE(seq, 6);
    b[8] = 0x80; b[9] = 0x06; b[10] = 0x01;
    for (let i = 0; i < 6; i++) { b.writeUInt16LE(values[i], 12 + i * 3); b[14 + i * 3] = i + 1; }
    b.writeUInt16LE(crc16(b, 30), 30);
    return b;
}

// ---- descriptors --------------------------------------------------------------------------------------------------------

const iface = (n, cls, sub, proto, endpoints, name = 0) => Buffer.concat([Buffer.from([9, 4, n, 0, endpoints.length, cls, sub, proto, name]),
    ...endpoints.map(([addr, type, size, interval = 0]) => Buffer.from([7, 5, addr, type, size & 0xff, size >> 8, interval]))]);
const association = (first, count, cls, sub, proto) => Buffer.from([8, 11, first, count, cls, sub, proto, 0]);
const BULK = 2, INTERRUPT = 3;
/** a CDC serial port: control interface with its class descriptors, data interface */
const serialPort = (n, ctl, out, inn) => Buffer.concat([association(n, 2, 2, 2, 1), Buffer.from([9, 4, n, 0, 1, 2, 2, 1, 0]),
    Buffer.from([5, 0x24, 0, 0x10, 1, 5, 0x24, 1, 0, n + 1, 4, 0x24, 2, 2, 5, 0x24, 6, n, n + 1]), Buffer.from([7, 5, ctl, INTERRUPT, 16, 0, 9]),
    iface(n + 1, 0x0a, 0, 0, [[out, BULK, 512], [inn, BULK, 512]])]);

const KINDS = {
    rc2: {
        product: 0x1021, name: 'KATMAI-IDP _SN:TEST', cls: [0, 0, 0], winusb: [2], sticks: [{ out: 0x01, in: 0x81 }],
        parts: () => [iface(0, 0xff, 0x43, 0x01, [[0x01, BULK, 512], [0x81, BULK, 512]]), iface(1, 0x06, 0x01, 0x01, [[0x02, BULK, 512], [0x82, BULK, 512], [0x83, INTERRUPT, 28, 6]]),
            iface(2, 0xff, 0x42, 0x01, [[0x03, BULK, 512], [0x84, BULK, 512]])],
        count: 3
    },
    c5: {
        product: 0x1020, name: 'C5', cls: [0xef, 2, 1], winusb: [], sticks: [{ out: 0x01, in: 0x81 }, { out: 0x02, in: 0x82 }],
        parts: () => [iface(0, 0xff, 0x43, 0x01, [[0x01, BULK, 512], [0x81, BULK, 512]]), iface(1, 0xff, 0x43, 0x01, [[0x02, BULK, 512], [0x82, BULK, 512]]),
            serialPort(2, 0x83, 0x03, 0x84), serialPort(4, 0x85, 0x04, 0x86)],
        count: 6
    },
    goggles: {
        product: 0x0020, name: 'Goggles3-TEST', cls: [0, 0, 0], winusb: [], sticks: [{ out: 0x01, in: 0x81 }],
        parts: () => [iface(0, 0xff, 0x43, 0x01, [[0x01, BULK, 512], [0x81, BULK, 512]]), iface(1, 0xff, 0x42, 0x01, [[0x02, BULK, 512], [0x82, BULK, 512]])],
        count: 2
    }
};
const MS_VENDOR = 0x20;

export class VirtualController {
    /** serial null: a device without a serial number (Windows then ties its settings to the socket) */
    constructor({ kind = 'rc2', serial = 'TESTSERIAL0001' } = {}) {
        this.kind = kind;
        this.k = KINDS[kind];
        this.serial = serial;
        const body = Buffer.concat(this.k.parts());
        this.config = Buffer.concat([Buffer.from([9, 2, (9 + body.length) & 0xff, (9 + body.length) >> 8, this.k.count, 1, 0, 0xc0, 0xfa]), body]);
        this.device = Buffer.from([18, 1, 0, 2, ...this.k.cls, 64, 0xa3, 0x2c, this.k.product & 0xff, this.k.product >> 8, 0x04, 0x05, 1, 2, serial ? 3 : 0, 1]);
        /** false: the controller is on USB but its sticks do not answer (its screen has not started) */
        this.awake = true;
        this.position = null;
        this.tape = null;
        this.startedAt = Date.now();
        /** requests and replies on the stick channel; what else was sent to it (must stay 0) */
        this.stats = { requests: 0, replies: 0, otherWrites: 0, transfers: 0 };
        this.reset();
        const rec = JSON.parse(readFileSync(new URL('frames-rest.json', FIXTURES), 'utf8')).frames;
        this.unasked = [0x81, 0x82].map((id) => Buffer.from(rec.find((f) => f.set === 0 && f.id === id).hex, 'hex'));
    }

    reset() {
        this.queues = new Map(); // endpoint in -> frames that wait for a read
        this.reads = new Map(); // endpoint in -> reads that wait for a frame
    }

    /** Holds the sticks at these raw values (roll, pitch, throttle, yaw, left dial, right dial; centre 1024, 364..1684). */
    hold(values) { this.position = values; }

    /** Plays the owner's recorded flight (real time, over and over). */
    play() {
        this.tape ??= readFileSync(new URL('owner-session-2026-11-13.jsonl', FIXTURES), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
        this.position = null;
        this.startedAt = Date.now();
    }

    sticks() {
        if (this.position) return this.position;
        if (!this.tape) return [1024, 1024, 1024, 1024, 1024, 1024];
        const end = this.tape[this.tape.length - 1].t + 1, t = (Date.now() - this.startedAt) % end;
        let lo = 0, hi = this.tape.length - 1;
        while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.tape[m].t <= t) lo = m; else hi = m - 1; }
        return this.tape[lo].v;
    }

    /** A control transfer: {data} for an answer, {stall: true} for a refusal. */
    control(setup, out) {
        const type = setup[0], req = setup[1], value = setup.readUInt16LE(2), index = setup.readUInt16LE(4), length = setup.readUInt16LE(6);
        const send = (b) => ({ data: b.subarray(0, Math.min(length, b.length)) });
        if ((type & 0x60) === 0) {
            if (req === 6) { // GET_DESCRIPTOR
                const what = value >> 8, n = value & 0xff;
                if (what === 1) return send(this.device);
                if (what === 2) return send(this.config);
                if (what === 3) {
                    if (n === 0) return send(Buffer.from([4, 3, 9, 4]));
                    if (n === 0xee) return this.k.winusb.length ? send(Buffer.concat([Buffer.from([18, 3]), Buffer.from('MSFT100', 'utf16le'), Buffer.from([MS_VENDOR, 0])])) : { stall: true };
                    const s = [null, 'DJI', this.k.name, this.serial][n];
                    if (!s) return { stall: true };
                    const b = Buffer.from(s, 'utf16le');
                    return send(Buffer.concat([Buffer.from([2 + b.length, 3]), b]));
                }
                if (what === 6) return send(Buffer.from([10, 6, 0, 2, ...this.k.cls, 64, 1, 0]));
                return { stall: true };
            }
            if (req === 0) return send(Buffer.from([type === 0x80 ? 1 : 0, 0])); // GET_STATUS
            if (req === 8) return send(Buffer.from([1])); // GET_CONFIGURATION
            if (req === 10) return send(Buffer.from([0])); // GET_INTERFACE
            if ([1, 3, 5, 9, 11].includes(req)) return { data: Buffer.alloc(0) }; // features, address, configuration, interface
            return { stall: true };
        }
        if ((type & 0x60) === 0x40 && req === MS_VENDOR && this.k.winusb.length) {
            if (index === 4) { // extended compatible id: interface 2 is WINUSB
                const b = Buffer.alloc(16 + 24 * this.k.winusb.length);
                b.writeUInt32LE(b.length, 0); b.writeUInt16LE(0x100, 4); b.writeUInt16LE(4, 6); b[8] = this.k.winusb.length;
                this.k.winusb.forEach((n, i) => { const o = 16 + 24 * i; b[o] = n; b[o + 1] = 1; b.write('WINUSB', o + 2, 'latin1'); });
                return send(b);
            }
            if (index === 5) { // extended properties: the interface id Android's ADB uses
                const name = Buffer.from('DeviceInterfaceGUIDs\0', 'utf16le'), v = Buffer.from('{F72FE0D4-CBCB-407D-8814-9ED673D0DD6B}\0\0', 'utf16le');
                const b = Buffer.alloc(10 + 14 + name.length + v.length);
                b.writeUInt32LE(b.length, 0); b.writeUInt16LE(0x100, 4); b.writeUInt16LE(5, 6); b.writeUInt16LE(1, 8);
                b.writeUInt32LE(b.length - 10, 10); b.writeUInt32LE(7, 14); b.writeUInt16LE(name.length, 18); name.copy(b, 20);
                b.writeUInt32LE(v.length, 20 + name.length); v.copy(b, 24 + name.length);
                return send(b);
            }
            return { stall: true };
        }
        if ((type & 0x60) === 0x20 && this.kind === 'c5') { // the serial ports' settings
            if (req === 0x21) return send(Buffer.from([0x00, 0xc2, 0x01, 0x00, 0, 0, 8]));
            if (req === 0x20 || req === 0x22) return { data: Buffer.alloc(0) };
        }
        void out;
        return { stall: true };
    }

    /** Bytes written to an endpoint. Returns false when the endpoint refuses them. */
    write(ep, bytes) {
        const ch = this.k.sticks.find((s) => s.out === ep);
        if (!ch) return false;
        const seq = stickRequestSeq(bytes);
        if (seq === null) { this.stats.otherWrites++; return true; }
        this.stats.requests++;
        if (!this.awake) return true;
        this.stats.replies++;
        this.push(ch.in, stickReply(seq, this.sticks()));
        return true;
    }

    push(ep, frame) {
        const waiting = this.reads.get(ep);
        if (waiting?.length) { waiting.shift().done(frame); return; }
        const q = this.queues.get(ep) ?? this.queues.set(ep, []).get(ep);
        q.push(frame);
        if (q.length > 16) q.shift(); // nobody reads: old frames are lost
    }

    /** A read on an endpoint; done(bytes) once there are some. null: the endpoint refuses reads. */
    read(ep, seqnum, done) {
        const q = this.queues.get(ep);
        if (q?.length) { done(q.shift()); return; }
        const list = this.reads.get(ep) ?? this.reads.set(ep, []).get(ep);
        list.push({ seqnum, done });
    }

    cancel(seqnum) {
        for (const list of this.reads.values()) {
            const i = list.findIndex((r) => r.seqnum === seqnum);
            if (i >= 0) { list.splice(i, 1); return true; }
        }
        return false;
    }

    tick() {
        if (this.awake) for (const ch of this.k.sticks) for (const f of this.unasked) this.push(ch.in, f);
    }
}

// ---- USB/IP ---------------------------------------------------------------------------------------------------------------

const VERSION = 0x0111, EPIPE = -32, ECONNRESET = -104;

export class UsbipServer {
    constructor({ log = () => {} } = {}) {
        this.log = log;
        /** busid -> {controller, socket, cable}; cable false: pulled, nobody can import it (the client tries again by itself) */
        this.ports = new Map();
        this.sockets = new Set();
        this.server = createServer((s) => this.serve(s));
        this.timer = setInterval(() => { for (const p of this.ports.values()) if (p.socket) p.controller.tick(); }, 1000);
        this.trace = false;
    }

    listen(port = 3240) { return new Promise((ok, no) => { this.server.once('error', no); this.server.listen(port, '127.0.0.1', ok); }); }

    close() {
        clearInterval(this.timer);
        for (const s of this.sockets) s.destroy();
        return new Promise((ok) => this.server.close(ok));
    }

    /** Makes a controller available under a bus id ("1-1"). */
    plug(busid, controller) { this.ports.set(busid, { controller, socket: null, cable: true }); return controller; }

    /** Pulls the cable: the connection is cut at once. */
    unplug(busid) { const p = this.ports.get(busid); if (p) { p.cable = false; p.socket?.destroy(); } }

    /** The cable is in again (true) or out (false) without cutting a connection. */
    cable(busid, on) { const p = this.ports.get(busid); if (p) p.cable = on; }

    attached(busid) { return !!this.ports.get(busid)?.socket; }

    describe(busid, c) {
        const b = Buffer.alloc(312), n = Number(busid.split('-')[1]);
        b.write(`/sys/devices/virtual/${busid}`, 0, 'latin1');
        b.write(busid, 256, 'latin1');
        b.writeUInt32BE(1, 288); b.writeUInt32BE(n + 1, 292); b.writeUInt32BE(3, 296); // bus, device, high speed
        b.writeUInt16BE(0x2ca3, 300); b.writeUInt16BE(c.k.product, 302); b.writeUInt16BE(0x0504, 304);
        b[306] = c.k.cls[0]; b[307] = c.k.cls[1]; b[308] = c.k.cls[2]; b[309] = 1; b[310] = 1; b[311] = c.k.count;
        return b;
    }

    serve(s) {
        this.sockets.add(s);
        s.setNoDelay(true);
        let buf = Buffer.alloc(0), port = null, busid = null;
        const head = (code, status) => { const b = Buffer.alloc(8); b.writeUInt16BE(VERSION, 0); b.writeUInt16BE(code, 2); b.writeUInt32BE(status, 4); return b; };
        const reply = (cmd, seqnum, status, data, received = 0) => {
            const b = Buffer.alloc(48);
            b.writeUInt32BE(cmd, 0); b.writeUInt32BE(seqnum, 4);
            b.writeInt32BE(status, 20);
            if (cmd === 3) b.writeUInt32BE(data ? data.length : received, 24);
            if (!s.destroyed) s.write(data?.length ? Buffer.concat([b, data]) : b);
        };
        const submit = (c, h, out) => {
            const seqnum = h.readUInt32BE(4), isIn = h.readUInt32BE(12) === 1, ep = h.readUInt32BE(16), length = h.readUInt32BE(24);
            c.stats.transfers++;
            if (ep === 0) {
                const r = c.control(h.subarray(40, 48), out);
                if (this.trace) this.log(`control ${h.subarray(40, 48).toString('hex')} -> ${r.stall ? 'stall' : r.data.length}`);
                if (r.stall) reply(3, seqnum, EPIPE);
                else if (isIn) reply(3, seqnum, 0, r.data);
                else reply(3, seqnum, 0, null, out.length);
                return;
            }
            if (isIn) { c.read(ep | 0x80, seqnum, (b) => reply(3, seqnum, 0, b.subarray(0, length))); return; }
            if (c.write(ep, out)) reply(3, seqnum, 0, null, out.length);
            else reply(3, seqnum, EPIPE);
        };
        const eat = (n) => { const b = buf.subarray(0, n); buf = buf.subarray(n); return b; };
        const step = () => {
            if (!port) {
                if (buf.length < 8) return false;
                const code = buf.readUInt16BE(2);
                if (code === 0x8005) {
                    eat(8);
                    const n = Buffer.alloc(4);
                    n.writeUInt32BE(this.ports.size, 0);
                    s.write(Buffer.concat([head(0x0005, 0), n, ...[...this.ports].flatMap(([id, p]) => [this.describe(id, p.controller), interfaceList(p.controller)])]));
                    return true;
                }
                if (code === 0x8003) {
                    if (buf.length < 40) return false;
                    const want = eat(40).subarray(8).toString('latin1').replace(/\0.*$/s, ''), p = this.ports.get(want);
                    if (!p || p.socket || !p.cable) { s.end(head(0x0003, 1)); return false; }
                    p.socket = s; p.controller.reset(); port = p; busid = want;
                    this.log(`${want} attached (${p.controller.kind})`);
                    s.write(Buffer.concat([head(0x0003, 0), this.describe(want, p.controller)]));
                    return true;
                }
                s.destroy();
                return false;
            }
            if (buf.length < 48) return false;
            const cmd = buf.readUInt32BE(0);
            if (cmd === 1) {
                const isOut = buf.readUInt32BE(12) === 0, extra = isOut ? buf.readUInt32BE(24) : 0;
                if (buf.length < 48 + extra) return false;
                const h = eat(48);
                submit(port.controller, h, eat(extra));
                return true;
            }
            if (cmd === 2) {
                const h = eat(48);
                reply(4, h.readUInt32BE(4), port.controller.cancel(h.readUInt32BE(20)) ? ECONNRESET : 0);
                return true;
            }
            this.log(`unknown command ${cmd}`);
            s.destroy();
            return false;
        };
        s.on('data', (d) => { buf = buf.length ? Buffer.concat([buf, d]) : d; while (step()); });
        const gone = () => {
            this.sockets.delete(s);
            if (port?.socket === s) { port.socket = null; port.controller.reset(); this.log(`${busid} detached`); }
        };
        s.on('close', gone);
        s.on('error', () => s.destroy());
    }
}

function interfaceList(c) {
    const out = [];
    for (let i = 9; i < c.config.length; i += c.config[i]) if (c.config[i + 1] === 4) out.push(Buffer.from([c.config[i + 5], c.config[i + 6], c.config[i + 7], 0]));
    return Buffer.concat(out);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const kind = process.argv[2] ?? 'rc2', port = Number(process.argv[3] ?? 3240);
    const s = new UsbipServer({ log: console.log });
    s.plug('1-1', new VirtualController({ kind })).play();
    await s.listen(port);
    console.log(`a virtual ${kind} waits on 127.0.0.1:${port} as 1-1 (${fileURLToPath(import.meta.url)})`);
}
