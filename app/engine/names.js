// File names: safe everywhere, never two the same, and the Pro patterns. Pure.
import { makeNamer } from "./naming.js";
export { makeNamer };
const pad = (n, w) => String(n).padStart(w, "0");
const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}`;

/** The day a photo was taken, from its own notes ("2026:03:12 10:15:00"), else the day its file was last saved. */
export const dayOf = (p, now = new Date()) => { const m = /^((?:19|20)\d\d)\D(0[1-9]|1[0-2])\D(0[1-9]|[12]\d|3[01])/.exec(p?.date || ""), at = p?.file?.lastModified; return m ? m.slice(1).join("-") : isoDay(at ? new Date(at) : now); };

/** "listing-{n:3}", "{name}-{n}", "{date}-shop-{n:2}": returns rename(index, photo or its name), or null for an empty pattern. */
export function renamePattern(pattern, { date = new Date(), start = 1 } = {}) {
  const p = String(pattern ?? "").trim().slice(0, 100); if (!p) return null;
  return (index, photo) => { const n = index - 1 + start, base = String(photo?.name ?? photo ?? "").split(/[\\/]/).pop().replace(/\.[^.]+$/, "");
    return p.replace(/\{(\w+)(?::(\d{1,2}))?\}/g, (all, tok, width) => (tok === "name" ? base : tok === "n" ? (width ? pad(n, Math.min(9, Number(width))) : String(n)) : tok === "date" ? dayOf(photo, date) : tok)); };
}
export function previewNames(pattern, files, ext = "jpg", { count = 3, date } = {}) { const name = makeNamer({ rename: renamePattern(pattern, { date }) }); return Array.from(files ?? []).slice(0, count).map((f) => name(f, ext)); }

/** A path for each photo, keeping its folders: next(photo, ext, sub) gives ["May", "IMG_1.jpg"]. A pattern counts across the whole batch. */
export function makePaths(pattern) {
  const rename = renamePattern(pattern), rooms = new Map(), numbers = new Map();
  return (photo, ext, sub = "") => { const dirs = [sub, ...String(photo.path || "").split("/").slice(0, -1)].filter(Boolean), room = dirs.join("/"); if (!numbers.has(photo)) numbers.set(photo, numbers.size + 1);
    if (!rooms.has(room)) rooms.set(room, makeNamer({ rename: rename ? (i, o) => rename(numbers.get(o), o) : null })); const namer = rooms.get(room); return [...dirs, namer(rename ? photo : photo.name, ext)]; };
}
