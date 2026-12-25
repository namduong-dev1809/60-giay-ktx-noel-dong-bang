import assert from "node:assert/strict";
import { test } from "node:test";
import { atDoor, blocked, grab, lightAt, moveSlide, nearest, newScavenge, reachable, sees, speedOf, step } from "../src/scavengeSim.ts";
import { realContent } from "./content.ts";
import type { Content } from "../src/types.ts";

const c = realContent();
const hit = c.balance.scavenge.hitbox;

test("đi chéo vào tường thì trượt dọc tường", () => {
  const room = { ...c.room, obstacles: [{ x: 100, y: 0, w: 50, h: 600, label: "x", color: "x" }] };
  const p = moveSlide(room, { x: 90, y: 100 }, 5, 5, hit);
  assert.deepEqual(p, { x: 92, y: 105 });
  assert.deepEqual(moveSlide(room, p, 5, 5, hit), { x: 92, y: 110 });
});

test("đi ngẫu nhiên lâu không bao giờ lọt vào vật cản hay kẹt", () => {
  const g = newScavenge(c, 7);
  g.timeLeft = Infinity;
  let r = 1;
  const rnd = () => ((r = (r * 48271) % 2147483647) % 3) - 1;
  for (let i = 0; i < 4000; i++) {
    const dx = rnd(), dy = rnd();
    for (let k = 0; k < 10; k++) step(g, dx, dy, 1 / 60, c);
    assert.ok(!blocked(c.room, g.pos, hit), `kẹt ở ${g.pos.x},${g.pos.y}`);
  }
  assert.ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, y]) => !blocked(c.room, { x: g.pos.x + x!, y: g.pos.y + y! }, hit)));
});

test("tay đầy thì không nhặt, về cửa thì cất, hết giờ thì dừng", () => {
  const g = newScavenge(c, 1);
  g.loot = Array.from({ length: 5 }, () => ({ item: "mi-goi", ...g.pos }));
  for (let i = 0; i < 4; i++) assert.ok(grab(g, c));
  assert.equal(grab(g, c), false);
  step(g, -1, 0, 1, c);
  assert.equal(g.stored.length, 4);
  assert.equal(g.trips, 1);
  step(g, 1, 0, 1000, c);
  assert.equal(g.timeLeft, 0);
  const at = { ...g.pos };
  step(g, -1, 0, 1, c);
  assert.deepEqual(g.pos, at);
});

test("cầm càng nhiều slot càng chậm, cất xong nhanh lại", () => {
  const g = newScavenge(c, 1);
  const { moveSpeed, encumbrance } = c.balance.scavenge;
  assert.equal(speedOf(g, c), moveSpeed);
  g.carry = ["laptop", "mi-goi"]; // 2 + 1 slot
  assert.equal(speedOf(g, c), moveSpeed * (1 - 3 * encumbrance));
  const slow = { ...g, pos: { x: 100, y: 320 } };
  step(slow, 1, 0, 0.1, c);
  assert.ok(Math.abs(slow.pos.x - 100 - speedOf(g, c) * 0.1) < 0.01);
  step(g, -1, 0, 1, c);
  assert.equal(speedOf(g, c), moveSpeed);
});

test("đèn pin chỉ sáng phía trước, thảm cất đồ luôn sáng", () => {
  const me = { x: 500, y: 200 };
  assert.ok(lightAt(me, 0, { x: 620, y: 200 }, c) > 0.9);
  assert.equal(lightAt(me, 0, { x: 380, y: 200 }, c), 0);
  assert.ok(lightAt(me, Math.PI, { x: 380, y: 200 }, c) > 0.9);
  assert.equal(lightAt(me, 0, { x: 500 + c.balance.scavenge.light.beamLength + 1, y: 200 }, c), 0);
  assert.ok(lightAt(me, 0, { x: c.room.door.x + 10, y: c.room.door.y + 50 }, c) > 0.9);
});

test("mọi món trong tầm với đều nằm trong quầng sáng quanh người", () => {
  const me = { x: 500, y: 200 };
  assert.ok(lightAt(me, 0, { x: 500 - c.balance.scavenge.pickupRadius, y: 200 }, c) > 0.5);
});

test("vách chắn tầm nhìn và tầm với, đồ nội thất thì không", () => {
  const wall = { x: 100, y: 0, w: 16, h: 100, label: "Vách thử", color: "#fff" };
  const room = { ...c.room, obstacles: [wall] };
  const me = { x: 92, y: 50 }, there = { x: 118, y: 50 };
  assert.equal(sees(room, me, there), false);
  assert.equal(sees(room, there, me), false);
  assert.equal(sees(room, me, { x: 92, y: 300 }), true); // đi dọc vách
  assert.equal(sees(room, { x: 92, y: 120 }, { x: 118, y: 120 }), true); // qua khe cửa
  assert.equal(sees({ ...room, obstacles: [{ ...wall, label: "Bàn" }] }, me, there), true);
  const g = { ...newScavenge(c, 1), pos: me, loot: [{ item: "mi-goi", ...there }] };
  assert.equal(nearest(g, { ...c, room }), undefined);
  assert.equal(nearest(g, { ...c, room: { ...room, obstacles: [] } }), g.loot[0]);
});

test("mọi góc phòng đều đi tới được qua các ô cửa", () => {
  const walk = new Set(reachable(c.room, hit).map((p) => `${Math.floor(p.x / 40)},${Math.floor(p.y / 40)}`));
  for (const [name, x, y] of [["ngủ", 340, 270], ["gác", 900, 240], ["bếp", 850, 500], ["cửa", 240, 100]] as const) assert.ok(walk.has(`${Math.floor(x / 40)},${Math.floor(y / 40)}`), name);
});

test("laptop không bao giờ nằm trên gác lửng", () => {
  const loft = c.room.floors.find((f) => f.kind === "loft")!;
  const spots = new Set<string>();
  for (let seed = 1; seed <= 1000; seed++) {
    const g = newScavenge(c, seed);
    const [l, ...more] = g.loot.filter((x) => x.item === c.balance.work.requiresItem);
    assert.equal(more.length, 0);
    assert.ok(!(l!.x >= loft.x && l!.y < loft.y + loft.h), `seed ${seed}: ${l!.x},${l!.y}`);
    spots.add(`${l!.x},${l!.y}`);
  }
  assert.equal(spots.size, 21); // mọi chỗ ở tầng dưới đều có thể có
});

const oddIds = (x: Content) => x.items.filter((it) => it.kind === "tool" && it.oddity).map((it) => it.id);

test("mỗi ván rải đúng số món đồ lạ, không trùng, và ván nào cũng khác", () => {
  const all = new Set(oddIds(c));
  assert.equal(all.size, 8);
  const count: Record<string, number> = {};
  const sets = new Set<string>();
  for (let seed = 1; seed <= 2000; seed++) {
    const g = newScavenge(c, seed);
    const odd = g.loot.map((l) => l.item).filter((id) => all.has(id));
    assert.equal(odd.length, c.balance.scavenge.oddities);
    assert.equal(new Set(odd).size, odd.length);
    assert.equal(new Set(g.loot.map((l) => `${l.x},${l.y}`)).size, g.loot.length, "hai món không chung một chỗ");
    for (const id of odd) count[id] = (count[id] ?? 0) + 1;
    sets.add(odd.sort().join());
  }
  assert.equal(sets.size, 56); // đủ mọi cách chọn 3 trong 8
  for (const id of all) assert.ok(count[id]! > 600 && count[id]! < 900, `${id}: ${count[id]}/2000`);
});

test("đồ lạ không đổi số lượng hay vị trí của đồ thường", () => {
  const none = realContent();
  none.balance.scavenge.oddities = 0;
  for (let seed = 1; seed <= 50; seed++) {
    const odd = new Set(oddIds(c));
    assert.deepEqual(newScavenge(c, seed).loot.filter((l) => !odd.has(l.item)), newScavenge(none, seed).loot);
  }
});

test("đứng sát cửa lúc hết giờ là kịp, đứng xa là kẹt ngoài", () => {
  const g = newScavenge(c, 7), { door } = c.room;
  const at = (dx: number) => atDoor({ ...g, pos: { x: door.x + door.w + dx, y: door.y + door.h / 2 } }, c);
  assert.ok(at(-10) && at(c.balance.scavenge.pickupRadius));
  assert.ok(!at(c.balance.scavenge.pickupRadius + hit.w));
});
