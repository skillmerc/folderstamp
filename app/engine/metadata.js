// Location data removed from every saved file, in two ways. A picture we drew ourselves goes through stripMetadata, so no
// EXIF (where GPS lives), XMP or IPTC can be left. A picture we did not have to draw (nothing on it, same size, same type)
// is not saved again at all: cleanCopy cuts out everything beside the picture and copies the picture byte for byte, so
// nothing is lost. metadataReport reads what is left.
import { readTiff } from "./head.js";

const JPEG_DROP = new Set([0xe1, 0xed]); // APP1 (EXIF, XMP) and APP13 (IPTC); APP0 JFIF, APP2 ICC colour and APP14 stay
const PNG_DROP = new Set(["eXIf", "tEXt", "zTXt", "iTXt"]);
const WEBP_DROP = new Set(["EXIF", "XMP "]);
const ascii = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));

function isJpeg(b) { return b.length > 3 && b[0] === 0xff && b[1] === 0xd8; }
function isPng(b) { return b.length > 8 && b[0] === 0x89 && ascii(b, 1, 3) === "PNG"; }
function isWebp(b) { return b.length > 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP"; }

/** Each JPEG marker segment before the image data: [{ marker, start, end }], then the rest from SOS on. */
function jpegSegments(b) {
  const segs = []; let p = 2;
  while (p + 4 <= b.length && b[p] === 0xff) {
    const marker = b[p + 1];
    if (marker === 0xda || marker === 0xd9) break; // start of scan or end: the rest is picture data
    if (marker === 0xff) { p++; continue; } // fill byte
    const len = (b[p + 2] << 8) | b[p + 3];
    segs.push({ marker, start: p, end: p + 2 + len });
    p += 2 + len;
  }
  return { segs, rest: p };
}

function joinParts(parts) {
  const out = new Uint8Array(parts.reduce((n, x) => n + x.length, 0)); let at = 0;
  for (const x of parts) { out.set(x, at); at += x.length; }
  return out;
}

/** The same image bytes without location or other metadata blocks. Unknown formats come back unchanged. */
export function stripMetadata(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (isJpeg(b)) {
    const { segs, rest } = jpegSegments(b), parts = [b.subarray(0, 2)];
    for (const s of segs) if (!JPEG_DROP.has(s.marker)) parts.push(b.subarray(s.start, s.end));
    parts.push(b.subarray(rest));
    return joinParts(parts);
  }
  if (isPng(b)) {
    const parts = [b.subarray(0, 8)]; let p = 8;
    while (p + 12 <= b.length) {
      const len = ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0, type = ascii(b, p + 4, 4), end = p + 12 + len;
      if (!PNG_DROP.has(type)) parts.push(b.subarray(p, Math.min(end, b.length)));
      p = end;
    }
    return joinParts(parts);
  }
  if (isWebp(b)) {
    const parts = []; let p = 12;
    while (p + 8 <= b.length) {
      const type = ascii(b, p, 4), len = (b[p + 4] | (b[p + 5] << 8) | (b[p + 6] << 16) | (b[p + 7] << 24)) >>> 0;
      const end = Math.min(b.length, p + 8 + len + (len & 1));
      if (!WEBP_DROP.has(type)) {
        const chunk = b.slice(p, end);
        if (type === "VP8X" && chunk.length > 8) chunk[8] &= ~(0x08 | 0x04); // the EXIF and XMP flags
        parts.push(chunk);
      }
      p = end;
    }
    const body = joinParts(parts), out = new Uint8Array(12 + body.length);
    out.set(b.subarray(0, 12)); out.set(body, 12);
    new DataView(out.buffer).setUint32(4, out.length - 8, true);
    return out;
  }
  return b;
}

/** Does an EXIF block hold a GPS section (tag 0x8825 in its first directory)? exif = the bytes after "Exif\0\0". */
function exifHasGps(t) {
  if (t.length < 8) return false;
  const le = t[0] === 0x49, u16 = (o) => (le ? t[o] | (t[o + 1] << 8) : (t[o] << 8) | t[o + 1]);
  const u32 = (o) => (le ? (t[o] | (t[o + 1] << 8) | (t[o + 2] << 16) | (t[o + 3] << 24)) >>> 0 : ((t[o] << 24) | (t[o + 1] << 16) | (t[o + 2] << 8) | t[o + 3]) >>> 0);
  const ifd = u32(4); if (ifd + 2 > t.length) return false;
  const n = u16(ifd);
  for (let i = 0; i < n && ifd + 2 + i * 12 + 2 <= t.length; i++) if (u16(ifd + 2 + i * 12) === 0x8825) return true;
  return false;
}

/** What metadata a file still carries: { exif, gps, xmp }. */
export function metadataReport(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), r = { exif: false, gps: false, xmp: false };
  if (isJpeg(b)) {
    for (const s of jpegSegments(b).segs) {
      if (s.marker !== 0xe1) continue;
      if (ascii(b, s.start + 4, 6) === "Exif\0\0") { r.exif = true; if (exifHasGps(b.subarray(s.start + 10, s.end))) r.gps = true; }
      else r.xmp = true;
    }
  } else if (isPng(b)) {
    for (let p = 8; p + 12 <= b.length;) {
      const len = ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0, type = ascii(b, p + 4, 4);
      if (type === "eXIf") { r.exif = true; if (exifHasGps(b.subarray(p + 8, p + 8 + len))) r.gps = true; }
      if (type === "iTXt" && ascii(b, p + 8, 17) === "XML:com.adobe.xmp") r.xmp = true;
      p += 12 + len;
    }
  } else if (isWebp(b)) {
    for (let p = 12; p + 8 <= b.length;) {
      const type = ascii(b, p, 4), len = (b[p + 4] | (b[p + 5] << 8) | (b[p + 6] << 16) | (b[p + 7] << 24)) >>> 0;
      if (type === "EXIF") { r.exif = true; const e = b.subarray(p + 8, p + 8 + len); if (exifHasGps(ascii(e, 0, 6) === "Exif\0\0" ? e.subarray(6) : e)) r.gps = true; }
      if (type === "XMP ") r.xmp = true;
      p += 8 + len + (len & 1);
    }
  }
  return r;
}

// ---- the clean copy of an original: only what is needed to show the picture is let through, everything else stays behind ----
const JPEG_KEEP = (b, m, at, end) => (m < 0xe0 && m !== 0xfe) || (m === 0xe0 && end - at === 18 && ascii(b, at + 4, 4) === "JFIF") || (m === 0xe2 && ascii(b, at + 4, 11) === "ICC_PROFILE") || m === 0xee; // tables and scans, a plain JFIF head, the colour profile, Adobe's colour flag
const PNG_KEEP = new Set(["tRNS", "cHRM", "gAMA", "iCCP", "sBIT", "sRGB", "bKGD", "pHYs", "sPLT", "cICP", "mDCV", "cLLI", "acTL", "fcTL", "fdAT"]), WEBP_KEEP = new Set(["VP8X", "VP8 ", "VP8L", "ALPH", "ANIM", "ANMF", "ICCP"]);
/** The one camera note that stays: which way up the picture is. */
const turned = (n) => new Uint8Array([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 1, 0, 0x12, 1, 3, 0, 1, 0, 0, 0, n, 0, 0, 0, 0, 0, 0, 0]);

function jpegClean(b) {
  const parts = [b.subarray(0, 2)]; let p = 2, turn = 1, scanning = false, from = 2;
  for (;;) {
    if (scanning) { // picture data runs to the next marker; FF 00 and the restart marks belong to it
      const q = b.indexOf(0xff, p); if (q < 0 || q + 1 >= b.length) return null; const m = b[q + 1];
      if (m === 0 || (m >= 0xd0 && m <= 0xd7)) { p = q + 2; continue; } if (m === 0xff) { p = q + 1; continue; }
      p = q; if (m === 0xd9) { parts.push(b.subarray(from, q + 2)); break; } // the end. Anything after it (an extra picture, a motion clip with its sound) stays behind
    }
    if (p + 4 > b.length || b[p] !== 0xff) return null; const m = b[p + 1]; if (m === 0xff) { p++; continue; } if (m === 0xd9) return null;
    const end = p + 2 + ((b[p + 2] << 8) | b[p + 3]); if (end > b.length) return null;
    if (m === 0xe1 && ascii(b, p + 4, 4) === "Exif") turn = readTiff(b, p + 10, end).orientation;
    if (!scanning) { if (JPEG_KEEP(b, m, p, end)) parts.push(b.subarray(p, end)); } else if (!JPEG_KEEP(b, m, p, end)) { parts.push(b.subarray(from, p)); from = end; }
    p = end; if (m === 0xda && !scanning) { scanning = true; from = end; }
  }
  if (turn > 1 && turn < 9) parts.splice(parts[1]?.[1] === 0xe0 ? 2 : 1, 0, turned(turn));
  return joinParts(parts);
}
function pngClean(b) {
  const parts = [b.subarray(0, 8)], v = new DataView(b.buffer, b.byteOffset, b.length);
  for (let p = 8; p + 12 <= b.length;) {
    const len = v.getUint32(p), type = ascii(b, p + 4, 4), end = p + 12 + len; if (end > b.length) return null;
    if (type === "eXIf" && readTiff(b, p + 8, p + 8 + len).orientation > 1) return null;
    if (type.charCodeAt(0) < 97 || PNG_KEEP.has(type)) parts.push(b.subarray(p, end)); // a capital first letter: the picture cannot be shown without it
    p = end; if (type === "IEND") return joinParts(parts);
  }
  return null;
}
function webpClean(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.length), stop = Math.min(b.length, 8 + v.getUint32(4, true)), parts = [b.slice(0, 12)];
  for (let p = 12; p + 8 <= stop;) {
    const type = ascii(b, p, 4), len = v.getUint32(p + 4, true), end = p + 8 + len + (len & 1); if (p + 8 + len > stop) return null;
    if (type === "EXIF" && readTiff(b, p + 8 + (ascii(b, p + 8, 4) === "Exif" ? 6 : 0), p + 8 + len).orientation > 1) return null;
    if (WEBP_KEEP.has(type)) { const c = b.slice(p, Math.min(end, stop)); if (type === "VP8X") c[8] &= ~0x0c; parts.push(c); }
    p = end;
  }
  if (parts.length < 2) return null; const out = joinParts(parts); new DataView(out.buffer).setUint32(4, out.length - 8, true); return out;
}
/** An original with only its picture left, copied exactly. null when it has to be drawn again: another type, cut short, or a PNG or WebP that lies on its side. */
export function cleanCopy(b, type) {
  try { return type === "image/jpeg" && isJpeg(b) ? jpegClean(b) : type === "image/png" && isPng(b) ? pngClean(b) : type === "image/webp" && isWebp(b) ? webpClean(b) : null; } catch { return null; }
}
