// The studio: your photos on a wall, your name in one field under them, one button to save. The screen is the finished
// result, live. Words: strings.js. Parts: wall.js, viewer.js, panel.js, save.js, intake.js, ../engine.
import { h, icon, canvas, isPhone, calmMotion, into } from "./ui.js";
import { createWall } from "./wall.js";
import { createViewer } from "./viewer.js";
import { createPanel } from "./panel.js";
import { fromDrop, fromInput, walkHandle, sortIn } from "./intake.js";
import { canPickFolder, mayWrite, toFolder, toZip, toDownload, toShare, likesShare, EACH } from "./save.js";
import { cleanMark, hasMark, markRatio, rasterMark, drawMark, fontCss, dayLook, FONTS } from "../engine/mark.js";
import { compose, untouched, DEFAULT_OUT, typeFor } from "../engine/compose.js";
import { findPreset, FITS, SIZE_PRESETS } from "../engine/sizes.js";
import { headOf, openPhoto, toBlob } from "../engine/work.js";
import { cameraLine } from "../engine/head.js";
import { toldLine, dayOf, shelved, TOLD } from "../engine/told.js";
import { makePool, crew } from "../engine/pool.js";
import { makePaths } from "../engine/names.js";
import { readLogo } from "../engine/logo.js";
import { isHeicName } from "../engine/heic.js";
import { SAMPLES, sampleLum } from "../samples.js";
import { t } from "../strings.js";

const KEY = "folderstamp.studio.v2", MARKS = "folderstamp.marks.v2", LOGO_MAX = 420000;
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const appleTouch = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const bucket = (w) => 2 ** Math.min(12, Math.max(6, Math.ceil(Math.log2(Math.max(1, w)))));

export function cleanOut(o = {}) {
  o = o && typeof o === "object" ? o : {}; const q = Math.round(Number(o.quality));
  return { preset: findPreset(o.preset) ? o.preset : "", fit: FITS.includes(o.fit) ? o.fit : DEFAULT_OUT.fit, pad: /^#[0-9a-f]{6}$/i.test(o.pad ?? "") ? o.pad : DEFAULT_OUT.pad, type: ["same", "jpg", "png", "webp"].includes(o.type) ? o.type : "same",
    quality: q >= 40 && q <= 100 ? q : DEFAULT_OUT.quality, names: String(o.names ?? "").slice(0, 100), extra: Array.isArray(o.extra) ? SIZE_PRESETS.map((p) => p.id).filter((id) => o.extra.includes(id)) : [], owner: o.owner !== false };
}
/** A mark as a link and back. Only words and settings: a logo stays on the device. The part after # never reaches a server. */
export const markToLink = (mark, base) => `${base}#mark=${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(mark)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
/** The front page with a friend's name on every photo. The name comes after the #: no server sees it. */
export const nameToLink = (name, home) => `${home}?utm_source=friend#for=${encodeURIComponent(name.trim().replace(/\s+/g, " ")).replace(/[!'()*.~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
export function markFromLink(hash) { try { const who = /^#for=(.+)$/.exec(hash)?.[1]; if (who) { const n = decodeURIComponent(who).replace(/[\u0000-\u001f\u007f\u2028-\u202e\u2066-\u2069]/g, "").trim().slice(0, 60).trim(); return n ? cleanMark({ text: `\u00a9 ${n}` }) : null; } const s = /^#mark=([\w-]+)$/.exec(hash)?.[1]; return s ? cleanMark(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))))) : null; } catch { return null; } }

/** opts: { start (page defaults: only, mark, out, plain, open, wantLogo, lead: "size" | "type" | "clean"), isPro(), onNeedPro(), onAdd(), onFinish(), onName(name, fontCss), onPhotos(has), link, home, friend (the link carried a name a friend typed), page: { url, says } } */
export function mountStudio(root, opts) {
  const kept = read(KEY) || {}, first = opts.start || {}, guest = !!(opts.fromLink && (kept.mark?.text || kept.logo)); // a colleague's link never replaces the setup this person already has
  const S = { mark: cleanMark(first.only ? first.mark : kept.mark), out: cleanOut(first.only ? first.out : kept.out), logo: null, copy: first.copy ?? kept.copy !== false, photos: [], own: false, dir: null, folder: "", dest: kept.dest === "zip" || kept.dest === "folder" ? kept.dest : "", saving: null, shared: null, lead: first.lead || "" };
  const pool = makePool(...crew(navigator, appleTouch)), pics = new Map(), probe = canvas(4, 4).getContext("2d"); let version = 1, D = null, m = { ratio: 0, isLogo: false, infoRatio }, seq = 0, webp = true, undo = null, noteTimer = 0;
  canvas(1, 1).toBlob((b) => { webp = b?.type === "image/webp"; }, "image/webp");

  // ---- the mark, measured and drawn ----
  function infoRatio(text) { return markRatio(probe, { text, font: "typed" }, null); }
  let demo = null; const logoNow = () => S.logo || (demo && !S.own && !S.mark.text ? demo : null), inkLogo = () => { const l = logoNow(); return l && { ...l, tint: l.mono && (l.grey || S.mark.color !== "auto") }; };
  const drawn = (q, b) => rasterMark(canvas, D.told ? { ...D, text: q.words } : D, inkLogo(), q.tone, b, { shadow: D.look !== "frame" });
  function pic(q, width) { const b = bucket(width), key = `${q.tone} ${b} ${q.words}`; let p = pics.get(key); if (!p) { if (pics.size > 500) pics.clear(); pics.set(key, (p = drawn(q, b))); } return p; }
  function infoPic(i, width) { const b = bucket(width), key = `${i.text} ${i.light} ${b}`; let p = pics.get(key); if (!p) pics.set(key, (p = rasterMark(canvas, { text: i.text, font: "typed" }, null, i.light ? "#a8a8b2" : "#6b6b75", b, { shadow: false }))); return p; }
  /** With the date or the town on it, every photo has words of its own, so a mark of its own shape. words: undefined when they all wear the same. */
  function lay(p, mark, out = S.out) { if (!mark.told) return compose(p, mark, out, m); const words = [mark.text.trim(), toldLine({ date: p.date, town: p.by }, mark)].filter(Boolean).join(" \u00b7 "), own = { ...mark, text: words }, l = logoNow(); return Object.assign(compose(p, own, out, { ...m, ratio: words || l ? markRatio(probe, own, l) : 0 }), { words }); }
  function plan(p, mark = D, out = S.out) { if (mark !== D || out !== S.out) return lay(p, mark, out); if (p.v !== version) { p.plan = lay(p, D, out); p.v = version; } return p.plan; }
  function paint(ctx, q, k) { if (q.boxes.length) drawMark(ctx, q.boxes, pic(q, q.boxes[0].w * k), q.strength, k, q.clip); if (q.info) drawMark(ctx, [q.info.box], infoPic(q.info, q.info.box.w * k), 100, k); }
  // What the wall wears: your mark, or on our own photos a stand-in until you type.
  const demoName = () => (S.copy ? "\u00a9 " : "") + t("demo.name");
  const measure = (mark = S.own || first.plain || hasMark(S.mark, logoNow()) ? S.mark : { ...S.mark, text: demoName() }) => { pics.clear(); D = mark; const l = logoNow(); m = { ratio: hasMark(D, l) ? markRatio(probe, D, l) : 0, isLogo: !!l, infoRatio }; };
  function changed({ look = false } = {}) { version++; measure(); wall.repaint(); if (viewer.isOpen) viewer.draw(); if (S.lead) paintLead(); if (panel.isOpen && look) panel.looks(); opts.onName?.(S.mark.text.replace(/^\s*\u00a9\s*/, "").trim(), S.mark.font); keep(); }
  let keepTimer = 0; const keep = () => { clearTimeout(keepTimer); keepTimer = setTimeout(() => { if (!first.only && !guest) write(KEY, { mark: S.mark, out: S.out, copy: S.copy, dest: S.dest, logo: S.logo?.url && S.logo.url.length < LOGO_MAX ? { url: S.logo.url, mono: S.logo.mono, grey: S.logo.grey } : null }); }, 250); };
  async function wantFont(id, text = `${S.mark.text || "Name"} 0`) { try { await document.fonts.load(fontCss(id, 40), text); } catch { /* the system font stands in */ } }
  const lettering = () => Promise.all([wantFont(S.mark.font), S.mark.look === "frame" && wantFont("typed", "Canon f/2 1/125s")]), family = (id) => /"([^"]+)"/.exec(fontCss(id, 10))[1];
  // On a slow line a letter file can land after the first drawing: what was drawn with stand-in letters is drawn again.
  document.fonts.addEventListener?.("loadingdone", (e) => { const mine = [family(S.mark.font), family("typed")]; /* typed: the camera settings */ if ([...(e.fontfaces || [])].some((f) => mine.includes(f.family.replace(/"/g, "")))) changed(); });
  // Every letter file, once the page is at rest: the internet may go off next, and Safari does not look for them in the offline copy yet.
  function everyLetter() { const go = () => (window.requestIdleCallback || ((f) => setTimeout(f, 500)))(() => { for (const f of document.fonts) if (f.status === "unloaded") f.load().catch(() => {}); }); if (document.readyState === "complete") go(); else addEventListener("load", go, { once: true }); }

  // ---- the screen ----
  const count = h("p.crowd__count"), told = h("p.crowd__told", { role: "status", hidden: true }), crowd = h("div.crowd", { hidden: true }, count, told, h("span.crowd__acts", null, h("button.btn", { type: "button", onclick: () => pick.click() }, icon("plus", 18), t("crowd.add")), h("button.btn.btn--quiet", { type: "button", onclick: startOver }, t("crowd.over"))));
  const wallBox = h("ul.wall", { "aria-label": t("wall.label") });
  const pick = h("input", { type: "file", multiple: true, accept: "image/*,.heic,.heif", hidden: true, onchange: () => { const g = fromInput(pick.files); pick.value = ""; add(g); } }), pickDir = h("input", { type: "file", webkitdirectory: true, multiple: true, hidden: true, onchange: () => { const g = fromInput(pickDir.files); pickDir.value = ""; add(g); } }), pickLogo = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/svg+xml", hidden: true, onchange: () => { const f = pickLogo.files[0]; pickLogo.value = ""; if (f) setLogo(f); } });
  const logoBtn = h("button.dock__logo", { type: "button", onclick: () => (S.logo ? dropLogo() : pickLogo.click()) });
  const copyBtn = h("button.dock__copy", { type: "button", title: t("dock.copy"), "aria-label": t("dock.copy"), onclick: () => { S.copy = !S.copy; typed(true); name.focus(); } }, "\u00a9");
  const name = h("input.dock__name", { type: "text", id: "your-name", maxLength: 76, autocomplete: "off", spellcheck: false, enterkeyhint: "done", placeholder: t("dock.name"), "aria-label": t("dock.nameLabel"), oninput: () => typed(false), onkeydown: (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); name.blur(); } } });
  const tune = h("button.dock__tune", { type: "button", "aria-expanded": "false", "aria-controls": "adjust", title: t("adj.title"), onclick: () => showPanel(!panel.isOpen) }, icon("tune"), h("span", null, t("adj.title")));
  const goText = h("span"), go = h("button.go", { type: "button", onclick: () => { const at = performance.now(); if (at - (S.pressed ?? -1e6) < 800) return; S.pressed = at; if (S.saving) S.saving.abort(); else if (S.shared) share(); else if (S.own) save(S.dest); else pick.click(); } }, h("i.go__bar"), goText), more = h("button.go.go--more", { type: "button", hidden: true, "aria-haspopup": "menu", "aria-expanded": "false", "aria-label": t("save.how"), onclick: () => showMenu(menu.hidden) }, icon("chevron", 20));
  const menu = h("div.menu", { role: "menu", hidden: true }), note = h("div.note", { role: "status", "aria-live": "polite", hidden: true });
  const orFolder = h("button.dock__folder", { type: "button", onclick: chooseFolder }, icon("folder", 20), t("dock.folder"));
  // On a page for one job the field holds that job first (the new size, the file type, what comes out), and a name is one press away.
  const leadBox = h("div.dock__lead", { hidden: true }), leadAdd = h("button.dock__add", { type: "button", hidden: true, onclick: () => { S.lead = ""; paintLead(); changed(); settle(); name.focus(); } }, icon("plus", 18), h("span.is-long", null, t("lead.name")), h("span.is-short", { "aria-hidden": "true" }, t("lead.nameShort")));
  const dock = h("div.dock", { role: "region", "aria-label": t("dock.label") }, note, h("div.dock__row", null, h("div.dock__field", null, leadBox, leadAdd, logoBtn, copyBtn, name, tune), h("div.dock__go", null, orFolder, go, more, menu)));
  const veil = h("div.veil", { hidden: true }, h("p", null, t("drop.photos")));
  const panel = createPanel({ t, state: () => S, isPro: opts.isPro, needPro: () => { showPanel(false); opts.onNeedPro(); }, hasWords: () => !!S.mark.text.trim() || !S.logo || !!S.mark.told, firstTwo: () => (S.own ? good().slice(0, 2) : []),
    set(part, c) { if (part === "place") { S.mark = cleanMark({ ...S.mark, place: c }); for (const p of S.photos) p.spot = null; } else if (part === "mark") { S.mark = cleanMark({ ...S.mark, ...c }); if (c.font) wantFont(c.font).then(() => changed({ look: true })); } else { S.out = cleanOut({ ...S.out, ...c }); } settle(); changed({ look: part !== "out" }); if (c.told) whereabouts(); },
    preview(c, look) { const p = (viewer.isOpen && viewer.photo) || S.photos.find((x) => x.ready && x.src && x.w > x.h) || S.photos[0]; if (p) previewLook(c, p, look); },
    send: () => { showPanel(false); sendMark(); }, marks: { list: () => (read(MARKS) || []).map((x) => x.name), save(n) { n = String(n).trim().slice(0, 40); if (!n) return false; const l = (read(MARKS) || []).filter((x) => x.name.toLowerCase() !== n.toLowerCase()); return write(MARKS, [{ name: n, mark: S.mark, out: S.out, logo: S.logo?.url ? { url: S.logo.url, mono: S.logo.mono, grey: S.logo.grey } : null }, ...l].slice(0, 40)); },
      async load(n) { const x = (read(MARKS) || []).find((k) => k.name === n); if (!x) return; S.mark = cleanMark(x.mark); S.out = cleanOut(x.out); S.logo = null; if (x.logo) await logoFrom(x.logo); await wantFont(S.mark.font); fillName(); paintLogo(); settle(); changed({ look: true }); panel.draw(); whereabouts(); }, remove(n) { write(MARKS, (read(MARKS) || []).filter((x) => x.name !== n)); } } });
  const viewer = createViewer({ t, plan, paint, look: () => S.mark.look, list: () => S.photos.filter((p) => !p.bad), foot: () => (isPhone() ? (panel.isOpen ? panel.el.offsetHeight - 40 : 0) : dock.offsetHeight + 34), tile: (p) => wall.el(p), canRemove: (p) => !p.sample, onRemove: remove, big,
    onSpot(p, spot) { p.spot = spot; p.v = 0; wall.update(p); settle(); }, onAll(spot) { S.mark = cleanMark({ ...S.mark, place: spot }); for (const p of S.photos) p.spot = null; settle(); changed(); if (panel.isOpen) panel.draw(); }, closed(p) { if (p) wall.focus(p); } });
  const wall = createWall(wallBox, { t, plan, paint, chip, few: () => (S.own ? 0 : opts.friend ? 1 : 2), onOpen: (p) => { if (!p.bad) { showPanel(false); viewer.open(p); } }, onRemove: remove, room: (least = 260) => Math.max(least, innerHeight - wallBox.getBoundingClientRect().top - scrollY - dock.offsetHeight - (isPhone() ? 24 : 56)) });
  const stood = isPhone() && root.querySelector(":root:not(.is-late) .first"); root.replaceChildren(crowd, stood || "", wallBox, viewer.el, panel.el, dock, veil, pick, pickDir, pickLogo);
  new ResizeObserver(() => root.style.setProperty("--dock-h", `${dock.lastChild.offsetHeight}px`)).observe(dock.lastChild);

  /** The photo as it already stands on the wall, so nothing is asked for twice (or with the internet off). */
  function photoOf(p) {
    const i = wall.el(p)?.querySelector("img"); if (i?.complete && i.naturalWidth) return i; if (p.src) return p.im || (p.im = Object.assign(new Image(), { src: p.src }));
    const soon = new Image(); p.looked?.then(() => p.src && soon.dispatchEvent(new Event("load")), () => {}); return soon; // still being opened: everybody who asked is called back when it is
  }
  function previewLook(c, p, look, change) {
    if (!change && (!hasMark(D, logoNow()) || lay(p, D).words === "")) return withName(demoName(), () => previewLook(c, p, look)); const x = c.getContext("2d"), was = D, tiny = c.width < 260; // the little ones exaggerate, so each look can be told apart at a glance
    if (D.look !== look || tiny || change) { D = { ...D, look, ...change, ...(tiny && { place: D.place === "auto" ? "br" : D.place, size: { corner: 92, across: 88, repeat: 78, frame: 100 }, strength: { corner: 100, across: 82, repeat: 66, frame: 100 }, camera: false }) }; pics.clear(); }
    const q = lay(p, D), k = Math.max(c.width / q.W, c.height / q.H), end = () => { if (D !== was) { D = was; pics.clear(); } }; x.clearRect(0, 0, c.width, c.height);
    const img = photoOf(p); if (!img.complete || !img.naturalWidth) { img.addEventListener("load", () => previewLook(c, p, look, change), { once: true }); end(); return; }
    const kk = look === "frame" ? Math.min(c.width / q.W, c.height / q.H) * 0.98 : k; x.save(); x.translate((c.width - q.W * kk) / 2, look === "corner" ? c.height - q.H * kk : (c.height - q.H * kk) / 2); if (q.ground) { x.fillStyle = q.ground; x.fillRect(0, 0, q.W * kk, q.H * kk); }
    const r = img.naturalWidth / p.w, d = q.draw; x.drawImage(img, d.sx * r, d.sy * r, d.sw * r, d.sh * r, d.dx * kk, d.dy * kk, d.dw * kk, d.dh * kk); paint(x, q, kk); x.restore(); end();
  }
  /** The same for one way to print the day. */
  const previewDay = (c, p, told, day) => { const f = dayLook(D, day), go = () => previewLook(c, p, "corner", { told, ...f }); if (day === "film" && !document.fonts.check(fontCss("film", 40), "0")) wantFont("film", "0").then(go); else go(); };
  /** A square cut of the photo round its mark: how the spot was chosen. */
  function closeup(c, p) {
    if (!hasMark(D, logoNow()) || D.look !== "corner") return withName(D.text.trim() || demoName(), () => closeup(c, p), { look: "corner" }); const q = lay(p, D), b = q.boxes[0], x = c.getContext("2d"), img = photoOf(p); if (!img.complete || !img.naturalWidth) { img.addEventListener("load", () => closeup(c, p), { once: true }); return; }
    const side = Math.min(q.W, q.H, Math.max(b.w * 1.3, 0.62 * Math.min(q.W, q.H))), cx = Math.min(q.W - side / 2, Math.max(side / 2, b.x)), cy = Math.min(q.H - side / 2, Math.max(side / 2, b.y)), k = c.width / side, r = img.naturalWidth / p.w, d = q.draw; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.save(); x.translate(-(cx - side / 2) * k, -(cy - side / 2) * k); x.imageSmoothingQuality = "high"; x.drawImage(img, d.sx * r, d.sy * r, d.sw * r, d.sh * r, d.dx * k, d.dy * k, d.dw * k, d.dh * k); paint(x, q, k); x.restore();
  }
  function withName(text, fn, change) { measure({ ...S.mark, text, ...change }); try { fn(); } finally { measure(); } }

  // ---- a page for one job ----
  let leadSel = null; const ext = (n) => (/\.([a-z0-9]{2,5})$/i.exec(n)?.[1] || "").toLowerCase().replace("jpeg", "jpg"), typeName = (x) => (x === "webp" ? "WebP" : x.toUpperCase());
  function paintLead() {
    dock.classList.toggle("is-lead", !!S.lead); leadBox.hidden = leadAdd.hidden = !S.lead; if (!S.lead) { leadSel = null; return; } const size = S.lead === "size", day = S.lead === "date", now = size ? S.out.preset : day ? (S.mark.day === "film" ? "film" : S.mark.told) : S.out.type;
    if (S.lead === "clean") { if (!leadBox.firstChild) leadBox.replaceChildren(icon("check", 20), h("span.dock__say", null, h("span.is-long", null, t("lead.clean")), h("span.is-short", null, t("lead.cleanShort")))); return; } if (leadSel) { if (leadSel.value !== now) leadSel.value = now; return; }
    const list = day ? [...TOLD, "film"].map((x) => [x, t(`told.${x}`)]) : size ? [...SIZE_PRESETS.map((x) => [x.id, t(`size.${x.id}`)]), ["", t("size.same")]] : [...["jpg", "png", "webp"].map((x) => [x, t("lead.save", { type: typeName(x) })]), ["same", t("lead.keep")]];
    leadSel = h("select.dock__pick", { "aria-label": t(size ? "lead.size" : day ? "adj.told" : "lead.type"), onchange: () => { const v = leadSel.value; if (day) return setDay(v === "film" ? "d" : v, v === "film" ? v : S.mark.day === "film" ? "" : S.mark.day); S.out = cleanOut({ ...S.out, ...(size ? { preset: v } : { type: v }) }); settle(); changed(); if (panel.isOpen) panel.draw(); } }, list.map(([v, text]) => h("option", { value: v }, text))); leadSel.value = now; leadBox.replaceChildren(leadSel);
  }
  /** What each photo says on a page for one job: only what was read from it. The shop photos stand in for iPhone ones where the job is HEIC. */
  function chip(p, q) {
    if (!S.lead || !p.ready || p.bad) return null; if (S.lead === "date") return S.mark.told.includes("d") && !dayOf(p.date) ? { text: t("chip.noDate") } : null; if (S.lead === "size") { const from = `${p.w} \u00d7 ${p.h}`, to = `${q.W} \u00d7 ${q.H}`; const tiny = `${Math.max(q.W, q.H)} px`; return from === to ? { text: t("chip.kept", { from }), short: from, tiny } : { text: from, to, short: to, tiny }; }
    if (S.lead === "type") { const a = p.sample ? "heic" : ext(p.name), b = S.out.type === "same" ? a : S.out.type; return a && a !== b ? { text: typeName(a), to: typeName(b), short: typeName(b) } : null; }
    const got = [p.gps && (p.where || t("chip.place")), p.date && (when(p.date) || t("chip.date")), cameraLine(p.camera).split("   ")[0]].filter(Boolean).join(", "), up = got.charAt(0).toUpperCase() + got.slice(1); const place = t("chip.place"), day = when(p.date).split(",")[0];
    return got ? { text: up, short: up.split(", ")[0], tiny: p.gps ? [p.town, place[0].toUpperCase() + place.slice(1)] : [day.replace(/^\d+ /, ""), day.slice(0, -5)], out: true } : null;
  }
  const when = (d) => { const m = /^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d)/.exec(d); return m && +m[2] ? `${+m[3]} ${new Date(2000, m[2] - 1, 1).toLocaleDateString("en", { month: "short" })} ${m[1]}, ${m[4]}` : ""; };
  /** The town each photo was taken near, from a list that comes with the page. Only where a town is shown or printed, and only when a photo has a place. */
  function setDay(told, day) { S.mark = cleanMark({ ...S.mark, ...dayLook(S.mark, day), told }); settle(); changed({ look: true }); wantFont(S.mark.font).then(() => changed({ look: true })); whereabouts(); if (panel.isOpen) panel.draw(); }
  let seek = null; function whereabouts() { const s = findTowns().catch(() => {}).then(() => { if (seek === s) seek = null; }); seek = s; } // seek: busy looking
  async function findTowns() {
    const todo = S.lead === "clean" || S.mark.told.includes("p") ? S.photos.filter((p) => p.geo && !p.where) : []; if (!todo.length) return; let near; try { ({ near } = await import("../engine/places.js")); } catch { if (S.mark.told.includes("p")) say(t("ask.noTowns"), { kind: "bad" }); return; }
    for (const p of todo) { const { name: town, km, off } = near(p.geo), close = km <= 50; p.town = close ? town : ""; p.by = close && off > 10 ? t("told.near", { town }) : p.town; p.where = km > 1000 ? t("chip.place") : t(close ? "chip.near" : "chip.far", { town, km: Math.round(km / 10) * 10 }); } if (S.mark.told) changed({ look: true }); else { settle(); wall.repaint(); }
  }
  function makeDemo() {
    const c = canvas(560, 316), x = c.getContext("2d"); x.strokeStyle = x.fillStyle = "#121215"; x.lineWidth = 15; x.lineCap = x.lineJoin = "round"; x.textAlign = "center"; x.beginPath(); x.arc(280, 96, 82, 0, Math.PI * 2); x.stroke(); x.beginPath(); for (const [i, [a, b]] of [[224, 124], [264, 68], [294, 104], [312, 84], [338, 124]].entries()) x[i ? "lineTo" : "moveTo"](a, b); x.stroke();
    x.font = '600 68px "SK Geist", system-ui, sans-serif'; if ("letterSpacing" in x) x.letterSpacing = "8px"; x.fillText(t("demo.logo"), 284, 284); demo = { img: c, width: c.width, height: c.height, mono: true, grey: true, url: "" };
  }

  // ---- the name field ----
  const bare = () => name.value.trim(), handle = (s) => /^@|^www\.|\.(com|net|org|co|shop|store|photo|io|art)\b/i.test(s);
  function typed(chosen) { if (!chosen && handle(bare()) && !S.touchedCopy) S.copy = false; if (chosen) S.touchedCopy = true; if (/^\s*(\u00a9|\(c\))/i.test(name.value)) { name.value = name.value.replace(/^\s*(\u00a9|\(c\))\s*/i, ""); S.copy = true; } S.mark = cleanMark({ ...S.mark, text: name.value.trim() ? (S.copy ? "\u00a9 " : "") + name.value.replace(/^\s+/, "") : "" }); copyBtn.setAttribute("aria-pressed", String(S.copy)); settle(); changed({ look: true }); }
  function fillName() { S.copy = S.mark.text ? /^\u00a9/.test(S.mark.text) : S.copy; name.value = S.mark.text.replace(/^\u00a9\s*/, ""); copyBtn.setAttribute("aria-pressed", String(S.copy)); }

  // ---- the logo ----
  const keepLogo = (c, x) => { S.logo = { img: c, width: c.width, height: c.height, mono: x.mono, grey: x.grey, url: c.toDataURL("image/png") }; };
  async function setLogo(file) {
    try {
      const url = URL.createObjectURL(file), im = new Image(); im.src = url; await im.decode(); let w = im.naturalWidth || 800, hh = im.naturalHeight || 800; const up = /svg/i.test(file.type) ? 1200 / Math.max(w, hh) : Math.min(1, 1400 / Math.max(w, hh)); w = Math.max(1, Math.round(w * up)); hh = Math.max(1, Math.round(hh * up));
      const c = canvas(w, hh), x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, w, hh); URL.revokeObjectURL(url); const d = x.getImageData(0, 0, w, hh), r = readLogo(d.data, w, hh); if (!r) throw new Error("empty"); x.putImageData(d, 0, 0);
      let k = canvas(r.w, r.h); k.getContext("2d").drawImage(c, -r.x, -r.y); keepLogo(k, r); for (let e = 900; S.logo.url.length > LOGO_MAX && e > 200; e *= 0.7) { const s = e / Math.max(k.width, k.height); if (s >= 1) continue; const n = canvas(k.width * s, k.height * s), nx = n.getContext("2d"); nx.imageSmoothingQuality = "high"; nx.drawImage(k, 0, 0, n.width, n.height); keepLogo(n, r); }
      paintLogo(); settle(); changed({ look: true }); if (panel.isOpen) panel.draw(); say(t(r.lifted ? "logo.lifted" : r.solid ? "logo.boxed" : "logo.on"), { short: !r.solid });
    } catch { say(t("logo.bad"), { kind: "bad" }); }
  }
  async function logoFrom(x) { try { const im = new Image(); im.src = x.url; await im.decode(); const c = canvas(im.naturalWidth, im.naturalHeight); c.getContext("2d").drawImage(im, 0, 0); S.logo = { img: c, width: c.width, height: c.height, mono: !!x.mono, grey: !!x.grey, url: x.url }; } catch { S.logo = null; } }
  function dropLogo() { const was = S.logo; S.logo = null; paintLogo(); settle(); changed({ look: true }); if (panel.isOpen) panel.draw(); say(t("logo.off"), { short: true, acts: [[t("undo"), () => { S.logo = was; paintLogo(); settle(); changed({ look: true }); say(""); }]] }); }
  function paintLogo() { const on = !!S.logo; logoBtn.classList.toggle("has-logo", on); logoBtn.title = t(on ? "logo.remove" : "logo.add"); logoBtn.setAttribute("aria-label", logoBtn.title); if (on) { const c = canvas(72, 72), k = Math.min(60 / S.logo.width, 60 / S.logo.height), w = S.logo.width * k, hh = S.logo.height * k; const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(S.logo.img, (72 - w) / 2, (72 - hh) / 2, w, hh); if (S.logo.grey) { x.globalCompositeOperation = "source-in"; x.fillStyle = getComputedStyle(dock).color; x.fillRect(0, 0, 72, 72); } logoBtn.replaceChildren(c, h("i.dock__x", null, icon("close", 12))); } else logoBtn.replaceChildren(icon("logo", 20), h("span", null, t(first.wantLogo ? "logo.add" : "logo.word"))); logoBtn.classList.toggle("is-wanted", !on && !!first.wantLogo); name.placeholder = t(on ? "dock.nameToo" : first.wantLogo ? "dock.orName" : "dock.name"); copyBtn.hidden = on && !bare(); }

  // ---- photos ----
  const shelf = shelved(SAMPLES, first.mark).map((s, i) => ({ id: `s${i}`, sample: true, name: s.name, path: s.name, w: s.w, h: s.h, src: new URL(`../shop-photos/${isPhone() ? "s/" : ""}${s.file.replace(/jpg$/, "webp")}`, import.meta.url).href, large: new URL(`../shop-photos/large/${s.file}`, import.meta.url).href, lum: sampleLum(s), lw: s.lw, lh: s.lh, camera: s.camera, date: s.date, by: t("demo.town"), ready: true })), samples = () => shelf;
  function show(photos, own) { S.photos = photos; if (S.own !== own) { S.own = own; version++; measure(); crowd.hidden = !own; orFolder.hidden = own; opts.onPhotos?.(own); if (own) scrollTo(0, 0); } wall.show(photos); settle(); }
  let turn = Promise.resolve(); // one after the other: a second folder waits until the first is on the page, so neither pushes the other out
  async function add(more) { turn = turn.then(() => addNow(more)).catch(() => {}); return turn; }
  async function addNow({ list, dir = null, name: folder = "" }) {
    if (S.saving) { say(t("add.wait"), { kind: "bad" }); return; } const { photos: got, left } = sortIn(list), had = new Set(S.own ? S.photos.map((p) => `${p.path} ${p.file.size} ${p.file.lastModified}`) : []), fresh = got.filter((g) => !had.has(`${g.path} ${g.file.size} ${g.file.lastModified}`)).map(({ file, path }) => ({ id: `p${++seq}`, file, path, name: file.name, w: 3, h: 2, camera: {}, ready: false }));
    if (!fresh.length) { say(left.length ? t(left.length === 1 ? "left.one" : "left.none", { name: left[0] }) : t(got.length ? "add.same" : "add.none"), { kind: "bad" }); return; }
    clearShared(); const old = S.own ? S.photos : []; S.dir = old.length ? null : dir; S.folder = old.length ? "" : folder;
    const headed = async (part) => { let i = 0; await Promise.all(Array.from({ length: 10 }, async () => { while (i < part.length) { const p = part[i++]; try { const x = await headOf(p.file); if (x) { p.w = x.w; p.h = x.h; p.told = true; p.camera = x.camera; p.gps = !!x.gps; p.geo = x.geo; p.date = x.date || ""; if (x.thumb && x.orientation === 1) { const b = await p.file.slice(x.thumb[0], x.thumb[1]).arrayBuffer(); p.src = p.soft = URL.createObjectURL(new Blob([b], { type: "image/jpeg" })); } } } catch { /* look() below says what is wrong */ } } })); };
    await headed(fresh.slice(0, 48)); show([...old, ...fresh.slice(0, 48)], true); opts.onAdd?.(); if (fresh.length > 48) { await headed(fresh.slice(48)); show([...old, ...fresh], true); } whereabouts();
    skipped = left.length ? t(left.length === 1 ? "left.one" : "left.some", { name: left[0], n: left.length }) : ""; if (skipped) say(skipped, { kind: "bad" }); else if (!hasMark(S.mark, S.logo) && !first.plain) { if (!isPhone()) into(first.wantLogo ? logoBtn : name); }
    for (const p of fresh) lookAt(p);
  }
  function lookAt(p) {
    p.looked = pool.run("look", p.told ? { file: p.file, w: p.w, h: p.h } : { file: p.file }, { mp: p.told ? (p.w * p.h) / 1e6 : 24 }).then((r) => { const flat = p.w * r.h !== p.h * r.w && Math.abs(p.w / p.h - r.w / r.h) > 0.01; p.w = r.w; p.h = r.h; p.lum = r.lum; p.lw = r.lw; p.lh = r.lh; p.map = null; p.v = 0; p.ready = true; p.src = URL.createObjectURL(r.thumb); if (p.soft) { const s = p.soft; p.soft = null; setTimeout(() => URL.revokeObjectURL(s), 2000); } if (flat) wall.lay(); })
      .catch(() => { p.bad = isHeicName(p.name, p.file.type) ? "heic" : "broken"; badNote(); }).finally(() => { wall.update(p); if (viewer.photo === p) viewer.draw(); settle(); });
  }
  let badTimer = 0, skipped = ""; const badNote = () => { clearTimeout(badTimer); badTimer = setTimeout(() => { const heic = S.photos.filter((p) => p.bad === "heic"), bad = S.photos.filter((p) => p.bad === "broken"); if (heic.length) say([t(heic.length === 1 ? "bad.heicOne" : "bad.heic", { n: heic.length, who: t(/Chrome\/(?!.*Edg\/)/.test(navigator.userAgent) ? "heic.safari" : "heic.chrome") }), skipped].filter(Boolean).join(" "), { kind: "bad", stay: true }); else if (bad.length) say([t(bad.length === 1 ? "bad.one" : "bad.some", { n: bad.length, name: bad[0].name }), skipped].filter(Boolean).join(" "), { kind: "bad", stay: true }); }, 400); };
  function remove(p) { const at = S.photos.indexOf(p); if (at < 0 || S.saving) return; const l = S.photos.filter((x) => x !== p); clearShared(); if (!l.length) { startOver(); return; } show(l, true); wall.focus(l[at] || l[at - 1]); say(t("out.done", { name: p.name }), { short: true, acts: [[t("undo"), () => { const b = [...S.photos]; b.splice(at, 0, p); show(b, true); whereabouts(); say(""); wall.focus(p); }]] }); }
  function startOver() { if (S.saving) return; const was = { photos: S.photos, dir: S.dir, folder: S.folder }; clearShared(); viewer.close(); S.dir = null; S.folder = ""; show(samples(), false); clearTimeout(undo); say(t("over.done"), { short: true, acts: [[t("undo"), () => { S.dir = was.dir; S.folder = was.folder; show(was.photos, true); say(""); }]] }); undo = setTimeout(() => { if (S.photos !== was.photos) for (const p of was.photos) if (!S.photos.includes(p) && p.src) URL.revokeObjectURL(p.src); }, 30000); }
  const bigs = []; async function big(p) { if (p.sample) return p.large; if (p.big) return p.big; let url; if (isHeicName(p.name, p.file.type)) { const s = await openPhoto(p.file), k = Math.min(1, 2600 / Math.max(s.width, s.height)), c = canvas(s.width * k, s.height * k); const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(s, 0, 0, c.width, c.height); url = URL.createObjectURL(await toBlob(c, "image/jpeg", 0.9)); } else url = URL.createObjectURL(p.file); p.big = url; bigs.push(p); if (bigs.length > 4) { const o = bigs.shift(); URL.revokeObjectURL(o.big); o.big = null; } return url; }
  async function chooseFolder() { if (!canPickFolder()) { pickDir.click(); return; } try { const dir = await showDirectoryPicker({ id: "folderstamp", startIn: "pictures" }); add({ list: await walkHandle(dir), dir, name: dir.name }); } catch (e) { if (e?.name !== "AbortError") pickDir.click(); } }

  // ---- saving ----
  const good = () => S.photos.filter((p) => !p.bad), sizesNow = () => [S.out.preset, ...(opts.isPro() ? S.out.extra.filter((x) => x !== S.out.preset) : [])];
  const beside = () => S.dir && (S.dest === "folder" || !S.dest);
  function settle() {
    const n = good().length, one = n === 1; if (!S.saving) { go.disabled = S.own && !n; goText.textContent = S.shared ? t("save.photos") : !S.own ? t("go.choose") : t(one ? "go.save.one" : "go.save", { n }); }
    more.hidden = !S.own || !!S.saving || !!S.shared || (n < 2 && !canPickFolder()); const at = S.own && S.lead === "clean" ? S.photos.filter((p) => p.gps) : [], where = at.length, towns = [...new Set(at.map((p) => p.town).filter(Boolean))], few = towns.length > 3 ? 2 : 3, dateless = S.own && S.mark.told.includes("d") ? S.photos.filter((p) => (p.told || p.ready) && !p.bad && !dayOf(p.date)).length : 0;
    const line = dateless ? t(dateless === 1 ? "crowd.noDateOne" : "crowd.noDate", { n: dateless }) : where ? t(where === 1 ? "crowd.gpsOne" : "crowd.gps", { n: where }) + (towns.length ? t(towns.length > few ? "crowd.townsMore" : "crowd.towns", { towns: towns.slice(0, few).join(", "), n: towns.length - few }) : "") : "", reading = S.own && S.photos.some((p) => !p.told && !p.ready && !p.bad), done = !reading && told.getAttribute("aria-busy") === "true"; /* read out once, when all photos are read, and not at every key */ told.hidden = !line; told.setAttribute("aria-busy", reading); if (done || told.textContent !== line) told.textContent = line; count.textContent = !S.own ? "" : [S.folder, t(one ? "crowd.one" : "crowd.count", { n })].filter(Boolean).join("   "); copyBtn.hidden = !!S.logo && !bare();
    dock.classList.toggle("is-empty", !hasMark(S.mark, S.logo)); dock.classList.toggle("has-photos", S.own);
  }
  function showMenu(on) { menu.hidden = !on; more.setAttribute("aria-expanded", String(on)); if (!on) return; const item = (label, hint, dest) => h("button.menu__b", { type: "button", role: "menuitem", onclick: () => { showMenu(false); S.dest = dest; keep(); save(dest); } }, h("b", null, label), h("small", null, hint));
    menu.replaceChildren(...[canPickFolder() ? item(t(S.dir ? "save.beside" : "save.folder"), t(S.dir ? "save.besideSay" : "save.folderSay", { name: S.folder }), "folder") : null, item(t("save.zip"), t("save.zipSay"), "zip")].filter(Boolean)); menu.firstChild.focus(); }
  async function save(dest = "") {
    if (S.saving || !S.own) return; const list = good(), sizes = sizesNow(); if (!list.length) return; showPanel(false); showMenu(false);
    if (S.mark.told && !S.logo && !S.plainSaid && !seek && list.every((p) => !lay(p, S.mark).words)) { S.plainSaid = true; say(t(S.mark.told.includes("p") && list.some((p) => p.geo && !p.where) ? "ask.noTowns" : "ask.noDate"), { acts: [[t("ask.plain"), () => save(dest)]] }); return; }
    const plainOk = first.plain || S.out.preset || S.out.type !== "same"; if (!hasMark(S.mark, S.logo) && !plainOk && !S.plainSaid) { S.plainSaid = true; dock.classList.remove("is-asking"); void dock.offsetWidth; dock.classList.add("is-asking"); if (first.wantLogo) logoBtn.focus(); else name.focus(); say(t(first.wantLogo ? "ask.logo" : "ask.name"), { acts: [first.wantLogo && [t("logo.add"), () => pickLogo.click()], [t("ask.plain"), () => save(dest)]].filter(Boolean) }); return; }
    let sink; const title = S.folder || t("zip.name"), many = list.length * sizes.length > 1;
    try {
      if (dest === "folder" || (!dest && S.dir)) { const dir = S.dir || (await showDirectoryPicker({ id: "folderstamp-out", mode: "readwrite", startIn: "pictures" })); if (!(await mayWrite(dir))) { say(t("save.no"), { kind: "bad", acts: [[t("save.zipNow"), () => save("zip")]] }); return; } sink = await toFolder(dir); }
      else if (!dest && likesShare()) sink = toShare(title); else sink = many ? toZip(title) : toDownload();
    } catch (e) { if (e?.name !== "AbortError") say(t("save.no"), { kind: "bad", acts: [[t("save.zipNow"), () => save("zip")]] }); return; }
    const stop = (S.saving = new AbortController()), signal = stop.signal, paths = makePaths(opts.isPro() ? S.out.names : ""), sent = new Set(), failed = new Set(), jobs = [], togo = new Map(); let done = 0, cut = 0, next = 0, broken = null;
    for (const p of list) { togo.set(p, sizes.length); for (const s of sizes) { const want = S.out.type === "webp" && !webp ? "jpg" : S.out.type, [type, ext] = typeFor(p.name, p.file.type, want), ok = type === "image/webp" && !webp ? ["image/jpeg", "jpg"] : [type, ext]; jobs.push({ p, s, type: ok[0], path: paths(p, ok[1], sizes.length > 1 ? (findPreset(s)?.folder || t("size.sameFolder")) : "") }); } }
    say(""); root.classList.add("is-saving"); go.classList.add("is-busy"); go.setAttribute("aria-label", t("save.stop")); const tell = () => { goText.textContent = t("save.at", { done, n: jobs.length }); go.style.setProperty("--done", done / jobs.length); }; tell(); settle(); const most = (what, ms) => Promise.race([what, new Promise((ok) => setTimeout(ok, ms))]); await Promise.race([Promise.all([most(lettering(), 10000), most(seek, 30000)]), new Promise((ok) => signal.addEventListener("abort", ok, { once: true }))]); const townless = S.mark.told.includes("p") && list.some((p) => p.geo && !p.where); version++; measure(); pool.pics(null);
    const bmp = async (key, make) => { if (!sent.has(key)) { const p = make(), b = { img: await createImageBitmap(p.img), w: p.w, h: p.h, pad: p.pad }; if (!sent.has(key)) { sent.add(key); pool.pics({ [key]: b }); } } return key; };
    const one = async ({ p, s, type, path }) => {
      if (p.looked) await p.looked; if (p.bad) throw new Error("bad"); const q = plan(p, S.mark, { ...S.out, preset: s }); let picKey = "", own = null, info = null;
      if (q.boxes.length) { const b = bucket(q.boxes[0].w); if (S.mark.told) { const x = drawn(q, b); own = { ...x, img: await createImageBitmap(x.img) }; x.img.width = x.img.height = 0; } else picKey = await bmp(`${q.tone} ${b}`, () => drawn(q, b)); } if (q.info) { const x = infoPic(q.info, q.info.box.w); info = { box: q.info.box, pic: { img: await createImageBitmap(x.img), w: x.w, h: x.h, pad: x.pad } }; }
      const asIs = untouched(p, q) && (type === "image/png" || S.out.quality === DEFAULT_OUT.quality); // lower quality asked for: then it is saved again
      const r = await pool.run("finish", { asIs, file: p.file, W: q.W, H: q.H, srcW: q.srcW, srcH: q.srcH, draw: q.draw, boxes: q.boxes, clip: q.clip, strength: q.strength, ground: q.ground, picKey, pic: own, info, type, quality: S.out.quality / 100, owner: S.out.owner ? S.mark.text : "", maxArea: appleTouch ? 16777216 : 268435456 }, { signal, mp: asIs ? 1 : (p.w * p.h + q.W * q.H) / 1e6 }).finally(() => own?.img.close()); // its own words: drawn for this photo alone, and let go
      if (signal.aborted) return; try { await sink.put(path, r); } catch (e) { broken = e; stop.abort(); return; } if (r.cut) cut++;
      const k = togo.get(p) - 1; togo.set(p, k); if (!k) wall.done(p);
    };
    await Promise.all(Array.from({ length: Math.min(jobs.length, pool.size + 1) }, async () => { while (next < jobs.length && !signal.aborted) { const j = jobs[next++]; try { await one(j); } catch { if (!signal.aborted) failed.add(j.p); } if (!signal.aborted) { done++; tell(); } } }));
    const stopped = signal.aborted; if (!stopped) try { await sink.end(); } catch (e) { broken = e; }
    S.saving = null; root.classList.remove("is-saving"); go.classList.remove("is-busy"); go.removeAttribute("aria-label"); go.style.removeProperty("--done"); pool.pics(null); setTimeout(() => { for (const p of list) wall.done(p, false); }, stopped ? 0 : 6000);
    const n = list.length - failed.size, extra = [failed.size ? t(failed.size === 1 ? "done.missOne" : "done.miss", { n: failed.size, name: [...failed][0].name }) : "", cut ? t(cut === 1 ? "done.cutOne" : "done.cut", { n: cut }) : "", townless ? t("ask.noTowns") : ""].filter(Boolean).join(" ");
    if (broken) { settle(); say(t("save.broken"), { kind: "bad", stay: true, acts: [[t("save.zipNow"), () => save("zip")]] }); return; }
    if (stopped) { settle(); say(sink.kind === "folder" ? t("done.stopFolder", { name: sink.name }) : t("done.stop")); return; }
    if (!n) { settle(); say(t("done.none"), { kind: "bad", stay: true }); return; }
    if (sink.kind === "share") { S.shared = { sink, n, extra }; settle(); say([t(n === 1 ? "share.ready.one" : "share.ready", { n }), extra].filter(Boolean).join(" "), { stay: true, acts: [[t(EACH ? "share.each" : "share.zip"), async () => { const x = S.shared?.sink; if (x) finish(n, await x.keep(), x, extra); }]] }); return; }
    finish(n, sink.kind, sink, extra);
  }
  function finish(n, kind, sink, extra) {
    clearShared(); settle(); opts.onFinish?.(); if (S.lead === "clean") extra = [extra, t("done.clean")].filter(Boolean).join(" "); const where = kind === "folder" ? t("done.folder", { name: `${sink.inside} / ${sink.name}` }) : kind === "zip" ? t("done.zip") : kind === "share" ? "" : t("done.file");
    say(`${t(n === 1 ? "done.one" : "done.n", { n })}${where ? ` ${where}` : "."}${extra ? ` ${extra}` : ""}`, { kind: "good", stay: true, acts: [[t("done.next"), startOver], S.mark.text.trim() ? [t("done.friend"), askFriend] : [t("done.tell"), tellFriend]] });
  }
  async function share() { const x = S.shared; if (!x) return; if (!x.sink.can()) { finish(x.n, await x.sink.keep(), x.sink, x.extra); return; } try { await x.sink.share(); finish(x.n, "share", x.sink, x.extra); } catch (e) { if (e?.name !== "AbortError") finish(x.n, await x.sink.keep(), x.sink, x.extra); } }
  function shut() { say(""); into(go); }
  function clearShared() { if (S.shared) { S.shared = null; settle(); } }
  async function sendOn(text, url, copied, tell = (x) => say(x, { stay: true })) { if (isPhone() && navigator.share) { try { await navigator.share({ title: "Folderstamp", text, url }); return; } catch (e) { if (e?.name === "AbortError") return; } } try { await navigator.clipboard.writeText(url); tell(copied); } catch { tell(url); } }
  const sendMark = () => sendOn(t("send.text", { mark: S.mark.text.trim() }), markToLink(S.mark, opts.link), S.logo ? t("send.copiedLogo") : t("send.copied")), tellFriend = () => sendOn(t("tell.text", { job: opts.page.says }), opts.page.url, t("tell.copied"));

  /** Their name on our photos, as a link. friend(name) is false when there is no name yet. */
  const friend = (n, tell) => { if (!n.trim()) return false; sendOn(t("friend.text"), nameToLink(n, opts.home), t("friend.copied", { name: n.trim() }), tell); return true; };
  function askFriend() { const go = () => { if (!friend(who.value, (x) => { say(x, { stay: true }); into(note.querySelector(".note__x")); })) who.focus(); }, who = h("input.note__name", { type: "text", maxLength: 60, autocomplete: "off", spellcheck: false, enterkeyhint: "send", placeholder: t("friend.name"), "aria-label": t("friend.name"), onkeydown: (e) => { if (e.key === "Escape") shut(); if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); go(); } } }); say(t("friend.ask"), { stay: true, field: who, acts: [[t(isPhone() && navigator.share ? "friend.send" : "friend.copy"), go]] }); who.focus(); }

  // ---- notes, panel, drops, keys ----
  function say(text, { acts = [], kind = "", short = false, stay = false, field = null } = {}) { clearTimeout(noteTimer); note.hidden = !text; note.className = `note${kind ? ` note--${kind}` : ""}`; if (!text) { note.replaceChildren(); return; } note.replaceChildren(...[kind === "good" ? h("i.note__ok", null, icon("check", 16)) : null, h("span.note__text", null, text), field, ...acts.map(([label, fn]) => h("button.note__b", { type: "button", onclick: fn }, label)), h("button.note__x", { type: "button", "aria-label": t("close"), onclick: shut }, icon("close", 16))].filter(Boolean)); if (!stay) noteTimer = setTimeout(() => say(""), short ? 6000 : 11000); }
  let fontsAsked = false; function showPanel(on) { if (on === panel.isOpen) return; const had = panel.el.contains(document.activeElement); tune.setAttribute("aria-expanded", String(on)); dock.classList.toggle("is-tuning", on); document.body.classList.toggle("is-tuning", on); panel.open(on); if (viewer.isOpen) viewer.draw(); else if (on && isPhone()) { const p = S.photos.find((x) => x.w > x.h && !x.bad) || S.photos[0], e = p && wall.el(p), d = e ? e.getBoundingClientRect().bottom + 10 - panel.el.getBoundingClientRect().top : 0; if (d > 0) scrollBy({ top: d }); } if (!on && had) into(tune); if (on && !fontsAsked) { fontsAsked = true; Promise.all(FONTS.map((f) => wantFont(f.id))).then(() => panel.looks()); } }
  document.addEventListener("pointerdown", (e) => { if (panel.isOpen && !panel.el.contains(e.target) && !dock.contains(e.target)) showPanel(false); if (!menu.hidden && !dock.querySelector(".dock__go").contains(e.target)) showMenu(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (!menu.hidden) { showMenu(false); more.focus(); e.preventDefault(); } else if (panel.isOpen) { showPanel(false); e.preventDefault(); } } if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s" && S.own && !root.hidden) { e.preventDefault(); save(S.dest); } }, true);
  menu.addEventListener("keydown", (e) => { const l = [...menu.children], i = l.indexOf(document.activeElement), to = { ArrowDown: i + 1, ArrowUp: i - 1 }[e.key]; if (to != null) { e.preventDefault(); l[(to + l.length) % l.length].focus(); } });
  let over = 0; const files = (e) => [...(e.dataTransfer?.types || [])].includes("Files") && !root.closest("[hidden]"), overDock = (e) => dock.contains(e.target);
  addEventListener("dragenter", (e) => { if (!files(e)) return; e.preventDefault(); over++; veil.hidden = false; });
  addEventListener("dragover", (e) => { if (!files(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; const d = overDock(e); dock.classList.toggle("is-over", d); veil.classList.toggle("is-logo", d); veil.firstChild.textContent = t(d ? "drop.logo" : "drop.photos"); });
  addEventListener("dragleave", (e) => { if (!files(e)) return; over = Math.max(0, over - 1); if (!over) { veil.hidden = true; dock.classList.remove("is-over"); } });
  addEventListener("drop", (e) => { if (!files(e)) return; e.preventDefault(); over = 0; veil.hidden = true; dock.classList.remove("is-over"); if (overDock(e)) { const f = e.dataTransfer.files[0]; if (f) setLogo(f); return; } fromDrop(e.dataTransfer).then(add); });
  addEventListener("paste", (e) => { const l = [...(e.clipboardData?.files || [])]; if (l.length && !root.closest("[hidden]")) { e.preventDefault(); add(fromInput(l)); } });
  addEventListener("beforeunload", (e) => { if (S.saving) { e.preventDefault(); e.returnValue = ""; } });
  addEventListener("resize", () => { if (!S.own || S.photos.length < 40) wall.lay(); });

  // ---- start ----
  const linked = opts.fromLink; if (linked) S.mark = linked; if (first.open) setTimeout(() => { panel.page(first.open); }, 0); fillName(); paintLogo(); paintLead(); if (first.wantLogo) makeDemo(); measure(); show(samples(), false); settle(); if (stood) Promise.all([...wallBox.querySelectorAll("img")].slice(0, 4).map((i) => i.decode().catch(() => {}))).then(() => setTimeout(() => stood.remove(), 600)); if (S.mark.text) opts.onName?.(name.value, S.mark.font);
  Promise.all([wantFont(S.mark.font), first.wantLogo ? document.fonts.load('600 68px "SK Geist"', t("demo.logo")).then(makeDemo, () => {}) : null, kept.logo && !linked && !first.only ? logoFrom(kept.logo) : null]).then(() => { paintLogo(); changed(); settle(); if (linked && !opts.friend) say(t("linked", { mark: linked.text.trim() }), { stay: true }); everyLetter(); });
  return { add, say, friend, get state() { return S; }, refresh() { settle(); if (panel.isOpen) panel.draw(); changed(); }, focusName: () => into(name), setLook(look) { S.mark = cleanMark({ ...S.mark, look }); changed({ look: true }); }, setDay, setLogo, previewLook, previewDay, closeup, sample: (file) => shelf.find((p) => p.large.endsWith(file)), calm: calmMotion };
}
