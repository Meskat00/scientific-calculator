/**
 * PC keyboard mapping. Shift and Alt latch SHIFT and ALPHA only when tapped
 * alone, because Shift is also needed to type * ( ) + ^ ? on most layouts
 *.
 */
import { pcKeySequence, type KeyId } from '../keys/keys';

export interface KeyboardOptions {
  readonly onKeys: (keys: readonly KeyId[]) => void;
  /** Called for "?" (key-legend overlay, milestone 12). */
  readonly onHelp?: () => void;
}

/** Inputs, selects and editable text keep their own keys. */
function isTextField(t: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined' || !(t instanceof HTMLElement)) return false;
  return t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName);
}

export function attachKeyboard(target: Window | HTMLElement, opts: KeyboardOptions): () => void {
  // A modifier counts as a tap only if no other key went down while it was held.
  let pendingTap: 'Shift' | 'Alt' | null = null;

  const down = (ev: Event): void => {
    const e = ev as KeyboardEvent;
    if (e.ctrlKey || e.metaKey) return; // leave browser shortcuts alone
    if (isTextField(e.target)) {
      pendingTap = null;
      return; // typing in a page field is not calculator input
    }
    if (e.key === 'Shift' || e.key === 'Alt') {
      if (!e.repeat) pendingTap = e.key;
      if (e.key === 'Alt') e.preventDefault();
      return;
    }
    pendingTap = null;
    if (e.key === '?') {
      opts.onHelp?.();
      e.preventDefault();
      return;
    }
    const seq = pcKeySequence(e.key);
    if (seq) {
      e.preventDefault();
      opts.onKeys(seq);
    }
  };

  const up = (ev: Event): void => {
    const e = ev as KeyboardEvent;
    if (isTextField(e.target)) return;
    if ((e.key === 'Shift' || e.key === 'Alt') && pendingTap === e.key) {
      pendingTap = null;
      if (e.key === 'Alt') e.preventDefault();
      opts.onKeys([e.key === 'Shift' ? 'SHIFT' : 'ALPHA']);
    }
  };

  const blur = (): void => {
    pendingTap = null;
  };

  target.addEventListener('keydown', down);
  target.addEventListener('keyup', up);
  target.addEventListener('blur', blur);
  return () => {
    target.removeEventListener('keydown', down);
    target.removeEventListener('keyup', up);
    target.removeEventListener('blur', blur);
  };
}
