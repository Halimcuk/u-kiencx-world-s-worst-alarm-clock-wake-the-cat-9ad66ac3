// World's Worst Alarm Clock: Wake the Cat.
// One caption-free 1024x1024 PNG, drawn with a stdlib-only rasterizer
// (framebuffer primitives + zlib PNG encoding, no external dependencies,
// so it runs in any bare Node grader image).
//
// Scene design, built to read at thumbnail size: a small red alarm clock on
// the left throws its whole body into the attempt, bells shaking with
// motion arcs, sweat flying, shouting through a megaphone aimed straight
// at the cat's ear. The orange cat on the right is far bigger than the
// clock, sprawled belly-up on a cushion, eyes curved shut, one paw
// plugged over the ear facing the megaphone, the other paws in the air.
// Frantic effort versus blissful refusal, no text, no numerals, no letters.
import { existsSync, mkdirSync, writeFileSync, accessSync, constants } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;
const SS = 2; // supersample factor, box-downsampled for smooth edges
const CW = W * SS;
const CH = H * SS;
const buf = new Uint8Array(CW * CH * 3);

type RGB = [number, number, number];
const NAVY_TOP: RGB = [23, 34, 63];
const NAVY_BOT: RGB = [42, 56, 92];
const FLOOR: RGB = [74, 52, 66];
const RUG: RGB = [104, 68, 92];
const CREAM: RGB = [255, 243, 214];
const RED: RGB = [214, 58, 47];
const RED_DARK: RGB = [150, 34, 28];
const GOLD: RGB = [242, 179, 61];
const ORANGE: RGB = [242, 140, 40];
const ORANGE_DARK: RGB = [196, 95, 18];
const BELLY: RGB = [255, 227, 179];
const PINK: RGB = [244, 141, 160];
const TEAL: RGB = [31, 111, 107];
const TEAL_LIGHT: RGB = [46, 143, 136];
const INK: RGB = [43, 32, 38];
const SKY: RGB = [141, 203, 245];
const SOUND: RGB = [255, 214, 92];

function px(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= CW || y >= CH) return;
  const i = (y * CW + x) * 3;
  buf[i] = c[0];
  buf[i + 1] = c[1];
  buf[i + 2] = c[2];
}

// Iterate a bounding box in output coordinates, testing pixel centers.
function scan(
  x0: number, y0: number, x1: number, y1: number,
  test: (x: number, y: number) => boolean, c: RGB,
): void {
  const sx0 = Math.max(0, Math.floor(x0 * SS));
  const sy0 = Math.max(0, Math.floor(y0 * SS));
  const sx1 = Math.min(CW - 1, Math.ceil(x1 * SS));
  const sy1 = Math.min(CH - 1, Math.ceil(y1 * SS));
  for (let y = sy0; y <= sy1; y++) {
    for (let x = sx0; x <= sx1; x++) {
      if (test((x + 0.5) / SS, (y + 0.5) / SS)) px(x, y, c);
    }
  }
}

function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB): void {
  scan(cx - rx, cy - ry, cx + rx, cy + ry, (x, y) => {
    const dx = (x - cx) / rx;
    const dy = (y - cy) / ry;
    return dx * dx + dy * dy <= 1;
  }, c);
}

function circle(cx: number, cy: number, r: number, c: RGB): void {
  ellipse(cx, cy, r, r, c);
}

function rect(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  scan(x0, y0, x1, y1, () => true, c);
}

function capsule(x1: number, y1: number, x2: number, y2: number, r: number, c: RGB): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  scan(Math.min(x1, x2) - r, Math.min(y1, y2) - r,
    Math.max(x1, x2) + r, Math.max(y1, y2) + r, (x, y) => {
      let t = ((x - x1) * dx + (y - y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const ex = x1 + t * dx - x;
      const ey = y1 + t * dy - y;
      return ex * ex + ey * ey <= r * r;
    }, c);
}

function polygon(points: Array<[number, number]>, c: RGB): void {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  scan(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (x, y) => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i];
      const [xj, yj] = points[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
    return inside;
  }, c);
}

// Stroked arc; angles in degrees, 0 = east, growing clockwise (screen y down).
function arc(cx: number, cy: number, r: number, width: number,
  a0: number, a1: number, c: RGB): void {
  scan(cx - r - width, cy - r - width, cx + r + width, cy + r + width, (x, y) => {
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (Math.abs(d - r) > width / 2) return false;
    let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (ang < 0) ang += 360;
    let s = ((a0 % 360) + 360) % 360;
    let e = ((a1 % 360) + 360) % 360;
    if (s <= e) return ang >= s && ang <= e;
    return ang >= s || ang <= e;
  }, c);
}

function toeBeans(cx: number, cy: number, s: number): void {
  ellipse(cx, cy + 14 * s, 20 * s, 15 * s, PINK);
  circle(cx - 26 * s, cy - 12 * s, 10 * s, PINK);
  circle(cx, cy - 20 * s, 10 * s, PINK);
  circle(cx + 26 * s, cy - 12 * s, 10 * s, PINK);
}

function sweat(cx: number, cy: number, s: number): void {
  polygon([[cx, cy - 26 * s], [cx - 13 * s, cy + 8 * s], [cx + 13 * s, cy + 8 * s]], SKY);
  circle(cx, cy + 10 * s, 13 * s, SKY);
}

// ---- background: night wall, stars, moon, floor, rug ----
for (let y = 0; y < CH; y++) {
  const t = y / CH;
  const c: RGB = [
    Math.round(NAVY_TOP[0] + (NAVY_BOT[0] - NAVY_TOP[0]) * t),
    Math.round(NAVY_TOP[1] + (NAVY_BOT[1] - NAVY_TOP[1]) * t),
    Math.round(NAVY_TOP[2] + (NAVY_BOT[2] - NAVY_TOP[2]) * t),
  ];
  for (let x = 0; x < CW; x++) px(x, y, c);
}
// big round night window filling the upper frame behind both characters
circle(512, 392, 318, [44, 68, 112]);
arc(512, 392, 318, 22, 0, 360, [107, 74, 90]);
capsule(512, 96, 512, 688, 9, [107, 74, 90]);
capsule(226, 392, 798, 392, 9, [107, 74, 90]);
const stars: Array<[number, number, number]> = [
  [330, 180, 5], [470, 130, 4], [590, 210, 5], [400, 300, 4], [660, 320, 4],
  [300, 420, 4], [720, 180, 4], [540, 300, 4], [90, 110, 4], [950, 300, 5],
  [60, 380, 4], [900, 90, 4],
];
for (const [x, y, r] of stars) circle(x, y, r, [255, 240, 190]);
circle(688, 168, 46, [255, 238, 183]);
circle(714, 154, 40, [44, 68, 112]); // crescent shadow

rect(0, 782, W, H, FLOOR);
ellipse(560, 872, 470, 108, RUG);
ellipse(560, 862, 420, 88, [122, 82, 108]);

// ---- cat cushion ----
ellipse(705, 798, 325, 98, TEAL);
ellipse(705, 782, 300, 82, TEAL_LIGHT);

// ---- cat tail, curled up behind the body, outlined against the night ----
capsule(930, 720, 982, 600, 40, ORANGE_DARK);
capsule(982, 600, 966, 486, 38, ORANGE_DARK);
capsule(930, 720, 982, 600, 33, ORANGE);
capsule(982, 600, 966, 486, 31, ORANGE);
capsule(956, 548, 984, 536, 11, ORANGE_DARK);
capsule(960, 640, 988, 630, 11, ORANGE_DARK);

// ---- cat body, belly-up ----
ellipse(725, 665, 276, 170, ORANGE_DARK);
ellipse(725, 665, 268, 162, ORANGE);
ellipse(735, 695, 168, 102, BELLY);
// back stripes along the top edge
capsule(660, 522, 672, 566, 13, ORANGE_DARK);
capsule(735, 508, 745, 552, 13, ORANGE_DARK);
capsule(810, 522, 818, 564, 13, ORANGE_DARK);
capsule(878, 556, 880, 596, 13, ORANGE_DARK);

// hind paws kicked up on the right
capsule(845, 640, 878, 548, 40, ORANGE);
ellipse(884, 528, 52, 66, ORANGE);
toeBeans(884, 522, 1.05);
capsule(770, 620, 778, 532, 36, ORANGE);
ellipse(780, 512, 46, 58, ORANGE);
toeBeans(780, 506, 0.9);

// one front paw draped over the belly, utterly relaxed
capsule(700, 640, 756, 716, 34, ORANGE);
ellipse(764, 726, 46, 38, ORANGE);
toeBeans(764, 720, 0.85);

// ---- cat head, shifted right so the megaphone has room to shout ----
polygon([[492, 522], [522, 398], [586, 486]], ORANGE_DARK); // left ear
polygon([[626, 482], [696, 402], [712, 524]], ORANGE_DARK); // right ear
polygon([[500, 514], [526, 414], [578, 484]], ORANGE);
polygon([[634, 482], [692, 418], [704, 514]], ORANGE);
polygon([[518, 496], [532, 440], [562, 482]], PINK);
polygon([[650, 480], [684, 442], [690, 500]], PINK);
circle(582, 590, 137, ORANGE_DARK);
circle(582, 590, 130, ORANGE);
// forehead stripes
capsule(542, 472, 546, 512, 10, ORANGE_DARK);
capsule(582, 464, 582, 506, 10, ORANGE_DARK);
capsule(622, 472, 618, 512, 10, ORANGE_DARK);
// muzzle, nose, mouth
ellipse(582, 642, 74, 50, BELLY);
polygon([[566, 612], [598, 612], [582, 632]], PINK);
arc(564, 634, 18, 6, 15, 150, INK);
arc(600, 634, 18, 6, 30, 165, INK);
// eyes curved shut
arc(526, 556, 30, 9, 25, 155, INK);
arc(638, 556, 30, 9, 25, 155, INK);
// whiskers
capsule(512, 630, 440, 612, 4, CREAM);
capsule(514, 650, 442, 654, 4, CREAM);
capsule(652, 630, 732, 612, 4, CREAM);
capsule(650, 650, 728, 654, 4, CREAM);
// cheek blush
ellipse(496, 618, 24, 14, [248, 170, 130]);
ellipse(668, 618, 24, 14, [248, 170, 130]);

// ---- fallen cymbal on the floor: already tried that ----
ellipse(428, 862, 58, 15, GOLD);
circle(428, 850, 13, [214, 150, 40]);

// ---- alarm clock legs and shoes ----
capsule(168, 716, 150, 792, 17, RED_DARK);
capsule(308, 716, 330, 792, 17, RED_DARK);
ellipse(142, 800, 44, 20, INK);
ellipse(340, 800, 44, 20, INK);

// flailing left arm
capsule(112, 622, 44, 502, 20, RED_DARK);
circle(40, 492, 27, CREAM);

// bells, handle, hammer
arc(238, 486, 104, 13, 185, 355, GOLD);
capsule(168, 486, 146, 448, 14, GOLD);
capsule(308, 486, 332, 448, 14, GOLD);
ellipse(138, 432, 64, 44, GOLD);
ellipse(340, 432, 64, 44, GOLD);
ellipse(122, 418, 30, 16, [255, 214, 110]);
ellipse(324, 418, 30, 16, [255, 214, 110]);
circle(138, 478, 13, RED_DARK); // bell clappers
circle(340, 478, 13, RED_DARK);
capsule(238, 452, 238, 408, 10, INK);
circle(238, 398, 19, RED);
// bell motion arcs
arc(138, 432, 86, 9, 150, 250, SOUND);
arc(138, 432, 112, 9, 160, 240, SOUND);
arc(340, 432, 86, 9, 290, 30, SOUND);
arc(340, 432, 112, 9, 300, 20, SOUND);

// clock body and face
circle(238, 592, 150, RED);
circle(238, 592, 124, CREAM);
// tick marks only, never numerals
for (let i = 0; i < 12; i++) {
  const a = (i * 30 * Math.PI) / 180;
  capsule(
    238 + Math.cos(a) * 104, 592 + Math.sin(a) * 104,
    238 + Math.cos(a) * 117, 592 + Math.sin(a) * 117, 5, RED_DARK,
  );
}
// bulging eyes staring at the cat
ellipse(188, 548, 31, 40, [255, 255, 255]);
ellipse(268, 548, 31, 40, [255, 255, 255]);
circle(203, 554, 12, INK);
circle(283, 554, 12, INK);
circle(207, 549, 4, [255, 255, 255]);
circle(287, 549, 4, [255, 255, 255]);
// raised frantic brows
capsule(158, 496, 206, 482, 8, INK);
capsule(246, 482, 294, 494, 8, INK);
// shouting open mouth, two buck teeth at the top
ellipse(238, 656, 44, 54, [122, 31, 31]);
ellipse(238, 686, 30, 20, PINK);
rect(214, 606, 236, 634, [255, 255, 255]);
rect(240, 606, 262, 634, [255, 255, 255]);

// sweat flying off the effort
sweat(84, 356, 1.0);
sweat(404, 330, 0.85);
sweat(58, 640, 0.8);

// ---- megaphone aimed up at the cat's ear, big enough to read small ----
capsule(348, 690, 366, 754, 13, INK); // handle
polygon([[308, 632], [466, 452], [466, 668], [308, 692]], RED_DARK);
polygon([[314, 636], [462, 466], [462, 656], [314, 686]], RED);
polygon([[404, 526], [462, 466], [462, 656], [404, 612]], CREAM);
ellipse(464, 561, 26, 106, RED_DARK);
ellipse(464, 561, 15, 86, [122, 31, 31]);
circle(362, 722, 26, CREAM); // gripping hand

// sound waves bursting out, straight at the plugged ear
arc(472, 561, 72, 12, -52, 52, SOUND);
arc(472, 561, 110, 12, -46, 46, SOUND);

// ---- cat paw plugged over the ear facing the megaphone (drawn last) ----
capsule(524, 664, 496, 534, 34, ORANGE_DARK);
capsule(524, 664, 496, 534, 29, ORANGE);
ellipse(492, 506, 42, 52, ORANGE_DARK);
ellipse(492, 506, 37, 47, ORANGE);
toeBeans(492, 500, 0.85);

// ---- downsample supersampled buffer to 1024x1024 ----
const out = new Uint8Array(W * H * 3);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    for (let ch = 0; ch < 3; ch++) {
      let sum = 0;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          sum += buf[((y * SS + dy) * CW + x * SS + dx) * 3 + ch];
        }
      }
      out[(y * W + x) * 3 + ch] = Math.round(sum / (SS * SS));
    }
  }
}

// ---- minimal PNG encoder (CRC32 + zlib from Node stdlib) ----
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = crcTable[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, data.length);
  const body = new Uint8Array(4 + data.length);
  for (let i = 0; i < 4; i++) body[i] = type.charCodeAt(i);
  body.set(data, 4);
  const crc = new Uint8Array(4);
  new DataView(crc.buffer).setUint32(0, crc32(body));
  const all = new Uint8Array(4 + body.length + 4);
  all.set(len, 0);
  all.set(body, 4);
  all.set(crc, 4 + body.length);
  return all;
}
const ihdr = new Uint8Array(13);
{
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, W);
  v.setUint32(4, H);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
}
const raw = new Uint8Array(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 3)] = 0; // filter: none
  raw.set(out.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
}
const pngParts = [
  new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", new Uint8Array(0)),
];
const png = Buffer.concat(pngParts.map((p) => Buffer.from(p)));
if (png.length > 1048576) {
  throw new Error(`entry.png must be at most 1 MiB, got ${png.length}`);
}

function resolveOutputDir(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  if (fromEnv) return fromEnv;
  if (existsSync("/output")) {
    try {
      accessSync("/output", constants.W_OK);
      return "/output";
    } catch {
      // fall through to local output
    }
  }
  return join(process.cwd(), "output");
}

const outDir = resolveOutputDir();
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
console.log(`wrote ${W}x${H} entry.png (${png.length} bytes) to ${join(outDir, "entry.png")}`);
