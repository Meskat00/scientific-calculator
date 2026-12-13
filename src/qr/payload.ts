/**
 * What a QR code carries (milestone 11). Hardware calculators' codes open the
 * maker's web service; this build never does that. It packs the current
 * expression, data or table as base64url JSON into a link to the viewer
 * page inside this app (/#/qr?d=…), which plots and lists it.
 */
import type { MachineState } from '../machine/machine';
import type { AppId } from '../apps/apps';
import type { Num } from '../engine/number';
import { packTokens } from '../parser/text';
import { toParserTokens } from '../editor/math';
import { isMath } from '../apps/calculate/calculate';
import { answerText } from '../machine/view';
import { coefValues } from '../apps/solvers';
import { SHEET_COLS, SHEET_ROW_COUNT, cellName } from '../apps/spreadsheet';
import { distParams } from '../apps/screens';
import type { DistType } from '../engine/dist';
import { capacity, type Ecl } from './encode';

/** Error-correction level of every code. */
export const QR_ECL: Ecl = 'L';

/** Short app codes used in the payload's "a" field. */
export const APP_CODE: Readonly<Record<AppId, string>> = {
  calculate: 'c', complex: 'x', baseN: 'b', matrix: 'm', vector: 'v', statistics: 's',
  distribution: 'd', spreadsheet: 'h', table: 't', equation: 'e', inequality: 'i', ratio: 'r',
};
export const APP_OF_CODE: Readonly<Record<string, AppId>> = Object.fromEntries(
  Object.entries(APP_CODE).map(([app, code]) => [code, app as AppId]),
);

/**
 * The payload. Numbers are decimal text; expressions are input tokens as
 * packTokens text. Fields depend on the app (a):
 *   calculation screens: e (expression), r (answer as shown), u (angle unit R/G; absent is Deg),
 *     m (matrices), v (vectors) for Matrix and Vector
 *   s: t (type), x, y, f (columns)        d: k (type), p (parameters), l (List x values)
 *   t: f, g (functions), s/e/st (range)    h: c (cell values; E for ERROR)
 *   e/i/r: k (editor), c (coefficients), q (inequality relation)
 */
export interface QrPayload {
  readonly a: string;
  readonly [field: string]: unknown;
}

const n = (x: Num): string => x.toString();
/** The angle unit (R or G); left out for Deg, the default, to keep codes small. */
const angle = (s: MachineState): Record<string, string> => (s.settings.angleUnit === 'Deg' ? {} : { u: s.settings.angleUnit.slice(0, 1) });

function exprOf(s: MachineState): string {
  const c = s.calc;
  const tokens = c.mode === 'result' && c.shown ? c.shown.tokens : c.editor.tokens;
  return packTokens(isMath(s.settings) ? toParserTokens(tokens).tokens : tokens);
}

function calcPayload(s: MachineState, a: string): QrPayload {
  const r = answerText(s);
  const out: Record<string, unknown> = { a, e: exprOf(s), ...angle(s) };
  if (r) out.r = r;
  if (s.app === 'matrix' && s.memory.mats) {
    out.m = Object.fromEntries(Object.entries(s.memory.mats).map(([k, m]) => [k, m.map((row) => row.map(n))]));
  }
  if (s.app === 'vector' && s.memory.vcts) {
    out.v = Object.fromEntries(Object.entries(s.memory.vcts).map(([k, v]) => [k, v.map(n)]));
  }
  return out as QrPayload;
}

function statPayload(s: MachineState, a: string): QrPayload {
  const d = s.memory.stat;
  if (!d) return { a, t: 'single', x: [] };
  const out: Record<string, unknown> = { a, t: d.type, x: d.x.map(n) };
  if (d.type !== 'single') out.y = d.y.map(n);
  if (s.settings.statFrequency) out.f = d.f.map(n);
  return out as QrPayload;
}

function distPayload(s: MachineState, a: string): QrPayload {
  const sc = s.screen;
  if (!sc || (sc.kind !== 'distMode' && sc.kind !== 'distList' && sc.kind !== 'distParams' && sc.kind !== 'distResult')) return { a };
  const type: DistType = sc.type;
  const out: Record<string, unknown> = { a, k: type, p: distParams(s.memory, type).map(n) };
  if (sc.kind === 'distList' || ((sc.kind === 'distParams' || sc.kind === 'distResult') && sc.list)) out.l = (s.memory.dist?.xs ?? []).map(n);
  return out as QrPayload;
}

function tablePayload(s: MachineState, a: string): QrPayload {
  const t = s.memory.table;
  if (!t) return { a, f: '' };
  const out: Record<string, unknown> = { a, f: packTokens(isMath(s.settings) ? toParserTokens(t.f).tokens : t.f) };
  if (s.settings.table === 'f(x),g(x)' && t.g.length) out.g = packTokens(isMath(s.settings) ? toParserTokens(t.g).tokens : t.g);
  out.s = n(t.start);
  out.e = n(t.end);
  out.st = n(t.step);
  Object.assign(out, angle(s));
  return out as QrPayload;
}

function sheetPayload(s: MachineState, a: string): QrPayload {
  const sheet = s.memory.sheet;
  const cells: Record<string, string> = {};
  if (sheet) {
    for (let r = 0; r < SHEET_ROW_COUNT; r++) {
      SHEET_COLS.forEach((_, c) => {
        const name = cellName(r, c);
        if (!(name in sheet.cells)) return;
        const v = sheet.values[name];
        cells[name] = v ? n(v) : 'E';
      });
    }
  }
  return { a, c: cells };
}

function solverPayload(s: MachineState, a: string): QrPayload {
  const sc = s.screen;
  if (!sc || !('key' in sc)) return { a };
  const out: Record<string, unknown> = { a, k: sc.key, c: coefValues(s.memory, sc.key).map(n) };
  if ('rel' in sc && sc.rel) out.q = sc.rel;
  return out as QrPayload;
}

/** The payload for whatever is on screen now. */
export function qrPayload(s: MachineState): QrPayload {
  const a = APP_CODE[s.app];
  switch (s.app) {
    case 'statistics': return s.screen ? statPayload(s, a) : calcPayload(s, a);
    case 'distribution': return s.screen ? distPayload(s, a) : calcPayload(s, a);
    case 'table': return s.screen ? tablePayload(s, a) : calcPayload(s, a);
    case 'spreadsheet': return sheetPayload(s, a);
    case 'equation':
    case 'inequality':
    case 'ratio': return solverPayload(s, a);
    default: return calcPayload(s, a);
  }
}

// ── base64url of UTF-8 JSON ────────────────────────────────────────────────

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function toBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    const w = (b0 << 16) | ((b1 ?? 0) << 8) | (b2 ?? 0);
    out += (ALPHABET[(w >>> 18) & 63] ?? '') + (ALPHABET[(w >>> 12) & 63] ?? '');
    if (b1 !== undefined) out += ALPHABET[(w >>> 6) & 63] ?? '';
    if (b2 !== undefined) out += ALPHABET[w & 63] ?? '';
  }
  return out;
}

export function fromBase64Url(text: string): Uint8Array {
  const vals = [...text].map((ch) => {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) throw new Error('Not base64url');
    return v;
  });
  if (vals.length % 4 === 1) throw new Error('Not base64url');
  const out: number[] = [];
  for (let i = 0; i < vals.length; i += 4) {
    const w = ((vals[i] ?? 0) << 18) | ((vals[i + 1] ?? 0) << 12) | ((vals[i + 2] ?? 0) << 6) | (vals[i + 3] ?? 0);
    out.push((w >>> 16) & 255);
    if (i + 2 < vals.length) out.push((w >>> 8) & 255);
    if (i + 3 < vals.length) out.push(w & 255);
  }
  return new Uint8Array(out);
}

export const encodePayload = (p: QrPayload): string => toBase64Url(new TextEncoder().encode(JSON.stringify(p)));

export function decodePayload(data: string): QrPayload | null {
  try {
    const v: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(fromBase64Url(data)));
    if (v && typeof v === 'object' && !Array.isArray(v) && typeof (v as { a?: unknown }).a === 'string') return v as QrPayload;
  } catch {
    // fall through
  }
  return null;
}

// ── Links and codes ────────────────────────────────────────────────────────

let viewerBase = 'https://apcal.example/';

/** Where the viewer page lives: the UI sets this to the page's own address (origin and path). */
export function setViewerBase(base: string): void {
  viewerBase = base;
}
export const getViewerBase = (): string => viewerBase;

/** A short id shared by the parts of one payload (FNV-1a, base 36). */
export function partsId(data: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < data.length; i++) {
    h ^= data.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36).slice(0, 5);
}

/** The viewer link with the whole payload (the page's own "open" link; not size-limited). */
export const viewerLink = (data: string, base = viewerBase): string => `${base}#/qr?d=${data}`;

export const QR_VERSION_OF = { 'Version 3': 3, 'Version 11': 11 } as const;

/** Most codes one payload may use before QR gives up. */
export const MAX_CODES = 40;

/**
 * The text of each code for a payload: one link when it fits the version,
 * else (Version 11 only) parts that the viewer joins: #/qr?p=i.n.id&d=chunk.
 * Null when it does not fit: Version 3 shows Not Supported (Version 3).
 */
export function qrTexts(data: string, version: 3 | 11, base = viewerBase): string[] | null {
  const room = capacity(version, QR_ECL);
  const whole = viewerLink(data, base);
  if (whole.length <= room) return [whole];
  if (version === 3) return null;
  const id = partsId(data);
  for (let count = 2; count <= MAX_CODES; count++) {
    const head = `${base}#/qr?p=${count}.${count}.${id}&d=`;
    const per = room - head.length;
    if (per <= 0) return null;
    if (per * count >= data.length) {
      const size = Math.ceil(data.length / count);
      return Array.from({ length: count }, (_, i) => `${base}#/qr?p=${i + 1}.${count}.${id}&d=${data.slice(i * size, (i + 1) * size)}`);
    }
  }
  return null;
}

/** What a viewer address says: a whole payload, or one part of several. */
export type ViewerRoute =
  | { readonly kind: 'whole'; readonly data: string }
  | { readonly kind: 'part'; readonly index: number; readonly count: number; readonly id: string; readonly data: string };

export function parseViewerHash(hash: string): ViewerRoute | null {
  const m = /^#\/qr\?(.*)$/.exec(hash);
  if (!m) return null;
  const params = new URLSearchParams(m[1] ?? '');
  const data = params.get('d');
  if (data === null || !/^[A-Za-z0-9_-]*$/.test(data)) return null;
  const p = params.get('p');
  if (p === null) return { kind: 'whole', data };
  const pm = /^(\d{1,2})\.(\d{1,2})\.([0-9a-z]{1,8})$/.exec(p);
  if (!pm) return null;
  const index = Number(pm[1]);
  const count = Number(pm[2]);
  if (index < 1 || index > count || count > MAX_CODES) return null;
  return { kind: 'part', index, count, id: pm[3] ?? '', data };
}
