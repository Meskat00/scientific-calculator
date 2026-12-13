/**
 * System screens that sit above the apps (milestone 7): the MENU icon grid,
 * SETUP with its choice screens, the Contrast screen and RESET. Each key
 * press on one of them is a pure transition on the machine state.
 */
import { APPS, type AppId } from '../apps/apps';
import { EMPTY_MEMORY, withoutApp, type Memory } from '../apps/calculate/memory';
import { startScreen } from '../apps/screens';
import { withValues } from '../apps/spreadsheet';
import { INITIAL_CALC, startCalc } from '../apps/calculate/calculate';
import type { KeyFunction, KeyId, Layer } from '../keys/keys';
import { CONTRAST_MAX, CONTRAST_MIN, DEFAULT_SETTINGS, type Settings } from './settings';
import type { MachineState } from './machine';

export type ResetKind = 1 | 2 | 3;

export type SystemScreen =
  | { readonly kind: 'menu'; readonly sel: number; readonly top: number }
  | { readonly kind: 'setup'; readonly page: number }
  | { readonly kind: 'choice'; readonly item: ChoiceId }
  | { readonly kind: 'digits'; readonly format: 'Fix' | 'Sci' | 'Norm' }
  | { readonly kind: 'contrast'; readonly from: 'setup' }
  | { readonly kind: 'reset' }
  | { readonly kind: 'resetAsk'; readonly what: ResetKind }
  | { readonly kind: 'resetDone'; readonly what: ResetKind };

/** MENU grid: 4 icons to a row, 2 rows on screen. */
export const MENU_COLS = 4;
export const MENU_ROWS_SHOWN = 2;
const MENU_ROWS = Math.ceil(APPS.length / MENU_COLS);

/** Shortcut label drawn on each icon, in menu order. */
export const MENU_LABELS: readonly string[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'A', 'B', 'C'];

interface Choice {
  readonly label: string;
  /** The changed settings; or `next`, a follow-up screen (Number Format, Spreadsheet). */
  readonly pick?: (s: Settings) => Settings;
  readonly next?: SystemScreen;
}

export type ChoiceId =
  | 'io' | 'angle' | 'format' | 'eng' | 'frac' | 'complex' | 'stat' | 'sheet' | 'sheetAuto' | 'sheetCell'
  | 'eqn' | 'table' | 'mark' | 'sep' | 'font' | 'qr';

interface ChoiceDef {
  readonly title?: string;
  readonly choices: readonly Choice[];
}

const set = <K extends keyof Settings>(key: K, value: Settings[K]) => (s: Settings): Settings => ({ ...s, [key]: value });
const onOff = (key: 'engineerSymbol' | 'statFrequency' | 'spreadsheetAutoCalc' | 'equationComplexRoots' | 'digitSeparator'): readonly Choice[] => [
  { label: 'On', pick: set(key, true) },
  { label: 'Off', pick: set(key, false) },
];

/** The choice screens behind each SETUP item. */
export const CHOICES: Readonly<Record<ChoiceId, ChoiceDef>> = {
  io: {
    choices: (['MathI/MathO', 'MathI/DecimalO', 'LineI/LineO', 'LineI/DecimalO'] as const).map((v) => ({ label: v, pick: set('inputOutput', v) })),
  },
  angle: {
    choices: [
      { label: 'Degree', pick: set('angleUnit', 'Deg') },
      { label: 'Radian', pick: set('angleUnit', 'Rad') },
      { label: 'Gradian', pick: set('angleUnit', 'Gra') },
    ],
  },
  format: {
    choices: [
      { label: 'Fix', next: { kind: 'digits', format: 'Fix' } },
      { label: 'Sci', next: { kind: 'digits', format: 'Sci' } },
      { label: 'Norm', next: { kind: 'digits', format: 'Norm' } },
    ],
  },
  eng: { choices: onOff('engineerSymbol') },
  frac: {
    choices: [
      { label: 'ab/c', pick: set('fractionResult', 'ab/c') },
      { label: 'd/c', pick: set('fractionResult', 'd/c') },
    ],
  },
  complex: {
    choices: [
      { label: 'a+bi', pick: set('complex', 'a+bi') },
      { label: 'r∠θ', pick: set('complex', 'r∠θ') },
    ],
  },
  stat: { title: 'Frequency?', choices: onOff('statFrequency') },
  sheet: {
    choices: [
      { label: 'Auto Calc', next: { kind: 'choice', item: 'sheetAuto' } },
      { label: 'Show Cell', next: { kind: 'choice', item: 'sheetCell' } },
    ],
  },
  sheetAuto: { title: 'Auto Calc', choices: onOff('spreadsheetAutoCalc') },
  sheetCell: {
    title: 'Show Cell',
    choices: [
      { label: 'Formula', pick: set('spreadsheetShowCell', 'Formula') },
      { label: 'Value', pick: set('spreadsheetShowCell', 'Value') },
    ],
  },
  eqn: { title: 'Complex Roots', choices: onOff('equationComplexRoots') },
  table: {
    choices: [
      { label: 'f(x)', pick: set('table', 'f(x)') },
      { label: 'f(x),g(x)', pick: set('table', 'f(x),g(x)') },
    ],
  },
  mark: {
    choices: [
      { label: 'Dot', pick: set('decimalMark', 'Dot') },
      { label: 'Comma', pick: set('decimalMark', 'Comma') },
    ],
  },
  sep: { choices: onOff('digitSeparator') },
  font: {
    choices: [
      { label: 'Normal Font', pick: set('multiLineFont', 'Normal') },
      { label: 'Small Font', pick: set('multiLineFont', 'Small') },
    ],
  },
  qr: {
    choices: [
      { label: 'Version 3', pick: set('qrCode', 'Version 3') },
      { label: 'Version 11', pick: set('qrCode', 'Version 11') },
    ],
  },
};

interface SetupItem {
  readonly label: string;
  readonly open: SystemScreen;
}

/** SETUP pages, four items to a page (Contrast as 4.3). */
export const SETUP_PAGES: readonly (readonly SetupItem[])[] = [
  [
    { label: 'Input/Output', open: { kind: 'choice', item: 'io' } },
    { label: 'Angle Unit', open: { kind: 'choice', item: 'angle' } },
    { label: 'Number Format', open: { kind: 'choice', item: 'format' } },
    { label: 'Engineer Symbol', open: { kind: 'choice', item: 'eng' } },
  ],
  [
    { label: 'Fraction Result', open: { kind: 'choice', item: 'frac' } },
    { label: 'Complex', open: { kind: 'choice', item: 'complex' } },
    { label: 'Statistics', open: { kind: 'choice', item: 'stat' } },
    { label: 'Spreadsheet', open: { kind: 'choice', item: 'sheet' } },
  ],
  [
    { label: 'Equation/Func', open: { kind: 'choice', item: 'eqn' } },
    { label: 'Table', open: { kind: 'choice', item: 'table' } },
    { label: 'Decimal Mark', open: { kind: 'choice', item: 'mark' } },
    { label: 'Digit Separator', open: { kind: 'choice', item: 'sep' } },
  ],
  [
    { label: 'MultiLine Font', open: { kind: 'choice', item: 'font' } },
    { label: 'QR Code', open: { kind: 'choice', item: 'qr' } },
    { label: 'Contrast', open: { kind: 'contrast', from: 'setup' } },
  ],
];

export const RESET_NAMES: Readonly<Record<ResetKind, string>> = { 1: 'Setup Data', 2: 'Memory', 3: 'Initialize All' };

const resetTitle = (n: ResetKind): string => (n === 3 ? RESET_NAMES[3] : `Reset ${RESET_NAMES[n]}`);

/** Number keys 1–9 (and 0) as numbers; null for any other key. */
function digitOf(fn: KeyFunction | null): number | null {
  const m = fn ? /^digit\.(\d)$/.exec(fn.id) : null;
  return m ? Number(m[1]) : null;
}

/** The app a key selects from the MENU grid (its shortcut), if any. */
function shortcutApp(key: KeyId, layer: Layer): number {
  return layer === 'primary' ? APPS.findIndex((a) => a.shortcut === key) : -1;
}

/** Open a system screen from an app key (MENU, SETUP, RESET). */
export function openSystem(s: MachineState, fnId: string): MachineState | null {
  switch (fnId) {
    case 'menu': {
      const sel = Math.max(0, APPS.findIndex((a) => a.id === s.app));
      return { ...s, system: { kind: 'menu', sel, top: scrollTop(sel, 0) } };
    }
    case 'setup':
      return { ...s, system: { kind: 'setup', page: 0 } };
    case 'reset':
      return { ...s, system: { kind: 'reset' } };
    default:
      return null;
  }
}

function scrollTop(sel: number, top: number): number {
  const row = Math.floor(sel / MENU_COLS);
  if (row < top) return row;
  if (row > top + MENU_ROWS_SHOWN - 1) return row - MENU_ROWS_SHOWN + 1;
  return top;
}

/** Enter an app: clears its history and input. */
export function enterApp(s: MachineState, app: AppId): MachineState {
  // Leaving Statistics clears its data.
  // Leaving the Spreadsheet clears its cells too.
  const leaving = app === s.app ? null : s.app === 'statistics' ? 'stat' : s.app === 'spreadsheet' ? 'sheet' : null;
  const memory = leaving ? withoutApp(s.memory, leaving) : s.memory;
  return { ...s, system: null, app, calc: startCalc(app), memory, screen: startScreen(app, memory) };
}

/** Settings changed in SETUP; a new Input/Output clears the input and history. */
function withSettings(s: MachineState, settings: Settings): MachineState {
  const ioChanged = settings.inputOutput !== s.settings.inputOutput;
  // A new Frequency setting clears the statistics editor; a new Table setting starts Table over.
  let memory = settings.statFrequency !== s.settings.statFrequency ? withoutApp(s.memory, 'stat') : s.memory;
  let screen = s.screen;
  if (s.app === 'statistics' && memory !== s.memory) screen = startScreen('statistics', memory);
  if (s.app === 'table' && (ioChanged || settings.table !== s.settings.table)) {
    memory = withoutApp(memory, 'table');
    screen = startScreen('table', memory);
  }
  // Turning Auto Calc on recalculates the sheet.
  if (settings.spreadsheetAutoCalc && !s.settings.spreadsheetAutoCalc && memory.sheet) {
    memory = { ...memory, sheet: withValues(memory.sheet.cells, memory, settings) };
  }
  return { ...s, system: null, settings, memory, screen, calc: ioChanged ? INITIAL_CALC : s.calc };
}

function doReset(s: MachineState, what: ResetKind): MachineState {
  // Contrast and the Ran# seed are never reset.
  const memory: Memory = { ...EMPTY_MEMORY, seed: s.memory.seed };
  switch (what) {
    case 1: return { ...s, settings: DEFAULT_SETTINGS, calc: INITIAL_CALC, screen: startScreen(s.app, s.memory) };
    case 2: return { ...s, memory, calc: INITIAL_CALC, screen: startScreen(s.app, memory) };
    case 3: return { ...s, settings: DEFAULT_SETTINGS, memory, app: 'calculate', calc: INITIAL_CALC, screen: null };
  }
}

/** One key press while a system screen is open. */
export function systemPress(s: MachineState, key: KeyId, layer: Layer, fn: KeyFunction | null): MachineState {
  const sys = s.system;
  if (!sys) return s;
  const id = fn?.id ?? '';
  const close: MachineState = { ...s, system: null };
  // SETUP and MENU open from each other; SHIFT 9 opens RESET from MENU.
  if (id === 'setup' && sys.kind !== 'setup') return { ...s, system: { kind: 'setup', page: 0 } };
  if (id === 'setup') return close;
  if (id === 'menu' && sys.kind !== 'menu') return openSystem(s, 'menu') ?? s;

  switch (sys.kind) {
    case 'menu': {
      if (id === 'ac' || id === 'menu') return close;
      const pick = shortcutApp(key, layer);
      const app = APPS[pick];
      if (app) return enterApp(s, app.id);
      if (id === 'eq') return enterApp(s, (APPS[sys.sel] ?? APPS[0])?.id ?? 'calculate');
      const moves: Record<string, number> = { 'cursor.left': -1, 'cursor.right': 1, 'cursor.up': -MENU_COLS, 'cursor.down': MENU_COLS };
      const d = moves[id];
      if (d === undefined) return s;
      let sel = sys.sel + d;
      // Left and right run on through the rows; up and down stop at the edges.
      if (Math.abs(d) === 1) sel = (sel + APPS.length) % APPS.length;
      else if (sel < 0 || sel >= APPS.length) return s;
      return { ...s, system: { kind: 'menu', sel, top: scrollTop(sel, sys.top) } };
    }
    case 'setup': {
      if (id === 'ac') return close;
      if (id === 'cursor.down') return { ...s, system: { kind: 'setup', page: (sys.page + 1) % SETUP_PAGES.length } };
      if (id === 'cursor.up') return { ...s, system: { kind: 'setup', page: (sys.page + SETUP_PAGES.length - 1) % SETUP_PAGES.length } };
      const n = digitOf(fn);
      const item = n !== null && n >= 1 ? SETUP_PAGES[sys.page]?.[n - 1] : undefined;
      return item ? { ...s, system: item.open } : s;
    }
    case 'choice': {
      if (id === 'ac') return close;
      const n = digitOf(fn);
      const choice = n !== null && n >= 1 ? CHOICES[sys.item].choices[n - 1] : undefined;
      if (!choice) return s;
      if (choice.next) return { ...s, system: choice.next };
      return choice.pick ? withSettings(s, choice.pick(s.settings)) : s;
    }
    case 'digits': {
      if (id === 'ac') return close;
      const n = digitOf(fn);
      if (n === null) return s;
      if (sys.format === 'Norm') return n === 1 || n === 2 ? withSettings(s, { ...s.settings, numberFormat: { kind: 'Norm', mode: n } }) : s;
      return withSettings(s, { ...s.settings, numberFormat: { kind: sys.format, digits: n } });
    }
    case 'contrast': {
      if (id === 'ac' || id === 'eq') return close;
      if (id === 'cursor.left') return { ...s, contrast: Math.max(CONTRAST_MIN, s.contrast - 1) };
      if (id === 'cursor.right') return { ...s, contrast: Math.min(CONTRAST_MAX, s.contrast + 1) };
      return s;
    }
    case 'reset': {
      if (id === 'ac') return close;
      const n = digitOf(fn);
      return n === 1 || n === 2 || n === 3 ? { ...s, system: { kind: 'resetAsk', what: n } } : s;
    }
    case 'resetAsk': {
      if (id === 'ac') return close;
      if (id === 'eq') return { ...doReset(s, sys.what), system: { kind: 'resetDone', what: sys.what } };
      return s;
    }
    case 'resetDone':
      return id === 'ac' ? close : s;
  }
}

/** Text lines of a system screen (tests, screen readers, and list-style screens). */
export function systemLines(sys: SystemScreen, s: MachineState): { lines: string[]; up: boolean; down: boolean } {
  switch (sys.kind) {
    case 'menu':
      return { lines: [APPS[sys.sel]?.name ?? ''], up: false, down: false };
    case 'setup': {
      const page = SETUP_PAGES[sys.page] ?? [];
      return { lines: page.map((it, i) => `${i + 1}:${it.label}`), up: sys.page > 0, down: sys.page < SETUP_PAGES.length - 1 };
    }
    case 'choice': {
      const def = CHOICES[sys.item];
      const lines = def.choices.map((c, i) => `${i + 1}:${c.label}`);
      return { lines: def.title ? [def.title, ...lines] : lines, up: false, down: false };
    }
    case 'digits':
      return { lines: [sys.format === 'Norm' ? 'Norm 1~2?' : `${sys.format} 0~9?`], up: false, down: false };
    case 'contrast':
      return { lines: ['CONTRAST', `LIGHT ◀ ${s.contrast} ▶ DARK`, '[AC] :Cancel'], up: false, down: false };
    case 'reset':
      return { lines: ([1, 2, 3] as const).map((n) => `${n}:${RESET_NAMES[n]}`), up: false, down: false };
    case 'resetAsk':
      return { lines: [`${resetTitle(sys.what)}?`, '', 'Yes      :[=]', 'Cancel   :[AC]'], up: false, down: false };
    case 'resetDone':
      return { lines: [resetTitle(sys.what), '', 'Press [AC] Key'], up: false, down: false };
  }
}

/** Rows of the MENU grid, used by the renderer. */
export const MENU_ROW_COUNT = MENU_ROWS;
