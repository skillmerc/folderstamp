// What a photo says about itself, as the words of its mark: the day, the time, the town. Only what is in the file: a photo
// without a date gets none, and the day the file was copied never stands in for it. Pure (test/told.test.mjs).

/** What can be printed: d day, t time, p town. Time never goes without its day. */
export const TOLD = Object.freeze(["d", "dt", "dp", "dtp", "p"]);
/** How a day is written. "" is the way of the browser's own language. */
export const DAYS = Object.freeze(["", "iso", "dmy", "mdy", "film"]);

/** Letters that run from right to left. A canvas has to be told. */
export const TURNED = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/; // not fe0f: it stands behind every coloured heart

/** Our samples in a page's order: where the date is printed, the one without a date comes last. */
export const shelved = (list, mark) => (mark?.told ? [...list].sort((a, b) => !a.date - !b.date) : list);

/** "2026:03:12 09:41:00" as numbers. null when there is no real day in it: many cameras write zeros until their clock is set. */
export function dayOf(date) {
  const m = /^(\d{4}):(\d\d):(\d\d)(?:[ T](\d\d):(\d\d))?/.exec(date || ""); if (!m) return null; const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const real = new Date(Date.UTC(y, mo - 1, d)); if (y < 1800 || real.getUTCMonth() !== mo - 1 || real.getUTCDate() !== d) return null; return { y, mo, d, h: h < 24 && mi < 60 ? h : null, mi };
}

const two = (n) => String(n).padStart(2, "0");
/** The line for one photo, or "". p: { date, town }; lang: only the tests name one. */
export function toldLine(p, { told = "", day = "" } = {}, lang) {
  const at = told.includes("d") ? dayOf(p.date) : null, say = (o) => new Intl.DateTimeFormat(lang, { ...o, timeZone: "UTC" }).format(Date.UTC(at.y, at.mo - 1, at.d, at.h || 0, at.mi || 0)).replace(/[\u00a0\u202f]/g, " ");
  const date = !at ? "" : day === "iso" ? `${at.y}-${two(at.mo)}-${two(at.d)}` : day === "dmy" ? `${two(at.d)}/${two(at.mo)}/${at.y}` : day === "mdy" ? `${two(at.mo)}/${two(at.d)}/${at.y}` : day === "film" ? `'${two(at.y % 100)} ${at.mo} ${at.d}` : say({ dateStyle: "medium" });
  const time = !at || at.h === null || !told.includes("t") ? "" : day ? `${two(at.h)}:${two(at.mi)}` : say({ timeStyle: "short" });
  const when = [date, time].filter(Boolean).join(day ? " " : ", "), turned = TURNED.test(when) ? "\u2067" + when + "\u2069" : when;
  return [turned, told.includes("p") ? p.town : ""].filter(Boolean).join(" \u00b7 ");
}
