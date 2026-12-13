/**
 * App screens that are not the calculation screen (milestone 9): the
 * Statistics type list, editor and result lists; Distribution's type, mode,
 * List editor, parameters and results; Table's f(x)/g(x), range and table.
 * Each key press is a pure transition on the machine state.
 */
import type { MachineState } from '../machine/machine';
import type { AppId } from './apps';
import { CalcError, type ErrorKind } from '../engine/errors';
import { D, ZERO, type Num } from '../engine/number';
import { EMPTY_LINE, editorOf, type LineEditor } from '../editor/line';
import { evalReal } from './calculate/calculate';
import { sheetPress, type SheetScreen } from './spreadsheet';
import { solverPress, solverStart, type SolverScreen } from './solvers';
import { ceilDiv, digitOf, editEntry, evalEntry, max, min } from './entry';
import { pushAns, storeVar, type DistMemory, type Memory, type TableMemory } from './calculate/memory';
import { EMPTY_STAT, STAT_TYPES, isPaired, maxRows, statValue, type StatData, type StatName, type StatType } from '../engine/stats';
import { DISTS, distDef, distValue, type DistType } from '../engine/dist';
import type { Settings } from '../machine/settings';

export type AppScreen =
  | { readonly kind: 'statType'; readonly page: number }
  | { readonly kind: 'statEdit'; readonly r: number; readonly c: number; readonly entry: LineEditor }
  | { readonly kind: 'statMenu' }
  | { readonly kind: 'statResult'; readonly which: 'calc' | 'reg'; readonly top: number; readonly from: 'edit' | 'calc' }
  | { readonly kind: 'distType'; readonly page: number }
  | { readonly kind: 'distMode'; readonly type: DistType }
  | { readonly kind: 'distList'; readonly type: DistType; readonly r: number; readonly entry: LineEditor }
  | { readonly kind: 'distParams'; readonly type: DistType; readonly list: boolean; readonly sel: number; readonly entry: LineEditor }
  | { readonly kind: 'distResult'; readonly type: DistType; readonly list: boolean; readonly value: Num | null; readonly r: number }
  | { readonly kind: 'tableFn'; readonly which: 0 | 1; readonly entry: LineEditor }
  | { readonly kind: 'tableRange'; readonly sel: number; readonly entry: LineEditor }
  | { readonly kind: 'tableView'; readonly xs: readonly Num[]; readonly r: number; readonly c: number; readonly entry: LineEditor }
  | SheetScreen
  | SolverScreen
  | { readonly kind: 'error'; readonly error: ErrorKind; readonly back: AppScreen | null };

/** Items on one page of the Select Type and distribution lists. */
export const LIST_PAGE = 4;
export const DIST_LIST_MAX = 45;
export const TABLE_ROWS = { one: 45, two: 30 } as const;

export const TABLE_DEFAULTS: TableMemory = { f: [], g: [], start: new D(1), end: new D(5), step: new D(1) };

/** The screen an app opens on, or null for the calculation screen. */
export function startScreen(app: AppId, mem: Memory): AppScreen | null {
  switch (app) {
    case 'statistics': return { kind: 'statType', page: 0 };
    case 'distribution': return { kind: 'distType', page: 0 };
    case 'table': return { kind: 'tableFn', which: 0, entry: editorOf(mem.table?.f ?? []) };
    case 'spreadsheet': return { kind: 'sheetGrid', r: 0, c: 0, entry: EMPTY_LINE };
    case 'equation':
    case 'inequality':
    case 'ratio': return solverStart(app);
    default: return null;
  }
}

// ── Statistics ─────────────────────────────────────────────────────────────

/** Editor columns for the data's type and the Frequency setting. */
export function statColumns(type: StatType, freq: boolean): ('x' | 'y' | 'f')[] {
  return [...(isPaired(type) ? ['x', 'y'] as const : ['x'] as const), ...(freq ? ['f'] as const : [])];
}

const ONE = new D(1);
function setStatCell(d: StatData, r: number, col: 'x' | 'y' | 'f', v: Num): StatData {
  const n = d.x.length;
  const grow = <T>(a: readonly T[], fill: T): T[] => (r >= n ? [...a, fill] : [...a]);
  const x = grow(d.x, ZERO);
  const y = grow(d.y, ZERO);
  const f = grow(d.f, ONE);
  ({ x, y, f })[col][r] = v;
  return { ...d, x, y, f };
}

const without = <T>(a: readonly T[], r: number): T[] => a.filter((_, i) => i !== r);
const withRow = <T>(a: readonly T[], r: number, fill: T): T[] => [...a.slice(0, r), fill, ...a.slice(r)];

/** The single values a result list shows, in order (1-Variable Calc, 2-Variable Calc, Regression Calc). */
export function statResultNames(type: StatType, which: 'calc' | 'reg'): StatName[] {
  if (which === 'reg') return type === 'quad' ? ['a', 'b', 'c'] : ['a', 'b', 'r'];
  const x: StatName[] = ['xbar', 'sx', 'sx2', 'varx', 'sdx', 'svarx', 'ssdx', 'n'];
  if (!isPaired(type)) return [...x, 'minx', 'q1', 'med', 'q3', 'maxx'];
  return [...x, 'ybar', 'sy', 'sy2', 'vary', 'sdy', 'svary', 'ssdy', 'sxy', 'sx3', 'sx2y', 'sx4', 'minx', 'maxx', 'miny', 'maxy'];
}

/** The editor OPTN items for the data's type. */
export function statMenuItems(type: StatType): { label: string; act: 'type' | 'calc' | 'reg' | 'ins' | 'delall' }[] {
  return [
    { label: 'Select Type', act: 'type' },
    { label: isPaired(type) ? '2-Variable Calc' : '1-Variable Calc', act: 'calc' },
    ...(isPaired(type) ? [{ label: 'Regression Calc', act: 'reg' as const }] : []),
    { label: 'Insert Row', act: 'ins' },
    { label: 'Delete All', act: 'delall' },
  ];
}

/** Open a result list, or a Math ERROR when there is no data to compute it from. */
function openResult(mem: Memory, settings: Settings, which: 'calc' | 'reg', from: 'edit' | 'calc', back: AppScreen | null): AppScreen {
  const d = mem.stat ?? EMPTY_STAT;
  try {
    statValue(d, settings.statFrequency, which === 'reg' ? 'a' : 'n');
    if (statValue(d, settings.statFrequency, 'n').isZero()) throw new CalcError('Math', null);
    return { kind: 'statResult', which, top: 0, from };
  } catch (e) {
    if (e instanceof CalcError) return { kind: 'error', error: e.kind, back };
    throw e;
  }
}

/** Open a Statistics screen from the calculation screen's OPTN (Select Type, Data, the result lists). */
export function openStatScreen(s: MachineState, action: string): MachineState {
  const edit: AppScreen = { kind: 'statEdit', r: 0, c: 0, entry: EMPTY_LINE };
  switch (action) {
    case 'stat.type': return { ...s, screen: { kind: 'statType', page: 0 } };
    case 'stat.data': return { ...s, screen: edit };
    case 'stat.calc': return { ...s, screen: openResult(s.memory, s.settings, 'calc', 'calc', null) };
    case 'stat.reg': return { ...s, screen: openResult(s.memory, s.settings, 'reg', 'calc', null) };
    default: return s;
  }
}

function statPress(s: MachineState, sc: AppScreen, fn: string): MachineState {
  const mem = s.memory;
  const data = mem.stat ?? EMPTY_STAT;
  const freq = s.settings.statFrequency;
  const go = (screen: AppScreen | null, memory: Memory = mem): MachineState => ({ ...s, screen, memory });
  switch (sc.kind) {
    case 'statType': {
      const k = digitOf(fn);
      const type = STAT_TYPES[k - 1]?.id;
      if (type) {
        // Switching between 1-Variable and paired data clears the editor.
        const keep = mem.stat && isPaired(mem.stat.type) === isPaired(type);
        const stat: StatData = keep && mem.stat ? { ...mem.stat, type } : { ...EMPTY_STAT, type };
        return go({ kind: 'statEdit', r: 0, c: 0, entry: EMPTY_LINE }, { ...mem, stat });
      }
      const pages = ceilDiv(STAT_TYPES.length, LIST_PAGE);
      if (fn === 'cursor.down') return go({ ...sc, page: (sc.page + 1) % pages });
      if (fn === 'cursor.up') return go({ ...sc, page: (sc.page + pages - 1) % pages });
      if (fn === 'ac' && mem.stat) return go({ kind: 'statEdit', r: 0, c: 0, entry: EMPTY_LINE });
      return s;
    }
    case 'statEdit': {
      const cols = statColumns(data.type, freq);
      const n = data.x.length;
      const max = maxRows(data.type, freq);
      const e = sc.entry;
      if (fn === 'ac') return e.tokens.length ? go({ ...sc, entry: EMPTY_LINE }) : go(null);
      if (fn === 'optn') return go({ kind: 'statMenu' });
      if (fn === 'del' && !e.tokens.length) {
        if (sc.r >= n) return s;
        const stat = { ...data, x: without(data.x, sc.r), y: without(data.y, sc.r), f: without(data.f, sc.r) };
        return go({ ...sc, r: min(sc.r, stat.x.length) }, { ...mem, stat });
      }
      if (fn === 'eq') {
        if (!e.tokens.length) return s;
        const got = evalEntry(s, e, sc);
        if ('error' in got) return go(got.error);
        const col = cols[sc.c] ?? 'x';
        const stat = setStatCell(data, sc.r, col, got.value);
        const r = min(sc.r + 1, max - 1, stat.x.length);
        return go({ ...sc, r, entry: EMPTY_LINE }, { ...got.memory, stat });
      }
      if (fn.startsWith('cursor.') && !(e.tokens.length && (fn === 'cursor.left' || fn === 'cursor.right'))) {
        const dr = fn === 'cursor.up' ? -1 : fn === 'cursor.down' ? 1 : 0;
        const dc = fn === 'cursor.left' ? -1 : fn === 'cursor.right' ? 1 : 0;
        const r = sc.r + dr;
        const c = sc.c + dc;
        if (r < 0 || r > min(n, max - 1) || c < 0 || c >= cols.length) return s;
        return go({ ...sc, r, c, entry: EMPTY_LINE });
      }
      const next = editEntry(e, fn);
      return next ? go({ ...sc, entry: next }) : s;
    }
    case 'statMenu': {
      if (fn === 'ac' || fn === 'optn') return go({ kind: 'statEdit', r: 0, c: 0, entry: EMPTY_LINE });
      const item = statMenuItems(data.type)[digitOf(fn) - 1];
      const edit: AppScreen = { kind: 'statEdit', r: 0, c: 0, entry: EMPTY_LINE };
      switch (item?.act) {
        case 'type': return go({ kind: 'statType', page: 0 });
        case 'calc': return go(openResult(mem, s.settings, 'calc', 'edit', edit));
        case 'reg': return go(openResult(mem, s.settings, 'reg', 'edit', edit));
        case 'ins': {
          if (data.x.length >= maxRows(data.type, freq)) return go(edit);
          const r = 0;
          const stat = { ...data, x: withRow(data.x, r, ZERO), y: withRow(data.y, r, ZERO), f: withRow(data.f, r, ONE) };
          return go(edit, { ...mem, stat });
        }
        case 'delall': return go(edit, { ...mem, stat: { ...EMPTY_STAT, type: data.type } });
        default: return s;
      }
    }
    case 'statResult': {
      const count = statResultNames(data.type, sc.which).length;
      if (fn === 'cursor.down') return go({ ...sc, top: min(sc.top + 1, max(0, count - LIST_PAGE)) });
      if (fn === 'cursor.up') return go({ ...sc, top: max(0, sc.top - 1) });
      if (fn === 'ac') return go(sc.from === 'edit' ? { kind: 'statEdit', r: 0, c: 0, entry: EMPTY_LINE } : null);
      if (fn === 'optn') return go({ kind: 'statMenu' });
      return s;
    }
    default:
      return s;
  }
}

// ── Distribution ───────────────────────────────────────────────────────────

const EMPTY_DIST: DistMemory = { params: {}, xs: [] };

/** A distribution's parameter values (its defaults until set). */
export function distParams(mem: Memory, type: DistType): readonly Num[] {
  const def = distDef(type);
  const got = mem.dist?.params[type];
  return def.params.map((_, i) => got?.[i] ?? new D(def.defaults[i] ?? '0'));
}

/** The parameters asked on the parameter screen: List mode takes x from the list. */
export const askedParams = (type: DistType, list: boolean): number[] =>
  distDef(type).params.map((_, i) => i).filter((i) => !(list && i === 0));

/** P for each x of the List editor, or null for a value out of range (shown as ERROR). */
export function distListValues(mem: Memory, type: DistType): (Num | null)[] {
  const ps = distParams(mem, type);
  return (mem.dist?.xs ?? []).map((x) => {
    try {
      return distValue(type, [x, ...ps.slice(1)]);
    } catch (e) {
      if (e instanceof CalcError) return null;
      throw e;
    }
  });
}

function distPress(s: MachineState, sc: AppScreen, fn: string): MachineState {
  const mem = s.memory;
  const go = (screen: AppScreen | null, memory: Memory = mem): MachineState => ({ ...s, screen, memory });
  const dist = mem.dist ?? EMPTY_DIST;
  switch (sc.kind) {
    case 'distType': {
      const def = DISTS[digitOf(fn) - 1];
      if (def) return go(def.listable ? { kind: 'distMode', type: def.id } : { kind: 'distParams', type: def.id, list: false, sel: 0, entry: EMPTY_LINE });
      const pages = ceilDiv(DISTS.length, LIST_PAGE);
      if (fn === 'cursor.down') return go({ ...sc, page: (sc.page + 1) % pages });
      if (fn === 'cursor.up') return go({ ...sc, page: (sc.page + pages - 1) % pages });
      return s;
    }
    case 'distMode': {
      if (fn === 'ac') return go({ kind: 'distType', page: 0 });
      if (fn === 'digit.1') return go({ kind: 'distList', type: sc.type, r: 0, entry: EMPTY_LINE });
      if (fn === 'digit.2') return go({ kind: 'distParams', type: sc.type, list: false, sel: 0, entry: EMPTY_LINE });
      return s;
    }
    case 'distList': {
      const e = sc.entry;
      const n = dist.xs.length;
      if (fn === 'ac') return e.tokens.length ? go({ ...sc, entry: EMPTY_LINE }) : go({ kind: 'distMode', type: sc.type });
      if (fn === 'eq' && !e.tokens.length) return go({ kind: 'distParams', type: sc.type, list: true, sel: 0, entry: EMPTY_LINE });
      if (fn === 'eq') {
        const got = evalEntry(s, e, sc);
        if ('error' in got) return go(got.error);
        const xs = sc.r >= n ? [...dist.xs, got.value] : dist.xs.map((x, i) => (i === sc.r ? got.value : x));
        const r = min(sc.r + 1, DIST_LIST_MAX - 1, xs.length);
        return go({ ...sc, r, entry: EMPTY_LINE }, { ...got.memory, dist: { ...dist, xs } });
      }
      if (fn === 'del' && !e.tokens.length) {
        if (sc.r >= n) return s;
        return go(sc, { ...mem, dist: { ...dist, xs: without(dist.xs, sc.r) } });
      }
      if (fn === 'cursor.up' || fn === 'cursor.down') {
        const r = sc.r + (fn === 'cursor.up' ? -1 : 1);
        if (r < 0 || r > min(n, DIST_LIST_MAX - 1)) return s;
        return go({ ...sc, r, entry: EMPTY_LINE });
      }
      const next = editEntry(e, fn);
      return next ? go({ ...sc, entry: next }) : s;
    }
    case 'distParams': {
      const asked = askedParams(sc.type, sc.list);
      const e = sc.entry;
      const back: AppScreen = sc.list ? { kind: 'distList', type: sc.type, r: 0, entry: EMPTY_LINE }
        : distDef(sc.type).listable ? { kind: 'distMode', type: sc.type } : { kind: 'distType', page: 0 };
      if (fn === 'ac') return e.tokens.length ? go({ ...sc, entry: EMPTY_LINE }) : go(back);
      if (fn === 'cursor.up' || fn === 'cursor.down') {
        const sel = sc.sel + (fn === 'cursor.up' ? -1 : 1);
        if (sel < 0 || sel >= asked.length) return s;
        return go({ ...sc, sel, entry: EMPTY_LINE });
      }
      if (fn === 'eq') {
        let memory = mem;
        if (e.tokens.length) {
          const got = evalEntry(s, e, sc);
          if ('error' in got) return go(got.error);
          const values = [...distParams(mem, sc.type)];
          values[asked[sc.sel] ?? 0] = got.value;
          memory = { ...got.memory, dist: { ...dist, params: { ...dist.params, [sc.type]: values } } };
        }
        if (sc.sel < asked.length - 1) return go({ ...sc, sel: sc.sel + 1, entry: EMPTY_LINE }, memory);
        // = on the last parameter calculates.
        const done: AppScreen = { ...sc, entry: EMPTY_LINE };
        if (sc.list) return go({ kind: 'distResult', type: sc.type, list: true, value: null, r: 0 }, memory);
        try {
          const value = distValue(sc.type, distParams(memory, sc.type));
          return go({ kind: 'distResult', type: sc.type, list: false, value, r: 0 }, pushAns(memory, value));
        } catch (err) {
          if (err instanceof CalcError) return go({ kind: 'error', error: err.kind, back: done }, memory);
          throw err;
        }
      }
      const next = editEntry(e, fn);
      return next ? go({ ...sc, entry: next }) : s;
    }
    case 'distResult': {
      if (fn === 'ac' || fn === 'eq') return go({ kind: 'distParams', type: sc.type, list: sc.list, sel: 0, entry: EMPTY_LINE });
      if (sc.list && (fn === 'cursor.up' || fn === 'cursor.down')) {
        const r = sc.r + (fn === 'cursor.up' ? -1 : 1);
        if (r < 0 || r >= dist.xs.length) return s;
        return go({ ...sc, r });
      }
      return s;
    }
    default:
      return s;
  }
}

// ── Table ──────────────────────────────────────────────────────────────────

const RANGE = ['Start', 'End', 'Step'] as const;
export const tableRangeNames = RANGE;

export const tableHasG = (settings: Settings): boolean => settings.table === 'f(x),g(x)';

/** f(x) or g(x) at x, or null when it gives an error (shown as ERROR). */
export function tableValue(mem: Memory, settings: Settings, which: 'f' | 'g', x: Num): Num | null {
  const tokens = mem.table?.[which] ?? [];
  if (!tokens.length) return null;
  try {
    return evalReal(tokens, mem, settings, { x }).value;
  } catch (e) {
    if (e instanceof CalcError) return null;
    throw e;
  }
}

function tableRows(t: TableMemory, settings: Settings): Num[] {
  if (t.step.isZero() || t.step.isNeg() || t.end.lt(t.start)) throw new CalcError('Math', null);
  const count = t.end.minus(t.start).div(t.step).floor().plus(1);
  const max = tableHasG(settings) ? TABLE_ROWS.two : TABLE_ROWS.one;
  if (count.gt(max)) throw new CalcError('Range', null);
  return Array.from({ length: count.toNumber() }, (_, i) => t.start.plus(t.step.times(i)));
}

function tablePress(s: MachineState, sc: AppScreen, fn: string): MachineState {
  const mem = s.memory;
  const table = mem.table ?? TABLE_DEFAULTS;
  const go = (screen: AppScreen | null, memory: Memory = mem): MachineState => ({ ...s, screen, memory });
  switch (sc.kind) {
    case 'tableFn': {
      const e = sc.entry;
      if (fn === 'ac') return go({ ...sc, entry: EMPTY_LINE });
      if (fn === 'eq') {
        const key = sc.which === 0 ? 'f' : 'g';
        const memory: Memory = { ...mem, table: { ...table, [key]: e.tokens } };
        if (sc.which === 0 && tableHasG(s.settings)) return go({ kind: 'tableFn', which: 1, entry: editorOf(table.g) }, memory);
        return go({ kind: 'tableRange', sel: 0, entry: EMPTY_LINE }, memory);
      }
      if (fn === 'cursor.up' && sc.which === 1) return go({ kind: 'tableFn', which: 0, entry: editorOf(table.f) });
      if (fn === 'cursor.down' && sc.which === 0 && tableHasG(s.settings)) return go({ kind: 'tableFn', which: 1, entry: editorOf(table.g) });
      const next = editEntry(e, fn);
      return next ? go({ ...sc, entry: next }) : s;
    }
    case 'tableRange': {
      const e = sc.entry;
      if (fn === 'ac') return e.tokens.length ? go({ ...sc, entry: EMPTY_LINE }) : go({ kind: 'tableFn', which: 0, entry: editorOf(table.f) });
      if (fn === 'cursor.up' || fn === 'cursor.down') {
        const sel = sc.sel + (fn === 'cursor.up' ? -1 : 1);
        if (sel < 0 || sel >= RANGE.length) return s;
        return go({ ...sc, sel, entry: EMPTY_LINE });
      }
      if (fn === 'eq') {
        let memory = mem;
        let t = table;
        if (e.tokens.length) {
          const got = evalEntry(s, e, sc);
          if ('error' in got) return go(got.error);
          const key = (['start', 'end', 'step'] as const)[sc.sel] ?? 'start';
          t = { ...table, [key]: got.value };
          memory = { ...got.memory, table: t };
        }
        if (sc.sel < RANGE.length - 1) return go({ ...sc, sel: sc.sel + 1, entry: EMPTY_LINE }, { ...memory, table: t });
        try {
          return go({ kind: 'tableView', xs: tableRows(t, s.settings), r: 0, c: 0, entry: EMPTY_LINE }, { ...memory, table: t });
        } catch (err) {
          if (err instanceof CalcError) return go({ kind: 'error', error: err.kind, back: { ...sc, entry: EMPTY_LINE } }, { ...memory, table: t });
          throw err;
        }
      }
      const next = editEntry(e, fn);
      return next ? go({ ...sc, entry: next }) : s;
    }
    case 'tableView': {
      const e = sc.entry;
      const cols = tableHasG(s.settings) ? 3 : 2;
      if (fn === 'ac') return e.tokens.length ? go({ ...sc, entry: EMPTY_LINE }) : go({ kind: 'tableFn', which: 0, entry: editorOf(table.f) });
      if (fn === 'eq' && e.tokens.length && sc.c === 0) {
        // Editing an x cell recomputes its row.
        const got = evalEntry(s, e, sc);
        if ('error' in got) return go(got.error);
        const xs = sc.xs.map((x, i) => (i === sc.r ? got.value : x));
        return go({ ...sc, xs, r: min(sc.r + 1, xs.length - 1), entry: EMPTY_LINE }, got.memory);
      }
      if (fn.startsWith('cursor.') && !(e.tokens.length && (fn === 'cursor.left' || fn === 'cursor.right'))) {
        const r = sc.r + (fn === 'cursor.up' ? -1 : fn === 'cursor.down' ? 1 : 0);
        const c = sc.c + (fn === 'cursor.left' ? -1 : fn === 'cursor.right' ? 1 : 0);
        if (r < 0 || r >= sc.xs.length || c < 0 || c >= cols) return s;
        return go({ ...sc, r, c, entry: EMPTY_LINE });
      }
      if (sc.c !== 0) return s;
      const next = editEntry(e, fn);
      return next ? go({ ...sc, entry: next }) : s;
    }
    default:
      return s;
  }
}

/** One key press on an app screen. */
export function screenPress(s: MachineState, fn: string | null, storeTo?: string): MachineState {
  const sc = s.screen;
  if (!sc || fn === null) return s;
  // STO stores a single Distribution result like a calculation's.
  if (storeTo !== undefined) {
    if (sc.kind === 'distResult' && sc.value) return { ...s, memory: storeVar(s.memory, storeTo, sc.value) };
    if (sc.kind === 'eqResult' || sc.kind === 'ratioResult') return solverPress(s, sc, '', storeTo);
    return s;
  }
  if (sc.kind === 'error') {
    if (fn === 'ac' || fn.startsWith('cursor.')) return { ...s, screen: sc.back };
    return s;
  }
  if (sc.kind.startsWith('stat')) return statPress(s, sc, fn);
  if (sc.kind.startsWith('dist')) return distPress(s, sc, fn);
  if (sc.kind.startsWith('table')) return tablePress(s, sc, fn);
  if (sc.kind.startsWith('sheet')) return sheetPress(s, sc as SheetScreen, fn);
  return solverPress(s, sc as SolverScreen, fn);
}
