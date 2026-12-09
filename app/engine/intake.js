// Pure rules for files as they come in (task 3011): photo, try, left out and why, and the count line. No DOM.
import { isPhoto } from "./format.js";

const HEIC = /\.(heic|heif)$/i, RAW = /\.(cr2|cr3|nef|arw|dng|raf|orf|rw2)$/i;
const SYSTEM = /^(\..*|thumbs\.db|desktop\.ini|ehthumbs\.db)$/i; // a folder's own clutter: ignored without a word
const base = (name) => String(name ?? "").split(/[\\/]/).pop();

/** One file: "ignore" (system clutter), "photo", "try" (HEIC: Safari can open it, Chrome cannot, so try first) or "no". */
export function sortFile(name, type = "") {
  const n = base(name);
  if (SYSTEM.test(n)) return "ignore";
  if (isPhoto(n, type)) return "photo";
  if (HEIC.test(n) || /^image\/hei[cf]/i.test(type)) return "try";
  return "no";
}

/** Why a file is left out: "heic", "raw" or "other". */
export function whyLeftOut(name, type = "") {
  const n = base(name);
  if (HEIC.test(n) || /^image\/hei[cf]/i.test(type)) return "heic";
  return RAW.test(n) ? "raw" : "other";
}

/** Can this browser open these? Tries up to `tries` files with open(file); true as soon as one opens. Never throws. */
export async function opensAny(files, open, tries = 3) {
  for (const f of Array.from(files ?? []).slice(0, tries)) {
    try { const b = await open(f); try { b?.close?.(); } catch { /* nothing to let go */ } return true; } catch { /* try the next one */ }
  }
  return false;
}

/** First item that opens, in order: { item, out } or null. */
export async function firstThatOpens(items, open) {
  for (const item of Array.from(items ?? [])) {
    try { return { item, out: await open(item) }; } catch { /* broken: try the next one */ }
  }
  return null;
}

const short = (n) => (n.length > 40 ? n.slice(0, 37) + "..." : n);
/** "a.pdf and b.tiff", "a.pdf, b.tiff, c.txt and 2 more": the first 3 names, then a count. */
export function nameList(names, t, show = 3) {
  const all = names.map((n) => short(base(n))), head = all.slice(0, show), more = all.length - head.length;
  if (more > 0) return t("tool.left.more", { list: head.join(", "), n: more });
  return head.length > 1 ? t("tool.left.and", { list: head.slice(0, -1).join(", "), last: head[head.length - 1] }) : head[0] || "";
}

/** One short line per reason, each naming its files. left: [{ name, why }]. The first line starts "Left out: ". */
export function leftOutLines(left, t) {
  const lines = [];
  for (const why of ["other", "raw", "heic"]) {
    const names = left.filter((f) => f.why === why).map((f) => f.name);
    if (names.length) lines.push(t(`tool.left.${why}${names.length === 1 ? ".one" : ""}`, { names: nameList(names, t) }));
  }
  if (lines.length) lines[0] = t("tool.left.lead") + lines[0];
  return lines;
}

/** Only photos that opened count as photos: { good, bad }. */
export function countParts(total, bad) {
  const b = Math.min(Math.max(0, bad | 0), Math.max(0, total | 0));
  return { good: Math.max(0, total | 0) - b, bad: b };
}
/** ["18 photos", could-not-open line or ""]; the count is "" when none opened (never "0 photos"). */
export function countWords(total, bad, t) {
  const c = countParts(total, bad);
  return [c.bad && !c.good ? "" : c.good === 1 ? t("tool.count.one") : t("tool.count", { n: c.good }), c.bad === 1 ? t("tool.count.badOne") : c.bad ? t("tool.count.bad", { n: c.bad }) : ""];
}
