/**
 * The golden suite, plus the milestone-1
 * cases for latches and the status bar. Each case is a key script and the
 * expected screen text, run headless through machine/.
 *
 * Cases for later milestones are written now (tests first) and run as todo
 * until their milestone lands. App cases that need an editor flow not yet
 * designed keep a plain-words `steps` line; their milestone turns it into a
 * key script.
 */
import type { AppId } from '../../src/apps/apps';
import type { Settings } from '../../src/machine/settings';

export interface GoldenStep {
  /** Key script for seq(). */
  readonly keys: string;
  /** Expected screen text: the status line for milestone-1 cases, the result otherwise. */
  readonly expect: string;
}

export interface GoldenCase {
  readonly name: string;
  readonly milestone: number;
  readonly app?: AppId;
  readonly settings?: Partial<Settings>;
  /** Key-driven steps, run in order on one machine. */
  readonly steps?: readonly GoldenStep[];
  /** Plain-words flow for app cases whose editor is not designed yet. */
  readonly flow?: string;
  readonly expect?: string;
}

export const CURRENT_MILESTONE = 12;

/** Line input with decimal results: the M3 cases whose MathO display changes in M5. */
const LD: Partial<Settings> = { inputOutput: 'LineI/DecimalO' };
/** Natural input with decimal results: milestone 4 checks the editor, not exact forms. */
const MD: Partial<Settings> = { inputOutput: 'MathI/DecimalO' };

export const GOLDEN: readonly GoldenCase[] = [
  // ── Milestone 1: latches, power and the status bar ───────────────────────
  { name: 'default status bar', milestone: 1, steps: [{ keys: '', expect: 'D solar' }] },
  { name: 'SHIFT latches S', milestone: 1, steps: [{ keys: 'SHIFT', expect: 'S D solar' }] },
  { name: 'SHIFT clears after one key', milestone: 1, steps: [{ keys: 'SHIFT SIN', expect: 'D solar' }] },
  { name: 'SHIFT twice releases it', milestone: 1, steps: [{ keys: 'SHIFT SHIFT', expect: 'D solar' }] },
  { name: 'ALPHA latches A', milestone: 1, steps: [{ keys: 'ALPHA', expect: 'A D solar' }] },
  { name: 'ALPHA after SHIFT switches to A', milestone: 1, steps: [{ keys: 'SHIFT ALPHA', expect: 'A D solar' }] },
  { name: 'STO waits for a variable', milestone: 1, steps: [{ keys: 'STO', expect: 'STO D solar' }, { keys: 'SIN', expect: 'D solar' }] },
  { name: 'AC cancels STO', milestone: 1, steps: [{ keys: 'STO AC', expect: 'D solar' }] },
  { name: 'Radian shows R', milestone: 1, settings: { angleUnit: 'Rad' }, steps: [{ keys: '', expect: 'R solar' }] },
  { name: 'Fix shows FIX', milestone: 1, settings: { numberFormat: { kind: 'Fix', digits: 3 } }, steps: [{ keys: '', expect: 'D FIX solar' }] },
  { name: 'Sci and Engineer Symbol', milestone: 1, settings: { numberFormat: { kind: 'Sci', digits: 3 }, engineerSymbol: true }, steps: [{ keys: '', expect: 'D SCI E solar' }] },
  { name: 'Complex shows i', milestone: 1, app: 'complex', steps: [{ keys: '', expect: 'D i solar' }] },
  { name: 'SHIFT AC turns off; ON turns on', milestone: 1, steps: [{ keys: 'SHIFT AC', expect: '' }, { keys: 'D5 SHIFT', expect: '' }, { keys: 'ON', expect: 'D solar' }] },

  // ── Calculate (milestones 2–6) ───────────────────────────────────────────
  { name: '1÷3 + 1÷4', milestone: 5, steps: [{ keys: '1 / 3 + 1 / 4 =', expect: '7/12' }] },
  { name: '√2 + √8', milestone: 5, steps: [{ keys: 'SQRT 2 RIGHT + SQRT 8 =', expect: '3√2' }] },
  { name: 'sin 30', milestone: 5, steps: [{ keys: 'SIN 30 =', expect: '1/2' }] },
  {
    name: 'cos⁻¹(1/2) in Radian', milestone: 5, settings: { angleUnit: 'Rad' },
    steps: [{ keys: 'SHIFT COS FRAC 1 DOWN 2 =', expect: '(1/3)π' }, { keys: 'SD', expect: '1.047197551' }],
  },
  { name: '7÷3 then mixed', milestone: 5, steps: [{ keys: '7 / 3 =', expect: '7/3' }, { keys: 'SHIFT SD', expect: '2⌋1⌋3' }] },
  { name: '1÷2π', milestone: 3, settings: { inputOutput: 'LineI/DecimalO' }, steps: [{ keys: '1 / 2 SHIFT EXP =', expect: '0.1591549431' }] },
  { name: 'log₂16; log 1000', milestone: 4, steps: [{ keys: 'SHIFT NEG 2 RIGHT 16 =', expect: '4' }, { keys: 'AC LOG 1000 =', expect: '3' }] },
  { name: '69!; 70!', milestone: 3, steps: [{ keys: '69 SHIFT INV =', expect: '1.711224524×10⁹⁸' }, { keys: 'AC 70 SHIFT INV =', expect: 'Math ERROR' }] },
  { name: '(−8)^(1/3)', milestone: 4, steps: [{ keys: '( NEG 8 ) POWER FRAC 1 DOWN 3 =', expect: '−2' }] },
  { name: '10 nPr 3; 10 nCr 3', milestone: 3, steps: [{ keys: '10 SHIFT MUL 3 =', expect: '720' }, { keys: 'AC 10 SHIFT DIV 3 =', expect: '120' }] },
  { name: 'Pol(1, √3)', milestone: 4, steps: [{ keys: 'SHIFT ADD 1 SHIFT RPAREN SQRT 3 RIGHT ) =', expect: 'r=2, θ=60' }] },
  { name: '∫₀^π sin x dx', milestone: 6, settings: { angleUnit: 'Rad' }, steps: [{ keys: 'INTEGRAL SIN X ) RIGHT 0 RIGHT SHIFT EXP =', expect: '2' }] },
  { name: 'd/dx(x³) at 2', milestone: 6, steps: [{ keys: 'SHIFT INTEGRAL X SHIFT SQUARE RIGHT 2 =', expect: '12' }] },
  { name: 'Σx, 1 to 10', milestone: 6, steps: [{ keys: 'SHIFT X X RIGHT 1 RIGHT 10 =', expect: '55' }] },
  { name: 'FACT 1014', milestone: 6, steps: [{ keys: '1014 = SHIFT DMS', expect: '2×3×13²' }] },
  { name: 'DMS addition', milestone: 6, steps: [{ keys: '2 DMS 20 DMS 30 DMS + 0 DMS 9 DMS 30 DMS =', expect: '2°30′0″' }] },
  { name: 'ENG and ←', milestone: 3, steps: [{ keys: '1234 = ENG', expect: '1.234×10³' }, { keys: 'SHIFT ENG', expect: '1234×10⁰' }] },
  {
    // MathI/DecimalO: in MathO, Ans×14 would show 199997/500.
    name: 'Fix 3 and Rnd', milestone: 6, settings: { ...MD, numberFormat: { kind: 'Fix', digits: 3 } },
    steps: [{ keys: '200 / 7 SHIFT EQ', expect: '28.571' }, { keys: 'SHIFT 0 =', expect: '28.571' }, { keys: '* 14 =', expect: '399.994' }],
  },
  { name: 'Sci 3', milestone: 3, settings: { numberFormat: { kind: 'Sci', digits: 3 } }, steps: [{ keys: '1 / 3 SHIFT EQ', expect: '3.33×10⁻¹' }] },
  { name: 'Norm 1: 1÷200', milestone: 3, steps: [{ keys: '1 / 200 SHIFT EQ', expect: '5×10⁻³' }] },
  { name: 'Norm 2: 1÷200', milestone: 3, settings: { numberFormat: { kind: 'Norm', mode: 2 } }, steps: [{ keys: '1 / 200 SHIFT EQ', expect: '0.005' }] },
  { name: '123456789×100', milestone: 3, steps: [{ keys: '123456789 * 100 =', expect: '1.23456789×10¹⁰' }] },
  { name: 'digit separator', milestone: 3, settings: { digitSeparator: true }, steps: [{ keys: '1234567 =', expect: '1,234,567' }] },
  { name: '1500×12%', milestone: 6, steps: [{ keys: '1500 * 12 SHIFT ANS =', expect: '180' }] },
  { name: '1÷0; 2+×3', milestone: 3, steps: [{ keys: '1 / 0 =', expect: 'Math ERROR' }, { keys: 'AC 2 + * 3 =', expect: 'Syntax ERROR' }] },
  { name: 'CALC 3A+B', milestone: 6, steps: [{ keys: '3 ALPHA NEG + ALPHA DMS CALC 5 = 10 =', expect: '25' }] },
  { name: 'SOLVE x²−2=0', milestone: 6, steps: [{ keys: 'X SQUARE - 2 ALPHA CALC 0 SHIFT CALC 1 =', expect: 'x=1.414213562\nL−R=0' }] },


  // ── Milestone 3: line editor and the Calculate app (key scripts) ─────────
  { name: 'LineI: sin(30)', milestone: 3, settings: LD, steps: [{ keys: 'SIN 30 =', expect: '0.5' }] },
  { name: 'LineI: tan(90) is Math ERROR', milestone: 3, settings: LD, steps: [{ keys: 'TAN 90 =', expect: 'Math ERROR' }] },
  {
    name: 'LineI: cos⁻¹(1⌟2) in Radian', milestone: 3, settings: { ...LD, angleUnit: 'Rad' },
    steps: [{ keys: 'SHIFT COS 1 FRAC 2 ) =', expect: '1.047197551' }],
  },
  { name: 'LineI: sin(π) in Radian is 0', milestone: 3, settings: { ...LD, angleUnit: 'Rad' }, steps: [{ keys: 'SIN SHIFT EXP ) =', expect: '0' }] },
  { name: 'LineI: log(2,16); log(1000)', milestone: 3, settings: LD, steps: [{ keys: 'LOG 2 SHIFT RPAREN 16 ) =', expect: '4' }, { keys: 'AC LOG 1000 =', expect: '3' }] },
  { name: 'LineI: SHIFT log▭▭ types log(', milestone: 3, settings: LD, steps: [{ keys: 'SHIFT NEG 3 SHIFT RPAREN 81 =', expect: '4' }] },
  { name: 'LineI: ln(e); e^(1)', milestone: 3, settings: LD, steps: [{ keys: 'LN ALPHA EXP =', expect: '1' }, { keys: 'SHIFT LN 1 =', expect: '2.718281828' }] },
  { name: 'LineI: (−8)^(1⌟3)', milestone: 3, settings: LD, steps: [{ keys: '( NEG 8 ) POWER 1 FRAC 3 ) =', expect: '−2' }] },
  { name: 'LineI: 2^(10); 3ˣ√(27); ∛(−27)', milestone: 3, settings: LD, steps: [
    { keys: '2 POWER 10 =', expect: '1024' }, { keys: 'AC 3 SHIFT POWER 27 =', expect: '3' }, { keys: 'AC SHIFT SQRT NEG 27 =', expect: '−3' },
  ] },
  { name: 'LineI: Pol(1,√(3))', milestone: 3, settings: LD, steps: [{ keys: 'SHIFT ADD 1 SHIFT RPAREN SQRT 3 ) ) =', expect: 'r=2, θ=60' }] },
  { name: 'LineI: Rec(2,60)', milestone: 3, settings: LD, steps: [{ keys: 'SHIFT SUB 2 SHIFT RPAREN 60 ) =', expect: 'x=1, y=1.732050808' }] },
  { name: 'LineI: Abs(−5); 0!; 3.5!', milestone: 3, settings: LD, steps: [
    { keys: 'SHIFT LPAREN NEG 5 =', expect: '5' }, { keys: 'AC 0 SHIFT INV =', expect: '1' }, { keys: 'AC 3 . 5 SHIFT INV =', expect: 'Math ERROR' },
  ] },
  { name: 'OPTN: (π÷2)ʳ in Degree is 90', milestone: 3, settings: LD, steps: [{ keys: '( SHIFT EXP / 2 ) OPTN 2 2 =', expect: '90' }] },
  { name: 'OPTN: sinh(1)', milestone: 3, settings: LD, steps: [{ keys: 'OPTN 1 1 1 ) =', expect: '1.175201194' }] },
  { name: 'OPTN: 999k + 25k (Engineer Symbol On)', milestone: 3, settings: { engineerSymbol: true }, steps: [{ keys: '999 OPTN 3 6 + 25 OPTN 3 6 =', expect: '1.024M' }] },
  { name: 'Ans: an operator after a result starts with Ans', milestone: 3, steps: [{ keys: '3 + 4 =', expect: '7' }, { keys: '* 2 =', expect: '14' }] },
  { name: '= repeats the last calculation', milestone: 3, steps: [{ keys: '5 =', expect: '5' }, { keys: '+ 1 =', expect: '6' }, { keys: '=', expect: '7' }] },
  { name: 'PreAns: Fibonacci', milestone: 3, steps: [
    { keys: '1 =', expect: '1' }, { keys: '1 =', expect: '1' }, { keys: 'ALPHA ANS + ANS =', expect: '2' }, { keys: '=', expect: '3' }, { keys: '=', expect: '5' },
  ] },
  { name: 'STO then a variable', milestone: 3, steps: [{ keys: '5 STO NEG', expect: '5' }, { keys: 'ALPHA NEG * 2 =', expect: '10' }] },
  { name: 'RECALL inserts a variable', milestone: 3, steps: [{ keys: '7 STO DMS', expect: '7' }, { keys: 'SHIFT STO DMS + 1 =', expect: '8' }] },
  { name: 'M+ and M−', milestone: 3, steps: [{ keys: '10 MPLUS', expect: '10' }, { keys: '3 SHIFT MPLUS', expect: '3' }, { keys: 'ALPHA MPLUS =', expect: '7' }] },
  { name: 'multi-statement', milestone: 3, steps: [{ keys: '2 + 3 ALPHA INTEGRAL ANS * 10 =', expect: '5' }, { keys: '=', expect: '50' }] },
  { name: 'Goto after Syntax ERROR', milestone: 3, steps: [{ keys: '2 + * 3 =', expect: 'Syntax ERROR' }, { keys: 'LEFT DEL =', expect: '5' }] },
  { name: 'AC after an error', milestone: 3, steps: [{ keys: '1 / 0 =', expect: 'Math ERROR' }, { keys: 'AC 5 =', expect: '5' }] },
  { name: 'history ▲ ▼', milestone: 3, steps: [{ keys: '1 + 1 =', expect: '2' }, { keys: '2 + 2 =', expect: '4' }, { keys: 'UP', expect: '2' }, { keys: 'DOWN', expect: '4' }] },
  { name: 'edit after a result', milestone: 3, steps: [{ keys: '12 + 3 =', expect: '15' }, { keys: 'LEFT DEL 4 =', expect: '16' }] },
  { name: 'LineI INS: overwrite', milestone: 3, settings: LD, steps: [{ keys: '123 LEFT LEFT SHIFT DEL 9 =', expect: '193' }] },

  // ── Milestone 4: textbook-style (2D) input (MathI, decimal results) ─
  { name: 'MathI: fraction template', milestone: 4, settings: MD, steps: [{ keys: 'FRAC 1 DOWN 2 RIGHT + 1 =', expect: '1.5' }] },
  { name: 'MathI: √2 + √8', milestone: 4, settings: MD, steps: [{ keys: 'SQRT 2 RIGHT + SQRT 8 =', expect: '4.242640687' }] },
  { name: 'MathI: 2^10; 10^2; e^0', milestone: 4, settings: MD, steps: [
    { keys: '2 POWER 10 =', expect: '1024' }, { keys: 'AC SHIFT LOG 2 =', expect: '100' }, { keys: 'AC SHIFT LN 0 =', expect: '1' },
  ] },
  { name: 'MathI: log₂8; |−5|', milestone: 4, settings: MD, steps: [{ keys: 'SHIFT NEG 2 RIGHT 8 =', expect: '3' }, { keys: 'AC SHIFT LPAREN NEG 5 =', expect: '5' }] },
  { name: 'MathI: 1⌟1⌟2 mixed fraction', milestone: 4, settings: MD, steps: [{ keys: 'SHIFT FRAC 1 RIGHT 1 DOWN 2 =', expect: '1.5' }] },
  { name: 'MathI: ³√27; ∛(−8)', milestone: 4, settings: MD, steps: [{ keys: 'SHIFT POWER 3 RIGHT 27 =', expect: '3' }, { keys: 'AC SHIFT SQRT NEG 8 =', expect: '−2' }] },
  { name: 'MathI: ◀ walks through both slots and out of a fraction', milestone: 4, settings: MD, steps: [{ keys: 'FRAC 6 DOWN 3 RIGHT LEFT LEFT LEFT LEFT LEFT 1 + =', expect: '3' }] },
  { name: 'MathI: ▲ from the denominator', milestone: 4, settings: MD, steps: [{ keys: 'FRAC 1 DOWN 4 UP 3 =', expect: '3.25' }] },
  { name: 'MathI: DEL removes an empty template', milestone: 4, settings: MD, steps: [{ keys: 'FRAC DEL 5 =', expect: '5' }] },
  { name: 'MathI: DEL at a template end steps in', milestone: 4, settings: MD, steps: [{ keys: 'SQRT 9 RIGHT DEL DEL 4 =', expect: '2' }] },
  { name: 'MathI: INS wraps what follows into √', milestone: 4, settings: MD, steps: [{ keys: '23 LEFT LEFT SHIFT DEL SQRT =', expect: '4.795831523' }] },
  { name: 'MathI: INS wraps 3 into a numerator', milestone: 4, settings: MD, steps: [{ keys: '3 + 1 LEFT LEFT LEFT SHIFT DEL FRAC DOWN 2 =', expect: '2.5' }] },
  { name: 'MathI: no overwrite mode', milestone: 4, settings: MD, steps: [{ keys: '123 LEFT LEFT SHIFT DEL 9 =', expect: '1923' }] },
  { name: 'MathI: UNDO and redo', milestone: 4, settings: MD, steps: [{ keys: '12 DEL ALPHA DEL =', expect: '12' }, { keys: '5 DEL ALPHA DEL ALPHA DEL =', expect: '' }] },
  { name: 'MathI: FRAC after a result puts Ans on top', milestone: 4, settings: MD, steps: [{ keys: '6 =', expect: '6' }, { keys: 'FRAC 4 =', expect: '1.5' }] },
  { name: 'MathI: x^□ after a result', milestone: 4, settings: MD, steps: [{ keys: '3 =', expect: '3' }, { keys: 'POWER 2 =', expect: '9' }] },
  { name: 'MathI: fraction in an exponent', milestone: 4, settings: MD, steps: [{ keys: '8 POWER FRAC 2 DOWN 3 =', expect: '4' }] },
  { name: 'MathI: Goto lands in the template', milestone: 4, settings: MD, steps: [{ keys: 'SQRT 2 + RIGHT =', expect: 'Syntax ERROR' }, { keys: 'LEFT 3 =', expect: '2.236067977' }] },

  // ── Milestone 5: exact results, S⇔D, ≈, a b/c ⇔ d/c ──────────────────────
  { name: 'MathO: 0.5 + 0.25', milestone: 5, steps: [{ keys: '0 . 5 + 0 . 2 5 =', expect: '3/4' }] },
  { name: 'S⇔D toggles', milestone: 5, steps: [{ keys: '1 / 3 =', expect: '1/3' }, { keys: 'SD', expect: '0.3333333333' }, { keys: 'SD', expect: '1/3' }] },
  { name: '≈ gives a decimal, S⇔D the fraction', milestone: 5, steps: [{ keys: '1 / 3 SHIFT EQ', expect: '0.3333333333' }, { keys: 'SD', expect: '1/3' }] },
  { name: 'sin 60; sin 45', milestone: 5, steps: [{ keys: 'SIN 60 =', expect: '√3/2' }, { keys: 'AC SIN 45 =', expect: '√2/2' }] },
  { name: '1 + √2', milestone: 5, steps: [{ keys: 'SQRT 2 RIGHT + 1 =', expect: '1+√2' }] },
  { name: '1 ÷ √2', milestone: 5, steps: [{ keys: '1 / SQRT 2 =', expect: '√2/2' }] },
  { name: '1 ÷ (1+√2) rationalised', milestone: 5, steps: [{ keys: 'FRAC 1 DOWN 1 + SQRT 2 =', expect: '−1+√2' }] },
  { name: '√2 × √2', milestone: 5, steps: [{ keys: 'SQRT 2 RIGHT * SQRT 2 =', expect: '2' }] },
  { name: 'π ÷ 4; 2π', milestone: 5, steps: [{ keys: 'SHIFT EXP / 4 =', expect: '(1/4)π' }, { keys: 'AC 2 SHIFT EXP =', expect: '2π' }] },
  { name: 'π form only below 10⁶', milestone: 5, steps: [{ keys: '1000000 SHIFT EXP =', expect: '3141592.654' }] },
  { name: '√1001 stays decimal', milestone: 5, steps: [{ keys: 'SQRT 1001 =', expect: '31.63858404' }] },
  { name: 'Ans keeps the fraction', milestone: 5, steps: [{ keys: '1 / 3 =', expect: '1/3' }, { keys: '* 3 =', expect: '1' }] },
  { name: 'cos⁻¹(1/2) in Degree', milestone: 5, steps: [{ keys: 'SHIFT COS FRAC 1 DOWN 2 =', expect: '60' }] },
  { name: 'Fraction Result a b/c', milestone: 5, settings: { fractionResult: 'ab/c' }, steps: [{ keys: '7 / 3 =', expect: '2⌋1⌋3' }, { keys: 'SHIFT SD', expect: '7/3' }] },
  { name: 'MathI/DecimalO: S⇔D shows the fraction', milestone: 5, settings: MD, steps: [{ keys: '1 / 4 =', expect: '0.25' }, { keys: 'SD', expect: '1/4' }] },
  { name: 'LineO: 1÷3 + 1÷4', milestone: 5, settings: { inputOutput: 'LineI/LineO' }, steps: [{ keys: '1 / 3 + 1 / 4 =', expect: '7⌟12' }, { keys: 'SD', expect: '0.5833333333' }] },
  { name: 'LineO: decimal input gives a decimal', milestone: 5, settings: { inputOutput: 'LineI/LineO' }, steps: [{ keys: '0 . 5 + 1 / 4 =', expect: '0.75' }] },
  { name: 'LineO: no surds', milestone: 5, settings: { inputOutput: 'LineI/LineO' }, steps: [{ keys: 'SQRT 8 ) =', expect: '2.828427125' }] },
  { name: 'LineO: mixed fraction', milestone: 5, settings: { inputOutput: 'LineI/LineO' }, steps: [{ keys: '7 / 3 =', expect: '7⌟3' }, { keys: 'SHIFT SD', expect: '2⌟1⌟3' }] },
  { name: 'ENG shows a decimal', milestone: 5, steps: [{ keys: '1 / 4 =', expect: '1/4' }, { keys: 'ENG', expect: '250×10⁻³' }] },

  // ── Milestone 6: CALC, SOLVE, calculus, FACT, °′″, Rnd, %, CONST, CONV ───
  { name: 'CALC again keeps or changes values', milestone: 6, steps: [{ keys: '3 ALPHA NEG + ALPHA DMS CALC 5 = 10 =', expect: '25' }, { keys: 'CALC = 1 =', expect: '16' }] },
  { name: 'CALC: = on the result asks again', milestone: 6, steps: [{ keys: 'ALPHA NEG SQUARE CALC 3 =', expect: '9' }, { keys: '= 4 =', expect: '16' }] },
  { name: 'CALC: assignment y=3x+2', milestone: 6, steps: [{ keys: 'ALPHA LPAREN ALPHA CALC 3 X + 2 CALC 4 =', expect: '14' }, { keys: 'AC ALPHA LPAREN =', expect: '14' }] },
  { name: 'CALC with no variables just calculates', milestone: 6, steps: [{ keys: '2 + 3 CALC', expect: '5' }] },
  { name: 'SOLVE: equation with a constant', milestone: 6, steps: [{ keys: '2 X + ALPHA NEG ALPHA CALC 10 SHIFT CALC 4 = 0 =', expect: 'x=3\nL−R=0' }] },
  { name: 'SOLVE: no variable', milestone: 6, steps: [{ keys: '2 + 3 SHIFT CALC', expect: 'Variable ERROR' }] },
  { name: 'SOLVE: no real root', milestone: 6, steps: [{ keys: 'X SQUARE + 1 SHIFT CALC 1 =', expect: 'Can\'t Solve' }] },
  { name: 'SOLVE stores the solution in x', milestone: 6, steps: [{ keys: 'X SQUARE - 9 SHIFT CALC 1 =', expect: 'x=3\nL−R=0' }, { keys: 'AC X =', expect: '3' }] },
  { name: '∫₀¹ x² dx', milestone: 6, steps: [{ keys: 'INTEGRAL X SQUARE RIGHT 0 RIGHT 1 =', expect: '0.3333333333' }] },
  { name: 'd/dx |x| at 0 is Math ERROR', milestone: 6, steps: [{ keys: 'SHIFT INTEGRAL SHIFT LPAREN X RIGHT RIGHT 0 =', expect: 'Math ERROR' }] },
  { name: 'Σ with a > b', milestone: 6, steps: [{ keys: 'SHIFT X X RIGHT 5 RIGHT 1 =', expect: 'Math ERROR' }] },
  { name: 'Σ inside Σ', milestone: 6, steps: [{ keys: 'SHIFT X SHIFT X X RIGHT 1 RIGHT 2 RIGHT RIGHT 1 RIGHT 2 =', expect: 'Syntax ERROR' }] },
  { name: 'LineI ∫(sin(x),0,π)', milestone: 6, settings: { ...LD, angleUnit: 'Rad' }, steps: [{ keys: 'INTEGRAL SIN X ) SHIFT RPAREN 0 SHIFT RPAREN SHIFT EXP ) =', expect: '2' }] },
  { name: 'FACT twice restores', milestone: 6, steps: [{ keys: '1014 = SHIFT DMS SHIFT DMS', expect: '1014' }] },
  { name: 'FACT of a big prime factor', milestone: 6, steps: [{ keys: '2036182 = SHIFT DMS', expect: '2×(1018091)' }, { keys: 'AC 1022117 = SHIFT DMS', expect: '(1022117)' }] },
  { name: 'FACT of a fraction', milestone: 6, steps: [{ keys: '1 / 2 = SHIFT DMS', expect: 'Math ERROR' }] },
  { name: '°′″ toggles a result', milestone: 6, steps: [{ keys: '2 . 255 = DMS', expect: '2°15′18″' }, { keys: 'DMS', expect: '2.255' }] },
  { name: '°′″ times a number', milestone: 6, steps: [{ keys: '2 DMS 20 DMS * 3 . 5 =', expect: '8°10′0″' }] },
  { name: '50%', milestone: 6, steps: [{ keys: '50 SHIFT ANS =', expect: '1/2' }] },
  { name: 'CONST h', milestone: 6, steps: [{ keys: 'SHIFT 7 1 1 =', expect: '6.62606957×10⁻³⁴' }] },
  { name: 'CONST: second page of Atomic&Nuclear', milestone: 6, steps: [{ keys: 'SHIFT 7 3 DOWN 3 =', expect: '10973731.57' }] },
  { name: 'CONV 68 °F to °C', milestone: 6, steps: [{ keys: '68 SHIFT 8 9 1 =', expect: '20' }] },
  // Milestone 7: MENU, SETUP, RESET.
  { name: 'SETUP Fix 2', milestone: 7, steps: [{ keys: 'SHIFT MENU 1 2 SHIFT MENU 3 1 2 2 ÷ 3 =', expect: '0.67' }] },
  { name: 'SETUP Sci 3', milestone: 7, steps: [{ keys: 'SHIFT MENU 1 2 SHIFT MENU 3 2 3 1234 =', expect: '1.23×10³' }] },
  { name: 'SETUP Radian: sin(π÷2)', milestone: 7, steps: [{ keys: 'SHIFT MENU 2 2 SIN SHIFT EXP ÷ 2 ) =', expect: '1' }] },
  { name: 'SETUP Decimal Mark Comma', milestone: 7, steps: [{ keys: 'SHIFT MENU 1 2 SHIFT MENU DOWN DOWN 3 2 1 ÷ 4 =', expect: '0,25' }] },
  { name: 'SETUP Fraction Result ab/c', milestone: 7, steps: [{ keys: 'SHIFT MENU DOWN 1 1 7 ÷ 3 =', expect: '2⌋1⌋3' }] },
  { name: 'RESET Memory clears variables', milestone: 7, steps: [{ keys: '5 STO NEG SHIFT 9 2 = AC ALPHA NEG =', expect: '0' }] },
  { name: 'RESET Setup Data keeps variables', milestone: 7, steps: [{ keys: '5 STO NEG SHIFT 9 1 = AC ALPHA NEG =', expect: '5' }] },
  { name: 'Initialize All returns to Calculate', milestone: 7, steps: [{ keys: 'MENU 4 SHIFT 9 3 = AC 1 + 1 =', expect: '2' }] },
  { name: 'MENU 1 clears history', milestone: 7, steps: [{ keys: '1 + 1 = MENU 1 UP 3 =', expect: '3' }] },
  { name: 'CONV after a result uses Ans', milestone: 6, settings: MD, steps: [{ keys: '10 = SHIFT 8 1 1 =', expect: '25.4' }] },
  { name: 'CONV binds looser than −', milestone: 6, settings: MD, steps: [{ keys: 'NEG 40 SHIFT 8 9 1 =', expect: '−40' }] },

  // ── Apps (milestones 8–10): flows become key scripts in their milestone ──
  // Milestone 8: Complex, Base-N, Matrix, Vector (entered from MENU 2–5).
  { name: 'Complex (1+i)²', milestone: 8, steps: [{ keys: 'MENU 2 ( 1 + ENG ) SQUARE =', expect: '2i' }] },
  { name: 'Complex Abs(3+4i)', milestone: 8, steps: [{ keys: 'MENU 2 SHIFT ( 3 + 4 ENG =', expect: '5' }] },
  { name: 'Complex Argument(1+i)', milestone: 8, steps: [{ keys: 'MENU 2 OPTN 1 1 + ENG ) =', expect: '45' }] },
  { name: 'Complex 1÷(1+i) exact parts', milestone: 8, steps: [{ keys: 'MENU 2 1 ÷ ( 1 + ENG ) =', expect: '1/2−1/2i' }] },
  { name: 'Complex √(−4)', milestone: 8, steps: [{ keys: 'MENU 2 SQRT NEG 4 =', expect: '2i' }] },
  { name: 'Complex conjugate', milestone: 8, steps: [{ keys: 'MENU 2 OPTN 2 3 + 4 ENG ) =', expect: '3−4i' }] },
  { name: 'Complex r∠θ input 2∠90', milestone: 8, steps: [{ keys: 'MENU 2 2 OPTN DOWN 3 90 =', expect: '2i' }] },
  { name: 'Complex ▶r∠θ', milestone: 8, steps: [{ keys: 'MENU 2 1 + ENG OPTN DOWN 1 =', expect: '√2∠45' }] },
  { name: 'Complex SETUP r∠θ result', milestone: 8, steps: [{ keys: 'MENU 2 SHIFT MENU DOWN 2 2 SQRT 3 RIGHT + ENG =', expect: '2∠30' }] },
  { name: 'Complex LineO splits the parts', milestone: 8, settings: { inputOutput: 'LineI/LineO' }, steps: [{ keys: 'MENU 2 3 + 4 ENG =', expect: '3, +4i' }] },
  { name: 'Complex Ans keeps i', milestone: 8, steps: [{ keys: 'MENU 2 ENG = ANS SQUARE =', expect: '−1' }] },
  { name: 'Base-N DEC 255 → HEX', milestone: 8, steps: [{ keys: 'MENU 3 255 = POWER', expect: '000000FF' }] },
  { name: 'Base-N DEC 255 → BIN', milestone: 8, steps: [{ keys: 'MENU 3 255 = LOG', expect: '00000000000000000000000011111111' }] },
  { name: 'Base-N Not(0)', milestone: 8, steps: [{ keys: 'MENU 3 OPTN DOWN 5 0 ) =', expect: '−1' }] },
  { name: 'Base-N HEX F+1', milestone: 8, steps: [{ keys: 'MENU 3 POWER TAN + 1 =', expect: '00000010' }] },
  { name: 'Base-N division truncates', milestone: 8, steps: [{ keys: 'MENU 3 7 ÷ 2 =', expect: '3' }] },
  { name: 'Base-N overflow', milestone: 8, steps: [{ keys: 'MENU 3 2147483647 + 1 =', expect: 'Math ERROR' }] },
  { name: 'Base-N BIN 1100 and 1010', milestone: 8, steps: [{ keys: 'MENU 3 LOG 1100 OPTN DOWN 1 1010 = SQUARE', expect: '8' }] },
  { name: 'Base-N prefix h in DEC', milestone: 8, steps: [{ keys: 'MENU 3 OPTN 2 TAN TAN =', expect: '255' }] },
  { name: 'Base-N HEX FFFFFFFF is −1', milestone: 8, steps: [{ keys: 'MENU 3 POWER TAN TAN TAN TAN TAN TAN TAN TAN = SQUARE', expect: '−1' }] },
  { name: 'Base-N digit 2 in BIN', milestone: 8, steps: [{ keys: 'MENU 3 LOG 12 =', expect: 'Syntax ERROR' }] },
  { name: 'Matrix det', milestone: 8, steps: [{ keys: 'MENU 4 1 2 2 1 = 2 = 3 = 4 = AC OPTN 8 OPTN 3 ) =', expect: '−2' }] },
  {
    name: 'Matrix inverse', milestone: 8,
    steps: [{ keys: 'MENU 4 1 2 2 1 = 2 = 3 = 4 = AC OPTN 3 INV =', expect: '[[−2, 1], [3/2, −1/2]]' }],
  },
  { name: 'Matrix square', milestone: 8, steps: [{ keys: 'MENU 4 1 2 2 1 = 2 = 3 = 4 = AC OPTN 3 SQUARE =', expect: '[[7, 10], [15, 22]]' }] },
  { name: 'Matrix transpose', milestone: 8, steps: [{ keys: 'MENU 4 1 2 3 1 = 2 = 3 = 4 = 5 = 6 = AC OPTN 9 OPTN 3 ) =', expect: '[[1, 4], [2, 5], [3, 6]]' }] },
  { name: 'Matrix scalar × and MatAns', milestone: 8, steps: [{ keys: 'MENU 4 1 1 2 1 = 2 = AC 3 OPTN 3 = × 2 =', expect: '[[6, 12]]' }] },
  { name: 'Matrix Identity(2)', milestone: 8, steps: [{ keys: 'MENU 4 AC OPTN DOWN 1 2 ) =', expect: '[[1, 0], [0, 1]]' }] },
  { name: 'Matrix size mismatch', milestone: 8, steps: [{ keys: 'MENU 4 1 2 2 AC OPTN 1 2 1 3 AC OPTN 3 + OPTN 4 =', expect: 'Dimension ERROR' }] },
  { name: 'Matrix singular inverse', milestone: 8, steps: [{ keys: 'MENU 4 1 2 2 1 = 2 = 2 = 4 = AC OPTN 3 INV =', expect: 'Math ERROR' }] },
  {
    name: 'Vector dot product', milestone: 8,
    steps: [{ keys: 'MENU 5 1 3 1 = 2 = 3 = AC OPTN 1 2 3 4 = 5 = 6 = AC OPTN 3 OPTN 8 OPTN 4 =', expect: '32' }],
  },
  {
    name: 'Vector cross product', milestone: 8,
    steps: [{ keys: 'MENU 5 1 3 1 = 2 = 3 = AC OPTN 1 2 3 4 = 5 = 6 = AC OPTN 3 × OPTN 4 =', expect: '[−3, 6, −3]' }],
  },
  { name: 'Vector length', milestone: 8, steps: [{ keys: 'MENU 5 1 2 3 = 4 = AC SHIFT ( OPTN 3 =', expect: '5' }] },
  { name: 'Vector angle', milestone: 8, steps: [{ keys: 'MENU 5 1 2 1 = 0 = AC OPTN 1 2 2 0 = 1 = AC OPTN DOWN 1 OPTN 3 SHIFT ) OPTN 4 =', expect: '90' }] },
  { name: 'Vector unit vector', milestone: 8, steps: [{ keys: 'MENU 5 1 2 3 = 4 = AC OPTN DOWN 2 OPTN 3 =', expect: '[3/5, 4/5]' }] },
  { name: 'Vector size mismatch', milestone: 8, steps: [{ keys: 'MENU 5 1 2 AC OPTN 1 2 3 AC OPTN 3 + OPTN 4 =', expect: 'Dimension ERROR' }] },
  { name: 'Statistics 1-Var', milestone: 9, steps: [
    { keys: 'MENU 6 1 1 = 2 = 3 = 4 = 5 = AC OPTN 5 2 =', expect: '3' },
    { keys: 'OPTN 5 4 =', expect: '√2' },
    { keys: 'OPTN 3', expect: 'x\u0304=3, Σx=15, Σx²=55, σ²x=2, σx=1.414213562, s²x=2.5, sx=1.58113883, n=5, min(x)=1, Q₁=1.5, Med=3, Q₃=4.5, max(x)=5' },
  ] },
  { name: 'Statistics values in decimal', milestone: 9, settings: MD, steps: [
    { keys: 'MENU 6 1 1 = 2 = 3 = 4 = 5 = AC OPTN 5 4 =', expect: '1.414213562' },
    { keys: 'OPTN 5 6 =', expect: '1.58113883' },
  ] },
  { name: 'Statistics y=a+bx', milestone: 9, steps: [
    { keys: 'MENU 6 2 1 = 2 = 3 = UP UP UP RIGHT 2 = 4 = 6 = AC OPTN 4', expect: 'a=0, b=2, r=1' },
  ] },
  { name: 'Statistics quartiles', milestone: 9, steps: [
    { keys: 'MENU 6 1 1 = 2 = 3 = 4 = 5 = 6 = 7 = AC OPTN 6 3 =', expect: '2' },
    { keys: 'OPTN 6 5 =', expect: '6' },
  ] },
  { name: 'Statistics with no data', milestone: 9, steps: [{ keys: 'MENU 6 1 AC OPTN 3', expect: 'Math ERROR' }] },
  { name: 'Normal CD', milestone: 9, steps: [{ keys: 'MENU 7 2 NEG 1 = 1 = 1 = 0 =', expect: '0.6826894921' }] },
  { name: 'Inverse Normal', milestone: 9, steps: [{ keys: 'MENU 7 3 0 . 975 = 1 = 0 =', expect: '1.959963985' }] },
  { name: 'Binomial PD', milestone: 9, steps: [{ keys: 'MENU 7 4 2 3 = 5 = 0 . 5 =', expect: '0.3125' }] },
  { name: 'Binomial PD list', milestone: 9, steps: [{ keys: 'MENU 7 4 1 0 = 1 = 2 = = 2 = 0 . 5 =', expect: '0.25, 0.5, 0.25' }] },
  { name: 'Poisson PD', milestone: 9, steps: [{ keys: 'MENU 7 6 2 2 = 3 =', expect: '0.2240418077' }] },
  { name: 'Binomial p out of range', milestone: 9, steps: [{ keys: 'MENU 7 4 2 1 = 2 = 2 =', expect: 'Math ERROR' }] },
  { name: 'Table x²', milestone: 9, steps: [{ keys: 'MENU 9 X SQUARE = 1 = 5 = 1 =', expect: '1, 4, 9, 16, 25' }] },
  { name: 'Table too many rows', milestone: 9, steps: [{ keys: 'MENU 9 X = 1 = 46 = 1 =', expect: 'Range ERROR' }] },
  { name: 'Spreadsheet sum', milestone: 10, steps: [
    { keys: 'MENU 8 1 = OPTN 1 ALPHA NEG 1 + 1 = ALPHA NEG 2 ALPHA INTEGRAL ALPHA NEG 10 = DOWN', expect: '3' },
    { keys: 'UP UP RIGHT ALPHA CALC OPTN 6 ALPHA NEG 1 ALPHA INTEGRAL ALPHA NEG 10 ) = UP', expect: '55' },
  ] },
  { name: 'Spreadsheet circular', milestone: 10, steps: [{ keys: 'MENU 8 ALPHA CALC ALPHA NEG 1 + 1 =', expect: 'Circular ERROR' }] },
  { name: 'Spreadsheet copy moves references', milestone: 10, steps: [
    { keys: 'MENU 8 2 = 3 = UP UP RIGHT ALPHA CALC ALPHA NEG 1 × 10 = UP OPTN 7 DOWN =', expect: '30' },
  ] },
  { name: 'Simultaneous equations', milestone: 10, steps: [{ keys: 'MENU NEG 1 2 1 = 1 = 3 = 1 = NEG 1 = 1 = =', expect: 'x=2, y=1' }] },
  { name: 'Simultaneous, no solution', milestone: 10, steps: [{ keys: 'MENU NEG 1 2 1 = 1 = 3 = 2 = 2 = 5 = =', expect: 'No Solution' }] },
  { name: 'Quadratic', milestone: 10, steps: [
    { keys: 'MENU NEG 2 2 1 = 2 = NEG 2 = =', expect: 'x₁=−1+√3, x₂=−1−√3, x-Value Minimum=−1, y-Value Minimum=−3' },
  ] },
  { name: 'Cubic', milestone: 10, steps: [{ keys: 'MENU NEG 2 3 1 = NEG 6 = 11 = NEG 6 = =', expect: 'x₁=3, x₂=2, x₃=1' }] },
  { name: 'Inequality', milestone: 10, steps: [{ keys: 'MENU DMS 2 1 1 = NEG 3 = 2 = =', expect: 'x<1, 2<x' }] },
  { name: 'Inequality, all real numbers', milestone: 10, steps: [{ keys: 'MENU DMS 2 1 1 = 0 = 1 = =', expect: 'All Real Numbers' }] },
  { name: 'Ratio', milestone: 10, steps: [{ keys: 'MENU INV 1 1 = 2 = 10 = =', expect: 'X=5' }] },
  { name: 'Ratio zero', milestone: 10, steps: [{ keys: 'MENU INV 1 0 = 2 = 10 = =', expect: 'Math ERROR' }] },
  // Milestone 11: QR codes hold a link to this app's own viewer page (tests use the base https://apcal.example/).
  { name: 'QR code of a calculation', milestone: 11, steps: [
    { keys: '1 + 2 = SHIFT OPTN', expect: 'https://apcal.example/#/qr?d=eyJhIjoiYyIsImUiOiIxKzIiLCJyIjoiMyJ9' },
    { keys: 'AC', expect: '3' },
  ] },
  { name: 'QR code, Version 3 holds a short input', milestone: 11, settings: { qrCode: 'Version 3' }, steps: [
    { keys: '7 SHIFT OPTN', expect: 'https://apcal.example/#/qr?d=eyJhIjoiYyIsImUiOiI3In0' },
  ] },
  { name: 'QR code, Version 3 too small', milestone: 11, settings: { qrCode: 'Version 3' }, steps: [
    { keys: '1 + 2 + 3 = SHIFT OPTN', expect: 'Not Supported (Version 3)' },
    { keys: 'AC', expect: '6' },
  ] },
  // Milestone 12: argument checks found while timing every function.
  { name: 'RanInt# needs whole numbers', milestone: 12, steps: [{ keys: 'ALPHA DOT 1 DOT 5 SHIFT RPAREN 3 ) =', expect: 'Argument ERROR' }] },
  { name: 'RanInt# with a ≥ b', milestone: 12, steps: [{ keys: 'ALPHA DOT 3 SHIFT RPAREN 3 ) =', expect: 'Math ERROR' }] },
];
