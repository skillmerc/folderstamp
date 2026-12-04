// Pure file naming: a clean, safe name for each photo in the ZIP, and no two the same.

/** "Beach Day (1).JPG" -> "Beach Day (1)": the name without its extension and without any folder path. */
export function baseName(name) {
  const file = String(name ?? "").split(/[\\/]/).pop();
  const dot = file.lastIndexOf(".");
  return dot > 0 ? file.slice(0, dot) : file;
}

/** Safe on Windows, macOS and Linux: no reserved characters, no trailing dots or spaces, at most 120 characters. */
export function safeName(base) {
  let s = String(base).normalize("NFC").replace(/[\u0000-\u001f<>:"/\\|?*]+/g, "-").replace(/\s+/g, " ").trim();
  s = s.replace(/^-+/, "").replace(/[. -]+$/, "").slice(0, 120).replace(/[. -]+$/, "");
  if (!s || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s)) s = "photo" + (s ? "-" + s : "");
  return s;
}

/**
 * A namer for one batch: name(original, ext) gives "<base>.<ext>", then "<base>-2.<ext>", "<base>-3.<ext>" when the
 * name was already used in this ZIP. Case-insensitive, because Windows and macOS treat A.jpg and a.jpg as one file.
 * rename(index, original) may return a new base (Pro rename patterns); null keeps the original base.
 */
export function makeNamer({ rename = null } = {}) {
  const used = new Set();
  let index = 0;
  return function name(original, ext) {
    index++;
    const custom = rename ? rename(index, original) : null;
    const base = safeName(custom ?? baseName(original));
    let candidate = `${base}.${ext}`, n = 1;
    while (used.has(candidate.toLowerCase())) candidate = `${base}-${++n}.${ext}`;
    used.add(candidate.toLowerCase());
    return candidate;
  };
}
