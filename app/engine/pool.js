// A few background workers sharing one queue. Each job says how many million pixels it holds (mp), and no more are open at
// once than the device has room for. A worker that dies (a photo too big for the memory left) takes only its own photo with
// it and is replaced; so does one that never answers. Where workers cannot start, the page does the work, one at a time.
import * as work from "./work.js";

/** How many workers, and how many million pixels open at once (a photo and its copy both count). Phones and Safari get less. */
export function crew(nav, appleTouch = false) {
  if (appleTouch || /Android/.test(nav.userAgent || "")) return [2, 50];
  return [Math.min(4, Math.max(1, (nav.hardwareConcurrency || 4) - 1)), /^Apple/.test(nav.vendor || "") ? 60 : !nav.deviceMemory ? 160 : nav.deviceMemory > 4 ? 220 : 100];
}

export const PATIENCE = (mp) => 30000 + 1000 * mp; // a slow phone needs a few seconds for a large photo
export function makePool(size, room = Infinity) {
  const queue = [], idle = [], all = new Set(), waiting = new Map(); let seq = 0, open = 0, inline = typeof Worker !== "function" || typeof OffscreenCanvas !== "function", busy = false, pics = {};
  const start = () => {
    const w = new Worker(new URL("./worker.js", import.meta.url), { type: "module" }); w.job = null; all.add(w);
    w.onmessage = ({ data }) => { clearTimeout(w.late); w.ready = true; const j = waiting.get(data.id); waiting.delete(data.id); w.job = null; if (j) open -= j.mp; idle.push(w); if (j) "ok" in data ? j.ok(data.ok) : j.no(new Error(data.bad)); next(); };
    w.onerror = (e) => { clearTimeout(w.late); e?.preventDefault?.(); const j = w.job != null ? waiting.get(w.job) : null; if (j) open -= j.mp; all.delete(w); w.terminate(); const i = idle.indexOf(w); if (i >= 0) idle.splice(i, 1);
      if (!w.ready) { inline = true; if (j) { waiting.delete(w.job); queue.unshift(j); } } else { if (j) { waiting.delete(w.job); j.no(new Error("worker")); } const n = start(); n.postMessage({ kind: "pics", job: pics }); idle.push(n); } next(); };
    return w;
  };
  const runHere = async () => { if (busy) return; busy = true; while (queue.length) { const j = queue.shift(); if (j.signal?.aborted) { j.no(new Error("stopped")); continue; } try { j.ok(j.kind === "look" ? await work.look(j.job) : await work.finish({ ...j.job, pic: j.job.picKey ? pics[j.job.picKey] : j.job.pic })); } catch (e) { j.no(e); } } busy = false; };
  function next() {
    if (inline) { runHere(); return; }
    while (queue.length) {
      while (queue.length && queue[0].signal?.aborted) queue.shift().no(new Error("stopped"));
      if (!queue.length || (open && open + queue[0].mp > room)) return;
      let w = idle.pop(); if (!w) { if (all.size >= size) return; try { w = start(); w.postMessage({ kind: "pics", job: pics }); } catch { inline = true; runHere(); return; } }
      const j = queue.shift(), id = ++seq; open += j.mp; waiting.set(id, j); w.job = id; w.late = setTimeout(() => w.onerror(), PATIENCE(j.mp)); w.postMessage({ id, kind: j.kind, job: j.job });
    }
  }
  return {
    size,
    run: (kind, job, { signal, mp = 1 } = {}) => new Promise((ok, no) => { queue.push({ kind, job, ok, no, signal, mp }); next(); }),
    /** Hand every worker more mark pictures ({ key: pic }), or null to forget them all. */
    pics(p) { pics = p ? { ...pics, ...p } : {}; for (const w of all) w.postMessage({ kind: "pics", job: p }); },
  };
}
