// The photos behind "Try it on 8 shop photos": a mark lands on a real batch in one click (REVIEW-2700 MUST 7).
// Portrait and landscape mixed, so crop, pad and the 9-point grid all show.
// REAL_PHOTOS: eight real photos (task 3011) in ./shop-photos/, CC0 (CREDITS.md there), loaded on the button press
// as images from the app's own address. SHOP_PHOTOS: the fallback painted in the page when those cannot be loaded.

export const REAL_DIR = "shop-photos/";
// Order: what the grid shows left to right. tall = portrait. Sizes: 1200 px on the long edge.
export const REAL_PHOTOS = Object.freeze([
  { file: "striped-mug.jpg", tall: false },
  { file: "pink-flowers-vase.jpg", tall: true },
  { file: "handmade-soap.jpg", tall: false },
  { file: "leather-bag.jpg", tall: false },
  { file: "terrarium.jpg", tall: false },
  { file: "honey-jar.jpg", tall: true },
  { file: "leather-notebook.jpg", tall: false },
  { file: "potted-succulents.jpg", tall: false },
]);

/** The button's files: the real photos when all load, the painted ones when any fails. Returns { files, real }. */
export async function shopFiles(loadReal, paintDrawn) {
  try {
    const files = await Promise.all(REAL_PHOTOS.map((spec) => loadReal(spec)));
    if (files.length && files.every(Boolean)) return { files, real: true };
  } catch { /* offline or blocked: paint them instead */ }
  const files = [];
  for (let i = 0; i < SHOP_PHOTOS.length; i++) files.push(await paintDrawn(SHOP_PHOTOS[i], i));
  return { files, real: false };
}

/** A small seeded random number source (mulberry32). */
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x ^= x + Math.imul(x ^ (x >>> 7), 61 | x); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}

// The set: what each photo shows, its file name, its shape and its wall and table colours.
export const SHOP_PHOTOS = [
  { file: "speckled-mug.jpg", tall: false, wall: ["#e9dfd0", "#d9cbb6"], table: "#a7764f", item: mug },
  { file: "amber-candle.jpg", tall: true, wall: ["#d8dccf", "#b9c0ad"], table: "#8a5d3b", item: candle },
  { file: "knit-beanie.jpg", tall: false, wall: ["#d6dde3", "#b8c4ce"], table: "#c9a982", item: beanie },
  { file: "soap-stack.jpg", tall: false, wall: ["#efe4dc", "#dcc8bb"], table: "#e6dccf", item: soaps },
  { file: "glazed-bowl.jpg", tall: false, wall: ["#2f3a36", "#1f2724"], table: "#6b4a33", item: bowl },
  { file: "terracotta-planter.jpg", tall: true, wall: ["#ece6da", "#d7cdbb"], table: "#9a6b47", item: planter },
  { file: "canvas-tote.jpg", tall: true, wall: ["#cfd6cc", "#aeb9ab"], table: "#b48a63", item: tote },
  { file: "olive-wood-spoons.jpg", tall: false, wall: ["#e3d9cc", "#cbbba7"], table: "#5e4130", item: spoons },
];

/** Paint one photo onto a 2D context of w x h. */
export function paintShopPhoto(ctx, w, h, spec, seed = 1) {
  const rnd = seeded(seed * 7919 + w);
  const horizon = Math.round(h * (spec.tall ? 0.6 : 0.58));
  // wall: a soft gradient with window light from the top left
  const g = ctx.createLinearGradient(0, 0, w, horizon);
  g.addColorStop(0, spec.wall[0]); g.addColorStop(1, spec.wall[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, horizon);
  const light = ctx.createRadialGradient(w * 0.2, h * 0.1, 0, w * 0.2, h * 0.1, Math.max(w, h) * 0.8);
  light.addColorStop(0, "rgba(255, 250, 238, 0.35)"); light.addColorStop(1, "rgba(255, 250, 238, 0)");
  ctx.fillStyle = light; ctx.fillRect(0, 0, w, horizon);
  // table: wood or linen with a grain
  ctx.fillStyle = spec.table; ctx.fillRect(0, horizon, w, h - horizon);
  for (let i = 0; i < 70; i++) {
    const y = horizon + rnd() * (h - horizon);
    ctx.strokeStyle = `rgba(${rnd() < 0.5 ? "0,0,0" : "255,255,255"}, ${0.03 + rnd() * 0.05})`; ctx.lineWidth = 1 + rnd() * 3;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(w * 0.3, y + (rnd() - 0.5) * 14, w * 0.7, y + (rnd() - 0.5) * 14, w, y + (rnd() - 0.5) * 10); ctx.stroke();
  }
  const edge = ctx.createLinearGradient(0, horizon - 6, 0, horizon + 18);
  edge.addColorStop(0, "rgba(0,0,0,0.18)"); edge.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = edge; ctx.fillRect(0, horizon - 6, w, 24);
  // the product, centred a little left of middle, standing on the table
  const s = Math.min(w, h) / 1000, cx = w * 0.48, base = horizon + (h - horizon) * 0.55;
  shadow(ctx, cx, base, 260 * s, 34 * s);
  ctx.save(); ctx.translate(cx, base); ctx.scale(s, s); spec.item(ctx, rnd); ctx.restore();
  // a gentle vignette like a phone camera
  const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.22)");
  ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
}

function shadow(ctx, x, y, rx, ry) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
  g.addColorStop(0, "rgba(0,0,0,0.35)"); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx); ctx.translate(-x, -y);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rx, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
const shade = (ctx, x0, x1, c0, c1, c2) => { const g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, c0); g.addColorStop(0.45, c1); g.addColorStop(1, c2); return g; };

// Each item is drawn with its base at (0, 0), about 600 units tall, in a 1000-unit frame.
function mug(ctx, rnd) {
  ctx.lineWidth = 34; ctx.strokeStyle = "#cfc4b2"; ctx.beginPath(); ctx.ellipse(190, -230, 90, 110, 0, -1.3, 1.3); ctx.stroke();
  ctx.fillStyle = shade(ctx, -190, 190, "#e9e1d3", "#f7f1e6", "#bdb3a2");
  ctx.beginPath(); ctx.moveTo(-190, -470); ctx.lineTo(190, -470); ctx.lineTo(180, -30); ctx.quadraticCurveTo(178, 0, 140, 0); ctx.lineTo(-140, 0); ctx.quadraticCurveTo(-178, 0, -180, -30); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 160; i++) { ctx.fillStyle = `rgba(70, 55, 40, ${0.25 + rnd() * 0.4})`; ctx.beginPath(); ctx.arc(-175 + rnd() * 350, -455 + rnd() * 440, 2 + rnd() * 4, 0, 7); ctx.fill(); }
  ctx.fillStyle = shade(ctx, -180, 180, "#8c6847", "#a98260", "#6f5137"); ctx.fillRect(-182, -120, 362, 90);
  ctx.fillStyle = "#3b2a1d"; ctx.beginPath(); ctx.ellipse(0, -470, 190, 34, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#f4eee3"; ctx.lineWidth = 10; ctx.stroke();
}
function candle(ctx) {
  const glow = ctx.createRadialGradient(0, -640, 0, 0, -640, 260); glow.addColorStop(0, "rgba(255, 214, 140, 0.55)"); glow.addColorStop(1, "rgba(255, 214, 140, 0)");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, -640, 260, 0, 7); ctx.fill();
  ctx.fillStyle = shade(ctx, -170, 170, "#8a4b17", "#c87a2c", "#6e3a10"); ctx.beginPath(); ctx.roundRect(-170, -520, 340, 520, 36); ctx.fill();
  ctx.fillStyle = "#f3e6cf"; ctx.beginPath(); ctx.ellipse(0, -470, 150, 26, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#e7d6b7"; ctx.beginPath(); ctx.roundRect(-120, -330, 240, 170, 10); ctx.fill();
  ctx.fillStyle = "#5b4636"; ctx.fillRect(-70, -280, 140, 10); ctx.fillRect(-50, -250, 100, 6); ctx.fillRect(-60, -226, 120, 6);
  ctx.strokeStyle = "#2a1d14"; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, -476); ctx.lineTo(4, -530); ctx.stroke();
  const f = ctx.createRadialGradient(4, -560, 4, 4, -570, 50); f.addColorStop(0, "#fff8dc"); f.addColorStop(0.5, "#ffc451"); f.addColorStop(1, "rgba(255, 140, 40, 0)");
  ctx.fillStyle = f; ctx.beginPath(); ctx.moveTo(4, -640); ctx.quadraticCurveTo(34, -560, 4, -528); ctx.quadraticCurveTo(-26, -560, 4, -640); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.fillRect(-140, -500, 26, 470);
}
function beanie(ctx, rnd) {
  ctx.fillStyle = "#b5493a"; ctx.beginPath(); ctx.moveTo(-300, -90); ctx.bezierCurveTo(-310, -560, 310, -560, 300, -90); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(60, 15, 10, 0.35)"; ctx.lineWidth = 6;
  for (let x = -270; x <= 270; x += 30) for (let y = -110; y > -470 + Math.abs(x) * 0.5; y -= 26) { ctx.beginPath(); ctx.moveTo(x - 12, y - 14); ctx.lineTo(x, y); ctx.lineTo(x + 12, y - 14); ctx.stroke(); }
  ctx.fillStyle = shade(ctx, -320, 320, "#8f3428", "#a8443a", "#7a2a20"); ctx.beginPath(); ctx.roundRect(-320, -140, 640, 140, 30); ctx.fill();
  ctx.strokeStyle = "rgba(40, 8, 4, 0.35)"; ctx.lineWidth = 8; for (let x = -300; x <= 300; x += 26) { ctx.beginPath(); ctx.moveTo(x, -130); ctx.lineTo(x, -10); ctx.stroke(); }
  for (let i = 0; i < 260; i++) { const a = rnd() * 7, r = rnd() * 90; ctx.strokeStyle = `rgba(${235 + rnd() * 20}, ${225 + rnd() * 20}, 210, 0.7)`; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, -520); ctx.lineTo(Math.cos(a) * r, -520 + Math.sin(a) * r); ctx.stroke(); }
}
function soaps(ctx) {
  const bars = [["#c9d8c0", -150, 0], ["#e9c9c2", -165, -112], ["#f1e2c6", -140, -224]];
  for (const [c, x, y] of bars) {
    ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y - 110, 300, 110, 28); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.fillRect(x + 20, y - 102, 260, 10);
    ctx.strokeStyle = "rgba(0,0,0,0.12)"; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(x + 150, y - 55, 60, 28, 0, 0, 7); ctx.stroke();
  }
  ctx.strokeStyle = "#a07850"; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(-10, -340); ctx.lineTo(-10, 0); ctx.stroke();
  ctx.fillStyle = "#4f6b45"; ctx.beginPath(); ctx.ellipse(40, -360, 50, 18, -0.5, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(-50, -364, 46, 16, 0.6, 0, 7); ctx.fill();
}
function bowl(ctx, rnd) {
  ctx.fillStyle = shade(ctx, -330, 330, "#204a5e", "#3f7f96", "#183847"); ctx.beginPath(); ctx.moveTo(-330, -300); ctx.bezierCurveTo(-320, -40, -150, 0, 0, 0); ctx.bezierCurveTo(150, 0, 320, -40, 330, -300); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#d9cdb8"; ctx.beginPath(); ctx.moveTo(-250, -80); ctx.bezierCurveTo(-120, 0, 120, 0, 250, -80); ctx.bezierCurveTo(200, -5, -200, -5, -250, -80); ctx.fill();
  for (let i = 0; i < 9; i++) { const x = -280 + i * 70 + rnd() * 20; ctx.fillStyle = "rgba(120, 190, 205, 0.5)"; ctx.beginPath(); ctx.roundRect(x, -300, 22, 70 + rnd() * 110, 11); ctx.fill(); }
  ctx.fillStyle = "#12303d"; ctx.beginPath(); ctx.ellipse(0, -300, 330, 60, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = "#7fb6c4"; ctx.lineWidth = 10; ctx.stroke();
}
function planter(ctx) {
  ctx.fillStyle = "#3e6b3a";
  for (const [a, l] of [[-1.9, 330], [-1.5, 380], [-1.2, 340], [-2.3, 280], [-0.8, 290], [-1.65, 250]]) { ctx.save(); ctx.translate(0, -360); ctx.rotate(a + Math.PI / 2); ctx.beginPath(); ctx.ellipse(0, -l / 2, 52, l / 2, 0, 0, 7); ctx.fill(); ctx.strokeStyle = "#2a4c27"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -l + 20); ctx.stroke(); ctx.restore(); }
  ctx.fillStyle = shade(ctx, -210, 210, "#a24f2d", "#c86b42", "#87401f"); ctx.beginPath(); ctx.moveTo(-210, -380); ctx.lineTo(210, -380); ctx.lineTo(160, 0); ctx.lineTo(-160, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(ctx, -230, 230, "#ae5631", "#d27a50", "#8f4524"); ctx.beginPath(); ctx.roundRect(-232, -400, 464, 80, 12); ctx.fill();
}
function tote(ctx) {
  ctx.strokeStyle = "#d8c9a8"; ctx.lineWidth = 36; for (const x of [-110, 110]) { ctx.beginPath(); ctx.ellipse(x, -700, 80, 200, 0, Math.PI, Math.PI * 2); ctx.stroke(); }
  ctx.fillStyle = shade(ctx, -260, 260, "#d9cba9", "#efe5cc", "#c4b48f"); ctx.beginPath(); ctx.moveTo(-250, -700); ctx.lineTo(250, -700); ctx.lineTo(270, 0); ctx.lineTo(-270, 0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(90, 70, 40, 0.25)"; ctx.lineWidth = 4; ctx.setLineDash([14, 10]); ctx.strokeRect(-232, -682, 464, 664); ctx.setLineDash([]);
  ctx.fillStyle = "#2f4858"; ctx.beginPath(); ctx.arc(0, -380, 120, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#e0794f"; ctx.beginPath(); ctx.arc(0, -380, 70, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#2f4858"; ctx.fillRect(-150, -372, 300, 12);
}
function spoons(ctx) {
  const wood = (x, a, c) => {
    ctx.save(); ctx.translate(x, -60); ctx.rotate(a);
    ctx.fillStyle = shade(ctx, -40, 40, c[0], c[1], c[2]); ctx.beginPath(); ctx.roundRect(-14, -560, 28, 420, 14); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -100, 62, 100, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.16)"; ctx.beginPath(); ctx.ellipse(0, -96, 44, 76, 0, 0, 7); ctx.fill(); ctx.restore();
  };
  wood(-160, -0.18, ["#8a6a44", "#b68f5f", "#6e5232"]);
  wood(0, 0.02, ["#9c7a4e", "#c8a06c", "#7a5c3a"]);
  wood(160, 0.2, ["#7e5f3d", "#a98355", "#634a2e"]);
  ctx.strokeStyle = "#cdb28a"; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(-220, -400); ctx.quadraticCurveTo(0, -360, 220, -400); ctx.stroke();
}
