// The pictures under the wall are the tool itself, drawn live: type your name at the top and it is in every one of them.
import { SAMPLES } from "../samples.js";

export function mountBelow(root, studio, { onLook, onDay }) {
  const canvases = [...root.querySelectorAll("canvas")], near = new Set(), at = (file) => studio.sample(file); let raf = 0;
  const eye = new IntersectionObserver((l) => { for (const e of l) if (e.isIntersecting) { near.add(e.target); draw(e.target); } else near.delete(e.target); }, { rootMargin: "300px 0px" });
  const size = (c) => { const r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d); if (w && (c.width !== w || c.height !== h)) { c.width = w; c.height = h; } };
  function draw(c) { size(c); const p = at(c.dataset.photo || SAMPLES[0].file); if (!p || !c.width) return; const { look, told, day } = c.dataset; if (told) studio.previewDay(c, p, told, day); else if (look) studio.previewLook(c, p, look); else studio.closeup(c, p); }
  for (const c of canvases) eye.observe(c);
  root.querySelectorAll("[data-set-look]").forEach((b) => b.addEventListener("click", () => onLook(b.dataset.setLook))); root.querySelectorAll("[data-set-told]").forEach((b) => b.addEventListener("click", () => onDay(b.dataset.setTold, b.dataset.setDay)));
  const again = () => { raf ||= requestAnimationFrame(() => { raf = 0; for (const c of near) draw(c); }); }; addEventListener("resize", again);
  return { update: again };
}
