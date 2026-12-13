/**
 * The 12 apps on the MENU screen, in menu order, with their shortcut keys.
 * Each app gets its own folder under apps/ as it is built (milestones 8–10).
 */
import type { KeyId } from '../keys/keys';

export type AppId =
  | 'calculate'
  | 'complex'
  | 'baseN'
  | 'matrix'
  | 'vector'
  | 'statistics'
  | 'distribution'
  | 'spreadsheet'
  | 'table'
  | 'equation'
  | 'inequality'
  | 'ratio';

export interface AppInfo {
  readonly id: AppId;
  readonly name: string;
  /** Key that selects the app directly from the MENU screen. */
  readonly shortcut: KeyId;
}

export const APPS: readonly AppInfo[] = [
  { id: 'calculate', name: 'Calculate', shortcut: 'D1' },
  { id: 'complex', name: 'Complex', shortcut: 'D2' },
  { id: 'baseN', name: 'Base-N', shortcut: 'D3' },
  { id: 'matrix', name: 'Matrix', shortcut: 'D4' },
  { id: 'vector', name: 'Vector', shortcut: 'D5' },
  { id: 'statistics', name: 'Statistics', shortcut: 'D6' },
  { id: 'distribution', name: 'Distribution', shortcut: 'D7' },
  { id: 'spreadsheet', name: 'Spreadsheet', shortcut: 'D8' },
  { id: 'table', name: 'Table', shortcut: 'D9' },
  { id: 'equation', name: 'Equation/Func', shortcut: 'NEG' },
  { id: 'inequality', name: 'Inequality', shortcut: 'DMS' },
  { id: 'ratio', name: 'Ratio', shortcut: 'INV' },
];
