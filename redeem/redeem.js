// The redeem page (one screen). Logic in redeem-core.js; this file wires it to the page and turns Pro on.
// The page and the app share an origin (https://<slug>.skillmerc.com/redeem/ and /app/), so the app's own licence.js
// activates the key here exactly as the app's Activate button does and stores it where the app reads it.
import { requestKey } from "./redeem-core.js";
import { browserLicence } from "../app/licence.js";

const f = document.getElementById("redeem");
const RESET = "https://skillmerc.com/account/reset/";
// Task 3031: with accounts: true (data-accounts="1") the form also carries a name and a password, and one POST makes the account.
const accounts = f?.dataset.accounts === "1";
let typedEmail = "";
if (f) {
  const m = document.getElementById("redeem-msg"), hint = m.textContent;
  const btn = f.querySelector("button[type=submit]"), label = btn.textContent;
  const q = new URLSearchParams(location.search); if (q.get("code")) f.code.value = q.get("code");
  // An error stays only until the buyer changes a field, so a corrected code never sits under an old error.
  const clearError = () => { if (m.getAttribute("data-error")) { m.textContent = hint; m.removeAttribute("data-error"); for (const el of [f.code, f.email, f.fullname, f.password]) el?.removeAttribute("aria-invalid"); } };
  // Task 3074: the links go in before the scroll, so the whole message (links too) is measured and brought on screen.
  const error = (text, field, links = []) => {
    m.textContent = text; m.setAttribute("data-error", "1");
    for (const [label, href] of links) { const a = document.createElement("a"); a.href = href; a.textContent = label; m.append(" ", a); }
    if (field) { field.setAttribute("aria-invalid", "true"); field.focus(); }
    m.scrollIntoView?.({ block: "nearest" });
  };
  f.addEventListener("input", clearError);
  let busy = false;
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    clearError();
    busy = true; btn.disabled = true; btn.textContent = "Getting your key...";
    const r = await requestKey({ fetchFn: (u, i) => globalThis.fetch(u, i), product: f.dataset.product, checkout: f.dataset.checkout,
      code: f.code.value, email: f.email.value, name: f.fullname.value, website: f.website.value, accounts, password: accounts ? f.password.value : "" });
    if (r.step === "checkout" && accounts) {
      // The account is not made on this path: say so, and offer the checkout and the password page (ACCOUNTS-SPEC 5.1).
      busy = false; btn.disabled = false; btn.textContent = label;
      error("Our redeem service could not be reached just now, so redeem through the checkout instead: the total is USD 0.00 and it asks for no card. Your account is made after that: set a password on the password page with the same email.",
        null, [["Open the checkout", r.url], ["Password page", RESET]]);
      return;
    }
    if (r.step === "checkout") { m.textContent = "Opening the checkout with your code applied..."; location.href = r.url; return; }
    busy = false; btn.disabled = false; btn.textContent = label;
    if (r.step === "key") { typedEmail = f.email.value.trim(); if (accounts) f.password.value = ""; return done(r.key, r.account); }
    const field = { "bad-code": f.code, "bad-email": f.email, "bad-name": f.fullname, "bad-password": f.password }[r.step]
      || { password: f.password, name: f.fullname, account: f.password, email: f.email, used: f.code, busy: f.code }[r.error] || null;
    error(r.message, field, r.error === "account" ? [["Reset the password", RESET]] : []);
  });
}

async function done(key, account) {
  const box = document.getElementById("rd-done"), out = document.getElementById("sk-pro-key");
  const pro = document.getElementById("rd-pro"), open = document.getElementById("rd-open"), name = box.dataset.name;
  out.value = key; out.textContent = key;
  f.hidden = true; box.hidden = false; box.focus();
  if (accounts) {
    const acc = document.getElementById("rd-account");
    acc.hidden = false;
    acc.textContent = account
      ? `Your SKILLMERC account is ready too. In any other browser, open ${name}, press Sign in and use ${typedEmail} and the password you chose.`
      : `Your account could not be saved just now. In a few minutes, set a password on skillmerc.com/account/reset/ with ${typedEmail}, then sign in. Your key above works either way.`;
  }
  document.getElementById("rd-copy").addEventListener("click", async (e) => {
    try { await navigator.clipboard.writeText(key); e.currentTarget.textContent = "Copied"; }
    catch { const r = document.createRange(); r.selectNodeContents(out); getSelection().removeAllRanges(); getSelection().addRange(r); }
  });
  const a = await browserLicence().activate(key);
  if (a.ok) { pro.textContent = `Pro is on in this browser. Open ${name} and every Pro feature is there.`; return; }
  pro.setAttribute("data-error", "1");
  pro.textContent = `${a.message.title} Your key is safe above: open ${name}, press "Pro and license", paste it and press Activate.`;
  open.textContent = `Open ${name}`;
}
