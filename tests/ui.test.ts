// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountApp, type App } from '../src/ui/app';
import { FACEPLATE_KEYS } from '../src/ui/faceplate';
import { KEYS } from '../src/keys/keys';

// jsdom has no canvas; the LCD painter skips drawing when there is no context.
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];

let app: App;
let root: HTMLElement;

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app') as HTMLElement;
  app = mountApp(root);
});

const button = (id: string) => root.querySelector<HTMLButtonElement>(`button[data-key="${id}"]`);
const click = (...ids: string[]) => ids.forEach((id) => button(id)?.click());
const key = (type: 'keydown' | 'keyup', k: string, extra: KeyboardEventInit = {}) =>
  window.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true, ...extra }));
const tap = (k: string) => {
  key('keydown', k);
  key('keyup', k);
};

describe('faceplate', () => {
  it('shows each of the 50 keys exactly once, as a focusable button', () => {
    expect([...FACEPLATE_KEYS].sort()).toEqual(KEYS.map((k) => k.id).sort());
    const buttons = root.querySelectorAll<HTMLButtonElement>('button[data-key]');
    expect(buttons).toHaveLength(50);
    for (const b of buttons) {
      expect(b.type).toBe('button');
      expect(b.tabIndex).toBe(0);
      expect(b.getAttribute('aria-label')).toBeTruthy();
    }
  });

  it('names keys for screen readers with their SHIFT and ALPHA functions', () => {
    expect(button('SIN')?.getAttribute('aria-label')).toBe(
      'sine. SHIFT, then sin: inverse sine. ALPHA, then sin: variable D. in Base-N: hex digit D',
    );
  });

  it('shows the PC binding in the hover hint', () => {
    expect(button('EQ')?.title).toContain('Keyboard: Enter, =');
    expect(button('RPAREN')?.title).toContain(', (SHIFT layer)');
  });

  it('every key is clickable and reaches the machine', () => {
    for (const k of KEYS) {
      if (k.id === 'AC' || k.id === 'SHIFT' || k.id === 'ALPHA' || k.id === 'STO') continue;
      click(k.id);
      expect(app.state().lastPress?.key).toBe(k.id);
    }
  });

  it('SHIFT then sin performs inverse sine and the display reads it out', () => {
    click('SHIFT');
    expect(app.state().modifier).toBe('shift');
    click('SIN');
    expect(app.state().lastPress?.fn?.id).toBe('asin');
    expect(root.querySelector('canvas.lcd')?.getAttribute('aria-label')).toBe('Calculator display: sin⁻¹(');
  });

  it('calculates on the LCD and reads the result out', () => {
    click('D1', 'ADD', 'D2', 'EQ');
    expect(root.querySelector('canvas.lcd')?.getAttribute('aria-label')).toBe('Calculator display: 1+2. 3');
    expect(root.querySelector('.sr-only')?.textContent).toBe('1+2. 3');
  });

  it('does not press calculator keys while typing in a page field', () => {
    const input = document.createElement('input');
    document.body.append(input);
    const before = app.state();
    const ev = new KeyboardEvent('keydown', { key: '5', bubbles: true, cancelable: true });
    input.dispatchEvent(ev);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keyup', { key: 'Shift', bubbles: true }));
    expect(ev.defaultPrevented).toBe(false);
    expect(app.state()).toBe(before);
  });

  it('turns off and on', () => {
    click('SHIFT', 'AC');
    expect(app.state().power).toBe('off');
    expect(root.querySelector('.calc')?.classList.contains('off')).toBe(true);
    click('ON');
    expect(app.state().power).toBe('on');
  });
});

describe('PC keyboard', () => {
  it('maps typed keys to calculator keys', () => {
    tap('7');
    expect(app.state().lastPress?.key).toBe('D7');
    tap('Enter');
    expect(app.state().lastPress?.key).toBe('EQ');
    tap('Backspace');
    expect(app.state().lastPress?.fn?.id).toBe('del');
    tap(',');
    expect(app.state().lastPress?.fn?.id).toBe('comma');
  });

  it('a tapped Shift latches SHIFT, a tapped Alt latches ALPHA', () => {
    tap('Shift');
    expect(app.state().modifier).toBe('shift');
    tap('Shift');
    expect(app.state().modifier).toBe('none');
    tap('Alt');
    expect(app.state().modifier).toBe('alpha');
  });

  it('Shift held to type * does not latch SHIFT', () => {
    key('keydown', 'Shift');
    key('keydown', '*', { shiftKey: true });
    key('keyup', '*', { shiftKey: true });
    key('keyup', 'Shift');
    expect(app.state().modifier).toBe('none');
    expect(app.state().lastPress?.fn?.id).toBe('mul');
  });

  it('leaves Ctrl and Cmd shortcuts to the browser', () => {
    key('keydown', '5', { ctrlKey: true });
    expect(app.state().lastPress).toBeNull();
  });
});

describe('memory survives a reload (M7)', () => {
  it('keeps variables, Ans, settings and contrast', () => {
    click('D7', 'STO', 'NEG'); // 7 → A
    click('SHIFT', 'MENU', 'D2', 'D2'); // SETUP Angle Unit: Radian
    click('SHIFT', 'MENU', 'UP', 'D3', 'RIGHT', 'AC'); // contrast up one step
    const before = app.state();
    document.body.innerHTML = '<div id="app"></div>';
    const again = mountApp(document.getElementById('app') as HTMLElement);
    const s = again.state();
    expect(s.memory.vars.A?.toString()).toBe('7');
    expect(s.memory.ans.toString()).toBe('7');
    expect(s.settings.angleUnit).toBe('Rad');
    expect(s.contrast).toBe(before.contrast);
    expect(s.contrast).toBe(6);
  });

  it('ignores saved data it cannot read', () => {
    localStorage.setItem('apcalc.state', '{not json');
    document.body.innerHTML = '<div id="app"></div>';
    const again = mountApp(document.getElementById('app') as HTMLElement);
    expect(again.state().settings.angleUnit).toBe('Deg');
  });
});

describe('auto power-off (M7)', () => {
  afterEach(() => vi.useRealTimers());

  it('turns off about 10 minutes after the last key press', () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="app"></div>';
    const a = mountApp(document.getElementById('app') as HTMLElement);
    a.pressKeys(['D1']);
    vi.advanceTimersByTime(9 * 60 * 1000);
    a.pressKeys(['D2']);
    vi.advanceTimersByTime(9 * 60 * 1000);
    expect(a.state().power).toBe('on');
    vi.advanceTimersByTime(2 * 60 * 1000);
    expect(a.state().power).toBe('off');
    a.pressKeys(['ON']);
    expect(a.state().power).toBe('on');
  });
});

describe('key-legend list (M12)', () => {
  const overlay = () => root.querySelector<HTMLElement>('.help');

  it('? opens a list of every key with its SHIFT, ALPHA and keyboard bindings', () => {
    expect(overlay()?.hidden).toBe(true);
    key('keydown', '?');
    expect(overlay()?.hidden).toBe(false);
    expect(app.help.isOpen()).toBe(true);
    const rows = overlay()?.querySelectorAll('tbody tr') ?? [];
    expect(rows).toHaveLength(50);
    const sinRow = [...rows].find((r) => r.querySelector('th')?.textContent === 'sin (sine)');
    expect([...(sinRow?.querySelectorAll('td') ?? [])].map((c) => c.textContent)).toEqual(['sin⁻¹ (inverse sine)', 'D (variable D)', '']);
    expect(overlay()?.querySelector('[role="dialog"]')?.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement?.className).toBe('help-close');
  });

  it('keys typed while it is open do not reach the calculator, and Esc closes it without AC', () => {
    click('D7');
    key('keydown', '?');
    const before = app.state();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '5', bubbles: true, cancelable: true }));
    overlay()?.querySelector('.help-close')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(app.help.isOpen()).toBe(false);
    expect(app.state()).toBe(before);
    key('keydown', '?');
    key('keydown', '?'); // the window's ? toggles it shut again
    expect(app.help.isOpen()).toBe(false);
  });

  it('opens from its button and closes from its own close button', () => {
    root.querySelector<HTMLButtonElement>('.help-open')?.click();
    expect(app.help.isOpen()).toBe(true);
    root.querySelector<HTMLButtonElement>('.help-close')?.click();
    expect(app.help.isOpen()).toBe(false);
  });
});
