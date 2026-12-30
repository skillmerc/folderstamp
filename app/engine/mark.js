// What a mark looks like and where it sits on a photo. Geometry is pure (test/mark.test.mjs); the drawing below it is
// shared by the wall, the big view and the saved file, so what you see is what is saved.
// Every length follows the photo: base = the square root of its area, so a mark reads the same on a portrait and a
// landscape shot, and on a phone photo and a 45-megapixel one.

import { TOLD, DAYS, TURNED } from "./told.js";

export const FONTS = Object.freeze([
  { id: "clean", family: "SK Geist", weight: 600, scale: 1, track: -0.01 },
  { id: "classic", family: "FS Classic", weight: 400, scale: 1.18, track: 0, boost: 1.16 },
  { id: "signature", family: "FS Signature", weight: 400, scale: 1.5, track: 0, boost: 1.9, stroke: 0.014 },
  { id: "poster", family: "FS Poster", weight: 400, scale: 1.16, track: 0.04, caps: true },
  { id: "round", family: "FS Round", weight: 500, scale: 1.02, track: 0 },
  { id: "typed", family: "SK Geist Mono", weight: 500, scale: 0.9, track: -0.02 },
  { id: "film", family: "FS Film", weight: 700, scale: 1, track: 0, caps: true, boost: 1.35, stroke: 0.025, gap: "   ", ink: "#ff9433", glow: "#ff4600" },
]);
// boost: how much larger a style is set to look as large as the plain one; stroke: a little extra ink for hairline scripts; gap: how wide a space is, in letters where one is a sliver;
// ink and glow: what an old camera's date shines in, and round it.
export const LOOKS = Object.freeze(["corner", "across", "repeat", "frame"]);
export const PLACES = Object.freeze(["tl", "tc", "tr", "ml", "mc", "mr", "bl", "bc", "br"]);
export const LIGHT = "#ffffff", DARK = "#121215";

export const DEFAULT_MARK = Object.freeze({
  text: "", font: "clean", look: "corner", color: "auto", place: "auto", camera: true, told: "", day: "",
  size: Object.freeze({ corner: 40, across: 56, repeat: 34, frame: 40 }),
  strength: Object.freeze({ corner: 92, across: 40, repeat: 34, frame: 100 }),
});

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pct = (v, d) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? clamp(Math.round(Number(v)), 0, 100) : d);
const mix = (a, b, t) => a + (b - a) * t;

/** Any object to a safe mark: known names only, numbers in range, text on one line. */
export function cleanMark(m) {
  const o = m && typeof m === "object" ? m : {}, D = DEFAULT_MARK;
  const p = o.place;
  const place = PLACES.includes(p) ? p : p && typeof p === "object" && /^[lcr]$/.test(p.ax) && /^[tmb]$/.test(p.ay) && Number.isFinite(p.dx) && Number.isFinite(p.dy)
    ? { ax: p.ax, ay: p.ay, dx: clamp(p.dx, -3, 3), dy: clamp(p.dy, -3, 3) } : "auto";
  return {
    text: String(o.text ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/^\s+/, "").slice(0, 80),
    font: FONTS.some((f) => f.id === o.font) ? o.font : D.font,
    look: LOOKS.includes(o.look) ? o.look : D.look,
    color: /^#[0-9a-f]{6}$/i.test(o.color ?? "") ? o.color.toLowerCase() : "auto",
    place, camera: o.camera !== false, told: TOLD.includes(o.told) ? o.told : "", day: DAYS.includes(o.day) ? o.day : "",
    size: Object.fromEntries(LOOKS.map((k) => [k, pct(o.size?.[k], D.size[k])])),
    strength: Object.fromEntries(LOOKS.map((k) => [k, Math.max(5, pct(o.strength?.[k], D.strength[k]))])),
  };
}

/** What changes with the way a day is written. As old cameras did it, their digits, their orange and their corner come along, and go again with it. */
export const dayLook = (mark, day) => (day === "film" ? { day, look: "corner", font: "film", color: fontOf("film").ink, place: "br" } : mark.font === "film" ? { day, font: "clean", color: "auto", place: "auto" } : { day });

/** Some styles look less large than their box: they are set larger to match. */
export const boostOf = (mark) => (FONTS.find((f) => f.id === mark.font) || FONTS[0]).boost || 1;

export const baseOf = (W, H) => Math.sqrt(Math.max(1, W) * Math.max(1, H));
export const marginOf = (W, H) => 0.034 * baseOf(W, H);

/** The size of one mark on a W x H photo. ratio = the mark's width / height; logo marks are sized by area, words by height. */
export function markSize(W, H, look, size, ratio, isLogo = false, boost = 1) {
  const base = baseOf(W, H), t = clamp(size, 0, 100) / 100, r = clamp(ratio || 1, 0.05, 60), m = marginOf(W, H);
  let w, h;
  if (look === "across") {
    const D = Math.hypot(W, H);
    w = D * mix(0.3, 0.92, t); h = w / r;
    const maxH = 0.34 * Math.min(W, H); if (h > maxH) { h = maxH; w = h * r; }
    return { w, h };
  }
  if (look === "repeat") {
    if (isLogo) { const side = base * mix(0.03, 0.16, t); w = Math.sqrt(side * side * r); h = w / r; } else { h = base * mix(0.012, 0.062, t) * boost; w = h * r; }
    const maxW = 0.8 * W; if (w > maxW) { w = maxW; h = w / r; }
    return { w, h };
  }
  if (isLogo) { const side = base * mix(0.05, 0.4, t); w = Math.sqrt(side * side * r); h = w / r; } else { h = base * mix(0.017, 0.083, t ** 1.25) * boost; w = h * r; }
  const maxW = W - 2 * m, maxH = H * 0.6, k = Math.min(1, maxW / w, maxH / h);
  return { w: w * k, h: h * k };
}

/** The centre of a w x h box at a named place, m from the edges. */
export function placeCentre(W, H, w, h, m, place) {
  const [ay, ax] = [place[0], place[1]];
  return { x: ax === "l" ? m + w / 2 : ax === "r" ? W - m - w / 2 : W / 2, y: ay === "t" ? m + h / 2 : ay === "b" ? H - m - h / 2 : H / 2 };
}

/** A spot a person dragged to, kept as "this far from that corner" so it means the same on every shape of photo. */
export function spotFrom(W, H, w, h, cx, cy) {
  const base = baseOf(W, H), third = (v, L, a, b, c) => (v < L / 3 ? a : v > (2 * L) / 3 ? c : b);
  const ax = third(cx, W, "l", "c", "r"), ay = third(cy, H, "t", "m", "b");
  const from = ax === "l" ? cx - w / 2 : ax === "r" ? W - (cx + w / 2) : cx - W / 2;
  const down = ay === "t" ? cy - h / 2 : ay === "b" ? H - (cy + h / 2) : cy - H / 2;
  return { ax, ay, dx: Math.round((from / base) * 1e4) / 1e4, dy: Math.round((down / base) * 1e4) / 1e4 };
}
export function spotCentre(W, H, w, h, s) {
  const base = baseOf(W, H), dx = s.dx * base, dy = s.dy * base;
  const x = s.ax === "l" ? dx + w / 2 : s.ax === "r" ? W - dx - w / 2 : W / 2 + dx;
  const y = s.ay === "t" ? dy + h / 2 : s.ay === "b" ? H - dy - h / 2 : H / 2 + dy;
  return { x: clamp(x, Math.min(w / 2, W / 2), Math.max(W - w / 2, W / 2)), y: clamp(y, Math.min(h / 2, H / 2), Math.max(H - h / 2, H / 2)) };
}

/** The frame look puts the photo on paper: a border all round and a strip under it for the name. */
export function frameBox(W, H, size) {
  const base = baseOf(W, H), b = Math.round(0.032 * base), strip = Math.round(base * mix(0.065, 0.16, clamp(size, 0, 100) / 100));
  return { x: b, y: b, W: W + 2 * b, H: H + b + strip, strip, b };
}

/** The boxes to draw for one photo: [{ x, y, w, h, angle }] with x, y the centre, in photo pixels. place: a name or a spot. */
export function layoutMark(W, H, mark, ratio, { isLogo = false, place = "br" } = {}) {
  const look = mark.look, size = mark.size[look], boost = isLogo ? 1 : boostOf(mark);
  if (look === "frame") {
    const f = frameBox(W, H, size), h0 = isLogo ? f.strip * 0.56 : Math.min(f.strip * 0.8, f.strip * 0.34 * boost), wMax = W * (mark.camera ? 0.46 : 0.9), k = Math.min(1, wMax / (h0 * ratio));
    const h = h0 * k, w = h * ratio;
    return [{ x: mark.camera ? f.b + w / 2 : f.W / 2, y: f.b + H + f.strip / 2, w, h, angle: 0 }];
  }
  const { w, h } = markSize(W, H, look, size, ratio, isLogo, boost);
  if (look === "across") return [{ x: W / 2, y: H / 2, w, h, angle: -Math.atan2(H, W) }];
  if (look === "repeat") {
    const angle = -Math.PI / 6, px = w + Math.max(2.6 * h, 0.09 * baseOf(W, H)), py = Math.max(h * (isLogo ? 2 : 4.4 / boost), 0.1 * baseOf(W, H));
    const R = Math.hypot(W, H) / 2, cos = Math.cos(angle), sin = Math.sin(angle), out = [];
    const rows = Math.ceil(R / py) + 1, cols = Math.ceil(R / px) + 1, reach = Math.hypot(w, h) / 2;
    for (let j = -rows; j <= rows; j++) for (let i = -cols; i <= cols; i++) {
      const u = (i + (j & 1 ? 0.5 : 0)) * px, v = j * py, x = W / 2 + u * cos - v * sin, y = H / 2 + u * sin + v * cos;
      if (x > -reach && x < W + reach && y > -reach && y < H + reach) out.push({ x, y, w, h, angle });
    }
    return out;
  }
  const c = typeof place === "object" ? spotCentre(W, H, w, h, place) : placeCentre(W, H, w, h, marginOf(W, H), place);
  return [{ x: c.x, y: c.y, w, h, angle: 0 }];
}

/** The finished picture's shape for a photo of W x H (only the frame look changes it). */
export function finishedSize(W, H, mark) {
  if (mark.look !== "frame") return { W, H, x: 0, y: 0 };
  const f = frameBox(W, H, mark.size.frame);
  return { W: f.W, H: f.H, x: f.x, y: f.y, strip: f.strip, b: f.b };
}

// ---- drawing ----
const fontOf = (id) => FONTS.find((f) => f.id === id) || FONTS[0];
export const fontCss = (id, px) => { const f = fontOf(id); return `${f.weight} ${px}px "${f.family}",${f.glow ? ' "SK Geist",' : ""} system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif`; };
const words = (mark) => { const s = mark.text.trim(), f = fontOf(mark.font), x = f.caps ? s.toLocaleUpperCase() : s; return f.gap ? x.replace(/ /g, f.gap) : x; };
const isLight = (hex) => { const n = parseInt(hex.slice(1), 16); return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) > 140; };

/** Is there anything to stamp? */
export const hasMark = (mark, logo) => !!(mark.text.trim() || logo || mark.told);

/** The words at a given height, or null: { width, up, down, px } (up and down are fixed per font: typing never makes the mark jump). */
function measure(ctx, mark, height) {
  const s = words(mark); if (!s) return null;
  const f = fontOf(mark.font), px = height * f.scale;
  ctx.font = fontCss(mark.font, px);
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${(f.track * px).toFixed(2)}px`;
  if ("textRendering" in ctx) ctx.textRendering = "geometricPrecision"; if ("fontKerning" in ctx) ctx.fontKerning = "normal"; // letters land where they were measured, at any size
  const ref = ctx.measureText(f.caps ? "HX" : "Hdgpy"), m = ctx.measureText(s);
  const up = ref.actualBoundingBoxAscent, down = f.caps ? 0 : ref.actualBoundingBoxDescent;
  return { s, px, up, down, left: m.actualBoundingBoxLeft, width: Math.max(1, m.actualBoundingBoxLeft + m.actualBoundingBoxRight, TURNED.test(s) ? m.width : 0) }; // Firefox boxes only the widest piece of a mixed line
}

/** width / height of the whole mark: words, a logo, or a logo with the words beside it. */
export function markRatio(ctx, mark, logo) {
  const t = measure(ctx, mark, 100), tr = t ? t.width / (t.up + t.down) : 0;
  if (!logo) return tr || 1;
  const lr = logo.width / logo.height;
  return t ? (lr * 1.9 + 0.5 + tr) / 1.9 : lr;
}

/**
 * One finished mark as a picture. tone: "light", "dark" or "#rrggbb". Returns { img, w, h, pad } in pixels: the mark's
 * own box is w x h, with pad on every side for its soft shadow. make(w, h) gives a canvas.
 */
export function rasterMark(make, mark, logo, tone, width, { shadow = true } = {}) {
  const probe = make(8, 8).getContext("2d"), ratio = markRatio(probe, mark, logo);
  const w = Math.max(4, Math.min(4096, Math.round(width))), tall = w / ratio, h = Math.max(2, Math.round(tall)), pad = Math.ceil(Math.min(h * 0.45, w * 0.2, 96)) + 2; // drawn at the exact height: rounded, a long line lost its end
  const c = make(w + 2 * pad, h + 2 * pad), ctx = c.getContext("2d");
  const ink = tone === "light" ? LIGHT : tone === "dark" ? DARK : tone, light = tone === "light" || (tone !== "dark" && isLight(ink));
  ctx.imageSmoothingQuality = "high";
  const t0 = measure(ctx, mark, 100), th = logo ? tall / 1.9 : tall;
  const drawInk = () => {
    let x = pad;
    if (logo) {
      const lh = tall, lw = logo.width / logo.height * lh, top = pad + (h - lh) / 2;
      if (logo.tint) { // a one-colour logo takes the ink that reads on this photo
        const k = make(Math.max(1, Math.ceil(lw)), Math.max(1, Math.ceil(lh))), kx = k.getContext("2d");
        kx.imageSmoothingQuality = "high"; kx.drawImage(logo.img, 0, 0, k.width, k.height); kx.globalCompositeOperation = "source-in"; kx.fillStyle = ink; kx.fillRect(0, 0, k.width, k.height);
        ctx.drawImage(k, x, top, lw, lh);
      } else ctx.drawImage(logo.img, x, top, lw, lh);
      x += lw + 0.5 * th;
    }
    if (t0) {
      const own = TURNED.test(t0.s) && make(c.width, c.height), to = own ? own.getContext("2d") : ctx; // Firefox cuts a line that changes direction when it has a shadow: drawn without one, then laid down with it
      const t = measure(to, mark, (th * 100) / (t0.up + t0.down));
      to.fillStyle = ink; to.textBaseline = "alphabetic";
      const f = fontOf(mark.font), y = pad + (h - th) / 2 + t.up; if (f.stroke) { to.lineWidth = t.px * f.stroke; to.lineJoin = "round"; to.strokeStyle = ink; to.strokeText(t.s, x + t.left, y); to.shadowColor = "transparent"; }
      to.fillText(t.s, x + t.left, y); if (own) ctx.drawImage(own, 0, 0);
    }
  };
  if (shadow) {
    ctx.shadowColor = light ? "rgba(0,0,0,0.42)" : "rgba(255,255,255,0.5)"; ctx.shadowBlur = Math.min(pad * 0.8, (logo ? th * 0.5 : h) * 0.2); ctx.shadowOffsetY = light ? Math.max(0.5, h * 0.015) : 0;
  }
  drawInk(); const lit = t0 && fontOf(mark.font);
  if (shadow && lit?.glow) { ctx.shadowColor = ink === lit.ink ? lit.glow : ink; ctx.shadowBlur = Math.min(pad * 0.9, h * 0.5); ctx.shadowOffsetY = 0; drawInk(); }
  return { img: c, w, h, pad };
}

/** Draw boxes from layoutMark with a picture from rasterMark. k scales photo pixels to canvas pixels. */
export function drawMark(ctx, boxes, pic, strength, k = 1, clip = null) {
  ctx.save(); if (clip) { ctx.beginPath(); ctx.rect(clip.x * k, clip.y * k, clip.W * k, clip.H * k); ctx.clip(); } ctx.globalAlpha = clamp(strength, 0, 100) / 100; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  for (const b of boxes) {
    const s = (b.w * k) / pic.w, p = pic.pad * s, w = b.w * k + 2 * p, h = pic.h * s + 2 * p;
    if (b.angle) { ctx.save(); ctx.translate(b.x * k, b.y * k); ctx.rotate(b.angle); ctx.drawImage(pic.img, -w / 2, -h / 2, w, h); ctx.restore(); } else ctx.drawImage(pic.img, b.x * k - w / 2, b.y * k - h / 2, w, h);
  }
  ctx.restore();
}
