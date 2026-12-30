// Where finished photos go: a new folder beside the originals, one ZIP, a single download, or the phone's own share
// sheet (which can put them in Photos). Originals are never opened for writing.
import { createZip, ZIP_MAX_BYTES } from "../engine/zip.js";

export const FOLDER = "Folderstamp";
export const canPickFolder = () => typeof window.showDirectoryPicker === "function";
const FREE = async (dir, name) => { try { await dir.getDirectoryHandle(name); return false; } catch (e) { return e?.name === "NotFoundError"; } };

/** A new, empty folder inside dir: "Folderstamp", then "Folderstamp 2". Nothing that is already there is touched. */
export async function newFolder(dir) { for (let i = 1; i < 500; i++) { const n = i === 1 ? FOLDER : `${FOLDER} ${i}`; if (await FREE(dir, n)) return { handle: await dir.getDirectoryHandle(n, { create: true }), name: n }; } throw new Error("folder"); }
export async function mayWrite(dir) { const o = { mode: "readwrite" }; return (await dir.queryPermission?.(o)) === "granted" || (await dir.requestPermission?.(o)) === "granted"; }

export async function toFolder(dir) {
  const { handle, name } = await newFolder(dir), dirs = new Map([["", handle]]);
  const reach = async (path) => { let key = "", at = handle; for (const p of path) { key += "/" + p; let next = dirs.get(key); if (!next) { next = at.getDirectoryHandle(p, { create: true }); dirs.set(key, next); } at = await next; } return at; };
  return { kind: "folder", name, inside: dir.name, async put(path, { bytes, type }) { const d = await reach(path.slice(0, -1)), f = await d.getFileHandle(path[path.length - 1], { create: true }), w = await f.createWritable(); await w.write(new Blob([bytes], { type })); await w.close(); }, async end() {} };
}

export function download(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }

export function toZip(name, limit = ZIP_MAX_BYTES) {
  let zip = createZip(), part = 0; const send = (last) => { if (!zip.count) return; part++; download(new Blob(zip.finish(), { type: "application/zip" }), last && part === 1 ? `${name}.zip` : `${name} ${part}.zip`); zip = createZip(); };
  return { kind: "zip", name, async put(path, { bytes, type, crc }) { if (zip.count && zip.size + bytes.length + 4096 > limit) send(false); zip.add(path.join("/"), bytes, new Blob([bytes], { type }), crc); }, async end() { send(true); }, get parts() { return part; } };
}

export function toDownload() { return { kind: "file", async put(path, { bytes, type }) { download(new Blob([bytes], { type }), path[path.length - 1]); }, async end() {} }; }

/** Android puts a downloaded photo in the gallery, so there the other way to save is one by one; elsewhere it is a ZIP. */
export const EACH = typeof navigator === "object" && /Android/i.test(navigator.userAgent || "");
/** Phones: keep the finished files, then hand them to the share sheet when the button is pressed again (it needs a tap). */
export function toShare(name) {
  const files = [];
  return { kind: "share", files, async put(path, { bytes, type }) { files.push(new File([bytes], path[path.length - 1], { type })); }, async end() {},
    can: () => { try { return !!navigator.canShare?.({ files }); } catch { return false; } }, share: () => navigator.share({ files }),
    /** Without the share sheet. Returns how they were kept: "file" or "zip". */
    async keep() { if (EACH) { for (const f of files) { download(f, f.name); await new Promise((ok) => setTimeout(ok, 250)); } return "file"; } const z = toZip(name); for (const f of files) await z.put([f.name], { bytes: new Uint8Array(await f.arrayBuffer()), type: f.type }); await z.end(); return "zip"; } };
}
export const likesShare = () => { try { return matchMedia("(pointer: coarse)").matches && !!navigator.canShare?.({ files: [new File([new Uint8Array(1)], "a.jpg", { type: "image/jpeg" })] }); } catch { return false; } };
