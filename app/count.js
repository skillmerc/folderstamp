// Counting for a SKILLMERC paid web app (plans/factory/folderstamp-first-users.md "HQ rulings" 1). Four events go to the
// HQ tracker, in the payload the site and the share-tool shell already send (ventures/web-tools/_shell/src/count.js,
// playbooks/site-analytics.md "What is recorded"):
//   page opened       e "view"    p "/<product host>/"       the front page, once per load; a job page adds its own path,
//                                                               "/<product host>/bulk-image-resizer/"
//   app opened        e "view"    p "/<product host>/app/"   the bare app (installed, or a mark link)
//   photos added      e "pick"    p "/<product host>/app/"   once per load, the first time someone's own photos are in, on
//                                                               whichever page they are, so one series shows where people stop
//   save finished     e "finish"  p "/<product host>/app/"   after the last file is out, never while it runs
// All messages of one load carry the same random page-view id, so tools/site-stats.mjs can say which page the photos were
// added and saved on.
// The product host leads the path so these rows never mix with skillmerc.com's own pages in site_events.
// No cookies, no ids kept anywhere (a fresh random page-view id per load, like the share-tool shell), nothing about the
// person and nothing about the work: never a file name, a size, a photo, a count or a setting.
// Our own tests and CI are left out, the counter stays silent when any of these is true:
//   - the page is not on the product's own host (localhost, 127.0.0.1, a CI server, a preview copy)
//   - the browser is driven by automation (navigator.webdriver)
//   - the address has a "test" parameter (?test); it also marks this browser so later visits stay out
//   - this browser was marked: localStorage "skillmerc-count" is "off"
//   - the browser asks not to be counted (Do Not Track or Global Privacy Control)
// Never throws. The only request it makes is one POST per event to COLLECTOR, with no credentials.

export const COLLECTOR = "https://api.skillmerc.com/t";
export const OPT_OUT_KEY = "skillmerc-count";
const cut = (v, n = 200) => (v == null ? "" : String(v)).slice(0, n);

/** The host the product is served from, from its landing address (app.config.js landingUrl). */
export function productHost(cfg) {
  try { return new URL(cfg.landingUrl).hostname; } catch { return ""; }
}

/** The folder it is served from: "/" on its own host, "/<slug>/" on the fallback address https://skillmerc.com/<slug>/ (task 2845). */
export function productBase(cfg) {
  try { const p = new URL(cfg.landingUrl).pathname; return p.endsWith("/") ? p : p + "/"; } catch { return "/"; }
}

/** The name every row carries in p. On the fallback address it stays "<slug>.<host>", so the rows keep the one series
 *  tools/site-stats.mjs counts (APP_PATH) and never mix with skillmerc.com's own pages. */
export function productKey(cfg) {
  const h = productHost(cfg), base = productBase(cfg);
  if (!h || base === "/") return h;
  return `${cfg.slug || base.split("/").filter(Boolean)[0]}.${h}`;
}

/** Why this page load must not be counted, or "" when it may be. env: { nav, win, loc, storage }. */
export function silentReason(cfg, { nav = {}, win = {}, loc = {}, storage = null } = {}) {
  const host = productHost(cfg);
  if (!host || loc.hostname !== host || loc.protocol !== "https:") return "not the product host";
  const base = productBase(cfg);
  if (base !== "/" && !String(loc.pathname || "").startsWith(base)) return "not the product folder";
  if (nav.webdriver === true) return "automation";
  let q; try { q = new URLSearchParams(loc.search || ""); } catch { q = new URLSearchParams(); }
  if (q.has("test")) { try { storage?.setItem(OPT_OUT_KEY, "off"); } catch {} return "test address"; }
  try { if (storage?.getItem(OPT_OUT_KEY) === "off") return "marked as ours"; } catch {}
  if (nav.doNotTrack === "1" || nav.doNotTrack === "yes" || win.doNotTrack === "1" || nav.msDoNotTrack === "1" || nav.globalPrivacyControl === true) return "do not track";
  return "";
}

/** Referrer as host + path, no query; empty for the product's own pages (its host, under its folder when it has one). */
export function refOf(referrer, host, base = "/") {
  try { if (!referrer) return ""; const u = new URL(referrer); return u.hostname === host && u.pathname.startsWith(base) ? "" : u.hostname + u.pathname; } catch { return ""; }
}

/** One message, pure. ctx: { id, host, referrer, search, width, tz, lang, site?, base? }; place: "landing" (the front page), "app" or a job page's path; e: "view", "pick" or "finish".
 *  host is the product key (p); site and base, when set, are where it is served (the referrer check). */
export function payload(ctx, place, e) {
  const q = new URLSearchParams(ctx.search || "");
  return {
    v: 1, id: cut(ctx.id, 40), e, p: `/${ctx.host}/${place === "landing" ? "" : `${place}/`}`,
    r: refOf(ctx.referrer, ctx.site || ctx.host, ctx.base || "/"), us: cut(q.get("utm_source")), um: cut(q.get("utm_medium")), uc: cut(q.get("utm_campaign")),
    w: Number.isFinite(ctx.width) ? Math.round(ctx.width) : 0, tz: cut(ctx.tz, 64), l: cut(ctx.lang, 35), t: "", z: "",
  };
}

/**
 * The counter for one page load. place: as in payload. env.id: another counter's id, when two speak for the same page load. The rest of env is for tests: { nav, win, loc, doc, storage, send, random }.
 * Returns { view(), added(), finish(), sent, on, reason, id }: view and added once per load; finish once per finished export.
 */
export function createCounter(cfg, place, env = {}) {
  const g = typeof globalThis === "object" ? globalThis : {};
  const nav = env.nav || g.navigator || {}, win = env.win || g.window || {}, loc = env.loc || g.location || {}, doc = env.doc || g.document || {};
  let storage = env.storage || null; if (!storage) { try { storage = g.localStorage || null; } catch { storage = null; } }
  const random = env.random || Math.random;
  const sent = [];
  let reason = "off", ctx = null;
  try {
    reason = silentReason(cfg, { nav, win, loc, storage });
    let tz = ""; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch {}
    ctx = { id: env.id || random().toString(36).slice(2, 10) + random().toString(36).slice(2, 6), host: productKey(cfg), site: productHost(cfg), base: productBase(cfg), referrer: doc.referrer || "",
      search: loc.search || "", width: Number(win.innerWidth) || 0, tz, lang: nav.language || "" };
  } catch { reason = "off"; }
  // fetch, not sendBeacon: the app page sets no-referrer, and a beacon would then carry Origin "null", which the tracker
  // drops. strict-origin sends the product origin only (never the path), so the tracker can tell where it came from.
  const transmit = env.send || ((url, body) => {
    try { g.fetch(url, { method: "POST", body, mode: "no-cors", keepalive: true, credentials: "omit", referrerPolicy: "strict-origin", headers: { "content-type": "text/plain" } }).catch(() => {}); } catch {}
  });
  const fire = (e) => {
    if (reason) return;
    try { const o = payload(ctx, place, e); sent.push(o); transmit(COLLECTOR, JSON.stringify(o)); } catch {}
  };
  let viewed = false, picked = false;
  return {
    sent,
    get on() { return !reason; },
    get id() { return ctx?.id || ""; },
    get reason() { return reason; },
    view() { if (!viewed) { viewed = true; fire("view"); } },
    added() { if (!picked) { picked = true; fire("pick"); } },
    finish() { fire("finish"); },
  };
}
