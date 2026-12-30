// Your name inside the file. A watermark says who took the photo to people; these fields say it to software. Google Images
// shows the creator, credit line and copyright notice of a photo that carries them (Google Search Central, "Image
// metadata"), and photo apps show them too. Written into JPG and PNG, after everything the camera wrote is taken out.
// JPG gets all three places programs look: EXIF (Artist, Copyright), IPTC (2:80, 2:110, 2:116) and XMP. Pure (test/owner.test.mjs).
import { crc32 } from "./zip.js";
const utf8 = (s) => new TextEncoder().encode(s), join = (...p) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of p) { o.set(x, at); at += x.length; } return o; };
const u16 = (n) => [(n >> 8) & 255, n & 255], u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255], xml = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
/** Cut to a number of bytes without breaking a letter in half. */
const fit = (s, max) => { let b = utf8(s); if (b.length <= max) return b; let n = max; while (n > 0 && (b[n] & 0xc0) === 0x80) n--; return b.subarray(0, n); };

export const ownerName = (text) => String(text ?? "").replace(/^[\s\u00a9]+/, "").trim().slice(0, 80);
/** "(c) 2026 Name", unless the person already typed a year. */
export const notice = (name, year) => (/\b(19|20)\d\d\b/.test(name) ? `\u00a9 ${name}` : `\u00a9 ${year} ${name}`);

export function xmpPacket(name, year) {
  return `<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/" photoshop:Credit="${xml(name)}"><dc:creator><rdf:Seq><rdf:li>${xml(name)}</rdf:li></rdf:Seq></dc:creator><dc:rights><rdf:Alt><rdf:li xml:lang="x-default">${xml(notice(name, year))}</rdf:li></rdf:Alt></dc:rights></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="r"?>`;
}
const app = (marker, body) => join(new Uint8Array([0xff, marker, ...u16(body.length + 2)]), body);

function exif(name, copy) {
  const a = join(utf8(name), new Uint8Array(1)), c = join(utf8(copy), new Uint8Array(1)), at = 8 + 2 + 24 + 4, t = new Uint8Array(at + a.length + (a.length & 1) + c.length), v = new DataView(t.buffer);
  t.set([0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 2, 0]); const put = (i, tag, b, o) => { const e = 10 + i * 12; v.setUint16(e, tag, true); v.setUint16(e + 2, 2, true); v.setUint32(e + 4, b.length, true); if (b.length > 4) { v.setUint32(e + 8, o, true); t.set(b, o); } else t.set(b, e + 8); };
  put(0, 0x013b, a, at); put(1, 0x8298, c, at + a.length + (a.length & 1)); return app(0xe1, join(utf8("Exif\0\0"), t));
}
function iptc(name, copy) {
  const set = (rec, id, b) => new Uint8Array([0x1c, rec, id, ...u16(b.length), ...b]), d = join(set(1, 90, [0x1b, 0x25, 0x47]), set(2, 0, [0, 4]), set(2, 80, fit(name, 32)), set(2, 110, fit(name, 32)), set(2, 116, fit(copy, 128)));
  return app(0xed, join(utf8("Photoshop 3.0\0"), utf8("8BIM"), new Uint8Array([4, 4, 0, 0, ...u32(d.length)]), d, new Uint8Array(d.length & 1)));
}

/** The same picture with its owner's name written inside. Anything but a JPG or PNG comes back unchanged. */
export function writeOwner(bytes, owner, year = new Date().getFullYear()) {
  const name = ownerName(owner); if (!name || bytes.length < 24) return bytes; const copy = notice(name, year), x = utf8(xmpPacket(name, year));
  if (bytes[0] === 0xff && bytes[1] === 0xd8) { const at = bytes[2] === 0xff && bytes[3] === 0xe0 ? 4 + ((bytes[4] << 8) | bytes[5]) : 2; return join(bytes.subarray(0, at), exif(name, copy), app(0xe1, join(utf8("http://ns.adobe.com/xap/1.0/\0"), x)), iptc(name, copy), bytes.subarray(at)); }
  if (bytes[0] === 0x89 && bytes[1] === 0x50) { const body = join(utf8("iTXtXML:com.adobe.xmp\0\0\0\0\0"), x); return join(bytes.subarray(0, 33), new Uint8Array(u32(body.length - 4)), body, new Uint8Array(u32(crc32(body))), bytes.subarray(33)); } // straight after the first chunk (IHDR, always 25 bytes)
  return bytes;
}
