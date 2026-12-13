/**
 * SETUP settings with their initial values.
 * Milestone 7 adds the SETUP screen that changes them; the machine reads them
 * from milestone 1 so the status bar is right from the start.
 */
export type InputOutput = 'MathI/MathO' | 'MathI/DecimalO' | 'LineI/LineO' | 'LineI/DecimalO';
export type AngleUnit = 'Deg' | 'Rad' | 'Gra';
export type NumberFormat =
  | { readonly kind: 'Fix'; readonly digits: number } // 0–9
  | { readonly kind: 'Sci'; readonly digits: number } // 0–9 (0 means 10 digits)
  | { readonly kind: 'Norm'; readonly mode: 1 | 2 };

export interface Settings {
  readonly inputOutput: InputOutput;
  readonly angleUnit: AngleUnit;
  readonly numberFormat: NumberFormat;
  readonly engineerSymbol: boolean;
  readonly fractionResult: 'ab/c' | 'd/c';
  readonly complex: 'a+bi' | 'r∠θ';
  readonly statFrequency: boolean;
  readonly spreadsheetAutoCalc: boolean;
  readonly spreadsheetShowCell: 'Formula' | 'Value';
  readonly equationComplexRoots: boolean;
  readonly table: 'f(x)' | 'f(x),g(x)';
  readonly decimalMark: 'Dot' | 'Comma';
  readonly digitSeparator: boolean;
  readonly multiLineFont: 'Normal' | 'Small';
  readonly qrCode: 'Version 3' | 'Version 11';
}

export const DEFAULT_SETTINGS: Settings = {
  inputOutput: 'MathI/MathO',
  angleUnit: 'Deg',
  numberFormat: { kind: 'Norm', mode: 1 },
  engineerSymbol: false,
  fractionResult: 'd/c',
  complex: 'a+bi',
  statFrequency: false,
  spreadsheetAutoCalc: true,
  spreadsheetShowCell: 'Formula',
  equationComplexRoots: true,
  table: 'f(x)',
  decimalMark: 'Dot',
  digitSeparator: false,
  multiLineFont: 'Normal',
  qrCode: 'Version 11',
};

/** Contrast steps. Never changed by any reset. */
export const CONTRAST_MIN = 1;
export const CONTRAST_MAX = 9;
export const CONTRAST_DEFAULT = 5;
