// Pro parts of the engine: rename patterns with a preview, and saved templates. The gate (../gate.js PRO_FEATURES)
// decides who may use them; nothing here checks a licence. layoutLogo is Free and lives in watermark.js (re-exported
// here so older imports keep working).
import { makeNamer } from "./naming.js";
import { normaliseMark } from "./watermark.js";
import { findPreset, FITS } from "./sizes.js";
import { FORMATS } from "./format.js";
export { layoutLogo } from "./watermark.js";

const pad = (n, w) => String(n).padStart(w, "0");
const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}`;

/**
 * A rename pattern such as "{name}-{n}" or "listing-{n:3}" or "{date}-shop-{n:2}". Tokens: {name} the original name
 * without extension, {n} the photo's number in the batch, {n:3} the number padded to 3 digits, {date} today as
 * YYYY-MM-DD. Unknown tokens are kept as typed, without braces. Returns rename(index, original) for makeNamer, or
 * null for an empty pattern (original names are kept).
 */
export function renamePattern(pattern, { date = new Date(), start = 1 } = {}) {
  const p = String(pattern ?? "").trim().slice(0, 100);
  if (!p) return null;
  const day = isoDay(date);
  return (index, original) => {
    const n = index - 1 + start;
    const base = String(original ?? "").split(/[\\/]/).pop().replace(/\.[^.]+$/, "");
    return p.replace(/\{(\w+)(?::(\d{1,2}))?\}/g, (all, tok, width) => {
      if (tok === "name") return base;
      if (tok === "n") return width ? pad(n, Math.min(9, Number(width))) : String(n);
      if (tok === "date") return day;
      return tok;
    });
  };
}

/** The first `count` names the pattern makes for these files, exactly as the ZIP will hold them. */
export function previewNames(pattern, fileNames, ext = "jpg", { count = 3, date } = {}) {
  const name = makeNamer({ rename: renamePattern(pattern, { date }) });
  return Array.from(fileNames ?? []).slice(0, count).map((f) => name(f, ext));
}

// ---- saved templates ----
// Stored in this browser's localStorage under one key, as plain JSON:
// { "version": 1, "templates": [ { "name": "Etsy square", "saved": "2026-12-03T09:40:00.000Z",
//   "mark": { ...normaliseMark fields }, "export": { "preset", "fit", "longEdge", "format", "quality", "padColor" },
//   "logo": "data:image/png;base64,..." or null, "rename": "listing-{n:3}" } ] }
export const TEMPLATES_KEY = "folderstamp.templates.v1";
export const MAX_TEMPLATES = 30;
const MAX_LOGO_CHARS = 400_000; // a logo bigger than ~300 KB is not kept in the template (the browser's store is small)

export function cleanExport(e = {}) {
  const q = Math.round(Number(e.quality));
  return {
    preset: findPreset(e.preset) ? e.preset : "",
    fit: FITS.includes(e.fit) ? e.fit : "crop",
    longEdge: Math.max(0, Math.min(10000, Math.round(Number(e.longEdge) || 0))),
    format: e.format in FORMATS ? e.format : "jpg",
    quality: Number.isFinite(q) ? Math.min(100, Math.max(40, q)) : 85,
    padColor: /^#[0-9a-f]{6}$/i.test(e.padColor ?? "") ? e.padColor.toLowerCase() : "#ffffff",
  };
}

function cleanTemplate(t) {
  const name = String(t?.name ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
  if (!name) return null;
  const logo = typeof t.logo === "string" && /^data:image\/(png|jpeg|webp);base64,/.test(t.logo) && t.logo.length <= MAX_LOGO_CHARS ? t.logo : null;
  const saved = Number.isFinite(Date.parse(t.saved)) ? new Date(t.saved).toISOString() : new Date(0).toISOString();
  return { name, saved, mark: normaliseMark(t.mark), export: cleanExport(t.export), logo, rename: String(t.rename ?? "").slice(0, 100) };
}

/** Saved templates over a Storage-like object (localStorage in the browser, a Map-backed stub in tests). Never throws. */
export function makeTemplates(storage = globalThis.localStorage) {
  const read = () => {
    try {
      const raw = JSON.parse(storage?.getItem(TEMPLATES_KEY) || "null");
      if (!raw || raw.version !== 1 || !Array.isArray(raw.templates)) return [];
      return raw.templates.map(cleanTemplate).filter(Boolean).slice(0, MAX_TEMPLATES);
    } catch { return []; }
  };
  const write = (list) => {
    try { storage.setItem(TEMPLATES_KEY, JSON.stringify({ version: 1, templates: list })); return true; } catch { return false; }
  };
  return {
    list: () => read().map((t) => t.name),
    load: (name) => read().find((t) => t.name.toLowerCase() === String(name).trim().toLowerCase()) || null,
    /** Save (or replace, same name in any case) one template. false when the name is empty, the list is full or the store refuses. */
    save(name, { mark, export: exp, logo = null, rename = "" } = {}, now = new Date()) {
      const t = cleanTemplate({ name, saved: now.toISOString(), mark, export: exp, logo, rename });
      if (!t) return false;
      const list = read().filter((x) => x.name.toLowerCase() !== t.name.toLowerCase());
      if (list.length >= MAX_TEMPLATES) return false;
      return write([t, ...list]);
    },
    /** Remove one template by name (any case). Returns { template, index } so an Undo can put it back where it was, or null. */
    remove(name) {
      const list = read(), key = String(name ?? "").trim().toLowerCase(), index = list.findIndex((x) => x.name.toLowerCase() === key);
      if (index < 0) return null;
      const [template] = list.splice(index, 1);
      return write(list) ? { template, index } : null;
    },
    /** Undo a remove: put the template back at its old place, unless one with that name was saved since. */
    restore(removed) {
      const t = cleanTemplate(removed?.template);
      if (!t) return false;
      const list = read();
      if (list.some((x) => x.name.toLowerCase() === t.name.toLowerCase()) || list.length >= MAX_TEMPLATES) return false;
      list.splice(Math.max(0, Math.min(list.length, Number(removed.index) || 0)), 0, t);
      return write(list);
    },
  };
}
