// "Adjust": all that is not your name, in two short pages, Mark and Files. A good result needs none of it; every control
// shows on the wall at once.
import { h, canvas, into } from "./ui.js";
import { LOOKS, FONTS, PLACES, fontCss, dayLook } from "../engine/mark.js";
import { SIZE_PRESETS, findPreset } from "../engine/sizes.js";
import { previewNames } from "../engine/names.js";
import { toldLine, TOLD, DAYS } from "../engine/told.js";

const seg = (label, items, value, on) => h("div.seg", { role: "radiogroup", "aria-label": label }, items.map(([v, text]) => h("button.seg__b", { type: "button", role: "radio", "aria-checked": String(v === value), onclick: () => on(v) }, text)));
const row = (label, ...kids) => h("div.set", null, h("span.set__label", null, label), h("div.set__body", null, ...kids));

/** opts: { t, state(), set(part, change), preview(canvas, mark), isPro(), needPro(), hasWords(), firstTwo(), send(), marks: { list, save, load, remove } } */
export function createPanel(opts) {
  const { t } = opts; let page = "mark";
  const body = h("div.panel__body"), tabs = h("div.panel__tabs", { role: "tablist" });
  const el = h("div.panel", { id: "adjust", role: "dialog", "aria-label": t("adj.title"), hidden: true }, tabs, body);
  const slider = (label, value, on, name) => { const out = h("output", null, String(value)), i = h("input.range", { type: "range", min: 0, max: 100, value, "aria-label": label, "data-key": name, oninput: () => { out.textContent = i.value; i.style.setProperty("--at", `${i.value}%`); on(Number(i.value)); } }); i.style.setProperty("--at", `${value}%`); return h("label.set.set--slide", null, h("span.set__label", null, label), i, out); };
  const pro = (label, hint) => h("button.prorow", { type: "button", onclick: () => opts.needPro() }, h("span", null, label, h("small", null, hint)), h("span.tag", null, "Pro"));
  function markPage() {
    const { mark, logo } = opts.state(), set = (c) => opts.set("mark", c), kids = [];
    kids.push(h("div.looks", { role: "radiogroup", "aria-label": t("adj.look") }, LOOKS.map((k) => { const c = canvas(208, 144); c.dataset.look = k; return h("button.looks__b", { type: "button", role: "radio", "aria-checked": String(mark.look === k), "data-key": `look-${k}`, onclick: () => { set({ look: k }); draw(); } }, c, t(`look.${k}`)); })));
    kids.push(slider(t("adj.size"), mark.size[mark.look], (v) => set({ size: { ...mark.size, ...opts.state().mark.size, [opts.state().mark.look]: v } }), "size"));
    if (mark.look !== "frame") kids.push(slider(t("adj.strength"), mark.strength[mark.look], (v) => set({ strength: { ...opts.state().mark.strength, [opts.state().mark.look]: Math.max(5, v) } }), "strength"));
    if (opts.hasWords()) kids.push(row(t("adj.font"), h("div.fonts", { role: "radiogroup", "aria-label": t("adj.font") }, FONTS.filter((f) => !f.gap || mark.font === f.id).map((f) => { const b = h("button.fonts__b", { type: "button", role: "radio", "aria-checked": String(mark.font === f.id), "aria-label": t(`font.${f.id}`), title: t(`font.${f.id}`), "data-key": `font-${f.id}`, onclick: () => { set({ font: f.id }); draw(); } }, (f.caps ? (mark.text.trim() || "Name").toUpperCase() : mark.text.trim() || "Name").replace(/^[\s\u00a9]+/, "").split(/\s+/)[0].slice(0, 9)); b.style.font = fontCss(f.id, 15 * Math.min(1.45, f.scale) * Math.min(1, (f.id === "signature" ? 6 : 7) / b.textContent.length)); return b; }))));
    const choose = (label, key, value, items) => { const s = h("select.pick", { "aria-label": label, "data-key": key, onchange: () => { set(key === "day" ? dayLook(opts.state().mark, s.value) : { [key]: s.value }); draw(); } }, items.map(([v, text]) => h("option", { value: v, selected: v === value }, text))); return s; }, now = { date: "2026:03:12 09:41:00" };
    kids.push(row(t("adj.told"), choose(t("adj.told"), "told", mark.told, (opts.state().lead === "date" ? TOLD : ["", ...TOLD]).map((k) => [k, t(`told.${k}`)])), mark.told.includes("d") ? choose(t("adj.day"), "day", mark.day, DAYS.map((k) => { const x = toldLine(now, { told: "d", day: k }); return [k, k === "film" ? t("day.film", { x }) : x]; })) : null));
    if (!logo || logo.mono || opts.hasWords()) {
      const custom = !["auto", "#ffffff", "#121215"].includes(mark.color), pick = h("input.swatch__pick", { type: "color", value: custom ? mark.color : "#c8381a", "aria-label": t("adj.ownColour"), oninput: () => set({ color: pick.value }), onchange: () => draw() });
      const dot = (v, cls, text) => h(`button.swatch.${cls}`, { type: "button", role: "radio", "aria-checked": String(mark.color === v), "aria-label": text, title: text, "data-key": `ink-${cls}`, onclick: () => { set({ color: v }); draw(); } });
      const own = h("span.swatch.swatch--own", { "data-on": String(custom), title: t("adj.ownColour") }, pick); if (custom) own.style.background = mark.color;
      kids.push(row(t("adj.ink"), h("div.swatches", { role: "radiogroup", "aria-label": t("adj.ink") }, dot("auto", "swatch--auto", t("ink.auto")), dot("#ffffff", "swatch--light", t("ink.light")), dot("#121215", "swatch--dark", t("ink.dark")), own, h("span.set__say", null, mark.color === "auto" ? t("ink.autoSay") : ""))));
    }
    if (mark.look === "corner") {
      const same = mark.place !== "auto";
      kids.push(row(t("adj.place"), h("div.place", null, seg(t("adj.place"), [["auto", t("place.auto")], ["same", t("place.same")]], same ? "same" : "auto", (v) => { opts.set("place", v === "auto" ? "auto" : "br"); draw(); }),
        same ? h("div.grid9", { role: "radiogroup", "aria-label": t("place.pick") }, PLACES.map((p) => h("button.grid9__b", { type: "button", role: "radio", "aria-checked": String(mark.place === p), "aria-label": t(`place.${p}`), "data-key": `place-${p}`, onclick: () => { opts.set("place", p); draw(); } }))) : h("span.set__say", null, t("place.autoSay")))));
    }
    if (mark.look === "frame") kids.push(h("label.tick", null, h("input", { type: "checkbox", checked: mark.camera, "data-key": "camera", onchange: (e) => set({ camera: e.target.checked }) }), h("span", null, t("adj.camera"), h("small", null, t("adj.cameraSay")))));
    if (mark.text.trim()) kids.push(row(t("adj.team"), h("button.btn", { type: "button", "data-key": "send", onclick: () => opts.send() }, t("done.send"))));
    if (!opts.isPro()) kids.push(pro(t("pro.marks"), t("pro.marksSay")));
    else {
      const list = opts.marks.list(), nm = h("input.text", { type: "text", maxLength: 40, placeholder: t("marks.name"), "aria-label": t("marks.name"), "data-key": "mark-name", onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); keep(); } } }), keep = () => { if (opts.marks.save(nm.value)) draw(); else nm.focus(); };
      kids.push(row(t("pro.marks"), h("div.saved", null, list.map((n) => h("span.saved__b", null, h("button", { type: "button", onclick: () => { opts.marks.load(n); draw(); } }, n), h("button.saved__x", { type: "button", "aria-label": t("marks.remove", { name: n }), onclick: () => { opts.marks.remove(n); draw(); } }, "\u00d7"))), h("span.saved__new", null, nm, h("button.btn", { type: "button", onclick: keep }, t("marks.keep"))))));
    }
    return kids;
  }
  function filesPage() {
    const { out } = opts.state(), set = (c, again) => { opts.set("out", c); if (again) draw(); }, kids = [], p = findPreset(out.preset);
    const size = h("select.pick", { "aria-label": t("file.size"), "data-key": "preset", onchange: () => set({ preset: size.value }, true) }, h("option", { value: "" }, t("size.same")), SIZE_PRESETS.map((s) => h("option", { value: s.id, selected: s.id === out.preset }, t(`size.${s.id}`))));
    kids.push(row(t("file.size"), size));
    if (p?.width) { kids.push(row(t("file.fit"), h("div.place", null, seg(t("file.fit"), [["crop", t("fit.crop")], ["pad", t("fit.pad")]], out.fit, (v) => set({ fit: v }, true)), out.fit === "pad" ? seg(t("file.ground"), [["#ffffff", t("ink.light")], ["#121215", t("ink.dark")]], out.pad, (v) => set({ pad: v }, true)) : null))); }
    kids.push(row(t("file.type"), seg(t("file.type"), [["same", t("type.same")], ["jpg", "JPG"], ["png", "PNG"], ["webp", "WebP"]], out.type, (v) => set({ type: v }, true))));
    kids.push(h("label.tick", null, h("input", { type: "checkbox", checked: out.owner, "data-key": "owner", onchange: (e) => set({ owner: e.target.checked }) }), h("span", null, t("file.owner"), h("small", null, t("file.ownerSay")))));
    if (!opts.isPro()) kids.push(pro(t("pro.sizes"), t("pro.sizesSay")), pro(t("pro.names"), t("pro.namesSay")));
    else {
      kids.push(row(t("pro.sizes"), h("div.many", null, SIZE_PRESETS.filter((s) => s.id !== out.preset).map((s) => h("label.many__b", null, h("input", { type: "checkbox", checked: out.extra.includes(s.id), onchange: (e) => set({ extra: SIZE_PRESETS.map((x) => x.id).filter((id) => (id === s.id ? e.target.checked : opts.state().out.extra.includes(id))) }) }), h("span", null, t(`size.${s.id}`)))))));
      const say = h("span.set__say"), tell = () => { const n = opts.firstTwo(); say.textContent = nm.value.trim() ? previewNames(nm.value, n.length ? n : ["IMG_2041.jpg", "IMG_2042.jpg"], "jpg", { count: 2 }).join(", ") : t("names.empty"); }, nm = h("input.text", { type: "text", maxLength: 100, value: out.names, placeholder: "listing-{n:3}", spellcheck: false, "aria-label": t("pro.names"), "data-key": "names", oninput: () => { set({ names: nm.value }); tell(); } }); tell();
      kids.push(row(t("pro.names"), h("div.place", null, nm, say)));
    }
    return kids;
  }
  function draw() {
    if (el.hidden) return; const key = document.activeElement?.dataset?.key, had = el.contains(document.activeElement);
    tabs.replaceChildren(...["mark", "files"].map((k) => h("button.panel__tab", { type: "button", role: "tab", "aria-selected": String(page === k), "data-key": `tab-${k}`, onclick: () => { page = k; draw(); } }, t(`adj.${k}`))));
    body.replaceChildren(...(page === "mark" ? markPage() : filesPage())); looks();
    if (had) into(key && el.querySelector(`[data-key="${key}"]`) || el.querySelector(".panel__tab"));
  }
  const looks = () => { for (const c of body.querySelectorAll("canvas[data-look]")) opts.preview(c, c.dataset.look); };
  return { el, draw, looks, page(p) { page = p; }, open(on = true) { el.hidden = !on; if (on) { draw(); into(el.querySelector('[aria-checked="true"]')); } }, get isOpen() { return !el.hidden; } };
}
