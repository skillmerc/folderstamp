// Imported first by worker.js, the code that opens and saves photos. Before anything else runs it takes away the tools a
// background worker normally uses to reach the network. import() is part of the language and cannot be taken away.
for (const k of ["fetch", "XMLHttpRequest", "WebSocket", "EventSource", "WebTransport", "importScripts", "RTCPeerConnection", "BroadcastChannel", "caches", "Worker", "SharedWorker", "FontFace"]) {
  try { Object.defineProperty(self, k, { value: undefined, writable: false, configurable: false }); } catch { try { self[k] = undefined; } catch { /* already gone */ } }
}
export const LOCKED = true;
