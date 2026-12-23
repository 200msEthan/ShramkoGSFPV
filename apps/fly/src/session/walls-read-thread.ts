// Lane c24-load: readWalls with the same answer, run in a worker (walls-read-worker.ts), so the walls arrive at the network's
// pace however long a drawn frame of the page takes. A browser that does not start the worker reads on the page, as before.
import { SceneError } from '@gsfpv/scenes';
import type { SceneErrorCode } from '@gsfpv/scenes';
import { readWalls } from './walls-read';
import type { RawWalls, WallsCount } from './walls-read';
import type { FromWallsReader, ToWallsReader } from './walls-read-worker';

/** what is used of a Worker (the tests give their own) */
export interface WallsReader {
    onmessage: ((ev: MessageEvent<FromWallsReader>) => void) | null;
    onerror: ((ev: ErrorEvent) => void) | null;
    postMessage(m: ToWallsReader): void;
    terminate(): void;
}

const startReader = (): WallsReader => new Worker(new URL('./walls-read-worker.ts', import.meta.url), { type: 'module' }) as unknown as WallsReader;

export function readWallsOffThread(url: string, onCount: (c: WallsCount) => void, signal?: AbortSignal | null, start: () => WallsReader = startReader): Promise<RawWalls | null> {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) return reject(signal.reason);
        let reader: WallsReader;
        try {
            reader = start();
        } catch {
            return void readWalls(url, onCount, signal).then(resolve, reject);
        }
        const end = (): void => {
            reader.onmessage = reader.onerror = null;
            reader.terminate(); // its download ends with it
            signal?.removeEventListener('abort', stop);
        };
        const stop = (): void => { end(); reject(signal!.reason); };
        signal?.addEventListener('abort', stop);
        reader.onmessage = (ev) => {
            const m = ev.data;
            if (m.t === 'count') {
                onCount(m.c);
                return reader.postMessage({ t: 'more' });
            }
            end();
            if (m.t === 'done') {
                if (m.last) onCount(m.last);
                return resolve(m.walls);
            }
            const e = m.code ? new SceneError(m.code as SceneErrorCode, m.message) : new Error(m.message);
            e.name = m.name;
            reject(e);
        };
        reader.onerror = (ev) => {
            // the worker's script did not load or could not start (readWalls's own failures come as 'error')
            ev.preventDefault();
            end();
            console.warn('walls are read on the page:', ev.message || 'worker error');
            readWalls(url, onCount, signal).then(resolve, reject);
        };
        reader.postMessage({ t: 'read', url });
    });
}
