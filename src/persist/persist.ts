/**
 * Keeps settings, variables, Ans, PreAns, M, the contrast and the current
 * app across page reloads. The
 * saved form is versioned JSON; numbers are kept as decimal text so no
 * digit is lost. Anything unreadable falls back to the initial value.
 */
import { APPS, type AppId } from '../apps/apps';
import { VARIABLE_NAMES, type DistMemory, type Memory, type SheetCell, type TableMemory } from '../apps/calculate/memory';
import { STAT_TYPES, type StatData, type StatType } from '../engine/stats';
import { DISTS, type DistType } from '../engine/dist';
import { startScreen } from '../apps/screens';
import { FORMULA_MAX, SHEET_BYTES, bytesUsed, withValues } from '../apps/spreadsheet';
import { D, store, type Num } from '../engine/number';
import { CONTRAST_MAX, CONTRAST_MIN, DEFAULT_SETTINGS, type Settings } from '../machine/settings';
import type { MachineState } from '../machine/machine';

export const STORAGE_KEY = 'apcalc.state';
const VERSION = 1;

export interface Saved {
  readonly v: number;
  readonly app: AppId;
  readonly contrast: number;
  readonly settings: Settings;
  readonly memory: {
    readonly vars: Record<string, string>; readonly m: string; readonly ans: string; readonly preans: string; readonly seed: string;
    readonly imag?: Record<string, string>; readonly mats?: Record<string, string[][]>; readonly vcts?: Record<string, string[]>;
    readonly stat?: { type: string; x: string[]; y: string[]; f: string[] };
    readonly dist?: { params: Record<string, string[]>; xs: string[] };
    readonly table?: { f: string[]; g: string[]; start: string; end: string; step: string };
    /** Spreadsheet cells: a constant as text, a formula as its tokens. */
    readonly sheet?: Record<string, string | string[]>;
    readonly coef?: Record<string, string[]>;
  };
}

const text = (x: Num): string => x.toString();
const TABLE_NAMES = ['A', 'B', 'C', 'D', 'Ans'];

export function toSaved(s: MachineState): Saved {
  const mem = s.memory;
  return {
    v: VERSION,
    app: s.app,
    contrast: s.contrast,
    settings: s.settings,
    memory: {
      vars: Object.fromEntries(Object.entries(mem.vars).map(([k, v]) => [k, v.toString()])),
      m: mem.m.toString(),
      ans: mem.ans.toString(),
      preans: mem.preans.toString(),
      seed: mem.seed,
      ...(mem.imag ? { imag: Object.fromEntries(Object.entries(mem.imag).map(([k, v]) => [k, text(v)])) } : {}),
      ...(mem.mats ? { mats: Object.fromEntries(Object.entries(mem.mats).map(([k, m]) => [k, m.map((r) => r.map(text))])) } : {}),
      ...(mem.vcts ? { vcts: Object.fromEntries(Object.entries(mem.vcts).map(([k, v]) => [k, v.map(text)])) } : {}),
      ...(mem.stat ? { stat: { type: mem.stat.type, x: mem.stat.x.map(text), y: mem.stat.y.map(text), f: mem.stat.f.map(text) } } : {}),
      ...(mem.dist ? { dist: { params: Object.fromEntries(Object.entries(mem.dist.params).map(([k, v]) => [k, v.map(text)])), xs: mem.dist.xs.map(text) } } : {}),
      ...(mem.sheet ? { sheet: Object.fromEntries(Object.entries(mem.sheet.cells).map(([k, c]) => [k, c.k === 'num' ? text(c.v) : [...c.t]])) } : {}),
      ...(mem.coef ? { coef: Object.fromEntries(Object.entries(mem.coef).map(([k, v]) => [k, v.map(text)])) } : {}),
      ...(mem.table ? { table: { f: [...mem.table.f], g: [...mem.table.g], start: text(mem.table.start), end: text(mem.table.end), step: text(mem.table.step) } } : {}),
    },
  };
}

function num(x: unknown, fallback: Num): Num {
  if (typeof x !== 'string') return fallback;
  try {
    return store(new D(x));
  } catch {
    return fallback;
  }
}

const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : {});
const list = (x: unknown, max: number): unknown[] | null => (Array.isArray(x) && x.length >= 1 && x.length <= max ? x : null);

/** A saved matrix: 1–4 rows of the same 1–4 numbers. */
function matOf(x: unknown): Num[][] | null {
  const rows = list(x, 4);
  if (!rows) return null;
  const out: Num[][] = [];
  for (const r of rows) {
    const cells = list(r, 4);
    if (!cells || cells.length !== (list(rows[0], 4)?.length ?? 0)) return null;
    out.push(cells.map((c) => num(c, new D(0))));
  }
  return out;
}
const vecOf = (x: unknown): Num[] | null => {
  const cells = list(x, 3);
  return cells && cells.length >= 2 ? cells.map((c) => num(c, new D(0))) : null;
};

/** Saved app data (imaginary parts, matrices, vectors), keeping only what reads back cleanly. */
function appData(m: Record<string, unknown>): Pick<Memory, 'imag' | 'mats' | 'vcts'> {
  const imag = Object.fromEntries(Object.entries(obj(m.imag))
    .filter(([k]) => k === 'Ans' || k === 'PreAns' || (VARIABLE_NAMES as readonly string[]).includes(k))
    .map(([k, v]) => [k, num(v, new D(0))]).filter(([, v]) => !(v as Num).isZero()));
  const table = <T>(src: unknown, read: (x: unknown) => T | null): Record<string, T> =>
    Object.fromEntries(TABLE_NAMES.map((k) => [k, read(obj(src)[k])]).filter(([, v]) => v !== null)) as Record<string, T>;
  const mats = table(m.mats, matOf);
  const vcts = table(m.vcts, vecOf);
  return {
    ...(Object.keys(imag).length ? { imag } : {}),
    ...(Object.keys(mats).length ? { mats } : {}),
    ...(Object.keys(vcts).length ? { vcts } : {}),
  };
}

const numsOf = (x: unknown, max: number): Num[] => (Array.isArray(x) && x.length <= max ? x.map((c) => num(c, new D(0))) : []);
/** Saved input tokens: plain token names only, at most 99 of them. */
const tokensOf = (x: unknown): string[] =>
  Array.isArray(x) && x.length <= 99 && x.every((t) => typeof t === 'string' && /^[\w.]{1,24}$/.test(t)) ? x as string[] : [];

/** Statistics data, Distribution values and the Table setup (milestone 9). */
function screenData(m: Record<string, unknown>): Pick<Memory, 'stat' | 'dist' | 'table'> {
  const out: { stat?: StatData; dist?: DistMemory; table?: TableMemory } = {};
  const st = obj(m.stat);
  const type = STAT_TYPES.find((t) => t.id === st.type)?.id;
  if (type) {
    const x = numsOf(st.x, 160);
    const n = x.length;
    const y = numsOf(st.y, 160);
    const f = numsOf(st.f, 160);
    if (y.length === n && f.length === n) out.stat = { type: type as StatType, x, y, f };
  }
  if (m.dist !== undefined) {
    const d = obj(m.dist);
    const params = Object.fromEntries(DISTS.map((def) => [def.id, obj(d.params)[def.id]])
      .filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, numsOf(v, 4)])) as Partial<Record<DistType, Num[]>>;
    out.dist = { params, xs: numsOf(d.xs, 45) };
  }
  if (m.table !== undefined) {
    const t = obj(m.table);
    out.table = { f: tokensOf(t.f), g: tokensOf(t.g), start: num(t.start, new D(1)), end: num(t.end, new D(5)), step: num(t.step, new D(1)) };
  }
  return out;
}

const CELL_NAME = /^[A-E]([1-9]|[1-3]\d|4[0-5])$/;
const COEF_KEY = /^(simul|poly|ineq)[234]$|^ratio[12]$/;

/** Spreadsheet cells and the solvers' coefficients (milestone 10); the sheet's values are recalculated. */
function sheetData(m: Record<string, unknown>, memory: Memory, settings: Settings): Memory {
  const cells: Record<string, SheetCell> = {};
  for (const [k, v] of Object.entries(obj(m.sheet))) {
    if (!CELL_NAME.test(k)) continue;
    if (typeof v === 'string') cells[k] = { k: 'num', v: num(v, new D(0)) };
    else {
      const t = tokensOf(v);
      if (t.length && t.length <= FORMULA_MAX) cells[k] = { k: 'f', t };
    }
  }
  const coef = Object.fromEntries(Object.entries(obj(m.coef)).filter(([k, v]) => COEF_KEY.test(k) && Array.isArray(v)).map(([k, v]) => [k, numsOf(v, 20)]));
  let out = memory;
  if (Object.keys(cells).length && bytesUsed(cells) <= SHEET_BYTES) out = { ...out, sheet: withValues(cells, out, settings) };
  if (Object.keys(coef).length) out = { ...out, coef };
  return out;
}

/** Only known setting keys with a value of the default's type are taken. */
function settingsOf(x: unknown): Settings {
  if (!x || typeof x !== 'object') return DEFAULT_SETTINGS;
  const src = x as Record<string, unknown>;
  const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const [k, def] of Object.entries(DEFAULT_SETTINGS)) {
    const v = src[k];
    if (k === 'numberFormat') {
      if (validFormat(v)) out[k] = v;
    } else if (typeof v === typeof def) out[k] = v;
  }
  return out as unknown as Settings;
}

function validFormat(v: unknown): boolean {
  if (!v || typeof v !== 'object') return false;
  const f = v as Record<string, unknown>;
  if (f.kind === 'Norm') return f.mode === 1 || f.mode === 2;
  return (f.kind === 'Fix' || f.kind === 'Sci') && typeof f.digits === 'number' && Number.isInteger(f.digits) && f.digits >= 0 && f.digits <= 9;
}

/** Apply saved data to a fresh machine state. Power comes on in the saved app with the input cleared. */
export function fromSaved(base: MachineState, data: unknown): MachineState {
  if (!data || typeof data !== 'object') return base;
  const d = data as Partial<Record<keyof Saved, unknown>>;
  if (d.v !== VERSION) return base;
  const app = APPS.some((a) => a.id === d.app) ? (d.app as AppId) : base.app;
  const contrast = typeof d.contrast === 'number' && Number.isInteger(d.contrast) && d.contrast >= CONTRAST_MIN && d.contrast <= CONTRAST_MAX ? d.contrast : base.contrast;
  const m = (d.memory && typeof d.memory === 'object' ? d.memory : {}) as Record<string, unknown>;
  const vars = (m.vars && typeof m.vars === 'object' ? m.vars : {}) as Record<string, unknown>;
  const memory: Memory = {
    vars: Object.fromEntries(VARIABLE_NAMES.filter((v) => v !== 'M').map((v) => [v, num(vars[v], base.memory.vars[v] ?? base.memory.m)])),
    m: num(m.m, base.memory.m),
    ans: num(m.ans, base.memory.ans),
    preans: num(m.preans, base.memory.preans),
    seed: typeof m.seed === 'string' && /^\d{1,20}$/.test(m.seed) ? m.seed : base.memory.seed,
    ...appData(m),
    ...screenData(m),
  };
  const settings = settingsOf(d.settings);
  const withSheet = sheetData(m, memory, settings);
  return { ...base, app, contrast, settings, memory: withSheet, screen: startScreen(app, withSheet) };
}

/** Read the saved state; storage that is missing or unreadable gives `base`. */
export function load(storage: Pick<Storage, 'getItem'> | undefined, base: MachineState): MachineState {
  try {
    const text = storage?.getItem(STORAGE_KEY);
    return text ? fromSaved(base, JSON.parse(text)) : base;
  } catch {
    return base;
  }
}

/** Save the state; a full or blocked storage is ignored. */
export function save(storage: Pick<Storage, 'setItem'> | undefined, s: MachineState): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(toSaved(s)));
  } catch {
    // Private browsing or a full quota: the calculator still works, it just forgets.
  }
}
