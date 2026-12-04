// Pure size presets for where the photos go: a fixed width x height with crop (fill, cut the overflow from the middle)
// or pad (fit whole, fill the rest with a colour), or a long edge as before. A fixed preset always gives exactly that
// size, because a shop asks for exactly that size; a long edge never enlarges.
import { fitLongEdge } from "./resize.js";

export const SIZE_PRESETS = Object.freeze([
  Object.freeze({ id: "square-2000", width: 2000, height: 2000, label: "Square 2000 x 2000" }),
  Object.freeze({ id: "long-1600", longEdge: 1600, label: "1600 px long edge" }),
  Object.freeze({ id: "portrait-1080", width: 1080, height: 1350, label: "Portrait 1080 x 1350" }),
]);
export const FITS = Object.freeze(["crop", "pad"]);

export function findPreset(id) { return SIZE_PRESETS.find((p) => p.id === id) || null; }

/**
 * The output size and how the photo is drawn into it.
 * Returns { width, height, draw: { sx, sy, sw, sh, dx, dy, dw, dh }, pad } (pad true when there are empty bands).
 * opts: { preset, fit, longEdge }. No preset (or an unknown one) falls back to the long edge.
 */
export function planSize(srcW, srcH, { preset = "", fit = "crop", longEdge = 0 } = {}) {
  const w = Math.max(1, Math.round(srcW)), h = Math.max(1, Math.round(srcH));
  const p = findPreset(preset);
  if (!p || p.longEdge) {
    const s = fitLongEdge(w, h, p ? p.longEdge : longEdge);
    return { width: s.width, height: s.height, draw: { sx: 0, sy: 0, sw: w, sh: h, dx: 0, dy: 0, dw: s.width, dh: s.height }, pad: false };
  }
  const W = p.width, H = p.height;
  if (fit === "pad") {
    const k = Math.min(W / w, H / h), dw = Math.round(w * k), dh = Math.round(h * k);
    const dx = Math.round((W - dw) / 2), dy = Math.round((H - dh) / 2);
    return { width: W, height: H, draw: { sx: 0, sy: 0, sw: w, sh: h, dx, dy, dw, dh }, pad: dw < W || dh < H };
  }
  const k = Math.max(W / w, H / h), sw = Math.min(w, Math.round(W / k)), sh = Math.min(h, Math.round(H / k));
  return { width: W, height: H, draw: { sx: Math.round((w - sw) / 2), sy: Math.round((h - sh) / 2), sw, sh, dx: 0, dy: 0, dw: W, dh: H }, pad: false };
}
