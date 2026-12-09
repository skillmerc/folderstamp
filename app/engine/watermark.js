import { placeBox } from "./place.js";

// Pure layout of a text or logo watermark: where each copy of the mark goes on an image of a given size. No DOM: the screen
// draws what this returns, and the tests check it with plain numbers. Sizes are relative to the image's short edge,
// so the same settings look the same on a 640 px phone photo and a 6000 px camera file.

export const POSITIONS = Object.freeze(["tl", "tc", "tr", "ml", "mc", "mr", "bl", "bc", "br"]);

export const DEFAULT_MARK = Object.freeze({
  text: "",
  size: 5, // font size as a percent of the image's short edge (1 to 30)
  color: "#ffffff",
  opacity: 0.6, // 0.05 to 1
  position: "br",
  margin: 3, // gap from the edge as a percent of the short edge (0 to 20)
  tile: false, // Pro: repeat the mark across the whole photo
  kind: "text", // "text" or "logo" (both Free)
  logoSize: 18, // logo width as a percent of the photo's width (2 to 60)
  exact: false, // Pro: exact placement, the gaps below instead of margin
  offsetX: 4, // exact: gap from the anchor side in percent of the photo's width (0 to 45)
  offsetY: 4, // exact: gap from the anchor side in percent of the photo's height (0 to 45)
});

const clamp = (n, lo, hi, d) => { const v = Number(n); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };

/** Settings cleaned to safe values: a bad field falls back to its default, never throws. */
export function normaliseMark(m = {}) {
  const d = DEFAULT_MARK;
  return {
    text: String(m.text ?? d.text).replace(/\s+/g, " ").trim().slice(0, 120),
    size: clamp(m.size, 1, 30, d.size),
    color: /^#[0-9a-f]{6}$/i.test(m.color ?? "") ? m.color.toLowerCase() : d.color,
    opacity: clamp(m.opacity, 0.05, 1, d.opacity),
    position: POSITIONS.includes(m.position) ? m.position : d.position,
    margin: clamp(m.margin, 0, 20, d.margin),
    tile: !!m.tile,
    kind: m.kind === "logo" ? "logo" : "text",
    logoSize: clamp(m.logoSize, 2, 60, d.logoSize),
    exact: !!m.exact,
    offsetX: clamp(m.offsetX, 0, 45, d.offsetX),
    offsetY: clamp(m.offsetY, 0, 45, d.offsetY),
  };
}

/** "#rrggbb" plus opacity to an rgba() string for the canvas. */
export function rgba(hex, opacity) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.round(opacity * 1000) / 1000})`;
}

/**
 * The soft edge under a text mark, so one mark reads on light and dark photos alike (task 3011): a blurred shadow of
 * the letters (no outline is drawn), dark for a light mark and light for a dark one, at three quarters of the mark's
 * opacity, blurred by an eighth of the text size. A white mark on a dark photo looks as before.
 * { color: the shadow colour, alpha: its real strength (opacity x share), width: the blur in px }.
 */
export const EDGE_SHARE = 3 / 4, EDGE_WIDTH = 1 / 8;
export function markEdge(fontPx, color = DEFAULT_MARK.color, opacity = DEFAULT_MARK.opacity) {
  const n = parseInt(String(color).slice(1), 16) || 0;
  const light = 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) >= 128;
  const alpha = Math.round(opacity * EDGE_SHARE * 1000) / 1000;
  const edge = rgba(light ? "#000000" : "#ffffff", EDGE_SHARE); // black under a light mark, white under a dark one (the canvas scales a shadow by the text's opacity)
  return { color: edge, alpha, width: Math.max(1, Math.round(fontPx * EDGE_WIDTH * 10) / 10) };
}

/** Most copies a repeated mark may draw on one photo; past this the grid spreads out so a tiny mark on a huge photo stays fast. */
export const MAX_TILES = 1500;

/** The slant of a repeated mark: 30 degrees, rising to the right. */
export const TILE_ANGLE = -Math.PI / 6;

/**
 * Centres for a repeated mark, laid out in the slanted frame so copies never touch: along is the step in the text's own
 * direction (mark width plus a gap), across the step between slanted rows (more than the mark's height), and every other
 * row shifts by half a step. The grid is then turned by angle about the photo's centre and covers the whole photo with
 * one step of margin, so no corner is left bare. Copies whose centre is more than a step outside the photo are dropped.
 */
export function tileGrid(width, height, along, across, angle = TILE_ANGLE) {
  const reach = Math.hypot(width, height) / 2;
  const rows = (k) => (2 * (Math.ceil(reach / (across * k)) + 1) + 1) * (2 * (Math.ceil(reach / (along * k)) + 2) + 1);
  let k = 1; // the loop below makes at most rows(k) copies; spread the grid until that is under the cap
  if (rows(1) > MAX_TILES) { k = Math.sqrt(rows(1) / MAX_TILES); while (rows(k) > MAX_TILES) k *= 1.05; }
  along *= k; across *= k;
  const cx = width / 2, cy = height / 2, cos = Math.cos(angle), sin = Math.sin(angle);
  const pad = Math.max(along, across), items = [];
  const nj = Math.ceil(reach / across) + 1, ni = Math.ceil(reach / along) + 2;
  for (let j = -nj; j <= nj; j++) {
    const shift = Math.abs(j) % 2 ? along / 2 : 0;
    for (let i = -ni; i <= ni; i++) {
      const u = i * along + shift, v = j * across; // position in the slanted frame
      const x = cx + u * cos - v * sin, y = cy + u * sin + v * cos;
      if (x < -pad || x > width + pad || y < -pad || y > height + pad) continue;
      items.push({ x: Math.round(x), y: Math.round(y) });
    }
  }
  return items;
}

/** A width guess for when no canvas is at hand (tests, workers without fonts): average glyph is ~0.56 of the size. */
export const roughMeasure = (text, fontPx) => text.length * fontPx * 0.56;

/**
 * Where to draw the mark on a width x height image.
 * Returns { text, fontPx, fill, edge, angle, textW, items: [{ x, y }] } with x, y the centre of each copy, or null when there is no text.
 * measure(text, fontPx) gives the text width in pixels (the screen passes the canvas's measureText).
 */
export function layoutMark(width, height, mark, measure = roughMeasure, nudge = null) {
  const m = normaliseMark(mark);
  if (!m.text || !(width > 0) || !(height > 0)) return null;
  const short = Math.min(width, height);
  let fontPx = Math.max(8, Math.round((short * m.size) / 100));
  let textW = measure(m.text, fontPx);
  const maxW = width * 0.9; // a long mark shrinks to fit rather than run off the photo
  if (textW > maxW) { fontPx = Math.max(8, Math.floor((fontPx * maxW) / textW)); textW = measure(m.text, fontPx); }
  const fill = rgba(m.color, m.opacity);
  if (m.tile) {
    // Steps are in the slanted frame: textW + 3 font sizes along the text, 4 font sizes between rows (text is ~1.2 tall).
    const items = tileGrid(width, height, textW + fontPx * 3, fontPx * 4);
    return { text: m.text, fontPx, fill, edge: markEdge(fontPx, m.color, m.opacity), angle: TILE_ANGLE, textW, items };
  }
  const at = placeBox(width, height, textW, fontPx, m, nudge);
  return { text: m.text, fontPx, fill, edge: markEdge(fontPx, m.color, m.opacity), angle: 0, textW, items: [at] };
}

/**
 * Where to draw a logo of logo.width x logo.height on a width x height photo, with the same position, exact placement,
 * nudge and tile rules as the text. Returns { w, h, alpha, angle, items: [{ x, y }] } (x, y = centre of each copy),
 * or null when there is no logo. The logo is never stretched and never taller than 90 percent of the photo.
 */
export function layoutLogo(width, height, logo, mark, nudge = null) {
  const m = normaliseMark(mark);
  if (!(logo?.width > 0) || !(logo?.height > 0) || !(width > 0) || !(height > 0)) return null;
  let w = (width * m.logoSize) / 100, h = (w * logo.height) / logo.width;
  if (h > height * 0.9) { h = height * 0.9; w = (h * logo.width) / logo.height; }
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  if (m.tile) {
    // Same slanted grid as the text: the logo's width plus 80 percent along, 2.2 logo heights between rows.
    const items = tileGrid(width, height, w * 1.8, h * 2.2);
    return { w, h, alpha: m.opacity, angle: TILE_ANGLE, items };
  }
  return { w, h, alpha: m.opacity, angle: 0, items: [placeBox(width, height, w, h, m, nudge)] };
}
