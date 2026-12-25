// Bộ cọ mực: mọi hình trong game vẽ qua đây để nét đậm, rung tay và đồng nhất.
import { random } from "./rules.ts";

export type Pt = [number, number];
export const INK = "#1d1512";
export const FONT = '"Patrick Hand", system-ui, sans-serif';
export const calm = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface Style {
  fill?: string | CanvasGradient;
  line?: number; // 0 = không viền
  ink?: string;
  open?: boolean;
  wobble?: number;
}

export const rect = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
export function oval(cx: number, cy: number, rx: number, ry = rx, from = 0, to = Math.PI * 2): Pt[] {
  const n = Math.max(6, Math.ceil(((rx + ry) * Math.abs(to - from)) / 12));
  const full = Math.abs(to - from) > 6.28;
  return Array.from({ length: full ? n : n + 1 }, (_, i) => [cx + rx * Math.cos(from + ((to - from) * i) / n), cy + ry * Math.sin(from + ((to - from) * i) / n)]);
}

/** Đường cong mềm đi qua mọi điểm (Catmull-Rom). */
export function curve(pts: Pt[], open = false): Pt[] {
  const n = pts.length;
  const at = (i: number): Pt => (open ? pts[Math.max(0, Math.min(n - 1, i))]! : pts[(i + n) % n]!);
  const out: Pt[] = [];
  for (let i = 0; i < (open ? n - 1 : n); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 6; k++) {
      const t = k / 6;
      const f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      out.push([f(0), f(1)]);
    }
  }
  if (open) out.push(pts[n - 1]!);
  return out;
}

export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1)).toString(16).padStart(2, "0");
  return `#${f(n >> 16)}${f((n >> 8) & 255)}${f(n & 255)}`;
}

export class Pen {
  readonly ctx: CanvasRenderingContext2D;
  private rng: { rngState: number };
  constructor(ctx: CanvasRenderingContext2D, seed: number) {
    this.ctx = ctx;
    this.rng = { rngState: seed };
    ctx.lineCap = ctx.lineJoin = "round";
  }
  rnd = (a = 0, b = 1): number => a + random(this.rng) * (b - a);

  shape(pts: Pt[], { fill, line = 2.6, ink = INK, open = false, wobble = 0.8 }: Style = {}): void {
    const c = this.ctx;
    const path: Pt[] = [];
    const last = open ? pts.length - 1 : pts.length;
    for (let i = 0; i < last; i++) {
      const [ax, ay] = pts[i]!;
      const [bx, by] = pts[(i + 1) % pts.length]!;
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 14));
      for (let k = 0; k < n; k++) path.push([ax + ((bx - ax) * k) / n + this.rnd(-wobble, wobble), ay + ((by - ay) * k) / n + this.rnd(-wobble, wobble)]);
    }
    path.push(open ? pts.at(-1)! : path[0]!);
    if (fill) {
      c.fillStyle = fill;
      c.beginPath();
      path.forEach(([x, y]) => c.lineTo(x, y));
      c.fill();
    }
    if (!line) return;
    c.strokeStyle = ink;
    const phase = this.rnd(0, 6);
    for (let i = 1; i < path.length; i++) {
      c.lineWidth = line * (1 + 0.32 * Math.sin(i * 0.9 + phase)); // nét lúc đậm lúc mảnh
      c.beginPath();
      c.moveTo(...path[i - 1]!);
      c.lineTo(...path[i]!);
      c.stroke();
    }
  }
  line(pts: Pt[], line = 2, ink = INK): void {
    this.shape(pts, { line, ink, open: true, wobble: 0.6 });
  }
  /** Gạch chéo tạo bóng, cắt trong khung chữ nhật. */
  hatch(x: number, y: number, w: number, h: number, gap = 7, ink = "rgba(29,21,18,.35)"): void {
    const c = this.ctx;
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    for (let i = -h; i < w; i += gap) this.line([[x + i, y + h], [x + i + h, y]], 1.2, ink);
    c.restore();
  }
  text(s: string, x: number, y: number, size: number, color = INK, align: CanvasTextAlign = "center"): void {
    const c = this.ctx;
    c.font = `${size}px ${FONT}`;
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = "middle";
    c.fillText(s, x, y);
  }
  /** Tay, chân, ống tay: nét dày có viền mực, uốn theo các khớp. */
  limb(pts: Pt[], width: number, color: string): void {
    const c = this.ctx;
    const path = curve(pts, true);
    for (const [w, ink] of [[width + 6, INK], [width, color]] as const) {
      c.strokeStyle = ink;
      c.lineWidth = w;
      c.beginPath();
      path.forEach(([x, y]) => c.lineTo(x, y));
      c.stroke();
    }
  }
  /** Khối 2.5D: đáy là rect (x, y, w, h), mặt trên nâng lên H, mặt trước cao H. */
  box(x: number, y: number, w: number, h: number, H: number, top: string, front: string): void {
    this.shape(rect(x, y - H, w, h), { fill: top, line: 3.2 });
    this.shape(rect(x, y + h - H, w, H), { fill: front, line: 3.2 });
  }
}

export const RATIO = Math.min(2, globalThis.devicePixelRatio || 1);

/** Vẽ một lần vào canvas riêng để dùng lại. (0, 0) của draw nằm ở (ox, oy). */
export function bake(w: number, h: number, ox: number, oy: number, seed: number, draw: (p: Pen) => void, ratio = RATIO): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = Math.ceil(w * ratio);
  cv.height = Math.ceil(h * ratio);
  const ctx = cv.getContext("2d")!;
  ctx.scale(ratio, ratio);
  ctx.translate(ox, oy);
  draw(new Pen(ctx, seed));
  return cv;
}
