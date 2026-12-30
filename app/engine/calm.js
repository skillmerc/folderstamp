// The calm spot: where a mark reads best on this photo, and whether white or black ink reads there. Pure: it works on a
// thumbnail's pixels (about 96 on the long edge). Rule: one steady corner for the whole batch, bottom right, and a photo
// leaves it only when that corner is clearly busy and another is clearly calmer. So a set looks like a set.

/** Summed tables of brightness, brightness squared and detail, from one brightness byte per pixel. */
export function makeMap(lum, w, h) {
  const L = Float32Array.from(lum, (v) => v / 255);
  const W = w + 1, A = new Float32Array(W * (h + 1)), B = new Float32Array(W * (h + 1)), C = new Float32Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let a = 0, b = 0, c = 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x, v = L[i], dx = Math.abs(v - L[x + 1 < w ? i + 1 : i]), dy = Math.abs(v - L[y + 1 < h ? i + w : i]);
      a += v; b += v * v; c += Math.min(1, (dx + dy) * 5);
      const j = (y + 1) * W + x + 1; A[j] = A[j - W] + a; B[j] = B[j - W] + b; C[j] = C[j - W] + c;
    }
  }
  return { w, h, A, B, C };
}

/** Brightness (0..1), its spread, and how busy it is, inside a box given in shares of the photo. */
export function readBox(map, x0, y0, x1, y1) {
  const { w, h } = map, W = w + 1, cl = (v, n) => Math.min(n, Math.max(0, v));
  let a = cl(Math.floor(x0 * w), w - 1), b = cl(Math.floor(y0 * h), h - 1), c = cl(Math.ceil(x1 * w), w), d = cl(Math.ceil(y1 * h), h);
  if (c <= a) c = a + 1; if (d <= b) d = b + 1;
  const n = (c - a) * (d - b), sum = (T) => T[d * W + c] - T[b * W + c] - T[d * W + a] + T[b * W + a];
  const lum = sum(map.A) / n, sq = sum(map.B) / n;
  return { lum, spread: Math.sqrt(Math.max(0, sq - lum * lum)), busy: sum(map.C) / n };
}

/** White or black ink for this brightness. White wins ties: its soft shadow carries it on mid tones. */
export const inkFor = (lum) => (lum > 0.66 ? "dark" : "light");

// How much worse each corner starts: bottom right is home, the bottom beats the top.
export const HOME = "br";
const LEAN = { br: 0, bl: 0.03, bc: 0.05, tr: 0.07, tl: 0.08 }; // never top centre: nobody signs a photo there
export const LEAVE_HOME = 0.09; // another corner must be this much calmer before a photo leaves home

const score = (s) => s.busy + 0.8 * s.spread + 0.25 * Math.max(0, 0.22 - Math.abs(s.lum - 0.62));

/** boxes: { br: { x, y, w, h }, ... } with x, y the centre, all in shares of the photo. Returns { place, ink }. */
export function calmSpot(map, boxes) {
  const read = (k) => { const b = boxes[k], px = b.w * 0.04, py = b.h * 0.3; return readBox(map, b.x - b.w / 2 - px, b.y - b.h / 2 - py, b.x + b.w / 2 + px, b.y + b.h / 2 + py); };
  const home = read(HOME); let best = HOME, bestS = home, bestCost = score(home) - LEAVE_HOME;
  for (const k of Object.keys(LEAN)) { if (k === HOME || !boxes[k]) continue; const s = read(k), cost = score(s) + LEAN[k]; if (cost < bestCost) { best = k; bestS = s; bestCost = cost; } }
  return { place: best, ink: inkFor(bestS.lum) };
}

/** Ink for one box, or for the whole photo when no box is given. */
export function inkAt(map, box) {
  return inkFor((box ? readBox(map, box.x - box.w / 2, box.y - box.h / 2, box.x + box.w / 2, box.y + box.h / 2) : readBox(map, 0, 0, 1, 1)).lum);
}
