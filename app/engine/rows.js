// The wall's layout: photos in full-width rows, uncropped, every row filled, no lonely last photo. Pure (test/rows.test.mjs).

/** Rows for these shapes (width / height each): [{ x, y, w, h }] and the total height. target: the row height to aim for. */
export function layoutRows(ratios, width, target, gap, maxH = Infinity) {
  const n = ratios.length; if (!n || width <= 0) return { boxes: [], height: 0 };
  const r = ratios.map((x) => Math.min(4, Math.max(0.25, x || 1.5))), sum = [0]; for (const x of r) sum.push(sum[sum.length - 1] + x);
  const total = sum[n], count = Math.max(1, Math.min(n, Math.round((total * target) / width) || 1));
  let cuts = [];
  if (count > 1 && n <= 90) { // the fairest split: every row as close as it can be to the same length
    const best = Array.from({ length: count + 1 }, () => new Float64Array(n + 1).fill(Infinity)), from = Array.from({ length: count + 1 }, () => new Int32Array(n + 1)), ideal = total / count; best[0][0] = 0;
    for (let k = 1; k <= count; k++) for (let j = k; j <= n; j++) for (let i = k - 1; i < j; i++) { const c = best[k - 1][i] + (sum[j] - sum[i] - ideal) ** 2; if (c < best[k][j]) { best[k][j] = c; from[k][j] = i; } }
    for (let k = count, j = n; k > 0; k--) { cuts.unshift(j); j = from[k][j]; }
  } else if (count > 1) { const per = width / target; let start = 0; for (let i = 1; i <= n; i++) if (sum[i] - sum[start] >= per || i === n) { cuts.push(i); start = i; } } else cuts = [n];
  const boxes = []; let y = 0, a = 0;
  for (const b of cuts) {
    const room = width - gap * (b - a - 1), len = sum[b] - sum[a]; let h = room / len; const last = b === n;
    if (h > maxH) h = maxH; if (last && n > 90 && h > target * 1.35) h = target;
    let x = h * len < room - 1 && cuts.length === 1 ? (room - h * len) / 2 : 0;
    for (let i = a; i < b; i++) { const w = h * r[i]; boxes.push({ x, y, w, h }); x += w + gap; }
    y += h + gap; a = b;
  }
  return { boxes, height: y - gap };
}

/** The row height that shows all at once when that is comfortable, else a good size to browse at. */
export function aimFor(ratios, width, room, phone) {
  const total = ratios.reduce((s, x) => s + x, 0) || 1, all = Math.sqrt((width * room) / total);
  return Math.max(phone ? 118 : 196, Math.min(ratios.length < 4 ? room : phone ? 230 : 340, all));
}
/** Our own photos on a phone: one (n = 1) or two in a row, so the name can be read, if that ends above the bar. */
export const aimFew = (n, width, free) => (n === 1 && width / 1.5 < free ? width / 2.1 : n && width / 2.17 < free ? width / 2.8 : 0);
