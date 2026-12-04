// The batch: one photo at a time through decode, draw and encode, into the ZIP. The browser hands in the three steps
// (createImageBitmap, a canvas, convertToBlob); the tests hand in stubs. One photo at a time keeps memory flat, so a
// folder of 200 large photos never holds more than one decoded image. Each failure is kept with a plain reason and
// the rest of the batch carries on.
import { layoutMark, normaliseMark } from "./watermark.js";
import { layoutLogo } from "./watermark.js";
import { planSize } from "./sizes.js";
import { stripMetadata } from "./metadata.js";
import { outputFormat } from "./format.js";
import { makeNamer } from "./naming.js";
import { createZip } from "./zip.js";

export const FREE_BATCH = 10; // Free: 10 photos a batch (app.config.js freeIncludes says so); gate.js FREE_LIMIT matches

/** Which photos run: Free takes the first FREE_BATCH and reports the rest as left out (never silently dropped). */
export function planBatch(files, pro, max = FREE_BATCH) {
  const list = Array.from(files ?? []);
  if (pro || list.length <= max) return { run: list, left: [] };
  return { run: list.slice(0, max), left: list.slice(max) };
}

/**
 * Everything a single photo needs, worked out without touching pixels.
 * settings: { longEdge, preset, fit, padColor, format, quality, mark, logo: { width, height } | null }; nudge: { x, y } | null.
 * The text mark is laid out when mark.kind is "text", the logo when it is "logo".
 */
export function planPhoto(src, settings, measure, nudge = null) {
  const size = planSize(src.width, src.height, { preset: settings.preset, fit: settings.fit, longEdge: settings.longEdge });
  const logoKind = settings.mark?.kind === "logo";
  const mark = logoKind ? null : layoutMark(size.width, size.height, settings.mark, measure, nudge);
  const logo = logoKind ? layoutLogo(size.width, size.height, settings.logo, settings.mark, nudge) : null;
  const fmt = outputFormat(settings.format, settings.quality);
  return { ...size, padColor: /^#[0-9a-f]{6}$/i.test(settings.padColor ?? "") ? settings.padColor : "#ffffff", mark, logo, fmt };
}

/**
 * Run a batch. files: [{ name, ... }]; steps: { decode(file) -> { width, height, source, close? },
 * render(source, plan) -> canvas-like, encode(canvas, fmt) -> Uint8Array, measure? }.
 * onProgress({ done, total, name }) after each photo; isCancelled() is checked between photos.
 * nudgeOf(file) gives that photo's nudge (Pro) or null. Every encoded file goes through stripMetadata, so no output
 * carries EXIF, GPS, XMP or IPTC blocks. Returns { parts, names, failed: [{ name, reason }], cancelled, locationRemoved }.
 */
export async function runBatch(files, settings, steps, { onProgress = () => {}, isCancelled = () => false, rename = null, date, nudgeOf = () => null } = {}) {
  const cfg = { ...settings, mark: normaliseMark(settings.mark) };
  const zip = createZip({ date }), name = makeNamer({ rename }), names = [], failed = [];
  let done = 0, cancelled = false;
  for (const file of files) {
    if (isCancelled()) { cancelled = true; break; }
    let img = null;
    try {
      img = await steps.decode(file);
      const plan = planPhoto(img, cfg, steps.measure, nudgeOf(file));
      const canvas = await steps.render(img.source, plan);
      const bytes = stripMetadata(await steps.encode(canvas, plan.fmt));
      const out = name(file.name, plan.fmt.ext);
      zip.add(out, bytes);
      names.push(out);
    } catch (e) {
      failed.push({ name: file.name, reason: plainReason(e) });
    } finally {
      try { img?.close?.(); } catch { /* already released */ }
    }
    done++;
    onProgress({ done, total: files.length, name: file.name });
  }
  return { parts: names.length ? zip.finish() : [], names, failed, cancelled, locationRemoved: true };
}

/** A sentence a person can act on, never a stack trace. */
export function plainReason(e) {
  const m = String(e?.message || e || "");
  if (/memory|allocation|too large|exceeds/i.test(m)) return "This photo is too large for the browser to open. Try a smaller copy.";
  if (/4 GB|too many files/i.test(m)) return "The ZIP is full. Download this batch, then do the rest in a second one.";
  if (/decode|source image|InvalidStateError|EncodingError|not.*image/i.test(m)) return "This file could not be opened as a photo. It may be damaged.";
  return "This photo could not be processed.";
}
