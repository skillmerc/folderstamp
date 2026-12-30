// Starts every page: the studio, Pro and sign-in (#pro in the history, so Back returns to the photos), the live pictures
// under the wall, installing, working offline. Network calls: the licence check after a key is entered (licence.js), sign-in
// when pressed (account.js), the visit counter (count.js): page opened, own photos added, a save. Never about a photo.
import { browserLicence } from "./licence.js";
import { useLicence, isPro } from "./gate.js";
import { mountStudio, markFromLink } from "./studio/studio.js";
import { mountBelow } from "./studio/below.js";
import { isPhone, into } from "./studio/ui.js";
import { renderLicence, useAccount } from "./licence-view.js";
import { browserAccount } from "./account.js";
import { proRoute } from "./route.js";
import { fontCss } from "./engine/mark.js";
import { t } from "./strings.js";
import config from "./config.js";
import { createCounter } from "./count.js";
import { offerReview } from "./review-ask.js";

const $ = (id) => document.getElementById(id), page = document.documentElement.dataset.page, inApp = page === "app";
const counter = createCounter(config, page === "home" ? "landing" : page); counter.view();
const licence = browserLicence(); useLicence(licence);
const account = config.accounts === true ? browserAccount(licence) : null; useAccount(account);
const toolBox = $("tool"), proBox = $("pro"), hero = $("hero-name"), h1 = document.querySelector(".hero h1"), start = JSON.parse(toolBox.dataset.start || "{}");
const fromLink = markFromLink(location.hash), friend = !!hero && /^#for=/.test(location.hash); if (fromLink) history.replaceState(null, "", location.pathname + location.search);
addEventListener("hashchange", () => { if (!own && markFromLink(location.hash)) location.reload(); }); // a second link in the same tab
if (fromLink && friend) h1.nextElementSibling.textContent = t("friend.hello"); // said here and not in a note, which would lie over the names it talks about

let own = false, below = null, back = null, focusNext = null;
const counted = createCounter(config, "app", { id: counter.id }); // what happens in the tool is one series, whichever page it is on
const fitName = () => { const w = hero?.getClientRects()[0]?.width; if (w) h1.style.setProperty("--n", (2 * w) / parseFloat(getComputedStyle(h1).fontSize)); }; document.fonts.addEventListener("loadingdone", fitName); // measured
const studio = mountStudio(toolBox, {
  start, isPro, fromLink, link: new URL("app/", config.landingUrl).href, home: config.landingUrl, friend, page: { url: document.querySelector("link[rel=canonical]").href, says: h1.textContent }, onNeedPro: () => route.open(),
  onAdd: () => { counted.added(); offline(); }, onFinish: () => { counted.finish(); offerReview(toolBox, config); },
  onPhotos: (has) => { own = has; document.body.classList.toggle("has-photos", has); fitName(); away(); },
  onName(name, font) { if (hero) { const as = name.length > 22 ? name.slice(0, 21).trimEnd() + "\u2026" : name; hero.textContent = as || t("hero.name"); hero.classList.toggle("is-empty", !name); hero.style.fontFamily = name ? /"([^"]+)"/.exec(fontCss(font, 10))[0] + ", var(--font)" : ""; fitName(); } below?.update(); },
});

// ---- Pro and sign in ----
function paintPlan() { const pro = licence.status().pro, who = account?.status(); $("to-pro").hidden = false; $("to-pro").textContent = t(pro ? "nav.proOn" : "nav.pro"); const b = $("open-signin"); b.hidden = !account || (!who && pro); b.textContent = t(who ? "acct.openSigned" : "acct.open"); }
function showPro(message = null) {
  if (!toolBox.hidden) back = { el: document.activeElement, y: scrollY }; toolBox.hidden = true; proBox.hidden = false; document.body.classList.add("is-pro"); scrollTo(0, 0);
  const focusId = focusNext; focusNext = null; renderLicence(proBox, licence, { onChange: () => { paintPlan(); studio.refresh(); }, onBack: () => route.close(), message: message && { kind: "info", ...message }, focusId });
}
function hidePro() { proBox.hidden = true; toolBox.hidden = false; document.body.classList.remove("is-pro"); studio.refresh(); if (back) { scrollTo(0, back.y); if (back.el?.isConnected) into(back.el); } back = null; }
const route = proRoute({ win: window, show: showPro, hide: hidePro });
const openSignIn = () => { focusNext = account?.status() ? "acct-signout" : "acct-email"; route.open(); };
$("open-signin").addEventListener("click", openSignIn);
$("to-pro").addEventListener("click", (e) => { if (licence.status().pro || inApp || own) { e.preventDefault(); route.open(); } });
document.querySelectorAll("[data-have-key]").forEach((b) => b.addEventListener("click", () => route.open()));
paintPlan(); route.start();
if (account && location.hash === "#signin") { history.replaceState(null, "", location.pathname + location.search); openSignIn(); }
licence.validate().then(() => { paintPlan(); studio.refresh(); }, paintPlan);

// ---- the page round the tool ----
const dock = toolBox.querySelector(".dock"); let seen = true;
function away() { dock.classList.toggle("is-away", !own && !seen); }
new IntersectionObserver(([e]) => { seen = e.isIntersecting; away(); }, { rootMargin: "-120px 0px -30% 0px" }).observe(toolBox.querySelector(".wall"));
if ($("below")) { const up = () => scrollTo({ top: 0, behavior: studio.calm() ? "auto" : "smooth" }); below = mountBelow($("below"), studio, { onLook: (look) => { studio.setLook(look); up(); }, onDay: (told, day) => { studio.setDay(told, day); up(); } }); }
if (isPhone() && navigator.share && $("friend")) $("friend").querySelector("button").textContent = t("friend.send");
$("friend")?.addEventListener("submit", (e) => { e.preventDefault(); const who = $("friend-name"); if (!studio.friend(who.value, (x) => { $("friend-say").textContent = x; })) who.focus(); });
document.querySelectorAll("[data-choose]").forEach((b) => b.addEventListener("click", () => { scrollTo({ top: 0 }); toolBox.querySelector(".go").click(); }));
if (window.visualViewport) { const lift = () => document.documentElement.style.setProperty("--kb", `${Math.max(0, Math.round(innerHeight - visualViewport.height - visualViewport.offsetTop))}px`); visualViewport.addEventListener("resize", lift); visualViewport.addEventListener("scroll", lift); }

// ---- installed, shared to, opened with, offline ----
let ask = null; const install = $("install");
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); ask = e; install.hidden = false; }); addEventListener("appinstalled", () => { install.hidden = true; ask = null; });
install.addEventListener("click", async () => { if (!ask) return; ask.prompt(); await ask.userChoice.catch(() => {}); ask = null; install.hidden = true; });
let asked = false; function offline() { if (asked || !("serviceWorker" in navigator) || location.hostname !== new URL(config.landingUrl).hostname) return; asked = true; navigator.serviceWorker.register(new URL("../sw.js", import.meta.url)).catch(() => {}); }
if (inApp || matchMedia("(display-mode: standalone)").matches) offline();
const asFiles = (files) => files.length && studio.add({ list: files.map((file) => ({ file, path: file.name })) });
if (new URLSearchParams(location.search).has("shared") && "caches" in window) {
  history.replaceState(null, "", location.pathname); const c = await caches.open("folderstamp-shared"), files = [];
  for (const k of await c.keys()) { const r = await c.match(k); files.push(new File([await r.blob()], decodeURIComponent(r.headers.get("x-name") || "photo.jpg"), { type: r.headers.get("x-type") || "image/jpeg" })); await c.delete(k); } asFiles(files);
}
window.launchQueue?.setConsumer(async (p) => { if (p.files?.length) asFiles(await Promise.all(p.files.map((f) => f.getFile()))); });
document.documentElement.dataset.ready = "yes";
