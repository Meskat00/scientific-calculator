/**
 * The Calculate app's OPTN menu and its submenus.
 * Number keys pick an item; ▲/▼ turn pages; AC or OPTN closes the menu.
 */
import { CONST_CATEGORIES, CONV_CATEGORIES } from '../../engine/consts';

/** OPTN and its submenus, CONST (SHIFT 7) and CONV (SHIFT 8) with a submenu per category. */
export type MenuId = 'optn' | 'hyp' | 'angle' | 'eng' | 'const' | 'conv' | `const.${number}` | `conv.${number}`
  | 'optn.complex' | 'optn.baseN' | 'optn.matrix' | 'optn.vector'
  | 'optn.stat1' | 'optn.stat2' | 'optn.statq' | 'stat1.sum' | 'stat1.var' | 'stat1.minmax' | 'stat1.norm'
  | 'stat2.sum' | 'stat2.var' | 'stat2.minmax' | 'stat2.reg' | 'statq.reg';

export interface MenuState {
  readonly id: MenuId;
  readonly page: number;
}

interface Item {
  readonly label: string;
  /** Tokens typed, or a submenu to open. */
  readonly tokens?: readonly string[];
  readonly open?: MenuId;
  /** A screen to open instead of typing: Define/Edit Matrix or Vector. */
  readonly action?: string;
}

interface MenuDef {
  /** Items per page, and how many columns a page draws in. */
  readonly pages: readonly (readonly Item[])[];
  readonly columns: number;
  /** Drawn in the small font, for long lists. */
  readonly small?: boolean;
  /** Items numbered on through every page; a number key picks from any page (the Statistics OPTN lists). */
  readonly continuous?: boolean;
}

/** Split items into pages of at most nine, since number keys 1–9 pick them. */
function paged(items: readonly Item[]): Item[][] {
  const out: Item[][] = [];
  for (let i = 0; i < items.length; i += 9) out.push(items.slice(i, i + 9));
  return out;
}

const categoryMenus = (prefix: 'const' | 'conv', cats: readonly { name: string; items: readonly { id: string; symbol?: string; label?: string }[] }[]):
  Record<string, MenuDef> => ({
  [prefix]: { columns: 1, small: true, pages: paged(cats.map((c, i) => ({ label: c.name, open: `${prefix}.${i}` as MenuId }))) },
  ...Object.fromEntries(cats.map((c, i) => [`${prefix}.${i}`, {
    columns: 2, small: true, pages: paged(c.items.map((k) => ({ label: k.symbol ?? k.label ?? '', tokens: [k.id] }))),
  }])),
});

const ENG_SYMBOLS: readonly [string, string][] = [
  ['m', 'sym.m'], ['μ', 'sym.u'], ['n', 'sym.n'], ['p', 'sym.p'], ['f', 'sym.f'], ['k', 'sym.k'],
  ['M', 'sym.M'], ['G', 'sym.G'], ['T', 'sym.T'], ['P', 'sym.P'], ['E', 'sym.E'],
];

const t = (label: string, token: string): Item => ({ label, tokens: [token] });
const st = (label: string, name: string): Item => t(label, `stat.${name}`);
const SUM1 = [st('Σx', 'sx'), st('Σx²', 'sx2')];
const VAR1 = [st('n', 'n'), st('x\u0304', 'xbar'), st('σ²x', 'varx'), st('σx', 'sdx'), st('s²x', 'svarx'), st('sx', 'ssdx')];
const MINMAX1 = [st('min(x)', 'minx'), st('max(x)', 'maxx')];

/** Statistics on the calculation screen (M9): its OPTN and value menus, per kind of data. */
const STAT_MENUS: Readonly<Record<string, MenuDef>> = {
  'optn.stat1': {
    columns: 1, continuous: true,
    pages: [[
      { label: 'Select Type', action: 'stat.type' }, { label: 'Data', action: 'stat.data' },
      { label: '1-Variable Calc', action: 'stat.calc' }, { label: 'Summation', open: 'stat1.sum' },
    ], [
      { label: 'Variable', open: 'stat1.var' }, { label: 'Min/Max', open: 'stat1.minmax' }, { label: 'Norm Dist', open: 'stat1.norm' },
    ]],
  },
  'optn.stat2': {
    columns: 1, continuous: true,
    pages: [[
      { label: 'Select Type', action: 'stat.type' }, { label: 'Data', action: 'stat.data' },
      { label: '2-Variable Calc', action: 'stat.calc' }, { label: 'Regression Calc', action: 'stat.reg' },
    ], [
      { label: 'Summation', open: 'stat2.sum' }, { label: 'Variable', open: 'stat2.var' },
      { label: 'Min/Max', open: 'stat2.minmax' }, { label: 'Regression', open: 'stat2.reg' },
    ]],
  },
  'optn.statq': {
    columns: 1, continuous: true,
    pages: [[
      { label: 'Select Type', action: 'stat.type' }, { label: 'Data', action: 'stat.data' },
      { label: '2-Variable Calc', action: 'stat.calc' }, { label: 'Regression Calc', action: 'stat.reg' },
    ], [
      { label: 'Summation', open: 'stat2.sum' }, { label: 'Variable', open: 'stat2.var' },
      { label: 'Min/Max', open: 'stat2.minmax' }, { label: 'Regression', open: 'statq.reg' },
    ]],
  },
  'stat1.sum': { columns: 2, pages: [SUM1] },
  'stat1.var': { columns: 2, pages: [VAR1] },
  'stat1.minmax': { columns: 2, pages: [[...MINMAX1, st('Q₁', 'q1'), st('Med', 'med'), st('Q₃', 'q3')]] },
  'stat1.norm': { columns: 2, pages: [[t('P(', 'normp'), t('Q(', 'normq'), t('R(', 'normr'), t('▶t', 'tnorm')]] },
  'stat2.sum': {
    columns: 2,
    pages: [[...SUM1, st('Σy', 'sy'), st('Σy²', 'sy2'), st('Σxy', 'sxy'), st('Σx³', 'sx3'), st('Σx²y', 'sx2y'), st('Σx⁴', 'sx4')]],
  },
  'stat2.var': {
    columns: 2,
    pages: [VAR1, [st('y\u0304', 'ybar'), st('σ²y', 'vary'), st('σy', 'sdy'), st('s²y', 'svary'), st('sy', 'ssdy')]],
  },
  'stat2.minmax': { columns: 2, pages: [[...MINMAX1, st('min(y)', 'miny'), st('max(y)', 'maxy')]] },
  'stat2.reg': { columns: 2, pages: [[st('a', 'a'), st('b', 'b'), st('r', 'r'), t('x\u0302', 'xhat'), t('y\u0302', 'yhat')]] },
  'statq.reg': { columns: 2, pages: [[st('a', 'a'), st('b', 'b'), st('c', 'c'), t('x\u0302₁', 'xhat1'), t('x\u0302₂', 'xhat2'), t('y\u0302', 'yhat')]] },
};

export const MENUS: Readonly<Record<string, MenuDef>> = {
  ...STAT_MENUS,
  ...categoryMenus('const', CONST_CATEGORIES),
  ...categoryMenus('conv', CONV_CATEGORIES),
  optn: {
    columns: 1,
    pages: [[
      { label: 'Hyperbolic Func', open: 'hyp' },
      { label: 'Angle Unit', open: 'angle' },
      // Shown whatever the Engineer Symbol setting.
      { label: 'Engineer Symbol', open: 'eng' },
    ]],
  },
  hyp: {
    columns: 2,
    pages: [[
      { label: 'sinh', tokens: ['sinh'] }, { label: 'cosh', tokens: ['cosh'] },
      { label: 'tanh', tokens: ['tanh'] }, { label: 'sinh⁻¹', tokens: ['asinh'] },
      { label: 'cosh⁻¹', tokens: ['acosh'] }, { label: 'tanh⁻¹', tokens: ['atanh'] },
    ]],
  },
  angle: {
    columns: 1,
    pages: [[
      { label: '°', tokens: ['angle.deg'] }, { label: 'ʳ', tokens: ['angle.rad'] }, { label: 'ᵍ', tokens: ['angle.gra'] },
    ]],
  },
  eng: {
    columns: 3,
    pages: [
      ENG_SYMBOLS.slice(0, 9).map(([label, t]) => ({ label, tokens: [t] })),
      ENG_SYMBOLS.slice(9).map(([label, t]) => ({ label, tokens: [t] })),
    ],
  },
  // Milestone 8 apps.
  'optn.complex': {
    columns: 1,
    pages: [
      [
        { label: 'Argument', tokens: ['arg'] }, { label: 'Conjugate', tokens: ['conjg'] },
        { label: 'Real Part', tokens: ['repart'] }, { label: 'Imaginary Part', tokens: ['impart'] },
      ],
      [{ label: '▶r∠θ', tokens: ['topolar'] }, { label: '▶a+bi', tokens: ['torect'] }, { label: '∠', tokens: ['polar'] }],
    ],
  },
  'optn.baseN': {
    columns: 2,
    pages: [
      [{ label: 'd', tokens: ['pfx.d'] }, { label: 'h', tokens: ['pfx.h'] }, { label: 'b', tokens: ['pfx.b'] }, { label: 'o', tokens: ['pfx.o'] }],
      [
        { label: 'and', tokens: ['and'] }, { label: 'or', tokens: ['or'] }, { label: 'xor', tokens: ['xor'] },
        { label: 'xnor', tokens: ['xnor'] }, { label: 'Not', tokens: ['not'] }, { label: 'Neg', tokens: ['bnneg'] },
      ],
    ],
  },
  'optn.matrix': {
    columns: 2,
    small: true,
    pages: [
      [
        { label: 'Define Matrix', action: 'define.mat' }, { label: 'Edit Matrix', action: 'edit.mat' },
        { label: 'MatA', tokens: ['mat.A'] }, { label: 'MatB', tokens: ['mat.B'] },
        { label: 'MatC', tokens: ['mat.C'] }, { label: 'MatD', tokens: ['mat.D'] },
        { label: 'MatAns', tokens: ['mat.Ans'] }, { label: 'Determinant', tokens: ['det'] },
        { label: 'Transposition', tokens: ['trn'] },
      ],
      [{ label: 'Identity', tokens: ['identity'] }],
    ],
  },
  'optn.vector': {
    columns: 2,
    small: true,
    pages: [
      [
        { label: 'Define Vector', action: 'define.vct' }, { label: 'Edit Vector', action: 'edit.vct' },
        { label: 'VctA', tokens: ['vct.A'] }, { label: 'VctB', tokens: ['vct.B'] },
        { label: 'VctC', tokens: ['vct.C'] }, { label: 'VctD', tokens: ['vct.D'] },
        { label: 'VctAns', tokens: ['vct.Ans'] }, { label: 'Dot Product', tokens: ['vdot'] },
      ],
      [{ label: 'Angle', tokens: ['vangle'] }, { label: 'Unit Vector', tokens: ['unitv'] }],
    ],
  },
};

/** The OPTN menu each app opens. */
export const OPTN_OF: Readonly<Record<string, MenuId>> = {
  complex: 'optn.complex', baseN: 'optn.baseN', matrix: 'optn.matrix', vector: 'optn.vector',
};

export type MenuResult =
  | { readonly kind: 'none' }
  | { readonly kind: 'menu'; readonly menu: MenuState }
  | { readonly kind: 'type'; readonly tokens: readonly string[] }
  | { readonly kind: 'action'; readonly action: string };

const EMPTY_MENU: MenuDef = { pages: [[]], columns: 1 };
const menuDef = (id: MenuId): MenuDef => MENUS[id] ?? EMPTY_MENU;

export function menuSelect(m: MenuState, fnId: string): MenuResult {
  const def = menuDef(m.id);
  if (fnId === 'cursor.down' && m.page < def.pages.length - 1) return { kind: 'menu', menu: { ...m, page: m.page + 1 } };
  if (fnId === 'cursor.up' && m.page > 0) return { kind: 'menu', menu: { ...m, page: m.page - 1 } };
  const d = /^digit\.(\d)$/.exec(fnId);
  if (!d) return { kind: 'none' };
  const item = def.continuous ? def.pages.flat()[Number(d[1]) - 1] : def.pages[m.page]?.[Number(d[1]) - 1];
  if (!item) return { kind: 'none' };
  if (item.open) return { kind: 'menu', menu: { id: item.open, page: 0 } };
  if (item.action) return { kind: 'action', action: item.action };
  return { kind: 'type', tokens: item.tokens ?? [] };
}

/** Menu text lines: "n:label" items laid out in the menu's columns. */
export function menuLines(m: MenuState): string[] {
  const def = menuDef(m.id);
  const first = def.continuous ? def.pages.slice(0, m.page).reduce((n, p) => n + p.length, 0) : 0;
  const items = (def.pages[m.page] ?? []).map((it, i) => `${first + i + 1}:${it.label}`);
  // Columns are as wide as the longest item in them, plus a space (at least the usual width).
  const widest = (w: number, t: string, i: number): number => (i % def.columns < def.columns - 1 && t.length + 1 > w ? t.length + 1 : w);
  const width = items.reduce(widest, def.small ? 15 : def.columns === 3 ? 6 : 9);
  const out: string[] = [];
  for (let i = 0; i < items.length; i += def.columns) {
    const row = items.slice(i, i + def.columns);
    out.push(row.map((t, j) => (j < row.length - 1 ? t.padEnd(width) : t)).join(''));
  }
  return out;
}

/** Whether a page above / below exists, for the ▲▼ marks. */
export const menuMore = (m: MenuState): { up: boolean; down: boolean } => ({
  up: m.page > 0,
  down: m.page < menuDef(m.id).pages.length - 1,
});

export const menuSmall = (m: MenuState): boolean => menuDef(m.id).small ?? false;
