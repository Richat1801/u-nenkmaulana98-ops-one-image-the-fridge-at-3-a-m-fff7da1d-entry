// SPDX-License-Identifier: MIT
// One Image: The Fridge at 3 A.M.
// The pickles' poker game, guarded by the milk, under the fridge bulb.
// Node 22 standard library only. Deterministic: no clock, no randomness.
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const W = 1024, H = 1024;
const buf = new Float32Array(W * H * 3);

type Col = [number, number, number];
const C = (hex: string): Col => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
const INK = C("#10182e");

function blend(x: number, y: number, col: Col, a: number) {
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  const i = (y * W + x) * 3;
  const t = Math.min(1, a);
  buf[i] += (col[0] - buf[i]) * t;
  buf[i + 1] += (col[1] - buf[i + 1]) * t;
  buf[i + 2] += (col[2] - buf[i + 2]) * t;
}

// Paint a shape given by a signed-distance function over a bounding box.
// Negative distance = inside. ~1px anti-aliased edge.
function paint(
  x0: number, y0: number, x1: number, y1: number,
  sdf: (x: number, y: number) => number,
  col: Col, alpha = 1,
) {
  const ix0 = Math.max(0, Math.floor(x0)), iy0 = Math.max(0, Math.floor(y0));
  const ix1 = Math.min(W - 1, Math.ceil(x1)), iy1 = Math.min(H - 1, Math.ceil(y1));
  for (let y = iy0; y <= iy1; y++) {
    for (let x = ix0; x <= ix1; x++) {
      const d = sdf(x + 0.5, y + 0.5);
      const a = Math.max(0, Math.min(1, 0.5 - d)) * alpha;
      if (a > 0) blend(x, y, col, a);
    }
  }
}

function ellipse(cx: number, cy: number, rx: number, ry: number, col: Col, alpha = 1, rot = 0) {
  const cr = Math.cos(rot), sr = Math.sin(rot);
  const R = Math.max(rx, ry) + 2;
  paint(cx - R, cy - R, cx + R, cy + R, (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = (dx * cr + dy * sr) / rx, v = (-dx * sr + dy * cr) / ry;
    const k = Math.hypot(u, v);
    return (k - 1) * Math.min(rx, ry);
  }, col, alpha);
}
const circle = (cx: number, cy: number, r: number, col: Col, alpha = 1) =>
  ellipse(cx, cy, r, r, col, alpha);
const ring = (cx: number, cy: number, r: number, w: number, col: Col, alpha = 1) =>
  paint(cx - r - w, cy - r - w, cx + r + w, cy + r + w,
    (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - r) - w / 2, col, alpha);

// Rotated rounded rectangle, half-sizes hw/hh, corner radius r.
function rrect(cx: number, cy: number, hw: number, hh: number, r: number, col: Col, alpha = 1, rot = 0) {
  const cr = Math.cos(rot), sr = Math.sin(rot);
  const R = Math.hypot(hw, hh) + 2;
  paint(cx - R, cy - R, cx + R, cy + R, (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = Math.abs(dx * cr + dy * sr) - (hw - r);
    const v = Math.abs(-dx * sr + dy * cr) - (hh - r);
    return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0) - r;
  }, col, alpha);
}

// Thick line segment (capsule).
function seg(x1: number, y1: number, x2: number, y2: number, w: number, col: Col, alpha = 1) {
  const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy;
  paint(Math.min(x1, x2) - w, Math.min(y1, y2) - w, Math.max(x1, x2) + w, Math.max(y1, y2) + w,
    (x, y) => {
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len2));
      return Math.hypot(x - (x1 + dx * t), y - (y1 + dy * t)) - w / 2;
    }, col, alpha);
}

// Filled polygon (distance to edges, sign from even-odd test).
function poly(pts: [number, number][], col: Col, alpha = 1) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [px, py] of pts) {
    x0 = Math.min(x0, px); y0 = Math.min(y0, py);
    x1 = Math.max(x1, px); y1 = Math.max(y1, py);
  }
  paint(x0 - 2, y0 - 2, x1 + 2, y1 + 2, (x, y) => {
    let inside = false, dmin = 1e9;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, ay] = pts[j], [bx, by] = pts[i];
      if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      const dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      dmin = Math.min(dmin, Math.hypot(x - (ax + dx * t), y - (ay + dy * t)));
    }
    return inside ? -dmin : dmin;
  }, col, alpha);
}
function polyOutline(pts: [number, number][], w: number, col: Col) {
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
    seg(ax, ay, bx, by, w, col);
  }
}

// ---------- background: dark kitchen, fridge interior, bulb glow ----------
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const t = y / H;
    blend(x, y, [8 + 10 * (1 - t), 12 + 14 * (1 - t), 30 + 26 * (1 - t)], 1);
  }
}
// fridge cabinet frame
rrect(512, 512, 486, 486, 42, C("#2b3d63"));
rrect(512, 512, 458, 458, 30, C("#16264a"));
// interior back wall, cooler at the edges
for (let y = 54; y < 970; y++) {
  for (let x = 54; x < 970; x++) {
    const d = Math.hypot(x - 512, y - 430) / 720;
    const glow = Math.max(0, 1 - d);
    blend(x, y, [22 + 46 * glow, 38 + 52 * glow, 78 + 58 * glow], 0.55);
  }
}
// side walls shading
poly([[54, 54], [150, 54], [150, 970], [54, 970]], C("#0d1830"), 0.55);
poly([[874, 54], [970, 54], [970, 970], [874, 970]], C("#0d1830"), 0.55);

// bulb at top centre + warm pool of light
for (let r = 340; r > 0; r -= 4) {
  ellipse(512, 150, r * 1.25, r * 0.95, C("#ffd98a"), 0.015);
}
rrect(512, 66, 46, 16, 8, C("#0d1830"));
circle(512, 108, 34, INK);
circle(512, 108, 27, C("#ffe9b0"));
circle(512, 108, 15, C("#fff7dc"));

// glass shelves
function shelf(y: number) {
  rrect(512, y, 410, 9, 8, C("#7fa6c9"), 0.85);
  rrect(512, y - 5, 410, 3, 3, C("#cfe6f7"), 0.9);
}
shelf(318);
shelf(928);

// background fridge stock on the top shelf: the pickles' empty jar (lid ajar)
// and a ketchup bottle, kept dim so the cast stays in front
{
  const jx = 410, jb = 312;
  rrect(jx, jb - 52, 30, 54, 12, INK, 0.9);
  rrect(jx, jb - 52, 24, 48, 10, C("#9fd8c9"), 0.5);
  rrect(jx, jb - 34, 24, 30, 8, C("#57b98a"), 0.45); // brine
  seg(jx - 18, jb - 92, jx - 6, jb - 22, 7, C("#ffffff"), 0.35); // glass shine
  rrect(jx + 16, jb - 116, 34, 9, 5, INK, 0.95, -0.38); // lid tipped open
  rrect(jx + 16, jb - 116, 29, 5, 4, C("#c8b06a"), 0.95, -0.38);
  const kx = 630, kb = 312;
  rrect(kx, kb - 44, 24, 46, 12, INK, 0.9);
  rrect(kx, kb - 44, 18, 40, 10, C("#c23b4e"), 0.85);
  poly([[kx - 18, kb - 82], [kx + 18, kb - 82], [kx + 8, kb - 104], [kx - 8, kb - 104]], C("#c23b4e"), 0.9);
  rrect(kx, kb - 112, 10, 10, 4, C("#f2f2f2"), 0.9);
  rrect(kx, kb - 44, 18, 16, 4, C("#fdf6e0"), 0.9); // label
}

// ---------- top shelf: cake pretending untouched (left) ----------
{
  const cx = 238, base = 310;
  ellipse(cx, base + 4, 128, 16, INK, 0.35); // shadow
  ellipse(cx, base, 122, 15, C("#dfe9f2")); // plate
  ellipse(cx, base, 122, 15, INK, 0); // (keeps painter order simple)
  // cake body with a wedge missing on the right
  rrect(cx - 14, base - 52, 92, 50, 14, INK);
  rrect(cx - 14, base - 52, 85, 43, 12, C("#f6c8d8"));
  rrect(cx - 14, base - 78, 85, 20, 10, C("#fff3f7")); // frosting top
  // missing-slice notch: pale crumb face where the slice was cut away
  poly([[cx + 34, base - 96], [cx + 72, base - 96], [cx + 72, base - 8], [cx + 34, base - 8]], C("#f9e3b8"));
  polyOutline([[cx + 34, base - 96], [cx + 72, base - 96], [cx + 72, base - 8], [cx + 34, base - 8]], 5, INK);
  seg(cx + 40, base - 66, cx + 68, base - 66, 7, C("#f6c8d8")); // filling layer in the cut
  seg(cx + 40, base - 36, cx + 68, base - 36, 7, C("#f6c8d8"));
  // the stolen slice, slid away on the plate, crumbs trailing back
  poly([[cx + 84, base - 2], [cx + 140, base - 2], [cx + 140, base - 58]], INK);
  poly([[cx + 90, base - 8], [cx + 133, base - 8], [cx + 133, base - 50]], C("#f9e3b8"));
  seg(cx + 100, base - 26, cx + 131, base - 26, 7, C("#f6c8d8"));
  circle(cx + 128, base - 56, 9, C("#e63b52"));
  circle(cx + 80, base - 2, 4, C("#f9e3b8"));
  circle(cx + 92, base + 3, 3, C("#f9e3b8"));
  // drips
  for (const dx of [-78, -44, -8, 20]) circle(cx - 14 + dx, base - 58, 11, C("#fff3f7"));
  // cherries
  for (const dx of [-66, -26, 8]) {
    circle(cx - 14 + dx, base - 102, 13, INK);
    circle(cx - 14 + dx, base - 102, 10, C("#e63b52"));
    circle(cx - 18 + dx, base - 106, 3.5, C("#ffd9de"));
  }
  // sunglasses: cool, innocent (two distinct lenses)
  rrect(cx - 56, base - 44, 26, 17, 8, INK, 1, -0.06);
  rrect(cx - 2, base - 44, 26, 17, 8, INK, 1, 0.06);
  seg(cx - 30, base - 50, cx - 28, base - 50, 7, INK);
  seg(cx - 24, base - 48, cx - 26, base - 48, 7, INK);
  seg(cx - 82, base - 48, cx - 98, base - 56, 7, INK);
  seg(cx + 30, base - 48, cx + 42, base - 54, 7, INK);
  seg(cx - 62, base - 52, cx - 44, base - 38, 5, C("#9fd8ff"), 0.8);
  // smug little mouth
  seg(cx - 38, base - 16, cx - 14, base - 20, 6, INK);
}

// ---------- top shelf: clock showing 3:00 (centre) ----------
{
  const cx = 512, cy = 222;
  circle(cx, cy, 66, INK);
  circle(cx, cy, 58, C("#fdf6e0"));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const big = i % 3 === 0;
    circle(cx + Math.sin(a) * 46, cy - Math.cos(a) * 46, big ? 5 : 3, INK);
  }
  seg(cx, cy, cx, cy - 42, 9, INK); // minute hand up
  seg(cx, cy, cx + 34, cy, 11, C("#e63b52")); // hour hand at 3
  circle(cx, cy, 8, INK);
  // little feet on the shelf
  seg(cx - 34, cy + 56, cx - 44, 312, 9, INK);
  seg(cx + 34, cy + 56, cx + 44, 312, 9, INK);
}

// ---------- top shelf: eggs watching (right) ----------
function egg(cx: number, base: number, s: number, look: number) {
  ellipse(cx, base - 44 * s, 40 * s, 52 * s, INK);
  ellipse(cx, base - 44 * s, 34 * s, 46 * s, C("#fff8ec"));
  ellipse(cx - 12 * s, base - 66 * s, 12 * s, 18 * s, C("#ffffff"), 0.9, -0.4);
  // eyes glancing down-left at the game
  circle(cx - 13 * s + look, base - 52 * s, 6.5 * s, INK);
  circle(cx + 13 * s + look, base - 52 * s, 6.5 * s, INK);
  circle(cx - 15 * s + look, base - 55 * s, 2.2 * s, C("#ffffff"));
  circle(cx + 11 * s + look, base - 55 * s, 2.2 * s, C("#ffffff"));
  // tiny "o" mouth
  ring(cx + look * 0.6, base - 30 * s, 6 * s, 4 * s, INK);
  // feet
  seg(cx - 14 * s, base - 2, cx - 20 * s, base + 4, 6 * s, C("#f2a541"));
  seg(cx + 14 * s, base - 2, cx + 20 * s, base + 4, 6 * s, C("#f2a541"));
}
ellipse(800, 314, 130, 14, INK, 0.35);
rrect(800, 306, 124, 12, 8, C("#b08968")); // egg carton
rrect(800, 300, 124, 8, 6, C("#cfa87e"));
egg(724, 302, 0.92, -5);
egg(800, 306, 1.05, -6);
egg(876, 302, 0.92, -5);

// ---------- the poker table (focal point) ----------
const TX = 512, TY = 700;
// warm spotlight pool on the shelf under the table
ellipse(TX, TY + 150, 400, 90, C("#ffd98a"), 0.16);
ellipse(TX, TY + 168, 360, 52, INK, 0.4);

// pickle character: capsule body, bumps, face, arms set by caller
function pickleBody(cx: number, cy: number, w: number, h: number, rot: number, shade: string) {
  ellipse(cx, cy, w / 2 + 7, h / 2 + 7, INK, 1, rot);
  ellipse(cx, cy, w / 2, h / 2, C(shade), 1, rot);
  ellipse(cx - w * 0.18, cy - h * 0.16, w * 0.2, h * 0.3, C("#ffffff"), 0.16, rot);
  // bumps
  const cr = Math.cos(rot), sr = Math.sin(rot);
  const bumps: [number, number][] = [[-0.3, -0.28], [0.26, -0.12], [-0.24, 0.14], [0.3, 0.3], [-0.05, 0.38]];
  for (const [u, v] of bumps) {
    const px = cx + (u * w) * cr - (v * h) * sr;
    const py = cy + (u * w) * sr + (v * h) * cr;
    circle(px, py, w * 0.07, C("#2e7d46"), 0.55);
  }
}
function eyes(x: number, y: number, gap: number, r: number, lookX: number, lookY: number, lid = 0) {
  for (const s of [-1, 1]) {
    circle(x + s * gap, y, r + 3, INK);
    circle(x + s * gap, y, r, C("#ffffff"));
    circle(x + s * gap + lookX, y + lookY, r * 0.48, INK);
    circle(x + s * gap + lookX - r * 0.16, y + lookY - r * 0.16, r * 0.16, C("#ffffff"));
    if (lid > 0) rrect(x + s * gap, y - r + lid, r + 2, lid, 4, C("#3f9e57"));
  }
}

// back-centre pickle (dealer, cool, visor) — behind the table
seg(512 - 58, 560, 420, 640, 26, C("#2e7d46")); // arms first
seg(512 + 58, 560, 604, 640, 26, C("#2e7d46"));
pickleBody(512, 492, 150, 232, 0, "#45b364");
eyes(512, 448, 30, 17, 0, 5, 7); // heavy-lidded, unimpressed
seg(512 - 26, 502, 512 + 26, 502, 8, INK); // flat mouth
// dealer visor: green translucent shade with a front brim
ellipse(512, 410, 84, 34, INK);
ellipse(512, 404, 78, 29, C("#1f9d74"));
ellipse(512, 430, 96, 16, INK);
ellipse(512, 428, 90, 12, C("#27c48f"), 0.92);

// table: upturned plate / bottle-cap green felt
ellipse(TX, TY + 26, 352, 158, INK);
ellipse(TX, TY + 18, 344, 150, C("#7a4a2b")); // wooden rim
ellipse(TX, TY, 322, 134, C("#1f7a4d")); // felt
ellipse(TX, TY - 8, 288, 112, C("#27a35f"), 0.65);
ring(TX, TY, 0, 0, INK, 0);
// felt stitch ring (dashed ellipse via short segments)
for (let i = 0; i < 44; i++) {
  const a = (i / 44) * Math.PI * 2;
  const a2 = a + 0.07;
  seg(TX + Math.cos(a) * 292, TY + Math.sin(a) * 118,
      TX + Math.cos(a2) * 292, TY + Math.sin(a2) * 118, 5, C("#bff0d2"), 0.55);
}

// chips: pea stacks + the pot
function chipStack(x: number, y: number, n: number, col: string) {
  for (let i = 0; i < n; i++) {
    ellipse(x, y - i * 11, 30, 12, INK);
    ellipse(x, y - i * 11 - 3, 27, 10, C(col));
    ellipse(x, y - i * 11 - 5, 15, 5.5, C("#ffffff"), 0.35);
  }
}
chipStack(400, 712, 5, "#ffd23f");
chipStack(624, 712, 4, "#4cc9f0");
chipStack(512, 668, 3, "#ff5d8f");
// scattered pot peas in the middle
for (const [dx, dy, col] of [
  [-52, 26, "#8ee63f"], [-18, 40, "#ffd23f"], [22, 34, "#ff5d8f"],
  [54, 20, "#8ee63f"], [0, 18, "#4cc9f0"], [-34, 6, "#ff5d8f"], [36, 2, "#ffd23f"],
] as [number, number, string][]) {
  circle(TX + dx, TY + dy, 17, INK);
  circle(TX + dx, TY + dy, 14, C(col));
  circle(TX + dx - 4, TY + dy - 5, 4, C("#ffffff"), 0.7);
}

// playing cards: fanned white cards with big pips
function cardFan(cx: number, cy: number, baseRot: number, pips: string[]) {
  const rots = [-0.42, 0, 0.42];
  for (let i = 0; i < 3; i++) {
    const rot = baseRot + rots[i];
    const ox = Math.sin(rots[i]) * 34, oy = Math.abs(rots[i]) * 16;
    rrect(cx + ox, cy + oy, 40, 56, 9, INK, 1, rot);
    rrect(cx + ox, cy + oy, 34, 50, 8, C("#fffdf4"), 1, rot);
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const px = cx + ox + (0 * cr - -22 * sr), py = cy + oy + (0 * sr + -22 * cr);
    circle(px, py, 11, C(pips[i]));
    const qx = cx + ox + (0 * cr - 18 * sr), qy = cy + oy + (0 * sr + 18 * cr);
    circle(qx, qy, 8, C(pips[i]));
  }
}
cardFan(512, 612, 0, ["#e63b52", "#22304f", "#e63b52"]); // dealer's cards on felt

// left pickle: sweating, all-in, shoving his chips in
seg(268, 668, 392, 700, 30, C("#2e7d46")); // arm pushing chips
seg(238, 700, 330, 756, 30, C("#2e7d46"));
pickleBody(218, 612, 158, 268, -0.16, "#3fae5c");
eyes(232, 532, 30, 19, 9, 4); // wide, staring at the pot
ellipse(252, 592, 17, 22, INK); // open "oh no" mouth
ellipse(252, 596, 11, 15, C("#7a2436"));
ellipse(252, 606, 8, 6, C("#ff8fa3"));
// sweat drops flying
for (const [dx, dy, r] of [[-86, -96, 13], [-58, -138, 10], [70, -128, 11], [96, -84, 9]] as [number, number, number][]) {
  poly([[218 + dx, 612 + dy - r * 1.7], [218 + dx - r * 0.8, 612 + dy + r * 0.6], [218 + dx + r * 0.8, 612 + dy + r * 0.6]], C("#7fd4ff"));
  circle(218 + dx, 612 + dy + r * 0.45, r * 0.82, C("#7fd4ff"));
}
// visible arms over the felt: one shoving chips in, one clutching cards
seg(272, 676, 404, 724, 30, INK);
seg(272, 676, 404, 724, 21, C("#2e7d46"));
circle(410, 726, 17, INK);
circle(410, 726, 13, C("#3fae5c"));
seg(262, 640, 316, 648, 28, INK);
seg(262, 640, 316, 648, 19, C("#2e7d46"));
cardFan(318, 626, 0.5, ["#22304f", "#e63b52", "#22304f"]);
// the chips he's shoving (trail toward pot)
chipStack(420, 748, 4, "#8ee63f");

// right pickle: smug winner, leaning back, huge stack
seg(764, 700, 700, 756, 30, C("#2e7d46"));
pickleBody(806, 612, 158, 268, 0.16, "#4cbc6a");
eyes(792, 532, 30, 18, -9, 2, 10); // smug half-lids, looking at loser
// grin
paint(748, 566, 840, 630, (x, y) => {
  const d = Math.abs(Math.hypot(x - 792, y - 566) - 34) - 5;
  return y < 572 ? 10 : d;
}, INK);
circle(792, 606, 7, C("#ffffff")); // gold tooth glint area
rrect(806, 600, 8, 9, 2, C("#ffd23f"));
// cigar? no — a toothpick, family friendly
seg(820, 592, 862, 574, 6, C("#f2d5a0"));
seg(762, 644, 712, 650, 28, INK);
seg(762, 644, 712, 650, 19, C("#2e7d46"));
seg(770, 706, 700, 748, 28, INK); // arm resting by his winnings
seg(770, 706, 700, 748, 19, C("#2e7d46"));
cardFan(706, 626, -0.5, ["#e63b52", "#e63b52", "#e63b52"]); // all reds: he's winning
chipStack(640, 768, 7, "#ffd23f");
chipStack(706, 782, 5, "#ff5d8f");

// ---------- milk carton on guard (bottom right) with flashlight ----------
{
  // flashlight beam first: a clear cone sweeping the table edge
  poly([[782, 790], [556, 640], [640, 844]], C("#ffe9a8"), 0.20);
  poly([[782, 790], [580, 664], [648, 824]], C("#ffe9a8"), 0.34);
  poly([[782, 790], [632, 700], [672, 804]], C("#fff3c4"), 0.38);
  const cx = 902, base = 922;
  ellipse(cx, base + 4, 66, 12, INK, 0.4);
  // carton body
  rrect(cx, base - 78, 52, 80, 10, INK);
  rrect(cx, base - 78, 45, 73, 8, C("#fdfdfd"));
  // gable top
  poly([[cx - 52, base - 150], [cx, base - 196], [cx + 52, base - 150]], INK);
  poly([[cx - 44, base - 150], [cx, base - 188], [cx + 44, base - 150]], C("#e8f2fb"));
  seg(cx, base - 188, cx, base - 150, 6, C("#b9d2e8"));
  // blue label band + cow spot
  rrect(cx, base - 52, 45, 26, 6, C("#2f7fd0"));
  ellipse(cx + 30, base - 88, 11, 8, C("#22304f"), 0.8, -0.4); // cow spot, clear of the face
  // stern guard eyes + flat mouth
  seg(cx - 30, base - 138, cx - 8, base - 130, 8, INK); // brow
  seg(cx + 30, base - 138, cx + 8, base - 130, 8, INK);
  circle(cx - 18, base - 118, 7, INK);
  circle(cx + 18, base - 118, 7, INK);
  seg(cx - 15, base - 94, cx + 15, base - 94, 8, INK);
  // arm holding a proper flashlight toward the game
  seg(cx - 44, base - 84, cx - 86, base - 108, 20, C("#dbe9f5"));
  seg(cx - 80, base - 104, cx - 116, base - 128, 30, INK); // torch body
  seg(cx - 80, base - 104, cx - 116, base - 128, 21, C("#33415e"));
  circle(cx - 122, base - 132, 19, INK); // torch head
  circle(cx - 122, base - 132, 14, C("#ffe9a8"));
  circle(cx - 122, base - 132, 7, C("#fffbe8"));
  // other arm on hip
  seg(cx + 44, base - 84, cx + 66, base - 40, 20, C("#dbe9f5"));
  // feet
  seg(cx - 22, base - 2, cx - 30, base + 6, 12, INK);
  seg(cx + 22, base - 2, cx + 30, base + 6, 12, INK);
}

// ---------- sleeping cheese (bottom left) with Zzz ----------
{
  const cx = 138, base = 922;
  ellipse(cx, base + 4, 92, 13, INK, 0.4);
  const wedge: [number, number][] = [[cx - 84, base], [cx + 82, base], [cx + 82, base - 112]];
  poly(wedge, INK);
  const inner: [number, number][] = [[cx - 72, base - 7], [cx + 71, base - 7], [cx + 71, base - 100]];
  poly(inner, C("#ffcf4d"));
  // holes
  circle(cx + 34, base - 34, 15, C("#e8a81c"));
  circle(cx - 6, base - 22, 11, C("#e8a81c"));
  circle(cx + 52, base - 62, 10, C("#e8a81c"));
  // closed happy eye + tiny smile
  paint(cx + 6, base - 62, cx + 58, base - 30, (x, y) => {
    const d = Math.abs(Math.hypot(x - (cx + 32), y - (base - 58)) - 15) - 4;
    return y < base - 56 ? 10 : d;
  }, INK);
  // nightcap
  poly([[cx + 40, base - 84], [cx + 92, base - 128], [cx + 84, base - 70]], C("#7b5cd6"));
  polyOutline([[cx + 40, base - 84], [cx + 92, base - 128], [cx + 84, base - 70]], 6, INK);
  circle(cx + 94, base - 130, 13, C("#ffffff"));
  circle(cx + 94, base - 130, 13, INK, 0);
  // Zzz floating up (drawn as strokes, growing)
  function zee(x: number, y: number, s: number, col: Col) {
    seg(x, y, x + s, y, s * 0.22, col);
    seg(x + s, y, x, y + s, s * 0.22, col);
    seg(x, y + s, x + s, y + s, s * 0.22, col);
  }
  zee(cx + 38, base - 138, 22, C("#bcd8ff"));
  zee(cx + 72, base - 188, 31, C("#d6e9ff"));
  zee(cx + 112, base - 250, 42, C("#ffffff"));
}

// cold mist wisps along the bottom shelf
for (const [mx, my, mr] of [[300, 906, 90], [520, 918, 110], [740, 906, 90]] as [number, number, number][]) {
  ellipse(mx, my, mr, 20, C("#cfe6f7"), 0.10);
}

// vignette to deepen the night at the corners
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const d = Math.hypot(x - 512, y - 500) / 760;
    const v = Math.max(0, d - 0.72) * 0.85;
    if (v > 0) blend(x, y, [4, 6, 16], Math.min(0.55, v));
  }
}

// ---------- PNG encode (own encoder, zlib from stdlib) ----------
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = crcTable[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  const rowOff = y * (1 + W * 3);
  raw[rowOff] = 1; // Sub filter
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3;
    for (let ch = 0; ch < 3; ch++) {
      const v = Math.max(0, Math.min(255, Math.round(buf[i + ch])));
      const left = x > 0 ? Math.max(0, Math.min(255, Math.round(buf[i - 3 + ch]))) : 0;
      raw[rowOff + 1 + x * 3 + ch] = (v - left) & 0xff;
    }
  }
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // truecolor RGB
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

const out = process.argv[2] ?? "/output/entry.png";
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, png);
console.log(`wrote ${out} (${png.length} bytes, ${W}x${H})`);
