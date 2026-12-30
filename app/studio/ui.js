// Helpers: make an element, draw an icon, move things gently.

/** h("button.x.y", { onclick, "aria-label": "..." }, "text", child) */
export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split("."), e = document.createElement(name || "div"); if (cls.length) e.className = cls.join(" ");
  for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k in e && !k.includes("-") && k !== "list") e[k] = v; else e.setAttribute(k, v === true ? "" : v); }
  e.append(...kids.flat().filter((k) => k != null && k !== false)); return e;
}

const PATHS = {
  plus: "M10 4.5v11M4.5 10h11", close: "M5.5 5.5l9 9M14.5 5.5l-9 9", check: "M4.5 10.5l3.6 3.6 7.4-8.2", left: "M12 4.5L6.5 10l5.5 5.5", right: "M8 4.5l5.5 5.5L8 15.5",
  tune: "M4 6.5h6.5M14.5 6.5H16M4 13.5h1.5M9.5 13.5H16M12.5 4.6a1.9 1.9 0 110 3.8 1.9 1.9 0 010-3.8zM7.5 11.6a1.9 1.9 0 110 3.8 1.9 1.9 0 010-3.8z",
  logo: "M4.4 4.4h11.2v11.2H4.4zM4.4 13.2l3.4-3.4 2.6 2.6 1.9-1.9 3.3 3.3M12.6 7.6h.01", folder: "M3.5 6.2c0-.7.5-1.2 1.2-1.2h3.1l1.6 1.8h5.9c.7 0 1.2.5 1.2 1.2v6c0 .7-.5 1.2-1.2 1.2H4.7c-.7 0-1.2-.5-1.2-1.2z",
  link: "M8.4 11.6a2.6 2.6 0 003.7 0l2.3-2.3a2.6 2.6 0 00-3.7-3.7l-.7.7M11.6 8.4a2.6 2.6 0 00-3.7 0l-2.3 2.3a2.6 2.6 0 003.7 3.7l.7-.7", down: "M10 4v8.5M6.2 9l3.8 3.8L13.8 9M4.5 16h11", more: "M5 10h.01M10 10h.01M15 10h.01", chevron: "M6 8l4 4 4-4", to: "M3.5 10h12.5M11.5 5.5L16 10l-4.5 4.5",
};
export function icon(name, size = 20) {
  const NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
  for (const [k, v] of Object.entries({ viewBox: "0 0 20 20", width: size, height: size, fill: "none", stroke: "currentColor", "stroke-width": name === "more" ? 2.6 : 1.6, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) s.setAttribute(k, v);
  p.setAttribute("d", PATHS[name]); s.append(p); return s;
}

export const calmMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Change the page, gliding between the two states where the browser can. */
let slow = false;
export function glide(change) {
  if (slow || !document.startViewTransition || calmMotion() || document.hidden) { change(); return Promise.resolve(); }
  const at = performance.now(), t = document.startViewTransition(() => { slow = performance.now() - at > 200; return change(); }); t.ready.catch(() => {}); t.updateCallbackDone.catch(() => {}); return t.finished.catch(() => {});
}
/** Focus, and the page stays put. */
export const into = (e) => e?.focus({ preventScroll: true });
export const isPhone = () => matchMedia("(max-width: 720px)").matches;
export const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
