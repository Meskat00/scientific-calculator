/** Milestone 8 maths: complex numbers, Base-N integers, matrices and vectors, plus their app screens and saving. */
import { describe, expect, it } from 'vitest';
import { CalcError } from '../../src/engine/errors';
import { D } from '../../src/engine/number';
import { cDiv, cMul, cPowInt, evaluateComplex, fromPolar, toPolar, type Cx } from '../../src/engine/complex';
import { baseText, evaluateBaseN, joinLiterals } from '../../src/engine/basen';
import { cross, determinant, dot, identity, matInverse, matMul, transpose, type Mat } from '../../src/engine/linalg';
import { parse } from '../../src/parser/parser';
import { INITIAL_STATE, press, type MachineState } from '../../src/machine/machine';
import { answerText, screenOf } from '../../src/machine/view';
import { fromSaved, toSaved } from '../../src/persist/persist';
import { renderScreen } from '../../src/lcd/render';
import { seq } from '../golden/seq';

const n = (s: string) => new D(s);
const z = (re: string, im: string): Cx => ({ re: n(re), im: n(im) });
const txt = (c: Cx) => `${c.re.toSignificantDigits(12).toString()},${c.im.toSignificantDigits(12).toString()}`;
const mat = (rows: string[][]): Mat => rows.map((r) => r.map(n));
const matTxt = (m: Mat) => m.map((r) => r.map((x) => x.toSignificantDigits(12).toString()).join(' ')).join(';');
const run = (keys: string, s: MachineState = INITIAL_STATE): MachineState => seq(keys).reduce(press, s);

describe('complex arithmetic', () => {
  it('multiplies, divides and raises to integer powers', () => {
    expect(txt(cMul(z('1', '2'), z('3', '-1')))).toBe('5,5');
    expect(txt(cDiv(z('1', '0'), z('0', '1')))).toBe('0,-1');
    expect(txt(cPowInt(z('0', '1'), n('4')))).toBe('1,0');
    expect(txt(cPowInt(z('1', '1'), n('-2')))).toBe('0,-0.5');
  });

  it('refuses division by 0', () => {
    expect(() => cDiv(z('1', '1'), z('0', '0'))).toThrow(CalcError);
  });

  it('converts between rectangular and polar form', () => {
    const p = toPolar(z('0', '2'), 'Deg');
    expect(p.r.toString()).toBe('2');
    expect(p.theta.toSignificantDigits(12).toString()).toBe('90');
    expect(txt(fromPolar(n('2'), n('180'), 'Deg'))).toBe('-2,0');
    expect(txt(fromPolar(n('-1'), n('0'), 'Deg'))).toBe('-1,0');
  });

  it('evaluates an expression tree with i', () => {
    const tree = parse(['lparen', 'digit.2', 'add', 'imag', 'rparen', 'mul', 'imag']);
    expect(tree).not.toBeNull();
    if (tree) expect(txt(evaluateComplex(tree, { angle: 'Deg' }))).toBe('-1,2');
  });
});

describe('Base-N', () => {
  it('reads literals in the current base', () => {
    const { tokens } = joinLiterals(['hex.F', 'hex.F', 'add', 'digit.1'], 'HEX');
    const tree = parse(tokens);
    expect(tree && evaluateBaseN(tree)).toBe(256n);
  });

  it('writes two’s complement in HEX, BIN and OCT, signed in DEC', () => {
    expect(baseText(-1n, 'HEX')).toBe('FFFFFFFF');
    expect(baseText(-1n, 'OCT')).toBe('37777777777');
    expect(baseText(5n, 'BIN')).toBe('00000000000000000000000000000101');
    expect(baseText(-5n, 'DEC')).toBe('−5');
  });

  it('shows the Base-N tag and 32 binary digits on two rows', () => {
    const s = run('MENU 3 255 = LOG');
    expect(screenOf(s).lines.slice(-3, -1)).toEqual(['0000000000000000', '0000000011111111']);
    expect(answerText(s)).toBe('00000000000000000000000011111111');
  });
});

describe('matrices', () => {
  const m = mat([['1', '2'], ['3', '4']]);
  it('finds the determinant, inverse, product and transpose', () => {
    expect(determinant(m, 0).toString()).toBe('-2');
    expect(matTxt(matInverse(m, 0))).toBe('-2 1;1.5 -0.5');
    expect(matTxt(matMul(m, matInverse(m, 0), 0))).toBe('1 0;0 1');
    expect(matTxt(transpose(mat([['1', '2', '3']])))).toBe('1;2;3');
    expect(matTxt(identity(n('3'), 0))).toBe('1 0 0;0 1 0;0 0 1');
  });

  it('finds the determinant of a 4×4 that needs a row swap', () => {
    const p = mat([['0', '1', '0', '0'], ['1', '0', '0', '0'], ['0', '0', '2', '0'], ['0', '0', '0', '3']]);
    expect(determinant(p, 0).toString()).toBe('-6');
  });

  it('refuses mismatched sizes and singular inverses', () => {
    expect(() => matMul(m, mat([['1', '2', '3']]), 0)).toThrow(CalcError);
    expect(() => matInverse(mat([['1', '2'], ['2', '4']]), 0)).toThrow(CalcError);
    expect(() => identity(n('5'), 0)).toThrow(CalcError);
  });
});

describe('vectors', () => {
  it('finds dot and cross products', () => {
    expect(dot([n('1'), n('2'), n('3')], [n('4'), n('5'), n('6')], 0).toString()).toBe('32');
    expect(cross([n('1'), n('0'), n('0')], [n('0'), n('1'), n('0')], 0).map(String)).toEqual(['0', '0', '1']);
    expect(() => dot([n('1'), n('2')], [n('1'), n('2'), n('3')], 0)).toThrow(CalcError);
  });
});

describe('app screens and saving', () => {
  it('draws a matrix grid with its bottom line', () => {
    const s = run('MENU 4 1 2 2 1 = 2 =');
    const body = screenOf(s).body;
    expect(body.kind).toBe('grid');
    if (body.kind === 'grid') {
      expect(body.title).toBe('MatA');
      expect(body.sel).toEqual({ r: 1, c: 0 });
    }
    expect(renderScreen(screenOf(s)).toAscii()).toContain('#');
  });

  it('keeps matrices, vectors and complex Ans across a save', () => {
    let s = run('MENU 4 1 2 2 1 = 2 = 3 = 4 = AC');
    s = run('MENU 2 ENG =', s);
    const back = fromSaved(INITIAL_STATE, JSON.parse(JSON.stringify(toSaved(s))));
    expect(back.memory.mats?.A?.map((r) => r.map(String))).toEqual([['1', '2'], ['3', '4']]);
    expect(back.memory.imag?.Ans?.toString()).toBe('1');
  });

  it('Initialize All clears matrices', () => {
    const s = run('MENU 4 1 2 2 1 = 2 = 3 = 4 = AC SHIFT 9 3 =');
    expect(s.memory.mats).toBeUndefined();
  });
});
