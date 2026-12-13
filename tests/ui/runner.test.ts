import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_STATE, press, type MachineState } from '../../src/machine/machine';
import { answerText, screenOf } from '../../src/machine/view';
import { packState, unpackState } from '../../src/machine/transfer';
import { BUSY_AFTER_MS, createRunner, type WorkerLike } from '../../src/ui/runner';
import type { PressJob } from '../../src/machine/press.worker';
import { renderScreen } from '../../src/lcd/render';
import { seq } from '../golden/seq';

/** A worker stand-in: jobs wait until the test answers them. */
class FakeWorker implements WorkerLike {
  jobs: PressJob[] = [];
  terminated = false;
  onmessage: WorkerLike['onmessage'] = null;
  onerror: WorkerLike['onerror'] = null;
  postMessage(job: PressJob): void {
    this.jobs.push(JSON.parse(JSON.stringify(job)) as PressJob);
  }
  terminate(): void {
    this.terminated = true;
  }
  answer(): void {
    const job = this.jobs.shift();
    if (!job) throw new Error('no job');
    const state = packState(press(unpackState(job.state), job.key));
    this.onmessage?.({ data: { id: job.id, state } } as MessageEvent);
  }
}

let state: MachineState;
let workers: FakeWorker[];

const fake = (): WorkerLike => {
  const w = new FakeWorker();
  workers.push(w);
  return w;
};
const setup = (factory: () => WorkerLike | null = fake) =>
  createRunner({ get: () => state, set: (s) => { state = s; }, changed: () => undefined, workerFactory: factory });

beforeEach(() => {
  vi.useFakeTimers();
  state = INITIAL_STATE;
  workers = [];
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the = key in the background', () => {
  it('works out = in the worker and applies keys typed meanwhile', () => {
    const r = setup();
    r.pressKeys(seq('1 + 2 = × 3'));
    expect(workers[0]?.jobs).toHaveLength(1);
    workers[0]?.answer();
    expect(r.busy()).toBe(false);
    r.pressKeys(['EQ']);
    workers[0]?.answer();
    expect(answerText(state)).toBe('9');
  });

  it('shows the busy mark after a while, ignores keys, and AC stops it', () => {
    const r = setup();
    r.pressKeys(seq('SHIFT X X RIGHT 1 RIGHT 100000'));
    const before = state;
    r.pressKeys(['EQ']);
    expect(r.busy()).toBe(false);
    vi.advanceTimersByTime(BUSY_AFTER_MS);
    expect(r.busy()).toBe(true);
    r.pressKeys(seq('5 +')); // ignored while busy
    r.pressKeys(['AC']);
    expect(r.busy()).toBe(false);
    expect(workers[0]?.terminated).toBe(true);
    expect(state).toEqual({ ...before, modifier: 'none' });
    // A late answer from the stopped worker is dropped.
    workers[0]?.answer();
    expect(state).toEqual({ ...before, modifier: 'none' });
    // The next = starts a fresh worker.
    r.pressKeys(['EQ']);
    workers[1]?.answer();
    expect(answerText(state)).toBe('5000050000');
  });

  it('draws the busy mark in the status bar', () => {
    const plain = renderScreen(screenOf(INITIAL_STATE));
    const busy = renderScreen(screenOf(INITIAL_STATE), { busy: 0 });
    expect(busy.hash()).not.toBe(plain.hash());
    expect(busy.get(151, 3)).toBe(1);
    expect(renderScreen(screenOf(INITIAL_STATE), { busy: 1 }).get(156, 3)).toBe(1);
  });

  it('runs every key at once where there is no worker', () => {
    const r = setup(() => null);
    r.pressKeys(seq('1 + 2 ='));
    expect(answerText(state)).toBe('3');
  });

  it('falls back to working here when the worker fails', () => {
    const r = setup();
    r.pressKeys(seq('2 × 3 = + 1'));
    workers[0]?.onerror?.(new Event('error'));
    r.pressKeys(['EQ']);
    expect(answerText(state)).toBe('7');
    expect(workers).toHaveLength(1);
  });
});
