// SKILLMERC account sign-in, ported from Rowrecipe (src/account.js, task 2946) for task 3031 (ACCOUNTS-SPEC 5.2, 5.5,
// rollout step B). A sign-in is a one-shot swap, not a session: the app sends the email and password once to
// api.skillmerc.com, the server answers this account's license key for this product, and src/app/licence.js activates
// it on this browser exactly as a pasted key. No cookie, no token. On this browser we keep only { email, name }
// (item <slug>.account) to show who is signed in.
//
// Off by default: app.js uses this file only when app.config.js says accounts: true (README "Accounts").
// Rules this file keeps (test/account.test.mjs checks each):
// - Nothing is sent until the person presses Sign in. Free never needs an account.
// - The password is never stored, logged or shown. The license key goes straight to licence.activate and nowhere else.
// - Only the status code and the server's `error` word are read from an answer (and `key`, `email`, `name` on a 200).
// - The words never say whether an email has an account: a wrong email and a wrong password read the same.
// - Network trouble changes nothing: Pro already on this browser stays on.
// - Delete my account is a link to skillmerc.com/account/delete/ (the app never posts a delete itself).
import APP from "./config.js";
import { t } from "./strings.js";

export const ACCOUNT_API = "https://api.skillmerc.com/api/account/";
export const DELETE_URL = "https://skillmerc.com/account/delete/";
export const PRIVACY_URL = "https://skillmerc.com/privacy/accounts/";
export const TIMEOUT_MS = 15000;
/** The product key on the account API: the redeem product key (usually the slug). */
export const productKey = (app = APP) => String(app.redeemProduct || app.slug || "");
export const accountItem = (app = APP) => `${app.slug}.account`;
export const RESET_URL = "https://skillmerc.com/account/reset/" + (/^[a-z]{1,40}$/.test(productKey()) ? "?product=" + productKey() : ""); // 3266
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const msg = (kind, key) => ({ kind, title: t(`acct.${key}.title`), body: t(`acct.${key}.body`) });

/** Which panel state an answer leads to (test/account.test.mjs names each). */
export function stateOf(r) {
  if (r.status === 0) return "trouble";
  if (r.status === 401) return "wrong";
  if (r.status === 403 && r.error === "nopro") return "nopro";
  if (r.status === 403 && r.error === "revoked") return "revoked";
  if (r.status === 429) return "rate";
  return "trouble"; // 502 retry, 503 off, anything else: try again later, nothing changed here
}
const WORDS = { trouble: "trouble", wrong: "wrong", nopro: "nopro", revoked: "revoked", rate: "rate" };

/**
 * fetchFn: window.fetch (a mock in tests). storage: { get, set, remove }. licence: src/app/licence.js.
 * product and item default to app.config.js.
 */
export function createAccount({ fetchFn, storage, licence, apiBase = ACCOUNT_API, timeoutMs = TIMEOUT_MS, product = productKey(), item = accountItem() } = {}) {
  if (typeof fetchFn !== "function" || !storage || !licence) throw new TypeError("createAccount needs fetchFn, storage and licence");

  function load() {
    try { const a = JSON.parse(storage.get(item) || "null"); return a && typeof a.email === "string" && a.email ? { email: a.email, name: typeof a.name === "string" && a.name ? a.name : null } : null; } catch { return null; }
  }
  const forget = () => { try { storage.remove(item); } catch { /* nothing to do */ } };

  /** One POST. { status, error, data } or { status: 0 } when the server could not be reached or did not answer JSON. */
  async function post(route, body) {
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    let timer = null;
    const timeout = new Promise((resolve) => { timer = setTimeout(() => { ctl?.abort(); resolve({ status: 0 }); }, timeoutMs); });
    const run = (async () => {
      let res;
      try {
        res = await fetchFn(apiBase + route, { method: "POST", signal: ctl?.signal, referrerPolicy: "no-referrer", credentials: "omit", cache: "no-store", mode: "cors",
          headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body) });
      } catch { return { status: 0 }; }
      if (!/json/i.test(res.headers?.get?.("content-type") || "")) return { status: res.status >= 500 ? res.status : 0 };
      let data = null;
      try { data = await res.json(); } catch { return { status: 0 }; }
      const error = data && typeof data.error === "string" ? data.error : null;
      return { status: res.status, error, data: res.status === 200 && data && typeof data === "object" ? data : null };
    })();
    try { return await Promise.race([run, timeout]); } finally { clearTimeout(timer); }
  }

  let inFlight = null;
  return {
    ITEM: item,
    /** { email, name } when this browser is signed in and Pro is on; null otherwise. */
    status() { const a = load(); return a && licence.status().pro ? a : null; },
    /** The email last signed in on this browser (to fill the form again), or "". */
    lastEmail() { return load()?.email || ""; },

    /** Sign in. Resolves { ok, state, message }; never rejects. state: signedin, empty, wrong, nopro, revoked, rate, seats, trouble. */
    async signIn(rawEmail, password) {
      const email = String(rawEmail ?? "").trim();
      if (!EMAIL_RE.test(email) || !password) return { ok: false, state: "empty", message: msg("error", "empty") };
      if (inFlight) return inFlight;
      inFlight = (async () => {
        const r = await post("signin", { product, email, password: String(password), website: "" });
        if (r.status !== 200) { const state = stateOf(r); return { ok: false, state, message: msg(state === "trouble" ? "info" : "error", WORDS[state]) }; }
        const key = typeof r.data?.key === "string" ? r.data.key : "";
        if (!key) return { ok: false, state: "trouble", message: msg("info", "trouble") };
        const a = await licence.activate(key);
        if (!a.ok) {
          if (a.code === "license_utilized") return { ok: false, state: "seats", message: msg("error", "seats") };
          return { ok: false, state: "trouble", message: { kind: "error", ...a.message } };
        }
        const name = typeof r.data.name === "string" && r.data.name.trim() ? r.data.name.trim().slice(0, 80) : null;
        try { storage.set(item, JSON.stringify({ email: typeof r.data.email === "string" && r.data.email ? r.data.email : email, name })); } catch { /* private mode: Pro is still on */ }
        return { ok: true, state: "signedin", message: msg("success", "signedIn") };
      })();
      try { return await inFlight; } finally { inFlight = null; }
    },

    /** Sign out: free this browser's seat (licence.deactivate) and forget the account here. Work on this device stays. */
    async signOut() {
      const r = await licence.deactivate();
      forget();
      return { ok: true, message: r?.seatMayBeHeld ? msg("info", "signedOutOffline") : msg("success", "signedOut") };
    },
  };
}

/** The page's account: window.fetch and window.localStorage, beside the page's licence. */
export function browserAccount(licence) {
  const ls = globalThis.localStorage;
  const storage = { get: (k) => { try { return ls.getItem(k); } catch { return null; } }, set: (k, v) => { try { ls.setItem(k, v); } catch { /* private mode */ } }, remove: (k) => { try { ls.removeItem(k); } catch { /* nothing */ } } };
  return createAccount({ fetchFn: (url, init) => globalThis.fetch(url, init), storage, licence });
}
