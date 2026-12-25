// Tranh của từng item, tra theo id. Item mới chưa có tranh sẽ thành gói giấy in sprite trong JSON.
import { bake, curve, oval, rect, RATIO } from "./sketch.ts";
import type { Pen, Pt } from "./sketch.ts";
import type { Content, Item, ResourceId } from "./types.ts";

/** Đủ để vẽ: item thật, hoặc { id: "warmth" } cho chỉ số và đồ án. */
type Drawable = Pick<Item, "id" | "sprite">;

// Mỗi hình nằm trong khung 40x40, tâm ở (0, 0).
const ART: Record<string, (p: Pen) => void> = {
  // Chỉ số và đồ án, dùng trong nhãn +/- và cạnh thanh chỉ số.
  satiety(p) {
    p.line([[3, -4], [15, -18]], 2.6, "#8a5a2e");
    p.line([[8, -3], [19, -14]], 2.6, "#8a5a2e");
    p.shape(oval(-1, -3, 12, 7), { fill: "#fff6df", line: 2 });
    p.shape([[-17, -1], [15, -1], [11, 11], [5, 16], [-7, 16], [-13, 11]], { fill: "#d9824a" });
    p.line([[-12, 5], [10, 5]], 2, "#f6d9a8");
  },
  hydration(p) {
    p.shape([[0, -19], [7, -8], [12, 3], [10, 12], [0, 17], [-10, 12], [-12, 3], [-7, -8]], { fill: "#4a9fd8" });
    p.line([[-6, 3], [-5, 9], [-1, 12]], 2.6, "#e4f5ff");
  },
  warmth(p) {
    p.shape([[1, -19], [6, -9], [10, -12], [14, 2], [11, 13], [0, 18], [-11, 13], [-14, 2], [-8, -6], [-5, -2]], { fill: "#e8622a" });
    p.shape([[1, -4], [7, 6], [5, 13], [0, 15], [-6, 12], [-6, 5]], { fill: "#ffd04a", line: 0 });
  },
  progress(p) {
    p.shape([[-13, -17], [7, -17], [13, -10], [13, 17], [-13, 17]], { fill: "#fffaf0" });
    p.shape([[7, -17], [7, -10], [13, -10]], { fill: "#c9d6e4", line: 1.8 });
    for (const [y, w] of [[-5, 8], [2, 8], [9, 2]] as const) p.line([[-8, y], [w, y]], 2.2, "#4a72a8");
  },
  "mi-goi"(p) {
    const zig = (y: number, d: number): Pt[] => Array.from({ length: 9 }, (_, i) => [-14 + i * 3.5, y + (i % 2 ? d : 0)]);
    p.shape([...zig(-15, -3), ...zig(15, 3).reverse()], { fill: "#e2502f" });
    p.shape(rect(-13, -11, 26, 6), { fill: "#f6c945", line: 1.4 });
    p.shape(oval(0, 4, 10, 7), { fill: "#fff1c9", line: 1.8 });
    for (const y of [1, 4, 7]) p.line([[-7, y], [-3, y - 2], [1, y + 1], [6, y - 1]], 1.6, "#d99425");
  },
  "binh-nuoc"(p) {
    p.shape([[-5, -12], [5, -12], [11, -5], [11, 16], [-11, 16], [-11, -5]], { fill: "#7cc4e8" });
    p.shape(rect(-10, 0, 20, 8), { fill: "#f4ead2", line: 1.6 });
    p.shape([[0, 0], [3, 5], [0, 7], [-3, 5]], { fill: "#3b83bd", line: 0 });
    p.shape(rect(-5, -18, 10, 6), { fill: "#2f6ea5", line: 2.2 });
    p.line([[-7, -4], [-7, -1]], 2, "#fff");
  },
  "sac-du-phong"(p) {
    p.line([[6, -13], [13, -17], [16, -8], [13, 2]], 2.4);
    p.shape(rect(-11, -14, 19, 30), { fill: "#5f9e56" });
    p.shape(rect(-8, 9, 13, 4), { fill: "#d6efb8", line: 1.2 });
    p.shape([[1, -10], [-7, 1], [-2, 1], [-4, 7], [5, -3], [0, -3]], { fill: "#ffd94a", line: 1.5 });
  },
  "chan-bong"(p) {
    for (const [y, color] of [[8, "#b7493f"], [1, "#e9dcc0"], [-6, "#c95b4b"]] as const) p.shape([[-17, y - 4], [15, y - 5], [18, y], [16, y + 6], [-17, y + 6]], { fill: color, line: 2.4 });
    p.line([[-6, -11], [-6, 0]], 1.5, "#f4ead2");
    p.line([[5, -11], [5, 0]], 1.5, "#f4ead2");
  },
  laptop(p) {
    p.shape([[-14, -14], [14, -14], [14, 5], [-14, 5]], { fill: "#4a5262" });
    p.shape(rect(-11, -11, 22, 13), { fill: "#a7e0ef", line: 1.5 });
    for (const y of [-8, -5, -2]) p.line([[-8, y], [y === -5 ? 7 : 3, y]], 1.4, "#2b5b74");
    p.shape([[-14, 5], [14, 5], [19, 13], [-19, 13]], { fill: "#8a93a3" });
    p.line([[-10, 9], [10, 9]], 1.5);
  },
  "ao-mua"(p) {
    p.shape([[-6, -10], [-17, 0], [-13, 6], [-9, 2], [-11, 17], [11, 17], [9, 2], [13, 6], [17, 0], [6, -10]], { fill: "#f2bf33" });
    p.shape([[-7, -9], [-6, -17], [0, -19], [6, -17], [7, -9], [0, -5]], { fill: "#dfa51f", line: 2.2 });
    p.line([[0, -5], [0, 16]], 1.6);
    for (const y of [1, 7, 12]) p.shape(oval(3, y, 1), { fill: "#1d1512", line: 0.5 });
  },
  "loa-keo-keo"(p) {
    p.line([[-8, -12], [-8, -19], [8, -19], [8, -12]], 2.6);
    p.shape(rect(-12, -13, 24, 28), { fill: "#3f4a5c" });
    p.shape(oval(0, -6, 4.5), { fill: "#c9c6ae", line: 1.6 });
    p.shape(oval(0, 6, 8), { fill: "#e2502f", line: 1.8 });
    p.shape(oval(0, 6, 3), { fill: "#f6c945", line: 1.4 });
    for (const x of [-8, 8]) p.shape(oval(x, 16, 3), { fill: "#1d1512", line: 1 });
  },
  "bo-bai-uno"(p) {
    const card = (turn: number, color: string) => {
      p.ctx.save();
      p.ctx.translate(0, 14);
      p.ctx.rotate(turn);
      p.shape(rect(-8, -29, 16, 25), { fill: "#fbf1da", line: 2.2, wobble: 0.5 });
      p.shape(rect(-5.5, -26.5, 11, 20), { fill: color, line: 0, wobble: 0.4 });
      p.shape(oval(0, -16.5, 3.4, 6), { fill: "#fbf1da", line: 1.2, wobble: 0.3 });
      p.ctx.restore();
    };
    card(-0.62, "#3b83bd");
    card(-0.02, "#f2bf33");
    card(0.58, "#d8402f");
  },
  "noi-lau-mini"(p) {
    for (const x of [-6, 1, 8]) p.line(curve([[x, -9], [x - 3, -12], [x + 2, -15], [x - 1, -19]], true), 1.6);
    p.line([[-13, 2], [-19, 1], [-18, 6], [-13, 6]], 2.6);
    p.line([[13, 2], [19, 1], [18, 6], [13, 6]], 2.6);
    p.shape([[-14, -3], [14, -3], [11, 14], [-11, 14]], { fill: "#c9402f" });
    p.shape(oval(0, -3, 14, 5), { fill: "#f0a23a", line: 2.2 });
    p.shape(oval(-5, -3, 3, 1.8), { fill: "#5f9e56", line: 1 });
    p.shape(oval(5, -4, 3, 1.8), { fill: "#fbf1da", line: 1 });
    p.line([[-8, 17], [8, 17]], 2.4);
  },
  "bua-qua-mon"(p) {
    p.shape([[-9, -18], [9, -17], [10, 17], [-8, 18]], { fill: "#f2cf4a" });
    p.shape(rect(-6, -14, 12, 28), { line: 1.2, ink: "#b3261c" });
    p.text("A+", 0, -7, 13, "#b3261c");
    p.line(curve([[-3, 1], [4, 3], [-4, 6], [4, 9], [-1, 12]], true), 1.4, "#b3261c");
  },
  "mu-noel"(p) {
    p.shape(curve([[-13, 7], [-10, -7], [0, -16], [12, -12], [17, 0], [10, -4], [12, 7]]), { fill: "#c9302a" });
    p.line(curve([[2, -9], [7, -7], [9, -3]], true), 1.5);
    p.shape(curve([[-16, 6], [0, 3], [15, 6], [15, 13], [0, 11], [-16, 13]]), { fill: "#fbf1da", line: 2.2 });
    p.shape(oval(17, 2, 4), { fill: "#fbf1da", line: 2 });
  },
  "gau-bong"(p) {
    for (const x of [-9, 9]) p.shape(oval(x, 13, 5), { fill: "#a06a3c", line: 2.2 });
    for (const x of [-11, 11]) p.shape(oval(x, 4, 4, 5), { fill: "#a06a3c", line: 2.2 });
    p.shape(oval(0, 7, 9, 10), { fill: "#a06a3c" });
    p.shape(oval(0, 8, 5, 6), { fill: "#dcb383", line: 1.2 });
    for (const x of [-8, 8]) p.shape(oval(x, -15, 4), { fill: "#a06a3c", line: 2.2 });
    p.shape(oval(0, -8, 10, 9), { fill: "#a06a3c" });
    p.shape(oval(0, -5, 4.5, 3.5), { fill: "#dcb383", line: 1.2 });
    for (const x of [-4, 4]) p.shape(oval(x, -10, 1), { fill: "#1d1512", line: 1 });
    p.shape(oval(0, -6, 1.2, 0.8), { fill: "#1d1512", line: 1 });
    p.shape([[-6, 0], [0, 2], [6, 0], [6, 4], [0, 2], [-6, 4]], { fill: "#c9302a", line: 1.4 });
  },
  "cuon-bang-keo"(p) {
    p.shape([[2, 11], [18, 11], [16, 13], [18, 16], [0, 16]], { fill: "#e6cf9f", line: 2 });
    p.shape(oval(-2, 1, 15), { fill: "#d6a85a" });
    p.shape(oval(-2, 1, 11), { line: 1.1 });
    p.shape(oval(-2, 1, 7), { fill: "#8a5a34", line: 2.2 });
    p.shape(oval(-2, 1, 4.5), { fill: "#fbf1da", line: 1.4 });
  },
  "ca-phe-goi"(p) {
    for (const [x, top] of [[-8, -17], [0, -19], [8, -16]] as const) p.shape(rect(x - 3.5, top, 7, 16), { fill: "#e9dcc0", line: 1.8 });
    p.shape(rect(-14, -7, 28, 23), { fill: "#6b3f25" });
    p.shape(rect(-14, -7, 28, 5), { fill: "#c9402f", line: 1.6 });
    p.shape([[-6, 3], [5, 3], [3, 11], [-4, 11]], { fill: "#fbf1da", line: 1.6 });
    p.line(curve([[5, 4], [9, 5], [8, 8], [4, 8]], true), 1.6);
  },
};

function parcel(p: Pen, sprite: string): void {
  p.shape(rect(-15, -13, 30, 28), { fill: "#c99a5b" });
  p.shape(rect(-3, -13, 6, 28), { fill: "#e6cf9f", line: 1 });
  p.text(sprite, 0, 2, 17);
}

/** Chỉ hình, không viền giấy, để xếp đống trong phòng KTX. */
export function drawBare(p: Pen, it: Drawable): void {
  (ART[it.id] ?? ((q) => parcel(q, it.sprite)))(p);
}

/** Vỏ đã dùng hết, nằm lăn lóc trong phòng. Mỗi loại hai dáng. */
export const EMPTY: Record<ResourceId, ((p: Pen) => void)[]> = {
  food: [
    (p) => {
      // Vỏ mì vò nhàu, miệng xé toang
      p.shape([[-15, -3], [-10, -10], [-4, -6], [2, -12], [8, -7], [14, -10], [16, 3], [9, 10], [1, 7], [-8, 11], [-15, 6]], { fill: "#b8462f" });
      p.shape([[-4, -6], [2, -12], [8, -7], [5, 0], [-2, 1]], { fill: "#e8dcc0", line: 1.6 });
      p.line([[-12, 2], [-5, 5], [2, 2], [10, 5]], 1.5);
      p.line([[-11, -4], [-7, -1]], 1.4, "#f6c945");
    },
    (p) => {
      // Vỏ mì bẹp dí, rơi vụn
      p.shape([[-16, 0], [-12, -7], [13, -9], [17, -1], [12, 6], [-13, 8]], { fill: "#c9553a" });
      p.shape(oval(0, -1, 7, 4), { fill: "#e9d9ae", line: 1.4 });
      p.shape([[13, -9], [17, -1], [12, 6], [9, 1], [12, -3], [8, -6]], { fill: "#5b2a20", line: 1.8 });
      for (const [x, y] of [[21, 5], [18, 10], [24, 0]] as const) p.shape(oval(x, y, 1.6), { fill: "#e6bf6a", line: 0.8 });
    },
  ],
  water: [
    (p) => {
      // Chai lăn nằm ngang, còn vài giọt, nắp văng ra
      p.shape([[-17, -7], [5, -8], [11, -4], [11, 4], [5, 8], [-17, 7]], { fill: "rgba(196,220,226,.6)" });
      p.shape(rect(-10, -7, 10, 14), { fill: "#cfc6ad", line: 1.5 });
      p.shape(rect(11, -3, 5, 6), { fill: "rgba(196,220,226,.6)", line: 2 });
      p.line([[-14, 4], [-11, 4]], 1.8, "#5a9cc4");
      p.shape(oval(22, 6, 3.4, 2.6), { fill: "#2f6ea5", line: 1.6 });
    },
    (p) => {
      // Chai bóp méo
      p.shape([[-16, -8], [-7, -4], [-2, -8], [6, -3], [12, -4], [12, 4], [5, 7], [-3, 3], [-8, 8], [-16, 6]], { fill: "rgba(196,220,226,.55)" });
      p.line([[-7, -4], [-5, 2], [-8, 8]], 1.5);
      p.line([[-2, -8], [0, -1], [-3, 3]], 1.5);
      p.shape(rect(12, -3, 5, 6), { fill: "#2f6ea5", line: 1.8 });
    },
  ],
  power: [
    (p) => {
      // Cục sạc cạn: xám, một vạch đỏ, dây rút rời
      p.shape(rect(-15, -8, 28, 17), { fill: "#7c827a" });
      p.shape(rect(-11, -4, 5, 9), { fill: "#c43a2c", line: 1.3 });
      p.shape(rect(-4, -4, 13, 9), { fill: "#3c403c", line: 1.3 });
      p.line(curve([[13, 1], [19, 4], [16, 10], [23, 12]], true), 2.2);
    },
    (p) => {
      // Cục sạc phồng, nứt vỏ
      p.shape(curve([[-15, 6], [-16, -4], [-6, -13], [7, -12], [15, -3], [13, 7], [0, 10]]), { fill: "#848a76" });
      p.line([[-10, -5], [-4, -2], [-1, -7], [5, -3], [9, -6]], 1.8);
      p.shape([[-2, 0], [-6, 5], [-2, 5], [-3, 8], [4, 2], [0, 2]], { fill: "#d8c26a", line: 1.2 });
      p.shape(curve([[9, 4], [15, 5], [17, 9], [11, 10], [8, 8]]), { fill: "#5b5a3a", line: 1.4 });
    },
  ],
};

/** Đồ đã hỏng, tra theo id. Món chưa có tranh riêng thì vẽ hình cũ gạch rách. */
const WRECK: Record<string, (p: Pen) => void> = {
  laptop(p) {
    p.shape([[-15, -13], [12, -16], [15, 3], [-13, 5]], { fill: "#3f4654" });
    p.shape([[-12, -10], [10, -13], [12, 0], [-10, 2]], { fill: "#16222e", line: 1.5 });
    p.line([[-3, -11], [-1, -6], [-7, -3], [-4, 1]], 1.3, "#d7ecef"); // vết nứt toả từ một điểm
    p.line([[-1, -6], [5, -8], [10, -11]], 1.3, "#d7ecef");
    p.line([[-1, -6], [5, -2], [6, 0]], 1.2, "#d7ecef");
    p.shape([[4, -12], [10, -13], [11, -7], [7, -8]], { fill: "#2f9c6a", line: 0 }); // mảng xanh lè
    p.shape([[-13, 5], [15, 3], [20, 11], [-18, 14]], { fill: "#727a88" });
    p.line([[-10, 9], [8, 7]], 1.5);
    p.shape(oval(12, 8, 4, 2.4), { fill: "#2a211d", line: 0 }); // chỗ cháy sém
    p.shape(rect(20, 14, 4, 3), { fill: "#8a93a3", line: 1.2 });
  },
  "ao-mua"(p) {
    p.shape([[-6, -10], [-17, 0], [-13, 6], [-9, 2], [-12, 9], [-7, 7], [-9, 15], [-3, 10], [-1, 17], [2, 8], [7, 16], [8, 9], [12, 11], [9, 1], [15, 5], [11, -2], [6, -10]], { fill: "#c9a040" });
    p.shape([[-7, -9], [-6, -17], [0, -19], [6, -17], [7, -9], [0, -5]], { fill: "#a87d2a", line: 2.2 });
    p.shape([[1, -3], [6, 0], [3, 4], [7, 6], [1, 6]], { fill: "#4b3f30", line: 1.5 });
    p.line([[-8, -4], [-3, 0], [-7, 3]], 1.7);
  },
  "cuon-bang-keo"(p) {
    // Chỉ còn lõi giấy và một mẩu băng dính bụi
    p.shape(oval(-2, 4, 10), { fill: "#a98358" });
    p.shape(oval(-2, 4, 6.5), { fill: "#4a3524", line: 2 });
    p.line([[-10, 0], [-6, -5]], 1.3);
    p.shape([[6, 10], [15, 8], [18, 13], [8, 14]], { fill: "#d9c394", line: 1.5 });
  },
  "loa-keo-keo"(p) {
    p.shape([[-12, -13], [11, -11], [13, 14], [-11, 15]], { fill: "#353d4a" });
    p.shape(oval(1, -5, 4.5), { fill: "#77756a", line: 1.6 });
    p.shape([[-9, 0], [9, 1], [10, 12], [-8, 12]], { fill: "#120e0d", line: 2 }); // bụng loa bị moi ắc-quy
    p.line(curve([[-4, 4], [-8, 14], [-15, 13], [-18, 18]], true), 2, "#c43a2c");
    p.line(curve([[3, 5], [6, 15], [15, 16], [18, 20]], true), 2);
    p.shape(oval(-18, 5, 5, 5.5), { fill: "#a34432", line: 1.8 });
  },
  "ca-phe-goi"(p) {
    p.shape([[-14, -5], [14, -7], [13, 15], [-13, 16]], { fill: "#553521" });
    p.shape([[-14, -5], [14, -7], [9, -1], [-9, 0]], { fill: "#1f1410", line: 1.6 });
    p.shape([[-14, -5], [-22, -11], [-17, -13], [-9, -6]], { fill: "#6b3f25", line: 2 });
    for (const [x, y] of [[-18, 15], [17, 12]] as const) p.shape([[x - 4, y - 3], [x + 4, y - 4], [x + 5, y + 2], [x - 3, y + 3]], { fill: "#cdbf9e", line: 1.4 });
  },
};

export function drawWreck(p: Pen, it: Item): void {
  const own = WRECK[it.id];
  if (own) return own(p);
  drawBare(p, it);
  p.line([[-10, -14], [-3, -5], [-8, 1], [2, 6], [-2, 15]], 3.4);
  p.line([[-10, -14], [-3, -5], [-8, 1], [2, 6], [-2, 15]], 1.4, "#c9bf9f");
}

const cache = new Map<string, HTMLCanvasElement>();
const SIZE = 52;

/** Item có viền giấy trắng; hot = viền sáng vàng khi nhân vật tới gần. */
export function icon(it: Drawable, hot = false): HTMLCanvasElement {
  const key = `${it.id}/${hot}`;
  const old = cache.get(key);
  if (old) return old;
  const base = bake(SIZE, SIZE, SIZE / 2, SIZE / 2, 11, (p) => drawBare(p, it));
  const tint = document.createElement("canvas");
  tint.width = tint.height = base.width;
  const t = tint.getContext("2d")!;
  t.drawImage(base, 0, 0);
  t.globalCompositeOperation = "source-in";
  t.fillStyle = hot ? "#ffd84a" : "#fbf1da";
  t.fillRect(0, 0, tint.width, tint.height);
  const out = document.createElement("canvas");
  out.width = out.height = base.width;
  const o = out.getContext("2d")!;
  const r = (hot ? 3.4 : 1.8) * RATIO;
  if (hot) (o.shadowColor = "#ffc92e"), (o.shadowBlur = 5 * RATIO);
  for (let a = 0; a < 6.28; a += Math.PI / 6) o.drawImage(tint, r * Math.cos(a), r * Math.sin(a));
  o.shadowBlur = 0;
  o.drawImage(base, 0, 0);
  cache.set(key, out);
  return out;
}

export function drawIcon(ctx: CanvasRenderingContext2D, it: Item, x: number, y: number, size = SIZE, hot = false): void {
  ctx.drawImage(icon(it, hot), x - size / 2, y - size / 2, size, size);
}

/** Bản sao đặt được vào HTML, chỉ để trang trí nên ẩn với trình đọc màn hình. */
export function iconEl(it: Drawable, size = 34): HTMLCanvasElement {
  const src = icon(it);
  const cv = document.createElement("canvas");
  cv.width = src.width;
  cv.height = src.height;
  cv.style.cssText = `width:${size}px;height:${size}px`;
  cv.className = "icon";
  cv.setAttribute("aria-hidden", "true");
  cv.getContext("2d")!.drawImage(src, 0, 0);
  return cv;
}

export const supplyOf = (c: Content, r: ResourceId): Item | undefined => c.items.find((it) => it.kind === "supply" && it.gives.resource === r);

/** Icon của bất cứ thứ gì có trong nhãn: kho, chỉ số, đồ án hoặc món đồ. */
export function whatIcon(c: Content, what: string, size: number): HTMLCanvasElement {
  const it = c.items.find((x) => x.id === what || (x.kind === "supply" && x.gives.resource === what));
  return iconEl(it ?? { id: what, sprite: "" }, size);
}
