/**
 * The Calculate app: the input line, results,
 * Ans and PreAns, STO, RECALL, M+ and M−, history, multi-statements,
 * OPTN menus and the error screen with Goto. A pure transition
 * (calc, memory, key press) → (calc, memory).
 */
import { CalcError, NotYetError, type ErrorKind } from '../../engine/errors';
import { evaluate, evaluateStatement, type Env, type Outcome } from '../../engine/evaluate';
import { asRat, exactMode, exactOf, showable } from '../../engine/exact';
import { factorText } from '../../engine/fact';
import { Rng } from '../../engine/random';
import { D, add, store, sub, type Num } from '../../engine/number';
import { dmsShowable } from '../../format/dms';
import type { Node } from '../../parser/parser';
import { nextEngStep } from '../../format/number';
import { parse } from '../../parser/parser';
import type { Settings } from '../../machine/settings';
import type { KeyId } from '../../keys/keys';
import { VARIABLE_KEYS } from '../../keys/keys';
import { EMPTY_LINE, del, editorOf, insert, moveLeft, moveRight, toggleInsert, type LineEditor } from '../../editor/line';
import { isMarker as isMarkerToken, insertTemplate, mathDel, mathInsert, mathLeft, mathRight, mathVertical, TEMPLATE_KEYS, TEMPLATES, toParserTokens } from '../../editor/math';
import { allVars, imagOf, pushAns, readVar, storeMat, storeVar, storeVct, type Memory } from './memory';
import { OPTN_OF, menuSelect, type MenuId, type MenuState } from './menus';
import type { AppId } from '../apps';
import { evaluateComplex, formRequest } from '../../engine/complex';
import { evaluateBaseN, joinLiterals, type Base } from '../../engine/basen';
import { evaluateMatrix, evaluateVector, type Mat } from '../../engine/linalg';
import { recognise } from '../../engine/exact';

/** A calculation on screen: its input, what it gave, and how it is shown. */
export interface Shown {
  readonly tokens: readonly string[];
  readonly outcome: Outcome;
  /** Text after the input line: "→A", "M+", "M−", or "". */
  readonly suffix: string;
  /** ENG step chosen with ENG / ←, or null for the normal format. */
  readonly engStep: number | null;
  /** Index of the statement whose result is shown (multi-statements). */
  readonly statement: number;
  /** More statements follow: Disp is lit and = shows the next one. */
  readonly disp: boolean;
  /** Index in history when scrolled there with ▲/▼, else null. */
  readonly historyIndex: number | null;
  /** Shown as its exact form (fraction, surd, π) or as a decimal (S⇔D toggles). */
  readonly form?: 'exact' | 'decimal';
  /** Fractions as mixed (a b/c) rather than improper (d/c). */
  readonly mixed?: boolean;
  /** Shown as degrees, minutes and seconds (°′″ toggles). */
  readonly dms?: boolean;
  /** FACT: the prime factors shown in place of the value, or null. */
  readonly fact?: string | null;
  /** Came from CALC or SOLVE: CALC, SOLVE or = asks for the variables again. */
  readonly from?: 'calc' | 'solve';
  /** Matrix and Vector results: the selected cell of the grid. */
  readonly cell?: { readonly r: number; readonly c: number };
}

/** Define/Edit Matrix and Define/Edit Vector. */
export interface DefineState {
  readonly kind: 'mat' | 'vct';
  readonly purpose: 'define' | 'edit';
  /** Choosing the variable, its size, then editing its cells. */
  readonly step: 'name' | 'rows' | 'cols' | 'dim' | 'cells';
  readonly name: string;
  readonly rows: number;
  /** Columns; a vector is one row of 2 or 3 cells. */
  readonly cols: number;
  readonly r: number;
  readonly c: number;
  /** What is being typed for the selected cell. */
  readonly entry: LineEditor;
}

/** CALC and SOLVE ask for each variable in turn. */
export interface Prompt {
  readonly kind: 'calc' | 'solve';
  /** The whole input, as typed. */
  readonly tokens: readonly string[];
  /** Variables asked for, in order; SOLVE asks for the unknown last, as its first guess. */
  readonly vars: readonly string[];
  readonly index: number;
  /** What is typed for the variable being asked; empty keeps its value. */
  readonly entry: LineEditor;
}

export interface HistoryEntry {
  readonly tokens: readonly string[];
  readonly outcome: Outcome;
}

export interface CalcError_ {
  readonly kind: ErrorKind;
  readonly tokens: readonly string[];
  /** Token index of the fault, or null. */
  readonly pos: number | null;
}

export type CalcMode = 'edit' | 'result' | 'error' | 'menu' | 'recall' | 'prompt' | 'continue' | 'define';

export interface CalcState {
  readonly mode: CalcMode;
  readonly editor: LineEditor;
  readonly shown: Shown | null;
  readonly error: CalcError_ | null;
  readonly menu: MenuState | null;
  /** Mode to return to when a menu or RECALL closes. */
  readonly back: 'edit' | 'result';
  readonly history: readonly HistoryEntry[];
  /** MathI UNDO: the editor before the last change, or null. */
  readonly undo?: LineEditor | null;
  /** CALC or SOLVE asking for a variable. */
  readonly prompt?: Prompt | null;
  /** SOLVE stopped after a round of iterations: the input and where it got to (Continue: [=]). */
  readonly solving?: { readonly tokens: readonly string[]; readonly unknown: string; readonly x: Num } | null;
  /** The app this screen belongs to (set by calcPress); Calculate when absent. */
  readonly app?: AppId;
  /** Base-N: the base numbers are typed and shown in (Dec when absent). */
  readonly base?: Base;
  /** Define/Edit Matrix or Vector. */
  readonly define?: DefineState | null;
}

export const HISTORY_MAX = 30;

export const INITIAL_CALC: CalcState = {
  mode: 'edit', editor: EMPTY_LINE, shown: null, error: null, menu: null, back: 'edit', history: [],
};

/** How an app's screen starts: Matrix and Vector open on Define (choose a variable). */
export function startCalc(app: AppId): CalcState {
  if (app === 'matrix' || app === 'vector') return { ...INITIAL_CALC, app, mode: 'define', define: newDefine(app === 'matrix' ? 'mat' : 'vct', 'define') };
  return app === 'calculate' ? INITIAL_CALC : { ...INITIAL_CALC, app };
}

const newDefine = (kind: 'mat' | 'vct', purpose: 'define' | 'edit'): DefineState =>
  ({ kind, purpose, step: 'name', name: 'A', rows: 1, cols: 1, r: 0, c: 0, entry: EMPTY_LINE });

/** Key functions that act on a result as their left operand: they start with Ans. */
const ANS_OPERATORS = new Set([
  'add', 'sub', 'mul', 'div', 'power', 'xroot', 'square', 'cube', 'inverse', 'factorial', 'npr', 'ncr',
  'frac', 'percent', 'angle.deg', 'angle.rad', 'angle.gra',
  'topolar', 'torect', 'polar', 'vdot', 'and', 'or', 'xor', 'xnor',
]);

/** Function ids that type tokens into the input. */
function inputTokens(id: string): string[] | null {
  if (/^(digit|var|sym|angle|const|conv|hex|pfx|mat|vct)\./.test(id)) return [id];
  const typed = new Set([
    'dot', 'exp10', 'pi', 'e', 'neg', 'lparen', 'rparen', 'comma', 'colon', 'ans', 'preans',
    'add', 'sub', 'mul', 'div', 'power', 'xroot', 'square', 'cube', 'inverse', 'factorial', 'npr', 'ncr',
    'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh',
    'log', 'logab', 'ln', 'pow10', 'exp', 'sqrt', 'cbrt', 'abs', 'pol', 'rec', 'frac', 'mixedfrac',
    'percent', 'dms', 'rnd', 'ran', 'ranint', 'integral', 'derivative', 'sum', 'eqsign', 'imag',
  ]);
  return typed.has(id) ? [id] : null;
}

export interface Ctx {
  readonly settings: Settings;
  readonly memory: Memory;
}

export interface Step {
  readonly calc: CalcState;
  readonly memory: Memory;
  /** An app screen to open (Statistics: Select Type, Data, the result lists). */
  readonly open?: string;
}

/** Split an input at ':' into statements, with the token offset of each. */
export function statements(tokens: readonly string[]): { tokens: readonly string[]; offset: number }[] {
  const out: { tokens: string[]; offset: number }[] = [{ tokens: [], offset: 0 }];
  tokens.forEach((t, i) => {
    if (t === 'colon') out.push({ tokens: [], offset: i + 1 });
    else out[out.length - 1]?.tokens.push(t);
  });
  return out;
}

/**
 * Run `work` on the parse tree of a part of the input that starts at token
 * `offset`. Errors come back as CalcError with positions in the whole input.
 */
type Prep = (tokens: readonly string[]) => { tokens: readonly string[]; source: readonly number[] };

function withTree<T>(tokens: readonly string[], offset: number, work: (tree: Node) => T, prep?: Prep): T {
  try {
    const raw = toParserTokens(tokens);
    // Base-N joins typed digits into single literals; compose the two position maps.
    const joined = prep ? prep(raw.tokens) : null;
    const flat = joined ? { tokens: joined.tokens, source: joined.source.map((i) => raw.source[i] ?? tokens.length) } : raw;
    try {
      const tree = parse(flat.tokens);
      if (tree === null) throw new CalcError('Syntax', 0);
      return work(tree);
    } catch (e) {
      // Parser positions count parser tokens; map them back to the input's own.
      if (e instanceof CalcError && e.pos !== null) throw new CalcError(e.kind, flat.source[e.pos] ?? tokens.length);
      throw e;
    }
  } catch (e) {
    if (e instanceof CalcError) throw new CalcError(e.kind, e.pos === null ? null : e.pos + offset);
    if (e instanceof NotYetError) throw new CalcError('Syntax', offset);
    throw e;
  }
}

/** The evaluator's environment for the current memory and settings. */
function envOf(memory: Memory, settings: Settings, rng: Rng, vars: Readonly<Record<string, Num>> = {}): Env {
  return {
    vars: { ...allVars(memory), ...vars }, ans: memory.ans, preans: memory.preans,
    angle: settings.angleUnit, format: settings.numberFormat, rng,
    ...(memory.stat ? { stat: { data: memory.stat, freq: settings.statFrequency } } : {}),
  };
}

/** A statement's value with its exact form (MathO and LineO; S⇔D uses it in the Decimal modes too). */
function valueOf(tree: Node, tokens: readonly string[], env: Env, settings: Settings): Outcome {
  const outcome = evaluateStatement(tree, env);
  if (outcome.kind !== 'value') return outcome;
  // LineO: any decimal input makes the result decimal.
  const lineDecimal = settings.inputOutput === 'LineI/LineO' && tokens.includes('dot');
  return { ...outcome, exact: lineDecimal ? null : exactOf(tree, env, exactMode(settings).surds) };
}

/** Where a statement runs: the app and, in Base-N, the input base. */
type Where = Pick<CalcState, 'app' | 'base'>;

/** A plain number in the Matrix or Vector app, with an exact form recognised for MathO/LineO. */
function scalarOutcome(value: Num, settings: Settings): Outcome {
  const mode = exactMode(settings);
  return { kind: 'value', value, exact: mode.exact ? recognise(value, mode.surds) : null };
}

/** Evaluate a statement's tokens in the app's own number domain. */
function outcomeIn(where: Where, tokens: readonly string[], offset: number, memory: Memory, settings: Settings, rng: Rng): Outcome {
  const env = envOf(memory, settings, rng);
  switch (where.app ?? 'calculate') {
    case 'complex':
      return withTree(tokens, offset, (tree) => {
        const z = evaluateComplex(tree, { ...env, imag: memory.imag ?? {} });
        return { kind: 'complex', re: z.re, im: z.im, form: formRequest(tree) };
      });
    case 'baseN': {
      const base = where.base ?? 'DEC';
      return withTree(tokens, offset, (tree) => ({ kind: 'int', value: evaluateBaseN(tree, env), base }), (t) => joinLiterals(t, base));
    }
    case 'matrix':
      return withTree(tokens, offset, (tree) => {
        const v = evaluateMatrix(tree, { ...env, mats: memory.mats ?? {} });
        return v instanceof D ? scalarOutcome(v, settings) : { kind: 'matrix', rows: v as Mat };
      });
    case 'vector':
      return withTree(tokens, offset, (tree) => {
        const v = evaluateVector(tree, { ...env, vcts: memory.vcts ?? {} });
        return Array.isArray(v) ? { kind: 'vector', items: v } : scalarOutcome(v as Num, settings);
      });
    default:
      return withTree(tokens, offset, (tree) => valueOf(tree, tokens, env, settings));
  }
}

/** Evaluate one statement. Errors carry positions in the whole input. */
function runStatement(tokens: readonly string[], index: number, memory: Memory, settings: Settings, rng: Rng, where: Where = {}): Outcome {
  const st = statements(tokens)[index];
  if (!st) throw new CalcError('Syntax', null);
  return outcomeIn(where, st.tokens, st.offset, memory, settings, rng);
}

/** A result becomes Ans (a matrix MatAns, a vector VctAns; a complex result keeps its imaginary part). */
function pushOutcome(mem: Memory, o: Outcome): Memory {
  switch (o.kind) {
    case 'complex': return pushAns(mem, o.re, o.im);
    case 'int': return pushAns(mem, new D(o.value.toString()));
    case 'matrix': return storeMat(mem, 'Ans', o.rows);
    case 'vector': return storeVct(mem, 'Ans', o.items);
    default: return pushAns(mem, outcomeValue(o));
  }
}

const rngOf = (mem: Memory): Rng => new Rng(BigInt(mem.seed));
/** Keep the generator's new state, when a draw moved it. */
const withSeed = (mem: Memory, rng: Rng): Memory => {
  const seed = rng.state.toString();
  return seed === mem.seed ? mem : { ...mem, seed };
};

/** The real number a result stands for (Ans): the real part of a complex one; 0 for a matrix or vector. */
export function outcomeValue(o: Outcome): Num {
  switch (o.kind) {
    case 'pair': return o.values[0];
    case 'complex': return o.re;
    case 'int': return new D(o.value.toString());
    case 'matrix':
    case 'vector': return new D(0);
    default: return o.value;
  }
}
const outcomeImag = (o: Outcome): Num => (o.kind === 'complex' ? o.im : new D(0));

function errorState(calc: CalcState, e: unknown, tokens: readonly string[]): CalcState {
  if (!(e instanceof CalcError)) throw e;
  return { ...calc, mode: 'error', error: { kind: e.kind, tokens, pos: e.pos }, shown: null, menu: null };
}

function addHistory(h: readonly HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  return [...h, entry].slice(-HISTORY_MAX);
}

/**
 * The form a new result opens in: exact in MathO and LineO when it has one,
 * else decimal; sexagesimal when the input typed a °′″ value.
 */
function formOf(outcome: Outcome, settings: Settings, approx: boolean, tokens: readonly string[] = []): Pick<Shown, 'form' | 'mixed' | 'dms'> {
  const mixed = settings.fractionResult === 'ab/c';
  // Complex parts and matrix or vector cells show exact forms where they have them (MathO, LineO).
  if (outcome.kind === 'complex' || outcome.kind === 'matrix' || outcome.kind === 'vector') {
    return { form: !approx && exactMode(settings).exact ? 'exact' : 'decimal', mixed };
  }
  const exact = outcome.kind === 'value' ? outcome.exact : null;
  const ok = !approx && exactMode(settings).exact && !!exact && outcome.kind === 'value' && showable(exact, outcome.value, mixed);
  const dms = outcome.kind === 'value' && tokens.includes('dms') && dmsShowable(outcome.value);
  return { form: ok ? 'exact' : 'decimal', mixed, ...(dms ? { dms } : {}) };
}

function execute(c: CalcState, mem: Memory, settings: Settings, tokens: readonly string[], index: number, approx = false): Step {
  if (tokens.length === 0) return { calc: c, memory: mem };
  const rng = rngOf(mem);
  try {
    const outcome = runStatement(tokens, index, mem, settings, rng, c);
    const memory = pushOutcome(withSeed(mem, rng), outcome);
    const count = statements(tokens).length;
    const last = index === count - 1;
    const st = statements(tokens)[index]?.tokens ?? tokens;
    const shown: Shown = { tokens, outcome, suffix: '', engStep: null, statement: index, disp: !last, historyIndex: null, ...formOf(outcome, settings, approx, st), ...gridStart(outcome) };
    const history = last ? addHistory(c.history, { tokens, outcome }) : c.history;
    return { calc: { ...c, mode: 'result', shown, error: null, history, editor: editorOf(tokens) }, memory };
  } catch (e) {
    return { calc: errorState(c, e, tokens), memory: withSeed(mem, rng) };
  }
}

/** Run every statement of an input in turn (STO, M+ on typed input). */
function executeAll(c: CalcState, mem: Memory, settings: Settings, tokens: readonly string[]): { step: Step; value: Outcome | null } {
  let memory = mem;
  let outcome: Outcome | null = null;
  const rng = rngOf(mem);
  try {
    for (let i = 0; i < statements(tokens).length; i++) {
      outcome = runStatement(tokens, i, memory, settings, rng, c);
      memory = pushOutcome(withSeed(memory, rng), outcome);
    }
  } catch (e) {
    return { step: { calc: errorState(c, e, tokens), memory: withSeed(mem, rng) }, value: null };
  }
  if (!outcome) return { step: { calc: c, memory: mem }, value: null };
  const shown: Shown = { tokens, outcome, suffix: '', engStep: null, statement: 0, disp: false, historyIndex: null, ...formOf(outcome, settings, false, tokens), ...gridStart(outcome) };
  return {
    step: { calc: { ...c, mode: 'result', shown, error: null, history: addHistory(c.history, { tokens, outcome }) }, memory },
    value: outcome,
  };
}

/** STO, M+ and M−: on a result they use Ans, on typed input they calculate it first. */
function storeLike(c: CalcState, mem: Memory, settings: Settings, suffix: string, apply: (m: Memory, v: Num, im: Num) => Memory): Step {
  // A matrix or vector cannot go into a variable.
  if (c.mode === 'result' && c.shown && (c.shown.outcome.kind === 'matrix' || c.shown.outcome.kind === 'vector')) return { calc: c, memory: mem };
  if (c.mode === 'result' && c.shown) {
    const v = mem.ans;
    const im = imagOf(mem, 'Ans');
    const outcome: Outcome = c.shown.outcome.kind === 'complex' ? { ...c.shown.outcome, re: v, im }
      : c.shown.outcome.kind === 'int' ? c.shown.outcome : { kind: 'value', value: v };
    const shown: Shown = { tokens: ['ans'], outcome, suffix, engStep: null, statement: 0, disp: false, historyIndex: null };
    return { calc: { ...c, shown }, memory: apply(mem, v, im) };
  }
  const tokens = c.editor.tokens.length ? c.editor.tokens : ['ans'];
  const { step, value } = executeAll(c, mem, settings, tokens);
  if (value === null || !step.calc.shown || value.kind === 'matrix' || value.kind === 'vector') return step;
  return { calc: { ...step.calc, shown: { ...step.calc.shown, suffix } }, memory: apply(step.memory, outcomeValue(value), outcomeImag(value)) };
}

/** A matrix or vector result opens with its first cell selected. */
const gridStart = (o: Outcome): Pick<Shown, 'cell'> => (o.kind === 'matrix' || o.kind === 'vector' ? { cell: { r: 0, c: 0 } } : {});

function showHistory(c: CalcState, i: number, settings: Settings): CalcState {
  const e = c.history[i];
  if (!e) return c;
  const shown: Shown = { tokens: e.tokens, outcome: e.outcome, suffix: '', engStep: null, statement: 0, disp: false, historyIndex: i, ...formOf(e.outcome, settings, false, e.tokens), ...gridStart(e.outcome) };
  return { ...c, mode: 'result', shown, editor: editorOf(e.tokens) };
}

export const isMath = (settings: Settings): boolean => settings.inputOutput.startsWith('MathI');

/** Insert typed tokens, starting a new calculation (or one with Ans) after a result. */
function type_(c: CalcState, typed: readonly string[], fnId: string, math = false): CalcState {
  let toks = typed;
  const afterResult = c.mode === 'result';
  const withAns = afterResult && (ANS_OPERATORS.has(fnId) || fnId.startsWith('sym.') || fnId.startsWith('conv.'));
  // After a matrix or vector result the operator starts with MatAns or VctAns.
  const kind0 = c.shown?.outcome.kind;
  const ans = kind0 === 'matrix' ? 'mat.Ans' : kind0 === 'vector' ? 'vct.Ans' : 'ans';
  // Rnd after a result rounds Ans: Rnd(Ans.
  if (afterResult && fnId === 'rnd') toks = ['rnd', ans];
  const start = afterResult ? EMPTY_LINE : c.editor;
  const kind = math && toks.length === 1 ? TEMPLATE_KEYS[toks[0] as string] : undefined;
  let editor: LineEditor;
  if (kind) {
    // Natural display: the key opens a template. After a result, Ans goes
    // where the operator's left operand belongs.
    if (withAns && kind === 'pow') editor = insertTemplate(mathInsert(start, [ans]), kind);
    else if (withAns) editor = withSlotFilled(start, kind, TEMPLATES[kind].argSlot, [ans]);
    else editor = insertTemplate(start, kind);
  } else if (math) editor = mathInsert(withAns ? mathInsert(start, [ans]) : start, toks);
  else editor = insert(withAns ? insert(start, [ans]) : start, toks);
  const changed = editor !== start;
  return { ...c, mode: 'edit', shown: afterResult ? null : c.shown, editor, undo: math && changed ? start : c.undo ?? null };
}

/** A template with one slot filled and the cursor in the first empty one. */
function withSlotFilled(e: LineEditor, kind: keyof typeof TEMPLATES, slot: number, fill: readonly string[]): LineEditor {
  const n = TEMPLATES[kind].slots;
  const parts: string[] = [`T:${kind}`];
  for (let i = 0; i < n; i++) {
    if (i) parts.push('sep');
    if (i === slot) parts.push(...fill);
  }
  parts.push('end');
  // Cursor: the first empty slot.
  let cursor = e.cursor + 1;
  for (let i = 0; i < n && i === slot; i++) cursor += fill.length + 1;
  return { ...e, tokens: [...e.tokens.slice(0, e.cursor), ...parts, ...e.tokens.slice(e.cursor)], cursor, wrap: false };
}

// ── CALC and SOLVE ──────────────────────────────────────────────────────────

/** Variables in an input, in the order they first appear. */
export function varsIn(tokens: readonly string[]): string[] {
  const out: string[] = [];
  for (const t of tokens) if (t.startsWith('var.') && !out.includes(t.slice(4))) out.push(t.slice(4));
  return out;
}

/** The input split at its = sign: left, right and the right side's offset; Syntax ERROR at a second =. */
function splitEq(tokens: readonly string[]): { left: readonly string[]; right: readonly string[] | null; at: number } {
  const at = tokens.indexOf('eqsign');
  if (at < 0) return { left: tokens, right: null, at: -1 };
  const again = tokens.indexOf('eqsign', at + 1);
  if (again >= 0) throw new CalcError('Syntax', again);
  return { left: tokens.slice(0, at), right: tokens.slice(at + 1), at };
}

/** CALC: an expression, or an assignment such as y=3x+2 whose variable takes the value. */
function calcParts(tokens: readonly string[]): { target: string | null; expr: readonly string[]; offset: number } {
  if (tokens.includes('colon')) throw new CalcError('Syntax', tokens.indexOf('colon'));
  const { left, right, at } = splitEq(tokens);
  if (right === null) return { target: null, expr: tokens, offset: 0 };
  const v = left[0];
  if (left.length !== 1 || v === undefined || !v.startsWith('var.')) throw new CalcError('Syntax', at);
  return { target: v.slice(4), expr: right, offset: at + 1 };
}

/** SOLVE: the unknown is x when the input has one, else its first variable. */
function solveParts(tokens: readonly string[]): { unknown: string; others: string[] } {
  if (tokens.includes('colon')) throw new CalcError('Syntax', tokens.indexOf('colon'));
  splitEq(tokens);
  const vars = varsIn(tokens);
  const unknown = vars.includes('x') ? 'x' : vars[0];
  if (unknown === undefined) throw new CalcError('Variable', null);
  return { unknown, others: vars.filter((v) => v !== unknown) };
}

function startPrompt(c: CalcState, mem: Memory, settings: Settings, kind: 'calc' | 'solve', tokens: readonly string[]): Step {
  if (tokens.length === 0) return { calc: c, memory: mem };
  try {
    let vars: string[];
    if (kind === 'calc') {
      const parts = calcParts(tokens);
      // Catch a syntax error before asking for anything.
      withTree(parts.expr, parts.offset, () => null);
      vars = varsIn(parts.expr);
    } else {
      const { unknown, others } = solveParts(tokens);
      const { left, right, at } = splitEq(tokens);
      withTree(left, 0, () => null);
      if (right) withTree(right, at + 1, () => null);
      vars = [...others, unknown];
    }
    const base: CalcState = { ...c, editor: editorOf(tokens), shown: null, error: null, menu: null, solving: null };
    const prompt: Prompt = { kind, tokens, vars, index: 0, entry: EMPTY_LINE };
    if (vars.length === 0) return finishPrompt(base, mem, settings, prompt);
    return { calc: { ...base, mode: 'prompt', prompt }, memory: mem };
  } catch (e) {
    return { calc: errorState(c, e, tokens), memory: mem };
  }
}

/** = in a prompt: keep the variable's value, or store what was typed, then ask for the next one. */
function promptEnter(c: CalcState, mem: Memory, settings: Settings, p: Prompt): Step {
  const name = p.vars[p.index] as string;
  let memory = mem;
  if (p.entry.tokens.length) {
    const rng = rngOf(mem);
    try {
      if (c.app === 'complex') {
        const z = withTree(p.entry.tokens, 0, (tree) => evaluateComplex(tree, { ...envOf(mem, settings, rng), imag: mem.imag ?? {} }));
        memory = storeVar(withSeed(mem, rng), name, z.re, z.im);
      } else {
        const v = withTree(p.entry.tokens, 0, (tree) => evaluate(tree, envOf(mem, settings, rng)));
        memory = storeVar(withSeed(mem, rng), name, v);
      }
    } catch (e) {
      return { calc: errorState({ ...c, prompt: null }, e, p.entry.tokens), memory: withSeed(mem, rng) };
    }
  }
  const next: Prompt = { ...p, index: p.index + 1, entry: EMPTY_LINE };
  if (next.index < p.vars.length) return { calc: { ...c, prompt: next }, memory };
  return finishPrompt(c, memory, settings, next);
}

function finishPrompt(c: CalcState, mem: Memory, settings: Settings, p: Prompt): Step {
  const base: CalcState = { ...c, prompt: null };
  if (p.kind === 'solve') {
    const { unknown } = solveParts(p.tokens);
    return solveRound(base, mem, settings, p.tokens, unknown, readVar(mem, unknown));
  }
  const rng = rngOf(mem);
  try {
    const { target, expr, offset } = calcParts(p.tokens);
    const outcome = outcomeIn(c, expr, offset, mem, settings, rng);
    let memory = pushOutcome(withSeed(mem, rng), outcome);
    if (target) memory = storeVar(memory, target, outcomeValue(outcome), outcomeImag(outcome));
    const shown: Shown = {
      tokens: p.tokens, outcome, suffix: '', engStep: null, statement: 0, disp: false, historyIndex: null,
      ...formOf(outcome, settings, false, expr), from: 'calc',
    };
    return { calc: { ...base, mode: 'result', shown, error: null }, memory };
  } catch (e) {
    return { calc: errorState(base, e, p.tokens), memory: withSeed(mem, rng) };
  }
}

/** Newton steps per round before SOLVE asks to continue. */
export const SOLVE_ROUND = 150;

/**
 * One round of Newton's method on L − R, from x0. Converged: show the
 * solution and L−R and store the solution. Not yet: Continue: [=].
 */
function solveRound(c: CalcState, mem: Memory, settings: Settings, tokens: readonly string[], unknown: string, x0: Num): Step {
  const { left, right, at } = splitEq(tokens);
  const rng = rngOf(mem);
  const side = (part: readonly string[] | null, offset: number, x: Num): Num =>
    part === null ? new D(0) : withTree(part, offset, (tree) => evaluate(tree, envOf(mem, settings, rng, { [unknown]: x })));
  const sides = (x: Num): [Num, Num] => [side(left, 0, x), side(right, at + 1, x)];
  const f = (x: Num): Num => {
    const [l, r] = sides(x);
    return l.minus(r);
  };
  /** L−R that is only rounding noise next to the sides shows as 0. */
  const noise = (l: Num, r: Num): boolean => l.minus(r).abs().lte(D.max(1, l.abs(), r.abs()).times('1e-13'));
  const done = (x: Num): Step => {
    const [l, r] = sides(x);
    const lr = noise(l, r) ? new D(0) : store(l.minus(r));
    const outcome: Outcome = { kind: 'solve', variable: unknown, value: x, lr };
    const shown: Shown = { tokens, outcome, suffix: '', engStep: null, statement: 0, disp: false, historyIndex: null, form: 'decimal', from: 'solve' };
    return { calc: { ...c, mode: 'result', shown, error: null, editor: editorOf(tokens), solving: null }, memory: storeVar(withSeed(mem, rng), unknown, x) };
  };
  /** |L−R| at x, or null where L or R cannot be evaluated. */
  const size = (x: Num): Num | null => {
    try {
      return f(x).abs();
    } catch (e) {
      if (e instanceof CalcError && e.kind === 'Math') return null;
      throw e;
    }
  };
  try {
    let x = store(x0);
    for (let i = 0; i < SOLVE_ROUND; i++) {
      const [l, r] = sides(x);
      const fx = l.minus(r);
      if (fx.isZero()) return done(x);
      const scale = D.max(1, x.abs());
      const h = scale.times('1e-6');
      const slope = f(x.plus(h)).minus(f(x.minus(h))).div(h.times(2));
      if (slope.isZero()) {
        x = store(x.plus(scale.times('1e-3')));
        continue;
      }
      // Newton step, halved until |L−R| gets smaller (a damped Newton method).
      const full = fx.div(slope);
      let next: Num | null = null;
      for (let t = new D(1), k = 0; k < 40; k++, t = t.div(2)) {
        const cand = store(x.minus(full.times(t)));
        const sz = size(cand);
        if (sz !== null && sz.lt(fx.abs())) {
          next = cand;
          break;
        }
      }
      if (next === null) {
        // No step does better: x is the closest to a root there is, or |L−R| has a minimum that is not 0.
        if (noise(l, r)) return done(x);
        throw new CalcError('CantSolve', null);
      }
      const step = next.minus(x).abs();
      if (step.lte(D.max(next.abs(), new D('1e-50')).times('1e-14')) || (noise(l, r) && step.lte(scale.times('1e-10')))) return done(next);
      x = next;
    }
    return { calc: { ...c, mode: 'continue', solving: { tokens, unknown, x }, editor: editorOf(tokens) }, memory: withSeed(mem, rng) };
  } catch (e) {
    // A failed evaluation or a step out of range means no root was found.
    if (e instanceof CalcError && (e.kind === 'Math' || e.kind === 'TimeOut' || e.kind === 'CantSolve')) {
      return { calc: errorState(c, new CalcError('CantSolve', null), tokens), memory: withSeed(mem, rng) };
    }
    return { calc: errorState(c, e, tokens), memory: withSeed(mem, rng) };
  }
}

/** Keys while CALC or SOLVE asks for a variable. */
function promptPress(c: CalcState, mem: Memory, settings: Settings, fn: string): Step {
  const p = c.prompt;
  const same = { calc: c, memory: mem };
  if (!p) return same;
  const math = isMath(settings);
  const entry = (e: LineEditor): Step => ({ calc: { ...c, prompt: { ...p, entry: e } }, memory: mem });
  switch (fn) {
    case 'ac':
      return { calc: { ...c, mode: 'edit', prompt: null, editor: editorOf(p.tokens) }, memory: mem };
    case 'eq':
      return promptEnter(c, mem, settings, p);
    case 'del':
      return entry(math ? mathDel(p.entry) : del(p.entry));
    case 'cursor.left':
      return entry(math ? mathLeft(p.entry) : moveLeft(p.entry));
    case 'cursor.right':
      return entry(math ? mathRight(p.entry) : moveRight(p.entry));
    default: {
      const toks = inputTokens(fn);
      if (!toks || fn === 'eqsign') return same;
      const kind = math && toks.length === 1 ? TEMPLATE_KEYS[toks[0] as string] : undefined;
      return entry(kind ? insertTemplate(p.entry, kind) : math ? mathInsert(p.entry, toks) : insert(p.entry, toks));
    }
  }
}

/** The OPTN menu of an app; Statistics picks by the kind of data. */
function optnOf(app: AppId, mem: Memory): MenuId {
  if (app === 'statistics') {
    const type = mem.stat?.type ?? 'single';
    return type === 'single' ? 'optn.stat1' : type === 'quad' ? 'optn.statq' : 'optn.stat2';
  }
  return OPTN_OF[app] ?? 'optn';
}

/** Evaluate a line of input as one real number (app editors and parameter screens). */
export function evalReal(tokens: readonly string[], mem: Memory, settings: Settings, vars: Readonly<Record<string, Num>> = {}): { value: Num; memory: Memory } {
  const rng = rngOf(mem);
  const value = withTree(tokens, 0, (tree) => evaluate(tree, envOf(mem, settings, rng, vars)));
  return { value, memory: withSeed(mem, rng) };
}

export { inputTokens };

export interface Press {
  readonly key: KeyId;
  readonly layer: 'primary' | 'shift' | 'alpha';
  readonly fnId: string | null;
  readonly storeTo?: string | undefined;
}

/** Typed tokens Base-N takes: digits A–F, prefixes, + − × ÷, brackets, logic, Ans and variables. */
const BASE_N_TYPED = /^(digit\.|hex\.|pfx\.|var\.)|^(add|sub|mul|div|lparen|rparen|colon|ans|preans|and|or|xor|xnor|not|bnneg)$/;
/** Keys each app does not take: SOLVE outside Calculate, CALC outside Calculate and Complex, decimals in Base-N. */
function appIgnores(app: AppId, fn: string): boolean {
  if (fn === 'solve' && app !== 'calculate') return true;
  if (fn === 'calc' && app !== 'calculate' && app !== 'complex') return true;
  if (app === 'baseN') {
    if (['sd', 'eng', 'engleft', 'approx', 'fact', 'fracconv', 'dms', 'const', 'conv'].includes(fn)) return true;
    const typed = inputTokens(fn);
    return typed !== null && !typed.every((t) => BASE_N_TYPED.test(t));
  }
  return false;
}

export function calcPress(c0: CalcState, mem: Memory, settings: Settings, p: Press, app: AppId = 'calculate'): Step {
  const c: CalcState = (c0.app ?? 'calculate') === app ? c0 : { ...c0, app };
  const same = { calc: c, memory: mem };
  const fn = p.fnId;
  if (fn !== null && fn !== 'on' && appIgnores(app, fn)) return same;
  if (c.mode === 'define' && fn !== null && fn !== 'on') return definePress(c, mem, settings, fn);
  // A matrix or vector result: the cursor pad moves through its cells.
  if (c.mode === 'result' && c.shown?.cell && fn?.startsWith('cursor.')) return { calc: { ...c, shown: { ...c.shown, cell: moveCell(c.shown, fn) } }, memory: mem };

  if (p.storeTo) return storeLike(c, mem, settings, `→${p.storeTo}`, (m, v) => storeVar(m, p.storeTo as string, v));
  if (fn === 'on') return { calc: INITIAL_CALC, memory: mem };
  if (fn === null) return same;

  switch (c.mode) {
    case 'error': {
      const err = c.error;
      if (fn === 'ac') return { calc: { ...c, mode: 'edit', error: null, editor: EMPTY_LINE }, memory: mem };
      if ((fn === 'cursor.left' || fn === 'cursor.right') && err) {
        // The cursor goes after the faulty token; a fault at a template's slot end stays inside the slot.
        const atMarker = err.pos !== null && isMarkerToken(err.tokens[err.pos]);
        const cursor = err.pos === null ? err.tokens.length : atMarker ? err.pos : (err.pos + 1 < err.tokens.length ? err.pos + 1 : err.tokens.length);
        return { calc: { ...c, mode: 'edit', error: null, editor: editorOf(err.tokens, cursor) }, memory: mem };
      }
      return same;
    }
    case 'menu': {
      if (!c.menu) return same;
      if (fn === 'ac' || fn === 'optn') return { calc: { ...c, mode: c.back, menu: null }, memory: mem };
      const r = menuSelect(c.menu, fn);
      if (r.kind === 'none') return same;
      if (r.kind === 'menu') return { calc: { ...c, menu: r.menu }, memory: mem };
      const back: CalcState = { ...c, mode: c.back, menu: null };
      if (r.kind === 'action' && r.action.startsWith('stat.')) return { calc: { ...back, mode: back.mode }, memory: mem, open: r.action };
      if (r.kind === 'action') {
        const [what, kind] = r.action.split('.') as ['define' | 'edit', 'mat' | 'vct'];
        return { calc: { ...back, mode: 'define', define: newDefine(kind, what) }, memory: mem };
      }
      return { calc: type_(back, r.tokens, r.tokens[0] ?? '', isMath(settings)), memory: mem };
    }
    case 'prompt':
      return promptPress(c, mem, settings, fn);
    case 'continue': {
      const sv = c.solving;
      if (fn === 'ac' || !sv) return { calc: { ...c, mode: 'edit', solving: null }, memory: mem };
      if (fn === 'eq') return solveRound(c, mem, settings, sv.tokens, sv.unknown, sv.x);
      return same;
    }
    case 'recall': {
      const v = p.layer === 'primary' ? VARIABLE_KEYS[p.key] : undefined;
      const back: CalcState = { ...c, mode: c.back };
      if (v !== undefined) return { calc: type_(back, [`var.${v}`], `var.${v}`, isMath(settings)), memory: mem };
      if (fn === 'ac' || fn === 'recall') return { calc: back, memory: mem };
      return same;
    }
    default:
      break;
  }

  const shown = c.shown;
  const math = isMath(settings);
  const edited = (editor: LineEditor): Step =>
    ({ calc: { ...c, mode: 'edit', editor, undo: math && editor.tokens !== c.editor.tokens ? c.editor : c.undo ?? null }, memory: mem });
  switch (fn) {
    case 'ac':
      return { calc: { ...c, mode: 'edit', editor: EMPTY_LINE, shown: null, undo: math && c.mode === 'edit' && c.editor.tokens.length ? c.editor : null }, memory: mem };
    case 'calc':
    case 'solve': {
      // On a CALC or SOLVE result, ask again; else take the input (or the shown calculation).
      const tokens = c.mode === 'result' && shown ? shown.tokens : c.editor.tokens;
      return startPrompt(c, mem, settings, fn, tokens);
    }
    case 'fact': {
      // FACT: show the prime factors; FACT again (or ◀ ▶) shows the number.
      if (c.mode !== 'result' || !shown || shown.outcome.kind !== 'value') return same;
      if (shown.fact) return { calc: { ...c, shown: { ...shown, fact: null } }, memory: mem };
      try {
        return { calc: { ...c, shown: { ...shown, engStep: null, fact: factorText(shown.outcome.value) } }, memory: mem };
      } catch (e) {
        return { calc: errorState(c, e, shown.tokens), memory: mem };
      }
    }
    case 'dms':
      if (c.mode === 'result' && shown) {
        // °′″ on a result switches between decimal and degrees-minutes-seconds.
        if (shown.outcome.kind !== 'value' || !dmsShowable(shown.outcome.value)) return same;
        // Turning °′″ off shows the decimal.
        const dms = !(shown.dms ?? false);
        return { calc: { ...c, shown: { ...shown, engStep: null, fact: null, dms, ...(dms ? {} : { form: 'decimal' as const }) } }, memory: mem };
      }
      return { calc: type_(c, ['dms'], fn, math), memory: mem };
    case 'eq':
    case 'approx':
      if (c.mode === 'result' && shown?.from && fn === 'eq') return startPrompt(c, mem, settings, shown.from, shown.tokens);
      if (c.mode === 'result' && shown) {
        if (shown.disp) return execute(c, mem, settings, shown.tokens, shown.statement + 1, fn === 'approx');
        return execute(c, mem, settings, shown.tokens, 0, fn === 'approx');
      }
      return execute(c, mem, settings, c.editor.tokens, 0, fn === 'approx');
    case 'sd': {
      // S⇔D: switch the shown result between its exact form and a decimal.
      if (c.mode === 'result' && shown && ['complex', 'matrix', 'vector'].includes(shown.outcome.kind)) {
        return { calc: { ...c, shown: { ...shown, form: shown.form === 'exact' ? 'decimal' : 'exact' } }, memory: mem };
      }
      if (c.mode !== 'result' || !shown || shown.outcome.kind !== 'value') return same;
      const ex = shown.outcome.exact;
      const mixed = shown.mixed ?? false;
      if (!ex || !showable(ex, shown.outcome.value, mixed)) return same;
      return { calc: { ...c, shown: { ...shown, engStep: null, form: shown.form === 'exact' && shown.engStep === null ? 'decimal' : 'exact' } }, memory: mem };
    }
    case 'fracconv': {
      // a b/c ⇔ d/c: switch a fraction result between mixed and improper.
      if (c.mode !== 'result' || !shown || shown.outcome.kind !== 'value') return same;
      const ex = shown.outcome.exact;
      const q = ex ? asRat(ex) : null;
      if (!ex || !q || q.d === 1n) return same;
      const mixed = !(shown.mixed ?? false);
      if (!showable(ex, shown.outcome.value, mixed)) return same;
      return { calc: { ...c, shown: { ...shown, engStep: null, form: 'exact', mixed } }, memory: mem };
    }
    case 'mplus':
      return storeLike(c, mem, settings, 'M+', (m, v) => ({ ...m, m: add(m.m, v) }));
    case 'mminus':
      return storeLike(c, mem, settings, 'M−', (m, v) => ({ ...m, m: sub(m.m, v) }));
    case 'recall':
      return { calc: { ...c, mode: 'recall', back: c.mode === 'result' ? 'result' : 'edit' }, memory: mem };
    case 'optn':
    case 'const':
    case 'conv': {
      const id: MenuId = fn === 'optn' ? optnOf(app, mem) : fn;
      return { calc: { ...c, mode: 'menu', menu: { id, page: 0 }, back: c.mode === 'result' ? 'result' : 'edit' }, memory: mem };
    }
    case 'base.DEC':
    case 'base.HEX':
    case 'base.BIN':
    case 'base.OCT': {
      // DEC/HEX/BIN/OCT set the input base, and convert a shown result.
      const base = fn.slice(5) as Base;
      if (c.mode === 'result' && shown?.outcome.kind === 'int') {
        return { calc: { ...c, base, shown: { ...shown, outcome: { ...shown.outcome, base } } }, memory: mem };
      }
      return { calc: { ...c, base }, memory: mem };
    }
    case 'eng':
    case 'engleft': {
      if (c.mode !== 'result' || !shown || shown.outcome.kind !== 'value') return same;
      return { calc: { ...c, shown: { ...shown, fact: null, engStep: engStepNext(shown, fn === 'eng' ? 1 : -1, settings) } }, memory: mem };
    }
    case 'cursor.up': {
      if (c.mode === 'result' && shown) {
        const i = shown.historyIndex ?? c.history.length - 1;
        return i > 0 ? { calc: showHistory(c, i - 1, settings), memory: mem } : same;
      }
      if (math && c.mode === 'edit') {
        const v = mathVertical(c.editor, -1);
        if (v) return { calc: { ...c, editor: v }, memory: mem };
      }
      if (c.editor.tokens.length === 0 && c.history.length) return { calc: showHistory(c, c.history.length - 1, settings), memory: mem };
      return same;
    }
    case 'cursor.down': {
      if (math && c.mode === 'edit') {
        const v = mathVertical(c.editor, 1);
        if (v) return { calc: { ...c, editor: v }, memory: mem };
      }
      if (c.mode === 'result' && shown && shown.historyIndex !== null && shown.historyIndex < c.history.length - 1) {
        return { calc: showHistory(c, shown.historyIndex + 1, settings), memory: mem };
      }
      return same;
    }
    case 'cursor.left':
    case 'cursor.right': {
      if (c.mode === 'result' && shown?.fact) return { calc: { ...c, shown: { ...shown, fact: null } }, memory: mem };
      if (c.mode === 'result' && shown) {
        const tokens = shown.tokens;
        return { calc: { ...c, mode: 'edit', shown: null, editor: editorOf(tokens, fn === 'cursor.left' ? tokens.length : 0) }, memory: mem };
      }
      const move = math ? (fn === 'cursor.left' ? mathLeft : mathRight) : (fn === 'cursor.left' ? moveLeft : moveRight);
      return { calc: { ...c, editor: move(c.editor) }, memory: mem };
    }
    case 'del':
      if (c.mode === 'result' && shown) return { calc: { ...c, mode: 'edit', shown: null, editor: editorOf(shown.tokens) }, memory: mem };
      return edited(math ? mathDel(c.editor) : del(c.editor));
    case 'ins':
      if (c.mode === 'result') return same;
      // MathI is always insert mode: SHIFT DEL makes the next template wrap what follows the cursor.
      if (math) return { calc: { ...c, editor: { ...c.editor, wrap: !c.editor.wrap } }, memory: mem };
      return { calc: { ...c, editor: toggleInsert(c.editor) }, memory: mem };
    case 'undo': {
      // MathI only: swap the input with the one before the last change; pressing again redoes it.
      if (!math || c.mode !== 'edit' || !c.undo) return same;
      return { calc: { ...c, editor: c.undo, undo: c.editor }, memory: mem };
    }
    default: {
      const toks = inputTokens(fn);
      if (!toks) return same; // keys of later milestones do nothing yet
      return { calc: type_(c, toks, fn, math), memory: mem };
    }
  }
}

/** Rows and columns of a grid result (a vector is one row). */
export function gridSize(o: Outcome): { rows: number; cols: number } {
  if (o.kind === 'matrix') return { rows: o.rows.length, cols: o.rows[0]?.length ?? 0 };
  if (o.kind === 'vector') return { rows: 1, cols: o.items.length };
  return { rows: 0, cols: 0 };
}

function moveCell(shown: Shown, fn: string): { r: number; c: number } {
  const at = shown.cell ?? { r: 0, c: 0 };
  const { rows, cols } = gridSize(shown.outcome);
  const clamp = (v: number, n: number): number => (v < 0 ? 0 : v >= n ? n - 1 : v);
  const d: Readonly<Record<string, [number, number]>> = { 'cursor.up': [-1, 0], 'cursor.down': [1, 0], 'cursor.left': [0, -1], 'cursor.right': [0, 1] };
  const [dr, dc] = d[fn] ?? [0, 0];
  return { r: clamp(at.r + dr, rows), c: clamp(at.c + dc, cols) };
}

// ── Define/Edit Matrix and Vector ───────────────────────────────────────────

const LETTERS = ['A', 'B', 'C', 'D'];

/** The cells of the variable being edited, as stored. */
export function defineCells(mem: Memory, d: DefineState): readonly (readonly Num[])[] {
  if (d.kind === 'mat') return mem.mats?.[d.name] ?? [];
  const v = mem.vcts?.[d.name];
  return v ? [v] : [];
}

function setCell(mem: Memory, d: DefineState, value: Num): Memory {
  if (d.kind === 'mat') {
    const m = (mem.mats?.[d.name] ?? []).map((row, r) => row.map((x, c) => (r === d.r && c === d.c ? value : x)));
    return storeMat(mem, d.name, m);
  }
  const v = (mem.vcts?.[d.name] ?? []).map((x, c) => (c === d.c ? value : x));
  return storeVct(mem, d.name, v);
}

function definePress(c: CalcState, mem: Memory, settings: Settings, fn: string): Step {
  const d = c.define;
  const same = { calc: c, memory: mem };
  if (!d) return { calc: { ...c, mode: 'edit' }, memory: mem };
  const at = (next: Partial<DefineState>): Step => ({ calc: { ...c, define: { ...d, ...next } }, memory: mem });
  const leave: Step = { calc: { ...c, mode: 'edit', define: null, editor: EMPTY_LINE, shown: null }, memory: mem };
  const digit = /^digit\.(\d)$/.exec(fn);
  const n = digit ? Number(digit[1]) : 0;
  const zeros = (rows: number, cols: number): Num[][] => Array.from({ length: rows }, () => Array.from({ length: cols }, () => new D(0)));
  switch (d.step) {
    case 'name': {
      if (fn === 'ac') return leave;
      const name = LETTERS[n - 1];
      if (!name) return same;
      if (d.purpose === 'edit') {
        const cells = defineCells(mem, { ...d, name });
        if (!cells.length) return same; // nothing to edit until it is defined
        return at({ name, step: 'cells', rows: cells.length, cols: cells[0]?.length ?? 0, r: 0, c: 0 });
      }
      return at({ name, step: d.kind === 'mat' ? 'rows' : 'dim' });
    }
    case 'rows':
      if (fn === 'ac') return leave;
      return n >= 1 && n <= 4 ? at({ rows: n, step: 'cols' }) : same;
    case 'cols':
    case 'dim': {
      if (fn === 'ac') return leave;
      const ok = d.step === 'cols' ? n >= 1 && n <= 4 : n === 2 || n === 3;
      if (!ok) return same;
      const rows = d.step === 'cols' ? d.rows : 1;
      const memory = d.kind === 'mat' ? storeMat(mem, d.name, zeros(rows, n)) : storeVct(mem, d.name, zeros(1, n)[0] ?? []);
      return { calc: { ...c, define: { ...d, rows, cols: n, step: 'cells', r: 0, c: 0, entry: EMPTY_LINE } }, memory };
    }
    case 'cells': {
      const e = d.entry;
      const typing = e.tokens.length > 0;
      if (fn === 'ac') return typing ? at({ entry: EMPTY_LINE }) : leave;
      if (fn === 'del') return at({ entry: del(e) });
      if (fn === 'eq') {
        if (!typing) return same;
        const rng = rngOf(mem);
        try {
          const v = withTree(e.tokens, 0, (tree) => evaluate(tree, envOf(mem, settings, rng)));
          const memory = setCell(withSeed(mem, rng), d, v);
          // The cursor moves on to the next cell, row by row.
          const last = d.r === d.rows - 1 && d.c === d.cols - 1;
          const next = last ? { r: d.r, c: d.c } : d.c < d.cols - 1 ? { r: d.r, c: d.c + 1 } : { r: d.r + 1, c: 0 };
          return { calc: { ...c, define: { ...d, ...next, entry: EMPTY_LINE } }, memory };
        } catch (err) {
          if (err instanceof CalcError) return at({ entry: EMPTY_LINE });
          throw err;
        }
      }
      if (fn.startsWith('cursor.')) {
        if (typing && (fn === 'cursor.left' || fn === 'cursor.right')) return at({ entry: fn === 'cursor.left' ? moveLeft(e) : moveRight(e) });
        const dr = fn === 'cursor.up' ? -1 : fn === 'cursor.down' ? 1 : 0;
        const dc = fn === 'cursor.left' ? -1 : fn === 'cursor.right' ? 1 : 0;
        const r = d.r + dr;
        const col = d.c + dc;
        if (r < 0 || r >= d.rows || col < 0 || col >= d.cols) return same;
        return at({ r, c: col, entry: EMPTY_LINE });
      }
      const toks = inputTokens(fn);
      if (!toks || /^(mat|vct)\./.test(toks[0] ?? '') || fn === 'eqsign') return same;
      return at({ entry: insert(e, toks) });
    }
  }
}

function engStepNext(shown: Shown, dir: 1 | -1, settings: Settings): number {
  const v = outcomeValue(shown.outcome);
  return nextEngStep(v, shown.engStep, dir, settings);
}

