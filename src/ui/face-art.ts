/**
 * The faceplate drawing: an original SVG modelled on the proportions of a
 * dark scientific calculator. It copies no artwork,
 * logo, wordmark or font: shapes are drawn here and legends use the
 * browser's own sans-serif. One layout table places the drawn keys, the
 * clickable buttons laid over them and the LCD window, so they always line up.
 */
import { KEYS, keyDef, type KeyDef, type KeyId } from '../keys/keys';

export const FACE_W = 380;
export const FACE_H = 830;

export interface Box { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export type KeyKind = 'top' | 'fn' | 'num' | 'pad';
export interface KeyBox extends Box { readonly kind: KeyKind; readonly r: number }

/** Where the 192 × 63 dot LCD sits (its aspect ratio exactly). */
export const LCD_BOX: Box = { x: 40, y: 88, w: 300, h: (300 * 63) / 192 };
/** The cursor pad: a round button split into four. */
export const PAD = { cx: 190, cy: 291, r: 49 } as const;

const TOP_LEFT: readonly KeyId[][] = [['SHIFT', 'ALPHA'], ['OPTN', 'CALC']];
const TOP_RIGHT: readonly KeyId[][] = [['MENU', 'ON'], ['INTEGRAL', 'X']];
const FN_ROWS: readonly KeyId[][] = [
  ['FRAC', 'SQRT', 'SQUARE', 'POWER', 'LOG', 'LN'],
  ['NEG', 'DMS', 'INV', 'SIN', 'COS', 'TAN'],
  ['STO', 'ENG', 'LPAREN', 'RPAREN', 'SD', 'MPLUS'],
];
const NUM_ROWS: readonly KeyId[][] = [
  ['D7', 'D8', 'D9', 'DEL', 'AC'],
  ['D4', 'D5', 'D6', 'MUL', 'DIV'],
  ['D1', 'D2', 'D3', 'ADD', 'SUB'],
  ['D0', 'DOT', 'EXP', 'ANS', 'EQ'],
];

const TOP_Y = [252, 306];
const FN_Y = [372, 430, 488];
const NUM_Y = [560, 624, 688, 752];

/** Every key's drawn box, in faceplate (and tab) order. */
export function keyBoxes(): ReadonlyMap<KeyId, KeyBox> {
  const m = new Map<KeyId, KeyBox>();
  TOP_Y.forEach((y, row) => {
    TOP_LEFT[row]?.forEach((id, i) => m.set(id, { x: 24 + i * 60, y, w: 52, h: 25, kind: 'top', r: 11 }));
    TOP_RIGHT[row]?.forEach((id, i) => m.set(id, { x: 244 + i * 60, y, w: 52, h: 25, kind: 'top', r: 11 }));
  });
  const d = PAD.r * 0.62;
  const s = 30;
  m.set('UP', { x: PAD.cx - s / 2, y: PAD.cy - d - s / 2, w: s, h: s, kind: 'pad', r: s / 2 });
  m.set('LEFT', { x: PAD.cx - d - s / 2, y: PAD.cy - s / 2, w: s, h: s, kind: 'pad', r: s / 2 });
  m.set('RIGHT', { x: PAD.cx + d - s / 2, y: PAD.cy - s / 2, w: s, h: s, kind: 'pad', r: s / 2 });
  m.set('DOWN', { x: PAD.cx - s / 2, y: PAD.cy + d - s / 2, w: s, h: s, kind: 'pad', r: s / 2 });
  FN_ROWS.forEach((row, r) => row.forEach((id, i) => m.set(id, { x: 22 + i * 57.2, y: FN_Y[r] ?? 0, w: 50, h: 30, kind: 'fn', r: 9 })));
  NUM_ROWS.forEach((row, r) => row.forEach((id, i) => m.set(id, { x: 23 + i * 68.5, y: NUM_Y[r] ?? 0, w: 60, h: 42, kind: 'num', r: 11 })));
  return m;
}

/** Tab order: top keys row by row with the pad in the middle, then the key rows. */
export const FACE_ORDER: readonly KeyId[] = [
  'SHIFT', 'ALPHA', 'UP', 'MENU', 'ON', 'LEFT', 'RIGHT', 'OPTN', 'CALC', 'DOWN', 'INTEGRAL', 'X',
  ...FN_ROWS.flat(), ...NUM_ROWS.flat(),
];

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n = (v: number): string => (Math.round(v * 10) / 10).toString();

/** Rough advance width of a legend in the sans-serif face, for centring composite legends. */
function textWidth(s: string, size: number): number {
  let w = 0;
  for (const ch of s) w += /[ilI.,:;'|!]/.test(ch) ? 0.28 : /[mMW]/.test(ch) ? 0.82 : /[A-Z0-9×÷−+=]/.test(ch) ? 0.62 : 0.52;
  return w * size;
}

const box = (x: number, y: number, s: number, cls: string): string =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(s)}" height="${n(s)}" rx="${n(s * 0.12)}" class="${cls}-box"/>`;
/** Maths italic letters are drawn as ordinary italic letters, which every font has. */
const ITALIC: Readonly<Record<string, string>> = { '\u{1D465}': 'x', '\u{1D456}': 'i', '\u{1D452}': 'e' };
function spans(s: string): string {
  return [...s].map((ch) => {
    const it = ITALIC[ch];
    return it ? `<tspan class="it">${it}</tspan>` : esc(ch);
  }).join('');
}
const txt = (x: number, y: number, size: number, cls: string, s: string, anchor = 'start'): string =>
  `<text x="${n(x)}" y="${n(y)}" font-size="${n(size)}" class="${cls}" text-anchor="${anchor}">${spans(s)}</text>`;

/**
 * Draws a legend centred on (cx, baseline y). "▭" is drawn as a small open box,
 * with fraction, power and log templates laid out as on a textbook key.
 */
export function legend(s: string, cx: number, y: number, size: number, cls: string): string {
  let b = size * 0.62; // box size
  if (s === '▭/▭' || s === '▭▭/▭') {
    // On a key top the stacked template is drawn smaller, so it fits the key's height.
    if (cls.startsWith('p-')) {
      size *= 0.72;
      y -= size * 0.12;
      b = size * 0.62;
    }
    const mixed = s.length === 4;
    const w = (mixed ? b * 1.25 : 0) + b;
    const x0 = cx - w / 2 + (mixed ? b * 1.25 : 0);
    const parts = [
      box(x0, y - size * 1.08, b, cls),
      `<rect x="${n(x0 - b * 0.15)}" y="${n(y - size * 0.4)}" width="${n(b * 1.3)}" height="${n(size * 0.09)}" class="${cls}-bar"/>`,
      box(x0, y - size * 0.25, b, cls),
    ];
    if (mixed) parts.push(box(cx - w / 2, y - size * 0.66, b, cls));
    return parts.join('');
  }
  const sup = /^(x|10|e)▭$/.exec(s);
  if (sup?.[1]) {
    const base = sup[1];
    const w = textWidth(base, size) + b * 0.8;
    const x0 = cx - w / 2;
    return txt(x0, y, size, cls, base) + box(x0 + textWidth(base, size) + 0.5, y - size * 1.02, b * 0.8, cls);
  }
  if (s === '▭√▭') {
    const w = b * 0.7 + textWidth('√', size) + b;
    const x0 = cx - w / 2;
    return box(x0, y - size * 0.95, b * 0.7, cls) + txt(x0 + b * 0.55, y, size, cls, '√') + box(x0 + b * 0.7 + textWidth('√', size), y - b - size * 0.05, b, cls);
  }
  if (s === '∛▭') {
    // Drawn as a small 3 over a root sign, because not every font has the cube-root character.
    const small = size * 0.62;
    const w = textWidth('3', small) + textWidth('√', size) + b;
    const x0 = cx - w / 2;
    const rx = x0 + textWidth('3', small) * 0.7;
    return txt(x0, y - size * 0.42, small, cls, '3') + txt(rx, y, size, cls, '√') + box(rx + textWidth('√', size), y - b - size * 0.05, b, cls);
  }
  if (s === 'log▭▭') {
    const w = textWidth('log', size) + b * 0.7 + b + 1;
    const x0 = cx - w / 2;
    const lw = textWidth('log', size);
    return txt(x0, y, size, cls, 'log') + box(x0 + lw + 0.5, y - b * 0.35, b * 0.7, cls) + box(x0 + lw + b * 0.7 + 1.5, y - b - size * 0.05, b, cls);
  }
  if (s.endsWith('▭')) {
    const head = s.slice(0, -1);
    const w = textWidth(head, size) + b + 1;
    const x0 = cx - w / 2;
    return txt(x0, y, size, cls, head) + box(x0 + textWidth(head, size) + 1, y - b - size * 0.05, b, cls);
  }
  return txt(cx, y, size, cls, s, 'middle');
}

const KEY_FILL: Record<KeyKind, string> = { top: 'url(#gTop)', fn: 'url(#gFn)', num: 'url(#gNum)', pad: 'none' };
const PRIMARY_SIZE: Record<KeyKind, number> = { top: 10.5, fn: 13, num: 19, pad: 10 };

function keyCap(def: KeyDef, k: KeyBox): string {
  if (k.kind === 'pad') return '';
  const label = def.primary.legend;
  const word = /^[A-Z]{2,}$/.test(label) || label === 'S⇔D';
  const size = PRIMARY_SIZE[k.kind] * (k.kind === 'num' && label.length > 1 ? 0.74 : 1) * (word && k.kind === 'fn' ? 0.86 : 1);
  const cls = def.id === 'SHIFT' ? 'p-shift' : def.id === 'ALPHA' ? 'p-alpha' : `p-${k.kind}`;
  const cx = k.x + k.w / 2;
  const base = k.y + k.h / 2 + size * 0.36;
  return [
    // the skirt: the key's side, seen below its top
    `<rect x="${n(k.x)}" y="${n(k.y + 2.4)}" width="${n(k.w)}" height="${n(k.h)}" rx="${n(k.r)}" class="skirt"/>`,
    `<rect x="${n(k.x)}" y="${n(k.y)}" width="${n(k.w)}" height="${n(k.h)}" rx="${n(k.r)}" fill="${KEY_FILL[k.kind]}" class="cap cap-${k.kind}"/>`,
    `<rect x="${n(k.x + 2)}" y="${n(k.y + 1)}" width="${n(k.w - 4)}" height="${n(k.h * 0.42)}" rx="${n(k.r * 0.8)}" class="gloss"/>`,
    legend(label, cx, base, size, cls),
  ].join('');
}

/** SHIFT legend above-left, ALPHA legend above-right, app legend below. */
function legendsOf(def: KeyDef, k: KeyBox): string {
  if (k.kind === 'pad') return '';
  const size = k.kind === 'num' ? 9.6 : 8.8;
  const y = k.y - 4.2;
  const out: string[] = [];
  const shift = def.shift?.legend;
  const alpha = def.alpha?.legend;
  if (shift && alpha) {
    out.push(legend(shift, k.x + k.w * 0.32, y, size, 'l-shift'));
    out.push(legend(alpha, k.x + k.w * 0.86, y, size, 'l-alpha'));
  } else if (shift) {
    out.push(legend(shift, k.x + k.w / 2, y, size, 'l-shift'));
  } else if (alpha) {
    out.push(legend(alpha, k.x + k.w * 0.86, y, size, 'l-alpha'));
  }
  if (def.appLegend && def.appLegend !== alpha) out.push(legend(def.appLegend, k.x + k.w / 2, k.y + k.h + 10.5, 8.4, 'l-app'));
  return out.join('');
}

function pad(): string {
  const { cx, cy, r } = PAD;
  const arrow = (dx: number, dy: number): string => {
    const tx = cx + dx * r * 0.62;
    const ty = cy + dy * r * 0.62;
    const a = 6.5;
    const pts = dx !== 0
      ? [[tx + dx * a, ty], [tx - dx * a * 0.6, ty - a], [tx - dx * a * 0.6, ty + a]]
      : [[tx, ty + dy * a], [tx - a, ty - dy * a * 0.6], [tx + a, ty - dy * a * 0.6]];
    return `<polygon points="${pts.map(([x, y]) => `${n(x ?? 0)},${n(y ?? 0)}`).join(' ')}" class="pad-arrow"/>`;
  };
  return [
    `<circle cx="${cx}" cy="${cy + 3}" r="${r + 1}" class="skirt"/>`,
    `<circle cx="${cx}" cy="${cy}" r="${r + 1.5}" class="pad-rim"/>`,
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#gPad)"/>`,
    `<circle cx="${cx}" cy="${cy}" r="${r - 3}" class="pad-ring"/>`,
    `<circle cx="${cx}" cy="${cy}" r="${r * 0.3}" fill="url(#gPadHub)" class="pad-hub"/>`,
    arrow(0, -1), arrow(0, 1), arrow(-1, 0), arrow(1, 0),
  ].join('');
}

const STYLE = `
.body-edge{fill:#0d0e11}
.skirt{fill:#060708}
.gloss{fill:#ffffff;opacity:.06}
.cap-num+.gloss{opacity:.09}
text .it{font-family:Georgia,'Times New Roman',serif;font-style:italic;font-weight:600}
text{font-family:system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;font-weight:600}
.p-top,.p-fn,.p-pad{fill:#f1f2f4}
.p-num{fill:#ffffff;font-weight:600}
.p-shift{fill:#f4cf55}
.p-alpha{fill:#ff6a5e}
.p-top-box,.p-fn-box,.p-num-box,.p-shift-box,.p-alpha-box,.l-shift-box,.l-alpha-box,.l-app-box{fill:none;stroke-width:.9}
.p-top-box,.p-fn-box,.p-num-box{stroke:#f1f2f4}
.p-top-bar,.p-fn-bar,.p-num-bar{fill:#f1f2f4}
.l-shift{fill:#e9c35a;font-weight:500}.l-shift-box{stroke:#e9c35a}.l-shift-bar{fill:#e9c35a}
.l-alpha{fill:#f0615a;font-weight:500}.l-alpha-box{stroke:#f0615a}.l-alpha-bar{fill:#f0615a}
.l-app{fill:#7cc6e4;font-weight:500}
.pad-rim{fill:#08090b}
.pad-ring{fill:none;stroke:#ffffff;stroke-opacity:.08;stroke-width:1.2}
.pad-arrow{fill:#e9eaed}
.pad-hub{stroke:#000;stroke-opacity:.5}
.brand{fill:#d3d7dd;font-weight:700;letter-spacing:0.5px}
.brand-sub{fill:#8a9099;font-weight:500;letter-spacing:1.2px}
.solar-cell{fill:#2a1f1c}
.solar-line{stroke:#4b3a33;stroke-width:.8}
`;

/** The whole faceplate drawing, as SVG text (our own markup, no outside input). */
export function faceSvg(): string {
  const boxes = keyBoxes();
  const keys: string[] = [];
  const legends: string[] = [];
  for (const id of FACE_ORDER) {
    const k = boxes.get(id);
    if (!k) continue;
    keys.push(keyCap(keyDef(id), k));
    legends.push(legendsOf(keyDef(id), k));
  }
  const solar = [0, 1, 2, 3].map((i) => `<rect x="${n(258 + i * 23.5)}" y="25" width="21.5" height="24" class="solar-cell"/>`).join('')
    + `<line x1="257" y1="37" x2="351" y2="37" class="solar-line"/>`;
  const lcd = LCD_BOX;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FACE_W} ${FACE_H}" class="face-art" aria-hidden="true" focusable="false">
<defs>
<style>${STYLE}</style>
<linearGradient id="gBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c2f36"/><stop offset=".3" stop-color="#25282e"/><stop offset="1" stop-color="#1b1d22"/></linearGradient>
<linearGradient id="gSheen" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".05"/><stop offset=".12" stop-color="#fff" stop-opacity="0"/><stop offset=".88" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".04"/></linearGradient>
<pattern id="pHatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="4" height="4" fill="none"/><line x1="0" y1="0" x2="0" y2="4" stroke="#ffffff" stroke-opacity=".045" stroke-width="1.2"/></pattern>
<linearGradient id="gTop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b3e45"/><stop offset="1" stop-color="#1f2125"/></linearGradient>
<linearGradient id="gFn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d3036"/><stop offset="1" stop-color="#131417"/></linearGradient>
<linearGradient id="gNum" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#53575f"/><stop offset="1" stop-color="#34373d"/></linearGradient>
<radialGradient id="gPad" cx=".45" cy=".35" r=".75"><stop offset="0" stop-color="#4d5159"/><stop offset=".7" stop-color="#2b2e34"/><stop offset="1" stop-color="#1c1e22"/></radialGradient>
<radialGradient id="gPadHub" cx=".5" cy=".4" r=".7"><stop offset="0" stop-color="#2a2c31"/><stop offset="1" stop-color="#131417"/></radialGradient>
<linearGradient id="gBezel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#08090b"/><stop offset="1" stop-color="#16181c"/></linearGradient>
<linearGradient id="gGlass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c4ceba"/><stop offset="1" stop-color="#c4ceba"/></linearGradient>
</defs>
<rect x="0" y="0" width="${FACE_W}" height="${FACE_H}" rx="34" class="body-edge"/>
<rect x="3" y="3" width="${FACE_W - 6}" height="${FACE_H - 6}" rx="31" fill="url(#gBody)"/>
<path d="M3 34 a31 31 0 0 1 31 -31 h${FACE_W - 68} a31 31 0 0 1 31 31 v202 h-${FACE_W - 6} z" fill="url(#pHatch)"/>
<rect x="3" y="3" width="${FACE_W - 6}" height="${FACE_H - 6}" rx="31" fill="url(#gSheen)"/>
<line x1="14" y1="238" x2="${FACE_W - 14}" y2="238" stroke="#000" stroke-opacity=".35" stroke-width="1"/>
<line x1="14" y1="239.2" x2="${FACE_W - 14}" y2="239.2" stroke="#fff" stroke-opacity=".05" stroke-width="1"/>
<text x="26" y="40" font-size="14" class="brand" textLength="214" lengthAdjust="spacingAndGlyphs">A Physicist's Perspective</text>
<text x="26" y="55" font-size="7" class="brand-sub">SCIENTIFIC CALCULATOR</text>
<rect x="254" y="21" width="101" height="32" rx="4" fill="#0b0b0c"/>${solar}
<rect x="18" y="64" width="344" height="158" rx="16" fill="url(#gBezel)"/>
<rect x="${n(lcd.x - 8)}" y="${n(lcd.y - 8)}" width="${n(lcd.w + 16)}" height="${n(lcd.h + 24)}" rx="6" fill="url(#gGlass)"/>
<rect x="${n(lcd.x - 8)}" y="${n(lcd.y - 8)}" width="${n(lcd.w + 16)}" height="3" fill="#000" opacity=".18"/>
${pad()}
${keys.join('\n')}
${legends.join('\n')}
</svg>`;
}

/** Every key drawn once (a check for tests). */
export const DRAWN_KEYS: readonly KeyId[] = KEYS.map((k) => k.id).filter((id) => FACE_ORDER.includes(id));
