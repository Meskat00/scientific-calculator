// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { capacity, encodeQr, penalty, qrAscii, sizeOf, alignmentPositions } from '../../src/qr/encode';
import {
  MAX_CODES, decodePayload, encodePayload, fromBase64Url, parseViewerHash, qrTexts, toBase64Url, viewerLink,
} from '../../src/qr/payload';
import { fromText, packTokens } from '../../src/parser/text';
import { viewerModel, polyLabel, type Section } from '../../src/qr/viewer-model';
import { escapeXml, plotSvg } from '../../src/qr/plot';
import { collect, renderViewer } from '../../src/ui/viewer';
import { INITIAL_STATE, press, type MachineState } from '../../src/machine/machine';
import { answerText, screenOf } from '../../src/machine/view';
import { renderScreen } from '../../src/lcd/render';
import { D } from '../../src/engine/number';
import { seq } from '../golden/seq';
import { QR_FIXTURES } from './fixtures';

const run = (keys: string, settings: Partial<MachineState['settings']> = {}): MachineState =>
  seq(keys).reduce(press, { ...INITIAL_STATE, settings: { ...INITIAL_STATE.settings, ...settings } });

const payloadOf = (s: MachineState) => {
  const data = s.qr?.data;
  if (!data) throw new Error('no QR open');
  const p = decodePayload(data);
  if (!p) throw new Error('bad payload');
  return p;
};

const text = (sections: readonly Section[]): string =>
  sections.map((s) => (s.kind === 'text' ? s.lines.join('\n') : s.kind === 'table' ? s.rows.map((r) => r.join(' ')).join('\n') : `[plot ${s.heading}]`)).join('\n');

class MemStorage {
  private m = new Map<string, string>();
  get length(): number { return this.m.size; }
  clear(): void { this.m.clear(); }
  getItem(k: string): string | null { return this.m.get(k) ?? null; }
  key(i: number): string | null { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string): void { this.m.delete(k); }
  setItem(k: string, v: string): void { this.m.set(k, v); }
}

describe('QR encoder', () => {
  it.each(QR_FIXTURES.map((f) => [f.version, f.ecl, f.mask, f] as const))('matches the reference symbol, version %i-%s mask %i', (_v, _e, _m, f) => {
    expect(qrAscii(encodeQr(f.text, f.version, f.ecl, f.mask)).split('\n').join('/')).toBe(f.ascii);
  });

  it('knows the byte-mode capacities', () => {
    expect(capacity(1, 'L')).toBe(17);
    expect(capacity(3, 'L')).toBe(53);
    expect(capacity(3, 'M')).toBe(42);
    expect(capacity(11, 'L')).toBe(321);
    expect(capacity(11, 'M')).toBe(251);
    expect(capacity(11, 'H')).toBe(137);
  });

  it('sizes and alignment patterns', () => {
    expect(sizeOf(3)).toBe(29);
    expect(sizeOf(11)).toBe(61);
    expect(alignmentPositions(3)).toEqual([6, 22]);
    expect(alignmentPositions(11)).toEqual([6, 30, 54]);
  });

  it('refuses data one byte too long, and accepts the capacity exactly', () => {
    expect(() => encodeQr('a'.repeat(53), 3, 'L')).not.toThrow();
    expect(() => encodeQr('a'.repeat(54), 3, 'L')).toThrow(RangeError);
    expect(() => encodeQr('a', 12, 'L')).toThrow(RangeError);
  });

  it('chooses the mask with the lowest penalty', () => {
    const auto = encodeQr('https://apcal.example/#/qr?d=abc', 3, 'L');
    const best = Math.min(...Array.from({ length: 8 }, (_, m) => penalty(encodeQr('https://apcal.example/#/qr?d=abc', 3, 'L', m).modules)));
    expect(penalty(auto.modules)).toBe(best);
  });
});

describe('payload text', () => {
  it('base64url round trip, including multi-byte text', () => {
    for (const t of ['', 'a', 'ab', 'abc', '√π×÷ x²', '{"a":"c"}']) {
      const b = new TextEncoder().encode(t);
      const enc = toBase64Url(b);
      expect(enc).toMatch(/^[A-Za-z0-9_-]*$/);
      expect(new TextDecoder().decode(fromBase64Url(enc))).toBe(t);
    }
    expect(() => fromBase64Url('a')).toThrow();
    expect(() => fromBase64Url('ab+c')).toThrow();
  });

  it('packs tokens so they read back exactly', () => {
    const cases: string[][] = [
      ['digit.1', 'add', 'digit.2'],
      ['sqrt', 'digit.2', 'rparen'],
      ['e', 'power', 'digit.2', 'rparen'], // "e" then "^(" would read as e^( if joined
      ['var.x', 'square', 'sub', 'digit.2', 'eqsign', 'digit.0'],
      ['integral', 'sin', 'var.x', 'rparen', 'comma', 'digit.0', 'comma', 'pi', 'rparen'],
      ['var.E', 'mul', 'var.A'],
    ];
    for (const t of cases) expect(fromText(packTokens(t))).toEqual(t);
    expect(packTokens(['digit.1', 'add', 'digit.2'])).toBe('1+2');
  });

  it('decodes only objects with an app code', () => {
    expect(decodePayload(encodePayload({ a: 'c', e: '1' }))).toEqual({ a: 'c', e: '1' });
    expect(decodePayload(toBase64Url(new TextEncoder().encode('[1,2]')))).toBeNull();
    expect(decodePayload('!!')).toBeNull();
    expect(decodePayload(toBase64Url(new Uint8Array([0xff, 0xfe])))).toBeNull();
  });
});

describe('links and codes', () => {
  it('one code when the link fits', () => {
    const data = encodePayload({ a: 'c', e: '1+2', r: '3' });
    expect(qrTexts(data, 11)).toEqual([viewerLink(data)]);
    expect(viewerLink(data, '')).toBe(`#/qr?d=${data}`);
  });

  it('Version 11 splits a long payload into parts that join back', () => {
    const data = encodePayload({ a: 's', t: 'single', x: Array.from({ length: 120 }, (_, i) => String(i * 7.5)) });
    const texts = qrTexts(data, 11) ?? [];
    expect(texts.length).toBeGreaterThan(1);
    for (const t of texts) expect(t.length).toBeLessThanOrEqual(capacity(11, 'L'));
    const storage = new MemStorage();
    let got: ReturnType<typeof collect> | null = null;
    // Opened out of order: still joins.
    for (const t of [...texts].reverse()) {
      const route = parseViewerHash(t.slice(t.indexOf('#')));
      expect(route?.kind).toBe('part');
      if (route) got = collect(route, storage);
    }
    expect(got).toEqual({ data });
    expect(storage.length).toBe(0);
  });

  it('Version 3 refuses what does not fit instead of splitting', () => {
    expect(qrTexts(encodePayload({ a: 'c', e: '1+2+3', r: '6' }), 3)).toBeNull();
    expect(qrTexts(encodePayload({ a: 'c', e: '7' }), 3)).toHaveLength(1);
  });

  it('gives up past the most codes', () => {
    expect(qrTexts('A'.repeat(300 * (MAX_CODES + 1)), 11)).toBeNull();
  });

  it('reads only well-formed viewer addresses', () => {
    expect(parseViewerHash('#/qr?d=abc_-')).toEqual({ kind: 'whole', data: 'abc_-' });
    expect(parseViewerHash('#/qr?p=2.3.ab12&d=xyz')).toEqual({ kind: 'part', index: 2, count: 3, id: 'ab12', data: 'xyz' });
    for (const bad of ['#/', '', '#/qr', '#/qr?d=<script>', '#/qr?p=4.3.ab&d=x', '#/qr?p=0.3.ab&d=x', '#/qr?p=1.3.AB!&d=x', '#/qr?p=1.99.ab&d=x']) {
      expect(parseViewerHash(bad)).toBeNull();
    }
  });
});

describe('the QR screen', () => {
  it('SHIFT OPTN shows the code over the whole LCD and AC closes it', () => {
    const s = run('1 + 2 = SHIFT OPTN');
    const m = screenOf(s);
    expect(m.body.kind).toBe('qr');
    expect(m.indicators.size).toBe(0);
    expect(m.lines).toEqual(['QR Code']);
    if (m.body.kind === 'qr') expect(m.body.modules).toHaveLength(61);
    const buf = renderScreen(m);
    // Version 11 at one dot a module, centred: the top-left finder's corner is dark.
    expect(buf.get(65, 1)).toBe(1);
    expect(buf.get(64, 1)).toBe(0);
    const closed = press(s, 'AC');
    expect(closed.qr).toBeNull();
    expect(answerText(closed)).toBe('3');
  });

  it('Version 3 draws 29 modules two dots each', () => {
    const s = run('7 SHIFT OPTN', { qrCode: 'Version 3' });
    const m = screenOf(s);
    expect(m.body.kind === 'qr' && m.body.modules.length).toBe(29);
    const buf = renderScreen(m);
    const x0 = (192 - 58) >> 1;
    expect(buf.get(x0, 2)).toBe(1);
    expect(buf.get(x0 + 1, 3)).toBe(1);
  });

  it('▲ ▼ page through several codes; other keys do nothing', () => {
    let s = run('MENU 6 1');
    for (let i = 0; i < 40; i++) s = seq(`${100 + i * 13} =`).reduce(press, s);
    s = seq('SHIFT OPTN').reduce(press, s);
    const count = screenOf(s).body.kind === 'qr' ? (screenOf(s).body as { count: number }).count : 0;
    expect(count).toBeGreaterThan(1);
    expect(screenOf(s).lines[0]).toBe(`QR Code 1/${count}`);
    s = press(s, 'DOWN');
    expect(screenOf(s).lines[0]).toBe(`QR Code 2/${count}`);
    s = press(press(s, 'D5'), 'SIN');
    expect(screenOf(s).lines[0]).toBe(`QR Code 2/${count}`);
    s = press(press(s, 'UP'), 'UP');
    expect(screenOf(s).lines[0]).toBe(`QR Code 1/${count}`);
    const buf = renderScreen(screenOf(s));
    expect(buf.count()).toBeGreaterThan(0);
  });

  it('power off and ON close the code', () => {
    const s = run('1 SHIFT OPTN');
    expect(press(s, 'ON').qr).toBeNull();
    expect(run('1 SHIFT OPTN SHIFT AC').qr).toBeNull();
  });
});

describe('what each app puts in its code', () => {
  it('Calculate: the input, the answer, and the angle unit when not Deg', () => {
    expect(payloadOf(run('1 + 2 = SHIFT OPTN'))).toEqual({ a: 'c', e: '1+2', r: '3' });
    expect(payloadOf(run('SIN 30 ) SHIFT OPTN', { angleUnit: 'Rad' }))).toEqual({ a: 'c', e: 'sin(30)', u: 'R' });
    // MathI templates travel as plain parser tokens.
    const p = payloadOf(run('FRAC 1 DOWN 2 = SHIFT OPTN'));
    expect(fromText(String(p.e))).toEqual(['lparen', 'lparen', 'digit.1', 'rparen', 'frac', 'lparen', 'digit.2', 'rparen', 'rparen']);
    expect(p.r).toBe('1/2');
  });

  it('Statistics: the data columns', () => {
    const p = payloadOf(run('MENU 6 2 1 = 2 = 3 = UP UP UP RIGHT 2 = 4 = 6 = SHIFT OPTN'));
    expect(p).toEqual({ a: 's', t: 'lin', x: ['1', '2', '3'], y: ['2', '4', '6'] });
  });

  it('Equation: the editor and its coefficients', () => {
    expect(payloadOf(run('MENU NEG 2 2 1 = 2 = NEG 2 = = SHIFT OPTN'))).toEqual({ a: 'e', k: 'poly2', c: ['1', '2', '-2'] });
  });

  it('every code is a link to this app, never to an outside service', () => {
    for (const keys of ['1 + 2 = SHIFT OPTN', 'MENU 8 1 = SHIFT OPTN', 'MENU 9 X SQUARE = 1 = 5 = 1 = SHIFT OPTN', 'MENU 7 2 SHIFT OPTN']) {
      for (const t of answerText(run(keys)).split('\n')) expect(t.startsWith('https://apcal.example/#/qr?')).toBe(true);
    }
  });
});

describe('the viewer page', () => {
  it('Calculate with x: the expression, its graph', () => {
    const m = viewerModel({ a: 'c', e: packTokens(['var.x', 'square', 'sub', 'digit.2']) });
    expect(m.title).toBe('Calculate');
    expect(text(m.sections)).toContain('x²−2');
    const plot = m.sections.find((s) => s.kind === 'plot');
    expect(plot && plot.kind === 'plot' && plot.svg).toContain('<polyline');
  });

  it('Statistics y=a+bx: a=0, b=2, r=1 and a scatter plot', () => {
    const m = viewerModel({ a: 's', t: 'lin', x: ['1', '2', '3'], y: ['2', '4', '6'] });
    const t = text(m.sections);
    expect(t).toContain('a = 0');
    expect(t).toContain('b = 2');
    expect(t).toContain('r = 1');
    expect(m.sections.some((s) => s.kind === 'plot' && s.svg.includes('<circle'))).toBe(true);
  });

  it('Distribution Normal CD: the golden value and a shaded curve', () => {
    const m = viewerModel({ a: 'd', k: 'ncd', p: ['-1', '1', '1', '0'] });
    expect(text(m.sections)).toContain('p = 0.6826894921');
    expect(m.sections.some((s) => s.kind === 'plot' && s.svg.includes('class="shade"'))).toBe(true);
  });

  it('Distribution Binomial: bars', () => {
    const m = viewerModel({ a: 'd', k: 'bpd', p: ['3', '5', '0.5'] });
    expect(text(m.sections)).toContain('p = 0.3125');
    expect(m.sections.some((s) => s.kind === 'plot' && (s.svg.match(/class="bar"/g) ?? []).length === 6)).toBe(true);
  });

  it('Table f(x)=x²: the golden values', () => {
    const m = viewerModel({ a: 't', f: packTokens(['var.x', 'square']), s: '1', e: '5', st: '1' });
    const table = m.sections.find((s) => s.kind === 'table');
    expect(table && table.kind === 'table' && table.rows.map((r) => r[1])).toEqual(['1', '4', '9', '16', '25']);
  });

  it('Spreadsheet: the cells, ERROR kept', () => {
    const m = viewerModel({ a: 'h', c: { A1: '1', B2: '55', C1: 'E' } });
    const table = m.sections[0];
    expect(table?.kind === 'table' && table.rows).toEqual([['1', '1', '', 'ERROR', '', ''], ['2', '', '55', '', '', '']]);
  });

  it('Equation, Inequality, Ratio: the golden solutions', () => {
    expect(text(viewerModel({ a: 'e', k: 'poly2', c: ['1', '2', '-2'] }).sections)).toContain('x₁ = −1+√3');
    expect(text(viewerModel({ a: 'e', k: 'simul2', c: ['1', '1', '3', '1', '-1', '1'] }).sections)).toContain('x = 2\ny = 1');
    expect(text(viewerModel({ a: 'i', k: 'ineq2', c: ['1', '-3', '2'], q: 'gt' }).sections)).toContain('x<1\n2<x');
    expect(text(viewerModel({ a: 'r', k: 'ratio1', c: ['1', '2', '10'] }).sections)).toContain('X = 5');
    expect(polyLabel([new D(1), new D(-3), new D(2)])).toBe('x²−3x+2');
  });

  it('ignores what it cannot read', () => {
    expect(viewerModel({ a: 'zz' }).sections[0]?.heading).toBe('Nothing to show');
    expect(viewerModel({ a: 's', t: 'lin', x: ['1', 'NaN', 'Infinity', '1e999999'], y: 'oops' }).sections[0]?.kind).toBe('table');
    expect(viewerModel({ a: 'e', k: '../../x', c: [] }).sections[0]?.heading).toBe('Nothing to show');
  });

  it('plots escape their labels', () => {
    expect(escapeXml('<a href="x">&')).toBe('&#60;a href=&#34;x&#34;&#62;&#38;');
    expect(plotSvg({ curves: [{ label: '<script>', points: [[0, 0], [1, 1]] }] })).not.toContain('<script>');
  });

  it('draws payload text as text, never as markup', () => {
    const root = document.createElement('div');
    const data = encodePayload({ a: 'c', e: '1', r: '<img src=x onerror="alert(1)">' });
    renderViewer(root, { kind: 'whole', data }, undefined);
    expect(root.querySelector('img')).toBeNull();
    expect(root.textContent).toContain('<img src=x');
    expect(root.querySelector('a.qv-back')?.getAttribute('href')).toBe('#/');
  });

  it('asks for the other parts until all are read', () => {
    const root = document.createElement('div');
    renderViewer(root, { kind: 'part', index: 1, count: 2, id: 'abc', data: 'eyJhIjoiYyIsImUiOi' }, new MemStorage() as unknown as Storage);
    expect(root.textContent).toContain('Part 1 of 2');
    expect(root.textContent).toContain('2 still to come');
  });
});
