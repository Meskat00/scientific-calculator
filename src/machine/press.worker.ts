/**
 * Runs one key press off the page's main thread, so a long ∫, d/dx, Σ or
 * SOLVE shows a busy mark and AC can stop it.
 */
import type { KeyId } from '../keys/keys';
import { press } from './machine';
import { packState, unpackState, type Packed } from './transfer';

export interface PressJob { readonly id: number; readonly state: Packed; readonly key: KeyId }
export interface PressDone { readonly id: number; readonly state: Packed }

addEventListener('message', (e: MessageEvent<PressJob>) => {
  const done: PressDone = { id: e.data.id, state: packState(press(unpackState(e.data.state), e.data.key)) };
  postMessage(done);
});
