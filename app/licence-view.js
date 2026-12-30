// The Pro screen, lifted from Rowrecipe (src/licence-view.js, task 1223) and set in Folderstamp 2's own look. On Free: what
// Pro adds, its price and Get Pro (the checkout, in a new tab, so the photos stay open), then the key box, then sign-in.
// Pressed "Sign in"? Then sign-in is on top. On Pro: who is signed in, the state of the key and "Free this browser".
// Last: what is sent and to whom, and the version. Words: strings.js (licView.*, lic.*).
import { t } from "./strings.js";
import APP from "./config.js";
import { getProUrl } from "./gate.js";
import { RESET_URL, DELETE_URL, PRIVACY_URL } from "./account.js";

const el = (tag, cls, kids = []) => { const e = document.createElement(tag); if (cls) e.className = cls; for (const k of [].concat(kids)) if (k != null) e.append(typeof k === "string" ? document.createTextNode(k) : k); return e; };

export function getProLink(cls = "sk-btn sk-btn--primary") {
  const a = el("a", cls, t("gate.getPro"));
  a.href = getProUrl(); a.target = "_blank"; a.rel = "noopener"; a.title = t("licView.getProHint");
  return a;
}

export function renderLicence(box, licence, { onChange, onBack, message = null, focusId = null } = {}) {
  box.textContent = "";
  const st = licence.status();
  const redraw = (m, f = null) => renderLicence(box, licence, { onChange, onBack, message: m, focusId: f });
  const title = el("h1", "as-h1", st.pro ? t("nav.proOn") : t("licView.title")); title.tabIndex = -1;
  box.append(el("div", "as-bar", [title, button(t("licView.back"), "", onBack)]));
  if (message) {
    const n = el("div", `sk-notice sk-notice--${message.kind}`, [noticeIcon(message.kind), el("p", "sk-notice__title", message.title), message.body ? el("p", "sk-notice__body", message.body) : null]);
    n.setAttribute("role", message.kind === "error" ? "alert" : "status");
    box.append(n);
  }
  // Task 3031: the SKILLMERC account card (sign in, or who is signed in). Only with accounts: true in app.config.js.
  // Pro from a pasted key shows no card. It leads when someone came to sign in or is signed in; else it follows the offer.
  const account = ACCOUNT && (!st.pro || ACCOUNT.status()) ? accountCard(box, onChange, redraw) : null, accountFirst = st.pro || /^acct-/.test(focusId || "");
  if (account && accountFirst) box.append(account);
  const card = el("section", "sk-card as-card");
  if (st.pro || st.detail !== t("lic.detail.free")) card.append(el("p", "", st.detail));
  if (st.pro && st.seats) card.append(el("p", "sk-muted", t("licView.seats", st.seats)));
  if (!st.pro) card.append(el("h2", "as-h2", t("gate.title")));
  card.append(el("ul", "as-gains", t("licView.gains").split("\n").map((line) => el("li", "", line))));
  if (st.pro) {
    const check = button(t("licView.check"), "", async () => {
      busy(check, t("licView.checking"));
      const r = await licence.validate({ force: true });
      onChange?.();
      redraw(r.stopped ? { kind: "error", ...r.message } : r.trouble ? { kind: "info", title: r.message.title } : { kind: "success", title: t("licView.checked") });
    });
    const free = button(t("licView.free"), "", async () => {
      busy(free, t("licView.freeing"));
      const r = await licence.deactivate();
      onChange?.();
      redraw({ kind: r.seatMayBeHeld ? "info" : "success", ...r.message });
    });
    card.append(el("div", "as-row", [free, check]), el("p", "sk-muted", t("licView.freeHint")));
  } else {
    card.append(el("div", "as-row", [getProLink(), el("span", "sk-muted as-price", t("licView.price"))])); // Free only: Pro buyers and store frames never see it
    card.append(el("p", "sk-muted", t("licView.fine")));
    const input = el("input", "sk-input"); input.id = "licence-key"; input.type = "text"; input.autocomplete = "off"; input.spellcheck = false;
    input.placeholder = t("licView.keyPlaceholder");
    const label = el("label", "sk-sr", t("licView.keyLabel")); label.htmlFor = input.id;
    const go = button(t("licView.activate"), "", async () => {
      busy(go, t("licView.activating"));
      const r = await licence.activate(input.value);
      input.value = ""; // the key is never left on screen; only its last 4 characters are shown once active
      onChange?.();
      redraw({ kind: r.ok ? "success" : "error", ...r.message }, r.ok ? null : "licence-key");
    });
    const form = el("form", "sk-field", [label, el("div", "as-row as-row--fill", [input, go])]);
    form.addEventListener("submit", (e) => { e.preventDefault(); go.click(); });
    card.append(el("h3", "as-h3", t("licView.haveKey")), form);
  }
  box.append(card);
  if (account && !accountFirst) box.append(account);
  box.append(el("section", "as-small", [
    el("h2", "as-h3", t("licView.sentTitle")),
    el("p", "", t("licView.privacy")),
    el("p", "", `${t("licView.seller")} ${t("licView.version", { version: APP.version })}.`),
  ]));
  const want = focusId && box.querySelector?.(`#${focusId}`);
  if (want && message?.kind === "error") want.closest("form").before(box.querySelector(".sk-notice"));
  (want || title).focus?.();
}

// The kit's notice icons (brand/kit/sample.html #i-info, #i-ok; the redeem page's closed notice uses the same info
// icon): a circle with "i" for info, a tick for success, "!" for an error. Drawn in currentColor, so the notice colours it.
const ICON_PATHS = { info: "M8 7.2v3.8M8 4.9v.2", success: "M5.2 8.3l1.9 1.9 3.8-4", error: "M8 4.6v4.2M8 11.1v.2" };
export function noticeIcon(kind) {
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "sk-notice__icon"); svg.setAttribute("viewBox", "0 0 16 16"); svg.setAttribute("aria-hidden", "true");
  const c = document.createElementNS(NS, "circle");
  for (const [k, v] of Object.entries({ cx: "8", cy: "8", r: "6.5", stroke: "currentColor", "stroke-width": "1.5", fill: "none" })) c.setAttribute(k, v);
  const p = document.createElementNS(NS, "path");
  for (const [k, v] of Object.entries({ d: ICON_PATHS[kind] || ICON_PATHS.info, stroke: "currentColor", "stroke-width": "1.6", "stroke-linecap": "round", "stroke-linejoin": "round", fill: "none" })) p.setAttribute(k, v);
  svg.append(c, p);
  return svg;
}

function button(label, cls, onClick) {
  const b = el("button", `sk-btn ${cls}`.trim(), label); b.type = "button";
  b.addEventListener("click", (e) => { if (!b.disabled) onClick(e); }); // a second press while busy sends nothing
  return b;
}
function busy(b, label) { b.disabled = true; b.setAttribute("aria-busy", "true"); b.textContent = label; }

// Task 3031 (ACCOUNTS-SPEC 5.2, 5.5): the SKILLMERC account card, ported from Rowrecipe. Name and email go in as text
// nodes (el), never as HTML. Kit parts only: sk-card, sk-field, sk-label, sk-input, sk-btn. Delete my account is a link
// to skillmerc.com, where the person confirms with their password.
let ACCOUNT = null;
let typedEmail = "";
/** The page's account (src/app/account.js), or null: then this screen is the key-only screen. */
export function useAccount(a) { ACCOUNT = a || null; typedEmail = ""; }
function field(id, labelText, type, autocomplete, max) {
  const input = el("input", "sk-input"); input.id = id; input.type = type; input.autocomplete = autocomplete; input.required = true; input.maxLength = max; input.spellcheck = false;
  const label = el("label", "sk-label", labelText); label.htmlFor = id;
  return { input, box: el("div", "sk-field", [label, input]) };
}
/** A link to a page on skillmerc.com, opened in a new tab so nothing open here is lost. */
function outLink(cls, text, url) { const a = el("a", cls, text); a.href = url; a.target = "_blank"; a.rel = "noopener"; return a; }
function accountCard(box, onChange, redraw) {
  const who = ACCOUNT.status();
  const card = el("section", "sk-card as-card as-account");
  const head = el("h2", "as-h2", who ? t("acct.openSigned") : t("acct.title")); head.id = "acct-title";
  card.setAttribute("aria-labelledby", "acct-title");
  card.append(head);
  if (who) {
    card.append(el("p", "as-account__who", t("acct.signedInAs", { who: who.name ? `${who.name} (${who.email})` : who.email })));
    const out = button(t("acct.signOut"), "", async () => {
      busy(out, t("acct.signingOut"));
      const r = await ACCOUNT.signOut();
      onChange?.();
      redraw(r.message);
    });
    out.id = "acct-signout";
    const del = outLink("as-account__link", t("acct.delete"), DELETE_URL); del.id = "acct-delete"; del.setAttribute("aria-describedby", "acct-delete-hint");
    const delHint = el("p", "sk-muted", t("acct.deleteHint")); delHint.id = "acct-delete-hint";
    card.append(el("div", "as-row as-account__actions", [out, del]), el("p", "sk-muted", t("acct.signOutHint")), delHint);
  } else {
    card.append(el("p", "sk-muted", t("acct.intro")));
    const email = field("acct-email", t("acct.email"), "email", "email", 254);
    email.input.value = typedEmail || ACCOUNT.lastEmail();
    const pw = field("acct-password", t("acct.password"), "password", "current-password", 128);
    const go = el("button", "sk-btn", t("acct.submit")); go.type = "submit"; go.id = "acct-submit";
    const forgot = outLink("as-account__link", t("acct.forgot"), RESET_URL); forgot.id = "acct-forgot"; forgot.setAttribute("aria-describedby", "acct-forgot-hint");
    const form = el("form", "as-account__form", [email.box, pw.box, el("div", "as-row as-account__actions", [go, forgot])]);
    form.setAttribute("novalidate", "");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (go.disabled) return;
      busy(go, t("acct.submitting"));
      typedEmail = email.input.value.trim();
      const r = await ACCOUNT.signIn(email.input.value, pw.input.value);
      pw.input.value = ""; // the password is never left on screen or kept
      onChange?.();
      if (r.ok) typedEmail = "";
      redraw(r.message, r.ok ? null : r.state === "empty" && !typedEmail ? "acct-email" : "acct-password");
    });
    const forgotHint = el("p", "sk-muted", t("acct.forgotHint")); forgotHint.id = "acct-forgot-hint";
    card.append(form, forgotHint, el("p", "sk-muted", [t("acct.freeNote"), " ", outLink("", t("acct.privacyLink"), PRIVACY_URL), "."]));
  }
  return card;
}
