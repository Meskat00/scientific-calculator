/**
 * How the parser reads each input token. Tokens are key-function ids from
 * src/keys/keys.ts (for example "digit.5", "sin", "var.A"), the way the line
 * editor (milestone 3) will store them: one token per key, with "sin" meaning
 * the "sin(" a LineI press inserts. Functions reached through OPTN or menus
 * (hyperbolic, engineer symbols, angle marks) get ids here first.
 */

/** Tokens that build a number literal: digits, the decimal point and ×10ˣ. */
export const isDigit = (t: string | undefined): boolean => t !== undefined && /^digit\.\d$/.test(t);
export const isNumberToken = (t: string | undefined): boolean => isDigit(t) || t === 'dot' || t === 'exp10';

export interface PrefixFn {
  readonly min: number;
  readonly max: number;
  /** Milestone that evaluates it. */
  readonly milestone: number;
}

/** Prefix functions with an opening bracket, and their argument counts. */
export const PREFIX_FUNCS: Readonly<Record<string, PrefixFn>> = {
  sin: { min: 1, max: 1, milestone: 3 }, cos: { min: 1, max: 1, milestone: 3 }, tan: { min: 1, max: 1, milestone: 3 },
  asin: { min: 1, max: 1, milestone: 3 }, acos: { min: 1, max: 1, milestone: 3 }, atan: { min: 1, max: 1, milestone: 3 },
  sinh: { min: 1, max: 1, milestone: 3 }, cosh: { min: 1, max: 1, milestone: 3 }, tanh: { min: 1, max: 1, milestone: 3 },
  asinh: { min: 1, max: 1, milestone: 3 }, acosh: { min: 1, max: 1, milestone: 3 }, atanh: { min: 1, max: 1, milestone: 3 },
  // In LineI, log( takes an optional base: log(a,b) is log_a b.
  log: { min: 1, max: 2, milestone: 3 }, logab: { min: 1, max: 2, milestone: 3 }, ln: { min: 1, max: 1, milestone: 3 },
  sqrt: { min: 1, max: 1, milestone: 3 }, cbrt: { min: 1, max: 1, milestone: 3 }, abs: { min: 1, max: 1, milestone: 3 },
  pow10: { min: 1, max: 1, milestone: 3 }, exp: { min: 1, max: 1, milestone: 3 },
  pol: { min: 2, max: 2, milestone: 3 }, rec: { min: 2, max: 2, milestone: 3 },
  rnd: { min: 1, max: 1, milestone: 6 }, ranint: { min: 2, max: 2, milestone: 6 },
  integral: { min: 3, max: 4, milestone: 6 }, derivative: { min: 2, max: 3, milestone: 6 }, sum: { min: 3, max: 3, milestone: 6 },
  // Milestone 8 apps: Complex, Base-N, Matrix, Vector.
  arg: { min: 1, max: 1, milestone: 8 }, conjg: { min: 1, max: 1, milestone: 8 },
  repart: { min: 1, max: 1, milestone: 8 }, impart: { min: 1, max: 1, milestone: 8 },
  not: { min: 1, max: 1, milestone: 8 }, bnneg: { min: 1, max: 1, milestone: 8 },
  det: { min: 1, max: 1, milestone: 8 }, trn: { min: 1, max: 1, milestone: 8 }, identity: { min: 1, max: 1, milestone: 8 },
  vangle: { min: 2, max: 2, milestone: 8 }, unitv: { min: 1, max: 1, milestone: 8 },
  normp: { min: 1, max: 1, milestone: 9 }, normq: { min: 1, max: 1, milestone: 9 }, normr: { min: 1, max: 1, milestone: 9 },
};

/** Engineer symbols (OPTN) and the power of ten each stands for. */
export const ENGINEER_SYMBOLS: Readonly<Record<string, { readonly symbol: string; readonly exponent: number }>> = {
  'sym.f': { symbol: 'f', exponent: -15 }, 'sym.p': { symbol: 'p', exponent: -12 },
  'sym.n': { symbol: 'n', exponent: -9 }, 'sym.u': { symbol: 'μ', exponent: -6 },
  'sym.m': { symbol: 'm', exponent: -3 }, 'sym.k': { symbol: 'k', exponent: 3 },
  'sym.M': { symbol: 'M', exponent: 6 }, 'sym.G': { symbol: 'G', exponent: 9 },
  'sym.T': { symbol: 'T', exponent: 12 }, 'sym.P': { symbol: 'P', exponent: 15 },
  'sym.E': { symbol: 'E', exponent: 18 },
};

/** Postfix functions (priority 3), with the milestone that evaluates each. */
export const POSTFIX: Readonly<Record<string, number>> = {
  square: 2, cube: 2, inverse: 2,
  factorial: 3, 'angle.deg': 3, 'angle.rad': 3, 'angle.gra': 3,
  percent: 6, dms: 6, topolar: 8, torect: 8, xhat: 9, xhat1: 9, xhat2: 9, yhat: 9, tnorm: 9,
  ...Object.fromEntries(Object.keys(ENGINEER_SYMBOLS).map((k) => [k, 2])),
};

/** Powers and roots: postfix priority, followed by a bracketed operand. */
export const BRACKET_POSTFIX: Readonly<Record<string, number>> = { power: 3, xroot: 3 };

/** Operands with no arguments. */
export const ATOMS: Readonly<Record<string, number>> = { pi: 2, e: 2, ans: 2, preans: 3, ran: 6, imag: 8 };

/** Deepest nesting of brackets and bracketed functions before Stack ERROR. */
export const MAX_NESTING = 24;
export const isAtom = (t: string | undefined): boolean =>
  t !== undefined && (t in ATOMS || /^(var|const|mat|vct|lit|stat)\./.test(t));
/** CONV commands (priority 6): conv.in, conv.inr, …, applied to the value on their left. */
export const isConversion = (t: string | undefined): boolean => t !== undefined && t.startsWith('conv.');

/** The milestone whose functions the evaluator now covers. */
export const IMPLEMENTED_MILESTONE = 9;

/** Binary operators by priority level (higher binds looser). */
export const BINARY_LEVELS: Readonly<Record<string, number>> = {
  npr: 8, ncr: 8, polar: 8,
  vdot: 9,
  mul: 10, div: 10,
  add: 11, sub: 11,
  and: 12,
  or: 13, xor: 13, xnor: 13,
};
/** Milestone that evaluates each binary operator. */
export const BINARY_MILESTONE: Readonly<Record<string, number>> = {
  add: 2, sub: 2, mul: 2, div: 2, implied: 2, npr: 3, ncr: 3, and: 8, or: 8, xor: 8, xnor: 8, polar: 8, vdot: 8, ...BRACKET_POSTFIX,
};

/** Tokens that can start an operand, and so start an implied multiplication. */
export const startsOperand = (t: string | undefined): boolean =>
  t !== undefined && (isNumberToken(t) || isAtom(t) || t === 'lparen' || t in PREFIX_FUNCS || t === 'neg');
