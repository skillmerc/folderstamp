// Photos coming in: dropped, chosen, pasted, a folder with folders in it. Gives [{ file, path }] in the order a person
// would expect (2 before 10), without the clutter, and without anything we made ourselves on an earlier run.
import { FOLDER } from "./save.js";
const PHOTO = /\.(jpe?g|jfif|png|webp|avif|bmp|gif|heic|heif)$/i, RAW = /\.(cr2|cr3|nef|arw|dng|raf|orf|rw2|tiff?|psd)$/i, CLUTTER = /^(\.|thumbs\.db$|desktop\.ini$)/i, OURS = new RegExp(`^${FOLDER}( \\d+)?$`);
export const isPhotoFile = (f) => PHOTO.test(f.name) || (/^image\//i.test(f.type) && !RAW.test(f.name) && !/svg/i.test(f.type));
const order = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** { photos, left }: what can be opened, and the names of what cannot. */
export function sortIn(list) {
  const photos = [], left = [];
  for (const it of list) { const name = it.file.name; if (CLUTTER.test(name) || it.path.split("/").slice(0, -1).some((d) => OURS.test(d) || d.startsWith("."))) continue; (isPhotoFile(it.file) ? photos : left).push(it); }
  photos.sort((a, b) => order.compare(a.path, b.path)); return { photos, left: left.map((x) => x.file.name) };
}

export async function walkHandle(dir, path = "", out = []) {
  const kids = []; for await (const [name, h] of dir.entries()) kids.push([name, h]);
  await Promise.all(kids.map(async ([name, h]) => { if (h.kind === "directory") { if (!OURS.test(name) && !name.startsWith(".")) await walkHandle(h, `${path}${name}/`, out); } else { try { out.push({ file: await h.getFile(), path: path + name }); } catch { /* gone since: skip it */ } } }));
  return out;
}
const readAll = (reader) => new Promise((ok) => { const out = []; const more = () => reader.readEntries((l) => { if (!l.length) ok(out); else { out.push(...l); more(); } }, () => ok(out)); more(); });
async function walkEntry(e, path, out) { if (e.isFile) await new Promise((ok) => e.file((file) => { out.push({ file, path: path + e.name }); ok(); }, ok)); else if (e.isDirectory && !OURS.test(e.name)) for (const k of await readAll(e.createReader())) await walkEntry(k, `${path}${e.name}/`, out); }

/** From a drop. dir is set when exactly one folder was dropped and this browser lets us save beside it. Call it inside the event. */
export function fromDrop(dt) {
  const items = [...(dt.items || [])].filter((i) => i.kind === "file"), handles = items.map((i) => i.getAsFileSystemHandle?.().catch(() => null)), entries = items.map((i) => i.webkitGetAsEntry?.()), plain = [...(dt.files || [])];
  return (async () => {
    const hs = handles.length && handles.every(Boolean) ? await Promise.all(handles) : [];
    if (hs.length && hs.every(Boolean)) { const out = [], dirs = hs.filter((h) => h.kind === "directory"); for (const h of hs) if (h.kind === "directory") await walkHandle(h, dirs.length > 1 || hs.length > 1 ? `${h.name}/` : "", out); else out.push({ file: await h.getFile(), path: h.name }); return { list: out, dir: hs.length === 1 && dirs.length === 1 ? dirs[0] : null, name: dirs[0]?.name || "" }; }
    if (entries.some(Boolean)) { const out = [], one = entries.length === 1 && entries[0]?.isDirectory; for (const e of entries.filter(Boolean)) await walkEntry(e, "", out); if (one) for (const o of out) o.path = o.path.split("/").slice(1).join("/"); return { list: out, dir: null, name: one ? entries[0].name : "" }; }
    return { list: plain.map((file) => ({ file, path: file.name })), dir: null, name: "" };
  })();
}
export function fromInput(files) { const l = [...files], root = l[0]?.webkitRelativePath?.split("/")[0] || ""; return { list: l.map((file) => ({ file, path: file.webkitRelativePath ? file.webkitRelativePath.split("/").slice(1).join("/") : file.name })), dir: null, name: root }; }
