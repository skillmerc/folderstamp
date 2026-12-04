// Pure output choice: which file type and quality each photo is saved as.

export const FORMATS = Object.freeze({
  jpg: { mime: "image/jpeg", ext: "jpg", lossy: true, label: "JPG" },
  png: { mime: "image/png", ext: "png", lossy: false, label: "PNG" },
  webp: { mime: "image/webp", ext: "webp", lossy: true, label: "WebP" },
});

/** { mime, ext, quality }: quality is 0.4 to 1 for JPG and WebP (from a 40 to 100 slider), undefined for PNG. */
export function outputFormat(choice = "jpg", qualityPct = 85) {
  const f = FORMATS[String(choice).toLowerCase()] || FORMATS.jpg;
  const q = Math.min(100, Math.max(40, Math.round(Number(qualityPct) || 85)));
  return { mime: f.mime, ext: f.ext, quality: f.lossy ? q / 100 : undefined };
}

const IMAGE_EXT = /\.(jpe?g|png|webp|gif|bmp|avif)$/i;
/** True for files the browser can open as a photo. HEIC and RAW files are refused with a plain reason. */
export function isPhoto(name, type = "") {
  if (/^image\/(jpeg|png|webp|gif|bmp|avif)$/i.test(type)) return true;
  return IMAGE_EXT.test(String(name));
}
export function whyNotPhoto(name) {
  if (/\.(heic|heif)$/i.test(name)) return "This is an iPhone HEIC photo, which browsers cannot open yet. On the iPhone, share it as JPG, or set Settings, Camera, Formats to Most Compatible, then add it again.";
  if (/\.(cr2|cr3|nef|arw|dng|raf|orf|rw2)$/i.test(name)) return "RAW files need converting to JPG first.";
  return "Not a photo this browser can open.";
}
