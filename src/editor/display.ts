/**
 * How the LCD writes each input token in LineI. Each token becomes one or
 * more display characters; the LCD font has a glyph for each character.
 * The negative sign is a short raised minus (⁻), distinct from − for minus.
 */
import { ENGINEER_SYMBOLS } from '../parser/tokens';
import { CONSTANTS, CONVERSIONS } from '../engine/consts';
import type { Settings } from '../machine/settings';

const TEXT: Readonly<Record<string, string>> = {
  dot: '.', add: '+', sub: '−', mul: '×', div: '÷', neg: '⁻', lparen: '(', rparen: ')', comma: ',', colon: ':',
  exp10: 'ᴇ', pi: 'π', e: 'e', ans: 'Ans', preans: 'PreAns',
  sin: 'sin(', cos: 'cos(', tan: 'tan(', asin: 'sin⁻¹(', acos: 'cos⁻¹(', atan: 'tan⁻¹(',
  sinh: 'sinh(', cosh: 'cosh(', tanh: 'tanh(', asinh: 'sinh⁻¹(', acosh: 'cosh⁻¹(', atanh: 'tanh⁻¹(',
  log: 'log(', logab: 'log(', ln: 'ln(', sqrt: '√(', cbrt: '∛(', abs: 'Abs(', pow10: '10^(', exp: 'e^(',
  power: '^(', xroot: 'ˣ√(', square: '²', cube: '³', inverse: '⁻¹', factorial: '!', npr: 'P', ncr: 'C',
  pol: 'Pol(', rec: 'Rec(', frac: '⌟', mixedfrac: '⌟',
  'angle.deg': '°', 'angle.rad': 'ʳ', 'angle.gra': 'ᵍ',
  percent: '%', dms: '°', rnd: 'Rnd(', ranint: 'RanInt#(', ran: 'Ran#', integral: '∫(', derivative: 'd/dx(', sum: 'Σ(',
  eqsign: '=', imag: 'i',
  // Milestone 8 apps.
  arg: 'Arg(', conjg: 'Conjg(', repart: 'ReP(', impart: 'ImP(', topolar: '▶r∠θ', torect: '▶a+bi', polar: '∠',
  and: ' and ', or: ' or ', xor: ' xor ', xnor: ' xnor ', not: 'Not(', bnneg: 'Neg(',
  'pfx.d': 'd', 'pfx.h': 'h', 'pfx.b': 'b', 'pfx.o': 'o',
  det: 'Det(', trn: 'Trn(', identity: 'Identity(', vangle: 'Angle(', unitv: 'UnitV(', vdot: '•',
  // Statistics (M9): value names, x̂/ŷ/▶t after a value, P( Q( R(.
  'stat.n': 'n', 'stat.sx': 'Σx', 'stat.sx2': 'Σx²', 'stat.sy': 'Σy', 'stat.sy2': 'Σy²', 'stat.sxy': 'Σxy',
  'stat.sx3': 'Σx³', 'stat.sx2y': 'Σx²y', 'stat.sx4': 'Σx⁴', 'stat.xbar': 'x\u0304', 'stat.varx': 'σ²x', 'stat.sdx': 'σx',
  'stat.svarx': 's²x', 'stat.ssdx': 'sx', 'stat.ybar': 'y\u0304', 'stat.vary': 'σ²y', 'stat.sdy': 'σy', 'stat.svary': 's²y',
  'stat.ssdy': 'sy', 'stat.minx': 'min(x)', 'stat.maxx': 'max(x)', 'stat.miny': 'min(y)', 'stat.maxy': 'max(y)',
  'stat.q1': 'Q₁', 'stat.med': 'Med', 'stat.q3': 'Q₃', 'stat.a': 'a', 'stat.b': 'b', 'stat.c': 'c', 'stat.r': 'r',
  // Spreadsheet (M10): range functions, absolute $, and a reference that fell off the grid.
  ssmin: 'Min(', ssmax: 'Max(', ssmean: 'Mean(', sssum: 'Sum(', dollar: '$', 'sheet.bad': '?',
  xhat: 'x\u0302', xhat1: 'x\u0302₁', xhat2: 'x\u0302₂', yhat: 'y\u0302', tnorm: '▶t', normp: 'P(', normq: 'Q(', normr: 'R(',
};

/** Display text of one token. With Decimal Mark Comma the comma shows as a semicolon (verify). */
export function tokenText(t: string, decimalMark: Settings['decimalMark'] = 'Dot'): string {
  if (t.startsWith('digit.')) return t.slice(6);
  if (t.startsWith('var.')) return t.slice(4);
  if (t.startsWith('hex.')) return t.slice(4);
  if (t.startsWith('mat.')) return `Mat${t.slice(4)}`;
  if (t.startsWith('vct.')) return `Vct${t.slice(4)}`;
  if (t.startsWith('chr.')) return t.slice(4); // literal characters, such as a result's →A
  if (t === 'dot') return decimalMark === 'Comma' ? ',' : '.';
  if (t === 'comma') return decimalMark === 'Comma' ? ';' : ',';
  const k = CONSTANTS.get(t);
  if (k) return k.symbol;
  const cv = CONVERSIONS.get(t);
  if (cv) return cv.label;
  const sym = ENGINEER_SYMBOLS[t];
  if (sym) return sym.symbol;
  return TEXT[t] ?? '?';
}

/** The characters of an input line, one string per character. */
export function lineChars(tokens: readonly string[], decimalMark: Settings['decimalMark'] = 'Dot'): string[] {
  return tokens.flatMap((t) => [...tokenText(t, decimalMark)]);
}

/** Character offset of each token boundary: offsets[i] is where token i starts. */
export function tokenOffsets(tokens: readonly string[], decimalMark: Settings['decimalMark'] = 'Dot'): number[] {
  const out = [0];
  let n = 0;
  for (const t of tokens) {
    n += [...tokenText(t, decimalMark)].length;
    out.push(n);
  }
  return out;
}
