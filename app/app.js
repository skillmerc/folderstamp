// Starts the app: hands the licence to the gate, draws the tool, switches between the tool and the Pro screen (a #pro
// history entry, so Back returns to the editor; the editor is only hidden, never rebuilt, so photos and settings stay).
// Network calls: the licence check, only after a key is entered (src/app/licence.js), and the visit counter
// (src/app/count.js): one message when the app opens, one the first time photos are added, and one after each
// finished export, never while it runs.
import { browserLicence } from "./licence.js";
import { useLicence, isPro, paintStrip } from "./gate.js";
import { mountTool } from "./tool.js";
import { renderLicence } from "./licence-view.js";
import { proRoute } from "./route.js";
import { t } from "./strings.js";
import config from "./config.js";
import { createCounter } from "./count.js";
import { offerReview } from "./review-ask.js";

const counter = createCounter(config, "app"); // app opened, photos added (once), and each finished export (src/app/count.js)
counter.view();
const licence = browserLicence();
useLicence(licence);
const $ = (id) => document.getElementById(id);
const toolBox = $("tool"), proBox = $("pro"), pill = $("plan-pill");

function paintPlan() {
  const st = licence.status();
  pill.textContent = st.label;
  pill.className = `sk-pill sk-pill--${st.pro ? "pro" : "free"}`;
  paintStrip($("strip"), st.pro); // no price in the header for Pro buyers
}
let back = null; // where the editor was when Pro opened: the control in focus and the scroll spot, put back by showTool (REVIEW-2932)
function showPro(message = null) {
  if (!toolBox.hidden) back = { el: document.activeElement, y: window.scrollY };
  toolBox.hidden = true; proBox.hidden = false;
  renderLicence(proBox, licence, { onChange: paintPlan, onBack: () => route.close(), message: message && { kind: "info", ...message } });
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

$("open-pro").addEventListener("click", () => route.open());
$("open-pro").textContent = t("licView.open");
const tool = mountTool(toolBox, { isPro, onNeedPro: (m) => route.open(m), onFinish: () => { counter.finish(); offerReview(toolBox, config); }, onAdd: () => counter.added() });
paintPlan();
route.start();
licence.validate().then(paintPlan, paintPlan); // at most once a day; network trouble never turns Pro off
