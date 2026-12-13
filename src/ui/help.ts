/**
 * The key-legend overlay: every key with its SHIFT and ALPHA functions and
 * its PC keyboard binding. Opened with ? or the Keys button; Esc, ? or the
 * close button shut it and return focus to where it was.
 */
import { keyDef, pcBindingLabel, type KeyFunction, type KeyId } from '../keys/keys';

export interface Help {
  readonly element: HTMLElement;
  readonly isOpen: () => boolean;
  readonly open: () => void;
  readonly close: () => void;
  readonly toggle: () => void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, txt?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt !== undefined) e.textContent = txt;
  return e;
}

const fnText = (f: KeyFunction | undefined): string => (f ? (f.legend === f.name ? f.legend : `${f.legend} (${f.name})`) : '');

/** One row per key, in faceplate order: key, SHIFT, ALPHA, PC keyboard. */
export function helpRows(order: readonly KeyId[]): string[][] {
  return order.map((id) => {
    const d = keyDef(id);
    return [fnText(d.primary), fnText(d.shift), fnText(d.alpha), pcBindingLabel(id) ?? ''];
  });
}

export function buildHelp(order: readonly KeyId[], onChange: (open: boolean) => void = () => undefined): Help {
  const overlay = el('div', 'help');
  overlay.hidden = true;
  const box = el('div', 'help-box');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-labelledby', 'help-title');
  box.tabIndex = -1;

  const head = el('div', 'help-head');
  const title = el('h2', 'help-title', 'Keys and keyboard shortcuts');
  title.id = 'help-title';
  const closeBtn = el('button', 'help-close', 'Close');
  closeBtn.type = 'button';
  head.append(title, closeBtn);

  const intro = el('p', 'help-intro',
    'Click a key, or type on your keyboard. Tap Shift or Alt on its own to latch SHIFT or ALPHA; '
    + 'the next key then gives its yellow or red function. Esc is AC, Enter is =, Backspace is DEL, '
    + 'and the arrow keys move the cursor. Press ? to open or close this list.');

  const table = el('table', 'help-table');
  const thead = el('thead');
  const hr = el('tr');
  for (const h of ['Key', 'SHIFT', 'ALPHA', 'Keyboard']) {
    const th = el('th', undefined, h);
    th.scope = 'col';
    hr.append(th);
  }
  thead.append(hr);
  const tbody = el('tbody');
  for (const row of helpRows(order)) {
    const tr = el('tr');
    row.forEach((cell, i) => {
      const c = i === 0 ? el('th', undefined, cell) : el('td', undefined, cell);
      if (c instanceof HTMLTableCellElement && i === 0) c.setAttribute('scope', 'row');
      if (i === 1) c.className = 'h-shift';
      if (i === 2) c.className = 'h-alpha';
      tr.append(c);
    });
    tbody.append(tr);
  }
  table.append(thead, tbody);
  box.append(head, intro, table);
  overlay.append(box);

  let returnTo: Element | null = null;
  const isOpen = (): boolean => !overlay.hidden;
  const open = (): void => {
    if (isOpen()) return;
    returnTo = document.activeElement;
    overlay.hidden = false;
    closeBtn.focus();
    onChange(true);
  };
  const close = (): void => {
    if (!isOpen()) return;
    overlay.hidden = true;
    if (returnTo instanceof HTMLElement) returnTo.focus();
    returnTo = null;
    onChange(false);
  };

  closeBtn.addEventListener('click', close);
  // A click on the dimmed backdrop, outside the box, closes it too.
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  overlay.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.key === '?') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.key === 'Tab') {
      // Keep focus inside the dialog: its one control is the close button.
      e.preventDefault();
      closeBtn.focus();
    }
    // Any other key stays in the dialog and never reaches the calculator.
    e.stopPropagation();
  });

  return { element: overlay, isOpen, open, close, toggle: () => (isOpen() ? close() : open()) };
}
