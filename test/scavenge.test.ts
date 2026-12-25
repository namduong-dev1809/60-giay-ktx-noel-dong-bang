import assert from "node:assert/strict";
import { test } from "node:test";
import { blocked, grab, lightAt, moveSlide, newScavenge, speedOf, step } from "../src/scavengeSim.ts";
import { realContent } from "./content.ts";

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
