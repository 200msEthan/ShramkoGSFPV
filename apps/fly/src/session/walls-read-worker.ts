// Lane c24-load: the worker that reads a scan's walls (walls-read.ts), one scan a worker; the page's side is
// walls-read-thread.ts. A page busy with long frames takes one message a frame, so a count waits here until the page asks for
// the next one ('more'): the finished walls never stand behind a queue of old counts.
import { readWalls } from './walls-read';
import type { RawWalls, WallsCount } from './walls-read';

export type ToWallsReader = { t: 'read'; url: string } | { t: 'more' };
export type FromWallsReader =
    | { t: 'count'; c: WallsCount }
    /** `last`: the count that still waited for 'more' (without it the card's total stayed behind: "ready, 50.2 / 53.4 MB") */
    | { t: 'done'; walls: RawWalls | null; last: WallsCount | null }
    /** `code`: a SceneError's (@gsfpv/scenes) */
    | { t: 'error'; name: string; message: string; code?: string };

const post = (m: FromWallsReader, move: Transferable[] = []): void => (self as unknown as { postMessage(m: FromWallsReader, move: Transferable[]): void }).postMessage(m, move);

let asked = true;
let kept: WallsCount | null = null;

self.onmessage = (ev: MessageEvent<ToWallsReader>) => {
    const m = ev.data;
    if (m.t === 'more') {
        asked = kept === null;
        if (kept) post({ t: 'count', c: kept });
        kept = null;
        return;
    }
    const count = (c: WallsCount): void => {
        if (!asked) { kept = c; return; }
        asked = false;
        post({ t: 'count', c });
    };
    readWalls(m.url, count).then(
        (walls) => {
            post({ t: 'done', walls, last: kept }, walls ? [walls.bin.buffer] : []);
            kept = null;
        },
        (e: unknown) => {
            const x = e as { name?: string; message?: string; code?: string } | null;
            post({ t: 'error', name: x?.name ?? 'Error', message: x?.message ?? String(e), ...(typeof x?.code === 'string' ? { code: x.code } : {}) });
        }
    );
};
