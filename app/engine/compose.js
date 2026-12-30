// One photo, one mark, one size: everything needed to draw the finished picture, in finished pixels. The wall and the
// big view draw it scaled down, the save draws it at full size, so the three can never disagree. Pure (test/compose.test.mjs).
import { planSize } from "./sizes.js";
import { layoutMark, finishedSize, markSize, placeCentre, marginOf, boostOf, LIGHT, DARK } from "./mark.js";
import { makeMap, calmSpot, inkAt } from "./calm.js";
import { cameraLine } from "./head.js";

export const DEFAULT_OUT = Object.freeze({ preset: "", fit: "crop", pad: "#ffffff", type: "same", quality: 92, names: "", extra: Object.freeze([]), owner: true });
const AUTO = ["br", "bl", "bc", "tr", "tl"], ROOMS = [7, 12, 20, 34];
const bright = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; };

/**
 * photo: { w, h, lum?, lw?, lh?, map?, spot?, camera? }. mark: cleanMark(...). out: { preset, fit, pad }.
 * m: { ratio (the mark's width / height, 0 when there is no mark), isLogo, infoRatio(text) }.
 */
export function compose(photo, mark, out, m) {
  const p = planSize(photo.w, photo.h, out), W = p.width, H = p.height, f = finishedSize(W, H, mark), d = p.draw;
  const any = m.ratio > 0, frame = mark.look === "frame", map = photo.map || (photo.lum ? (photo.map = makeMap(photo.lum, photo.lw, photo.lh)) : null);
  // Where the mark is laid out. It belongs to the photo, never to the paper round it: cut the paper away and the name is still there.
  const a = p.pad && !frame ? { x: d.dx, y: d.dy, W: d.dw, H: d.dh } : { x: 0, y: 0, W, H };
  // A box in the finished picture as shares of the photo it came from (the brightness map is of the whole photo).
  const back = (b) => ({ x: (d.sx + ((b.x - d.dx) / d.dw) * d.sw) / photo.w, y: (d.sy + ((b.y - d.dy) / d.dh) * d.sh) / photo.h, w: ((b.w / d.dw) * d.sw) / photo.w, h: ((b.h / d.dh) * d.sh) / photo.h });
  let place = photo.spot || mark.place, ink = null, auto = false;
  if (mark.look === "corner" && place === "auto") {
    auto = true;
    if (map && any) { // looked for with a little room to spare, in steps, so a mark never jumps between corners while a name is typed
      const room = m.isLogo ? m.ratio : ROOMS.find((r) => r >= m.ratio) || m.ratio, { w, h } = markSize(a.W, a.H, "corner", mark.size.corner, room, m.isLogo, m.isLogo ? 1 : boostOf(mark)), g = marginOf(a.W, a.H);
      const s = calmSpot(map, Object.fromEntries(AUTO.map((k) => { const c = placeCentre(a.W, a.H, w, h, g, k); return [k, back({ x: a.x + c.x, y: a.y + c.y, w, h })]; })));
      place = s.place; ink = s.ink;
    } else place = "br";
  }
  const text = frame && mark.camera ? cameraLine(photo.camera) : "", boxes = any ? layoutMark(a.W, a.H, { ...mark, camera: !!text }, m.ratio, { isLogo: m.isLogo, place }).map((b) => ({ ...b, x: a.x + b.x, y: a.y + b.y })) : [];
  let tone = mark.color, ground = p.pad ? out.pad : null;
  if (frame) { const lightInk = mark.color !== "auto" && bright(mark.color) > 0.6; ground = lightInk ? DARK : LIGHT; if (tone === "auto") tone = "dark"; }
  else if (tone === "auto") tone = ink || (map ? inkAt(map, mark.look === "corner" && boxes[0] ? back(boxes[0]) : null) : "light");
  let info = null;
  if (text) { const h = f.strip * 0.24, w = Math.min(h * m.infoRatio(text), W * (any ? 0.5 : 0.96)), hh = w / m.infoRatio(text); info = { text, light: ground === DARK, box: { x: any ? f.x + W - w / 2 : f.W / 2, y: f.y + H + f.strip / 2, w, h: hh, angle: 0 } }; }
  return { W: f.W, H: f.H, srcW: photo.w, srcH: photo.h, draw: { ...d, dx: d.dx + f.x, dy: d.dy + f.y }, boxes, tone, strength: mark.strength[mark.look], ground, info, place, auto, area: { ...a, x: f.x + a.x, y: f.y + a.y }, clip: p.pad && !frame ? a : null };
}

/** Nothing on it, nothing around it, the same size: the picture itself can be copied instead of being saved again. q: compose()'s answer. */
export const untouched = (photo, q) => !q.boxes.length && !q.info && !q.ground && q.W === photo.w && q.H === photo.h && q.draw.sw === photo.w && q.draw.sh === photo.h;

/** The file type a photo is saved as: its own when it can be written, else JPG. */
export function typeFor(name, type, want) {
  if (want === "jpg") return ["image/jpeg", "jpg"]; if (want === "png") return ["image/png", "png"]; if (want === "webp") return ["image/webp", "webp"];
  if (/\.png$/i.test(name) || type === "image/png") return ["image/png", "png"];
  if (/\.webp$/i.test(name) || type === "image/webp") return ["image/webp", "webp"];
  return ["image/jpeg", "jpg"];
}
