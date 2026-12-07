// The Pro screen is its own history entry (#pro), so the browser's Back button, or a phone's swipe back, returns to
// the editor with every photo and setting kept instead of leaving the app (outside feedback, task 2932). The editor is
// never rebuilt: app.js only hides it while the Pro screen shows. Takes the window as an argument so it is tested in
// Node with a stub (test/route.test.mjs).
export const PRO_HASH = "#pro";

export function proRoute({ win = globalThis, show, hide }) {
  let pushed = false; // true while the #pro entry on the stack is ours, so Back can simply step back over it
  const onPro = () => win.location.hash === PRO_HASH;
  const plain = () => win.location.pathname + win.location.search;
  return {
    /** Show the Pro screen and add one #pro history entry (none when already on #pro). */
    open(message = null) {
      if (!onPro()) { win.history.pushState({ view: "pro" }, "", PRO_HASH); pushed = true; }
      show(message);
    },
    /** The Pro screen's own Back: the same as the browser's Back when we added the entry, else drop the hash. */
    close() {
      if (onPro() && pushed) { win.history.back(); return; } // popstate below hides the screen
      if (onPro()) win.history.replaceState(null, "", plain());
      hide();
    },
    /** Wire the browser's Back and Forward, and open the Pro screen when the app is loaded on /app/#pro. */
    start() {
      win.addEventListener("popstate", () => { if (onPro()) show(null); else { pushed = false; hide(); } });
      if (onPro()) show(null);
    },
  };
}
