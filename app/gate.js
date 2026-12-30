// Free versus Pro: one place that answers "may this run?". app.js hands it the page's licence at start. With no licence
// handed over the answer is Free, so a broken licence never unlocks Pro and never blocks Free.
// Free is the whole tool for one size at a time, any number of photos. Pro is for people who do this for a living.
import APP from "./config.js";

let licence = null;
export function useLicence(l) { licence = l; }
export function isPro() { try { return !!licence?.status().pro; } catch { return false; } }

/** The Pro-only switches, named once: every size in one save, file name patterns, saved marks. */
export const PRO_FEATURES = Object.freeze(["sizes", "names", "marks"]);

/** Where Get Pro goes: straight to the checkout, or to the front page's Pro section while there is no plan to buy. */
export const checkoutUrl = (app = APP) => { const f = app.freemius || {}, plan = f.plans?.proOnce; return f.productId && plan ? `https://checkout.freemius.com/app/${f.productId}/plan/${plan}/licenses/${app.seatsPerKey}/?billing_cycle=lifetime` : ""; };
export const getProUrl = (app = APP) => checkoutUrl(app) || new URL("#get-pro", app.landingUrl).href;
