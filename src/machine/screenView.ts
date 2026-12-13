/**
 * Bodies of the app screens of milestone 9: lists, the data editors (a sheet
 * of cells with row numbers and column heads), parameter forms and results.
 */
import type { MachineState } from './machine';
import type { Body } from './view';
import type { Settings } from './settings';
import { ZERO as ZERO_N, type Num } from '../engine/number';
import { ERROR_TITLE } from '../engine/errors';
import { formatNumber } from '../format/number';
import { lineChars, tokenOffsets, tokenText } from '../editor/display';
import type { LineEditor } from '../editor/line';
import { EMPTY_STAT, STAT_TYPES, statValue, type StatName } from '../engine/stats';
import { CalcError } from '../engine/errors';
import { DISTS, distDef } from '../engine/dist';
import {
  LIST_PAGE, TABLE_DEFAULTS, askedParams, distListValues, distParams, statColumns, statMenuItems, statResultNames,
  tableHasG, tableRangeNames, tableValue, type AppScreen,
} from '../apps/screens';
import { SHEET_COLS, SHEET_MENU, SHEET_ROW_COUNT, SHEET_TYPING_MENU, EMPTY_SHEET, cellName, formulaTokens, freeBytes, sheetValue } from '../apps/spreadsheet';
import {
  coefShape, coefValues, ineqFormLines, inequalityLines, ratioSolution, safeSolutions, solutionText, valueText, valueTokens,
} from '../apps/solvers';

const list = (lines: string[], up = false, down = false): Body => ({ kind: 'list', lines, small: false, up, down });

/** A number in a cell: up to 6 significant digits so it fits a column. */
function cellNum(x: Num, st: Settings): string {
  const plain = { ...st, numberFormat: { kind: 'Norm', mode: 1 } as const, engineerSymbol: false };
  const t = formatNumber(x, plain);
  return [...t].length <= 7 ? t : formatNumber(x, { ...plain, numberFormat: { kind: 'Sci', digits: 3 } });
}

const full = (x: Num, st: Settings): string => formatNumber(x, st);

/** The typed entry's characters and cursor offset, or the cell's value with no cursor. */
function bottomOf(e: LineEditor, value: Num | null | undefined, st: Settings): { bottom: string[]; cursor: number | null } {
  if (e.tokens.length) {
    const chars = lineChars(e.tokens, st.decimalMark);
    return { bottom: chars, cursor: tokenOffsets(e.tokens, st.decimalMark)[e.cursor] ?? chars.length };
  }
  return { bottom: value === undefined ? [] : [...(value === null ? 'ERROR' : full(value, st))], cursor: null };
}

const page = <T>(items: readonly T[], p: number): T[] => items.slice(p * LIST_PAGE, (p + 1) * LIST_PAGE);
const pages = (n: number): number => Math.ceil(n / LIST_PAGE);

/** A text label for a statistics value (the same as the token's). */
export const statLabel = (n: StatName): string => tokenText(`stat.${n}`);

export function appScreenBody(s: MachineState, sc: AppScreen): Body {
  const st = s.settings;
  const mem = s.memory;
  const data = mem.stat ?? EMPTY_STAT;
  switch (sc.kind) {
    case 'statType': {
      const items = STAT_TYPES.map((t, i) => `${i + 1}:${t.label}`);
      return list(page(items, sc.page), sc.page > 0, sc.page < pages(items.length) - 1);
    }
    case 'statMenu': {
      const lines = statMenuItems(data.type).map((m, i) => `${i + 1}:${m.label}`);
      return { kind: 'list', lines, small: lines.length > 4, up: false, down: false };
    }
    case 'statEdit': {
      const cols = statColumns(data.type, st.statFrequency);
      const n = data.x.length;
      const rows = Array.from({ length: n + 1 }, (_, r) => cols.map((c) => {
        const v = data[c][r];
        return v === undefined ? '' : cellNum(v, st);
      }));
      const v = data[cols[sc.c] ?? 'x'][sc.r];
      const heads = cols.map((c) => (c === 'f' ? 'Freq' : c));
      return { kind: 'sheet', heads, rows, sel: { r: sc.r, c: sc.c }, ...bottomOf(sc.entry, v ?? undefined, st) };
    }
    case 'statResult': {
      const names = statResultNames(data.type, sc.which);
      const lines = names.map((name) => {
        try {
          return `${statLabel(name)}=${full(statValue(data, st.statFrequency, name), st)}`;
        } catch (e) {
          if (e instanceof CalcError) return `${statLabel(name)}=ERROR`;
          throw e;
        }
      });
      const shown = lines.slice(sc.top, sc.top + LIST_PAGE);
      return list(shown, sc.top > 0, sc.top + LIST_PAGE < lines.length);
    }
    case 'distType': {
      const items = DISTS.map((d, i) => `${i + 1}:${d.label}`);
      return list(page(items, sc.page), sc.page > 0, sc.page < pages(items.length) - 1);
    }
    case 'distMode':
      return list([distDef(sc.type).label, '1:List', '2:Variable']);
    case 'distList': {
      const xs = mem.dist?.xs ?? [];
      const rows = [...xs.map((x) => [cellNum(x, st)]), ['']];
      return { kind: 'sheet', heads: ['x'], rows, sel: { r: sc.r, c: 0 }, ...bottomOf(sc.entry, xs[sc.r], st) };
    }
    case 'distParams': {
      const def = distDef(sc.type);
      const values = distParams(mem, sc.type);
      const asked = askedParams(sc.type, sc.list);
      const typing = sc.entry.tokens.length > 0;
      return {
        kind: 'form', title: def.label,
        labels: asked.map((i) => def.params[i] ?? ''),
        values: asked.map((i) => { const v = values[i]; return v ? full(v, st) : '0'; }),
        sel: sc.sel,
        entry: typing ? lineChars(sc.entry.tokens, st.decimalMark) : null,
        cursor: typing ? tokenOffsets(sc.entry.tokens, st.decimalMark)[sc.entry.cursor] ?? null : null,
      };
    }
    case 'distResult': {
      const def = distDef(sc.type);
      if (!sc.list) return { kind: 'calc', input: [...`${def.result}=`], cursor: null, cursorShape: 'bar', results: [sc.value ? full(sc.value, st) : ''] };
      const xs = mem.dist?.xs ?? [];
      const ps = distListValues(mem, sc.type);
      const rows = xs.map((x, i) => { const p = ps[i]; return [cellNum(x, st), p ? cellNum(p, st) : 'ERROR']; });
      const p = ps[sc.r];
      return { kind: 'sheet', heads: ['x', 'P'], rows, sel: { r: sc.r, c: 1 }, bottom: [...(p ? full(p, st) : 'ERROR')], cursor: null };
    }
    case 'tableFn': {
      const head = [...(sc.which === 0 ? 'f(x)=' : 'g(x)=')];
      const e = sc.entry;
      const text = lineChars(e.tokens, st.decimalMark);
      const at = tokenOffsets(e.tokens, st.decimalMark)[e.cursor] ?? text.length;
      return { kind: 'calc', input: [...head, ...text], cursor: head.length + at, cursorShape: 'bar', results: [] };
    }
    case 'tableRange': {
      const t = mem.table ?? TABLE_DEFAULTS;
      const typing = sc.entry.tokens.length > 0;
      return {
        kind: 'form', title: 'Table Range',
        labels: [...tableRangeNames],
        values: [t.start, t.end, t.step].map((v) => full(v, st)),
        sel: sc.sel,
        entry: typing ? lineChars(sc.entry.tokens, st.decimalMark) : null,
        cursor: typing ? tokenOffsets(sc.entry.tokens, st.decimalMark)[sc.entry.cursor] ?? null : null,
      };
    }
    case 'tableView': {
      const g = tableHasG(st);
      const vals = sc.xs.map((x) => [x, tableValue(mem, st, 'f', x), ...(g ? [tableValue(mem, st, 'g', x)] : [])]);
      const rows = vals.map((row) => row.map((v) => (v ? cellNum(v, st) : 'ERROR')));
      const v = vals[sc.r]?.[sc.c];
      return { kind: 'sheet', heads: ['x', 'f(x)', ...(g ? ['g(x)'] : [])], rows, sel: { r: sc.r, c: sc.c }, ...bottomOf(sc.entry, v, st) };
    }
    case 'error':
      return { kind: 'error', title: ERROR_TITLE[sc.error], hints: ['[AC] :Cancel', '[◀][▶]:Cancel'] };
    default:
      return m10Body(s, sc);
  }
}

const numbered = (items: readonly string[]): string[] => items.map((t, i) => `${i + 1}:${t}`);
const editorChars = (e: LineEditor, st: Settings): string[] => lineChars(e.tokens, st.decimalMark);
const editorCursor = (e: LineEditor, st: Settings): number => tokenOffsets(e.tokens, st.decimalMark)[e.cursor] ?? editorChars(e, st).length;

/** The Spreadsheet grid with the selected cell, and a bottom line given by the caller. */
function sheetGrid(s: MachineState, r: number, c: number, bottom: string[], cursor: number | null): Body {
  const sheet = s.memory.sheet ?? EMPTY_SHEET;
  const rows = Array.from({ length: SHEET_ROW_COUNT }, (_, row) => SHEET_COLS.map((_c, col) => {
    const v = sheetValue(sheet, row, col);
    return v === undefined ? '' : v === null ? 'ERROR' : cellNum(v, s.settings);
  }));
  return { kind: 'sheet', heads: [...SHEET_COLS], rows, sel: { r, c }, bottom, cursor };
}

/** The bottom line of the grid: the entry while typing, else the cell's formula or value (SETUP Show Cell). */
function sheetBottom(s: MachineState, r: number, c: number, entry: LineEditor): { bottom: string[]; cursor: number | null } {
  const st = s.settings;
  if (entry.tokens.length) return { bottom: editorChars(entry, st), cursor: editorCursor(entry, st) };
  const sheet = s.memory.sheet ?? EMPTY_SHEET;
  const f = st.spreadsheetShowCell === 'Formula' ? formulaTokens(sheet.cells[cellName(r, c)]) : null;
  if (f) return { bottom: lineChars(f, st.decimalMark), cursor: null };
  const v = sheetValue(sheet, r, c);
  return { bottom: v === undefined ? [] : [...(v === null ? 'ERROR' : full(v, st))], cursor: null };
}

function m10Body(s: MachineState, sc: AppScreen): Body {
  const st = s.settings;
  const mem = s.memory;
  switch (sc.kind) {
    case 'sheetGrid': {
      const b = sheetBottom(s, sc.r, sc.c, sc.entry);
      return sheetGrid(s, sc.r, sc.c, b.bottom, b.cursor);
    }
    case 'sheetMenu': {
      const items = numbered(sc.typing ? SHEET_TYPING_MENU : SHEET_MENU);
      return list(page(items, sc.page), sc.page > 0, sc.page < pages(items.length) - 1);
    }
    case 'sheetFill': {
      const eds = [sc.formula, sc.range];
      const sel = eds[sc.sel] ?? sc.formula;
      return {
        kind: 'form', title: sc.value ? 'Fill Value' : 'Fill Formula',
        labels: [sc.value ? 'Value' : 'Formula', 'Range'],
        values: [editorChars(sc.formula, st).join(''), sc.range.tokens.length ? editorChars(sc.range, st).join('') : cellName(sc.r, sc.c)],
        sel: sc.sel, entry: editorChars(sel, st), cursor: editorCursor(sel, st),
      };
    }
    case 'sheetFree':
      return list(['Free Space:', `${freeBytes(mem.sheet ?? EMPTY_SHEET)} bytes`]);
    case 'sheetDelAll':
      return list(['Delete All?', '[=] :Yes', '[AC] :Cancel']);
    case 'sheetPaste':
      return sheetGrid(s, sc.r, sc.c, [...`${sc.cut ? 'Cut' : 'Copy'} ${cellName(sc.from.r, sc.from.c)}: [=]Paste`], null);
    case 'sheetGrab': {
      const chars = [...editorChars(sc.back.entry, st), ...cellName(sc.r, sc.c)];
      return sheetGrid(s, sc.r, sc.c, chars, chars.length);
    }
    case 'eqType':
      return list(['1:Simul Equation', '2:Polynomial']);
    case 'eqCount':
      return list(sc.poly ? ['Polynomial', 'Degree?', 'Select 2~4'] : ['Simul Equation', 'Number of Unknowns?', 'Select 2~4']);
    case 'ineqDegree':
      return list(['Inequality', 'Degree?', 'Select 2~4']);
    case 'ineqForm':
      return list(ineqFormLines(sc.deg));
    case 'ratioType':
      return list(['1:A:B=X:D', '2:A:B=C:X']);
    case 'coef': {
      const { rows, heads } = coefShape(sc.key);
      const values = coefValues(mem, sc.key);
      const cells = Array.from({ length: rows }, (_, r) => heads.map((_h, c) => cellNum(values[r * heads.length + c] ?? ZERO_N, st)));
      return { kind: 'sheet', heads, rows: cells, sel: { r: sc.r, c: sc.c }, ...bottomOf(sc.entry, values[sc.r * heads.length + sc.c], st) };
    }
    case 'eqResult': {
      const sol = safeSolutions(s, sc.key)?.[sc.i];
      if (!sol) return { kind: 'blank' };
      if ('message' in sol) return list([sol.message]);
      const tokens = sol.im ? null : valueTokens(sol.re, st);
      return {
        kind: 'calc', input: [...`${sol.label}=`], cursor: null, cursorShape: 'bar', results: [solutionText(sol, st)],
        ...(tokens ? { mathResult: tokens } : {}),
      };
    }
    case 'ineqResult': {
      const lines = inequalityLines(mem, st, sc.key, sc.rel);
      return list(lines.slice(sc.top, sc.top + LIST_PAGE), sc.top > 0, sc.top + LIST_PAGE < lines.length);
    }
    case 'ratioResult': {
      const x = ratioSolution(mem, sc.key);
      const tokens = valueTokens(x, st);
      return { kind: 'calc', input: ['X', '='], cursor: null, cursorShape: 'bar', results: [valueText(x, st)], ...(tokens ? { mathResult: tokens } : {}) };
    }
    default:
      return { kind: 'blank' };
  }
}

/** The answer an app screen shows: an error title, a result list, a distribution value, or the table's f(x) column. */
export function screenAnswer(s: MachineState, sc: AppScreen): string {
  const b = appScreenBody(s, sc);
  switch (sc.kind) {
    case 'error': return ERROR_TITLE[sc.error];
    case 'statResult': {
      const data = s.memory.stat ?? EMPTY_STAT;
      return appScreenBody(s, { ...sc, top: 0 }).kind === 'list'
        ? statResultNames(data.type, sc.which).map((n) => {
          try {
            return `${statLabel(n)}=${full(statValue(data, s.settings.statFrequency, n), s.settings)}`;
          } catch (e) {
            if (e instanceof CalcError) return `${statLabel(n)}=ERROR`;
            throw e;
          }
        }).join(', ') : '';
    }
    case 'distResult':
      if (b.kind === 'calc') return b.results.join('');
      return distListValues(s.memory, sc.type).map((p) => (p ? full(p, s.settings) : 'ERROR')).join(', ');
    case 'sheetGrid': {
      const v = sheetValue(s.memory.sheet ?? EMPTY_SHEET, sc.r, sc.c);
      return v === undefined ? '' : v === null ? 'ERROR' : full(v, s.settings);
    }
    case 'eqResult':
      return (safeSolutions(s, sc.key) ?? []).map((sol) => ('message' in sol ? sol.message : `${sol.label}=${solutionText(sol, s.settings)}`)).join(', ');
    case 'ineqResult':
      return inequalityLines(s.memory, s.settings, sc.key, sc.rel).join(', ');
    case 'ratioResult':
      return `X=${valueText(ratioSolution(s.memory, sc.key), s.settings)}`;
    case 'tableView':
      return sc.xs.map((x) => { const v = tableValue(s.memory, s.settings, 'f', x); return v ? full(v, s.settings) : 'ERROR'; }).join(', ');
    default: return '';
  }
}
