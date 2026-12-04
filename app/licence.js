// The licence module, lifted from Rowrecipe (ventures/web-tools/rowrecipe/src/licence.js, proven against live Freemius
// licences, tasks 1222, 1242, 1790). Only the imports changed: name, version, product id and seats come from app.config.js.
// An honour lock: anyone who edits the page or local storage can get round it. We never promise copy protection.
//
// Three calls to api.freemius.com, the same our extensions make (proven readable from a page, RESULT.md):
//   activate:   POST {apiBase}/products/{id}/licenses/activate.json   { uid, license_key, title: <app name>, version }
//   validate:   GET  {apiBase}/products/{id}/installs/{install_id}/license.json?uid=&license_key=
//   deactivate: POST {apiBase}/products/{id}/licenses/deactivate.json { uid, install_id, license_key }
// Every call: no referrer, no cookies, no cache, an 8 s time limit. Nothing the user works on is ever sent.
//
// Rules this file keeps (the tests in test/licence.test.mjs check each):
// - Pro NEVER turns off on network trouble (a thrown fetch, a timeout, 5xx, 429, a reply that is not Freemius JSON, an
//   unknown error code). Only an explicit Freemius answer turns it off: a licence with is_cancelled, an expiry past
//   with is_block_features, or an error code in STOP_CODES.
// - A Freemius response BODY is never logged, stored or shown: Freemius echoes the request, licence key included,
//   inside its error answers. Only error.code, the HTTP status and the licence fields named below are read.
// - One local storage item, <slug>.licence. The key is shown only as its last 4 characters.
// - One seat per browser (task 1790): Freemius answers a repeat activate.json for the same uid with 200 and a NEW
//   install, taking a second seat (sandbox, #1682, RESULT.md). So Activate on a browser that already holds an install
//   validates it first and sends no activate.json while Freemius still accepts it; a different key frees the old
//   install (deactivate.json) before the new one is activated; one Activate runs at a time.
import { t } from "./strings.js";
import APP from "./config.js";

/** The licence settings from app.config.js. productId empty: Activate says Pro is not on sale and nothing is sent. */
export function licenceConfig(app = APP) {
  return { apiBase: "https://api.freemius.com/v1", productId: app.freemius?.productId || null, seatsPerKey: app.seatsPerKey ?? 5 };
}
export const LICENCE_CONFIG = Object.freeze(licenceConfig());

export const STORAGE_ITEM = `${APP.slug}.licence`;
export const VALIDATE_EVERY_MS = 24 * 60 * 60 * 1000;
export const TIMEOUT_MS = 8000;
export const STALE_AFTER_MS = 7 * VALIDATE_EVERY_MS; // "Pro (not checked lately)": still Pro, said honestly
// Codes that mean "this key is not (or no longer) a working licence for this browser". Confirmed on a real sandbox
// licence from a page (#1169, 23 Nov 2026, RESULT.md): once the licence is CANCELLED (our refund revoke does exactly
// this), validate answers 403 invalid_license_key (AccessForbidden) with no licence object, never a 200 with
// is_cancelled; the same 403 comes for an install deactivated elsewhere. Activate then answers 400 license_expired,
// deactivate 403 install_not_found, a second browser past the quota 400 license_utilized.
export const STOP_CODES = Object.freeze(["invalid_license_key", "license_expired", "license_not_found", "install_not_found"]);
const SEAT_CODES = ["license_utilized"];
const STOP_REASON = { invalid_license_key: "cancelled_or_freed", license_expired: "expired", license_not_found: "not_found", install_not_found: "not_found" };

/** Freemius dates are UTC "YYYY-MM-DD HH:MM:SS". null when absent or unreadable. */
export function freemiusTime(s) {
  if (!s || typeof s !== "string") return null;
  const ms = Date.parse(s.includes("T") ? s : `${s.replace(" ", "T")}Z`);
  return Number.isFinite(ms) ? ms : null;
}

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const num = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

/**
 * fetchFn: window.fetch (a mock in tests). storage: { get(name), set(name, text), remove(name) }.
 * now: () => ms. random: (n) => Uint8Array of n random bytes. config: LICENCE_CONFIG.
 */
export function createLicence({ fetchFn, storage, now = () => Date.now(), random = (n) => crypto.getRandomValues(new Uint8Array(n)), config = LICENCE_CONFIG, timeoutMs = TIMEOUT_MS, version = APP.version } = {}) {
  if (typeof fetchFn !== "function" || !storage) throw new TypeError("createLicence needs fetchFn and storage");

  function load() {
    try { const s = JSON.parse(storage.get(STORAGE_ITEM) || "null"); return s && typeof s === "object" ? s : { status: "free" }; } catch { return { status: "free" }; }
  }
  function save(s) { storage.set(STORAGE_ITEM, JSON.stringify(s)); }
  const base = () => `${config.apiBase}/products/${encodeURIComponent(config.productId)}`;

  /**
   * One call. Returns { kind: "ok", data } (a plain object; the caller picks named fields), { kind: "error", code }
   * (an explicit Freemius JSON error), or { kind: "trouble" } (anything else). The body object never leaves here
   * except as `data` on a 2xx, whose fields are picked at once by the caller.
   */
  async function call(method, url, body) {
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    let timer = null;
    const timeout = new Promise((resolve) => { timer = setTimeout(() => { ctl?.abort(); resolve({ kind: "trouble" }); }, timeoutMs); });
    const run = (async () => {
      let res;
      try {
        res = await fetchFn(url, {
          method, signal: ctl?.signal, referrerPolicy: "no-referrer", credentials: "omit", cache: "no-store", mode: "cors",
          headers: body ? { "Content-Type": "application/json", Accept: "application/json" } : { Accept: "application/json" },
          body: body ? JSON.stringify(body) : undefined,
        });
      } catch { return { kind: "trouble" }; }
      if (res.status >= 500 || res.status === 429) return { kind: "trouble" };
      if (!/json/i.test(res.headers?.get?.("content-type") || "")) return { kind: "trouble" }; // an nginx or Wi-Fi login page
      let data;
      try { data = await res.json(); } catch { return { kind: "trouble" }; }
      if (!data || typeof data !== "object") return { kind: "trouble" };
      if (res.ok && !data.error) return { kind: "ok", data };
      const code = data.error && typeof data.error.code === "string" ? data.error.code : null;
      return code ? { kind: "error", code } : { kind: "trouble" };
    })();
    try { return await Promise.race([run, timeout]); } finally { clearTimeout(timer); }
  }

  /** The licence fields we keep from a 200 licence object (never the object itself). */
  function licenceFields(lic) {
    return {
      licenceId: lic.id != null ? String(lic.id) : null,
      planId: lic.plan_id != null ? String(lic.plan_id) : null,
      expiration: typeof lic.expiration === "string" ? lic.expiration : null,
      blockFeatures: lic.is_block_features !== false,
      cancelled: lic.is_cancelled === true,
      quota: num(lic.quota),
      activated: num(lic.activated),
    };
  }

  function stop(s, reason) {
    // Once Pro ends, only the last 4 characters of the key stay (task 1242): the screen says "ending XYZ9" and nothing more.
    const { key, ...rest } = s;
    const next = { ...rest, keyEnding: key ? String(key).slice(-4) : s.keyEnding ?? null, status: "stopped", reason, lastCheckedAt: now() };
    save(next);
    return { ok: true, pro: false, stopped: true, message: { title: t("lic.stopped.title"), body: t("lic.stopped.body") } };
  }

  const trouble = () => ({ ok: false, code: "trouble", message: { title: t("lic.trouble.title"), body: t("lic.trouble.body") } });
  const holdsInstall = (s) => s.status === "active" && !!s.key && !!s.installId;
  let inFlight = null; // the Activate now running: a second press while it runs gets the same answer, not a second call

  async function activateOnce(key) {
    let s = load();
    if (holdsInstall(s)) {
      if (s.key === key) {
        // This browser already holds an install for this key. Check it instead of activating again (a repeat
        // activate.json takes a second seat). 200, or no clear answer: keep it, nothing new is sent.
        const v = await api.validate({ force: true });
        if (!v.stopped && api.status().pro) return { ok: true, code: "already-active", message: { title: t("lic.activated.title"), body: t("lic.activated.body") } };
        // Freemius said the install no longer works (cancelled, freed elsewhere): start clean, then activate once below.
      } else {
        // A different key: free the old install first so it does not keep a seat. With no answer at all nothing
        // changes (the old key stays active here) and the buyer is asked to try again.
        const r = await call("POST", `${base()}/licenses/deactivate.json`, { uid: s.uid, install_id: Number(s.installId), license_key: s.key });
        if (r.kind === "trouble") return trouble();
      }
      const uidNow = load().uid; // the browser id stays (as "Free this browser" keeps it)
      save(uidNow ? { uid: uidNow, status: "free" } : { status: "free" });
      s = load();
    }
    const uid = /^[0-9a-f]{32}$/.test(s.uid || "") ? s.uid : hex(random(16));
    // Saved BEFORE the call (task 1242): a retry after a timeout uses the same id. Freemius still makes a NEW install
    // for it (#1682), so a timeout Freemius did receive can hold one extra seat until support frees it (task 1791).
    if (uid !== s.uid) save({ ...s, uid });
    const r = await call("POST", `${base()}/licenses/activate.json`, { uid, license_key: key, title: APP.name, version });
    // No answer here is not "nothing changed": an old key may have been freed above and Freemius may hold the call.
    if (r.kind === "trouble") return { ok: false, code: "trouble", message: { title: t("lic.trouble.title"), body: t("lic.troubleSent.body") } };
    if (r.kind === "error") {
      const which = r.code === "invalid_license_key" || r.code === "license_not_found" ? "wrongKey" : SEAT_CODES.includes(r.code) ? "seats" : r.code === "license_expired" ? "ended" : "other";
      return { ok: false, code: r.code, message: { title: t(`lic.${which}.title`, { n: config.seatsPerKey }), body: t(`lic.${which}.body`) } };
    }
    const installId = r.data.install_id != null ? String(r.data.install_id) : null;
    if (!installId) return trouble();
    const at = now();
    save({ uid, key, installId, licenceId: r.data.license_id != null ? String(r.data.license_id) : null, planId: r.data.license_plan_id != null ? String(r.data.license_plan_id) : null,
      planName: typeof r.data.license_plan_name === "string" ? r.data.license_plan_name : null, expiration: null, quota: null, activated: null,
      status: "active", reason: null, activatedAt: at, lastOkAt: at, lastCheckedAt: null });
    await api.validate({ force: true }); // the activate answer carries no expiry (Threadkeep lesson, 14 Nov)
    const st = api.status();
    return { ok: st.pro, code: st.pro ? "active" : "stopped", message: st.pro ? { title: t("lic.activated.title"), body: t("lic.activated.body") } : { title: t("lic.stopped.title"), body: t("lic.stopped.body") } };
  }

  const api = {
    STORAGE_ITEM,

    /** Enter a key on this browser. Resolves { ok, message: { title, body } }; never rejects for network trouble. */
    async activate(rawKey) {
      const key = String(rawKey ?? "").trim();
      if (!key) return { ok: false, code: "empty", message: { title: t("lic.empty.title"), body: t("lic.empty.body") } };
      if (!config.productId) return { ok: false, code: "not-on-sale", message: { title: t("lic.notOnSale.title"), body: t("lic.notOnSale.body") } };
      if (inFlight) return inFlight;
      const p = activateOnce(key);
      inFlight = p;
      try { return await p; } finally { if (inFlight === p) inFlight = null; }
    },

    /** Check the licence: at most once a day unless forced. Only an explicit Freemius answer turns Pro off. */
    async validate({ force = false } = {}) {
      const s = load();
      if (s.status !== "active" || !s.key || !s.installId || !config.productId) return { ok: true, skipped: true, pro: s.status === "active" && !!s.key && !!s.installId };
      if (!force && s.lastCheckedAt && now() - s.lastCheckedAt < VALIDATE_EVERY_MS) return { ok: true, skipped: true, pro: true };
      const q = new URLSearchParams({ uid: s.uid, license_key: s.key });
      const r = await call("GET", `${base()}/installs/${encodeURIComponent(s.installId)}/license.json?${q}`);
      if (r.kind === "trouble") { save({ ...s, note: "trouble" }); return { ok: false, pro: true, trouble: true, message: { title: t("lic.checkTrouble"), body: "" } }; }
      if (r.kind === "error") {
        if (STOP_CODES.includes(r.code)) return stop(s, STOP_REASON[r.code]);
        save({ ...s, note: "trouble" }); // an unknown code is not an explicit answer: Pro stays
        return { ok: false, pro: true, trouble: true, message: { title: t("lic.checkTrouble"), body: "" } };
      }
      const f = licenceFields(r.data);
      const exp = freemiusTime(f.expiration);
      if (f.cancelled) return stop(s, "cancelled");
      if (exp !== null && exp < now() && f.blockFeatures) return stop(s, "expired");
      const at = now();
      save({ ...s, licenceId: f.licenceId ?? s.licenceId, planId: f.planId ?? s.planId, expiration: f.expiration, quota: f.quota, activated: f.activated, status: "active", reason: null, lastOkAt: at, lastCheckedAt: at, note: null });
      return { ok: true, pro: true };
    },

    /** "Free this browser": deactivate on Freemius, then clear the state whatever it answers (the uid stays). */
    async deactivate() {
      const s = load();
      let reached = true;
      if (s.key && s.installId && config.productId) {
        const r = await call("POST", `${base()}/licenses/deactivate.json`, { uid: s.uid, install_id: Number(s.installId), license_key: s.key });
        reached = r.kind !== "trouble";
      }
      save(s.uid ? { uid: s.uid, status: "free" } : { status: "free" });
      return reached
        ? { ok: true, seatMayBeHeld: false, message: { title: t("lic.freed.title"), body: t("lic.freed.body") } }
        : { ok: true, seatMayBeHeld: true, message: { title: t("lic.freed.title"), body: t("lic.freedOffline.body") } };
    },

    /** What the screens show. Never the whole key. */
    status() {
      const s = load();
      const keyEnding = s.key ? String(s.key).slice(-4) : s.keyEnding ?? null;
      // Active needs the install id Freemius gave (task 1242): an item typed in by hand without one reads as Free.
      if (s.status === "active" && s.key && s.installId) {
        const stale = s.lastOkAt && now() - s.lastOkAt > STALE_AFTER_MS;
        const of = s.quota ?? config.seatsPerKey;
        return { pro: true, label: stale ? t("lic.label.stale") : t("lic.label.pro"), detail: t(stale ? "lic.detail.stale" : "lic.detail.pro", { ending: keyEnding }),
          seats: s.activated != null && of != null ? { used: s.activated, of } : null, keyEnding, trouble: s.note === "trouble" };
      }
      if (s.status === "stopped") return { pro: false, label: t("lic.label.stopped"), detail: t("lic.stopped.body"), seats: null, keyEnding };
      return { pro: false, label: t("lic.label.free"), detail: t("lic.detail.free"), seats: null, keyEnding: null };
    },
    /** True when a key is stored (so the page may call Freemius); with no key the app sends nothing anywhere. */
    hasKey: () => !!load().key,
  };
  return api;
}

/** The page's licence: window.fetch and window.localStorage. The only place in the app that may make a network call. */
export function browserLicence() {
  const ls = globalThis.localStorage;
  const storage = { get: (k) => { try { return ls.getItem(k); } catch { return null; } }, set: (k, v) => { try { ls.setItem(k, v); } catch { /* private mode: Pro for this visit only */ } }, remove: (k) => { try { ls.removeItem(k); } catch { /* nothing to do */ } } };
  return createLicence({ fetchFn: (url, init) => globalThis.fetch(url, init), storage });
}
