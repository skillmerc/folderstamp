// A ZIP writer with no dependency and no server: the "store" method (photos are already compressed, so deflate would
// gain almost nothing and cost time). Entries are added one at a time and kept as parts, so the browser can hand the
// parts to a Blob without ever joining them into one huge array. UTF-8 names (flag bit 11). Up to 65,535 entries and
// 4 GB in total (no ZIP64): the screen stops a batch before either.

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dosTime(d) {
  const year = Math.max(1980, d.getFullYear());
  return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
}

export const ZIP_MAX_BYTES = 0xffffffff - 1024 * 1024; // leave room for headers
export const ZIP_MAX_ENTRIES = 0xffff;

export function createZip({ date = new Date() } = {}) {
  const enc = new TextEncoder();
  const parts = [], central = [];
  let offset = 0;
  const { time, date: day } = dosTime(date);
  return {
    get size() { return offset; },
    get count() { return central.length; },
    /** Add one file. bytes is a Uint8Array; part is what the ZIP keeps (a Blob of the same bytes lets the browser hold it on disk). */
    add(name, bytes, part = bytes, sum = crc32(bytes)) {
      if (central.length >= ZIP_MAX_ENTRIES) throw new Error("too many files for one ZIP");
      if (offset + bytes.length + 1024 > ZIP_MAX_BYTES) throw new Error("the ZIP would pass 4 GB");
      const nameBytes = enc.encode(name), crc = sum;
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, time, true); h.setUint16(12, day, true); h.setUint32(14, crc, true);
      h.setUint32(18, bytes.length, true); h.setUint32(22, bytes.length, true); h.setUint16(26, nameBytes.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nameBytes, part);
      central.push({ nameBytes, crc, size: bytes.length, offset });
      offset += 30 + nameBytes.length + bytes.length;
    },
    /** The finished ZIP as a list of Uint8Array parts (new Blob(parts) in the browser, concat in tests). */
    finish() {
      const start = offset;
      let cdSize = 0;
      const out = [...parts];
      for (const e of central) {
        const c = new DataView(new ArrayBuffer(46));
        c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
        c.setUint16(12, time, true); c.setUint16(14, day, true); c.setUint32(16, e.crc, true); c.setUint32(20, e.size, true); c.setUint32(24, e.size, true);
        c.setUint16(28, e.nameBytes.length, true); c.setUint32(42, e.offset, true);
        out.push(new Uint8Array(c.buffer), e.nameBytes);
        cdSize += 46 + e.nameBytes.length;
      }
      const end = new DataView(new ArrayBuffer(22));
      end.setUint32(0, 0x06054b50, true); end.setUint16(8, central.length, true); end.setUint16(10, central.length, true);
      end.setUint32(12, cdSize, true); end.setUint32(16, start, true);
      out.push(new Uint8Array(end.buffer));
      return out;
    },
  };
}

/** Join parts into one array (tests and tiny ZIPs only). */
export function concat(parts) {
  const total = parts.reduce((n, p) => n + p.length, 0), out = new Uint8Array(total);
  let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** Read a store-method ZIP back: [{ name, bytes, crcOk }]. Used by the tests to prove what the writer wrote. */
export function readZip(buf) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), dec = new TextDecoder();
  let e = buf.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("no end record");
  const count = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true);
  const files = [];
  for (let i = 0; i < count; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error("bad central record");
    const crc = v.getUint32(p + 16, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), off = v.getUint32(p + 42, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nl));
    if (v.getUint32(off, true) !== 0x04034b50) throw new Error("bad local header");
    const ln = v.getUint16(off + 26, true), lx = v.getUint16(off + 28, true);
    const bytes = buf.subarray(off + 30 + ln + lx, off + 30 + ln + lx + size);
    files.push({ name, bytes, crcOk: crc32(bytes) === crc });
    p += 46 + nl;
  }
  return files;
}
