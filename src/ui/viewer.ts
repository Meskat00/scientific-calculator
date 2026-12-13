/**
 * The QR viewer page (/#/qr?d=…), milestone 11. It shows what a calculator
 * QR code carries: the expression and answer, data, tables and plots. A code
 * split into parts (#/qr?p=i.n.id&d=…) is kept in this browser until every
 * part has been opened, then shown whole. Nothing is sent anywhere.
 *
 * Payload text only ever reaches the page as textContent; the plots are SVG
 * built from numbers this page computed (src/qr/plot.ts).
 */
import { decodePayload, type ViewerRoute } from '../qr/payload';
import { viewerModel, type Section } from '../qr/viewer-model';

const PARTS_PREFIX = 'apcalc.qrparts.';

interface Parts {
  readonly count: number;
  readonly parts: Record<string, string>;
}

function readParts(storage: Storage | undefined, id: string, count: number): Parts {
  try {
    const raw = storage?.getItem(PARTS_PREFIX + id);
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (v && typeof v === 'object' && (v as Parts).count === count && typeof (v as Parts).parts === 'object') return v as Parts;
  } catch {
    // start again
  }
  return { count, parts: {} };
}

/** The whole payload for a route, or which parts are still missing. */
export function collect(route: ViewerRoute, storage: Storage | undefined): { data: string } | { missing: number[]; have: number; count: number } {
  if (route.kind === 'whole') return { data: route.data };
  const got = readParts(storage, route.id, route.count);
  const parts = { ...got.parts, [String(route.index)]: route.data };
  const missing = Array.from({ length: route.count }, (_, i) => i + 1).filter((i) => parts[String(i)] === undefined);
  if (!missing.length) {
    try {
      storage?.removeItem(PARTS_PREFIX + route.id);
    } catch {
      // nothing kept
    }
    return { data: Array.from({ length: route.count }, (_, i) => parts[String(i + 1)] ?? '').join('') };
  }
  try {
    storage?.setItem(PARTS_PREFIX + route.id, JSON.stringify({ count: route.count, parts }));
  } catch {
    // storage full or blocked: the parts cannot be joined here
  }
  return { missing, have: route.count - missing.length, count: route.count };
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function sectionEl(s: Section): HTMLElement {
  const box = el('section', 'qv-section');
  box.append(el('h2', undefined, s.heading));
  if (s.kind === 'text') {
    for (const line of s.lines) box.append(el('p', 'qv-line', line));
  } else if (s.kind === 'table') {
    const wrap = el('div', 'qv-table-wrap');
    const table = el('table', 'qv-table');
    if (s.head.length) {
      const tr = el('tr');
      for (const h of s.head) tr.append(el('th', undefined, h));
      const thead = el('thead');
      thead.append(tr);
      table.append(thead);
    }
    const body = el('tbody');
    for (const row of s.rows) {
      const tr = el('tr');
      for (const cell of row) tr.append(el('td', undefined, cell));
      body.append(tr);
    }
    table.append(body);
    wrap.append(table);
    box.append(wrap);
  } else {
    const fig = el('figure', 'qv-plot');
    fig.setAttribute('role', 'img');
    fig.setAttribute('aria-label', s.alt);
    // The SVG holds only numbers computed here and escaped labels (plot.ts).
    fig.innerHTML = s.svg;
    box.append(fig);
  }
  return box;
}

export function renderViewer(root: HTMLElement, route: ViewerRoute, storage: Storage | undefined): void {
  root.innerHTML = '';
  const page = el('div', 'qv');
  const top = el('div', 'qv-top');
  const back = el('a', 'qv-back', '← Back to the calculator');
  back.href = '#/';
  top.append(back);
  page.append(top);
  const got = collect(route, storage);
  if ('missing' in got) {
    page.append(el('h1', undefined, 'QR code'));
    page.append(el('p', 'qv-line', `Part ${route.kind === 'part' ? route.index : 1} of ${got.count} read (${got.have} of ${got.count} so far).`));
    page.append(el('p', 'qv-line', `Scan the other codes on the calculator (▲ ▼ change code): ${got.missing.join(', ')} still to come.`));
    root.append(page);
    return;
  }
  const payload = decodePayload(got.data);
  if (!payload) {
    page.append(el('h1', undefined, 'QR code'));
    page.append(el('p', 'qv-line', 'This link does not hold a calculator code this page can read.'));
    root.append(page);
    return;
  }
  const model = viewerModel(payload);
  page.append(el('h1', undefined, `QR code: ${model.title}`));
  for (const s of model.sections) page.append(sectionEl(s));
  page.append(el('p', 'qv-note', 'Shown by this page alone: nothing in the code was sent anywhere.'));
  root.append(page);
}
