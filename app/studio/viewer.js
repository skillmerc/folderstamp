// One photo, large. The mark can be picked up and put anywhere; it pulls gently towards the edges and the middle. A move
// belongs to this photo until "Move it on all" is pressed.
import { h, icon, glide } from "./ui.js";
import { marginOf, spotFrom } from "../engine/mark.js";

/** opts: { t, plan, paint, list(), foot() -> px kept free at the bottom, big(photo) -> Promise<url>, onSpot(photo, spot), onAll(spot), onRemove(photo), tile(photo), canRemove(photo), closed(photo) } */
export function createViewer(opts) {
  const { t } = opts; let photo = null, plan = null, k = 1, drag = null, moved = false, ticket = 0;
  const img = h("img", { alt: "", draggable: false }), clip = h("div.view__clip", null, img), mark = h("canvas.view__mark"), gx = h("i.view__guide.view__guide--x"), gy = h("i.view__guide.view__guide--y");
  const hand = h("div.view__hand", { tabIndex: 0, role: "slider", "aria-label": t("view.hand"), "aria-valuetext": "" });
  const pic = h("div.view__pic", null, clip, mark, gx, gy, hand);
  const note = h("div.view__note", { role: "status" }), all = h("button.btn.btn--quiet", { type: "button", onclick: () => { if (!photo?.spot) return; const s = photo.spot; opts.onAll(s); moved = false; draw(); say(t("view.allDone", { n: opts.list().length })); } }), reset = h("button.btn.btn--quiet", { type: "button", onclick: () => { opts.onSpot(photo, null); moved = false; draw(); say(""); } }, t("view.reset"));
  const name = h("span.view__name"), prev = h("button.view__go.view__go--prev", { type: "button", "aria-label": t("view.prev"), onclick: () => step(-1) }, icon("left", 24)), next = h("button.view__go.view__go--next", { type: "button", "aria-label": t("view.next"), onclick: () => step(1) }, icon("right", 24));
  const out = h("button.btn.btn--quiet", { type: "button", onclick: () => { const p = photo, l = opts.list(), i = l.indexOf(p), to = l[i + 1] || l[i - 1]; opts.onRemove(p); if (to) show(to); else close(); } }, t("wall.outShort")), shut = h("button.view__close", { type: "button", "aria-label": t("view.close"), onclick: () => close() }, icon("close", 22));
  const el = h("div.view", { role: "dialog", "aria-modal": "false", "aria-label": t("view.title"), hidden: true }, h("div.view__top", null, name, h("span.view__tools", null, note, out, shut)), prev, h("div.view__room", { onpointerdown: (e) => { if (e.target === e.currentTarget) close(); } }, pic), next);
  function say(text, ...more) { note.replaceChildren(...[text ? h("span", null, text) : null, ...more].filter(Boolean)); }
  function draw() {
    if (!photo) return; plan = opts.plan(photo); const room = el.querySelector(".view__room").getBoundingClientRect(), foot = opts.foot(), W = room.width, H = Math.max(120, room.height - foot);
    k = Math.min(W / plan.W, H / plan.H, 2); const w = plan.W * k, hh = plan.H * k, d = plan.draw, s = (d.dw / d.sw) * k, dpr = Math.min(2.5, devicePixelRatio || 1);
    Object.assign(pic.style, { width: `${w}px`, height: `${hh}px`, left: `${(W - w) / 2}px`, top: `${(H - hh) / 2}px`, background: plan.ground || "" });
    Object.assign(clip.style, { left: `${d.dx * k}px`, top: `${d.dy * k}px`, width: `${d.dw * k}px`, height: `${d.dh * k}px` });
    Object.assign(img.style, { width: `${photo.w * s}px`, height: `${photo.h * s}px`, left: `${-d.sx * s}px`, top: `${-d.sy * s}px` });
    mark.width = Math.round(w * dpr); mark.height = Math.round(hh * dpr); opts.paint(mark.getContext("2d"), plan, mark.width / plan.W, photo);
    const b = plan.boxes.length === 1 && opts.look() === "corner" ? plan.boxes[0] : null; hand.hidden = !b;
    if (b) { const p = 10; Object.assign(hand.style, { left: `${(b.x - b.w / 2) * k - p}px`, top: `${(b.y - b.h / 2) * k - p}px`, width: `${b.w * k + 2 * p}px`, height: `${b.h * k + 2 * p}px` }); const a = plan.area, x = Math.round(((b.x - a.x) / a.W) * 100); hand.setAttribute("aria-valuenow", x); hand.setAttribute("aria-valuetext", t("view.handAt", { x, y: Math.round(((b.y - a.y) / a.H) * 100) })); }
    const l = opts.list(), i = l.indexOf(photo); name.textContent = l.length > 1 ? `${photo.name}   ${i + 1} / ${l.length}` : photo.name; prev.hidden = i < 1; next.hidden = i < 0 || i >= l.length - 1; out.hidden = !opts.canRemove(photo);
    if (moved && photo.spot && !drag) { all.textContent = t("view.all", { n: l.length }); say(t("view.only"), l.length > 1 ? all : null, reset); } else if (!drag && photo.spot && !note.childElementCount) say(t("view.own"), reset);
  }
  async function show(p) {
    photo = p; moved = false; say(""); const mine = ++ticket; img.src = p.src || ""; draw();
    try { const url = await opts.big(p); if (mine !== ticket || !url) return; const im = new Image(); im.src = url; await im.decode(); if (mine === ticket) img.src = url; } catch { /* the thumbnail stays */ }
  }
  function step(n) { const l = opts.list(), to = l[l.indexOf(photo) + n]; if (to) show(to); }
  function put(x, y, snap) {
    const b = plan.boxes[0], a = plan.area, { W, H } = a, m = marginOf(W, H), pull = snap ? 9 / k : 0; let lx = null, ly = null; x -= a.x; y -= a.y;
    x = Math.min(W - b.w / 2, Math.max(b.w / 2, x)); y = Math.min(H - b.h / 2, Math.max(b.h / 2, y));
    for (const [at, line] of [[m + b.w / 2, m], [W / 2, W / 2], [W - m - b.w / 2, W - m]]) if (Math.abs(x - at) < pull) { x = at; lx = line; }
    for (const [at, line] of [[m + b.h / 2, m], [H / 2, H / 2], [H - m - b.h / 2, H - m]]) if (Math.abs(y - at) < pull) { y = at; ly = line; }
    gx.style.left = `${(a.x + (lx ?? 0)) * k}px`; gx.classList.toggle("is-on", lx != null); gy.style.top = `${(a.y + (ly ?? 0)) * k}px`; gy.classList.toggle("is-on", ly != null);
    opts.onSpot(photo, spotFrom(W, H, b.w, b.h, x, y)); draw();
  }
  hand.addEventListener("pointerdown", (e) => { if (e.button) return; e.preventDefault(); hand.focus({ preventScroll: true }); hand.setPointerCapture(e.pointerId); const b = plan.boxes[0]; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, bx: b.x, by: b.y, far: false }; el.classList.add("is-moving"); say(""); });
  hand.addEventListener("pointermove", (e) => { if (!drag) return; if (!e.buttons) { drop(); return; } const dx = (e.clientX - drag.x) / k, dy = (e.clientY - drag.y) / k; if (!drag.far && Math.hypot(dx, dy) * k < 3) return; drag.far = true; put(drag.bx + dx, drag.by + dy, !e.altKey); });
  const drop = () => { if (!drag) return; moved = drag.far || moved; letGo(); gx.classList.remove("is-on"); gy.classList.remove("is-on"); draw(); };
  hand.addEventListener("pointerup", drop); hand.addEventListener("pointercancel", drop);
  hand.addEventListener("keydown", (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const b = plan.boxes[0], s = (e.shiftKey ? 0.05 : 0.01) * Math.sqrt(plan.area.W * plan.area.H); put(b.x + d[0] * s, b.y + d[1] * s, false); moved = true; draw(); });
  // A finger anywhere but on the mark turns the page.
  let swipe = null; pic.addEventListener("pointerdown", (e) => { swipe = e.pointerType === "touch" && !hand.contains(e.target) ? { x: e.clientX, y: e.clientY } : null; }); pic.addEventListener("pointercancel", () => { swipe = null; });
  pic.addEventListener("pointerup", (e) => { if (!swipe) return; const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y; swipe = null; if (Math.abs(dx) > 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) step(dx < 0 ? 1 : -1); });
  document.addEventListener("keydown", (e) => { if (el.hidden || e.defaultPrevented) return; if (e.key === "Escape") { e.preventDefault(); close(); } if (/^(input|select|textarea)$/i.test(e.target.tagName)) return; if (e.key === "ArrowLeft") step(-1); if (e.key === "ArrowRight") step(1); });
  addEventListener("resize", () => { if (!el.hidden) draw(); });
  const named = (e, on) => { if (e) e.style.viewTransitionName = on ? "photo" : ""; };
  function open(p) { const tile = opts.tile(p); named(tile, true); glide(() => { named(tile, false); el.hidden = false; document.body.classList.add("is-viewing"); named(pic, true); show(p); }).then(() => named(pic, false)); shut.focus({ preventScroll: true }); }
  function letGo() { if (!drag) return; try { hand.releasePointerCapture(drag.id); } catch { /* already let go */ } drag = null; el.classList.remove("is-moving"); }
  function close() { if (el.hidden) return; letGo(); const p = photo, tile = p && opts.tile(p); ticket++; named(pic, true); tile?.scrollIntoView({ block: "nearest" }); glide(() => { named(pic, false); el.hidden = true; document.body.classList.remove("is-viewing"); named(tile, true); photo = null; }).then(() => named(tile, false)); opts.closed(p); }
  return { el, open, close, draw, get photo() { return photo; }, get isOpen() { return !el.hidden; } };
}
