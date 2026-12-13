/**
 * What the QR viewer page shows for a payload: headings, text lines, tables
 * and plots. Pure, so tests can check it; src/ui/viewer.ts draws it.
 *
 * A payload arrives in a link anyone can write, so everything here is
 * checked: unknown fields are ignored, lists are cut to the calculator's own
 * sizes, and nothing from the payload is ever run as code or markup.
 */
import { D, ZERO, type Num } from '../engine/number';
import { fromText } from '../parser/text';
import { lineChars } from '../editor/display';
import { formatNumber } from '../format/number';
import { DEFAULT_SETTINGS, type AngleUnit, type Settings } from '../machine/settings';
import { EMPTY_MEMORY, type Memory } from '../apps/calculate/memory';
import { evalReal } from '../apps/calculate/calculate';
import { STAT_TYPES, isPaired, regression, statValue, yHat, type StatData, type StatName, type StatType } from '../engine/stats';
import { DISTS, binomialPd, distDef, distValue, normalPd, poissonPd, type DistType } from '../engine/dist';
import { coefShape, equationSolutions, inequalityLines, ratioSolution, solutionText, valueText } from '../apps/solvers';
import { polyRoots, type Relation } from '../engine/polynomial';
import { SHEET_COLS, SHEET_ROW_COUNT } from '../apps/spreadsheet';
import { APPS } from '../apps/apps';
import { APP_OF_CODE, type QrPayload } from './payload';
import { plotSvg, sample, type PlotSpec, type Pt } from './plot';

export type Section =
  | { readonly kind: 'text'; readonly heading: string; readonly lines: readonly string[] }
  | { readonly kind: 'table'; readonly heading: string; readonly head: readonly string[]; readonly rows: readonly (readonly string[])[] }
  | { readonly kind: 'plot'; readonly heading: string; readonly svg: string; readonly alt: string };

export interface ViewerModel {
  readonly title: string;
  readonly sections: readonly Section[];
}

// ── Reading the payload safely ──────────────────────────────────────────────

const str = (v: unknown, max = 400): string | null => (typeof v === 'string' && v.length <= max ? v : null);

function num(v: unknown): Num | null {
  const t = str(v, 60);
  if (t === null || !/^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t)) return null;
  const x = new D(t);
  return x.isFinite() ? x : null;
}

function nums(v: unknown, max: number): Num[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, max).map(num).filter((x): x is Num => x !== null);
}

function tokensOf(v: unknown): string[] | null {
  const t = str(v);
  if (t === null) return null;
  try {
    const tokens = fromText(t);
    return tokens.every((k) => /^[A-Za-z0-9.@#_-]{1,24}$/.test(k)) ? tokens : null;
  } catch {
    return null;
  }
}

const ANGLES: Readonly<Record<string, AngleUnit>> = { D: 'Deg', R: 'Rad', G: 'Gra' };
const settingsOf = (p: QrPayload): Settings => ({ ...DEFAULT_SETTINGS, inputOutput: 'LineI/LineO', angleUnit: ANGLES[String(p.u)] ?? 'Deg' });

const show = (x: Num): string => formatNumber(x, DEFAULT_SETTINGS);
const exprText = (tokens: readonly string[]): string => lineChars(tokens).join('');

/** Tokens whose plots would be slow or meaningless (integrals, sums, random numbers, several statements). */
const NO_PLOT = new Set(['integral', 'derivative', 'sum', 'ran', 'ranint', 'colon']);

/** f(x) as a plain number function for plotting, or null where it fails. */
function fnOf(tokens: readonly string[], settings: Settings, mem: Memory = EMPTY_MEMORY): (x: number) => number | null {
  return (x) => {
    try {
      const v = evalReal(tokens, mem, settings, { x: new D(x) }).value;
      return v.isFinite() ? v.toNumber() : null;
    } catch {
      return null;
    }
  };
}

const plotOf = (heading: string, spec: PlotSpec, alt: string): Section => ({ kind: 'plot', heading, svg: plotSvg(spec), alt });

// ── One builder per app ──────────────────────────────────────────────────

function calcSections(p: QrPayload): Section[] {
  const out: Section[] = [];
  const tokens = tokensOf(p.e);
  const result = str(p.r);
  const lines = [tokens ? exprText(tokens) : '', ...(result ? result.split('\n').map((r) => `= ${r}`) : [])].filter(Boolean);
  if (lines.length) out.push({ kind: 'text', heading: 'Calculation', lines });
  const settings = settingsOf(p);
  if (tokens && tokens.includes('var.x') && !tokens.some((t) => NO_PLOT.has(t))) {
    const eq = tokens.indexOf('eqsign');
    const sides = eq < 0 ? [tokens] : [tokens.slice(0, eq), tokens.slice(eq + 1)];
    const curves = sides.map((side) => ({ label: `y = ${exprText(side)}`, points: sample(fnOf(side, settings), -10, 10) }));
    out.push(plotOf('Graph', { curves, xRange: [-10, 10] }, `Graph of ${curves.map((c) => c.label).join(' and ')} for x from −10 to 10`));
  }
  for (const [field, prefix] of [['m', 'Mat'], ['v', 'Vct']] as const) {
    const group = p[field];
    if (!group || typeof group !== 'object') continue;
    for (const name of ['A', 'B', 'C', 'D', 'Ans']) {
      const value: unknown = (group as Record<string, unknown>)[name];
      if (!Array.isArray(value)) continue;
      const rows = (field === 'v' ? [value] : value).slice(0, 4).map((r: unknown) => nums(r, 4).map(show));
      if (rows.length && rows[0]?.length) out.push({ kind: 'table', heading: `${prefix}${name}`, head: [], rows });
    }
  }
  return out;
}

const STAT_LABEL: Readonly<Partial<Record<StatName, string>>> = { n: 'n', xbar: 'x̄', sdx: 'σx', ssdx: 'sx', minx: 'min(x)', med: 'Med', maxx: 'max(x)', ybar: 'ȳ', a: 'a', b: 'b', c: 'c', r: 'r' };

function statSections(p: QrPayload): Section[] {
  const type = (STAT_TYPES.find((t) => t.id === p.t)?.id ?? 'single') as StatType;
  const paired = isPaired(type);
  const x = nums(p.x, 160);
  const y = paired ? nums(p.y, 80) : [];
  const freq = Array.isArray(p.f);
  const rowsN = paired ? Math.min(x.length, y.length) : x.length;
  const f = freq ? nums(p.f, rowsN) : [];
  const d: StatData = { type, x: x.slice(0, rowsN), y: y.slice(0, rowsN), f: freq ? Array.from({ length: rowsN }, (_, i) => f[i] ?? new D(1)) : [] };
  const label = STAT_TYPES.find((t) => t.id === type)?.label ?? '1-Variable';
  const head = ['', 'x', ...(paired ? ['y'] : []), ...(freq ? ['Freq'] : [])];
  const rows = Array.from({ length: rowsN }, (_, i) => [String(i + 1), show(d.x[i] ?? ZERO), ...(paired ? [show(d.y[i] ?? ZERO)] : []), ...(freq ? [show(d.f[i] ?? ZERO)] : [])]);
  const out: Section[] = [{ kind: 'table', heading: `Statistics: ${label}`, head, rows }];
  const value = (n: StatName): string | null => {
    try {
      return `${STAT_LABEL[n] ?? n} = ${show(statValue(d, freq, n))}`;
    } catch {
      return null;
    }
  };
  const names: StatName[] = paired ? ['n', 'xbar', 'ybar', 'a', 'b', ...(type === 'quad' ? ['c' as const] : ['r' as const])] : ['n', 'xbar', 'sdx', 'ssdx', 'minx', 'med', 'maxx'];
  const results = names.map(value).filter((l): l is string => l !== null);
  if (results.length) out.push({ kind: 'text', heading: 'Results', lines: results });
  if (!rowsN) return out;
  const fx = d.x.map((v) => v.toNumber());
  if (paired) {
    const scatter: Pt[] = d.x.map((v, i) => [v.toNumber(), (d.y[i] ?? ZERO).toNumber()]);
    const lo = Math.min(...fx);
    const hi = Math.max(...fx);
    const pad = hi > lo ? (hi - lo) * 0.1 : 1;
    let curves: PlotSpec['curves'] = [];
    try {
      regression(d, freq);
      curves = [{ label, points: sample((t) => { try { return yHat(d, freq, new D(t)).toNumber(); } catch { return null; } }, lo - pad, hi + pad, 120) }];
    } catch {
      // no regression for this data (Math ERROR): plot the points alone
    }
    out.push(plotOf('Scatter plot', { scatter, curves, xRange: [lo - pad, hi + pad] }, `Scatter plot of ${rowsN} points${curves.length ? ' with the regression curve' : ''}`));
  } else {
    const counts = new Map<number, number>();
    d.x.forEach((v, i) => counts.set(v.toNumber(), (counts.get(v.toNumber()) ?? 0) + (freq ? (d.f[i] ?? ZERO).toNumber() : 1)));
    const bars: Pt[] = [...counts.entries()].sort((p1, p2) => p1[0] - p2[0]);
    out.push(plotOf('Frequency', { bars }, `Frequency of each of ${bars.length} values`));
  }
  return out;
}

function distSections(p: QrPayload): Section[] {
  const type = (DISTS.find((d) => d.id === p.k)?.id ?? null) as DistType | null;
  if (!type) return [];
  const def = distDef(type);
  const params = nums(p.p, def.params.length);
  if (params.length !== def.params.length) return [];
  const out: Section[] = [{ kind: 'table', heading: def.label, head: [], rows: def.params.map((name, i) => [name, show(params[i] ?? ZERO)]) }];
  const list = nums(p.l, 45);
  const at = (i: number): Num => params[i] ?? ZERO;
  try {
    if (Array.isArray(p.l)) {
      const rows = list.map((x) => {
        try {
          return [show(x), show(distValue(type, [x, ...params.slice(1)]))];
        } catch {
          return [show(x), 'ERROR'];
        }
      });
      out.push({ kind: 'table', heading: 'List', head: ['x', def.result === 'xInv' ? 'xInv' : 'P'], rows });
    } else out.push({ kind: 'text', heading: 'Result', lines: [`${def.result === 'xInv' ? 'xInv' : 'p'} = ${show(distValue(type, params))}`] });
  } catch {
    out.push({ kind: 'text', heading: 'Result', lines: ['Math ERROR'] });
  }
  const sigmaAt = type === 'npd' ? 1 : type === 'ncd' ? 2 : type === 'inv' ? 1 : -1;
  if (sigmaAt >= 0) {
    const sigma = at(sigmaAt);
    const mu = at(sigmaAt + 1);
    if (!sigma.gt(0)) return out;
    const m = mu.toNumber();
    const s = sigma.toNumber();
    const curve = sample((x) => { try { return normalPd(new D(x), sigma, mu).toNumber(); } catch { return null; } }, m - 4 * s, m + 4 * s, 160);
    let shade: [number, number] | undefined;
    if (type === 'ncd') shade = [Math.max(m - 4 * s, at(0).toNumber()), Math.min(m + 4 * s, at(1).toNumber())];
    if (type === 'inv') {
      try {
        shade = [m - 4 * s, distValue(type, params).toNumber()];
      } catch {
        shade = undefined;
      }
    }
    out.push(plotOf('Normal curve', { curves: [{ label: `μ = ${show(mu)}, σ = ${show(sigma)}`, points: curve }], ...(shade ? { shade } : {}), yRange: [0, 0.4 / s] }, `Normal curve with mean ${show(mu)} and standard deviation ${show(sigma)}`));
    return out;
  }
  const bars: Pt[] = [];
  if (type === 'bpd' || type === 'bcd') {
    const N = at(1);
    if (!N.isInteger() || N.isNeg() || N.gt(200)) return out;
    for (let k = 0; k <= N.toNumber(); k++) {
      try { bars.push([k, binomialPd(new D(k), N, at(2)).toNumber()]); } catch { /* skip */ }
    }
  } else {
    const lam = at(1);
    if (!lam.gt(0) || lam.gt(200)) return out;
    const top = Math.ceil(lam.toNumber() + 4 * Math.sqrt(lam.toNumber()) + 2);
    for (let k = 0; k <= top; k++) {
      try { bars.push([k, poissonPd(new D(k), lam).toNumber()]); } catch { /* skip */ }
    }
  }
  if (bars.length) out.push(plotOf('Probabilities', { bars }, `Probability of each count from 0 to ${bars.length - 1}`));
  return out;
}

function tableSections(p: QrPayload): Section[] {
  const settings = settingsOf(p);
  const f = tokensOf(p.f) ?? [];
  const g = p.g === undefined ? null : tokensOf(p.g);
  const start = num(p.s) ?? new D(1);
  const end = num(p.e) ?? new D(5);
  const step = num(p.st) ?? new D(1);
  const out: Section[] = [{ kind: 'text', heading: 'Table', lines: [`f(x) = ${exprText(f)}`, ...(g ? [`g(x) = ${exprText(g)}`] : []), `Start ${show(start)}, End ${show(end)}, Step ${show(step)}`] }];
  const xs: Num[] = [];
  if (step.gt(0) && !end.lt(start)) for (let x = start; !x.gt(end) && xs.length < 45; x = x.plus(step)) xs.push(x);
  const val = (t: readonly string[], x: Num): string => {
    try {
      return show(evalReal(t, EMPTY_MEMORY, settings, { x }).value);
    } catch {
      return 'ERROR';
    }
  };
  if (f.length) out.push({ kind: 'table', heading: 'Values', head: ['x', 'f(x)', ...(g ? ['g(x)'] : [])], rows: xs.map((x) => [show(x), val(f, x), ...(g ? [val(g, x)] : [])]) });
  const plottable = (t: readonly string[]): boolean => t.length > 0 && !t.some((k) => NO_PLOT.has(k));
  const a = start.toNumber();
  const b = end.toNumber();
  if (b > a && plottable(f)) {
    const curves = [{ label: `f(x) = ${exprText(f)}`, points: sample(fnOf(f, settings), a, b) }];
    if (g && plottable(g)) curves.push({ label: `g(x) = ${exprText(g)}`, points: sample(fnOf(g, settings), a, b) });
    out.push(plotOf('Graph', { curves, xRange: [a, b] }, `Graph of ${curves.map((c) => c.label).join(' and ')} from ${show(start)} to ${show(end)}`));
  }
  return out;
}

function sheetSections(p: QrPayload): Section[] {
  const cells = p.c && typeof p.c === 'object' ? (p.c as Record<string, unknown>) : {};
  let last = 0;
  const grid: string[][] = [];
  for (let r = 0; r < SHEET_ROW_COUNT; r++) {
    const row = SHEET_COLS.map((c) => {
      const v = cells[`${c}${r + 1}`];
      if (v === 'E') return 'ERROR';
      const x = num(v);
      return x ? show(x) : '';
    });
    if (row.some(Boolean)) last = r + 1;
    grid.push([String(r + 1), ...row]);
  }
  return [{ kind: 'table', heading: 'Spreadsheet', head: ['', ...SHEET_COLS], rows: grid.slice(0, Math.max(1, last)) }];
}

/** A polynomial with its coefficients: x²−3x+2. Zero terms are left out. */
export function polyLabel(values: readonly Num[]): string {
  const deg = values.length - 1;
  const pow = ['', 'x', 'x²', 'x³', 'x⁴'];
  const terms: string[] = [];
  values.forEach((c, i) => {
    if (c.isZero()) return;
    const k = deg - i;
    const mag = c.abs();
    const body = k > 0 && mag.eq(1) ? (pow[k] ?? '') : `${show(mag)}${pow[k] ?? ''}`;
    terms.push(`${c.isNeg() ? '−' : terms.length ? '+' : ''}${body}`);
  });
  return terms.length ? terms.join('') : '0';
}

function solverSections(p: QrPayload, app: 'equation' | 'inequality' | 'ratio'): Section[] {
  const key = str(p.k, 8);
  if (!key || !/^(simul[234]|poly[234]|ineq[234]|ratio[12])$/.test(key)) return [];
  const { rows, heads, title } = coefShape(key);
  const values = nums(p.c, rows * heads.length);
  if (values.length !== rows * heads.length) return [];
  const mem: Memory = { ...EMPTY_MEMORY, coef: { [key]: values } };
  const settings: Settings = DEFAULT_SETTINGS;
  const coefRows = Array.from({ length: rows }, (_, r) => values.slice(r * heads.length, (r + 1) * heads.length).map(show));
  const out: Section[] = [{ kind: 'table', heading: title, head: heads, rows: coefRows }];
  try {
    if (app === 'ratio') out.push({ kind: 'text', heading: 'Solution', lines: [`X = ${valueText(ratioSolution(mem, key), settings)}`] });
    else if (app === 'inequality') {
      const rel = (['gt', 'lt', 'ge', 'le'] as const).find((r) => r === p.q) ?? 'gt';
      out.push({ kind: 'text', heading: 'Solution', lines: inequalityLines(mem, settings, key, rel as Relation) });
    } else {
      out.push({ kind: 'text', heading: 'Solution', lines: equationSolutions(mem, settings, key).map((s) => ('message' in s ? s.message : `${s.label} = ${solutionText(s, settings)}`)) });
    }
  } catch {
    out.push({ kind: 'text', heading: 'Solution', lines: ['Math ERROR'] });
    return out;
  }
  if (key.startsWith('poly') || key.startsWith('ineq')) {
    const nf = values.map((v) => v.toNumber());
    const poly = (x: number): number => nf.reduce((acc, c) => acc * x + c, 0);
    const reals = ((): number[] => {
      try {
        return polyRoots(values).filter((r) => r.im.value.isZero()).map((r) => r.re.value.toNumber());
      } catch {
        return [];
      }
    })();
    const lo = reals.length ? Math.min(...reals) : -5;
    const hi = reals.length ? Math.max(...reals) : 5;
    const pad = Math.max(2, (hi - lo) * 0.4);
    const spec: PlotSpec = { curves: [{ label: `y = ${polyLabel(values)}`, points: sample(poly, lo - pad, hi + pad) }], marks: reals, xRange: [lo - pad, hi + pad] };
    out.push(plotOf('Graph', spec, `Graph of the polynomial with ${reals.length} real root${reals.length === 1 ? '' : 's'} marked`));
  }
  return out;
}

/** The viewer page for a payload. */
export function viewerModel(p: QrPayload): ViewerModel {
  const app = APP_OF_CODE[p.a];
  const name = APPS.find((a) => a.id === app)?.name ?? 'Calculator';
  let sections: Section[];
  switch (app) {
    case 'statistics': sections = 't' in p ? statSections(p) : calcSections(p); break;
    case 'distribution': sections = 'k' in p ? distSections(p) : calcSections(p); break;
    case 'table': sections = 'f' in p ? tableSections(p) : calcSections(p); break;
    case 'spreadsheet': sections = sheetSections(p); break;
    case 'equation':
    case 'inequality':
    case 'ratio': sections = solverSections(p, app); break;
    case undefined: sections = []; break;
    default: sections = calcSections(p);
  }
  if (!sections.length) sections = [{ kind: 'text', heading: 'Nothing to show', lines: ['This code holds no expression or data.'] }];
  return { title: name, sections };
}
