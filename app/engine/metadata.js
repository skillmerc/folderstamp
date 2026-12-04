// Location data removed on export. A canvas export already drops the camera's EXIF block; this step makes it a promise
// we can test: every exported file goes through stripMetadata, which removes EXIF (where GPS lives), XMP and IPTC
// blocks from JPEG, PNG and WebP bytes and leaves the picture data untouched. metadataReport reads what is left.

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
