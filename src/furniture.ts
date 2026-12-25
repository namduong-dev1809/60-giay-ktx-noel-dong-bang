// Tranh đồ nội thất Phase 1. Đáy mỗi món trùng đúng rect trong room.json, phần cao chỉ là hình vẽ.
import { oval, rect, shade } from "./sketch.ts";
import type { Pen, Pt } from "./sketch.ts";

type Draw = (p: Pen, w: number, h: number, color: string) => void;
const WOOD = "#a8703f";

const books = (p: Pen, x: number, y: number, w: number, h: number) => {
  const colors = ["#b8443a", "#e0b04a", "#4f7f8c", "#6b8f4e", "#d9c7a0", "#7a4a6b"];
  for (let i = x; i < x + w - 6; ) {
    const bw = p.rnd(6, 10);
    const bh = h * p.rnd(0.72, 1);
    p.shape(rect(i, y + h - bh, Math.min(bw, x + w - i), bh), { fill: colors[Math.floor(p.rnd(0, 6))]!, line: 1.6 });
    i += bw;
  }
};

const bed: Draw = (p, w, h, color) => {
  p.box(0, 0, w, h, 16, "#efe3c8", "#8a5a34");
  const wide = w > h;
  if (wide) {
    p.shape(rect(-3, -30, 9, h + 14), { fill: "#8a5a34" });
    p.shape([[12, -8], [40, -10], [42, h - 26], [13, h - 24]], { fill: "#fffaf0" });
    p.shape([[52, -17], [w, -17], [w + 1, h - 8], [56, h - 6], [50, h / 2 - 8]], { fill: shade(color, 1.18) });
    p.shape([[52, -17], [66, -17], [70, h - 7], [56, h - 6], [50, h / 2 - 8]], { fill: shade(color, 1.45), line: 2 });
    for (let x = 88; x < w - 6; x += 22) p.line([[x, -12], [x + 3, h - 12]], 1.6, shade(color, 0.7));
  } else {
    p.shape(rect(-2, -34, w + 4, 20), { fill: "#8a5a34" });
    p.shape([[8, -10], [w - 8, -11], [w - 7, 16], [9, 17]], { fill: "#fffaf0" });
    p.shape([[0, 28], [w / 2, 24], [w, 28], [w + 1, h - 8], [-1, h - 7]], { fill: shade(color, 1.18) });
    p.shape([[0, 28], [w / 2, 24], [w, 28], [w, 42], [0, 43]], { fill: shade(color, 1.45), line: 2 });
    for (let y = 62; y < h - 14; y += 24) p.line([[4, y], [w - 5, y + 2]], 1.6, shade(color, 0.7));
  }
};

const paper = (p: Pen, x: number, y: number, a: number) => {
  const c = Math.cos(a), s = Math.sin(a);
  const at = (u: number, v: number): Pt => [x + u * c - v * s, y + u * s + v * c];
  p.shape([at(0, 0), at(20, 0), at(20, 26), at(0, 26)], { fill: "#fffaf0", line: 1.7 });
  for (const v of [6, 11, 16]) p.line([at(4, v), at(15, v)], 1, "#6b6158");
};

const studyDesk: Draw = (p, w, h) => {
  p.box(0, 0, w, h, 26, "#c98f55", WOOD);
  for (let x = 8; x < w - 40; x += 50) {
    p.shape(rect(x, h - 21, 42, 16), { fill: "#b67c47", line: 2 });
    p.shape(oval(x + 21, h - 13, 3), { fill: "#e0b04a", line: 1.4 });
  }
  books(p, 8, -48, 44, 30);
  paper(p, 74, -20, 0.15);
  p.shape([[122, 0], [140, 0], [136, -6], [126, -6]], { fill: "#3d5a4c", line: 2 });
  p.line([[131, -6], [138, -22], [126, -34]], 3);
  p.shape([[118, -30], [130, -42], [137, -32]], { fill: "#4f7a64" });
};

const projectTable: Draw = (p, w, h) => {
  p.shape(rect(6, h - 22, w - 12, 20), { fill: "#2a1d18", line: 2 });
  for (const x of [2, w - 16]) p.shape(rect(x, h - 24, 14, 25), { fill: WOOD });
  p.shape(rect(-2, -22, w + 4, h), { fill: "#d29a5e", line: 3.4 });
  p.line([[4, h - 29], [w - 6, h - 28]], 1.6, "#94612f");
  p.shape([[14, -12], [82, -15], [85, 34], [16, 38]], { fill: "#3f7fa3", line: 2.2 });
  p.shape(rect(28, -4, 24, 18), { line: 1.4, ink: "#d9eef5" });
  p.line([[52, 5], [74, 4], [74, 24], [34, 26]], 1.4, "#d9eef5");
  paper(p, 100, -8, -0.12);
  paper(p, 122, 0, 0.2);
  p.shape(oval(158, 34, 9, 6), { fill: "#efe3c8" });
  p.shape(oval(158, 33, 6, 3.4), { fill: "#5a3422", line: 1 });
  p.line([[92, 44], [140, 50]], 3.4, "#e0b04a");
};

const wardrobe: Draw = (p, w, h) => {
  p.box(0, 0, w, h, 50, "#a06a3e", "#8a5632");
  for (const x of [6, w / 2 + 2]) p.shape(rect(x, h - 45, w / 2 - 8, 38), { fill: "#9c6539", line: 2 });
  p.shape(oval(w / 2 - 7, h - 26, 2.4), { fill: "#e0b04a", line: 1.2 });
  p.shape(oval(w / 2 + 8, h - 26, 2.4), { fill: "#e0b04a", line: 1.2 });
  p.shape([[16, -30], [64, -32], [66, -14], [16, -12]], { fill: "#5b6d7d", line: 2.4 });
  p.line([[34, -31], [34, -36], [46, -36], [46, -31]], 2.4);
  p.hatch(w - 24, h - 48, 22, 44);
};

const bookshelf: Draw = (p, w, h) => {
  p.box(0, 0, w, h, 46, "#8f5d36", "#4a2f20");
  books(p, 5, h - 42, w - 10, 36);
  p.shape([[10, 40], [46, 38], [48, 66], [11, 68]], { fill: "#c99a5b", line: 2.4 });
  p.line([[28, 39], [29, 67]], 2, "#e6cf9f");
  for (const [i, color] of ["#b8443a", "#4f7f8c", "#e0b04a"].entries()) p.shape(rect(20 + i * 2, -14 - i * 8, 40, 12), { fill: color, line: 2.2 });
};

const cartons: Draw = (p, w, h) => {
  p.box(0, 0, w, h, 26, "#dcb279", "#c1925a");
  p.shape(rect(w / 2 - 5, -26, 10, h), { fill: "#ecd7a8", line: 1.4 });
  p.shape(rect(w / 2 - 5, h - 26, 10, 11), { fill: "#ecd7a8", line: 1.4 });
  p.box(12, 4, 38, 26, 48, "#e6c08a", "#cc9f66");
  p.line([[31, -44], [31, -18]], 2, "#a87b45");
  p.line([[10, h - 8], [16, h - 14], [22, h - 8]], 1.8);
};

/** Vị trí bóng đèn trên cây thông, tính từ góc trên trái của rect. */
export const treeLights = (w: number, h: number): Pt[] => [[-15, h - 24], [2, h - 20], [17, h - 25], [-9, h - 46], [8, h - 43], [-4, h - 67], [5, h - 64]].map(([x, y]) => [w / 2 + x!, y!]);

const tree: Draw = (p, w, h) => {
  const m = w / 2;
  p.shape([[m - 13, h - 14], [m + 13, h - 14], [m + 9, h], [m - 9, h]], { fill: "#b8443a" });
  for (const [y, r, hh] of [[h - 12, 32, 34], [h - 32, 25, 32], [h - 54, 17, 30]] as const) {
    const pts: Pt[] = [[m, y - hh], [m + r, y - 3], [m + r * 0.55, y], [m + r * 0.2, y - 5], [m - r * 0.2, y], [m - r * 0.6, y - 4], [m - r, y - 2]];
    p.shape(pts, { fill: y === h - 32 ? "#3f8a55" : "#347548" });
    p.line([[m - r * 0.6, y - 10], [m, y - 7], [m + r * 0.6, y - 12]], 1.6, "#1d3a28");
  }
  const star: Pt[] = Array.from({ length: 10 }, (_, i) => [m + (i % 2 ? 4 : 10) * Math.sin((i * Math.PI) / 5), h - 88 - (i % 2 ? 4 : 10) * Math.cos((i * Math.PI) / 5)]);
  p.shape(star, { fill: "#ffd94a", line: 2 });
};

const motorbike: Draw = (p, w, h) => {
  for (const x of [26, w - 26]) {
    p.shape(oval(x, h - 19, 19), { fill: "#2b2624" });
    p.shape(oval(x, h - 19, 11), { fill: "#c9c2b2", line: 2 });
    p.shape(oval(x, h - 19, 3), { fill: "#5a5148", line: 1.5 });
  }
  p.shape([[26, h - 26], [44, h - 44], [72, h - 34], [100, h - 32], [104, h - 20], [58, h - 14], [44, h - 22]], { fill: "#d8d0bd" });
  p.shape([[68, h - 34], [80, h - 50], [w - 10, h - 50], [w - 4, h - 38], [w - 26, h - 30], [100, h - 30]], { fill: "#3f7f9e" });
  p.shape([[70, h - 50], [82, h - 58], [118, h - 58], [122, h - 49], [76, h - 47]], { fill: "#3a2a24" });
  p.shape([[34, h - 38], [38, h - 66], [48, h - 68], [54, h - 40], [62, h - 28], [50, h - 26]], { fill: "#3f7f9e" });
  p.line([[34, h - 72], [44, h - 68], [56, h - 76]], 4);
  p.shape(oval(35, h - 61, 7, 8), { fill: "#ffe9a8", line: 2.4 });
  p.line([[74, h - 14], [112, h - 12]], 4.5, "#8d8577");
};

const laundry: Draw = (p, w, h) => {
  p.shape([[2, h - 34], [w - 2, h - 34], [w - 9, h], [9, h]], { fill: "#d8b777" });
  for (let x = 14; x < w - 8; x += 13) p.line([[x, h - 32], [x + (w / 2 - x) * 0.12, h - 3]], 1.8, "#8d6a35");
  p.line([[6, h - 18], [w - 7, h - 17]], 2, "#8d6a35");
  p.shape([[4, h - 34], [10, h - 58], [32, h - 66], [48, h - 58], [46, h - 32]], { fill: "#6f8fb0" });
  p.shape([[36, h - 32], [42, h - 62], [66, h - 68], [84, h - 52], [86, h - 33]], { fill: "#c9675a" });
  p.shape([[24, h - 32], [36, h - 48], [56, h - 46], [64, h - 31]], { fill: "#efe3c8" });
  p.shape([[70, h - 38], [84, h - 40], [89, h - 18], [80, h - 16]], { fill: "#7a9a5e", line: 2.2 });
};

const fridge: Draw = (p, w, h) => {
  p.box(0, 0, w, h, 58, "#eee7d6", "#cfdcd4");
  p.line([[1, h - 38], [w - 1, h - 38]], 2.6);
  p.line([[9, h - 52], [9, h - 44]], 3.4);
  p.line([[9, h - 32], [9, h - 16]], 3.4);
  p.shape([[26, h - 32], [42, h - 33], [43, h - 18], [27, h - 17]], { fill: "#f7e08a", line: 1.6 });
  p.shape(oval(34, h - 34, 2.4), { fill: "#c8323c", line: 1 });
  p.hatch(w - 12, h - 56, 11, 54);
};

const kitchen: Draw = (p, w, h) => {
  p.box(0, 0, w, h, 28, "#d9d2c0", "#7f9a8d");
  for (let x = 6; x < w - 30; x += 59) {
    p.shape(rect(x, h - 23, 53, 18), { fill: "#8fab9d", line: 2 });
    p.line([[x + 21, h - 18], [x + 32, h - 18]], 2.6);
  }
  p.shape(rect(18, -20, 84, 36), { fill: "#5b5a5e" });
  p.shape(oval(38, -2, 12, 7), { fill: "#2b2624", line: 2 });
  p.shape([[64, -26], [96, -26], [93, 4], [67, 4]], { fill: "#c1523f" });
  p.shape(oval(80, -26, 17, 6), { fill: "#d96f58" });
  p.shape(oval(80, -31, 3), { fill: "#2b2624", line: 1 });
  p.shape(rect(134, -19, 66, 34), { fill: "#a9b7ba" });
  p.shape(rect(141, -13, 52, 23), { fill: "#76868b", line: 2 });
  p.line([[167, -20], [167, -34], [178, -34], [178, -26]], 3.4, "#4d5a5e");
  for (const [i, x] of [226, 246, 266].entries()) p.shape(rect(x, -26 - i * 4, 15, 26 + i * 4), { fill: ["#e0b04a", "#c9675a", "#6b8f4e"][i]!, line: 2.2 });
};

/** Vách ngăn thấp: mặt trên sáng cho dễ thấy lối đi, mặt trước ốp ván. */
const partition: Draw = (p, w, h, color) => {
  p.box(0, 0, w, h, 24, shade(color, 1.35), color);
  for (let x = 20; x < w - 8; x += 24) p.line([[x, h - 20], [x, h - 3]], 1.4, shade(color, 0.6));
  p.line([[1, h - 5], [w - 1, h - 5]], 2, shade(color, 0.6));
};

const crate: Draw = (p, w, h, color) => {
  p.box(0, 0, w, h, 24, shade(color, 1.25), color);
  for (let x = 16; x < w - 6; x += 18) p.line([[x, h - 22], [x, h - 2]], 1.8);
};

/** Tra theo phần đầu của label. H là phần nhô cao, dùng cho lề vẽ và để làm mờ khi che nhân vật. */
const KINDS: [prefix: string, H: number, draw: Draw][] = [
  ["Giường", 34, bed], ["Bàn đồ án", 30, projectTable], ["Bàn", 52, studyDesk], ["Tủ lạnh", 60, fridge], ["Tủ", 56, wardrobe], ["Kệ", 48, bookshelf],
  ["Thùng", 54, cartons], ["Cây thông", 46, tree], ["Xe", 26, motorbike], ["Đồ giặt", 14, laundry], ["Bếp", 40, kitchen], ["Vách", 24, partition],
];
export function furniture(label: string): { H: number; draw: Draw } {
  const hit = KINDS.find(([k]) => label.normalize().startsWith(k));
  return hit ? { H: hit[1], draw: hit[2] } : { H: 26, draw: crate };
}
