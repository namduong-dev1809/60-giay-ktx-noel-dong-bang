// Mô phỏng Phase 1, không đụng DOM: di chuyển, va chạm, nhặt và cất đồ.
import { random } from "./rules.ts";
import type { Content, Item, ItemId, Rect, Room } from "./types.ts";

type Size = { w: number; h: number };
type Point = { x: number; y: number };

const overlaps = (p: Point, hit: Size, r: Rect) =>
  p.x + hit.w / 2 > r.x && p.x - hit.w / 2 < r.x + r.w && p.y + hit.h / 2 > r.y && p.y - hit.h / 2 < r.y + r.h;

export const blocked = (room: Room, p: Point, hit: Size): boolean =>
  p.x < hit.w / 2 || p.x > room.width - hit.w / 2 || p.y < hit.h / 2 || p.y > room.height - hit.h / 2 || room.obstacles.some((r) => overlaps(p, hit, r));

/** Wall-sliding: xử lý xong trục X rồi mới tới trục Y, bị chặn trục nào chỉ dừng trục đó. */
export function moveSlide(room: Room, from: Point, dx: number, dy: number, hit: Size): Point {
  const p = { x: Math.max(hit.w / 2, Math.min(room.width - hit.w / 2, from.x + dx)), y: from.y };
  for (const r of room.obstacles) if (overlaps(p, hit, r)) p.x = dx > 0 ? r.x - hit.w / 2 : r.x + r.w + hit.w / 2;
  p.y = Math.max(hit.h / 2, Math.min(room.height - hit.h / 2, from.y + dy));
  for (const r of room.obstacles) if (overlaps(p, hit, r)) p.y = dy > 0 ? r.y - hit.h / 2 : r.y + r.h + hit.h / 2;
  return p;
}

/** Các điểm trên lưới mà chân nhân vật đi tới được từ vị trí xuất phát. */
export function reachable(room: Room, hit: Size, grid = 8): Point[] {
  if (blocked(room, room.start, hit)) return [];
  const seen = new Set<string>();
  const out: Point[] = [room.start];
  for (let i = 0; i < out.length; i++) {
    for (const [dx, dy] of [[grid, 0], [-grid, 0], [0, grid], [0, -grid]] as const) {
      const p = { x: out[i]!.x + dx, y: out[i]!.y + dy };
      const key = `${p.x},${p.y}`;
      if (seen.has(key) || blocked(room, p, hit)) continue;
      seen.add(key);
      out.push(p);
    }
  }
  return out;
}

export interface Scavenge {
  pos: Point;
  timeLeft: number;
  loot: { item: ItemId; x: number; y: number }[];
  carry: ItemId[];
  stored: ItemId[];
  trips: number;
}

const isOddity = (it: Item): boolean => it.kind === "tool" && it.oddity === true;

export function newScavenge(c: Content, seed: number): Scavenge {
  const rng = { rngState: seed | 0 };
  const shuffle = <T>(list: T[]): T[] => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random(rng) * (i + 1));
      [list[i], list[j]] = [list[j]!, list[i]!];
    }
    return list;
  };
  const spots = shuffle([...c.room.spawns]);
  // Đồ lạ bốc sau cùng để cùng seed thì đồ thường vẫn nằm chỗ cũ.
  const odd = shuffle(c.items.filter(isOddity)).slice(0, c.balance.scavenge.oddities);
  const ids = [...c.items.filter((it) => !isOddity(it)), ...odd].flatMap((it) => Array<ItemId>(it.spawnCount).fill(it.id));
  return { pos: { ...c.room.start }, timeLeft: c.balance.scavenge.seconds, loot: ids.map((item, i) => ({ item, ...spots[i]! })), carry: [], stored: [], trips: 0 };
}

export const slotsOf = (ids: ItemId[], c: Content): number => ids.reduce((n, id) => n + c.items.find((x) => x.id === id)!.slots, 0);

/** Món gần chân nhất trong tầm với. */
export function nearest(g: Scavenge, c: Content): Scavenge["loot"][number] | undefined {
  const d = (l: Point) => Math.hypot(l.x - g.pos.x, l.y - g.pos.y);
  return g.loot.filter((l) => d(l) <= c.balance.scavenge.pickupRadius).sort((a, b) => d(a) - d(b))[0];
}

/** Trả false nếu tay không đủ slot. */
export function grab(g: Scavenge, c: Content): boolean {
  const l = nearest(g, c);
  if (!l) return true;
  if (slotsOf([...g.carry, l.item], c) > c.balance.scavenge.carrySlots) return false;
  g.loot.splice(g.loot.indexOf(l), 1);
  g.carry.push(l.item);
  return true;
}

/** Càng nhiều slot trên tay càng chậm. */
export const speedOf = (g: Scavenge, c: Content): number => c.balance.scavenge.moveSpeed * (1 - c.balance.scavenge.encumbrance * slotsOf(g.carry, c));

export const ease = (v: number): number => ((v = Math.max(0, Math.min(1, v))), v * v * (3 - 2 * v));

/** Độ sáng 0..1 của chùm đèn pin tại khoảng cách dist, lệch angle so với tâm chùm. */
export function beamAt(dist: number, angle: number, c: Content): number {
  const { beamLength, beamHalfAngle } = c.balance.scavenge.light;
  return ease((beamHalfAngle - Math.abs(angle)) / (beamHalfAngle * 0.6)) * ease((1 - dist / beamLength) / 0.55);
}

/** Độ sáng 0..1 tại p khi nhân vật đứng ở from và rọi về hướng aim. */
export function lightAt(from: Point, aim: number, p: Point, c: Content): number {
  const { haloRadius, doorRadius } = c.balance.scavenge.light;
  const d = c.room.door;
  const dist = Math.hypot(p.x - from.x, p.y - from.y);
  const turn = Math.atan2(p.y - from.y, p.x - from.x) - aim;
  return Math.max(
    beamAt(dist, Math.atan2(Math.sin(turn), Math.cos(turn)), c),
    ease((1 - dist / haloRadius) / 0.6),
    ease((1 - Math.hypot(p.x - d.x, p.y - d.y - d.h / 2) / doorRadius) / 0.6),
  );
}

/** Tiến dt giây, tự chia nhỏ để không xuyên vật cản. dirX, dirY là -1, 0 hoặc 1. */
export function step(g: Scavenge, dirX: number, dirY: number, dt: number, c: Content): void {
  const { maxStep, hitbox } = c.balance.scavenge;
  const len = Math.hypot(dirX, dirY) || 1;
  for (let left = Math.min(dt, g.timeLeft); left > 1e-9; left -= maxStep) {
    const dist = (speedOf(g, c) * Math.min(left, maxStep)) / len;
    g.pos = moveSlide(c.room, g.pos, dirX * dist, dirY * dist, hitbox);
    if (g.carry.length && overlaps(g.pos, hitbox, c.room.door)) {
      g.stored.push(...g.carry);
      g.carry = [];
      g.trips++;
    }
  }
  g.timeLeft = Math.max(0, g.timeLeft - dt);
}
