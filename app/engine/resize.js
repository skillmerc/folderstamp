// Pure size maths: fit an image to a long edge. Never enlarges: a 900 px photo asked for 2000 stays 900.

export const LONG_EDGES = Object.freeze([0, 3840, 2560, 2048, 1600, 1200, 1080, 800]); // 0 = keep the original size

export function fitLongEdge(width, height, longEdge) {
  const w = Math.max(1, Math.round(width)), h = Math.max(1, Math.round(height));
  const target = Math.round(Number(longEdge) || 0);
  const long = Math.max(w, h);
  if (target <= 0 || target >= long) return { width: w, height: h, scaled: false };
  const k = target / long;
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)), scaled: true };
}
