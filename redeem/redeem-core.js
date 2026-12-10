// The redeem page's logic, with no page and no imports, so test/redeem.test.mjs runs it with a mocked fetch.
// One screen (plans/appsumo/AUTO-REDEEM-PLAN.md section 5): the buyer types the deal code and an email, the page asks
// POST https://api.skillmerc.com/api/redeem for a Pro key and shows it once; redeem.js then turns Pro on in this browser
// through the app's own licence.js (same origin, same storage item). When the redeem service is not live for this
// product (no product key in app.config.js, a network failure, a timeout, 404, a page that is not JSON, or any answer
// below that is not in SHOW), the page sends the buyer to the Freemius checkout with the code applied, as before.
// The page sends the code, the email, the optional name and the empty honeypot to api.skillmerc.com, and nothing else.
export const REDEEM_API = "https://api.skillmerc.com/api/redeem";
export const TIMEOUT_MS = 80000; // longer than the service's worst case (five Freemius calls of up to 15 s each), so the page never leaves for the checkout while a key may still be made; most answers take 2 s
export const CODE_RE = /^[A-Z0-9_-]{6,40}$/;
// Answers the buyer must read here, not at the checkout: the code was already redeemed (its key went to that email),
// it is being redeemed right now, a key may exist already ("do not try again"), the email is wrong, or too many tries.
export const SHOW = Object.freeze(["used", "busy", "stuck", "email", "rate"]);
// Task 3031 (ACCOUNTS-SPEC 5.1): with accounts: true the same POST also makes the SKILLMERC account, so a refused password,
// a missing name or an email that already has an account (wrong password) stay on the page too.
export const ACCOUNT_SHOW = Object.freeze(["password", "name", "account"]);
export const PW_MIN = 10, PW_MAX = 128, NAME_MAX = 80;
export const WORDS = Object.freeze({
  badCode: "Not redeemed: that does not look like a deal code. Codes are letters and numbers only. Check the code from your purchase and type it again.",
  badEmail: "Please enter a valid email address. We send your key there as a backup.",
  honeypot: "That code did not work. Check it and try again.",
  noKey: "Your key was made but this page could not show it. It is on its way to your email.",
  badName: "Please enter your name (up to 80 characters).",
  badPassword: "Choose a password of 10 to 128 characters that is not your email and not a common password.",
});

export function normCode(v) {
  const s = String(v ?? "").replace(/\s+/g, "").toUpperCase();
  return CODE_RE.test(s) ? s : null;
}
export const validEmail = (v) => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(String(v ?? "").trim());

/** Today's fallback: the Freemius lifetime checkout with the code applied and hidden, the email and name filled in. */
export function checkoutUrl(base, { code, email, name }) {
  const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  const p = new URLSearchParams({ coupon: code, hide_coupon: "true", user_email: String(email ?? "").trim() });
  if (parts.length) { p.set("user_firstname", parts[0]); if (parts.length > 1) p.set("user_lastname", parts.slice(1).join(" ")); }
  return base + (base.indexOf("?") < 0 ? "?" : "&") + p.toString();
}

/**
 * One press of "Get my Pro key". Resolves (never rejects) to one of:
 *   { step: "bad-code" | "bad-email" | "honeypot", message }   nothing was sent
 *   { step: "key", key, message }                              show the key once, then turn Pro on
 *   { step: "show", error, message }                           an answer in SHOW: stay on the page
 *   { step: "checkout", url, why }                             the redeem service did not do it: go to the checkout
 */
export async function requestKey({ fetchFn, api = REDEEM_API, product, checkout, code, email, name = "", website = "", timeoutMs = TIMEOUT_MS, accounts = false, password = "" }) {
  const c = normCode(code);
  if (!c) return { step: "bad-code", message: WORDS.badCode };
  const mail = String(email ?? "").trim();
  if (!validEmail(mail)) return { step: "bad-email", message: WORDS.badEmail };
  if (accounts) {
    const nm = String(name ?? "").trim();
    if (!nm || nm.length > NAME_MAX) return { step: "bad-name", message: WORDS.badName };
    const pw = String(password ?? "");
    if (pw.length < PW_MIN || pw.length > PW_MAX) return { step: "bad-password", message: WORDS.badPassword };
  }
  if (String(website ?? "").trim() !== "") return { step: "honeypot", message: WORDS.honeypot };
  const toCheckout = (why) => ({ step: "checkout", why, url: checkoutUrl(checkout, { code: c, email: mail, name }) });
  if (!product || typeof fetchFn !== "function") return toCheckout("off");
  const ctl = typeof AbortController === "function" ? new AbortController() : null;
  let timer = null;
  const late = new Promise((resolve) => { timer = setTimeout(() => { ctl?.abort(); resolve(null); }, timeoutMs); });
  const ask = (async () => {
    try {
      const res = await fetchFn(api, {
        method: "POST", mode: "cors", credentials: "omit", cache: "no-store", referrerPolicy: "strict-origin", signal: ctl?.signal,
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ product, code: c, email: mail, name: String(name ?? "").trim().slice(0, NAME_MAX), ...(accounts ? { password: String(password) } : {}), website: "" }),
      });
      if (!/json/i.test(res.headers?.get?.("content-type") || "")) return { res, data: null };
      let data = null; try { data = await res.json(); } catch { data = null; }
      return { res, data };
    } catch { return null; }
  })();
  let a;
  try { a = await Promise.race([ask, late]); } finally { clearTimeout(timer); }
  if (!a) return toCheckout("no answer");
  const { res, data } = a;
  if (!data || typeof data !== "object") return toCheckout(`status ${res.status}`);
  if (res.status === 200 && data.ok === true) {
    if (typeof data.key === "string" && data.key.trim()) return { step: "key", key: data.key.trim(), message: typeof data.message === "string" ? data.message : "Pro key ready.", ...(accounts ? { account: !!data.account } : {}) };
    return { step: "show", error: "stuck", message: WORDS.noKey };
  }
  if ((SHOW.includes(data.error) || (accounts && ACCOUNT_SHOW.includes(data.error))) && typeof data.message === "string") return { step: "show", error: data.error, message: data.message };
  return toCheckout(typeof data.error === "string" ? data.error : `status ${res.status}`);
}
