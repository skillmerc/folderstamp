// The wall: every photo at once, uncropped, each wearing its mark: a canvas over the <img>, repainted as the name is typed.
// Only tiles near the screen are painted, so 1,000 photos type as smoothly as 10.
import { h, icon, isPhone, into } from "./ui.js";
import { layoutRows, aimFor, aimFew } from "../engine/rows.js";

/** opts: { t, plan(photo) -> compose(), paint(ctx, plan, k, photo), chip(photo, plan) -> { text, to, short, tiny (one or several, longest first), out } or null, onOpen(photo), onRemove(photo), room() -> height } */
export function createWall(box, opts) {
  const tiles = new Map(), near = new Set(), dirty = new Set(); let photos = [], raf = 0, width = 0, sizes = "";
  const eye = new IntersectionObserver((list) => { for (const e of list) { const t = tiles.get(e.target.dataset.id); if (!t) continue; if (e.isIntersecting) { near.add(t); touch(t); } else { near.delete(t); t.mark.width = t.mark.height = 0; t.stale = true; } } }, { rootMargin: "500px 0px" });
  const touch = (t) => { dirty.add(t); raf ||= requestAnimationFrame(flush); };
  function flush() {
    raf = 0; const dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const t of dirty) {
      if (!near.has(t) || !t.box) continue; const p = opts.plan(t.photo), k = t.box.w / p.W, d = p.draw, scale = (d.dw / d.sw) * k;
      Object.assign(t.clip.style, { left: `${d.dx * k}px`, top: `${d.dy * k}px`, width: `${d.dw * k}px`, height: `${d.dh * k}px` });
      Object.assign(t.img.style, { width: `${t.photo.w * scale}px`, height: `${t.photo.h * scale}px`, left: `${-d.sx * scale}px`, top: `${-d.sy * scale}px` });
      t.el.style.background = p.ground || "";
      const W = Math.round(t.box.w * dpr), H = Math.round(t.box.h * dpr); if (t.mark.width !== W || t.mark.height !== H) { t.mark.width = W; t.mark.height = H; }
      const c = t.mark.getContext("2d"); c.clearRect(0, 0, W, H); opts.paint(c, p, W / p.W, t.photo); t.stale = false; label(t, opts.chip(t.photo, p), p.words);
    }
    dirty.clear();
  }
  function label(t, chip, words) {
    const key = [words, ...(chip ? [chip.text, chip.to, chip.out, t.box.w] : [])].join(); if (t.said === key) return; t.said = key; t.chip.hidden = !chip; const put = (x) => t.chip.replaceChildren(...(chip ? [chip.out ? h("s", null, x) : x].concat(chip.to && x === chip.text ? [icon("to", 12), chip.to] : []) : [])); put(chip?.text); for (const x of [chip?.short].concat(chip?.tiny)) if (x && t.chip.scrollWidth > t.chip.clientWidth) put(x);
    t.open.setAttribute("aria-label", [opts.t("wall.open", { name: t.photo.name }), words, chip && (chip.out ? opts.t("chip.out", { what: chip.text }) : chip.to ? opts.t("chip.to", { from: chip.text, to: chip.to }) : chip.text)].filter(Boolean).join(", "));
  }
  function tile(photo) {
    const img = h("img", { alt: "", decoding: "async", draggable: false }), mark = h("canvas.tile__mark"), clip = h("span.tile__clip", null, img), chip = h("span.tile__chip", { hidden: true, "aria-hidden": "true" });
    const open = h("button.tile__open", { type: "button", "aria-label": opts.t("wall.open", { name: photo.name }), onclick: () => opts.onOpen(photo) }, clip, mark, h("span.tile__done", null, icon("check", 14)));
    const el = h("li.tile", { "data-id": photo.id }, open, chip, photo.sample ? null : h("button.tile__out", { type: "button", "aria-label": opts.t("wall.out", { name: photo.name }), title: opts.t("wall.outShort"), onclick: () => opts.onRemove(photo) }, icon("close", 14)));
    const t = { photo, el, img, mark, clip, chip, open, box: null, stale: true, said: "" }; tiles.set(photo.id, t); eye.observe(el); return t;
  }
  function look(t) {
    const p = t.photo; if (p.src && t.img.src !== p.src) t.img.src = p.src;
    t.el.classList.toggle("is-soft", !p.ready); t.el.classList.toggle("is-bad", !!p.bad); if (p.bad) t.el.dataset.bad = opts.t(p.bad === "heic" ? "tile.heic" : "tile.bad");
    if (p.ready && !t.stamped) { t.stamped = true; t.el.classList.add("is-stamped"); }
  }
  function lay() {
    if (!box.clientWidth) { width = 0; return; } // covered: laid out when it is back
    if (!photos.length) { box.replaceChildren(); box.style.height = "0px"; return; }
    width = box.clientWidth; const phone = isPhone(), gap = phone ? 6 : 10, ratios = photos.map((p) => { const q = opts.plan(p); return q.W / q.H; }), room = opts.room();
    const aim = Math.max(phone ? aimFew(opts.few(), width, opts.room(0)) : 0, aimFor(ratios, width, room, phone)); let { boxes, height } = layoutRows(ratios, width, aim, gap, photos.length < 4 ? room : Infinity);
    if (!phone && photos[0].sample && height > room) { const k = Math.max(0.5, room / height), dx = (width * (1 - k)) / 2; ({ boxes, height } = layoutRows(ratios, width * k, aim * k, gap)); for (const b of boxes) b.x += dx; } // all eight marks show above the dock
    photos.forEach((p, i) => { const t = tiles.get(p.id), b = boxes[i]; t.box = b; Object.assign(t.el.style, { transform: `translate(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px)`, width: `${b.w.toFixed(1)}px`, height: `${b.h.toFixed(1)}px` }); t.el.style.setProperty("--i", Math.min(i, 24)); touch(t); });
    box.style.height = `${Math.ceil(height)}px`; sizes = shape();
  }
  const shape = () => { const p = photos[0] && opts.plan(photos[0]); return p ? `${p.W}x${p.H}` : ""; };
  new ResizeObserver(() => { if (Math.abs(box.clientWidth - width) > 1) lay(); }).observe(box);
  return {
    /** Show these photos, in this order. Tiles already on the wall stay as they are. */
    show(list) { photos = list; const keep = new Set(list.map((p) => p.id)); for (const [id, t] of tiles) if (!keep.has(id)) { eye.unobserve(t.el); near.delete(t); dirty.delete(t); t.el.remove(); tiles.delete(id); }
      const els = list.map((p) => { const t = tiles.get(p.id) || tile(p); look(t); return t.el; }); els.forEach((e, i) => { if (box.children[i] !== e) box.insertBefore(e, box.children[i] || null); }); lay(); },
    /** One photo changed (its thumbnail arrived, its mark was moved). */
    update(photo) { const t = tiles.get(photo.id); if (t) { look(t); touch(t); } },
    /** The mark changed: repaint what can be seen; lay out again only when the pictures change shape. */
    repaint() { if (shape() !== sizes) lay(); else for (const t of near) touch(t); },
    lay, done(photo, on = true) { tiles.get(photo.id)?.el.classList.toggle("is-done", on); },
    el: (photo) => tiles.get(photo.id)?.el, focus(photo) { into(tiles.get(photo.id)?.open); },
  };
}
