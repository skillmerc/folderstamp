// The heavy lifting, one photo at a time: open it, make its thumbnail, or draw and save the finished picture. Runs in
// background workers (worker.js) so the page never stutters, and in the page itself where workers are not available.
import { drawMark } from "./mark.js";
import { stripMetadata, cleanCopy } from "./metadata.js";
import { crc32 } from "./zip.js";
import { HEAD_BYTES, readHead, neverEnds } from "./head.js";
import { writeOwner } from "./owner.js";
import { isHeicName, parseHeic, canDecode, decodeHeic } from "./heic.js";

export const THUMB_EDGE = 720, MAP_EDGE = 96;
// Drawn by the processor, not the graphics chip: every picture here is read straight back to be saved, and with three large
// photos at once that is 2 to 7 times faster (Chrome and Firefox, measured 29 Dec 2026).
const SOFT = { willReadFrequently: true };
export const make = (w, h) => { if (typeof OffscreenCanvas === "function") return new OffscreenCanvas(w, h); const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
export async function toBlob(c, type, quality) { return c.convertToBlob ? c.convertToBlob({ type, quality }) : new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("encode"))), type, quality)); }

/**
 * Open a photo upright: an ImageBitmap, or a canvas for HEIC in browsers that need the help. width asks the browser for a
 * smaller copy straight away, which takes a fraction of the time and memory (Safari: a third of the memory, seven times
 * faster); shape is the photo's height / width, and a copy that comes back in another shape is not trusted. thumb takes
 * the preview inside a HEIC when there is one. That canvas says in .whole how large the photo itself is: a preview is never
 * the photo, and it is only used when the photo can be opened too.
 */
export async function openPhoto(file, { thumb = false, width = 0, shape = 0 } = {}) {
  try {
    if (width && shape) { const b = await createImageBitmap(file, { imageOrientation: "from-image", resizeWidth: width, resizeQuality: "high" }); if (Math.abs(b.height - b.width * shape) <= 1.5) return b; b.close(); }
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (e) {
    const bytes = new Uint8Array(await file.arrayBuffer()), x = parseHeic(bytes); if (!x) throw isHeicName(file.name || "", file.type) ? new Error("heic") : e; // a HEIC renamed to .jpg opens too
    const t = thumb && x.thumb, quick = t && Math.max(t.w, t.h) >= 300 && Math.abs((t.w * x.h) / (t.h * x.w) - 1) < 0.01 && (await canDecode(x)) && (await canDecode(t));
    const c = await decodeHeic(bytes, quick ? t : x, make); c.whole = x.turn & 1 ? { w: x.h, h: x.w } : { w: x.w, h: x.h }; return c;
  }
}

/** Give the memory back now, not when the browser gets round to it. */
const free = (x) => { if (x.close) x.close(); else x.width = x.height = 0; };

/** Draw src into a w x h canvas, halving first when it shrinks a lot, so fine detail stays clean. */
function shrink(src, sx, sy, sw, sh, w, h) {
  let cur = src, x = sx, y = sy, cw = sw, ch = sh;
  while (cw > 2.2 * w && ch > 2.2 * h) { const c = make(Math.round(cw / 2), Math.round(ch / 2)), k = c.getContext("2d", SOFT); k.imageSmoothingQuality = "high"; k.drawImage(cur, x, y, cw, ch, 0, 0, c.width, c.height); if (cur !== src) free(cur); cur = c; x = y = 0; cw = c.width; ch = c.height; }
  return { cur, x, y, cw, ch };
}

/** Half a photo: the file never ends and the rest is one flat colour. Chrome refuses it by itself; Safari and Firefox fill in grey. */
async function halfThere(file, x, w, h) {
  const tail = new Uint8Array(await file.slice(-4096).arrayBuffer()); for (let i = tail.length - 1; i > 0; i--) if (tail[i] === 0xd9 && tail[i - 1] === 0xff) return false;
  if (!neverEnds(new Uint8Array(await file.arrayBuffer()))) return false; const d = x.getImageData(0, h - 1, w, 1).data;
  for (let i = 4; i < d.length; i++) if (i % 4 < 3 && Math.abs(d[i] - d[i % 4]) > 6) return false; return true;
}

/** First look at a photo: { w, h, thumb (a JPEG blob), lum (brightness bytes), lw, lh }. w, h: what its header said, if it did. */
export async function look({ file, w = 0, h = 0 }) {
  const heic = isHeicName(file.name || "", file.type), long = Math.max(w, h), small = !heic && long > 1.5 * THUMB_EDGE;
  const src = await openPhoto(file, small ? { width: Math.max(1, Math.round((w * THUMB_EDGE) / long)), shape: h / w } : { thumb: true }), sw = src.width, sh = src.height;
  const full = src.whole || (small && Math.abs(sh - (sw * h) / w) <= 1.5 ? { w, h } : { w: sw, h: sh });
  const k = Math.min(1, THUMB_EDGE / Math.max(sw, sh)), tw = Math.max(1, Math.round(sw * k)), th = Math.max(1, Math.round(sh * k)), c = make(tw, th), x = c.getContext("2d", SOFT);
  const s = shrink(src, 0, 0, sw, sh, tw, th); x.fillStyle = "#fff"; x.fillRect(0, 0, tw, th); x.imageSmoothingQuality = "high"; x.drawImage(s.cur, s.x, s.y, s.cw, s.ch, 0, 0, tw, th); if (s.cur !== src) free(s.cur); free(src);
  if (!heic && (await halfThere(file, x, tw, th))) { free(c); throw new Error("cut short"); }
  const mk = Math.min(1, MAP_EDGE / Math.max(tw, th)), lw = Math.max(1, Math.round(tw * mk)), lh = Math.max(1, Math.round(th * mk)), m = make(lw, lh), mx = m.getContext("2d", SOFT);
  mx.imageSmoothingQuality = "high"; mx.drawImage(c, 0, 0, lw, lh);
  const d = mx.getImageData(0, 0, lw, lh).data, lum = new Uint8Array(lw * lh); for (let i = 0; i < lum.length; i++) lum[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
  const thumb = await toBlob(c, "image/jpeg", 0.84); free(c); free(m); return { w: full.w, h: full.h, thumb, lum, lw, lh };
}

/** The finished picture. job: see compose() in engine/compose.js, plus { file, pic, info, type, quality, owner, maxArea, asIs (nothing to draw: copy it untouched) }. */
export async function finish(job) {
  if (job.asIs) { const b = cleanCopy(new Uint8Array(await job.file.arrayBuffer()), job.type); if (b) return { bytes: b, type: job.type, crc: crc32(b), cut: false }; }
  const cut = Math.min(1, Math.sqrt((job.maxArea || Infinity) / (job.W * job.H))), W = Math.max(1, Math.round(job.W * cut)), H = Math.max(1, Math.round(job.H * cut)), d = job.draw;
  const far = 2 * Math.max((d.dw * cut) / d.sw, (d.dh * cut) / d.sh); // shrinks a lot: ask for twice the size it needs, then shrink that
  const src = await openPhoto(job.file, far < 0.9 && !isHeicName(job.file.name || "", job.file.type) ? { width: Math.ceil(job.srcW * far), shape: job.srcH / job.srcW } : {});
  const kx = src.width / job.srcW, ky = src.height / job.srcH; // a file may open at another size than its header said
  if (kx > 1.02) throw new Error("size"); // planned for a smaller photo than this one is: no file is better than a small one that looks like the real thing
  const c = make(W, H), x = c.getContext("2d", SOFT);
  if (job.ground || job.type === "image/jpeg") { x.fillStyle = job.ground || "#ffffff"; x.fillRect(0, 0, W, H); }
  const s = shrink(src, d.sx * kx, d.sy * ky, d.sw * kx, d.sh * ky, d.dw * cut, d.dh * cut);
  x.imageSmoothingQuality = "high"; x.drawImage(s.cur, s.x, s.y, s.cw, s.ch, d.dx * cut, d.dy * cut, d.dw * cut, d.dh * cut); if (s.cur !== src) free(s.cur); free(src);
  if (job.pic && job.boxes.length) drawMark(x, job.boxes, job.pic, job.strength, cut, job.clip);
  if (job.info) drawMark(x, [job.info.box], job.info.pic, 100, cut);
  const blob = await toBlob(c, job.type, job.quality); free(c);
  let bytes = stripMetadata(new Uint8Array(await blob.arrayBuffer())); if (job.owner) bytes = writeOwner(bytes, job.owner);
  return { bytes, type: blob.type, crc: crc32(bytes), cut: cut < 1 };
}

/** The first bytes of a file: its shape and the camera's own thumbnail. HEIC is read too. */
export async function headOf(file) {
  const heic = isHeicName(file.name || "", file.type), b = new Uint8Array(await file.slice(0, heic ? HEAD_BYTES * 4 : HEAD_BYTES).arrayBuffer());
  if (!heic) return readHead(b) || (file.size > b.length && /\.(jpe?g|jfif)$/i.test(file.name || "") ? readHead(new Uint8Array(await file.arrayBuffer())) : null); // long notes stand in front of the picture
  let x = parseHeic(b); if (!x?.date && file.size > b.length) x = parseHeic(new Uint8Array(await file.arrayBuffer())) || x; // Samsung keeps what a photo says about itself behind the picture
  return x ? { kind: "heic", w: x.turn & 1 ? x.h : x.w, h: x.turn & 1 ? x.w : x.h, orientation: 1, thumb: null, camera: x.camera, gps: x.gps, geo: x.geo, date: x.date } : null;
}
