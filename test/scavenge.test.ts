import assert from "node:assert/strict";
import { test } from "node:test";
import { blocked, grab, moveSlide, newScavenge, step } from "../src/scavengeSim.ts";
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
