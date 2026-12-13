/**
 * The screen as data: which status indicators are lit, the body text lines
 * (for tests and screen readers) and a body layout the LCD renderer draws.
 */
import type { MachineState } from './machine';
import { ERROR_TITLE } from '../engine/errors';
import { formatEng, formatNumber } from '../format/number';
import { cursorShape, type CursorShape } from '../editor/line';
import { lineChars, tokenOffsets, tokenText } from '../editor/display';
import { mathText } from '../editor/math';
import { exactMode, exactText, exactTokens, recognise, showable, type Exact } from '../engine/exact';
import { defineCells, isMath } from '../apps/calculate/calculate';
import { baseText } from '../engine/basen';
import { toPolar } from '../engine/complex';
import { menuLines, menuMore, menuSmall } from '../apps/calculate/menus';
import { formatDms } from '../format/dms';
import { readVar } from '../apps/calculate/memory';
import type { Shown } from '../apps/calculate/calculate';
import type { Num } from '../engine/number';
import type { Settings } from './settings';
import { systemLines } from './system';
import { APPS } from '../apps/apps';
import { appScreenBody, screenAnswer } from './screenView';
import { startScreen } from '../apps/screens';
import { qrCodesOf } from './qr';
import { encodeQr } from '../qr/encode';
import { QR_ECL, QR_VERSION_OF } from '../qr/payload';

export type Indicator =
  | 'S' | 'A' | 'M' | 'STO' | 'D' | 'R' | 'G' | 'FIX' | 'SCI' | 'E' | 'i' | '∠' | 'Disp' | '▲' | '▼' | 'solar';

/** Status-bar order, left to right. */
export const INDICATOR_ORDER: readonly Indicator[] = [
  'S', 'A', 'M', 'STO', 'D', 'R', 'G', 'FIX', 'SCI', 'E', 'i', '∠', 'Disp', '▲', '▼', 'solar',
];

/** What the LCD body shows. */
export type Body =
  | { readonly kind: 'blank' }
  /** Input line (one string per character), its cursor, and right-aligned result lines. */
  | {
      readonly kind: 'calc';
      readonly input: readonly string[];
      readonly cursor: number | null;
      readonly cursorShape: CursorShape;
      readonly results: readonly string[];
      /** MathI: the input as template tokens, drawn in two dimensions (input/cursor give its text form). */
      readonly math?: { readonly tokens: readonly string[]; readonly cursor: number | null; readonly decimalMark: Settings['decimalMark'] };
      /** MathO: an exact result as template tokens, drawn in two dimensions at the bottom right. */
      readonly mathResult?: readonly string[];
      /** LineI with SETUP MultiLine Font: Small. */
      readonly small?: boolean;
      /** Base-N: the current base (Dec, Hex, Bin, Oct), drawn at the bottom left. */
      readonly tag?: string;
    }
  /** Matrix or vector cells (a result, or Define/Edit), the selected cell and the bottom line. */
  | {
      readonly kind: 'grid';
      readonly title: string;
      readonly cells: readonly (readonly string[])[];
      readonly sel: { readonly r: number; readonly c: number };
      readonly bottom: readonly string[];
      /** Cursor position in the bottom line while a cell is typed, else null. */
      readonly cursor: number | null;
    }
  /** A data editor or table (Statistics, Distribution List, Table): column heads, numbered rows, the bottom line. */
  | {
      readonly kind: 'sheet';
      readonly heads: readonly string[];
      readonly rows: readonly (readonly string[])[];
      readonly sel: { readonly r: number; readonly c: number };
      readonly bottom: readonly string[];
      readonly cursor: number | null;
    }
  /** Named values asked one at a time (distribution parameters, Table Range). */
  | {
      readonly kind: 'form';
      readonly title: string;
      readonly labels: readonly string[];
      readonly values: readonly string[];
      readonly sel: number;
      /** The value being typed on the selected line, or null. */
      readonly entry: readonly string[] | null;
      readonly cursor: number | null;
    }
  | { readonly kind: 'error'; readonly title: string; readonly hints: readonly string[] }
  /** MENU: the icon grid, the selected app and the first icon row shown. */
  | { readonly kind: 'appmenu'; readonly sel: number; readonly top: number; readonly name: string }
  | { readonly kind: 'contrast'; readonly level: number }
  | { readonly kind: 'list'; readonly lines: readonly string[]; readonly small: boolean; readonly up: boolean; readonly down: boolean }
  /** QR (M11): one code's modules (true = dark), which code of how many. Drawn over the whole LCD. */
  | { readonly kind: 'qr'; readonly modules: readonly (readonly boolean[])[]; readonly page: number; readonly count: number };

export interface ScreenModel {
  readonly on: boolean;
  readonly indicators: ReadonlySet<Indicator>;
  /** Body text lines, top to bottom. */
  readonly lines: readonly string[];
  readonly body: Body;
  readonly contrast: number;
}

function historyMarks(s: MachineState): { up: boolean; down: boolean } {
  const c = s.calc;
  if (c.mode === 'result' && c.shown) {
    const i = c.shown.historyIndex ?? c.history.length - 1;
    return { up: i > 0, down: c.shown.historyIndex !== null && c.shown.historyIndex < c.history.length - 1 };
  }
  if (c.mode === 'edit' && c.editor.tokens.length === 0) return { up: c.history.length > 0, down: false };
  return { up: false, down: false };
}

export function indicatorsOf(s: MachineState): Set<Indicator> {
  const on = new Set<Indicator>();
  if (s.power === 'off') return on;
  if (s.modifier === 'shift') on.add('S');
  if (s.modifier === 'alpha') on.add('A');
  if (!s.memory.m.isZero()) on.add('M');
  if (s.stoPending) on.add('STO');
  on.add(s.settings.angleUnit === 'Deg' ? 'D' : s.settings.angleUnit === 'Rad' ? 'R' : 'G');
  if (s.settings.numberFormat.kind === 'Fix') on.add('FIX');
  if (s.settings.numberFormat.kind === 'Sci') on.add('SCI');
  if (s.settings.engineerSymbol) on.add('E');
  if (s.app === 'complex') on.add(s.settings.complex === 'a+bi' ? 'i' : '∠');
  const inCalc = s.system === null && s.screen === null && CALC_SCREEN_APPS.has(s.app);
  if (inCalc && s.calc.mode === 'result' && s.calc.shown?.disp) on.add('Disp');
  const h = inCalc ? historyMarks(s) : { up: false, down: false };
  if (h.up) on.add('▲');
  if (h.down) on.add('▼');
  on.add('solar');
  return on;
}

const num = (x: Num, settings: Settings, engStep: number | null = null): string =>
  engStep === null ? formatNumber(x, settings) : formatEng(x, engStep, settings);

/** A number's exact form when the result shows exact forms and it has one worth showing. */
function exactPart(v: Num, shown: Shown, settings: Settings): Exact | null {
  const mode = exactMode(settings);
  if (shown.form !== 'exact' || !mode.exact || v.isInteger()) return null;
  const ex = recognise(v, mode.surds);
  return ex && showable(ex, v, false) ? ex : null;
}
const lineOut = (settings: Settings): boolean => settings.inputOutput.startsWith('LineI');
function partText(v: Num, shown: Shown, settings: Settings): string {
  const ex = exactPart(v, shown, settings);
  return ex ? exactText(ex, false, lineOut(settings)) : num(v, settings);
}

/** A complex result's lines: a+bi or r∠θ, one line in MathO, the two parts on separate lines in LineO. */
function complexLines(o: Extract<Shown['outcome'], { kind: 'complex' }>, shown: Shown, settings: Settings): string[] {
  const polar = (o.form ?? (settings.complex === 'r∠θ' ? 'polar' : 'rect')) === 'polar';
  const split = lineOut(settings);
  if (polar) {
    const { r, theta } = toPolar(o, settings.angleUnit);
    const rt = partText(r, shown, settings);
    const tt = `∠${partText(theta, shown, settings)}`;
    return split ? [rt, tt] : [rt + tt];
  }
  const { re, im } = o;
  const imAbs = im.abs();
  const imText = imAbs.eq(1) ? 'i' : `${partText(imAbs, shown, settings)}i`;
  if (im.isZero()) return [partText(re, shown, settings)];
  const sign = im.isNeg() ? '−' : '+';
  if (re.isZero()) return [`${im.isNeg() ? '−' : ''}${imText}`];
  const reText = partText(re, shown, settings);
  return split ? [reText, sign + imText] : [reText + sign + imText];
}

/** MathO tokens for a complex result drawn in two dimensions, or undefined when a part is a decimal. */
function complexTokens(o: Extract<Shown['outcome'], { kind: 'complex' }>, shown: Shown, settings: Settings): string[] | undefined {
  const polar = (o.form ?? (settings.complex === 'r∠θ' ? 'polar' : 'rect')) === 'polar';
  const part = (v: Num): string[] | null => {
    const ex = exactPart(v, shown, settings);
    if (ex) return exactTokens(ex, false);
    if (!v.isInteger() || v.abs().gte('1e10')) return null;
    return [...(v.isNeg() ? ['sub'] : []), ...[...v.abs().toFixed(0)].map((d) => `digit.${d}`)];
  };
  let out: (string[] | null)[];
  if (polar) {
    const { r, theta } = toPolar(o, settings.angleUnit);
    out = [part(r), ['chr.∠'], part(theta)];
  } else if (o.im.isZero()) out = [part(o.re)];
  else {
    const imAbs = o.im.abs();
    const imPart = imAbs.eq(1) ? [] : part(imAbs);
    const sign = o.im.isNeg() ? ['sub'] : o.re.isZero() ? [] : ['add'];
    out = [o.re.isZero() ? [] : part(o.re), sign, imPart, ['imag']];
  }
  return out.every((x) => x !== null) ? (out as string[][]).flat() : undefined;
}

/** Text of one matrix or vector cell. */
export function cellText(v: Num, shown: Shown | null, settings: Settings): string {
  const ex = shown ? exactPart(v, shown, settings) : null;
  return ex ? exactText(ex, false, false) : shortValue(v, settings);
}

function gridCells(o: Shown['outcome']): readonly (readonly Num[])[] {
  if (o.kind === 'matrix') return o.rows;
  if (o.kind === 'vector') return [o.items];
  return [];
}

/** Result lines of a shown calculation. */
export function resultLines(shown: Shown, settings: Settings): string[] {
  const o = shown.outcome;
  if (o.kind === 'complex') return complexLines(o, shown, settings);
  if (o.kind === 'int') {
    // 32 binary digits are shown as two rows of 16, as on the LCD.
    const t = baseText(o.value, o.base);
    return o.base === 'BIN' ? [t.slice(0, 16), t.slice(16)] : [t];
  }
  if (o.kind === 'matrix') return [`[${o.rows.map((r) => `[${r.map((x) => cellText(x, shown, settings)).join(', ')}]`).join(', ')}]`];
  if (o.kind === 'vector') return [`[${o.items.map((x) => cellText(x, shown, settings)).join(', ')}]`];
  if (o.kind === 'solve') return [`${o.variable}=${num(o.value, settings)}`, `L−R=${num(o.lr, settings)}`];
  if (shown.fact) return [shown.fact];
  if (o.kind === 'value' && shown.dms && shown.engStep === null) {
    const t = formatDms(o.value);
    if (t !== null) return [t];
  }
  if (o.kind === 'value' && o.exact && shown.form === 'exact' && shown.engStep === null) {
    return [exactText(o.exact, shown.mixed ?? false, settings.inputOutput.startsWith('LineI'))];
  }
  if (o.kind === 'value') return [num(o.value, settings, shown.engStep)];
  return o.labels.map((l, i) => `${l}=${num(o.values[i] as Num, settings)}`);
}

/** A variable's value, shortened to fit half the RECALL screen. */
function shortValue(x: Num, settings: Settings): string {
  const t = formatNumber(x, { ...settings, numberFormat: { kind: 'Norm', mode: 1 }, engineerSymbol: false });
  return [...t].length <= 13 ? t : formatNumber(x, { ...settings, numberFormat: { kind: 'Sci', digits: 6 }, engineerSymbol: false });
}

const RECALL_ROWS: readonly (readonly string[])[] = [['A', 'B'], ['C', 'D'], ['E', 'F'], ['M', 'x'], ['y']];

/** Apps that use the Calculate screen when no app screen is open (milestones 8–9). */
const CALC_SCREEN_APPS = new Set(['calculate', 'complex', 'baseN', 'matrix', 'vector', 'statistics', 'distribution', 'table']);
const BASE_TAG: Readonly<Record<string, string>> = { DEC: 'Dec', HEX: 'Hex', BIN: 'Bin', OCT: 'Oct' };

function systemBody(s: MachineState): Body | null {
  const sys = s.system;
  if (!sys) return null;
  if (sys.kind === 'menu') return { kind: 'appmenu', sel: sys.sel, top: sys.top, name: APPS[sys.sel]?.name ?? '' };
  if (sys.kind === 'contrast') return { kind: 'contrast', level: s.contrast };
  const t = systemLines(sys, s);
  return { kind: 'list', lines: t.lines, small: false, up: t.up, down: t.down };
}

/** Encoded codes, by text: the LCD redraws twice a second while a code is shown. */
const QR_CACHE = new Map<string, readonly (readonly boolean[])[]>();
function modulesOf(text: string, version: number): readonly (readonly boolean[])[] {
  const key = `${version}|${text}`;
  const hit = QR_CACHE.get(key);
  if (hit) return hit;
  const modules = encodeQr(text, version, QR_ECL).modules;
  if (QR_CACHE.size > 60) QR_CACHE.clear();
  QR_CACHE.set(key, modules);
  return modules;
}

function qrBody(s: MachineState): Body | null {
  if (!s.qr) return null;
  const codes = qrCodesOf(s);
  if (!codes) return { kind: 'error', title: ERROR_TITLE.NotSupportedV3, hints: ['[AC] :Cancel'] };
  const page = Math.min(s.qr.page, codes.length - 1);
  return { kind: 'qr', modules: modulesOf(codes[page] ?? '', QR_VERSION_OF[s.settings.qrCode]), page, count: codes.length };
}

function bodyOf(s: MachineState): Body {
  const qr = qrBody(s);
  if (qr) return qr;
  const sys = systemBody(s);
  if (sys) return sys;
  if (s.screen) return appScreenBody(s, s.screen);
  if (!CALC_SCREEN_APPS.has(s.app)) {
    const start = startScreen(s.app, s.memory);
    return start ? appScreenBody(s, start) : { kind: 'blank' };
  }
  return calcBody(s);
}

function calcBody(s: MachineState): Body {
  const b = calcBodyInner(s);
  const small = b.kind === 'calc' && !isMath(s.settings) && s.settings.multiLineFont === 'Small';
  const tag = s.app === 'baseN' && b.kind === 'calc' ? BASE_TAG[s.calc.mode === 'result' && s.calc.shown?.outcome.kind === 'int' ? s.calc.shown.outcome.base : s.calc.base ?? 'DEC'] : undefined;
  return b.kind === 'calc' ? { ...b, ...(small ? { small } : {}), ...(tag ? { tag } : {}) } : b;
}

const NAMES = ['A', 'B', 'C', 'D'];

/** Define/Edit Matrix or Vector: choosing the variable and its size, then the cell editor. */
function defineBody(s: MachineState): Body {
  const d = s.calc.define;
  if (!d) return { kind: 'blank' };
  const prefix = d.kind === 'mat' ? 'Mat' : 'Vct';
  const list = (lines: string[]): Body => ({ kind: 'list', lines, small: false, up: false, down: false });
  switch (d.step) {
    case 'name': {
      const label = (n: string, i: number): string => {
        const cells = defineCells(s.memory, { ...d, name: n });
        const dims = cells.length ? (d.kind === 'mat' ? `${cells.length}×${cells[0]?.length ?? 0}` : `${cells[0]?.length ?? 0}`) : '';
        return `${i + 1}:${prefix}${n}${dims ? `:${dims}` : ''}`;
      };
      const items = NAMES.map(label);
      return list([`${items[0]?.padEnd(15)}${items[1]}`, `${items[2]?.padEnd(15)}${items[3]}`]);
    }
    case 'rows': return list(['Number of Rows?', 'Select 1~4']);
    case 'cols': return list(['Number of Columns?', 'Select 1~4']);
    case 'dim': return list(['Dimension?', 'Select 2~3']);
    case 'cells': {
      const st = s.settings;
      const cells = defineCells(s.memory, d).map((row) => row.map((x) => cellText(x, null, st)));
      const e = d.entry;
      const typing = e.tokens.length > 0;
      const value = defineCells(s.memory, d)[d.r]?.[d.c];
      const bottom = typing ? lineChars(e.tokens, st.decimalMark) : [...(value ? num(value, st) : '0')];
      const cursor = typing ? tokenOffsets(e.tokens, st.decimalMark)[e.cursor] ?? bottom.length : null;
      return { kind: 'grid', title: `${prefix}${d.name}`, cells, sel: { r: d.r, c: d.c }, bottom, cursor };
    }
  }
}

/** A matrix or vector result in its grid, with the selected cell's value on the bottom line. */
function gridBody(sh: Shown, settings: Settings): Body {
  const cells = gridCells(sh.outcome);
  const sel = sh.cell ?? { r: 0, c: 0 };
  const v = cells[sel.r]?.[sel.c];
  const title = sh.outcome.kind === 'matrix' ? 'MatAns' : 'VctAns';
  return {
    kind: 'grid', title, cells: cells.map((row) => row.map((x) => cellText(x, sh, settings))), sel,
    bottom: [...(v ? partText(v, sh, settings) : '')], cursor: null,
  };
}

function calcBodyInner(s: MachineState): Body {
  const c = s.calc;
  const st = s.settings;
  switch (c.mode) {
    case 'define':
      return defineBody(s);
    case 'error':
      return { kind: 'error', title: ERROR_TITLE[c.error?.kind ?? 'Syntax'], hints: ['[AC] :Cancel', '[◀][▶]:Goto'] };
    case 'menu': {
      if (!c.menu) return { kind: 'blank' };
      const more = menuMore(c.menu);
      return { kind: 'list', lines: menuLines(c.menu), small: menuSmall(c.menu), ...more };
    }
    case 'recall': {
      const lines = RECALL_ROWS.map((row) =>
        row.map((v, j) => {
          const t = `${v}=${shortValue(readVar(s.memory, v), st)}`;
          return j < row.length - 1 ? t.padEnd(16) : t;
        }).join(''));
      return { kind: 'list', lines, small: true, up: false, down: false };
    }
    case 'prompt': {
      const p = c.prompt;
      if (!p) return { kind: 'blank' };
      const name = p.vars[p.index] ?? '';
      const head = [...name, '='];
      const e = p.entry;
      const text = isMath(st) ? [...mathText(e.tokens, (t) => tokenText(t, st.decimalMark))] : lineChars(e.tokens, st.decimalMark);
      const before = isMath(st)
        ? [...mathText(e.tokens.slice(0, e.cursor), (t) => tokenText(t, st.decimalMark))].length
        : tokenOffsets(e.tokens, st.decimalMark)[e.cursor] ?? text.length;
      const results = e.tokens.length ? [] : [num(readVar(s.memory, name), st)];
      return { kind: 'calc', input: [...head, ...text], cursor: head.length + before, cursorShape: 'bar', results };
    }
    case 'continue':
      return { kind: 'list', lines: ['Continue:[=]'], small: false, up: false, down: false };
    case 'result': {
      const sh = c.shown;
      if (!sh) return { kind: 'blank' };
      if (sh.outcome.kind === 'matrix' || sh.outcome.kind === 'vector') return gridBody(sh, st);
      if (isMath(st)) {
        const input = [...mathText(sh.tokens, (t) => tokenText(t, st.decimalMark)), ...sh.suffix];
        const math = { tokens: sh.suffix ? [...sh.tokens, ...[...sh.suffix].map((ch) => `chr.${ch}`)] : sh.tokens, cursor: null, decimalMark: st.decimalMark };
        const o = sh.outcome;
        const exactResult = o.kind === 'value' && o.exact && sh.form === 'exact' && sh.engStep === null && !sh.fact && !sh.dms
          ? exactTokens(o.exact, sh.mixed ?? false) : o.kind === 'complex' ? complexTokens(o, sh, st) : undefined;
        return { kind: 'calc', input, cursor: null, cursorShape: 'bar', results: resultLines(sh, st), math, ...(exactResult ? { mathResult: exactResult } : {}) };
      }
      const input = [...lineChars(sh.tokens, st.decimalMark), ...sh.suffix];
      return { kind: 'calc', input, cursor: null, cursorShape: 'bar', results: resultLines(sh, st) };
    }
    default: {
      const e = c.editor;
      if (isMath(st)) {
        const input = [...mathText(e.tokens, (t) => tokenText(t, st.decimalMark))];
        return { kind: 'calc', input, cursor: null, cursorShape: 'bar', results: [], math: { tokens: e.tokens, cursor: e.cursor, decimalMark: st.decimalMark } };
      }
      if (e.tokens.length === 0) return { kind: 'calc', input: [], cursor: 0, cursorShape: cursorShape(e), results: [] };
      const input = lineChars(e.tokens, st.decimalMark);
      const cursor = tokenOffsets(e.tokens, st.decimalMark)[e.cursor] ?? input.length;
      return { kind: 'calc', input, cursor, cursorShape: cursorShape(e), results: [] };
    }
  }
}

function linesOf(b: Body): string[] {
  switch (b.kind) {
    case 'blank': return [];
    case 'calc': return b.input.length || b.results.length ? [b.input.join(''), ...b.results, ...(b.tag ? [b.tag] : [])] : (b.tag ? [b.tag] : []);
    case 'error': return [b.title, ...b.hints];
    case 'list': return [...b.lines];
    case 'appmenu': return [b.name];
    case 'contrast': return ['CONTRAST', `LIGHT ◀ ${b.level} ▶ DARK`];
    case 'grid': return [b.title, ...b.cells.map((r) => r.join(' ')), b.bottom.join('')];
    case 'sheet': return [b.heads.join(' '), ...b.rows.map((r, i) => `${i + 1} ${r.join(' ')}`.trimEnd()), b.bottom.join('')];
    case 'form': return [b.title, ...b.labels.map((l, i) => `${l}:${i === b.sel && b.entry ? b.entry.join('') : b.values[i] ?? ''}`)];
    case 'qr': return [b.count > 1 ? `QR Code ${b.page + 1}/${b.count}` : 'QR Code'];
  }
}

export function screenOf(s: MachineState): ScreenModel {
  const body: Body = s.power === 'on' ? bodyOf(s) : { kind: 'blank' };
  // A QR code fills the whole LCD, so the status bar is not shown under it.
  const indicators = body.kind === 'qr' ? new Set<Indicator>() : indicatorsOf(s);
  return { on: s.power === 'on', indicators, lines: linesOf(body), body, contrast: s.contrast };
}

/** The answer on screen: the result (Pol/Rec pairs joined), the error title, or "". */
/** How answerText joins a result's lines: one number split over rows joins with nothing. */
const JOINER: Partial<Record<Shown['outcome']['kind'], string>> = { solve: '\n', int: '' };

export function answerText(s: MachineState): string {
  if (s.qr) {
    const codes = qrCodesOf(s);
    return codes ? codes.join('\n') : ERROR_TITLE.NotSupportedV3;
  }
  if (s.screen) return screenAnswer(s, s.screen);
  const c = s.calc;
  if (c.mode === 'error') return ERROR_TITLE[c.error?.kind ?? 'Syntax'];
  if (c.mode === 'result' && c.shown) return resultLines(c.shown, s.settings).join(JOINER[c.shown.outcome.kind] ?? ', ');
  return '';
}

/** Plain-text dump of the screen, used by golden tests and debugging. */
export function screenText(s: MachineState): string {
  const m = screenOf(s);
  if (!m.on) return '';
  const status = INDICATOR_ORDER.filter((i) => m.indicators.has(i)).join(' ');
  return [status, ...m.lines].join('\n');
}
