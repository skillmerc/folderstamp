// The "Watch it work (1 min)" player on the landing page: a native <dialog> opened with showModal(), so Escape closes
// it and keyboard focus stays inside while it is open. The video is muted, has no sound track and never plays by itself.
// Until the visitor presses our Play button it is just the poster with that button over it: no native controls, so
// no browser loading ring is ever drawn over the poster. Play adds the native controls, then plays. Closing pauses it,
// puts the poster state back (Play button, no controls) and returns focus to the link. With no script the link still
// opens recording.mp4 itself.
const link = document.getElementById("watch"), dlg = document.getElementById("player");
if (link && dlg && typeof dlg.showModal === "function") {
  const video = dlg.querySelector("video"), close = document.getElementById("player-close"), play = document.getElementById("player-play");
  link.addEventListener("click", (e) => { e.preventDefault(); if (video.preload === "none") video.preload = "metadata"; if (!dlg.open) dlg.showModal(); close.focus(); }); // metadata only, about 22 KB, so Play starts at once
  play.addEventListener("click", () => {
    video.controls = true; video.muted = true; play.hidden = true; video.focus();
    const started = video.play();
    if (started && started.catch) started.catch(() => {}); // a blocked play leaves the native controls to start it
  });
  close.addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { // a click on the dimmed page around the player closes it
    const r = dlg.getBoundingClientRect();
    if (e.target === dlg && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dlg.close();
  });
  dlg.addEventListener("close", () => { video.pause(); video.controls = false; play.hidden = false; link.focus(); });
}
