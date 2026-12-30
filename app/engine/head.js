// What a photo says about itself in its first bytes, read without opening the picture: its shape, which way up it is,
// the thumbnail the camera left inside, the camera settings, where and when it was taken. So 500 photos can be laid out at
// once, in the right shapes, before any of them has been decoded. Pure (test/head.test.mjs).

export const HEAD_BYTES = 262144;
const ascii = (b, o, n) => { let s = ""; for (let i = 0; i < n && o + i < b.length; i++) s += String.fromCharCode(b[o + i]); return s; };

/** Read a TIFF block (the inside of EXIF). Returns { orientation, thumb: [from, to] or null, camera, gps, geo: [lat, lon] or null, date }. Never throws. */
export function readTiff(b, at, end) {
  const out = { orientation: 1, thumb: null, camera: {}, gps: false, geo: null, date: "" };
  try {
    const le = b[at] === 0x49, v = new DataView(b.buffer, b.byteOffset + at, end - at);
    const u16 = (o) => v.getUint16(o, le), u32 = (o) => v.getUint32(o, le);
    const dir = (o) => { const n = u16(o), m = new Map(); for (let i = 0; i < n; i++) { const e = o + 2 + i * 12; m.set(u16(e), { type: u16(e + 2), count: u32(e + 4), at: e + 8 }); } return { m, next: u32(o + 2 + n * 12) }; };
    const num = (e) => { if (!e) return null; if (e.type === 3) return u16(e.at); if (e.type === 4) return u32(e.at); if (e.type === 5) { const o = u32(e.at), d = u32(o + 4); return d ? u32(o) / d : null; } return null; };
    const str = (e) => (e && e.type === 2 ? ascii(b, at + (e.count > 4 ? u32(e.at) : e.at), Math.min(e.count, 64)).replace(/\0.*$/s, "").trim() : "");
    const main = dir(u32(4));
    out.orientation = num(main.m.get(0x0112)) || 1;
    const c = out.camera; c.make = str(main.m.get(0x010f)); c.model = str(main.m.get(0x0110));
    const ex = main.m.get(0x8769);
    if (ex) { const e = dir(u32(ex.at)).m; c.shutter = num(e.get(0x829a)); c.f = num(e.get(0x829d)); c.iso = num(e.get(0x8827)); c.focal = num(e.get(0xa405)) || num(e.get(0x920a)); out.date = str(e.get(0x9003)); }
    const gp = main.m.get(0x8825); if (gp) { const g = dir(u32(gp.at)).m;
      const deg = (e, r, minus) => { const o = u32(e.at), q = (i) => u32(o + i * 8) / (u32(o + i * 8 + 4) || 1), x = q(0) + q(1) / 60 + q(2) / 3600; return r && b[at + r.at] === minus ? -x : x; };
      try { const lat = deg(g.get(2), g.get(1), 0x53), lon = deg(g.get(4), g.get(3), 0x57); if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon)) { out.gps = true; if ([[1, "NS"], [3, "EW"]].every(([k, two]) => g.get(k) && two.includes(String.fromCharCode(b[at + g.get(k).at])))) out.geo = [lat, lon]; } } catch { /* no place that can be read */ } }
    if (main.next) { const t = dir(main.next).m, o = num(t.get(0x0201)), n = num(t.get(0x0202)); if (o && n && at + o + n <= end && b[at + o] === 0xff && b[at + o + 1] === 0xd8) out.thumb = [at + o, at + o + n]; }
  } catch { /* a broken block: what was read stands */ }
  return out;
}

/** { kind, w, h, orientation, thumb, camera }: w and h are the upright shape. null when the bytes are not a known photo. */
export function readHead(b) {
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let p = 2, info = { orientation: 1, thumb: null, camera: {} };
    while (p + 9 < b.length && b[p] === 0xff) {
      const k = b[p + 1]; if (k === 0xff) { p++; continue; }
      const len = (b[p + 2] << 8) | b[p + 3];
      if (k === 0xe1 && ascii(b, p + 4, 4) === "Exif") info = readTiff(b, p + 10, Math.min(b.length, p + 2 + len));
      if (k >= 0xc0 && k <= 0xcf && k !== 0xc4 && k !== 0xc8 && k !== 0xcc) {
        const h = (b[p + 5] << 8) | b[p + 6], w = (b[p + 7] << 8) | b[p + 8], turn = info.orientation > 4;
        return w && h ? { kind: "jpeg", w: turn ? h : w, h: turn ? w : h, ...info } : null;
      }
      if (k === 0xda) return null;
      p += 2 + len;
    }
    return null;
  }
  const plain = { orientation: 1, thumb: null, camera: {} }, v = new DataView(b.buffer, b.byteOffset, b.length);
  if (b.length > 24 && b[0] === 0x89 && ascii(b, 1, 3) === "PNG") {
    let said = {}; for (let p = 8; p + 12 < b.length;) { const n = v.getUint32(p), k = ascii(b, p + 4, 4); if (k === "IDAT" || k === "IEND") break; if (k === "eXIf") { const { gps, geo, date, camera } = readTiff(b, p + 8, Math.min(b.length, p + 8 + n)); said = { gps, geo, date, camera }; } p += 12 + n; }
    return { kind: "png", w: v.getUint32(16), h: v.getUint32(20), ...plain, ...said };
  }
  if (b.length > 30 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") {
    const t = ascii(b, 12, 4);
    if (t === "VP8X") return { kind: "webp", w: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), h: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)), ...plain };
    if (t === "VP8L") { const n = v.getUint32(21, true); return { kind: "webp", w: 1 + (n & 0x3fff), h: 1 + ((n >> 14) & 0x3fff), ...plain }; }
    if (t === "VP8 ") return { kind: "webp", w: v.getUint16(26, true) & 0x3fff, h: v.getUint16(28, true) & 0x3fff, ...plain };
  }
  return null;
}

/** A JPEG with no end to its picture: a copy that was cut short (a full card, a cable pulled out). b: the whole file. */
export function neverEnds(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return false; let p = 2;
  while (p + 1 < b.length) {
    if (b[p] !== 0xff) { p = b.indexOf(0xff, p); if (p < 0) return true; continue; } // the picture's own bytes
    const k = b[p + 1]; if (k === 0xd9) return false;
    p += k === 0xff ? 1 : k === 0 || (k >= 0xd0 && k <= 0xd8) ? 2 : 2 + ((b[p + 2] << 8) | b[p + 3]);
  }
  return true;
}

const r1 = (n) => String(Math.round(n * 10) / 10);
/** "Canon EOS R6  35mm  f/1.8  1/250s  ISO 100": what the frame look can print under a photo. "" when the photo does not say. */
export function cameraLine(c = {}) {
  const make = (c.make || "").split(/\s+/)[0], model = (c.model || "").replace(/^NIKON (CORPORATION )?/i, "Nikon ").trim();
  const name = !model ? "" : /^apple$/i.test(make) || model.toLowerCase().startsWith(make.toLowerCase()) ? model : `${make.charAt(0).toUpperCase()}${make.slice(1).toLowerCase()} ${model}`;
  const bits = [name, c.focal ? `${Math.round(c.focal)}mm` : "", c.f ? `f/${r1(c.f)}` : "", c.shutter ? (c.shutter >= 0.4 ? `${r1(c.shutter)}s` : `1/${Math.round(1 / c.shutter)}s`) : "", c.iso ? `ISO ${Math.round(c.iso)}` : ""];
  return bits.filter(Boolean).join("   ");
}
