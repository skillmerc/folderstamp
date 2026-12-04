// Starts the app: hands the licence to the gate, draws the tool, switches between the tool and the Pro screen.
// Network calls: the licence check, only after a key is entered (src/app/licence.js), and the visit counter
// (src/app/count.js): one message when the app opens and one after each finished export, never while it runs.
import { browserLicence } from "./licence.js";
import { useLicence, isPro, paintStrip } from "./gate.js";
import { mountTool } from "./tool.js";
import { renderLicence } from "./licence-view.js";
import { t } from "./strings.js";
import config from "./config.js";
import { createCounter } from "./count.js";

const counter = createCounter(config, "app"); // app opened, and each finished export (src/app/count.js)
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
function showPro(message = null) {
  toolBox.hidden = true; proBox.hidden = false;
  renderLicence(proBox, licence, { onChange: paintPlan, onBack: showTool, message: message && { kind: "info", ...message } });
}
function showTool() { proBox.hidden = true; toolBox.hidden = false; tool.paintProTags(); tool.paintCount(); $("tool-input")?.focus(); }

$("open-pro").addEventListener("click", () => showPro());
$("open-pro").textContent = t("licView.open");
const tool = mountTool(toolBox, { isPro, onNeedPro: (m) => showPro(m), onFinish: () => counter.finish() });
paintPlan();
licence.validate().then(paintPlan, paintPlan); // at most once a day; network trouble never turns Pro off
