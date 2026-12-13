import { describe, expect, it } from 'vitest';
import { renderScreen } from '../../src/lcd/render';
import { INITIAL_STATE, press } from '../../src/machine/machine';
import { screenOf } from '../../src/machine/view';
import { seq } from '../golden/seq';

/**
 * Milestone 12 acceptance: a pixel-buffer hash for every menu, editor and
 * error screen. A hash changes when any dot changes, so a drawing change
 * shows up here and the snapshot is updated on purpose.
 */
const SCREENS: Record<string, string> = {
  // Menus
  'MENU page 1': 'MENU',
  'MENU page 2': 'MENU DOWN DOWN DOWN',
  'SETUP page 1': 'SHIFT MENU',
  'SETUP page 2': 'SHIFT MENU DOWN',
  'SETUP page 3': 'SHIFT MENU DOWN DOWN',
  'SETUP Number Format': 'SHIFT MENU 3',
  'OPTN in Calculate': 'OPTN',
  'CONST categories': 'SHIFT 7',
  'CONST list': 'SHIFT 7 1',
  'CONV categories': 'SHIFT 8',
  'CONV list': 'SHIFT 8 9',
  'RESET': 'SHIFT 9',
  'STO': 'STO',
  'RECALL': 'SHIFT STO',
  'QR code': '1 + 2 = SHIFT OPTN',
  // Editors and apps
  'Calculate MathI fraction': 'FRAC 1 DOWN 2',
  'Calculate result': '1 + 2 =',
  'Calculate CALC prompt': 'ALPHA NEG + 1 CALC',
  'Calculate SOLVE result': 'X SQUARE - 2 SHIFT CALC 1 =',
  'Complex': 'MENU 2',
  'Base-N': 'MENU 3',
  'Matrix define': 'MENU 4',
  'Matrix editor': 'MENU 4 1 2 2',
  'Vector editor': 'MENU 5 1 2',
  'Statistics type': 'MENU 6',
  'Statistics editor': 'MENU 6 1',
  'Distribution list': 'MENU 7',
  'Distribution Normal CD': 'MENU 7 2',
  'Spreadsheet': 'MENU 8',
  'Table f(x)': 'MENU 9',
  'Equation/Func type': 'MENU NEG',
  'Equation polynomial': 'MENU NEG 2 2',
  'Inequality': 'MENU DMS',
  'Ratio': 'MENU INV',
  // Errors
  'Math ERROR': '1 ÷ 0 =',
  'Syntax ERROR': '2 + × 3 =',
  'Stack ERROR': '( ( ( ( ( ( ( ( ( ( ( ( ( ( ( ( ( ( ( ( ( ( ( ( ( 1 =',
  'Argument ERROR': 'ALPHA DOT 1 DOT 5 SHIFT RPAREN 3 ) =',
  'Dimension ERROR': 'MENU 4 1 2 2 AC OPTN 1 2 1 3 AC OPTN 3 + OPTN 4 =',
  'Variable ERROR': '2 + 3 SHIFT CALC',
  "Can't Solve": 'X SQUARE + 1 SHIFT CALC 1 =',
  'Range ERROR': 'MENU 9 X = 1 = 46 = 1 =',
  'Time Out': 'SHIFT X X RIGHT 1 RIGHT 1000000 =',
  'Circular ERROR': 'MENU 8 ALPHA CALC ALPHA NEG 1 + 1 =',
  'Not Supported (Version 3)': 'V3| 1 + 2 + 3 = SHIFT OPTN',
};

/** A script that starts with "V3|" runs with QR Code set to Version 3. */
const draw = (script: string) => {
  const v3 = script.startsWith('V3|');
  const start = v3 ? { ...INITIAL_STATE, settings: { ...INITIAL_STATE.settings, qrCode: 'Version 3' as const } } : INITIAL_STATE;
  return renderScreen(screenOf(seq(v3 ? script.slice(3) : script).reduce(press, start)), { cursorOn: true });
};

describe('LCD snapshots of every menu, editor and error screen (M12)', () => {
  const hashes = Object.fromEntries(Object.entries(SCREENS).map(([name, keys]) => [name, draw(keys).hash()]));

  it('draws something on every screen', () => {
    for (const [name, keys] of Object.entries(SCREENS)) expect(draw(keys).count(), name).toBeGreaterThan(40);
  });

  it('gives each screen its own picture', () => {
    const seen = new Map<string, string>();
    for (const [name, h] of Object.entries(hashes)) {
      expect(seen.get(h), `${name} draws the same as ${seen.get(h) ?? ''}`).toBeUndefined();
      seen.set(h, name);
    }
  });

  it('matches the stored hashes', () => expect(hashes).toMatchSnapshot());
});
