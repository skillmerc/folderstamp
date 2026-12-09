// The review ask (task #3001): after a finished export, ONE plain line asking for an honest review, once per browser.
// Rules (plans/review-ask-1723/POLICY.md): no reward, no Pro unlock, no stars, no pre-filled text, the same line for
// everyone (no "if you like it" gate), never again once shown. Nothing is sent anywhere: one localStorage key.
// It stays off until app.config.js has a reviewUrl (the AppSumo reviews page, set once the product is on sale there).
import { t } from "./strings.js";

export const REVIEW_KEY_SUFFIX = ":review-ask"; // localStorage key is "<slug>:review-ask"; value "shown" or "done"

const isHttps = (u) => { try { return new URL(u).protocol === "https:"; } catch { return false; } };
const defaultStorage = () => { try { return globalThis.localStorage || null; } catch { return null; } };

/** Pure: should the line show now? Needs an https reviewUrl, a working storage and no earlier showing. */
export function shouldAsk(config, storage) {
  if (!config || !isHttps(config.reviewUrl) || !storage) return false;
  try { return !storage.getItem(config.slug + REVIEW_KEY_SUFFIX); } catch { return false; } // storage blocked: never ask (it could not remember)
}

/** Draws the line into host after a finished export, at most once per browser. Returns the line element, or null. */
export function offerReview(host, config, { storage = defaultStorage(), doc = globalThis.document } = {}) {
  if (!host || !doc || !shouldAsk(config, storage)) return null;
  const key = config.slug + REVIEW_KEY_SUFFIX;
  try { storage.setItem(key, "shown"); } catch { return null; } // marked before it draws: an ignored line never comes back
  const line = doc.createElement("p");
  line.className = "as-review";
  line.setAttribute("role", "status");
  const text = doc.createElement("span");
  text.className = "as-review__text";
  text.textContent = t("review.ask", { name: config.name });
  const go = doc.createElement("a");
  go.className = "sk-btn sk-btn--sm";
  go.href = config.reviewUrl; go.target = "_blank"; go.rel = "noopener";
  go.textContent = t("review.go");
  const no = doc.createElement("button");
  no.className = "sk-btn sk-btn--sm sk-btn--quiet";
  no.type = "button";
  no.textContent = t("review.no");
  const close = () => { try { storage.setItem(key, "done"); } catch { /* already marked shown */ } line.remove(); };
  go.addEventListener("click", close);
  no.addEventListener("click", close);
  line.append(text, go, no);
  host.append(line);
  return line;
}
