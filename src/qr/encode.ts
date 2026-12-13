/**
 * A small QR code encoder written for this project (ISO/IEC 18004, byte
 * mode only). The calculator draws codes at a fixed version (SETUP → QR
 * Code: Version 3 or Version 11), so the caller picks the version and the
 * error-correction level; the mask is chosen by the standard penalty rules.
 */

export type Ecl = 'L' | 'M' | 'Q' | 'H';

const ECL_INDEX: Readonly<Record<Ecl, number>> = { L: 0, M: 1, Q: 2, H: 3 };
const ECL_FORMAT: Readonly<Record<Ecl, number>> = { L: 1, M: 0, Q: 3, H: 2 };

/** Error-correction codewords per block, versions 1–11, by level L, M, Q, H. */
const EC_PER_BLOCK: readonly (readonly number[])[] = [
  [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20],
  [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30],
  [13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28],
  [17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24],
];
/** Number of error-correction blocks, versions 1–11, by level L, M, Q, H. */
const BLOCKS: readonly (readonly number[])[] = [
  [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4],
  [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5],
  [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8],
  [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11],
];

export const MAX_VERSION = 11;

export const sizeOf = (version: number): number => version * 4 + 17;

function checkVersion(version: number): void {
  if (!Number.isInteger(version) || version < 1 || version > MAX_VERSION) throw new RangeError(`QR version ${version} is not supported`);
}

/** Modules that carry data or error correction, in codewords. */
function rawCodewords(version: number): number {
  let bits = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    bits -= (25 * align - 10) * align - 55;
    if (version >= 7) bits -= 36;
  }
  return Math.floor(bits / 8);
}

function blockShape(version: number, ecl: Ecl): { ec: number; blocks: number } {
  const i = ECL_INDEX[ecl];
  return { ec: EC_PER_BLOCK[i]?.[version - 1] ?? 0, blocks: BLOCKS[i]?.[version - 1] ?? 1 };
}

const dataCodewords = (version: number, ecl: Ecl): number => {
  const { ec, blocks } = blockShape(version, ecl);
  return rawCodewords(version) - ec * blocks;
};

/** Bits for the byte-mode character count. */
const countBits = (version: number): number => (version <= 9 ? 8 : 16);

/** The most bytes a code of this version and level holds in byte mode. */
export function capacity(version: number, ecl: Ecl): number {
  checkVersion(version);
  return Math.floor((dataCodewords(version, ecl) * 8 - 4 - countBits(version)) / 8);
}

// ── Reed–Solomon over GF(256), polynomial x⁸+x⁴+x³+x²+1 ──────────────────

function gfMul(a: number, b: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((b >>> i) & 1) * a;
  }
  return z & 0xff;
}

function rsDivisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMul(result[j] ?? 0, root);
      if (j + 1 < degree) result[j] = (result[j] ?? 0) ^ (result[j + 1] ?? 0);
    }
    root = gfMul(root, 0x02);
  }
  return result;
}

function rsRemainder(data: readonly number[], divisor: readonly number[]): number[] {
  const result = new Array<number>(divisor.length).fill(0);
  for (const b of data) {
    const factor = b ^ (result.shift() ?? 0);
    result.push(0);
    divisor.forEach((d, i) => { result[i] = (result[i] ?? 0) ^ gfMul(d, factor); });
  }
  return result;
}

// ── Codewords ─────────────────────────────────────────────────────────────

function dataBits(bytes: Uint8Array, version: number, ecl: Ecl): number[] {
  const bits: number[] = [];
  const put = (value: number, n: number): void => {
    for (let i = n - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  put(0b0100, 4);
  put(bytes.length, countBits(version));
  for (const b of bytes) put(b, 8);
  const room = dataCodewords(version, ecl) * 8;
  put(0, Math.min(4, room - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < room; pad ^= 0xec ^ 0x11) put(pad, 8);
  const words: number[] = [];
  for (let i = 0; i < bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((w, b) => (w << 1) | b, 0));
  return words;
}

/** Split into blocks, add error correction and interleave. */
function interleave(words: readonly number[], version: number, ecl: Ecl): number[] {
  const { ec, blocks } = blockShape(version, ecl);
  const raw = rawCodewords(version);
  const shortBlocks = blocks - (raw % blocks);
  const shortLen = Math.floor(raw / blocks) - ec;
  const divisor = rsDivisor(ec);
  const data: number[][] = [];
  const eccs: number[][] = [];
  let k = 0;
  for (let i = 0; i < blocks; i++) {
    const len = shortLen + (i < shortBlocks ? 0 : 1);
    const block = words.slice(k, k + len);
    k += len;
    data.push(block);
    eccs.push(rsRemainder(block, divisor));
  }
  const out: number[] = [];
  for (let i = 0; i <= shortLen; i++) for (const b of data) if (i < b.length) out.push(b[i] ?? 0);
  for (let i = 0; i < ec; i++) for (const e of eccs) out.push(e[i] ?? 0);
  return out;
}

// ── The symbol ────────────────────────────────────────────────────────────

export function alignmentPositions(version: number): number[] {
  if (version === 1) return [];
  const n = Math.floor(version / 7) + 2;
  const size = sizeOf(version);
  const step = Math.ceil((version * 4 + 4) / (n * 2 - 2)) * 2;
  const out = [6];
  for (let pos = size - 7; out.length < n; pos -= step) out.splice(1, 0, pos);
  return out;
}

class Grid {
  readonly size: number;
  readonly dark: boolean[][];
  readonly fixed: boolean[][];
  constructor(size: number) {
    this.size = size;
    this.dark = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
    this.fixed = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  }
  /** Set a function module (x = column, y = row). */
  fn(x: number, y: number, dark: boolean): void {
    const row = this.dark[y];
    const fixedRow = this.fixed[y];
    if (!row || !fixedRow || x < 0 || x >= this.size) return;
    row[x] = dark;
    fixedRow[x] = true;
  }
}

function drawFunctionPatterns(g: Grid, version: number): void {
  const n = g.size;
  for (let i = 0; i < n; i++) {
    g.fn(6, i, i % 2 === 0);
    g.fn(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]] as const) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        const x = cx + dx;
        const y = cy + dy;
        if (x >= 0 && x < n && y >= 0 && y < n) g.fn(x, y, d !== 2 && d !== 4);
      }
    }
  }
  const pos = alignmentPositions(version);
  const last = pos.length - 1;
  pos.forEach((x, i) => pos.forEach((y, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) g.fn(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  drawFormat(g, 'L', 0); // reserve the format area; drawn for real after masking
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const bit = ((bits >>> i) & 1) === 1;
      const a = n - 11 + (i % 3);
      const b = Math.floor(i / 3);
      g.fn(a, b, bit);
      g.fn(b, a, bit);
    }
  }
}

function drawFormat(g: Grid, ecl: Ecl, mask: number): void {
  const data = (ECL_FORMAT[ecl] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const bits = ((data << 10) | rem) ^ 0x5412;
  const bit = (i: number): boolean => ((bits >>> i) & 1) === 1;
  const n = g.size;
  for (let i = 0; i <= 5; i++) g.fn(8, i, bit(i));
  g.fn(8, 7, bit(6));
  g.fn(8, 8, bit(7));
  g.fn(7, 8, bit(8));
  for (let i = 9; i < 15; i++) g.fn(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) g.fn(n - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) g.fn(8, n - 15 + i, bit(i));
  g.fn(8, n - 8, true);
}

function placeData(g: Grid, codewords: readonly number[]): void {
  const n = g.size;
  let i = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < n; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? n - 1 - vert : vert;
        const row = g.dark[y];
        if (!row || g.fixed[y]?.[x] || i >= codewords.length * 8) continue;
        row[x] = (((codewords[i >>> 3] ?? 0) >>> (7 - (i & 7))) & 1) === 1;
        i++;
      }
    }
  }
}

const MASKS: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function applyMask(g: Grid, mask: number): void {
  const f = MASKS[mask];
  if (!f) return;
  for (let y = 0; y < g.size; y++) {
    const row = g.dark[y];
    if (!row) continue;
    for (let x = 0; x < g.size; x++) if (!g.fixed[y]?.[x] && f(x, y)) row[x] = !row[x];
  }
}

/** The standard mask penalty: runs, 2×2 blocks, finder-like patterns and balance. */
export function penalty(m: readonly (readonly boolean[])[]): number {
  const n = m.length;
  let score = 0;
  const at = (x: number, y: number): boolean => m[y]?.[x] ?? false;
  const lines = (horizontal: boolean): boolean[][] =>
    Array.from({ length: n }, (_, a) => Array.from({ length: n }, (_, b) => (horizontal ? at(b, a) : at(a, b))));
  for (const line of [...lines(true), ...lines(false)]) {
    let run = 1;
    for (let i = 1; i <= n; i++) {
      if (i < n && line[i] === line[i - 1]) run++;
      else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    // 1:1:3:1:1 finder-like runs with four light modules on one side.
    const padded = [false, false, false, false, ...line, false, false, false, false];
    for (let i = 0; i + 11 <= padded.length; i++) {
      const w = padded.slice(i, i + 11).map((b) => (b ? 1 : 0)).join('');
      if (w === '10111010000' || w === '00001011101') score += 40;
    }
  }
  for (let y = 0; y + 1 < n; y++) {
    for (let x = 0; x + 1 < n; x++) {
      const c = at(x, y);
      if (at(x + 1, y) === c && at(x, y + 1) === c && at(x + 1, y + 1) === c) score += 3;
    }
  }
  let dark = 0;
  for (const row of m) for (const b of row) if (b) dark++;
  const total = n * n;
  const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
  return score + Math.max(0, k) * 10;
}

export interface QrCode {
  readonly version: number;
  readonly ecl: Ecl;
  readonly mask: number;
  /** Rows of modules, true = dark. */
  readonly modules: readonly (readonly boolean[])[];
}

export function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/**
 * Encode bytes (or text, as UTF-8) at exactly this version. Throws a
 * RangeError when the data does not fit.
 */
export function encodeQr(data: Uint8Array | string, version: number, ecl: Ecl = 'L', mask?: number): QrCode {
  checkVersion(version);
  const bytes = typeof data === 'string' ? utf8(data) : data;
  if (bytes.length > capacity(version, ecl)) throw new RangeError('QR data too long for this version');
  const words = interleave(dataBits(bytes, version, ecl), version, ecl);
  const build = (m: number): Grid => {
    const g = new Grid(sizeOf(version));
    drawFunctionPatterns(g, version);
    placeData(g, words);
    applyMask(g, m);
    drawFormat(g, ecl, m);
    return g;
  };
  let best = mask ?? 0;
  let grid = build(best);
  if (mask === undefined) {
    let bestScore = penalty(grid.dark);
    for (let m = 1; m < 8; m++) {
      const g = build(m);
      const s = penalty(g.dark);
      if (s < bestScore) {
        best = m;
        bestScore = s;
        grid = g;
      }
    }
  }
  return { version, ecl, mask: best, modules: grid.dark };
}

/** The code as rows of '#' and '.', for tests and debugging. */
export const qrAscii = (q: QrCode): string => q.modules.map((r) => r.map((b) => (b ? '#' : '.')).join('')).join('\n');
