/**
 * The faceplate: the drawn calculator (face-art.ts) with one focusable
 * button laid over each drawn key, carrying its accessible name and hover
 * hint, and the LCD window where the screen canvas goes. It is an original
 * design; it copies no artwork from any other calculator.
 */
import { KEYS, keyDef, pcBindingLabel, type KeyDef, type KeyId } from '../keys/keys';
import { FACE_H, FACE_ORDER, FACE_W, LCD_BOX, faceSvg, keyBoxes, type Box } from './face-art';

/** Every key the faceplate shows, in tab order, so tests can check none is missing. */
export const FACEPLATE_KEYS: readonly KeyId[] = FACE_ORDER;

/** Accessible name, for screen readers. */
export function accessibleName(def: KeyDef): string {
  const parts = [def.primary.name];
  if (def.shift) parts.push(`SHIFT, then ${def.primary.legend}: ${def.shift.name}`);
  if (def.alpha) parts.push(`ALPHA, then ${def.primary.legend}: ${def.alpha.name}`);
  if (def.appLegend && def.apps) {
    for (const [app, fn] of Object.entries(def.apps)) parts.push(`in ${app === 'baseN' ? 'Base-N' : 'Complex'}: ${fn.name}`);
  }
  return parts.join('. ');
}

function tooltip(def: KeyDef): string {
  const lines = [def.primary.name];
  if (def.shift) lines.push(`SHIFT: ${def.shift.legend} (${def.shift.name})`);
  if (def.alpha) lines.push(`ALPHA: ${def.alpha.legend} (${def.alpha.name})`);
  const pc = pcBindingLabel(def.id);
  if (pc) lines.push(`Keyboard: ${pc}`);
  return lines.join('\n');
}

const pct = (v: number, of: number): string => `${((v / of) * 100).toFixed(3)}%`;

/** Place an element over a box of the drawing, in percentages so it scales with the faceplate. */
function place(e: HTMLElement, b: Box): void {
  e.style.left = pct(b.x, FACE_W);
  e.style.top = pct(b.y, FACE_H);
  e.style.width = pct(b.w, FACE_W);
  e.style.height = pct(b.h, FACE_H);
}

export interface Faceplate {
  /** The LCD window: the screen canvas goes inside. */
  readonly screen: HTMLElement;
  /** The button of each key. */
  readonly button: (id: KeyId) => HTMLButtonElement | undefined;
}

/** Build the faceplate inside `root`. `onKey` receives every click. */
export function buildFaceplate(root: HTMLElement, onKey: (id: KeyId) => void): Faceplate {
  root.classList.add('face');
  root.style.aspectRatio = `${FACE_W} / ${FACE_H}`;
  // Our own drawing, built from the layout table: no outside text goes into it.
  root.innerHTML = faceSvg();

  const screen = document.createElement('div');
  screen.className = 'screen';
  place(screen, LCD_BOX);
  root.append(screen);

  const layer = document.createElement('div');
  layer.className = 'keys';
  const buttons = new Map<KeyId, HTMLButtonElement>();
  const boxes = keyBoxes();
  for (const id of FACE_ORDER) {
    const b = boxes.get(id);
    if (!b) continue;
    const def = keyDef(id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `key key-${id.toLowerCase()} kind-${b.kind}`;
    btn.dataset.key = id;
    btn.setAttribute('aria-label', accessibleName(def));
    btn.title = tooltip(def);
    place(btn, b);
    btn.style.borderRadius = `${((b.r / b.w) * 100).toFixed(1)}% / ${((b.r / b.h) * 100).toFixed(1)}%`;
    buttons.set(id, btn);
    layer.append(btn);
  }
  root.append(layer);

  layer.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('button[data-key]') : null;
    const id = target?.dataset.key;
    if (id && KEYS.some((k) => k.id === id)) onKey(id as KeyId);
  });
  return { screen, button: (id) => buttons.get(id) };
}
