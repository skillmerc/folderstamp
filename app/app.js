// Starts the app: hands the licence to the gate, draws the tool, switches between the tool and the Pro screen (a #pro
// history entry, so Back returns to the editor; the editor is only hidden, never rebuilt, so photos and settings stay).
// Network calls: the licence check, only after a key is entered (src/app/licence.js), and the visit counter
// (src/app/count.js): one message when the app opens, one the first time photos are added, and one after each
// finished export, never while it runs.
import { browserLicence } from "./licence.js";
import { useLicence, isPro, paintStrip } from "./gate.js";
import { mountTool } from "./tool.js";
import { renderLicence, useAccount } from "./licence-view.js";
import { browserAccount } from "./account.js";
import { proRoute } from "./route.js";
import { t } from "./strings.js";
import config from "./config.js";
import { createCounter } from "./count.js";
import { offerReview } from "./review-ask.js";

const counter = createCounter(config, "app"); // app opened, photos added (once), and each finished export (src/app/count.js)
counter.view();
const licence = browserLicence();
useLicence(licence);
// Task 3031: SKILLMERC account sign-in, only when app.config.js says accounts: true. Nothing is sent until Sign in is pressed.
const account = config.accounts === true ? browserAccount(licence) : null;
useAccount(account);
const $ = (id) => document.getElementById(id);
const toolBox = $("tool"), proBox = $("pro"), pill = $("plan-pill");

function paintPlan() {
  const st = licence.status();
  pill.textContent = st.label;
  pill.className = `sk-pill sk-pill--${st.pro ? "pro" : "free"}`;
  paintStrip($("strip"), st.pro); // no price in the header for Pro buyers
  if (account) { const who = account.status(); const b = $("open-signin"); b.hidden = !who && st.pro; b.textContent = t(who ? "acct.openSigned" : "acct.open"); } // as Rowrecipe review 2947: Pro from a key shows no account card, so no Sign in that leads nowhere
}
let back = null; // where the editor was when Pro opened: the control in focus and the scroll spot, put back by showTool (REVIEW-2932)
let focusNext = null; // task 3056: the account field Sign in asks the Pro screen to focus
function showPro(message = null) {
  if (!toolBox.hidden) back = { el: document.activeElement, y: window.scrollY };
  toolBox.hidden = true; proBox.hidden = false;
  const focusId = focusNext; focusNext = null;
  renderLicence(proBox, licence, { onChange: paintPlan, onBack: () => route.close(), message: message && { kind: "info", ...message }, focusId });
}
// The Pro screen is a #pro history entry (src/app/route.js): Back, in the screen or in the browser, returns to the editor.
const route = proRoute({ win: window, show: showPro, hide: showTool });
function showTool() {
  proBox.hidden = true; toolBox.hidden = false; tool.paintProTags(); tool.paintCount();
  const to = back?.el?.isConnected && toolBox.contains(back.el) ? back.el : $("tool-input");
  to?.focus({ preventScroll: true });
  if (back) window.scrollTo(0, back.y);
  back = null;
}
// Sign in opens the same Pro screen (same #pro entry) with the account card in focus.
const showSignIn = () => { focusNext = account?.status() ? "acct-signout" : "acct-email"; route.open(); };

$("open-pro").addEventListener("click", () => route.open());
if (account) $("open-signin").addEventListener("click", showSignIn);
$("open-pro").textContent = t("licView.open");
const tool = mountTool(toolBox, { isPro, onNeedPro: (m) => route.open(m), onFinish: () => { counter.finish(); offerReview(toolBox, config); }, onAdd: () => counter.added() });
paintPlan();
route.start();
if (account && location.hash === "#signin") { history.replaceState(null, "", location.pathname + location.search); showSignIn(); } // the redeem page's "Open and sign in" link
licence.validate().then(paintPlan, paintPlan); // at most once a day; network trouble never turns Pro off
