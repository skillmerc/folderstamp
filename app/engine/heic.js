// iPhone photos (HEIC) in browsers that cannot open them themselves. A HEIC file is a box of HEVC tiles; the computer's
// own video chip already decodes HEVC, and the browser lets a page ask it to (WebCodecs). So this file only reads the
// box and hands the tiles over. No decoder is shipped, nothing is downloaded, nothing is uploaded.
// parseHeic is pure (test/files.test.mjs). decodeHeic needs VideoDecoder; canDecode says whether this browser can.
import { readTiff } from "./head.js";

const cc = (v, o) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
function* boxes(v, at, end) {
  while (at + 8 <= end) {
    let size = v.getUint32(at), head = 8; const type = cc(v, at + 4);
    if (size === 1) { size = Number(v.getBigUint64(at + 8)); head = 16; } else if (size === 0) size = end - at;
    if (size < head) return;
    yield { type, at: at + head, end: Math.min(end, at + size) };
    at += size;
  }
}
export const isHeicName = (name, type = "") => /\.(heic|heif)$/i.test(name) || /^image\/hei[cf]/i.test(type);

// What the numbers in a photo mean. Its colour box may say so in codes; phones mostly leave that out, and then the HEIF
// standard says BT.601 at full range (MIAF 7.3.6.4). A browser left to guess takes the TV standard instead, and leaves and
// skin come out a few steps off, so it is always told.
const PRIMARIES = { 5: "bt470bg", 6: "smpte170m", 9: "bt2020", 12: "smpte432" }, CURVES = { 1: "bt709", 6: "smpte170m", 8: "linear", 16: "pq", 18: "hlg" }, MATRICES = { 0: "rgb", 1: "bt709", 5: "bt470bg", 9: "bt2020-ncl" };
/** Is this colour profile Display P3? Apple and Samsung name theirs differently, so look where its red sits: 0.515 is P3, 0.436 is sRGB. */
function isP3(v, at, end) {
  for (let i = 0, n = at + 132 < end ? v.getUint32(at + 128) : 0; i < n && at + 144 + i * 12 <= end; i++) { const t = at + 132 + i * 12, p = at + v.getUint32(t + 4) + 8; if (cc(v, t) === "rXYZ") return p + 4 <= end && Math.abs(v.getInt32(p) / 65536 - 0.515) < 0.01; }
  return false;
}

/** Read the box: { w, h, turn, mirror, tiles: [{ from, to }], cols, tw, th, hvcC, codec, colour, p3, thumb, camera, gps, date } or null. */
export function parseHeic(buf) {
  const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf), v = new DataView(u.buffer, u.byteOffset, u.byteLength);
  if (u.length < 16 || cc(v, 4) !== "ftyp") return null;
  let meta = null; for (const b of boxes(v, 0, u.length)) if (b.type === "meta") { meta = b; break; }
  if (!meta) return null;
  const items = new Map(), refs = [], props = [], own = new Map(), where = new Map(); let primary = 0, idat = 0;
  const item = (id) => items.get(id) || items.set(id, { type: "" }).get(id);
  for (const b of boxes(v, meta.at + 4, meta.end)) {
    const ver = b.end - b.at >= 4 ? v.getUint8(b.at) : 0; let p = b.at + 4;
    if (b.type === "pitm") primary = ver ? v.getUint32(p) : v.getUint16(p);
    else if (b.type === "idat") idat = b.at;
    else if (b.type === "iinf") {
      p += ver ? 4 : 2;
      for (const e of boxes(v, p, b.end)) { const ev = v.getUint8(e.at), q = e.at + 4; if (ev === 2) item(v.getUint16(q)).type = cc(v, q + 4); else if (ev === 3) item(v.getUint32(q)).type = cc(v, q + 6); }
    } else if (b.type === "iref") {
      for (const r of boxes(v, p, b.end)) { let q = r.at; const id = () => { const n = ver ? v.getUint32(q) : v.getUint16(q); q += ver ? 4 : 2; return n; }; const from = id(), n = v.getUint16(q); q += 2; refs.push({ type: r.type, from, to: Array.from({ length: n }, id) }); }
    } else if (b.type === "iprp") {
      for (const c of boxes(v, b.at, b.end)) {
        if (c.type === "ipco") for (const x of boxes(v, c.at, c.end)) props.push(x);
        if (c.type === "ipma") {
          const cv = v.getUint8(c.at), wide = v.getUint8(c.at + 3) & 1; let q = c.at + 4; const n = v.getUint32(q); q += 4;
          for (let i = 0; i < n; i++) { const id = cv ? v.getUint32(q) : v.getUint16(q); q += cv ? 4 : 2; const m = v.getUint8(q++), list = []; for (let j = 0; j < m; j++) { list.push(wide ? v.getUint16(q) & 0x7fff : v.getUint8(q) & 0x7f); q += wide ? 2 : 1; } own.set(id, list); }
        }
      }
    } else if (b.type === "iloc") {
      const a = v.getUint8(p), c = v.getUint8(p + 1), so = a >> 4, sl = a & 15, sb = c >> 4, si = ver ? c & 15 : 0; p += 2;
      const n = ver < 2 ? v.getUint16(p) : v.getUint32(p); p += ver < 2 ? 2 : 4;
      const read = (s) => { const x = s === 0 ? 0 : s === 4 ? v.getUint32(p) : s === 8 ? Number(v.getBigUint64(p)) : s === 2 ? v.getUint16(p) : 0; p += s; return x; };
      for (let i = 0; i < n; i++) {
        const id = ver < 2 ? v.getUint16(p) : v.getUint32(p); p += ver < 2 ? 2 : 4; let how = 0; if (ver) { how = v.getUint16(p) & 15; p += 2; } p += 2;
        const base = read(sb), m = v.getUint16(p), parts = []; p += 2;
        for (let j = 0; j < m; j++) { read(si); const o = read(so), l = read(sl); parts.push({ from: base + o, len: l }); }
        where.set(id, { how, parts });
      }
    }
  }
  const place = (id) => { const w = where.get(id); if (!w || w.parts.length !== 1) return null; const from = w.parts[0].from + (w.how === 1 ? idat : 0); return { from, to: from + w.parts[0].len }; };
  const propsOf = (id) => (own.get(id) || []).map((i) => props[i - 1]).filter(Boolean);
  const shape = (id) => { const s = propsOf(id).find((x) => x.type === "ispe"); return s ? { w: v.getUint32(s.at + 4), h: v.getUint32(s.at + 8) } : null; };
  const hevc = (id) => { const s = propsOf(id).find((x) => x.type === "hvcC"); return s ? u.slice(s.at, s.end) : null; };
  const main = items.get(primary); if (!main) return null;
  let out;
  if (main.type === "grid") {
    const g = place(primary), kids = refs.find((r) => r.type === "dimg" && r.from === primary)?.to; if (!g || !kids?.length || g.to > u.length) return null;
    const long = v.getUint8(g.from + 1) & 1, rows = v.getUint8(g.from + 2) + 1, cols = v.getUint8(g.from + 3) + 1, t = shape(kids[0]), hvcC = hevc(kids[0]);
    const w = long ? v.getUint32(g.from + 4) : v.getUint16(g.from + 4), h = long ? v.getUint32(g.from + 8) : v.getUint16(g.from + 6);
    if (!t || !hvcC || kids.length < rows * cols) return null;
    out = { w, h, cols, tw: t.w, th: t.h, hvcC, tiles: kids.slice(0, rows * cols).map(place) };
  } else if (main.type === "hvc1") {
    const s = shape(primary), hvcC = hevc(primary); if (!s || !hvcC) return null;
    out = { ...s, cols: 1, tw: s.w, th: s.h, hvcC, tiles: [place(primary)] };
  } else return null;
  if (out.tiles.some((t) => !t)) return null;
  out.turn = 0; out.mirror = -1;
  for (const x of propsOf(primary)) {
    if (x.type === "irot") out.turn = v.getUint8(x.at) & 3; // quarter turns, anti-clockwise
    if (x.type === "imir") out.mirror = v.getUint8(x.at) & 1;
  }
  const colour = [...propsOf(primary), ...propsOf(refs.find((r) => r.type === "dimg" && r.from === primary)?.to[0])].filter((x) => x.type === "colr");
  let icc = null, [p, c, m] = [2, 2, 2], fullRange = true; // 2 is how the codes say "not told"
  for (const x of colour) if (cc(v, x.at) === "nclx") { [p, c, m] = [4, 6, 8].map((o) => v.getUint16(x.at + o)); fullRange = v.getUint8(x.at + 10) > 127; } else icc ||= x;
  out.p3 = icc ? isP3(v, icc.at + 4, icc.end) : p === 12; // a profile outranks the codes
  out.colour = { primaries: out.p3 ? "smpte432" : (!icc && PRIMARIES[p]) || "bt709", transfer: (!icc && CURVES[c]) || "iec61966-2-1", matrix: MATRICES[m] || "smpte170m", fullRange };
  out.codec = codecOf(out.hvcC);
  const th = refs.find((r) => r.type === "thmb" && r.to.includes(primary)), ts = th && shape(th.from), tc = th && hevc(th.from), tp = th && place(th.from);
  out.thumb = ts && tc && tp ? { w: ts.w, h: ts.h, cols: 1, tw: ts.w, th: ts.h, hvcC: tc, codec: codecOf(tc), tiles: [tp], turn: out.turn, mirror: out.mirror, p3: out.p3, colour: out.colour } : null;
  out.camera = {}; out.gps = false; out.geo = null; out.date = "";
  const ex = [...items].find(([, i]) => i.type === "Exif"), ep = ex && place(ex[0]);
  if (ep && ep.to <= u.length) { const t = readTiff(u, ep.from + 4 + v.getUint32(ep.from), ep.to); out.camera = t.camera; out.gps = t.gps; out.geo = t.geo; out.date = t.date; }
  return out;
}

/** The codec name WebCodecs wants, from the hvcC block (ISO 14496-15 annex E). */
export function codecOf(c) {
  const space = ["", "A", "B", "C"][c[1] >> 6], tier = c[1] & 32 ? "H" : "L", profile = c[1] & 31;
  let flags = ((c[2] << 24) | (c[3] << 16) | (c[4] << 8) | c[5]) >>> 0, turned = 0; for (let i = 0; i < 32; i++) { turned = (turned * 2) + (flags & 1); flags >>>= 1; }
  const rest = Array.from(c.slice(6, 12)); while (rest.length && !rest[rest.length - 1]) rest.pop();
  return ["hvc1", `${space}${profile}`, turned.toString(16).toUpperCase(), `${tier}${c[12]}`, ...rest.map((x) => x.toString(16).toUpperCase())].join(".");
}

const settings = (x) => ({ codec: x.codec, description: x.hvcC, codedWidth: x.tw, codedHeight: x.th, colorSpace: x.colour });
export async function canDecode(x) { try { return typeof VideoDecoder === "function" && (await VideoDecoder.isConfigSupported(settings(x))).supported === true; } catch { return false; } }

export const QUIET = 15000; // a video chip that says nothing for this long is taken as "cannot"
/** Decode to an upright canvas. bytes: the whole file. x: parseHeic(bytes), or its .thumb. make(w, h) gives a canvas. */
export async function decodeHeic(bytes, x, make) {
  if (!(await canDecode(x))) throw new Error("heic");
  const side = x.turn & 1, W = side ? x.h : x.w, H = side ? x.w : x.h, out = make(W, H), k = out.getContext("2d", { willReadFrequently: x.p3 }); let bad = null, n = 0, last = Date.now(), tick, done = false;
  // Every tile goes straight to its upright place, so a large photo is in memory once, not twice. Whole numbers only: nothing is blurred.
  const cos = [1, 0, -1, 0][x.turn], sin = [0, -1, 0, 1][x.turn], sx = x.mirror === 1 ? -1 : 1, sy = x.mirror === 0 ? -1 : 1, a = sx * cos, b = sy * sin, c = -sx * sin, d = sy * cos;
  k.setTransform(a, b, c, d, (W - a * x.w - c * x.h) / 2, (H - b * x.w - d * x.h) / 2);
  const dec = new VideoDecoder({
    output: (f) => { // some cameras pad a tile, so take the part the box says is picture
      const i = f.timestamp, w = Math.min(f.displayWidth, x.tw), h = Math.min(f.displayHeight, x.th); last = Date.now();
      try { done = f.colorSpace?.primaries === "smpte432"; k.drawImage(f, 0, 0, w, h, (i % x.cols) * x.tw, Math.floor(i / x.cols) * x.th, w, h); n++; } finally { f.close(); }
    }, error: (e) => { bad = e; },
  });
  dec.configure(settings(x));
  x.tiles.forEach((t, i) => dec.decode(new EncodedVideoChunk({ type: "key", timestamp: i, data: bytes.subarray(t.from, t.to) })));
  const stuck = new Promise((_, no) => { tick = setInterval(() => { if (Date.now() - last > QUIET) no(new Error("heic")); }, 500); });
  await Promise.race([dec.flush(), stuck]).catch((e) => { bad ||= e; }); clearInterval(tick); if (dec.state !== "closed") dec.close();
  if (bad || n < x.tiles.length) throw bad || new Error("heic");
  if (x.p3 && !done) { // the browser passed the wide colours through as plain numbers: say what they are, a strip at a time
    k.resetTransform(); try { const s = make(W, 512), q = s.getContext("2d", { colorSpace: "display-p3" }); for (let y = 0; y < H; y += 512) { const h = Math.min(512, H - y), px = k.getImageData(0, y, W, h); q.putImageData(new ImageData(px.data, W, h, { colorSpace: "display-p3" }), 0, 0); k.drawImage(s, 0, 0, W, h, 0, y, W, h); } } catch { /* no wide colour here: the plain picture stands */ }
  }
  return out;
}
