// The redeem page (one screen). Logic in redeem-core.js; this file wires it to the page and turns Pro on.
// The page and the app share an origin (https://<slug>.skillmerc.com/redeem/ and /app/), so the app's own licence.js
// activates the key here exactly as the app's Activate button does and stores it where the app reads it.
import { requestKey } from "./redeem-core.js";
import { browserLicence } from "../app/licence.js";

const f = document.getElementById("redeem");
if (f) {
  const m = document.getElementById("redeem-msg"), hint = m.textContent;
  const btn = f.querySelector("button[type=submit]"), label = btn.textContent;
  const q = new URLSearchParams(location.search); if (q.get("code")) f.code.value = q.get("code");
  // An error stays only until the buyer changes a field, so a corrected code never sits under an old error.
  const clearError = () => { if (m.getAttribute("data-error")) { m.textContent = hint; m.removeAttribute("data-error"); for (const el of [f.code, f.email]) el.removeAttribute("aria-invalid"); } };
  const error = (text, field) => { m.textContent = text; m.setAttribute("data-error", "1"); if (field) { field.setAttribute("aria-invalid", "true"); field.focus(); } };
  f.addEventListener("input", clearError);
  let busy = false;
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    clearError();
    busy = true; btn.disabled = true; btn.textContent = "Getting your key...";
    const r = await requestKey({ fetchFn: (u, i) => globalThis.fetch(u, i), product: f.dataset.product, checkout: f.dataset.checkout,
      code: f.code.value, email: f.email.value, name: f.fullname.value, website: f.website.value });
    if (r.step === "checkout") { m.textContent = "Opening the checkout with your code applied..."; location.href = r.url; return; }
    busy = false; btn.disabled = false; btn.textContent = label;
    if (r.step === "key") return done(r.key);
    error(r.message, r.step === "bad-code" ? f.code : r.step === "bad-email" ? f.email : null);
  });
}

async function done(key) {
  const box = document.getElementById("rd-done"), out = document.getElementById("sk-pro-key");
  const pro = document.getElementById("rd-pro"), open = document.getElementById("rd-open"), name = box.dataset.name;
  out.value = key; out.textContent = key;
  f.hidden = true; box.hidden = false; box.focus();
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
