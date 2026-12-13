/**
 * Plots for the QR viewer page, as SVG text built only from numbers this
 * page computed (labels are escaped). Plot coordinates are screen layout,
 * so ordinary floats are fine here; values shown as text come from the
 * calculator's own formatter.
 */

export type Pt = readonly [number, number];

export interface PlotSpec {
  /** Function graphs: runs of points (a gap where a value is missing splits a run). */
  readonly curves?: readonly { readonly points: readonly (Pt | null)[]; readonly label: string }[];
  /** Data points. */
  readonly scatter?: readonly Pt[];
  /** Bars at x with height y (probabilities, frequencies). */
  readonly bars?: readonly Pt[];
  /** Shade under the first curve between these x values. */
  readonly shade?: readonly [number, number];
  /** Mark these x values on the x axis (roots, solutions). */
  readonly marks?: readonly number[];
  /** Highlight these x intervals on the x axis (inequality solutions); null ends are open. */
  readonly bands?: readonly (readonly [number | null, number | null])[];
  readonly xRange?: readonly [number, number];
  readonly yRange?: readonly [number, number];
}

export const PLOT_W = 480;
export const PLOT_H = 300;
const PAD = 34;
const COLORS = ['#1f5fae', '#b4432a', '#2f7d4a'];

const finite = (v: number): boolean => Number.isFinite(v);

export function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Round axis bounds out to a tidy step; returns [lo, hi, step]. */
export function niceRange(lo: number, hi: number): [number, number, number] {
  if (!finite(lo) || !finite(hi)) return [-10, 10, 5];
  if (hi - lo < 1e-12) {
    const d = Math.abs(lo) > 1e-12 ? Math.abs(lo) * 0.5 : 1;
    lo -= d;
    hi += d;
  }
  const raw = (hi - lo) / 6;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * mag).find((s) => s >= raw) ?? 10 * mag;
  return [Math.floor(lo / step) * step, Math.ceil(hi / step) * step, step];
}

/** A y range that keeps most values in view: very large spikes (poles) are cut at the 5th–95th percentile spread. */
export function autoYRange(ys: readonly number[]): [number, number] {
  const v = ys.filter(finite).sort((a, b) => a - b);
  if (!v.length) return [-10, 10];
  const at = (q: number): number => v[Math.min(v.length - 1, Math.max(0, Math.round(q * (v.length - 1))))] ?? 0;
  let lo = v[0] ?? 0;
  let hi = v[v.length - 1] ?? 0;
  const p5 = at(0.05);
  const p95 = at(0.95);
  const spread = Math.max(p95 - p5, 1e-9);
  if (hi - lo > 8 * spread) {
    lo = Math.min(p5 - spread, 0 < p5 ? 0 : p5 - spread);
    hi = Math.max(p95 + spread, p95 < 0 ? 0 : p95 + spread);
  }
  return [lo, hi];
}

const tickText = (v: number, step: number): string => {
  const digits = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  const t = Math.abs(v) < step / 1e6 ? '0' : v.toFixed(Math.min(6, digits));
  return t.replace('-', '−');
};

export function plotSvg(spec: PlotSpec): string {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const c of spec.curves ?? []) for (const p of c.points) if (p) { xs.push(p[0]); ys.push(p[1]); }
  for (const p of [...(spec.scatter ?? []), ...(spec.bars ?? [])]) { xs.push(p[0]); ys.push(p[1]); }
  if (spec.bars?.length) ys.push(0);
  for (const m of spec.marks ?? []) { xs.push(m); ys.push(0); }
  const fx = xs.filter(finite);
  const [x0, x1, xStep] = niceRange(spec.xRange?.[0] ?? Math.min(...fx), spec.xRange?.[1] ?? Math.max(...fx));
  const [ylo, yhi] = spec.yRange ?? autoYRange(ys);
  const [y0, y1, yStep] = niceRange(ylo, yhi);
  const W = PLOT_W - 2 * PAD;
  const H = PLOT_H - 2 * PAD;
  const sx = (x: number): number => PAD + ((x - x0) / (x1 - x0)) * W;
  const sy = (y: number): number => PAD + H - ((y - y0) / (y1 - y0)) * H;
  const r1 = (v: number): string => (Math.round(v * 10) / 10).toString();
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PLOT_W} ${PLOT_H}" role="img" class="plot">`);
  out.push(`<defs><clipPath id="area"><rect x="${PAD}" y="${PAD}" width="${W}" height="${H}"/></clipPath></defs>`);
  // Grid and ticks.
  for (let x = x0; x <= x1 + xStep / 2; x += xStep) {
    out.push(`<line x1="${r1(sx(x))}" y1="${PAD}" x2="${r1(sx(x))}" y2="${PAD + H}" class="grid"/>`);
    out.push(`<text x="${r1(sx(x))}" y="${PAD + H + 14}" class="tick" text-anchor="middle">${escapeXml(tickText(x, xStep))}</text>`);
  }
  for (let y = y0; y <= y1 + yStep / 2; y += yStep) {
    out.push(`<line x1="${PAD}" y1="${r1(sy(y))}" x2="${PAD + W}" y2="${r1(sy(y))}" class="grid"/>`);
    out.push(`<text x="${PAD - 4}" y="${r1(sy(y) + 4)}" class="tick" text-anchor="end">${escapeXml(tickText(y, yStep))}</text>`);
  }
  if (x0 <= 0 && 0 <= x1) out.push(`<line x1="${r1(sx(0))}" y1="${PAD}" x2="${r1(sx(0))}" y2="${PAD + H}" class="axis"/>`);
  if (y0 <= 0 && 0 <= y1) out.push(`<line x1="${PAD}" y1="${r1(sy(0))}" x2="${PAD + W}" y2="${r1(sy(0))}" class="axis"/>`);
  out.push('<g clip-path="url(#area)">');
  const yBase = sy(Math.min(Math.max(0, y0), y1));
  for (const b of spec.bands ?? []) {
    const a = b[0] === null ? x0 : Math.max(x0, b[0]);
    const z = b[1] === null ? x1 : Math.min(x1, b[1]);
    if (z > a) out.push(`<rect x="${r1(sx(a))}" y="${r1(yBase - 4)}" width="${r1(sx(z) - sx(a))}" height="8" class="band"/>`);
  }
  const first = spec.curves?.[0];
  if (spec.shade && first) {
    const [a, z] = spec.shade;
    const pts = first.points.filter((p): p is Pt => p !== null && p[0] >= a && p[0] <= z);
    if (pts.length > 1) {
      const d = pts.map((p) => `${r1(sx(p[0]))},${r1(sy(p[1]))}`).join(' ');
      out.push(`<polygon points="${r1(sx(pts[0]?.[0] ?? a))},${r1(yBase)} ${d} ${r1(sx(pts[pts.length - 1]?.[0] ?? z))},${r1(yBase)}" class="shade"/>`);
    }
  }
  const bars = spec.bars ?? [];
  if (bars.length) {
    const gaps = bars.slice(1).map((b, i) => b[0] - (bars[i]?.[0] ?? b[0])).filter((g) => g > 0);
    const unit = gaps.length ? Math.min(...gaps) : 1;
    const bw = Math.max(1, (W * unit * 0.7) / (x1 - x0));
    for (const [x, y] of bars) {
      const top = Math.min(sy(y), yBase);
      out.push(`<rect x="${r1(sx(x) - bw / 2)}" y="${r1(top)}" width="${r1(bw)}" height="${r1(Math.abs(yBase - sy(y)))}" class="bar"/>`);
    }
  }
  (spec.curves ?? []).forEach((c, i) => {
    const runs: string[] = [];
    let run: string[] = [];
    let lastY: number | null = null;
    for (const p of c.points) {
      // Break the line at gaps and at jumps across the whole view (poles).
      if (!p || !finite(p[1]) || (lastY !== null && Math.abs(p[1] - lastY) > (y1 - y0) * 3)) {
        if (run.length > 1) runs.push(run.join(' '));
        run = [];
        lastY = null;
        if (!p || !finite(p[1])) continue;
      }
      run.push(`${r1(sx(p[0]))},${r1(Math.max(-1e4, Math.min(1e4, sy(p[1]))))}`);
      lastY = p[1];
    }
    if (run.length > 1) runs.push(run.join(' '));
    const color = COLORS[i % COLORS.length] ?? '#000';
    for (const r of runs) out.push(`<polyline points="${r}" fill="none" stroke="${color}" stroke-width="2"/>`);
  });
  for (const [x, y] of spec.scatter ?? []) out.push(`<circle cx="${r1(sx(x))}" cy="${r1(sy(y))}" r="3.5" class="dot"/>`);
  for (const m of spec.marks ?? []) out.push(`<circle cx="${r1(sx(m))}" cy="${r1(sy(0))}" r="4" class="mark"/>`);
  out.push('</g>');
  out.push(`<rect x="${PAD}" y="${PAD}" width="${W}" height="${H}" class="frame"/>`);
  (spec.curves ?? []).forEach((c, i) => {
    out.push(`<text x="${PAD + 6}" y="${PAD + 14 + i * 15}" class="legend" fill="${COLORS[i % COLORS.length] ?? '#000'}">${escapeXml(c.label)}</text>`);
  });
  out.push('</svg>');
  return out.join('');
}

/** Sample f at n+1 even steps over [a, b]; points where f fails are gaps. */
export function sample(f: (x: number) => number | null, a: number, b: number, n = 160): (Pt | null)[] {
  const pts: (Pt | null)[] = [];
  for (let i = 0; i <= n; i++) {
    const x = a + ((b - a) * i) / n;
    const y = f(x);
    pts.push(y === null || !finite(y) ? null : [x, y]);
  }
  return pts;
}
