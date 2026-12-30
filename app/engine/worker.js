// A background worker: one job in, one answer out. The marks are sent as they are first needed and kept until the next save.
import "./worker-lock.js";
import { look, finish } from "./work.js";
let pics = {};
addEventListener("message", async ({ data }) => {
  const { id, kind, job } = data;
  if (kind === "pics") { pics = job ? { ...pics, ...job } : {}; return; }
  try {
    if (kind === "look") { const r = await look(job); postMessage({ id, ok: r }, [r.lum.buffer]); }
    else { const r = await finish({ ...job, pic: job.picKey ? pics[job.picKey] : job.pic }); postMessage({ id, ok: r }, [r.bytes.buffer]); }
  } catch (e) { postMessage({ id, bad: String(e?.message || e).slice(0, 200) }); }
});
