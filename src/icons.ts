// Tranh của từng item, tra theo id. Item mới chưa có tranh sẽ thành gói giấy in sprite trong JSON.
import { bake, oval, rect, RATIO } from "./sketch.ts";
import type { Pen, Pt } from "./sketch.ts";
import type { Content, Item, ResourceId } from "./types.ts";

// Mỗi hình nằm trong khung 40x40, tâm ở (0, 0).
const ART: Record<string, (p: Pen) => void> = {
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
};

function parcel(p: Pen, sprite: string): void {
  p.shape(rect(-15, -13, 30, 28), { fill: "#c99a5b" });
  p.shape(rect(-3, -13, 6, 28), { fill: "#e6cf9f", line: 1 });
  p.text(sprite, 0, 2, 17);
}

/** Chỉ hình, không viền giấy, để xếp đống trong phòng trú ẩn. */
export function drawBare(p: Pen, it: Item): void {
  (ART[it.id] ?? ((q) => parcel(q, it.sprite)))(p);
}

const cache = new Map<string, HTMLCanvasElement>();
const SIZE = 52;

/** Item có viền giấy trắng; hot = viền sáng vàng khi nhân vật tới gần. */
export function icon(it: Item, hot = false): HTMLCanvasElement {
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
export function iconEl(it: Item, size = 34): HTMLCanvasElement {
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
