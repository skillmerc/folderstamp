// Pure sizes for where the photos go: the original size, a long edge that never enlarges, or an exact shape with crop
// (fill, cut the overflow from the middle) or pad (fit whole, fill the rest with a colour).

export const SIZE_PRESETS = Object.freeze([
  Object.freeze({ id: "long-3000", longEdge: 3000, folder: "3000 px" }),
  Object.freeze({ id: "long-2048", longEdge: 2048, folder: "2048 px" }),
  Object.freeze({ id: "long-1600", longEdge: 1600, folder: "1600 px" }),
  Object.freeze({ id: "long-1080", longEdge: 1080, folder: "1080 px" }),
  Object.freeze({ id: "square-2000", width: 2000, height: 2000, folder: "Square 2000" }),
  Object.freeze({ id: "square-1080", width: 1080, height: 1080, folder: "Square 1080" }),
  Object.freeze({ id: "portrait-1080", width: 1080, height: 1350, folder: "Portrait 1080x1350" }),
  Object.freeze({ id: "story-1080", width: 1080, height: 1920, folder: "Story 1080x1920" }),
]);
export const FITS = Object.freeze(["crop", "pad"]);
export function findPreset(id) { return SIZE_PRESETS.find((p) => p.id === id) || null; }

/** Width and height fitted inside a long edge. Never enlarges; 0 keeps the original. */
export function fitLongEdge(w, h, edge) {
  const long = Math.max(w, h), k = edge > 0 && long > edge ? edge / long : 1;
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

/** The picture area and how the photo is drawn into it: { width, height, draw: { sx, sy, sw, sh, dx, dy, dw, dh }, pad }. */
export function planSize(srcW, srcH, { preset = "", fit = "crop" } = {}) {
  const w = Math.max(1, Math.round(srcW)), h = Math.max(1, Math.round(srcH)), p = findPreset(preset);
  if (!p || p.longEdge) {
    const s = fitLongEdge(w, h, p ? p.longEdge : 0);
    return { width: s.width, height: s.height, draw: { sx: 0, sy: 0, sw: w, sh: h, dx: 0, dy: 0, dw: s.width, dh: s.height }, pad: false };
  }
  const W = p.width, H = p.height;
  if (fit === "pad") {
    const k = Math.min(W / w, H / h), dw = Math.round(w * k), dh = Math.round(h * k);
    return { width: W, height: H, draw: { sx: 0, sy: 0, sw: w, sh: h, dx: Math.round((W - dw) / 2), dy: Math.round((H - dh) / 2), dw, dh }, pad: dw < W || dh < H };
  }
  const k = Math.max(W / w, H / h), sw = Math.min(w, Math.round(W / k)), sh = Math.min(h, Math.round(H / k));
  return { width: W, height: H, draw: { sx: Math.round((w - sw) / 2), sy: Math.round((h - sh) / 2), sw, sh, dx: 0, dy: 0, dw: W, dh: H }, pad: false };
}
