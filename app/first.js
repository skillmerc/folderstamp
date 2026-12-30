// Before the first paint. On a phone the first photos stand in the page (scripts/build.mjs, firsts). They stay hidden when the
// tool will lay them out another way: a link's mark, or a border, square, portrait or story size left on.
try { if (/^#(for|mark)=/.test(location.hash) || /"look":"frame"|"preset":"[^l"]/.test(localStorage.getItem("folderstamp.studio.v2"))) document.documentElement.classList.add("is-late"); } catch { /* no storage */ }
