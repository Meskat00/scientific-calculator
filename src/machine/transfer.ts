/**
 * Packs a machine state into plain JSON-safe data and back, so a key press
 * can run in a background worker (the busy state). Decimal numbers
 * travel as their exact text; everything else in the state is plain data.
 */
import { D } from '../engine/number';
import type { MachineState } from './machine';

/** Tag for a packed decimal number. */
const NUM = '$d';
/** Tag for a packed whole number held as a BigInt (Base-N). */
const BIG = '$n';

export type Packed = null | boolean | number | string | Packed[] | { [key: string]: Packed };

function isPlain(x: object): boolean {
  const proto: unknown = Object.getPrototypeOf(x);
  return proto === Object.prototype || proto === null;
}

function packValue(x: unknown): Packed {
  if (x === null || typeof x === 'boolean' || typeof x === 'string') return x;
  if (typeof x === 'number') {
    if (!Number.isFinite(x)) throw new TypeError('cannot pack a non-finite number');
    return x;
  }
  if (typeof x === 'bigint') return { [BIG]: x.toString() };
  if (x === undefined) throw new TypeError('cannot pack undefined');
  if (x instanceof D) return { [NUM]: x.isZero() && x.isNeg() ? '-0' : x.toString() };
  if (Array.isArray(x)) return x.map(packValue);
  if (typeof x === 'object' && isPlain(x)) {
    const out: { [key: string]: Packed } = {};
    for (const [k, v] of Object.entries(x)) {
      if (v !== undefined) out[k] = packValue(v);
    }
    return out;
  }
  throw new TypeError(`cannot pack ${Object.prototype.toString.call(x)}`);
}

function unpackValue(x: Packed): unknown {
  if (x === null || typeof x !== 'object') return x;
  if (Array.isArray(x)) return x.map(unpackValue);
  const keys = Object.keys(x);
  const num = x[NUM];
  if (keys.length === 1 && typeof num === 'string') return new D(num);
  const big = x[BIG];
  if (keys.length === 1 && typeof big === 'string') return BigInt(big);
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    const v = x[k];
    if (v !== undefined) out[k] = unpackValue(v);
  }
  return out;
}

export const packState = (s: MachineState): Packed => packValue(s);
export const unpackState = (p: Packed): MachineState => unpackValue(p) as MachineState;
