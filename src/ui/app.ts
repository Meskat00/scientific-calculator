/**
 * Wires the pipeline: key event → key table → machine transition → screen
 * model → LCD pixel buffer → canvas.
 */
import type { KeyId } from '../keys/keys';
import { AUTO_OFF_MS, INITIAL_STATE, powerOff, type MachineState } from '../machine/machine';
import { load, save } from '../persist/persist';
import { screenOf } from '../machine/view';
import { renderScreen } from '../lcd/render';
import { paint } from '../lcd/canvas';
import { LCD_WIDTH } from '../lcd/buffer';
import { FACEPLATE_KEYS, buildFaceplate } from './faceplate';
import { buildHelp } from './help';
import { attachKeyboard } from './keyboard';
import { viewerLink } from '../qr/payload';
import { browserWorker, createRunner, type WorkerFactory } from './runner';

export interface App {
  readonly state: () => MachineState;
  readonly pressKeys: (keys: readonly KeyId[]) => void;
  /** The calculator ignores the PC keyboard while another page view (the QR viewer) is shown. */
  readonly setActive: (active: boolean) => void;
  /** The key-legend list. */
  readonly help: { readonly isOpen: () => boolean; readonly toggle: () => void };
}

/** A fresh Ran# seed for each page load; tests keep the fixed one. */
function bootSeed(): string {
  const words = new Uint32Array(2);
  globalThis.crypto?.getRandomValues?.(words);
  return ((BigInt(words[0] ?? 0) << 32n) | BigInt(words[1] ?? 0)).toString();
}

function storageOf(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export interface MountOptions {
  /** Where = runs; the default is a background worker when the browser has one. */
  readonly workerFactory?: WorkerFactory;
}

export function mountApp(root: HTMLElement, opts: MountOptions = {}): App {
  const storage = storageOf();
  // Saved memory and settings come back after a reload; a first visit gets a fresh Ran# seed.
  const fresh: MachineState = { ...INITIAL_STATE, memory: { ...INITIAL_STATE.memory, seed: bootSeed() } };
  let state: MachineState = load(storage, fresh);

  root.innerHTML = '';
  const body = document.createElement('div');
  body.className = 'calc';
  const canvas = document.createElement('canvas');
  canvas.className = 'lcd';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Calculator display');

  // Screen readers hear the screen's text lines after each key press.
  const live = document.createElement('p');
  live.className = 'sr-only';
  live.setAttribute('aria-live', 'polite');

  // While a QR code is shown, a link opens its viewer page here (the same page, /#/qr?d=…).
  const qrOpen = document.createElement('a');
  qrOpen.className = 'qr-open';
  qrOpen.textContent = 'Open what this QR code shows';
  qrOpen.hidden = true;

  // The key-legend list (?): also reachable with a button for mouse and touch users.
  const help = buildHelp(FACEPLATE_KEYS);
  const helpBtn = document.createElement('button');
  helpBtn.type = 'button';
  helpBtn.className = 'help-open';
  helpBtn.textContent = 'Keys and shortcuts (?)';
  helpBtn.setAttribute('aria-haspopup', 'dialog');
  helpBtn.addEventListener('click', () => help.open());

  root.append(body, qrOpen, helpBtn, live, help.element);
  let cursorOn = true;
  let active = true;
  let busyPhase = 0;

  const draw = (): void => {
    const model = screenOf(state);
    const busy = runner.busy();
    const buf = renderScreen(model, busy ? { cursorOn: false, busy: busyPhase } : { cursorOn });
    // The canvas fills the LCD window; it is painted at least as finely as the
    // device's pixels and scaled down smoothly, like the soft dots of a real LCD.
    const dpr = window.devicePixelRatio || 1;
    const devicePerDot = ((screen.clientWidth || LCD_WIDTH * 2) * dpr) / LCD_WIDTH;
    const scale = Math.min(8, Math.max(1, Math.ceil(devicePerDot)));
    // Gaps between dots only where a dot spans four device pixels or more; QR codes always solid.
    paint(canvas, buf, scale, model.contrast, model.body.kind !== 'qr' && devicePerDot >= 4);
    qrOpen.hidden = state.qr === null || model.body.kind !== 'qr';
    if (state.qr) qrOpen.href = viewerLink(state.qr.data, '');
    canvas.dataset.hash = buf.hash();
    const text = model.lines.join('. ');
    canvas.setAttribute('aria-label', text ? `Calculator display: ${text}` : 'Calculator display');
    live.textContent = text;
    body.classList.toggle('off', state.power === 'off');
    body.dataset.modifier = state.modifier;
    body.classList.toggle('busy', busy);
    body.setAttribute('aria-busy', String(busy));
  };

  // Auto power-off about 10 minutes after the last key press.
  let offTimer: ReturnType<typeof setTimeout> | undefined;
  const armAutoOff = (): void => {
    if (offTimer !== undefined) clearTimeout(offTimer);
    offTimer = setTimeout(() => {
      state = powerOff(state);
      save(storage, state);
      draw();
    }, AUTO_OFF_MS);
  };

  const runner = createRunner({
    get: () => state,
    set: (next) => {
      state = next;
    },
    changed: () => {
      cursorOn = true; // the cursor shows at once after a key press, then blinks
      save(storage, state);
      armAutoOff();
      draw();
    },
    workerFactory: opts.workerFactory ?? browserWorker,
  });
  const pressKeys = (ids: readonly KeyId[]): void => runner.pressKeys(ids);

  const face = buildFaceplate(body, (id) => pressKeys([id]));
  const screen = face.screen;
  screen.append(canvas);
  attachKeyboard(window, {
    onKeys: (ids) => {
      if (active && !help.isOpen()) pressKeys(ids);
    },
    onHelp: () => {
      if (active) help.toggle();
    },
  });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(draw).observe(screen);
  // Cursor blink, about twice a second as on a hardware calculator.
  if (typeof window.setInterval === 'function') {
    window.setInterval(() => {
      cursorOn = !cursorOn;
      busyPhase++;
      draw();
    }, 500);
  }
  armAutoOff();
  draw();
  return {
    state: () => state,
    pressKeys,
    setActive: (on) => {
      active = on;
      if (!on) help.close();
    },
    help: { isOpen: help.isOpen, toggle: help.toggle },
  };
}
