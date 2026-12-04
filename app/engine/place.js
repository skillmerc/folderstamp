// Pure placement: where a box (a line of text or a logo) sits on a photo. Two ways to say it:
// - the 9-point grid with one margin in percent of the short edge (Free), or
// - exact placement (Pro): the gap from the anchor side in percent of the photo's width (x) and height (y), so one
//   setting lands the mark in the same relative place on portrait and landscape photos.
// A per-photo nudge (Pro) moves one photo's mark by a percent of its width and height. The box never leaves the photo.

const clamp = (n, lo, hi, d = lo) => { const v = Number(n); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };

/** { x, y } as percents, each -50 to 50; anything else reads as no nudge. */
export function cleanNudge(n) {
  return { x: clamp(n?.x, -50, 50, 0), y: clamp(n?.y, -50, 50, 0) };
}

/**
 * Centre of a boxW x boxH box on a width x height photo.
 * place: { position: "tl".."br", exact, offsetX, offsetY, margin }, nudge: { x, y } in percent.
 */
export function placeBox(width, height, boxW, boxH, place, nudge) {
  const short = Math.min(width, height);
  const gapX = place.exact ? (width * clamp(place.offsetX, 0, 45, 4)) / 100 : (short * clamp(place.margin, 0, 20, 3)) / 100;
  const gapY = place.exact ? (height * clamp(place.offsetY, 0, 45, 4)) / 100 : (short * clamp(place.margin, 0, 20, 3)) / 100;
  const [v, h] = place.position || "br";
  let x = h === "l" ? gapX + boxW / 2 : h === "r" ? width - gapX - boxW / 2 : width / 2;
  let y = v === "t" ? gapY + boxH / 2 : v === "b" ? height - gapY - boxH / 2 : height / 2;
  const n = cleanNudge(nudge);
  x += (width * n.x) / 100; y += (height * n.y) / 100;
  // keep the whole box on the photo (a box wider than the photo stays centred)
  x = boxW >= width ? width / 2 : Math.min(width - boxW / 2, Math.max(boxW / 2, x));
  y = boxH >= height ? height / 2 : Math.min(height - boxH / 2, Math.max(boxH / 2, y));
  return { x: Math.round(x), y: Math.round(y) };
}

/** Per-photo nudges kept by photo key (its path in the batch). Zero nudges are not stored. */
export function makeNudges() {
  const map = new Map();
  return {
    get: (key) => map.get(key) || null,
    set(key, n) { const c = cleanNudge(n); if (c.x || c.y) map.set(key, c); else map.delete(key); return c; },
    clear: () => map.clear(),
    get size() { return map.size; },
  };
}
