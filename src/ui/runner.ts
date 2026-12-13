/**
 * Applies key presses to the machine. The = key runs in a background worker
 * when one is available: if it takes a while the LCD shows a busy mark,
 * further keys are ignored, and AC stops the calculation and returns to the
 * input as it was. Without a worker every key runs at once.
 */
import type { KeyId } from '../keys/keys';
import { press, type MachineState } from '../machine/machine';
import { packState, unpackState } from '../machine/transfer';
import type { PressDone, PressJob } from '../machine/press.worker';

/** The part of a Worker the runner uses, so tests can supply a stand-in. */
export interface WorkerLike {
  postMessage(job: PressJob): void;
  terminate(): void;
  onmessage: ((e: MessageEvent<PressDone>) => void) | null;
  onerror: ((e: Event) => void) | null;
}
export type WorkerFactory = () => WorkerLike | null;

/** After this long without an answer the busy mark shows and keys other than AC are ignored. */
export const BUSY_AFTER_MS = 100;

export interface RunnerHooks {
  readonly get: () => MachineState;
  readonly set: (s: MachineState) => void;
  /** Called after keys were applied, or the busy state changed. */
  readonly changed: () => void;
  readonly workerFactory: WorkerFactory;
}

interface Job {
  readonly id: number;
  readonly before: MachineState;
  readonly timer: ReturnType<typeof setTimeout>;
  shown: boolean;
}

export interface Runner {
  readonly pressKeys: (keys: readonly KeyId[]) => void;
  /** True while a calculation runs and the busy mark shows. */
  readonly busy: () => boolean;
}

export function createRunner(h: RunnerHooks): Runner {
  let worker: WorkerLike | null = null;
  let broken = false;
  let job: Job | null = null;
  let nextId = 1;
  // Keys typed while = is still being worked out, before the busy mark shows.
  let queue: KeyId[] = [];

  const ensureWorker = (): WorkerLike | null => {
    if (broken) return null;
    if (worker) return worker;
    try {
      worker = h.workerFactory();
    } catch {
      worker = null;
    }
    if (!worker) {
      broken = true;
      return null;
    }
    worker.onmessage = (e) => finish(e.data);
    worker.onerror = () => fail();
    return worker;
  };

  const stopWorker = (): void => {
    worker?.terminate();
    worker = null;
  };

  const clear = (): Job | null => {
    const j = job;
    if (j) clearTimeout(j.timer);
    job = null;
    return j;
  };

  const finish = (done: PressDone): void => {
    if (!job || done.id !== job.id) return; // a cancelled job's late answer
    clear();
    h.set(unpackState(done.state));
    const rest = queue;
    queue = [];
    if (rest.length) pressKeys(rest);
    else h.changed();
  };

  // The worker could not run: work the key out here instead, once and for all.
  const fail = (): void => {
    const j = clear();
    stopWorker();
    broken = true;
    if (!j) return;
    h.set(press(j.before, 'EQ'));
    const rest = queue;
    queue = [];
    pressKeys(rest);
  };

  const cancel = (): void => {
    const j = clear();
    stopWorker(); // a fresh worker starts with the next =
    queue = [];
    if (j) h.set({ ...j.before, modifier: 'none' });
    h.changed();
  };

  const start = (s: MachineState): boolean => {
    const w = ensureWorker();
    if (!w) return false;
    let packed;
    try {
      packed = packState(s);
    } catch {
      return false;
    }
    const id = nextId++;
    const timer = setTimeout(() => {
      if (job?.id !== id) return;
      job.shown = true;
      h.changed();
    }, BUSY_AFTER_MS);
    job = { id, before: s, timer, shown: false };
    w.postMessage({ id, state: packed, key: 'EQ' });
    return true;
  };

  function pressKeys(keys: readonly KeyId[]): void {
    let changed = false;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k === undefined) continue;
      if (job) {
        if (k === 'AC') {
          cancel();
          return;
        }
        if (!job.shown) queue.push(k); // keys are ignored while it calculates
        continue;
      }
      const s = h.get();
      if (k === 'EQ' && s.power === 'on' && start(s)) {
        queue.push(...keys.slice(i + 1));
        if (changed) h.changed();
        return;
      }
      h.set(press(s, k));
      changed = true;
    }
    if (changed) h.changed();
  }

  return { pressKeys, busy: () => job?.shown ?? false };
}

/** The browser's worker, or null where there is none (tests, very old browsers). */
export const browserWorker: WorkerFactory = () => {
  if (typeof Worker === 'undefined') return null;
  return new Worker(new URL('../machine/press.worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike;
};
