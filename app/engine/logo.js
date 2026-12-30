// A logo as people have it: often a JPG on a white box. This lifts a plain background off, trims the empty edges and
// says whether the logo is one colour (then it can be printed in white or black ink, whichever reads on a photo).
// Pure, on RGBA bytes (test/logo.test.mjs).
const far = (px, i, c) => Math.hypot(px[i] - c[0], px[i + 1] - c[1], px[i + 2] - c[2]);
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];

/** Change px in place where a background is lifted. Returns { x, y, w, h (the trimmed box), mono, grey, lifted } or null for an empty picture. */
export function readLogo(px, w, h) {
  const n = w * h; let clear = 0, lifted = false; for (let i = 3; i < px.length; i += 4) if (px[i] < 128) clear++;
  if (clear < n * 0.004) {
    const edge = []; for (let x = 0; x < w; x++) edge.push(x * 4, ((h - 1) * w + x) * 4); for (let y = 0; y < h; y++) edge.push(y * w * 4, (y * w + w - 1) * 4);
    const bg = [0, 1, 2].map((c) => median(edge.map((i) => px[i + c])));
    if (edge.filter((i) => far(px, i, bg) < 30).length > edge.length * 0.92) { lifted = true; lift(px, w, h, bg); }
  }
  let x0 = w, y0 = h, x1 = -1, y1 = -1, m = 0; const s = [0, 0, 0];
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { if (px[i + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (px[i + 3] > 160) { m++; s[0] += px[i]; s[1] += px[i + 1]; s[2] += px[i + 2]; } }
  if (x1 < 0) return null;
  const mean = s.map((v) => v / Math.max(1, m)); let odd = 0; for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 160 && far(px, i, mean) > 46) odd++;
  const solid = m > n * 0.97, mono = m > 0 && !solid && odd < m * 0.04; // a full box is never printed as one ink: that would hide what is on it
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, mono, grey: mono && Math.max(...mean) - Math.min(...mean) < 28, lifted, solid };
}

function lift(px, w, h, bg) {
  let top = 0; for (let i = 0; i < px.length; i += 4) top = Math.max(top, far(px, i, bg)); if (top < 40) return;
  const ink = [0, 0, 0]; let k = 0; for (let i = 0; i < px.length; i += 4) if (far(px, i, bg) > top * 0.7) { k++; for (let c = 0; c < 3; c++) ink[c] += px[i + c]; } for (let c = 0; c < 3; c++) ink[c] /= k;
  const d = ink.map((v, c) => v - bg[c]), len = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; let off = 0;
  const along = (i) => Math.min(1, Math.max(0, ((px[i] - bg[0]) * d[0] + (px[i + 1] - bg[1]) * d[1] + (px[i + 2] - bg[2]) * d[2]) / len));
  for (let i = 0; i < px.length; i += 4) { const a = along(i); if (Math.hypot(px[i] - bg[0] - a * d[0], px[i + 1] - bg[1] - a * d[1], px[i + 2] - bg[2] - a * d[2]) > 44) off++; }
  if (off < (px.length / 4) * 0.004) { for (let i = 0; i < px.length; i += 4) { const a = along(i); px[i + 3] = a < 0.06 ? 0 : Math.round(255 * Math.min(1, a * 1.06)); for (let c = 0; c < 3; c++) px[i + c] = ink[c]; } return; } // one ink on a plain ground: soft edges come out clean
  const out = new Uint8Array(w * h), q = []; const push = (p) => { if (!out[p] && far(px, p * 4, bg) < 40) { out[p] = 1; q.push(p); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (q.length) { const p = q.pop(), x = p % w; if (x) push(p - 1); if (x < w - 1) push(p + 1); if (p >= w) push(p - w); if (p < w * (h - 1)) push(p + w); }
  for (let p = 0; p < out.length; p++) {
    if (out[p]) { px[p * 4 + 3] = 0; continue; } const x = p % w; if (!((x && out[p - 1]) || (x < w - 1 && out[p + 1]) || (p >= w && out[p - w]) || (p < w * (h - 1) && out[p + w]))) continue;
    const i = p * 4, a = Math.min(1, far(px, i, bg) / 150); px[i + 3] = Math.round(255 * a); if (a > 0.05) for (let c = 0; c < 3; c++) px[i + c] = Math.min(255, Math.max(0, (px[i + c] - bg[c] * (1 - a)) / a)); // the seam: take the ground out of its colour
  }
}
