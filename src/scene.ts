// Khung cảnh phòng KTX nhìn ngang ở Phase 2. Chỉ đọc GameState, không sửa.
import { drawBare, drawIcon, drawWreck, EMPTY, supplyOf } from "./icons.ts";
import { bake, calm, curve, INK, oval, Pen, RATIO, rect, shade } from "./sketch.ts";
import type { Pt } from "./sketch.ts";
import type { Content, GameState, Item, ResourceId, StatId, Survivor } from "./types.ts";
import { RESOURCES, STATS } from "./types.ts";

// Tâm phòng ở x = 360. Màn càng ngang càng thấy thêm hai tường bên, từ x = LEFT tới LEFT + WORLD.
const W = 720;
const H = 600;
const LEFT = -300;
const WORLD = 1320;
const SAFE = 880; // bề ngang luôn nhìn thấy: đủ ba người và ba đống đồ
const WALL = { l: -30, r: 750, floor: 398 }; // tường sau

/** Phần không gian đang hiện trên canvas. */
interface View { x: number; y: number; w: number; h: number }

const CANDLE: Pt = [306, 478];

// Ảnh nền tuỳ chọn: thả file vào public/assets/shelter-bg.png. Không có thì dùng nền vẽ tay.
const custom = new Image();
if (Object.keys(import.meta.glob("/public/assets/shelter-bg.png")).length) custom.src = `${import.meta.env.BASE_URL}assets/shelter-bg.png`;

let backdrop: HTMLCanvasElement | null = null;
let rattleUntil = 0; // performance.now() lúc cửa thôi rung
/** Rung cửa phòng khi có người gõ. */
export const rattleDoor = (): void => void (rattleUntil = performance.now() + 1100);

/** Tạo canvas tự vẽ lại cho tới khi bị gỡ khỏi trang. */
export function sceneView(c: Content, get: () => GameState): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.className = "scene";
  cv.setAttribute("role", "img");
  cv.setAttribute("aria-label", `Phòng KTX của ${c.balance.characters.map((x) => x.name).join(", ")}. Chỉ số từng người ghi trong sổ tay.`);
  const ctx = cv.getContext("2d")!;
  const still = calm();
  let drawn = -1;
  let mouse: Pt | null = null;
  cv.addEventListener("pointermove", (e) => (mouse = [e.offsetX / cv.clientWidth, e.offsetY / cv.clientHeight]));
  cv.addEventListener("pointerleave", () => (mouse = null));
  const loop = (now: number) => {
    if (drawn >= 0 && !cv.isConnected) return;
    // Hoạt hình 10 hình/giây cho giống phim vẽ tay, cũng đỡ tốn máy.
    const f = Math.floor(now / 100);
    if (f !== drawn) (drawn = f), fit(cv, ctx, (v) => paint(ctx, c, get(), still ? 0 : f / 10, v, mouse && [v.x + mouse[0] * v.w, v.y + mouse[1] * v.h]));
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return cv;
}

/** Canh canvas theo khung CSS hiện tại rồi vẽ. */
function fit(cv: HTMLCanvasElement, ctx: CanvasRenderingContext2D, draw: (v: View) => void): void {
  const w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return;
  const pw = Math.round(w * RATIO), ph = Math.round(h * RATIO);
  if (cv.width !== pw) cv.width = pw;
  if (cv.height !== ph) cv.height = ph;
  const k = Math.max(Math.min(w / SAFE, h / H), w / WORLD);
  const v = { x: W / 2 - w / k / 2, y: H - h / k, w: w / k, h: h / k };
  if (v.y < 0) v.y /= 2; // màn dọc: phòng nằm giữa
  ctx.setTransform(k * RATIO, 0, 0, k * RATIO, -v.x * k * RATIO, -v.y * k * RATIO);
  draw(v);
}

// ---------- Bố cục: ba chỗ ngồi so le, dùng lần lượt theo thứ tự nhân vật ----------

/** Bóng trên sàn: vệt mềm ngả ra xa ngọn nến, cộng một vệt đậm sát đáy để đồ không bị lơ lửng. (x, y) là giữa đáy. */
function floorShadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry = rx * 0.24): void {
  const dx = x - CANDLE[0], dy = (y - CANDLE[1]) * 2; // sàn bị nhìn xiên nên chiều sâu bẹt lại
  const far = Math.hypot(dx, dy) || 1;
  const ux = dx / far, uy = dy / far / 2;
  for (const [push, grow, a] of [[0.62, 1.12, 0.2], [0.32, 1.06, 0.24], [0.04, 0.98, 0.5]] as const) {
    ctx.fillStyle = `rgba(14,9,12,${a})`;
    ctx.beginPath();
    ctx.ellipse(x + ux * rx * push, y + uy * rx * push, rx * grow, ry * grow, 0, 0, 7);
    ctx.fill();
  }
}

interface Seat {
  x: number;
  y: number; // mặt sàn chỗ ngồi
  head: Pt; // tính từ (x, y)
  foot: [dx: number, dy: number, rx: number, ry: number]; // vùng chạm sàn, để đổ bóng
  draw: (a: Actor) => void;
}
interface Actor {
  p: Pen;
  shirt: string;
  skin: string;
  breathe: number;
  slump: number;
  laptop: boolean;
  lit: boolean; // laptop còn pin
  quilt: boolean;
  head: (x: number, y: number, tilt: number, scale: number) => void;
}
const SEATS: Seat[] = [
  { x: 206, y: 500, head: [14, -176], foot: [0, 3, 62, 13], draw: hunched },
  { x: 418, y: 562, head: [-12, -82], foot: [2, 12, 98, 15], draw: cocoon },
  { x: 690, y: 506, head: [4, -158], foot: [-42, 8, 98, 13], draw: leaning },
];
const DEPTH = [2, 0, 1]; // vẽ người ngồi xa trước

function paint(ctx: CanvasRenderingContext2D, c: Content, s: GameState, t: number, v: View, mouse: Pt | null): void {
  ctx.fillStyle = "#0b0b12";
  ctx.fillRect(v.x, v.y, v.w, v.h);
  if (custom.naturalWidth) {
    const k = Math.max(v.w / custom.naturalWidth, v.h / custom.naturalHeight);
    const w = custom.naturalWidth * k, h = custom.naturalHeight * k;
    ctx.drawImage(custom, v.x + (v.w - w) / 2, v.y + (v.h - h) / 2, w, h);
  } else {
    backdrop ??= bake(WORLD, H, -LEFT, 0, 77, drawRoom, 2);
    ctx.drawImage(backdrop, LEFT, 0, WORLD, H);
    snow(ctx, t);
    const p = new Pen(ctx, 2);
    if (t && performance.now() < rattleUntil) { // t = 0 là người chơi chọn giảm chuyển động
      ctx.save();
      ctx.translate(Math.random() * 5 - 2.5, Math.random() * 2 - 1);
      drawDoor(p);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(356, 104);
    ctx.rotate(0.07);
    p.text(`${s.day}`, 0, 10, 40);
    ctx.restore();
  }

  const people = s.survivors.map((x, i) => ({ x, i, seat: SEATS[i % 3]!, shift: Math.floor(i / 3) * 46 }));
  const up = (i: number) => s.survivors.some((x, j) => j % 3 === i && !x.collapsed && !x.away);
  const worn = new Set([...(up(0) ? ["laptop"] : []), ...(up(1) ? ["chan-bong"] : [])]); // đã nằm trên người ai đó
  const tools = placeTools(c, s, worn);
  drawTools(ctx, tools, t);
  drawEmpties(ctx, s, "back");
  wallShadows(ctx, people.filter((q) => !q.x.collapsed && !q.x.away).map((q) => q.seat), t);
  people.sort((a, b) => DEPTH.indexOf(a.i % 3) - DEPTH.indexOf(b.i % 3));
  for (const { x, seat, shift } of people) {
    const [dx, dy, rx, ry] = x.collapsed || x.away ? [0, 0, 42, 6] : seat.foot;
    floorShadow(ctx, seat.x + shift + dx, seat.y + dy, rx, ry);
  }
  for (const q of people) {
    ctx.save();
    ctx.translate(q.seat.x + q.shift, q.seat.y);
    drawPerson(ctx, c, s, q.x, q.i, q.seat, t);
    ctx.restore();
  }
  drawCandle(ctx, t);
  drawEmpties(ctx, s, "front");
  drawPiles(ctx, c, s);
  light(ctx, t, v);

  // Bong bóng nhu cầu và nhãn khi rê chuột nằm trên lớp tối để luôn đọc được.
  const p = new Pen(ctx, 31);
  for (const q of people) {
    if (q.x.collapsed || q.x.away) continue;
    const needs = STATS.filter((k) => q.x.stats[k] < c.balance.work.tiredBelow);
    const [hx, hy] = q.seat.head;
    needs.forEach((k, j) => bubble(p, c, k, q.seat.x + q.shift + hx + (j - (needs.length - 1) / 2) * 50, q.seat.y + hy - 88 + (j % 2) * 7 + Math.sin(t * 2 + j) * 2));
  }
  if (!mouse) return;
  const [mx, my] = mouse;
  const pile = RESOURCES.find((r) => PILES[r].spots.slice(0, s.resources[r]).some(([x, y]) => Math.hypot(x - mx, y - 6 - my) < 26));
  const tool = tools.findLast((q) => Math.hypot(q.x - mx, q.y - my) < 19 * q.scale);
  const who = people.findLast(({ seat, shift, x }) => Math.abs(seat.x + shift - mx) < 78 && my < seat.y + 14 && my > seat.y + (x.collapsed || x.away ? -84 : seat.head[1] - 56));
  if (pile) tag(p, `${supplyOf(c, pile)?.name ?? ""} ×${s.resources[pile]}`, mx, my - 30);
  else if (tool && !who) tag(p, tool.wreck ? `${tool.it.name} (hỏng)` : tool.it.name, mx, my - 30);
  else if (who) tag(p, c.balance.characters.find((ch) => ch.id === who.x.id)!.name + (who.x.collapsed ? "" : `${who.x.sick ? " (ốm)" : ""}${who.x.stress ? " (ngáo)" : ""}`), who.seat.x + who.shift, who.seat.y + 22); // dưới chân để không che mặt
}

function tag(p: Pen, text: string, x: number, y: number): void {
  const w = 12 + text.length * 5.2;
  p.shape([[x - w, y - 11], [x + w - 2, y - 13], [x + w, y + 11], [x - w + 3, y + 12]], { fill: "#e3d3a4", line: 1.8 });
  p.text(text, x, y, 21);
}

// ---------- Phòng ----------

function drawDoor(p: Pen): void {
  p.shape([[-14, 132], [86, 130], [87, 398], [-13, 398]], { fill: "#5b4a3a", line: 3.4 });
  for (const y of [148, 268]) p.shape(rect(2, y, 68, 100), { fill: "#665443", line: 2 });
  p.shape(oval(76, 272, 4.5), { fill: "#a08b4a", line: 2 });
}

function drawRoom(p: Pen): void {
  const c = p.ctx;
  const grad = (x0: number, y0: number, x1: number, y1: number, ...stops: string[]) => {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
    return g;
  };
  // Hộp phòng: tường sau, hai tường bên, sàn xi măng
  const { l, r, floor } = WALL;
  const run = 192; // chân tường bên chạy xiên từ góc phòng tới mép dưới
  const end = LEFT + WORLD;
  p.shape([[l, -4], [r, -4], [r, floor], [l, floor]], { fill: grad(0, 0, 0, 398, "#7f7e72", "#a19d8c", "#8a8576"), line: 0 });
  p.shape([[LEFT, -4], [l, -4], [l, floor], [l - run, H], [LEFT, H]], { fill: grad(LEFT, 0, l, 0, "#54544e", "#76746a"), line: 0 });
  p.shape([[r, -4], [end, -4], [end, H], [r + run, H], [r, floor]], { fill: grad(r, 0, end, 0, "#7b776a", "#57564f"), line: 0 });
  p.shape([[l, floor], [r, floor], [r + run, H + 4], [l - run, H + 4]], { fill: grad(0, 398, 0, H, "#5d564c", "#7b7060", "#5f574b"), line: 0 });
  p.line([[l, 0], [l, floor], [l - run, H]], 3);
  p.line([[r, 0], [r, floor], [r + run, H]], 3);
  p.line([[l, floor], [r, floor]], 3);
  // Vết ố loang mềm
  for (const [x, y, r, a] of [[150, 330, 90, 0.2], [470, 60, 120, 0.16], [600, 330, 80, 0.2], [330, 520, 150, 0.14], [90, 560, 110, 0.2], [-120, 300, 110, 0.2], [850, 250, 120, 0.2], [760, 540, 110, 0.16]] as const) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(52,42,28,${a})`);
    g.addColorStop(1, "rgba(52,42,28,0)");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Nứt, xước, đốm bẩn
  p.line([[470, 0], [462, 34], [476, 58], [466, 92], [472, 108]], 1.6);
  p.line([[476, 58], [492, 70]], 1.2);
  p.line([[118, 300], [130, 322], [124, 350]], 1.4);
  p.line([[-130, 90], [-116, 130], [-124, 160]], 1.4);
  p.line([[840, 180], [850, 220], [842, 246]], 1.4);
  for (let i = 0; i < 84; i++) {
    const x = p.rnd(LEFT, end), y = p.rnd(4, H - 4);
    p.line([[x, y], [x + p.rnd(-7, 7), y + p.rnd(-2, 6)]], 1, "rgba(29,21,18,.45)");
  }
  p.shape(curve([[402, 294], [430, 286], [448, 306], [436, 342], [408, 348], [394, 320]]), { fill: "#8d5a48", line: 2 });
  for (const y of [306, 322, 336]) p.line([[400, y], [442, y - 1]], 1.3);
  for (const [x, y] of [[414, 299], [430, 314], [412, 329]] as const) p.line([[x, y - 7], [x, y + 7]], 1.3);
  // Cửa sổ lệch, dán băng keo
  p.shape([[150, 44], [292, 40], [294, 190], [153, 194]], { fill: "#6d5a42", line: 3.6 });
  p.shape([[162, 55], [281, 52], [283, 179], [165, 183]], { fill: "#1b2747", line: 2.6 });
  p.shape(oval(252, 82, 13), { fill: "#c9c6ae", line: 1.4 });
  for (const [x, h] of [[166, 44], [190, 66], [214, 36], [236, 56], [260, 42]] as const) p.shape(rect(x, 180 - h, 22, h), { fill: "#111a33", line: 1 });
  // Bóng đèn chết, dây điện
  p.line(curve([[420, 0], [424, 40], [416, 74]], true), 2.6);
  p.shape(rect(410, 72, 12, 12), { fill: "#3a3632", line: 2.2 });
  p.shape(oval(416, 96, 11, 13), { fill: "#8f9088", line: 2.4 });
  p.line([[411, 98], [416, 91], [421, 98]], 1.3);
  // Lịch xé và giấy nhắc deadline
  p.shape([[330, 62], [388, 66], [384, 140], [325, 136]], { fill: "#cfc19a", line: 2.8 });
  p.shape([[330, 62], [388, 66], [387, 84], [329, 80]], { fill: "#8d3a32", line: 2.2 });
  p.text("NGÀY", 358, 74, 15, "#e3d3a4");
  p.shape([[560, 118], [628, 110], [634, 164], [566, 172]], { fill: "#b8a55c", line: 2.4 });
  p.text("DEADLINE", 597, 134, 15, "#7d1f18");
  p.line([[574, 152], [622, 146]], 1.8, "#7d1f18");
  p.shape([[538, 176], [590, 182], [584, 222], [534, 216]], { fill: "#a9b0a0", line: 2.2 });
  p.line([[544, 192], [578, 196]], 1.4);
  p.line([[543, 202], [568, 205]], 1.4);
  // Dây đèn Noel chùng, không có điện
  const wire = curve([[l, 22], [60, 34], [150, 20], [220, 30], [300, 14], [400, 30], [520, 12], [646, 34], [r, 18]], true);
  p.line(wire, 2, "#26332a");
  wire.filter((_, i) => i % 5 === 2).forEach(([x, y], i) => p.shape(oval(x, y + 8, 4.5, 6.5), { fill: ["#6b3530", "#6e6034", "#34534a"][i % 3]!, line: 1.6 }));
  // Cửa phòng chèn khăn chặn gió, chổi dựa tường
  drawDoor(p);
  p.shape(curve([[-22, 404], [-6, 390], [40, 394], [88, 389], [100, 402], [50, 411], [-4, 412]]), { fill: "#7f6a6a", line: 2.6 });
  p.shape([[-142, 494], [-103, 266], [-99, 268], [-130, 494]], { fill: "rgba(14,9,12,.34)", line: 0 }); // bóng trên tường, chụm vào chỗ cán chạm tường
  floorShadow(c, -118, 529, 25, 6);
  p.line([[-118, 494], [-100, 266]], 5.5, INK);
  p.line([[-118, 494], [-100, 266]], 2.6, "#94704a");
  p.shape([[-130, 484], [-107, 485], [-95, 529], [-141, 529]], { fill: "#a08b4a", line: 2.8 });
  p.line([[-131, 492], [-106, 493]], 2, "#7d1f18");
  for (const x of [-129, -118, -107]) p.line([[-118 + (x + 118) * 0.5, 497], [x, 525]], 1.4);
  // Cầu dao đã sập, quạt máy nằm im
  p.shape([[668, 104], [724, 106], [723, 184], [667, 181]], { fill: "#7d807c", line: 3 });
  p.shape(rect(684, 122, 24, 40), { fill: "#3a3a3a", line: 2 });
  p.shape(rect(689, 142, 14, 17), { fill: "#9c2f27", line: 1.8 });
  p.line(curve([[696, 104], [692, 60], [702, 24]], true), 2.6);
  // Quạt đứng trong góc, để cuốn sổ và nhãn ở góc màn hình không đè lên
  c.save();
  c.translate(766 - 846 * 0.8, 438 - 552 * 0.8);
  c.scale(0.8, 0.8);
  floorShadow(c, 846, 558, 42, 11);
  p.line([[846, 548], [846, 420]], 9, INK);
  p.line([[846, 548], [846, 420]], 5, "#7e8a8c");
  p.shape(oval(846, 552, 40, 11), { fill: "#5f6d70", line: 3 });
  p.shape(oval(846, 388, 42, 46), { fill: "#4b5456", line: 3.2 });
  for (const a of [0.3, 2.4, 4.5]) p.shape(oval(846 + Math.cos(a) * 17, 388 + Math.sin(a) * 19, 13, 14), { fill: "#7e9195", line: 1.8 });
  for (const k of [0.4, 0.72]) p.shape(oval(846, 388, 42 * k, 46 * k), { line: 1.2 });
  p.shape(oval(846, 388, 7), { fill: "#9aa5a2", line: 2 });
  c.restore();
  // Ba lô, đàn guitar tựa tường: bóng trên tường ngả ra xa nến, bóng sàn sát đáy
  const wallShade = "rgba(14,9,12,.26)";
  p.shape(curve([[80, 398], [76, 372], [92, 352], [90, 332], [98, 226], [110, 222], [112, 330], [128, 368], [132, 398]]), { fill: wallShade, line: 0 });
  p.shape(curve([[500, 398], [492, 366], [508, 340], [540, 332], [566, 344], [574, 398]]), { fill: wallShade, line: 0 });
  floorShadow(c, 122, 422, 27, 6);
  p.shape(curve([[104, 420], [92, 396], [100, 372], [112, 360], [108, 344], [122, 334], [136, 346], [132, 362], [146, 376], [150, 402], [136, 424]]), { fill: "#7a5230", line: 3 });
  p.shape(oval(122, 388, 10), { fill: "#2a1d18", line: 2 });
  p.line([[122, 340], [112, 246]], 8);
  p.line([[122, 340], [112, 248]], 3.4, "#94704a");
  p.shape([[104, 226], [118, 224], [118, 248], [107, 250]], { fill: "#5a3a22", line: 2.4 });
  p.line([[121, 400], [113, 246]], 0.9, "#d8cba4");
  floorShadow(c, 510, 440, 39, 8);
  c.save();
  c.translate(0, 16);
  p.shape(curve([[478, 420], [470, 380], [482, 346], [512, 338], [540, 350], [548, 386], [540, 422], [508, 428]]), { fill: "#4d5a46", line: 3.2 });
  p.shape(curve([[486, 414], [486, 388], [510, 382], [532, 390], [532, 416]]), { fill: "#5d6b53", line: 2.4 });
  p.line(curve([[498, 342], [510, 326], [524, 342]], true), 4);
  c.restore();
  // Thùng carton đổ, chỗ mì tràn ra
  c.save();
  c.translate(-60, 0);
  p.shape(curve([[-34, 520], [-30, 480], [40, 520], [98, 508], [92, 528], [22, 556], [-22, 546]]), { fill: "rgba(14,9,12,.5)", line: 0 });
  p.shape([[-22, 476], [58, 452], [92, 474], [88, 520], [20, 544], [-18, 530]], { fill: "#9a7748", line: 3.2 });
  p.shape([[58, 452], [92, 474], [88, 520], [52, 500]], { fill: "#3a2a1c", line: 2.6 });
  p.shape([[92, 474], [116, 462], [114, 500], [88, 520]], { fill: "#ad8855", line: 2.6 });
  p.line([[4, 492], [40, 480]], 1.6);
  c.restore();
  // Nệm mỏng xô lệch, gối
  p.shape(curve([[296, 566], [330, 540], [500, 534], [572, 552], [560, 592], [400, 603], [306, 595]]), { fill: "rgba(14,9,12,.42)", line: 0 });
  p.shape(curve([[300, 560], [330, 534], [500, 526], [560, 548], [548, 582], [400, 596], [312, 588]]), { fill: "#84795f", line: 3 });
  p.line(curve([[330, 578], [420, 570], [530, 572]], true), 1.4);
  // Giấy tờ, tô mì ăn dở, dép, sách
  const sheet = (x: number, y: number, k: number) => {
    p.shape([[x, y], [x + 30, y - 5 * k], [x + 38, y + 11], [x + 7, y + 16]], { fill: "#c9bf9f", line: 1.8 });
    p.line([[x + 9, y + 3], [x + 26, y + 1]], 1);
    p.line([[x + 11, y + 8], [x + 24, y + 6]], 1);
  };
  sheet(262, 414, 1);
  sheet(296, 422, -0.6);
  sheet(560, 430, 0.8);
  sheet(118, 556, -0.4);
  floorShadow(c, 375, 446, 17, 4);
  p.shape(curve([[352, 428], [396, 426], [388, 446], [362, 447]]), { fill: "#9c948a", line: 2.6 });
  p.shape(oval(374, 428, 22, 6), { fill: "#6d4a34", line: 2.4 });
  p.line([[378, 428], [408, 404]], 2.4);
  p.line([[384, 428], [412, 410]], 2.4);
  floorShadow(c, 793, 552, 17, 6);
  floorShadow(c, 807, 568, 17, 6);
  p.shape(oval(792, 548, 17, 7), { fill: "#4f5a66", line: 2.4 });
  p.shape(oval(806, 564, 17, 7), { fill: "#4f5a66", line: 2.4 });
}

function snow(ctx: CanvasRenderingContext2D, t: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(166, 57, 114, 121);
  ctx.clip();
  ctx.fillStyle = "#cfd6e2";
  for (let i = 0; i < 40; i++) {
    const x = 166 + ((((i * 53 - t * (26 + (i % 5) * 9)) % 114) + 114) % 114);
    const y = 57 + ((i * 37 + t * (44 + (i % 7) * 8)) % 121);
    ctx.beginPath(); ctx.arc(x, y, 0.9 + (i % 3) * 0.6, 0, 7); ctx.fill();
  }
  ctx.restore();
  const p = new Pen(ctx, 8);
  p.line([[222, 54], [224, 181]], 5.5, "#6d5a42");
  p.line([[163, 118], [282, 115]], 5.5, "#6d5a42");
  p.shape(curve([[142, 190], [180, 183], [240, 186], [302, 182], [306, 194], [220, 199], [146, 203]]), { fill: "#c4c6c2", line: 2.6 });
  p.shape([[236, 132], [276, 160], [271, 168], [230, 141]], { fill: "rgba(200,184,134,.8)", line: 1.2 });
}

// ---------- Đồ gom được: đống lộn xộn trên sàn ----------

type Spot = [x: number, y: number, turn: number];
const PILES: Record<ResourceId, { spots: Spot[] }> = {
  food: { spots: [[32, 512, 1.3], [-2, 546, -0.5], [58, 538, 0.35], [24, 556, 1.75], [-26, 572, 0.2], [56, 574, -1.2], [6, 582, 0.75], [84, 566, 0.1], [-40, 552, -1.4], [38, 588, 1.5]] },
  water: { spots: [[692, 560, 0.05], [654, 566, -0.08], [674, 576, 0.1], [616, 580, 1.5], [704, 580, -0.05], [642, 586, 0.12], [580, 586, -1.45], [626, 562, 0.06], [672, 552, -0.12], [604, 568, 0.2]] },
  power: { spots: [[212, 568, 1.2], [252, 578, -0.4], [186, 584, 0.5], [232, 590, 1.8], [276, 588, 0.15], [204, 594, -1.1], [262, 560, 0.9], [170, 566, -0.2]] },
};

const baked = new Map<string, HTMLCanvasElement>();
/** Vẽ một món không viền giấy, xoay và phóng tuỳ ý. key để dùng lại hình đã vẽ. foot: từ tâm hình xuống mặt sàn, 0 = treo tường. */
function prop(ctx: CanvasRenderingContext2D, key: string, art: (p: Pen) => void, x: number, y: number, turn: number, scale: number, foot = 16): void {
  const img = baked.get(key) ?? bake(104, 104, 52, 52, 11, (p) => (p.ctx.scale(2, 2), art(p)));
  baked.set(key, img);
  ctx.save();
  ctx.translate(x, y);
  if (foot) {
    ctx.translate(-x, -y);
    floorShadow(ctx, x, y + foot * scale, 15 * scale, 5 * scale);
    ctx.translate(x, y);
  } else {
    // Bóng lên tường của đồ treo. shadowOffset tính bằng pixel thật nên phải nhân tỉ lệ canvas.
    const k = ctx.getTransform().a;
    ctx.shadowColor = "rgba(14,9,12,.5)";
    ctx.shadowBlur = 5 * k;
    ctx.shadowOffsetX = Math.max(-1, Math.min(1, (x - CANDLE[0]) / 200)) * 11 * k;
    ctx.shadowOffsetY = -7 * k; // nến ở dưới thấp nên bóng hắt lên
  }
  ctx.rotate(turn);
  ctx.scale(scale, scale);
  ctx.drawImage(img, -26, -26, 52, 52);
  ctx.restore();
}

function drawPiles(ctx: CanvasRenderingContext2D, c: Content, s: GameState): void {
  for (const r of RESOURCES) {
    const it = supplyOf(c, r);
    if (!it) continue;
    const spots = PILES[r].spots.slice(0, s.resources[r]).sort((a, b) => a[1] - b[1]);
    for (const [x, y, turn] of spots) prop(ctx, it.id, (p) => drawBare(p, it), x, y - 6, turn, r === "water" ? 1.35 : 1.15);
  }
}

/** Chỗ nằm của vỏ rỗng, xen giữa các đống đồ. back: khuất sau người, front: phía trước. */
const EMPTIES: Record<ResourceId, [...Spot, "back" | "front"][]> = {
  food: [[92, 588, 0.3, "front"], [-66, 580, -0.4, "front"], [256, 446, 0.5, "back"], [118, 592, 2.6, "front"], [-60, 536, 1.1, "front"], [288, 540, -0.3, "front"]],
  water: [[560, 566, 0.25, "front"], [736, 572, -0.35, "front"], [596, 474, 2.8, "back"], [520, 590, 0.1, "front"], [764, 588, 0.5, "front"]],
  power: [[300, 566, 0.2, "front"], [150, 590, -0.5, "front"], [336, 588, 0.4, "front"], [226, 548, -0.15, "front"]],
};

function drawEmpties(ctx: CanvasRenderingContext2D, s: GameState, layer: "back" | "front"): void {
  for (const r of RESOURCES)
    EMPTIES[r].slice(0, s.used[r]).forEach(([x, y, turn, at], i) => at === layer && prop(ctx, `${r}/${i % 2}`, EMPTY[r][i % 2]!, x, y - 6, turn, r === "water" ? 1.3 : 1.05, 7));
}

interface Placed { it: Item; wreck: boolean; x: number; y: number; turn: number; scale: number; wall: boolean }
type Place = [x: number, y: number, turn: number, scale: number, wall?: boolean];
/** Chỗ riêng của từng món. Món không có ở đây nằm lần lượt vào LOOSE. */
const PLACES: Record<string, Place> = {
  "ao-mua": [446, 222, 0.08, 2.3, true],
  "loa-keo-keo": [592, 392, 0.03, 1.9],
  "mu-noel": [356, 206, -0.12, 1.5, true],
  "bua-qua-mon": [640, 228, 0.09, 1.4, true],
  "gau-bong": [100, 466, -0.12, 1.6],
  "noi-lau-mini": [124, 530, 0, 1.3],
  "bo-bai-uno": [528, 462, 0.2, 1.2],
  "cuon-bang-keo": [574, 450, -0.1, 1.05],
  "thuoc-cam": [500, 474, -0.08, 1.15],
  "ca-phe-goi": [474, 446, 0.06, 1.25],
};
const DEAD_LAPTOP: Place = [34, 434, -0.05, 1.7]; // có máy mới thì máy hỏng vẫn nằm đó
const LOOSE: Spot[] = [[326, 396, -0.2], [430, 404, 0.25], [570, 410, -0.1], [180, 420, 0.2]];

/** Đồ tool đang có mà không ai mặc hay ôm, kèm chỗ đặt trong phòng. */
function placeTools(c: Content, s: GameState, worn: Set<string>): Placed[] {
  let next = 0;
  const put = (it: Item, [x, y, turn, scale, wall]: Place, wreck = false): Placed => ({ it, wreck, x, y, turn, scale, wall: wall === true });
  const wrecks = s.wrecks.filter((id) => id === "laptop" || !s.items.includes(id)).flatMap((id) => {
    const it = c.items.find((x) => x.id === id)!;
    const spot = id === "laptop" ? DEAD_LAPTOP : PLACES[id];
    return spot ? [put(it, spot, true)] : [];
  });
  const tools = s.items.filter((id) => !worn.has(id)).flatMap((id) => {
    const it = c.items.find((x) => x.id === id)!;
    const own = PLACES[id];
    if (own) return [put(it, own)];
    const spot = LOOSE[next++];
    return spot ? [put(it, [...spot, 1.4])] : [];
  });
  return [...wrecks, ...tools];
}

/** Khói mỏng bốc từ khe tản nhiệt. */
function smoke(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  const p = new Pen(ctx, 90 + (Math.floor(t * 3) % 3));
  for (const k of [0, 1, 2]) {
    const f = (t * 0.22 + k / 3) % 1;
    const at = (u: number): Pt => [x + k * 5 - 5 + Math.sin(u * 5 + t * 1.3 + k * 2) * (3 + u * 8), y - 14 - (f * 40 + u * 26)];
    p.line(curve([at(0), at(0.35), at(0.7), at(1)], true), 3.4 * (1 - f) + 0.8, `rgba(206,204,198,${0.62 * (1 - f)})`);
  }
}

/** Đinh mũ to và vòng dây treo. Áo mưa nặng nên có cả thanh gỗ với móc sắt. */
function drawHook(p: Pen, q: Placed): void {
  const x = q.x + Math.sin(q.turn) * 18 * q.scale, top = q.y - 18 * q.scale;
  if (q.scale > 2) {
    p.shape(rect(x - 34, top - 25, 68, 14), { fill: "#8a5f38", line: 2.8 });
    for (const k of [-26, 26]) p.shape(oval(x + k, top - 18, 2), { fill: "#d8cba4", line: 1.2 });
    p.line(curve([[x, top - 18], [x, top - 3], [x + 5, top + 3], [x + 10, top - 3]], true), 6);
    p.line(curve([[x, top - 18], [x, top - 3], [x + 5, top + 3], [x + 10, top - 3]], true), 2.6, "#c3cbcb");
    p.line(curve([[x - 7, top + 5], [x + 2, top - 3], [x + 9, top + 5]], true), 2.6, "#dfa51f");
    return;
  }
  p.line([[x - 6, top + 5], [x, top - 6], [x + 6, top + 5]], 2);
  p.shape(oval(x, top - 7, 3.6), { fill: "#c3cbcb", line: 2 });
}

function drawTools(ctx: CanvasRenderingContext2D, tools: Placed[], t: number): void {
  for (const q of [...tools].sort((a, b) => a.y - b.y)) {
    prop(ctx, `${q.it.id}/${q.wreck}`, (p) => (q.wreck ? drawWreck : drawBare)(p, q.it), q.x, q.y, q.turn, q.scale, q.wall ? 0 : 16);
    if (q.wreck && q.it.id === "laptop") smoke(ctx, q.x + 14, q.y, t);
    if (q.wall) drawHook(new Pen(ctx, 4), q);
  }
}

// ---------- Người ----------

type Mood = "ok" | "meh" | "bad";

function drawPerson(ctx: CanvasRenderingContext2D, c: Content, s: GameState, x: Survivor, i: number, seat: Seat, t: number): void {
  const p = new Pen(ctx, 200 + i * 31 + (Math.floor(t * 2.5) % 2));
  const shirt = mute(c.balance.characters.find((ch) => ch.id === x.id)!.color);
  if (x.collapsed) {
    // Chỗ trống, chăn bỏ lại và mảnh giấy
    p.shape(curve([[-58, 6], [-40, -22], [0, -14], [34, -26], [60, 4], [10, 14]]), { fill: "#6f6a60", line: 3 });
    p.line(curve([[-34, -8], [0, -2], [34, -10]], true), 1.6);
    p.shape([[-44, -76], [40, -82], [45, -36], [-40, -30]], { fill: "#d6c593", line: 2.6 });
    p.text("đang ở", 0, -66, 19);
    p.text("trạm y tế", 1, -46, 20, "#9c1c14");
    return;
  }
  if (x.away) {
    // Chỗ ngồi trống, chỉ có mảnh giấy dặn lại
    p.shape([[-42, -44], [38, -50], [43, -4], [-38, 2]], { fill: "#d6c593", line: 2.6 });
    p.text("ra ngoài", 0, -34, 20);
    p.text("kiếm đồ", 1, -15, 20);
    return;
  }
  const low = c.balance.work.tiredBelow;
  const { satiety, hydration, warmth } = x.stats;
  const need = { cold: warmth < low, hungry: satiety < low, thirsty: hydration < low, sick: x.sick !== null, dazed: x.stress !== null };
  const worst = Math.min(satiety, hydration, warmth);
  const mood: Mood = need.sick || worst < low ? "bad" : need.dazed || worst < c.balance.statMax / 2 ? "meh" : "ok";
  const skin = need.sick ? "#e0a48c" : need.cold ? "#aab6c2" : need.hungry ? "#cfc09c" : "#e2bd95";
  if (need.cold) ctx.translate(Math.sin(t * 37 + i) * 2, 0);
  seat.draw({
    p, shirt, skin,
    breathe: Math.sin(t * 1.7 + i) * 1.6,
    slump: mood === "bad" ? 12 : mood === "meh" ? 5 : 0,
    laptop: s.items.includes("laptop"),
    lit: s.resources.power > 0,
    quilt: s.items.includes("chan-bong"),
    head: (hx, hy, tilt, scale) => {
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(tilt + Math.sin(t * 0.9 + i * 2) * 0.02);
      ctx.scale(scale, scale);
      const dim = shade(skin, 0.82);
      for (const k of [-1, 1]) p.shape(oval(k * 37, 5, 8, 11), { fill: dim, line: 3 });
      const jaw = need.hungry ? 22 : 29;
      p.shape(curve([[-33, -26], [0, -40], [33, -26], [37, 4], [jaw, 30], [0, 43], [-jaw, 30], [-37, 4]]), { fill: skin, line: 3.8 });
      hair(p, i);
      face(p, i, mood, need, t, dim);
      if (need.sick) towel(p, t);
      ctx.restore();
    },
  });
  if (need.cold) {
    const f = (t * 0.7 + i * 0.3) % 1;
    ctx.globalAlpha = 0.6 * (1 - f);
    p.shape(oval(seat.head[0] + 30 + f * 28, seat.head[1] + 26 - f * 8, 7 + f * 10, 5 + f * 6), { fill: "#dfe4ea", line: 1.2 });
    ctx.globalAlpha = 1;
  }
}

/** Đang ốm: má đỏ bừng, khăn lạnh gấp trên trán, giọt nước chảy xuống. */
function towel(p: Pen, t: number): void {
  for (const k of [-1, 1]) p.shape(oval(k * 24, 15, 8, 5), { fill: "#c9503f", line: 0 });
  p.shape(curve([[-37, -33], [0, -42], [37, -33], [39, -14], [0, -21], [-39, -13]]), { fill: "#a9cfe0", line: 3.2 });
  p.line(curve([[-35, -24], [0, -32], [36, -24]], true), 1.8, "#5f8fa8");
  const f = (t * 0.6) % 1;
  p.shape(oval(34, -8 + f * 26, 3, 4.5), { fill: "#a9cfe0", line: 1.4 });
}

/** Kéo màu áo về tông xám bẩn của căn phòng. */
function mute(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255];
  const grey = (ch[0]! + ch[1]! + ch[2]!) / 3;
  return `#${ch.map((v) => Math.round((v * 0.58 + grey * 0.42) * 0.86).toString(16).padStart(2, "0")).join("")}`;
}

/** Gù lưng trên thùng gỗ, ôm laptop (chưa có laptop thì ôm ba lô), khăn khoác vai. */
function hunched({ p, shirt, skin, breathe, slump, laptop, lit, head }: Actor): void {
  p.shape([[-52, -64], [48, -68], [52, -2], [-48, 2]], { fill: "#80603c", line: 3.4 });
  for (const y of [-44, -23]) p.line([[-50, y], [50, y - 3]], 2);
  p.hatch(20, -64, 30, 62, 8);
  for (const k of [-1, 1]) {
    p.limb([[k * 16, -66], [k * 38, -72], [k * 40, -36], [k * 32, 2]], 23, "#3f4a5c");
    p.shape(curve([[k * 32 - 14, 2], [k * 32 - 8, -9], [k * 32 + 10, -9], [k * 32 + k * 8 + 12, 6], [k * 32, 11]]), { fill: "#5b4433", line: 2.8 });
  }
  const y = breathe + slump * 0.5;
  p.shape(curve([[-40, -62], [-52, -108 + y], [-38, -152 + y], [2, -166 + y], [42, -148 + y], [52, -104 + y], [40, -62]]), { fill: shirt, line: 3.6 });
  p.shape(curve([[-60, -66], [-64, -118 + y], [-42, -160 + y], [0, -174 + y], [44, -158 + y], [64, -114 + y], [58, -70], [42, -84], [38, -122 + y], [2, -140 + y], [-36, -124 + y], [-44, -82]]), { fill: "#66705c", line: 3.4 });
  for (const k of [-1, 1]) for (const d of [0, 9]) p.line([[k * (54 - d), -72 - d], [k * (57 - d), -61 - d]], 1.8);
  if (laptop) {
    p.shape([[-42, -66], [42, -69], [48, -56], [-46, -52]], { fill: "#4c5057", line: 2.8 });
    p.shape([[-37, -112], [37, -115], [42, -67], [-41, -64]], { fill: "#6a7078", line: 3.2 });
    p.shape(oval(1, -90, 6), { fill: lit ? "#c9e6ea" : "#4c5057", line: 1.8 });
    p.shape([[16, -106], [30, -107], [31, -97], [17, -96]], { fill: "#a08b4a", line: 1.4 });
  } else p.shape(curve([[-32, -62], [-36, -96], [-14, -116], [18, -116], [36, -94], [32, -60]]), { fill: "#4a5648", line: 3 });
  for (const k of [-1, 1]) {
    p.limb([[k * 48, -128 + y], [k * 64, -92], [k * 34, -74]], 17, shade(shirt, 0.86));
    p.shape(oval(k * 31, -75, 9.5, 8), { fill: skin, line: 2.6 });
  }
  head(14, -176 + breathe + slump, 0.1, 0.92);
  if (laptop && lit) {
    // Ánh màn hình hắt lên mặt
    const c = p.ctx;
    const g = c.createRadialGradient(4, -122, 4, 4, -140, 74);
    g.addColorStop(0, "rgba(150,215,225,.38)");
    g.addColorStop(1, "rgba(150,215,225,0)");
    c.fillStyle = g;
    c.fillRect(-72, -216, 152, 150);
  }
}

/** Cuộn tròn dưới sàn, chỉ thò mặt. Có chăn bông thì là chăn vá dày, không thì tấm ga mỏng. */
function cocoon({ p, skin, breathe, slump, quilt, head }: Actor): void {
  const color = quilt ? "#8d4a3e" : "#7d8790";
  const fat = quilt ? 1.12 : 1;
  const y = breathe + slump * 0.6;
  p.shape(curve([[-84 * fat, 8], [-88 * fat, -44], [-62 * fat, -108 + y], [-14, -142 * fat + y], [34 * fat, -112 + y], [80 * fat, -50], [92 * fat, 6], [0, 20]]), { fill: shade(color, 0.72), line: 3.8 });
  head(-12, -82 + y, -0.13, 0.86);
  p.shape(oval(80, 14, 15, 9), { fill: "#a39a86", line: 2.8 });
  const front: Pt[] = [[-86 * fat, 8], [-90 * fat, -42], [-64, -66 + y], [-38, -46 + y], [-10, -40 + y], [22, -50 + y], [42, -78 + y], [82 * fat, -48], [94 * fat, 4], [40, 20], [-40, 21]];
  p.shape(curve(front), { fill: color, line: 3.8 });
  if (quilt) {
    for (const [px, py, fill] of [[-66, -30, "#a98a4c"], [-20, -22, "#5f6f68"], [28, -34, "#b0a183"], [58, -12, "#a98a4c"], [6, 4, "#8f6a58"], [-46, 2, "#b0a183"]] as const) {
      p.shape([[px - 13, py - 11], [px + 12, py - 13], [px + 14, py + 9], [px - 12, py + 11]], { fill, line: 1.8 });
    }
  } else {
    p.line(curve([[-60, -48], [-52, -18], [-64, 8]], true), 1.8);
    p.line(curve([[-8, -32], [4, -8], [-6, 14]], true), 1.8);
    p.line(curve([[46, -62], [40, -26], [58, 8]], true), 1.8);
  }
  for (const k of [-30, 4]) for (const f of [0, 7, 14]) p.shape(oval(k + f, -40 + y - (f === 7 ? 2 : 0), 4.5, 7), { fill: skin, line: 2 });
}

/** Tựa góc tường, một chân duỗi một chân co, chăn sọc vắt ngang đùi. */
function leaning({ p, shirt, skin, breathe, slump, head }: Actor): void {
  const c = p.ctx;
  p.limb([[16, -12], [-52, -20], [-116, 0]], 24, "#4a4338");
  p.shape(curve([[-112, 12], [-134, 10], [-142, -16], [-130, -28], [-118, -12]]), { fill: "#6d6a62", line: 2.8 });
  c.save();
  c.rotate(0.1);
  const y = breathe;
  p.limb([[40, -98 + y], [62, -56], [48, -10]], 17, shade(shirt, 0.8));
  p.shape(curve([[-24, 2], [-34, -56], [-26, -108 + y], [6, -122 + y], [40, -108 + y], [46, -52], [40, 2]]), { fill: shirt, line: 3.6 });
  p.line(curve([[6, -118 + y], [4, -60], [8, -2]], true), 2);
  p.hatch(20, -96, 22, 92, 8);
  c.restore();
  p.shape(oval(46, -4, 10, 7), { fill: skin, line: 2.6 });
  p.limb([[10, -14], [-34, -78], [-56, 2]], 24, "#565041");
  p.shape(curve([[-44, 10], [-74, 12], [-82, 2], [-66, -8], [-48, -8]]), { fill: "#6d6a62", line: 2.8 });
  p.shape(curve([[36, 8], [32, -30], [-4, -50], [-34, -62], [-52, -34], [-88, -30], [-96, 6], [-30, 16]]), { fill: "#a39670", line: 3.4 });
  for (const [a, b] of [[[20, -36], [14, 10]], [[-10, -50], [-16, 13]], [[-40, -50], [-50, 12]], [[-70, -30], [-78, 8]]] as [Pt, Pt][]) p.line([a, b], 4, "#6f4b3c");
  p.line(curve([[34, -10], [-30, -24], [-92, -10]], true), 3, "#6f4b3c");
  p.limb([[-8, -98 + y], [-40, -74], [-28, -60]], 16, shade(shirt, 0.88));
  p.shape(oval(-30, -62, 9, 8), { fill: skin, line: 2.6 });
  head(12 + slump * 0.5, -152 + y + slump, 0.17, 0.92);
}

function hair(p: Pen, i: number): void {
  if (i % 3 === 0) {
    p.shape(curve([[-38, -20], [-32, -50], [0, -72], [36, -62], [56, -34], [40, -36], [38, -20]]), { fill: "#8f3530", line: 3.6 });
    p.shape(curve([[-42, -28], [0, -36], [42, -29], [42, -15], [0, -21], [-41, -13]]), { fill: "#d5ccb6", line: 3 });
    p.shape(oval(57, -28, 9), { fill: "#d5ccb6", line: 2.8 });
  } else if (i % 3 === 1) {
    p.shape(curve([[-39, 0], [-43, -28], [-24, -50], [8, -54], [36, -42], [43, -16], [38, 2], [31, -14], [10, -21], [-12, -13], [-31, -16]]), { fill: "#292327", line: 3.4 });
    p.line(curve([[2, -52], [8, -66], [18, -64]], true), 3);
  } else {
    p.shape([[-40, -2], [-46, -26], [-32, -34], [-36, -50], [-14, -45], [-6, -62], [10, -46], [30, -56], [30, -38], [47, -30], [39, -2], [30, -20], [12, -26], [-10, -20], [-30, -24]], { fill: "#5a3d2a", line: 3.4 });
    p.shape(curve([[-34, 32], [0, 42], [34, 31], [38, 46], [0, 58], [-38, 48]]), { fill: "#a88a45", line: 3 });
    p.shape(curve([[-20, 48], [-6, 50], [-8, 84], [-24, 82]]), { fill: "#a88a45", line: 2.8 });
  }
}

function face(p: Pen, i: number, mood: Mood, n: { cold: boolean; hungry: boolean; thirsty: boolean; sick: boolean; dazed: boolean }, t: number, dim: string): void {
  const blink = (t + i * 1.3) % 3.7 > 3.55;
  const look = [0.5, 1.8, -2][i % 3]!; // mỗi đứa nhìn một hướng
  for (const k of [-1, 1]) {
    const ex = k * 14;
    if (n.dazed) p.shape(curve([[ex - 11, 3], [ex, 7], [ex + 11, 3], [ex + 9, 15], [ex, 19], [ex - 9, 15]]), { fill: "#6b4f63", line: 0 }); // quầng thâm
    if (n.dazed && !blink) { // mắt mở trừng, con ngươi bé xíu nhìn vào khoảng không
      p.shape(oval(ex, 0, 9, 9), { fill: "#ece6d6", line: 2.4 });
      p.shape(oval(ex + k * 1.5, -1, 1.5, 1.7), { fill: INK, line: 0.6 });
      p.line(curve([[ex - 9, -13 - k * 3], [ex, -15], [ex + 9, -13 + k * 3]], true), 3);
      continue;
    }
    if (blink) p.line([[ex - 7, 1], [ex + 7, 1]], 2.6);
    else {
      p.shape(oval(ex, 0, 8, mood === "bad" ? 7 : 8.5), { fill: "#ece6d6", line: 2.2 });
      p.shape(oval(ex + look, mood === "bad" ? 2.5 : 1, 2.2, 2.6), { fill: INK, line: 0.6 });
      if (mood !== "ok") {
        const lid = mood === "bad" ? 0 : -4;
        p.shape([[ex - 9, -10], [ex + 9, -10], [ex + 9, lid], [ex - 9, lid]], { fill: dim, line: 0 });
        p.line([[ex - 9, lid], [ex + 9, lid]], 2.4);
      }
    }
    p.line(curve([[ex - 7, 11], [ex, 13], [ex + 7, 11]], true), mood === "bad" ? 2 : 1.2, mood === "bad" ? "#5f4a55" : "rgba(29,21,18,.6)");
    if (mood === "ok") p.line(curve([[ex - 8, -14], [ex, -17], [ex + 8, -14]], true), 3);
    else p.line([[ex - k * 8, mood === "bad" ? -19 : -16], [ex + k * 8, mood === "bad" ? -9 : -13]], 3.2);
    if (n.hungry) p.line([[k * 27, 12], [k * 20, 23]], 2);
    if (n.cold) p.shape(oval(k * 24, 14, 6, 3.6), { fill: "#7d92ad", line: 0 });
  }
  p.line(curve([[-1, 3], [5, 12], [-2, 14]], true), 2.4);
  if (i % 3 === 1) {
    for (const k of [-1, 1]) p.shape(oval(k * 14, 1, 12, 11), { line: 2.8 });
    p.line([[-3, 0], [3, 0]], 2.6);
  }
  if (n.cold) {
    p.shape(rect(-12, 21, 24, 9), { fill: "#ece6d6", line: 2.4 });
    p.line([[-12, 26], [-8, 23], [-4, 28], [0, 23], [4, 28], [8, 23], [12, 26]], 1.8);
  } else if (n.dazed) p.line([[-9, 27], [-4, 25], [1, 28], [6, 25], [10, 27]], 2.6);
  else if (n.thirsty) {
    p.shape(oval(0, 24, 10, 7), { fill: "#4d211e", line: 2.6 });
    p.shape(curve([[-6, 25], [6, 25], [5, 36], [-5, 36]]), { fill: "#b8696a", line: 2 });
  } else if (n.hungry) p.shape(oval(0, 25, 7, 6), { fill: "#4d211e", line: 2.6 });
  else if (mood === "meh") p.line([[-10, 26], [-3, 24], [4, 26], [10, 24]], 2.8);
  else p.line(curve([[-11, 22], [0, 28], [11, 21]], true), 2.8);
}

function bubble(p: Pen, c: Content, k: StatId, x: number, y: number): void {
  p.shape(oval(x, y, 24, 21), { fill: "#e9e0c6", line: 2.6 });
  p.shape(oval(x + 3, y + 28, 5, 4), { fill: "#e9e0c6", line: 2 });
  const it = k === "warmth" ? undefined : supplyOf(c, k === "satiety" ? "food" : "water");
  if (it) return drawIcon(p.ctx, it, x, y, 38);
  for (let a = 0; a < 3; a++) {
    const u = Math.cos((a * Math.PI) / 3) * 13, v = Math.sin((a * Math.PI) / 3) * 13;
    p.line([[x - u, y - v], [x + u, y + v]], 3, "#3f6f94");
  }
}

// ---------- Ánh nến ----------

const flicker = (t: number) => Math.sin(t * 7.3) * 0.5 + Math.sin(t * 13.1 + 1) * 0.3 + Math.sin(t * 2.9) * 0.4;

/** Bóng người đổ lên tường, to ra và lay theo ngọn nến. */
function wallShadows(ctx: CanvasRenderingContext2D, seats: Seat[], t: number): void {
  ctx.save();
  // Cắt theo ba mặt tường để bóng gãy sang tường bên chứ không tràn xuống sàn
  ctx.beginPath();
  for (const [x, y] of [[LEFT, 0], [LEFT + WORLD, 0], [LEFT + WORLD, H], [WALL.r + 192, H], [WALL.r, WALL.floor], [WALL.l, WALL.floor], [WALL.l - 192, H], [LEFT, H]] as const) ctx.lineTo(x, y);
  ctx.clip();
  const blob = (x: number, y: number, rx: number, ry: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0.45, 0, 0, 1);
    g.addColorStop(0, "rgba(18,14,22,.34)");
    g.addColorStop(1, "rgba(18,14,22,0)");
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };
  for (const s of seats) {
    const hx = s.x + s.head[0], hy = s.y + s.head[1];
    // Tia sáng từ nến qua đầu rồi tới tường: bóng lệch ra xa nến và cao hơn đầu
    const x = hx + (hx - CANDLE[0]) * 0.3 + flicker(t) * 3;
    const y = hy + (hy - CANDLE[1]) * 0.26 + flicker(t + 1) * 2;
    blob(x, y, 74, 84);
    blob((x + s.x) / 2 + (hx - CANDLE[0]) * 0.12, y + 150, 122, 150);
  }
  ctx.restore();
}

function drawCandle(ctx: CanvasRenderingContext2D, t: number): void {
  const [x, y] = CANDLE;
  const p = new Pen(ctx, 60 + (Math.floor(t * 5) % 3));
  // Chồng sách ở ngay dưới nến nên bóng đọng đều quanh đáy
  ctx.fillStyle = "rgba(14,9,12,.55)";
  ctx.beginPath(); ctx.ellipse(x, y + 57, 40, 8, 0, 0, 7); ctx.fill();
  p.shape([[x - 32, y + 44], [x + 30, y + 41], [x + 32, y + 54], [x - 30, y + 58]], { fill: "#5c6b6a", line: 2.8 });
  p.shape([[x - 26, y + 31], [x + 33, y + 33], [x + 31, y + 43], [x - 27, y + 45]], { fill: "#7d4038", line: 2.8 });
  p.shape(oval(x, y + 30, 19, 6), { fill: "#8d7340", line: 2.6 });
  p.shape(curve([[x - 9, y + 28], [x - 9, y + 2], [x - 4, y - 3], [x + 6, y - 1], [x + 10, y + 6], [x + 9, y + 28]]), { fill: "#e6d9b4", line: 2.6 });
  p.line(curve([[x + 6, y + 2], [x + 8, y + 12], [x + 6, y + 17]], true), 2, "#b9aa80");
  p.line([[x, y - 2], [x + 1, y - 9]], 2);
  const sway = flicker(t) * 3;
  const h = 27 + flicker(t + 2) * 4;
  p.shape(curve([[x - 7, y - 13], [x - 4 + sway * 0.4, y - 13 - h * 0.6], [x + sway, y - 12 - h], [x + 6 + sway * 0.3, y - 13 - h * 0.5], [x + 7, y - 12], [x, y - 6]]), { fill: "#f0a232", line: 1.8 });
  p.shape(oval(x + sway * 0.2, y - 14, 3, 6), { fill: "#fff0b0", line: 0 });
}

/** Nhân màu theo khoảng cách tới nến: gần thì ấm, xa thì chìm vào xanh đen. */
function light(ctx: CanvasRenderingContext2D, t: number, v: View): void {
  const fill = (style: CanvasGradient) => ((ctx.fillStyle = style), ctx.fillRect(v.x, v.y, v.w, v.h));
  const [x, y] = CANDLE;
  const f = flicker(t);
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  const g = ctx.createRadialGradient(x, y - 40, 10, x + 40, y - 70, v.w * 0.64 + f * 16);
  g.addColorStop(0, "#fff4dc");
  g.addColorStop(0.3, "#f3d9b0");
  g.addColorStop(0.58, "#bba696");
  g.addColorStop(0.82, "#77748a");
  g.addColorStop(1, "#30344c");
  fill(g);
  // Viền tối bốn góc
  const e = ctx.createRadialGradient(W / 2, H / 2 + 20, v.w * 0.3, W / 2, H / 2, v.w * 0.62);
  e.addColorStop(0, "#ffffff");
  e.addColorStop(0.6, "#b9b7bb");
  e.addColorStop(1, "#2a2a38");
  fill(e);
  ctx.globalCompositeOperation = "screen";
  const w = ctx.createRadialGradient(x, y - 22, 2, x, y - 22, 210 + f * 14);
  w.addColorStop(0, `rgba(255,176,70,${0.5 + f * 0.05})`);
  w.addColorStop(0.25, `rgba(230,130,40,${0.2 + f * 0.03})`);
  w.addColorStop(1, "rgba(200,100,30,0)");
  fill(w);
  ctx.restore();
  if (v.y >= 0 || custom.naturalWidth) return;
  // Màn dọc: mép trên và mép dưới phòng tan vào bóng tối
  for (const [edge, inner] of [[0, 90], [H, H - 40]] as const) {
    const m = ctx.createLinearGradient(0, edge, 0, inner);
    m.addColorStop(0, "#0b0b12");
    m.addColorStop(1, "rgba(11,11,18,0)");
    ctx.fillStyle = m;
    ctx.fillRect(v.x, Math.min(edge, inner), v.w, Math.abs(edge - inner));
  }
  ctx.fillStyle = "#0b0b12";
  ctx.fillRect(v.x, v.y, v.w, -v.y + 1);
  ctx.fillRect(v.x, H - 1, v.w, v.h);
}
