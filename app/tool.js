// The product screen (its name lives only in app.config.js): drop photos, type a mark, watch it land on every photo, download one ZIP. All the maths lives
// in ./engine/ (pure, tested in Node); this file only draws and wires. Photos are decoded one at a time so a folder of
// 200 large photos never sits in memory at once. Nothing is uploaded: there is no network call in this file.
import APP from "./config.js";
import { t, STRINGS } from "./strings.js";
import { allowed, FREE_LIMIT } from "./gate.js";
import { POSITIONS, DEFAULT_MARK, layoutMark, layoutLogo, normaliseMark } from "./engine/watermark.js";
import { LONG_EDGES } from "./engine/resize.js";
import { SIZE_PRESETS, findPreset, planSize } from "./engine/sizes.js";
import { makeNudges } from "./engine/place.js";
import { previewNames, renamePattern, makeTemplates } from "./engine/pro.js";
import { FORMATS } from "./engine/format.js";
import { sortFile, whyLeftOut, opensAny, firstThatOpens, leftOutLines, countParts, countWords } from "./engine/intake.js";
import { planBatch, runBatch } from "./engine/batch.js";
import { REAL_PHOTOS, REAL_DIR, paintShopPhoto, shopFiles } from "./shop-photos.js";

const THUMB = 360; // thumbnail width in px
const PREVIEW = 1600; // the large preview's longest side in px
const FONT = (px) => `600 ${px}px "SK Geist", Geist, ui-sans-serif, system-ui, sans-serif`;
// The kit's face ("SK Geist", tokens.css) is loaded before any draw or export, 2 s at most: no fallback bold.
let fontWait = null;
const fontReady = () => (fontWait ??= Promise.race([Promise.resolve().then(() => document.fonts.load(FONT(32))).catch(() => {}), new Promise((ok) => setTimeout(ok, 2000))]));

const el = (tag, cls, kids = [], attrs = {}) => {
  const e = document.createElement(tag); if (cls) e.className = cls;
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  for (const k of [].concat(kids)) if (k != null) e.append(typeof k === "string" ? document.createTextNode(k) : k);
  return e;
};
let uid = 0;
const nid = (p) => `${p}-${++uid}`;

// ---- canvas helpers (browser only) ----
function makeCanvas(w, h) {
  if (typeof OffscreenCanvas === "function") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas"); c.width = w; c.height = h; return c;
}
let measureCtx = null;
function measure(text, px) {
  measureCtx ??= makeCanvas(8, 8).getContext("2d");
  measureCtx.font = FONT(px);
  return measureCtx.measureText(text).width;
}
/** Draw the mark plan onto a 2D context sized to the plan. */
function drawMark(ctx, lay) {
  if (!lay) return;
  ctx.save();
  ctx.font = FONT(lay.fontPx); ctx.fillStyle = lay.fill; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const each = (draw) => { for (const it of lay.items) { ctx.save(); ctx.translate(it.x, it.y); if (lay.angle) ctx.rotate(lay.angle); draw(); ctx.restore(); } };
  // The soft edge (markEdge) is a blurred shadow of the letters, never a drawn outline: it fades out, so no ring shows.
  ctx.shadowColor = lay.edge?.color || "rgba(0, 0, 0, 0.25)"; ctx.shadowBlur = lay.edge?.width || Math.max(1, lay.fontPx / 12);
  each(() => ctx.fillText(lay.text, 0, 0));
  ctx.restore();
}

/** Draw a logo plan with the decoded logo image. */
function drawLogo(ctx, lay, img) {
  if (!lay || !img) return;
  ctx.save(); ctx.globalAlpha = lay.alpha;
  for (const it of lay.items) { ctx.save(); ctx.translate(it.x, it.y); if (lay.angle) ctx.rotate(lay.angle); ctx.drawImage(img, -lay.w / 2, -lay.h / 2, lay.w, lay.h); ctx.restore(); }
  ctx.restore();
}
let logoImg = null; // the decoded logo, shared by the preview, the grid and the export

async function blobOf(canvas, type, quality) {
  if (canvas.convertToBlob) return canvas.convertToBlob({ type, quality });
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("encode failed"))), type, quality));
}

// The three browser steps the engine's batch runner calls.
const steps = {
  measure,
  decode: async (photo) => {
    const bmp = await createImageBitmap(photo.file, { imageOrientation: "from-image" });
    return { width: bmp.width, height: bmp.height, source: bmp, close: () => bmp.close() };
  },
  render: async (bmp, plan) => {
    const c = makeCanvas(plan.width, plan.height), ctx = c.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    if (plan.fmt.ext === "jpg" || plan.pad) { ctx.fillStyle = plan.padColor; ctx.fillRect(0, 0, plan.width, plan.height); } // JPG has no transparency; pad bands get the pad colour
    const d = plan.draw;
    ctx.drawImage(bmp, d.sx, d.sy, d.sw, d.sh, d.dx, d.dy, d.dw, d.dh);
    drawMark(ctx, plan.mark);
    drawLogo(ctx, plan.logo, logoImg);
    return c;
  },
  encode: async (canvas, fmt) => {
    const blob = await blobOf(canvas, fmt.mime, fmt.quality);
    if (blob.type && blob.type !== fmt.mime) throw new Error(fmt.ext === "webp" ? "WEBP_UNSUPPORTED" : "encode failed");
    canvas.width = canvas.height = 1; // let the pixels go now, not at the next collection
    return new Uint8Array(await blob.arrayBuffer());
  },
};

// Folders dropped onto the page: walk them with the entries API.
async function filesFromDrop(dt) {
  const out = [], entries = [...(dt.items || [])].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.length) return [...(dt.files || [])];
  async function walk(entry, prefix) {
    if (entry.isFile) { const f = await new Promise((ok, no) => entry.file(ok, no)); out.push({ file: f, path: prefix + f.name }); return; }
    const reader = entry.createReader();
    for (;;) {
      const batch = await new Promise((ok, no) => reader.readEntries(ok, no));
      if (!batch.length) break;
      for (const e of batch) await walk(e, prefix + entry.name + "/");
    }
  }
  for (const e of entries) await walk(e, "");
  return out;
}

// The Pro screen's first line names the feature just tried (a PRO_FEATURES key); an unknown key gets the general line.
export function gateTitle(feature) {
  return feature && `gate.pro.${feature}` in STRINGS ? t(`gate.pro.${feature}`, { max: FREE_LIMIT }) : t("gate.title");
}
export function mountTool(box, { isPro, onNeedPro, onFinish = () => {}, onAdd = () => {} }) {
  box.textContent = ""; box.removeAttribute("aria-busy"); // the first-paint copy of the drop card (src/app/index.html) goes
  const state = { photos: [], selected: null, mark: { ...DEFAULT_MARK, text: "" }, longEdge: 2048, preset: "", fit: "crop", padColor: "#ffffff", format: "jpg", quality: 85, rename: "", logoUrl: null, busy: false, cancel: false };
  const nudges = makeNudges(), templates = makeTemplates(globalThis.localStorage);
  // A Pro control pressed on Free (task 2932): a short note with a Pro pill opens right under that control and the
  // editor stays, photos and settings with it. "See Pro" opens the Pro screen (a #pro history entry, src/app/route.js).
  // With no control to point at (the Download check), the Pro screen opens straight away, as before.
  const proNote = el("p", "sk-hint mw-note mw-pronote", [], { role: "status", "aria-live": "polite" }); proNote.hidden = true;
  const needPro = (feature, near = null) => {
    if (!near) { onNeedPro({ title: gateTitle(feature) }); return; }
    const see = el("button", "mw-link mw-pronote__see", t("gate.see"), { type: "button" });
    see.addEventListener("click", () => onNeedPro({ title: gateTitle(feature) }));
    proNote.textContent = "";
    proNote.append(el("span", "sk-pill sk-pill--pro", t("tool.mark.tilePro"), { "aria-hidden": "true" }), " ", t("gate.inline", { what: gateTitle(feature), price: t("licView.price") }), " ", see);
    proNote.dataset.feature = feature;
    near.after(proNote); proNote.hidden = false;
  };
  let previewBmp = null, thumbQueue = Promise.resolve(), paintRaf = 0;

  // ---- drop zone ----
  const pickInput = el("input", "sk-sr", [], { type: "file", multiple: "", accept: "image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif,.heic,.heif", id: "tool-input" });
  const folderInput = el("input", "sk-sr", [], { type: "file", multiple: "", webkitdirectory: "", "aria-hidden": "true", tabindex: "-1" });
  const pickBtn = el("button", "sk-btn sk-btn--primary", t("tool.drop.pick"), { type: "button" });
  const folderBtn = el("button", "sk-btn", t("tool.drop.folder"), { type: "button" });
  // The sample path is a real button (task 2958), not a small link: for a visitor with no photos to hand it is the first win.
  const shopBtn = el("button", "sk-btn mw-drop__try", t("tool.drop.try", { n: REAL_PHOTOS.length }), { type: "button" });
  const drop = el("div", "mw-drop", [
    el("div", "mw-drop__mark", [], { "aria-hidden": "true" }),
    el("h2", "mw-drop__title", t("tool.drop.title")),
    el("p", "mw-drop__body", t("tool.drop.body")),
    el("div", "mw-drop__btns", [pickBtn, folderBtn]),
    el("div", "mw-drop__alt", [el("span", "sk-muted", t("tool.drop.tryLead")), shopBtn]),
  ]);

  // ---- stage: large preview + grid ----
  const previewCanvas = el("canvas", "mw-preview__canvas", [], { role: "img" });
  const previewMsg = el("p", "mw-preview__msg sk-muted", t("tool.preview.hint"));
  const preview = el("figure", "mw-preview", [previewCanvas, previewMsg]);
  const countLine = el("span", "mw-count");
  const badLine = el("p", "mw-count mw-count__bad"); badLine.hidden = true; // "2 files could not be opened", under the count
  const moreBtn = el("button", "sk-btn sk-btn--sm", t("tool.drop.more"), { type: "button" });
  const clearBtn = el("button", "sk-btn sk-btn--sm sk-btn--quiet", t("tool.drop.clear"), { type: "button" });
  // Download right under the preview (task 2958): the export panel's button sits far down the page, a phone's whole
  // screen and more below the photos. Both buttons run the same download(); with no mark typed yet it leads to the field.
  const barGo = el("button", "sk-btn sk-btn--sm sk-btn--primary mw-bargo", t("tool.download"), { type: "button" });
  const barMsg = el("p", "sk-hint mw-note mw-barmsg"); barMsg.hidden = true; // a copy of the export message for a download started here
  const skipped = el("p", "mw-skipped sk-muted", [], { role: "status" }); skipped.hidden = true;
  const grid = el("ul", "mw-grid", [], { "aria-label": "Photos" });
  // After "Done" (task 3007, HQ walk-through 9 Dec): the line used to end there. Now one block says where the ZIP is,
  // offers the next batch (the mark and every setting stay) and, on Free, says in one line what Pro adds, with its price.
  const nextWhere = el("span", "mw-next__where"), nextPro = el("span", "mw-next__pro");
  const nextAgain = el("button", "sk-btn sk-btn--sm", t("tool.next.again"), { type: "button" });
  const nextSee = el("button", "mw-link mw-next__see", t("gate.see"), { type: "button" });
  const nextProLine = el("p", "mw-next__line", [el("span", "sk-pill sk-pill--pro", t("tool.mark.tilePro")), " ", nextPro, " ", nextSee]);
  const next = el("div", "mw-next", [el("p", "mw-next__line", [nextWhere, " ", nextAgain]), nextProLine], { role: "status", "aria-live": "polite" }); next.hidden = true;
  const stage = el("div", "mw-stage", [preview, el("div", "mw-gridbar", [countLine, el("span", "mw-gridbar__end", [clearBtn, moreBtn, barGo])]), badLine, barMsg, skipped, grid]);
  stage.hidden = true;

  // ---- watermark panel ----
  const textIn = el("input", "sk-input mw-text", [], { type: "text", id: nid("mw-text"), placeholder: t("tool.mark.placeholder"), maxlength: "120", autocomplete: "off", spellcheck: "false" });
  // Download with no mark typed yet (task 2958): the field takes focus and this line under it says what to do; once
  // something is typed it turns into a Download button right there, so the first export never strands anyone.
  const markHint = el("p", "sk-hint mw-note mw-markhint", [], { id: nid("mw-markhint") }); markHint.hidden = true;
  const hintGo = el("button", "sk-btn sk-btn--sm sk-btn--primary mw-hintgo", t("tool.download"), { type: "button" });
  const sizeIn = el("input", "mw-range", [], { type: "range", min: "1", max: "20", step: "0.5", value: String(state.mark.size), id: nid("mw-size") });
  const colourIn = el("input", "mw-colour", [], { type: "color", value: state.mark.color, id: nid("mw-colour") });
  const opacityIn = el("input", "mw-range", [], { type: "range", min: "5", max: "100", step: "5", value: String(state.mark.opacity * 100), id: nid("mw-opacity") });
  const posGrid = el("div", "mw-pos", [], { role: "radiogroup", "aria-label": t("tool.mark.position") });
  for (const p of POSITIONS) {
    const b = el("button", "mw-pos__dot", [el("span", "", [], { "aria-hidden": "true" })], { type: "button", role: "radio", "aria-label": t(`tool.pos.${p}`), "aria-checked": String(p === state.mark.position), "data-pos": p, title: t(`tool.pos.${p}`) });
    posGrid.append(b);
  }
  const tileIn = el("input", "", [], { type: "checkbox", id: nid("mw-tile") });
  const tileRow = el("label", "mw-switch", [tileIn, el("span", "", t("tool.mark.tile")), el("span", "sk-pill sk-pill--pro mw-pro", t("tool.mark.tilePro"))], { for: tileIn.id });
  const kindGroup = el("div", "mw-seg mw-seg--2", [], { role: "radiogroup", "aria-label": t("tool.mark.kind") });
  for (const [k, label] of [["text", t("tool.mark.kindText")], ["logo", t("tool.mark.kindLogo")]]) kindGroup.append(el("button", "mw-seg__btn", label, { type: "button", role: "radio", "aria-checked": String(k === "text"), "data-kind": k }));
  const logoInput = el("input", "sk-sr", [], { type: "file", accept: "image/png,image/jpeg,image/webp", "aria-hidden": "true", tabindex: "-1" });
  const logoBtn = el("button", "sk-btn sk-btn--sm", t("tool.mark.logoPick"), { type: "button" });
  const logoThumb = el("canvas", "mw-logo__thumb", [], { "aria-hidden": "true", width: "72", height: "40" });
  const logoNote = el("p", "sk-hint mw-note", t("tool.mark.logoNone"));
  const logoSizeIn = el("input", "mw-range", [], { type: "range", min: "2", max: "60", step: "1", value: String(DEFAULT_MARK.logoSize), id: nid("mw-logo-size") });
  const logoSizeOut = el("output", "mw-out");
  const exactIn = el("input", "", [], { type: "checkbox", id: nid("mw-exact") });
  const exactRow = el("label", "mw-switch", [exactIn, el("span", "", t("tool.place.exact")), el("span", "sk-pill sk-pill--pro mw-pro", t("tool.mark.tilePro"))], { for: exactIn.id });
  const offXIn = el("input", "sk-input sk-input--num mw-num", [], { type: "number", min: "0", max: "45", step: "0.5", value: String(DEFAULT_MARK.offsetX), id: nid("mw-offx"), inputmode: "decimal" });
  const offYIn = el("input", "sk-input sk-input--num mw-num", [], { type: "number", min: "0", max: "45", step: "0.5", value: String(DEFAULT_MARK.offsetY), id: nid("mw-offy"), inputmode: "decimal" });
  const nudgeBtns = [["left", -1, 0, "\u2190"], ["up", 0, -1, "\u2191"], ["down", 0, 1, "\u2193"], ["right", 1, 0, "\u2192"]].map(([k, dx, dy, glyph]) =>
    el("button", "sk-btn sk-btn--sm mw-nudge__btn", glyph, { type: "button", "aria-label": t(`tool.nudge.${k}`), title: t(`tool.nudge.${k}`), "data-dx": String(dx), "data-dy": String(dy) }));
  const nudgeReset = el("button", "sk-btn sk-btn--sm sk-btn--quiet", t("tool.nudge.reset"), { type: "button" });
  const nudgeOut = el("output", "mw-out");
  const tplSel = el("select", "sk-select", [], { id: nid("mw-tpl"), "aria-label": t("tool.tpl.pick") });
  const tplName = el("input", "sk-input", [], { type: "text", id: nid("mw-tpl-name"), placeholder: t("tool.tpl.namePlaceholder"), maxlength: "40", autocomplete: "off", "aria-label": t("tool.tpl.name") });
  const tplSave = el("button", "sk-btn sk-btn--sm mw-tpl-save", t("tool.tpl.save"), { type: "button" });
  // Remove works on the template now in the menu (loaded or just saved); the message line then offers Undo.
  const tplRemove = el("button", "sk-btn sk-btn--sm sk-btn--danger mw-tpl-remove", t("tool.tpl.remove"), { type: "button" });
  const tplNote = el("p", "sk-hint mw-note mw-tpl-note", [], { role: "status", "aria-live": "polite" });
  const field = (label, input, extra) => el("div", "mw-field", [el("label", "sk-label", label, { for: input.id }), extra ? el("div", "mw-field__row", [input, extra]) : input]);
  const sizeOut = el("output", "mw-out"), opOut = el("output", "mw-out");
  const markPanel = el("section", "sk-card mw-panel", [
    el("div", "mw-panel__head", [el("h2", "mw-panel__title", t("tool.mark.title")), kindGroup]),
    el("div", "mw-kind-text", [field(t("tool.mark.text"), textIn), markHint, field(t("tool.mark.size"), sizeIn, sizeOut)]),
    el("div", "mw-kind-logo", [
      el("div", "mw-field", [el("span", "sk-label", t("tool.mark.logo")), el("div", "mw-logo", [logoThumb, logoBtn])]), logoNote,
      field(t("tool.mark.logoSize"), logoSizeIn, logoSizeOut)]),
    el("div", "mw-two", [field(t("tool.mark.colour"), colourIn), field(t("tool.mark.opacity"), opacityIn, opOut)]),
    el("div", "mw-field", [el("span", "sk-label", t("tool.mark.position")), posGrid]),
    tileRow,
    exactRow,
    el("div", "mw-exact", [el("div", "mw-two mw-two--even", [field(t("tool.place.x"), offXIn), field(t("tool.place.y"), offYIn)]), el("p", "sk-hint mw-note", t("tool.place.hint"))]),
    el("div", "mw-field mw-nudge", [el("span", "sk-label", [t("tool.nudge.title"), " ", el("span", "sk-pill sk-pill--pro", t("tool.mark.tilePro"))]),
      el("div", "mw-nudge__row", [...nudgeBtns, nudgeOut, nudgeReset]), el("p", "sk-hint mw-note", t("tool.nudge.hint"))]),
  ]);
  const tplPanel = el("section", "sk-card mw-panel", [
    el("h2", "mw-panel__title", [t("tool.tpl.title"), " ", el("span", "sk-pill sk-pill--pro", t("tool.mark.tilePro"))]),
    el("div", "mw-field__row", [tplSel, tplRemove]), el("div", "mw-field__row", [tplName, tplSave]), tplNote,
  ]);

  // ---- export panel ----
  const sizeSel = el("select", "sk-select", [], { id: nid("mw-long") });
  const shopGroup = el("optgroup", "", [], { label: t("tool.export.groupShop") });
  for (const p of SIZE_PRESETS) shopGroup.append(el("option", "", p.label, { value: "preset:" + p.id, "data-label": p.label }));
  const longGroup = el("optgroup", "", [], { label: t("tool.export.groupLong") });
  for (const n of LONG_EDGES) longGroup.append(el("option", "", n ? t("tool.export.px", { n }) : t("tool.export.original"), { value: "long:" + n }));
  sizeSel.append(longGroup, shopGroup); // the free long-edge sizes first, the Pro shop sizes after (task 2958)
  sizeSel.value = "long:" + state.longEdge;
  const fitGroup = el("div", "mw-seg mw-seg--2", [], { role: "radiogroup", "aria-label": t("tool.export.fit") });
  for (const [k, label] of [["crop", t("tool.export.crop")], ["pad", t("tool.export.pad")]]) fitGroup.append(el("button", "mw-seg__btn", label, { type: "button", role: "radio", "aria-checked": String(k === state.fit), "data-fit": k }));
  const fitField = el("div", "mw-field mw-half", [el("span", "sk-label", t("tool.export.fit")), fitGroup]); fitField.hidden = true;
  // Pad colour (Pro, since shop sizes are): white, black or any colour picked. The grid, the preview and the export all use it.
  const padGroup = el("div", "mw-seg mw-seg--2", [], { role: "radiogroup", "aria-label": t("tool.export.padColour") });
  for (const [v, label] of [["#ffffff", t("tool.export.padWhite")], ["#000000", t("tool.export.padBlack")]]) padGroup.append(el("button", "mw-seg__btn", label, { type: "button", role: "radio", "aria-checked": String(v === state.padColor), "data-pad": v }));
  const padIn = el("input", "mw-colour", [], { type: "color", value: state.padColor, id: nid("mw-pad"), "aria-label": t("tool.export.padPick"), title: t("tool.export.padPick") });
  const padField = el("div", "mw-field mw-half", [el("span", "sk-label", t("tool.export.padColour")), el("div", "mw-pad", [padGroup, padIn])]); padField.hidden = true;
  const renameIn = el("input", "sk-input mw-mono", [], { type: "text", id: nid("mw-rename"), placeholder: t("tool.export.renamePlaceholder"), maxlength: "100", autocomplete: "off", spellcheck: "false" });
  const renameOut = el("p", "sk-hint mw-note mw-names", t("tool.export.renameHint"));
  const location = el("p", "sk-hint mw-note mw-location", t("tool.export.location"));
  const fmtGroup = el("div", "mw-seg", [], { role: "radiogroup", "aria-label": t("tool.export.format") });
  for (const [k, f] of Object.entries(FORMATS)) fmtGroup.append(el("button", "mw-seg__btn", f.label, { type: "button", role: "radio", "aria-checked": String(k === state.format), "data-fmt": k }));
  const qualIn = el("input", "mw-range", [], { type: "range", min: "40", max: "100", step: "1", value: String(state.quality), id: nid("mw-q") });
  const qualOut = el("output", "mw-out");
  const qualField = field(t("tool.export.quality"), qualIn, qualOut);
  const pngNote = el("p", "sk-hint mw-note mw-half", t("tool.export.pngNote")); pngNote.hidden = true;
  const freeNote = el("p", "sk-hint mw-note", [t("tool.freeNote"), " "]); freeNote.hidden = true;
  const freeMore = el("button", "mw-link", "", { type: "button" }); freeNote.append(freeMore);
  const go = el("button", "sk-btn sk-btn--primary sk-btn--block mw-go", t("tool.download"), { type: "button" });
  const stop = el("button", "sk-btn sk-btn--block", t("tool.cancel"), { type: "button" }); stop.hidden = true;
  const bar = el("div", "mw-bar", [el("span", "mw-bar__fill")], { role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": "0" }); bar.hidden = true;
  const msg = el("p", "as-msg mw-msg", [], { role: "status", "aria-live": "polite" });
  qualField.classList.add("mw-half");
  const sizeField = field(t("tool.export.size"), sizeSel); sizeField.classList.add("mw-half");
  const exportPanel = el("section", "sk-card mw-panel mw-export", [
    el("h2", "mw-panel__title", t("tool.export.title")),
    sizeField, fitField, padField,
    el("div", "mw-field mw-half", [el("span", "sk-label", t("tool.export.format")), fmtGroup]),
    qualField, pngNote,
    el("div", "mw-field", [el("label", "sk-label", [t("tool.export.rename"), " ", el("span", "sk-pill sk-pill--pro", t("tool.mark.tilePro"))], { for: renameIn.id }), renameIn, renameOut]),
    location, freeNote, bar, go, stop, msg,
  ]);

  // Export sits under the photos at desktop width (grid areas in app.css), so Download is next to the grid with no
  // empty column beside it; on a phone the one column reads photos, mark, templates, export, as before.
  const side = el("aside", "mw-side", [markPanel, tplPanel]);
  const main = el("div", "mw-main", [drop, stage]);
  const root = el("div", "mw", [main, side, exportPanel]);
  box.append(root, pickInput, folderInput, logoInput);

  // ---- painting ----
  // A download started from the bar or from the line under the mark field shows its messages there too, where the
  // eye already is; the export panel's message line (the live region) always has them.
  let echoTo = null;
  const say = (text, kind = "") => {
    msg.textContent = text; msg.dataset.kind = kind; msg.classList.remove("as-land"); void msg.offsetWidth; if (kind === "done") msg.classList.add("as-land");
    if (echoTo) { echoTo.textContent = text; echoTo.dataset.kind = kind; echoTo.hidden = !text; }
    else if (!text) barMsg.hidden = true;
  };
  // The line under the mark field: "type here" while it is empty, a Download button once there is a mark.
  function paintMarkHint() {
    if (markHint.hidden) return;
    markHint.textContent = ""; markHint.dataset.kind = "";
    if (textIn.value.trim()) markHint.append(t("tool.mark.ready"), " ", hintGo);
    else markHint.append(t("tool.mark.needText"));
    textIn.setAttribute("aria-invalid", String(!textIn.value.trim()));
  }
  function askForMark() {
    markHint.hidden = false; textIn.setAttribute("aria-describedby", markHint.id); paintMarkHint();
    textIn.scrollIntoView?.({ block: "center" }); textIn.focus({ preventScroll: true });
  }
  function dropMarkHint() { markHint.hidden = true; textIn.removeAttribute("aria-describedby"); textIn.removeAttribute("aria-invalid"); }
  function readMark() {
    return normaliseMark({ text: textIn.value, size: Number(sizeIn.value), color: colourIn.value, opacity: Number(opacityIn.value) / 100,
      position: state.mark.position, margin: DEFAULT_MARK.margin, tile: tileIn.checked, kind: state.mark.kind,
      logoSize: Number(logoSizeIn.value), exact: exactIn.checked, offsetX: Number(offXIn.value), offsetY: Number(offYIn.value) });
  }
  const logoDims = () => (logoImg ? { width: logoImg.width, height: logoImg.height } : null);
  /** The mark (text or logo) on any canvas of w x h: the grid, the preview. */
  function drawOverlay(ctx, w, h, nudge) {
    if (state.mark.kind === "logo") drawLogo(ctx, layoutLogo(w, h, logoDims(), state.mark, nudge), logoImg);
    else drawMark(ctx, layoutMark(w, h, state.mark, measure, nudge));
  }
  function paintKind() {
    const logo = state.mark.kind === "logo";
    for (const b of kindGroup.children) b.setAttribute("aria-checked", String(b.dataset.kind === state.mark.kind));
    markPanel.querySelector(".mw-kind-text").hidden = logo; markPanel.querySelector(".mw-kind-logo").hidden = !logo;
    logoBtn.textContent = logoImg ? t("tool.mark.logoSwap") : t("tool.mark.logoPick");
    markPanel.querySelector(".mw-exact").hidden = !exactIn.checked;
  }
  function paintNudge() {
    const n = state.selected ? nudges.get(state.selected.id) : null;
    nudgeOut.textContent = n ? `${n.x > 0 ? "+" : ""}${n.x}, ${n.y > 0 ? "+" : ""}${n.y}` : "0, 0";
    for (const b of [...nudgeBtns, nudgeReset]) b.disabled = !state.selected;
  }
  function paintNames() {
    const files = state.photos.length ? state.photos.map((p) => p.name) : ["IMG_0001.jpg", "IMG_0002.jpg", "IMG_0003.jpg"];
    const pattern = renameIn.value.trim();
    renameOut.textContent = pattern ? t("tool.export.renamePreview", { list: previewNames(pattern, files, state.format === "jpg" ? "jpg" : state.format).join(", ") }) : t("tool.export.renameHint");
  }
  let tplCurrent = ""; // the template shown in the menu: the one last loaded or saved
  function paintTemplates() {
    const names = templates.list();
    if (!names.some((n) => n.toLowerCase() === tplCurrent.toLowerCase())) tplCurrent = "";
    tplSel.textContent = "";
    tplSel.append(el("option", "", names.length ? t("tool.tpl.pick") : t("tool.tpl.none"), { value: "" }));
    for (const n of names) tplSel.append(el("option", "", n, { value: n }));
    tplSel.disabled = !names.length;
    tplSel.value = names.find((n) => n.toLowerCase() === tplCurrent.toLowerCase()) || "";
    tplRemove.disabled = !tplSel.value;
    tplRemove.hidden = !names.length; // nothing to remove: no red button in view
    tplRemove.setAttribute("aria-label", tplSel.value ? t("tool.tpl.removeLabel", { name: tplSel.value }) : t("tool.tpl.removeNone"));
    tplRemove.title = tplRemove.getAttribute("aria-label");
  }
  // Pro tags ("(Pro)" in the size menu, the small Pro pills) show only on Free: on Pro they would just be noise.
  function paintProTags() {
    const pro = isPro();
    for (const o of shopGroup.children) o.textContent = pro ? o.dataset.label : `${o.dataset.label} (Pro)`;
    for (const pill of root.querySelectorAll(".sk-pill--pro")) pill.style.display = pro ? "none" : "";
    if (pro) proNote.hidden = true; // Pro just turned on: the note has nothing left to say
  }
  function paintOutputs() {
    sizeOut.textContent = `${sizeIn.value}%`; opOut.textContent = `${opacityIn.value}%`; qualOut.textContent = `${qualIn.value}`; logoSizeOut.textContent = `${logoSizeIn.value}%`;
    const fixed = !!findPreset(state.preset)?.width; fitField.hidden = !fixed; padField.hidden = !fixed || state.fit !== "pad";
    for (const d of padGroup.children) d.setAttribute("aria-checked", String(d.dataset.pad === state.padColor));
    if (padIn.value !== state.padColor) padIn.value = state.padColor;
    const lossy = state.format !== "png"; qualField.hidden = !lossy; pngNote.hidden = lossy;
  }
  function paintCount() {
    // Only photos that opened count; the Free note, the Pro line and the buttons use the same number.
    const all = state.photos.length, n = countParts(all, state.photos.filter((p) => p.bad).length).good;
    const [words, badWords] = countWords(all, all - n, t);
    countLine.textContent = words; countLine.hidden = !words; badLine.textContent = badWords; badLine.hidden = !badWords;
    root.classList.toggle("mw--none", all > 0 && !n); // nothing opened: no Download
    const over = !isPro() && n > FREE_LIMIT;
    freeNote.hidden = !over; freeMore.textContent = t("tool.freeMore", { n });
    const runs = over ? FREE_LIMIT : n;
    // All three Download buttons say how many photos go in the ZIP (on Free with more than 10: the first 10), REVIEW-2958.
    go.textContent = barGo.textContent = hintGo.textContent = n > 1 ? t("tool.downloadN", { n: runs }) : t("tool.download");
    drop.hidden = all > 0; stage.hidden = all === 0;
  }
  // The signature moment: every overlay in the grid redraws on each keystroke, fading in over 200 ms the first time.
  function paintMarks() {
    cancelAnimationFrame(paintRaf);
    paintRaf = requestAnimationFrame(() => {
      state.mark = readMark();
      root.classList.toggle("mw--marked", state.mark.kind === "logo" ? !!logoImg : !!state.mark.text);
      paintKind();
      for (const p of state.photos) paintTile(p);
      paintPreview();
    });
  }
  // A grid tile is the export in small too: with a shop size it shows the crop or the pad bands, and the mark sits
  // where it lands on the finished photo. The base is redrawn only when the size, fit or pad colour changes.
  function paintTile(p) {
    if (!p.overlay || !p.tw) return;
    const fixed = !!findPreset(state.preset)?.width;
    let w = p.tw, h = p.th;
    if (fixed) {
      const out = planSize(p.tw, p.th, { preset: state.preset, fit: state.fit, longEdge: 0 }), d = out.draw;
      const k = Math.min(1, THUMB / Math.max(out.width, out.height));
      w = Math.max(1, Math.round(out.width * k)); h = Math.max(1, Math.round(out.height * k));
      const key = `${state.preset}|${state.fit}|${state.padColor}`;
      if (p.baseKey !== key) {
        p.baseKey = key;
        p.base.width = w; p.base.height = h;
        const bctx = p.base.getContext("2d");
        bctx.imageSmoothingQuality = "high";
        bctx.fillStyle = state.padColor; bctx.fillRect(0, 0, w, h);
        bctx.drawImage(p.img, d.sx, d.sy, d.sw, d.sh, d.dx * k, d.dy * k, d.dw * k, d.dh * k);
      }
    } else p.baseKey = "";
    p.base.hidden = !fixed; p.img.hidden = fixed;
    if (p.overlay.width !== w || p.overlay.height !== h) { p.overlay.width = w; p.overlay.height = h; }
    const ctx = p.overlay.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    drawOverlay(ctx, w, h, nudges.get(p.id));
  }
  function paintPreview() {
    if (!previewBmp) return;
    // the preview is the export in small: same size preset, crop or pad, and the same mark plan
    const out = planSize(previewBmp.width, previewBmp.height, { preset: state.preset, fit: state.fit, longEdge: 0 });
    const k = Math.min(1, PREVIEW / Math.max(out.width, out.height));
    const w = Math.round(out.width * k), h = Math.round(out.height * k), d = out.draw;
    if (previewCanvas.width !== w || previewCanvas.height !== h) { previewCanvas.width = w; previewCanvas.height = h; }
    const ctx = previewCanvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, w, h);
    if (out.pad) { ctx.fillStyle = state.padColor; ctx.fillRect(0, 0, w, h); }
    ctx.drawImage(previewBmp, d.sx, d.sy, d.sw, d.sh, d.dx * k, d.dy * k, d.dw * k, d.dh * k);
    drawOverlay(ctx, w, h, state.selected ? nudges.get(state.selected.id) : null);
  }
  async function select(p, ready) {
    state.selected = p;
    for (const li of grid.children) li.classList.toggle("is-on", li.dataset.id === p.id);
    paintNudge();
    previewCanvas.setAttribute("aria-label", t("tool.preview.label", { name: p.name }));
    try {
      const bmp = ready || await createImageBitmap(p.file, { imageOrientation: "from-image" });
      if (state.selected !== p) { bmp.close(); return; }
      previewBmp?.close(); previewBmp = bmp; previewMsg.textContent = t("tool.preview.hint"); preview.classList.remove("is-bad");
      paintPreview();
    } catch {
      previewMsg.textContent = t("tool.preview.fail"); preview.classList.add("is-bad");
    }
  }

  async function selectFirst(list) { // preview on the first photo that opens (3015)
    const pick = state.selected = list[0];
    const hit = await firstThatOpens(list, (p) => createImageBitmap(p.file, { imageOrientation: "from-image" }));
    if (state.selected !== pick) return hit?.out.close();
    select(hit ? hit.item : pick, hit?.out);
  }

  // ---- adding photos ----
  let heicOpens = null; // null until a HEIC file has been tried in this browser, then true or false
  async function addFiles(list) {
    const fresh = [], left = [], items = [];
    await fontReady();
    for (const item of list) {
      const file = item.file || item, name = item.path || file.webkitRelativePath || file.name;
      items.push({ file, name, kind: sortFile(file.name, file.type) });
    }
    // HEIC: Safari on a Mac can open it, Chrome cannot. Try first; leave them out only when that fails.
    const heic = items.filter((i) => i.kind === "try");
    if (heic.length && heicOpens !== true) heicOpens = await opensAny(heic.map((i) => i.file), (f) => Promise.race([createImageBitmap(f, { imageOrientation: "from-image", resizeWidth: THUMB, resizeQuality: "low" }), new Promise((_, no) => setTimeout(no, 8000))]));
    for (const i of items) {
      if (i.kind === "photo" || (i.kind === "try" && heicOpens)) fresh.push({ id: nid("p"), file: i.file, name: i.file.name, path: i.name });
      else if (i.kind !== "ignore") left.push({ name: i.file.name, why: whyLeftOut(i.file.name, i.file.type) });
    }
    const lines = leftOutLines(left, t);
    skipped.textContent = ""; skipped.append(...lines.map((line) => el("span", "mw-skipped__line", line)));
    skipped.hidden = !lines.length;
    if (!fresh.length) { if (!state.photos.length) say(t("tool.empty"), "error"); return; }
    state.photos.push(...fresh);
    for (const p of fresh) {
      const img = el("img", "mw-tile__img", [], { alt: "", decoding: "async" });
      p.overlay = el("canvas", "mw-tile__mark", [], { "aria-hidden": "true" });
      p.base = el("canvas", "mw-tile__img", [], { "aria-hidden": "true" }); p.base.hidden = true; // the photo at the shop size, when one is set
      const btn = el("button", "mw-tile__btn", [img, p.base, p.overlay], { type: "button", "aria-label": p.name, title: p.name });
      const li = el("li", "mw-tile is-loading", [btn], { "data-id": p.id });
      li.style.setProperty("--i", String(Math.min(grid.children.length, 24)));
      btn.addEventListener("click", () => select(p));
      grid.append(li); p.li = li; p.img = img;
      thumbQueue = thumbQueue.then(() => thumb(p)); // one at a time
    }
    paintCount(); paintNames();
    if (!state.selected || preview.classList.contains("is-bad")) selectFirst(fresh); // a new batch moves the preview off a photo that could not be opened
    say("");
    // Count that photos were added (src/app/count.js), once per page load, own photos or the sample ones alike.
    // Nothing about them is passed: no file name, size, photo, count or setting.
    onAdd();
  }
  async function thumb(p) {
    try {
      const bmp = await createImageBitmap(p.file, { imageOrientation: "from-image", resizeWidth: THUMB, resizeQuality: "medium" });
      p.tw = bmp.width; p.th = bmp.height;
      const c = makeCanvas(bmp.width, bmp.height); c.getContext("2d").drawImage(bmp, 0, 0); bmp.close();
      p.url = URL.createObjectURL(await blobOf(c, "image/jpeg", 0.82));
      p.img.src = p.url;
      await p.img.decode().catch(() => {}); // the tile base draws from it
      p.li.classList.remove("is-loading");
      paintTile(p);
    } catch {
      p.bad = true; p.li.classList.remove("is-loading"); p.li.classList.add("is-bad");
      paintCount(); // the count line counts only photos that opened
      p.li.querySelector(".mw-tile__btn").append(el("span", "mw-tile__bad", t("tool.thumbFail")));
    }
  }
  // "Try it on 8 shop photos": real photos (./shop-photos/), loaded only now; painted ones offline. Typed text is kept.
  const shopFile = async (canvas, name) => new File([await blobOf(canvas, "image/jpeg", 0.9)], name, { type: "image/jpeg", lastModified: Date.now() });
  async function realShopPhoto(spec) {
    const img = new Image(); img.decoding = "async";
    img.src = new URL(REAL_DIR + spec.file, import.meta.url).href;
    await Promise.race([img.decode(), new Promise((_, no) => setTimeout(() => no(new Error("slow")), 12000))]); // rejects when the file cannot be had
    const c = makeCanvas(img.naturalWidth, img.naturalHeight); c.getContext("2d").drawImage(img, 0, 0);
    return shopFile(c, spec.file);
  }
  function drawnShopPhoto(spec, i) {
    const c = makeCanvas(spec.tall ? 1200 : 1600, spec.tall ? 1600 : 1200);
    paintShopPhoto(c.getContext("2d"), c.width, c.height, spec, i + 1);
    return shopFile(c, spec.file);
  }
  async function loadShopPhotos() {
    if (state.busy || shopBtn.disabled) return;
    shopBtn.disabled = true; shopBtn.textContent = t("tool.drop.tryBusy");
    try {
      const { files } = await shopFiles(realShopPhoto, drawnShopPhoto);
      if (!textIn.value.trim() && state.mark.kind === "text") textIn.value = t("tool.drop.tryMark");
      await addFiles(files); paintOutputs(); paintMarks();
    } catch { say(t("tool.drop.tryFail"), "error"); }
    finally { shopBtn.disabled = false; shopBtn.textContent = t("tool.drop.try", { n: REAL_PHOTOS.length }); }
  }
  /** The block under the Done line: n photos went in the ZIP, left stayed out (Free with more than 10). */
  function showNext(after, n, left) {
    nextWhere.textContent = t("tool.next.where");
    const pro = isPro();
    nextProLine.hidden = pro;
    if (!pro) nextPro.textContent = left > 1 ? t("tool.next.left", { n: left, price: t("licView.price") }) : left === 1 ? t("tool.next.leftOne", { price: t("licView.price") }) : t("tool.next.pro", { price: t("licView.price") });
    after.after(next); next.hidden = false; next.scrollIntoView?.({ block: "nearest" });
  }
  nextAgain.addEventListener("click", () => { clearAll(); pickBtn.focus(); });
  nextSee.addEventListener("click", () => onNeedPro({ title: gateTitle() }));
  function clearAll() {
    if (state.busy) return;
    next.hidden = true;
    for (const p of state.photos) if (p.url) URL.revokeObjectURL(p.url);
    state.photos = []; state.selected = null; grid.textContent = ""; previewBmp?.close(); previewBmp = null; nudges.clear(); paintNudge();
    skipped.hidden = true; say(""); dropMarkHint(); paintCount();
  }

  // ---- export ----
  async function download(e) {
    if (state.busy) return;
    const from = e?.currentTarget;
    echoTo = from === barGo ? barMsg : from === hintGo ? markHint : null;
    if (echoTo !== barMsg) barMsg.hidden = true;
    let finished = false; // set once the ZIP is saved; the counter hears about it only after the batch has ended
    next.hidden = true; const nextAfter = echoTo === barMsg ? barMsg : msg; // where the next-step block goes: under the line the eye is on
    state.mark = readMark();
    if (!state.photos.length) { say(t("tool.empty"), "error"); echoTo = null; return; }
    // No mark yet: not a dead end. The field takes focus with the line under it, which becomes a Download button once typed.
    if (state.mark.kind === "text" && !state.mark.text) { echoTo = null; barMsg.hidden = true; say(t("tool.noText"), "error"); askForMark(); return; }
    if (echoTo !== markHint) dropMarkHint(); else textIn.removeAttribute("aria-invalid");
    if (state.mark.kind === "logo" && !logoImg) { say(t("tool.noLogo"), "error"); echoTo = null; logoBtn.focus(); return; }
    const pro = isPro();
    state.rename = renameIn.value.trim();
    const blocked = [[state.mark.tile, "tile"], [state.mark.exact, "placement"], [nudges.size, "nudge"], [state.preset, "presets"], [state.rename, "rename"]]
      .find(([on, f]) => on && !allowed(pro, f));
    if (blocked) { echoTo = null; needPro(blocked[1]); return; }
    const good = state.photos.filter((p) => !p.bad), { run } = planBatch(good, allowed(isPro(), "unlimited"), FREE_LIMIT);
    state.busy = true; state.cancel = false; root.classList.add("is-busy");
    go.hidden = true; stop.hidden = false; bar.hidden = false; barGo.disabled = true; barGo.setAttribute("aria-busy", "true"); setBar(0, run.length);
    try {
      await fontReady();
      const r = await runBatch(run, { longEdge: state.longEdge, preset: state.preset, fit: state.fit, padColor: state.padColor, format: state.format, quality: state.quality, mark: state.mark, logo: logoDims() },
        steps,
        { onProgress: ({ done, total }) => setBar(done, total), isCancelled: () => state.cancel, rename: renamePattern(state.rename), nudgeOf: (p) => nudges.get(p.id) });
      if (r.cancelled) { say(t("tool.cancelled")); return; }
      const webp = r.failed.length && r.failed.length === run.length && state.format === "webp";
      if (!r.names.length) { say(webp ? t("tool.webpUnsupported") : t("tool.noneDone"), "error"); return; }
      const blob = new Blob(r.parts, { type: "application/zip" });
      const a = el("a", "", [], { href: URL.createObjectURL(blob), download: `${APP.slug}-${new Date().toISOString().slice(0, 10)}.zip` });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      if (r.failed.length) say(t("tool.doneSome", { n: r.names.length, failed: r.failed.length, list: r.failed.map((f) => `${f.name} (${f.reason})`).join("; ") }), "error");
      else say(t("tool.done", { n: r.names.length }), "done");
      finished = true;
      showNext(nextAfter, r.names.length, good.length - run.length); // photos that could not be opened are not "stayed out": Pro would skip them too
    } catch (e) {
      say(t("tool.failed", { reason: String(e?.message || "").includes("WEBP") ? t("tool.webpUnsupported") : "the browser stopped it. Try fewer photos at a time." }), "error");
    } finally {
      state.busy = false; root.classList.remove("is-busy"); go.hidden = false; stop.hidden = true; bar.hidden = true; barGo.disabled = false; barGo.removeAttribute("aria-busy");
      echoTo = null;
    }
    // Count one finished export (src/app/count.js), after the work is done and the ZIP saved, never while it runs.
    // Nothing about it is passed: no file name, size, photo, count or setting.
    if (finished) onFinish();
  }
  function setBar(done, total) {
    const pct = total ? Math.round((done / total) * 100) : 0;
    bar.setAttribute("aria-valuenow", String(pct)); bar.firstChild.style.width = `${pct}%`;
    say(t("tool.working", { done, total }));
  }

  // ---- wiring ----
  pickBtn.addEventListener("click", () => pickInput.click());
  moreBtn.addEventListener("click", () => pickInput.click());
  folderBtn.addEventListener("click", () => folderInput.click());
  shopBtn.addEventListener("click", loadShopPhotos);
  clearBtn.addEventListener("click", clearAll);
  pickInput.addEventListener("change", () => { addFiles([...pickInput.files]); pickInput.value = ""; });
  folderInput.addEventListener("change", () => { addFiles([...folderInput.files]); folderInput.value = ""; });
  for (const zone of [drop, stage]) {
    zone.addEventListener("dragover", (e) => { e.preventDefault(); root.classList.add("is-over"); });
    zone.addEventListener("dragleave", (e) => { if (!zone.contains(e.relatedTarget)) root.classList.remove("is-over"); });
    zone.addEventListener("drop", async (e) => { e.preventDefault(); root.classList.remove("is-over"); addFiles(await filesFromDrop(e.dataTransfer)); });
  }
  for (const i of [textIn, sizeIn, colourIn, opacityIn]) i.addEventListener("input", () => { paintOutputs(); paintMarks(); });
  textIn.addEventListener("input", paintMarkHint);
  tileIn.addEventListener("change", () => {
    if (tileIn.checked && !allowed(isPro(), "tile")) { tileIn.checked = false; needPro("tile", tileRow); return; }
    paintMarks();
  });
  posGrid.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pos]"); if (!b) return;
    state.mark.position = b.dataset.pos;
    for (const d of posGrid.children) d.setAttribute("aria-checked", String(d === b));
    paintMarks();
  });
  fmtGroup.addEventListener("click", (e) => {
    const b = e.target.closest("[data-fmt]"); if (!b) return;
    state.format = b.dataset.fmt;
    for (const d of fmtGroup.children) d.setAttribute("aria-checked", String(d === b));
    paintOutputs(); paintNames();
  });
  sizeSel.addEventListener("change", () => {
    const [kind, v] = sizeSel.value.split(":");
    if (kind === "preset" && !allowed(isPro(), "presets")) { sizeSel.value = state.preset ? "preset:" + state.preset : "long:" + state.longEdge; needPro("presets", sizeField); return; }
    if (kind === "preset") state.preset = v; else { state.preset = ""; state.longEdge = Number(v); }
    paintOutputs(); paintMarks();
  });
  fitGroup.addEventListener("click", (e) => {
    const b = e.target.closest("[data-fit]"); if (!b) return;
    state.fit = b.dataset.fit;
    for (const d of fitGroup.children) d.setAttribute("aria-checked", String(d === b));
    paintOutputs(); paintMarks();
  });
  const setPad = (v) => { if (!allowed(isPro(), "presets")) { needPro("presets", padField); return; } state.padColor = v; paintOutputs(); paintMarks(); };
  padGroup.addEventListener("click", (e) => { const b = e.target.closest("[data-pad]"); if (b) setPad(b.dataset.pad); });
  padIn.addEventListener("input", () => setPad(padIn.value.toLowerCase()));
  renameIn.addEventListener("input", paintNames);
  renameIn.addEventListener("focus", () => { if (!allowed(isPro(), "rename")) { renameIn.blur(); needPro("rename", renameIn.parentElement); } });
  kindGroup.addEventListener("click", (e) => {
    const b = e.target.closest("[data-kind]"); if (!b) return;
    state.mark.kind = b.dataset.kind; paintMarks();
    if (state.mark.kind === "logo" && !logoImg) logoInput.click();
  });
  logoBtn.addEventListener("click", () => logoInput.click());
  async function setLogo(blob) {
    try {
      const bmp = await createImageBitmap(blob);
      logoImg?.close?.(); logoImg = bmp; logoNote.textContent = t("tool.mark.logoNone"); logoNote.dataset.kind = "";
      const c = logoThumb.getContext("2d"), k = Math.min(72 / bmp.width, 40 / bmp.height);
      c.clearRect(0, 0, 72, 40); c.drawImage(bmp, (72 - bmp.width * k) / 2, (40 - bmp.height * k) / 2, bmp.width * k, bmp.height * k);
      return true;
    } catch { logoNote.textContent = t("tool.mark.logoBad"); logoNote.dataset.kind = "error"; return false; }
  }
  logoInput.addEventListener("change", async () => {
    const file = logoInput.files?.[0]; logoInput.value = ""; if (!file) return;
    if (await setLogo(file)) {
      state.mark.kind = "logo";
      state.logoUrl = file.size <= 290_000 ? await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => ok(null); r.readAsDataURL(file); }) : null;
    }
    paintMarks();
  });
  exactIn.addEventListener("change", () => {
    if (exactIn.checked && !allowed(isPro(), "placement")) { exactIn.checked = false; needPro("placement", exactRow); return; }
    paintMarks();
  });
  for (const i of [offXIn, offYIn, logoSizeIn]) i.addEventListener("input", () => { paintOutputs(); paintMarks(); });
  for (const b of nudgeBtns) b.addEventListener("click", () => {
    if (!state.selected) return;
    if (!allowed(isPro(), "nudge")) { needPro("nudge", b.closest(".mw-nudge")); return; }
    const n = nudges.get(state.selected.id) || { x: 0, y: 0 };
    nudges.set(state.selected.id, { x: n.x + Number(b.dataset.dx), y: n.y + Number(b.dataset.dy) });
    paintNudge(); paintMarks();
  });
  nudgeReset.addEventListener("click", () => { if (state.selected) { nudges.set(state.selected.id, null); paintNudge(); paintMarks(); } });
  tplSave.addEventListener("click", () => {
    if (!allowed(isPro(), "templates")) { needPro("templates", tplSave.parentElement); return; }
    const name = tplName.value.trim();
    const ok = templates.save(name, { mark: readMark(), export: { preset: state.preset, fit: state.fit, padColor: state.padColor, longEdge: state.longEdge, format: state.format, quality: state.quality }, logo: state.logoUrl, rename: renameIn.value.trim() });
    say(ok ? t("tool.tpl.saved", { name }) : t("tool.tpl.failed"), ok ? "done" : "error");
    if (ok) { tplName.value = ""; tplCurrent = name; tplNote.textContent = ""; paintTemplates(); }
  });
  // Remove is never gated: a lapsed Pro can still tidy the list. One click removes; the message line holds an Undo.
  tplRemove.addEventListener("click", () => {
    const gone = tplSel.value && templates.remove(tplSel.value);
    if (!gone) return;
    tplCurrent = ""; paintTemplates();
    const undo = el("button", "sk-btn sk-btn--quiet sk-btn--sm mw-undo", t("tool.tpl.undo"), { type: "button" });
    undo.addEventListener("click", () => {
      if (!templates.restore(gone)) { tplNote.textContent = ""; return; }
      tplCurrent = gone.template.name; paintTemplates(); tplNote.textContent = t("tool.tpl.back", { name: gone.template.name }); tplSel.focus();
    });
    tplNote.textContent = t("tool.tpl.removed", { name: gone.template.name }) + " "; tplNote.append(undo); undo.focus();
  });
  tplSel.addEventListener("change", async () => {
    const tpl = templates.load(tplSel.value); if (!tpl) { tplCurrent = ""; paintTemplates(); return; }
    if (!allowed(isPro(), "templates")) { tplSel.value = ""; tplRemove.disabled = true; needPro("templates", tplSel.parentElement); return; }
    tplCurrent = tpl.name; tplNote.textContent = ""; paintTemplates();
    const m = tpl.mark;
    textIn.value = m.text; sizeIn.value = String(m.size); colourIn.value = m.color; opacityIn.value = String(Math.round(m.opacity * 100));
    tileIn.checked = m.tile; exactIn.checked = m.exact; offXIn.value = String(m.offsetX); offYIn.value = String(m.offsetY); logoSizeIn.value = String(m.logoSize);
    state.mark.position = m.position; state.mark.kind = m.kind;
    for (const d of posGrid.children) d.setAttribute("aria-checked", String(d.dataset.pos === m.position));
    const e = tpl.export; state.preset = e.preset; state.fit = e.fit; state.padColor = e.padColor || "#ffffff"; state.longEdge = e.longEdge || state.longEdge; state.format = e.format; state.quality = e.quality;
    sizeSel.value = e.preset ? "preset:" + e.preset : "long:" + state.longEdge; qualIn.value = String(e.quality);
    for (const d of fitGroup.children) d.setAttribute("aria-checked", String(d.dataset.fit === e.fit));
    for (const d of fmtGroup.children) d.setAttribute("aria-checked", String(d.dataset.fmt === e.format));
    renameIn.value = tpl.rename;
    if (tpl.logo) { const bin = atob(tpl.logo.split(",")[1]), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      if (await setLogo(new Blob([bytes], { type: tpl.logo.slice(5, tpl.logo.indexOf(";")) }))) state.logoUrl = tpl.logo; }
    paintOutputs(); paintNames(); paintMarks(); say(t("tool.tpl.loaded", { name: tpl.name }), "done");
  });
  qualIn.addEventListener("input", () => { state.quality = Number(qualIn.value); paintOutputs(); });
  go.addEventListener("click", download);
  barGo.addEventListener("click", download);
  hintGo.addEventListener("click", download);
  stop.addEventListener("click", () => { state.cancel = true; });
  freeMore.addEventListener("click", () => onNeedPro({ title: gateTitle("unlimited"), body: t("gate.limit", { max: FREE_LIMIT }) }));
  fontReady().then(paintMarks);
  paintOutputs(); paintCount(); paintKind(); paintNudge(); paintNames(); paintTemplates(); paintProTags();
  return { paintProTags, paintCount };
}
