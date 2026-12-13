/**
 * Top-level state machine. Every key press is one pure transition
 * (state, key) => state. Milestone 1 covers power, the SHIFT/ALPHA latches,
 * the STO latch and key resolution; later milestones hand the resolved
 * function to the editor and the active app.
 */
import type { AppId } from '../apps/apps';
import { MODIFIER_KEYS, VARIABLE_KEYS, resolveKey, type KeyFunction, type KeyId, type Layer } from '../keys/keys';
import { CONTRAST_DEFAULT, DEFAULT_SETTINGS, type Settings } from './settings';
import { INITIAL_CALC, calcPress, type CalcState } from '../apps/calculate/calculate';
import { EMPTY_MEMORY, type Memory } from '../apps/calculate/memory';
import { openSystem, systemPress, type SystemScreen } from './system';
import { openStatScreen, screenPress, startScreen, type AppScreen } from '../apps/screens';
import { openQr, qrPress, type QrState } from './qr';

export type Modifier = 'none' | 'shift' | 'alpha';

/** What the last key press did, after latches were applied. */
export interface KeyPress {
  readonly key: KeyId;
  readonly layer: Layer;
  /** The function performed, or null when that layer of the key is empty. */
  readonly fn: KeyFunction | null;
  /** Set when STO consumed the press: the variable that will be stored to. */
  readonly storeTo?: string;
}

export interface MachineState {
  readonly power: 'on' | 'off';
  readonly modifier: Modifier;
  /** STO was pressed and the machine waits for a variable key. */
  readonly stoPending: boolean;
  readonly app: AppId;
  readonly settings: Settings;
  /** The Calculate app's screen, input and history. */
  readonly calc: CalcState;
  /** Variables, Ans, PreAns and independent memory M. */
  readonly memory: Memory;
  readonly contrast: number;
  /** MENU, SETUP, Contrast or RESET when one is open above the app (M7). */
  readonly system: SystemScreen | null;
  /** A Statistics, Distribution or Table screen; null is the calculation screen (M9). */
  readonly screen: AppScreen | null;
  /** QR (SHIFT OPTN) codes shown over the app until AC (M11). */
  readonly qr: QrState | null;
  readonly lastPress: KeyPress | null;
}

export const INITIAL_STATE: MachineState = {
  power: 'on',
  modifier: 'none',
  stoPending: false,
  app: 'calculate',
  settings: DEFAULT_SETTINGS,
  calc: INITIAL_CALC,
  memory: EMPTY_MEMORY,
  contrast: CONTRAST_DEFAULT,
  system: null,
  screen: null,
  qr: null,
  lastPress: null,
};

function layerOf(m: Modifier): Layer {
  return m === 'none' ? 'primary' : m;
}

/** Apply one key press. Pure: returns a new state and never mutates `s`. */
export function press(s: MachineState, key: KeyId): MachineState {
  // Power off: only ON does anything. Turning on keeps the app, clears latches.
  if (s.power === 'off') {
    if (key !== 'ON') return s;
    return { ...s, power: 'on', modifier: 'none', stoPending: false, system: null, qr: null, calc: INITIAL_CALC, lastPress: null };
  }

  // SHIFT and ALPHA latch a layer. Pressing the lit one again releases it;
  // pressing the other one switches to it.
  if (MODIFIER_KEYS.has(key)) {
    const wanted: Modifier = key === 'SHIFT' ? 'shift' : 'alpha';
    const modifier: Modifier = s.modifier === wanted ? 'none' : wanted;
    return { ...s, modifier, stoPending: false };
  }

  const layer = layerOf(s.modifier);
  const base: MachineState = { ...s, modifier: 'none' };

  // STO waits for a variable key, which needs no ALPHA.
  if (s.stoPending) {
    const variable = layer === 'primary' ? VARIABLE_KEYS[key] : undefined;
    if (variable !== undefined) {
      const fn = resolveKey(key, layer, s.app);
      return toApp({ ...base, stoPending: false, lastPress: { key, layer, fn, storeTo: variable } });
    }
    if (key === 'ON') return toApp({ ...base, stoPending: false, lastPress: { key, layer, fn: resolveKey(key, layer, s.app) } });
    // AC or any other key cancels STO and does nothing else.
    return { ...base, stoPending: false, lastPress: { key, layer, fn: null } };
  }

  const fn = resolveKey(key, layer, s.app);
  const next: MachineState = { ...base, lastPress: { key, layer, fn } };
  if (fn?.id === 'off') return { ...next, power: 'off', system: null, qr: null };
  if (fn?.id === 'on') return toApp({ ...next, system: null, qr: null });
  // QR codes take every other key while they are shown.
  if (s.qr) return qrPress(next, key);
  // A system screen takes every other key while it is open.
  if (s.system) return systemPress(next, key, layer, fn);
  if (fn === null) return next; // empty layer: the latch clears, nothing else happens

  const opened = openSystem(next, fn.id);
  if (opened) return opened;
  switch (fn.id) {
    case 'sto':
      return { ...next, stoPending: true };
    case 'qr':
      return openQr(next);
    default:
      return toApp(next);
  }
}

/** Auto power-off after about 10 minutes without a key press (the UI keeps the clock). */
export const AUTO_OFF_MS = 10 * 60 * 1000;
export const powerOff = (s: MachineState): MachineState =>
  s.power === 'off' ? s : { ...s, power: 'off', modifier: 'none', stoPending: false, system: null, qr: null };

/** Apps that use the Calculate screen when no app screen is open (milestones 8–9). */
const CALC_SCREEN_APPS: ReadonlySet<AppId> = new Set<AppId>(['calculate', 'complex', 'baseN', 'matrix', 'vector', 'statistics', 'distribution', 'table']);

/** Hand the resolved key press to the active app. */
function toApp(s: MachineState): MachineState {
  const p = s.lastPress;
  if (!p) return s;
  if (s.screen) {
    if (p.fn?.id === 'on') return s;
    return screenPress(s, p.fn?.id ?? null, p.storeTo);
  }
  // Apps that are all screens (milestone 10) start over on their first screen.
  if (!CALC_SCREEN_APPS.has(s.app)) {
    const start = startScreen(s.app, s.memory);
    return start ? screenPress({ ...s, screen: start }, p.fn?.id ?? null, p.storeTo) : s;
  }
  const step = calcPress(s.calc, s.memory, s.settings, { key: p.key, layer: p.layer, fnId: p.fn?.id ?? null, storeTo: p.storeTo }, s.app);
  if (step.open) return openStatScreen({ ...s, calc: step.calc, memory: step.memory }, step.open);
  return step.calc === s.calc && step.memory === s.memory ? s : { ...s, calc: step.calc, memory: step.memory };
}

/** Apply a whole key sequence. */
export function pressAll(s: MachineState, keys: readonly KeyId[]): MachineState {
  return keys.reduce(press, s);
}
