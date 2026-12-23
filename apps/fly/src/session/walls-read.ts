// Lane c24-load: a scan's walls as bytes: read, counted, kept in Cache Storage and digested. No DOM and no page state, so
// the same code runs in the worker (walls-read-worker.ts) and, where a browser starts no worker, on the page.
import { sha256Hex } from '@gsfpv/sim-core';
import { fetchVoxelBytes, NoCollisionError } from '@gsfpv/collision';
import type { VoxelMetadata } from '@gsfpv/collision';
import { cachedFetch } from '@gsfpv/scenes';

/** How far the walls' .bin is. */
export interface WallsCount {
    /** decoded bytes read so far */
    got: number;
    /** decoded size: 4 bytes per node and leaf word (scene.voxel.json), 0 until the json is in */
    decoded: number;
    /** Content-Length: the compressed size on the wire, 0 where the server says none */
    netTotal: number;
    /** the response headers are in */
    sized: boolean;
    /** the server answered "not modified": this browser already has it */
    cached: boolean;
    /** the whole body is read (it is still to be stored and digested) */
    bodyDone: boolean;
    /** when the last byte came, on the clock a page and its worker share (performance.timeOrigin + performance.now()), 0 before the first */
    lastByte: number;
}

/** The walls' files, all in: what the flight builds its walls from. */
export interface RawWalls {
    metadata: VoxelMetadata;
    bin: Uint8Array;
    /** the digest of json + bin (the collision's identity in a replay) */
    sha256: string;
}

/** The digest of the two files, one after the other; WebCrypto where it exists (sha256Hex gives the same). */
async function digest(json: Uint8Array, bin: Uint8Array): Promise<string> {
    const both = new Uint8Array(json.length + bin.length);
    both.set(json, 0);
    both.set(bin, json.length);
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) return sha256Hex(both);
    return Array.from(new Uint8Array(await subtle.digest('SHA-256', both)), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Read the walls at `url` (scene.voxel.json; its .bin beside it); null: the scan has none there. `onCount` hears every step. */
export async function readWalls(url: string, onCount: (c: WallsCount) => void, signal?: AbortSignal | null): Promise<RawWalls | null> {
    const c: WallsCount = { got: 0, decoded: 0, netTotal: 0, sized: false, cached: false, bodyDone: false, lastByte: 0 };
    const say = (): void => onCount({ ...c });
    const net = async (u: string, init?: RequestInit): Promise<Response> => {
        const r = await fetch(u, signal ? { ...init, signal } : init);
        if (!u.endsWith('.voxel.bin')) return r;
        if (r.status === 304) {
            c.cached = true;
            c.sized = true;
            say();
            return r;
        }
        if (!r.ok || !r.body) return r;
        c.netTotal = Number(r.headers.get('content-length')) || 0;
        c.sized = true;
        say();
        const counted = r.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
            transform(chunk, ctl) {
                c.got += chunk.byteLength;
                c.lastByte = performance.timeOrigin + performance.now();
                say();
                ctl.enqueue(chunk);
            },
            flush() {
                c.bodyDone = true;
                say();
            }
        }));
        // the stream is already decoded: the compressed Content-Length would not describe it
        const headers = new Headers(r.headers);
        headers.delete('content-length');
        return new Response(counted, { status: r.status, statusText: r.statusText, headers });
    };
    // Cache Storage + ETag: a second visit gets "not modified" instead of 10 MB again
    const get = async (u: RequestInfo | URL): Promise<Response> => {
        const s = String(u);
        const r = await cachedFetch(s, net);
        if (s.endsWith('.voxel.json') && r.ok) {
            try {
                const m = (await r.clone().json()) as Partial<VoxelMetadata>;
                c.decoded = 4 * ((m.nodeCount ?? 0) + (m.leafDataCount ?? 0));
                say();
            } catch { /* fetchVoxelBytes reports a broken file */ }
        }
        return r;
    };
    try {
        const b = await fetchVoxelBytes(url, get);
        return { metadata: b.metadata, bin: b.binBytes, sha256: await digest(b.jsonBytes, b.binBytes) };
    } catch (e) {
        if (e instanceof NoCollisionError) return null;
        throw e;
    }
}
