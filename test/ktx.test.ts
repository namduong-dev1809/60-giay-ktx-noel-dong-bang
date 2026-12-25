import assert from "node:assert/strict";
import { test } from "node:test";
import { choose, endDay, home, newGame, startJournal, suggestPlan } from "../src/rules.ts";
import type { GameState } from "../src/types.ts";
import { realContent } from "./content.ts";

const c = realContent();
const start = (items: string[] = []) => startJournal(newGame(c, 7), items, c);
const at = (event: string, patch: (s: GameState) => void = () => {}) => {
  const s = start(["laptop", ...Array(6).fill("mi-goi"), ...Array(9).fill("binh-nuoc")]);
  s.currentEvent = event;
  patch(s);
  return s;
};

test("sendOut: người đi vắng đúng số ngày, không ăn uống ở phòng, rồi về", () => {
  const s = choose(at("moi-phong-mot-nguoi"), "cu-nam", c);
  const nam = s.survivors[0]!;
  assert.deepEqual(nam.away, { days: 1, left: 1, errand: true });
  assert.equal(nam.stats.warmth, at("moi-phong-mot-nguoi").survivors[0]!.stats.warmth - c.balance.expedition.warmthCost);
  assert.equal(home(s).length, 2);
  const next = endDay(s, suggestPlan(s, c), c);
  assert.equal(next.survivors[0]!.away, null);
  assert.ok(next.journal.some((j) => /^Nam về sau 1 ngày(, mang theo [^.]+)?\.$/.test(j.text)));
});

test("sendOut không đẩy người cuối cùng ở phòng, cũng không đẩy người đang đi vắng", () => {
  const force = realContent();
  const ev = force.events.find((e) => e.id === "moi-phong-mot-nguoi")!;
  const go = (patch: (s: GameState) => void) => choose(at(ev.id, patch), "cu-nam", { ...force, events: [{ ...ev, choices: ev.choices.map((x) => ({ ...x, conditions: [] })) }] });
  const alone = go((s) => (s.survivors[1]!.collapsed = s.survivors[2]!.collapsed = true));
  assert.equal(alone.survivors[0]!.away, null);
  const gone = go((s) => (s.survivors[0]!.away = { days: 4, left: 3 }));
  assert.deepEqual(gone.survivors[0]!.away, { days: 4, left: 3 });
});

test("event có sendOut luôn để lại ít nhất một người ở phòng, đi đường không ai gục", () => {
  let sent = 0;
  for (const e of c.events) for (const ch of e.choices) {
    if (!ch.outcomes.some((o) => o.effects.some((f) => f.type === "sendOut"))) continue;
    for (let seed = 0; seed < 30; seed++) {
      const s = choose(at(e.id, (x) => {
        x.rngState = seed;
        x.items.push("ao-mua");
        x.survivors.forEach((y) => (y.stats = { satiety: 20, hydration: 20, warmth: 20 }));
      }), ch.id, c);
      if (s.survivors.some((x) => x.away)) sent++;
      assert.ok(home(s).length >= 2);
      assert.ok(s.survivors.every((x) => !x.collapsed));
    }
  }
  assert.ok(sent > 100);
});

test("mở đầu ngày 1 nói đúng đồ đã gom", () => {
  const text = (...items: string[]) => start(items).journal[0]!.text;
  for (const s of [text(), text("laptop")]) assert.ok(s.startsWith(c.opening.story));
  assert.match(text(), /quên béng cái laptop.*Mì không có một gói, nước không có một bình/);
  assert.match(text("laptop", "mi-goi"), /kịp vớ cái laptop.*không có lấy một bình nước/);
  assert.match(text("binh-nuoc"), /mì thì quên sạch/);
  assert.match(text("mi-goi", "binh-nuoc", "loa-keo-keo"), /loa kẹo kéo/);
  assert.match(text("mi-goi", "binh-nuoc"), /chia ba thì ít/);
});

test("quên laptop thì mượn được phòng bên, cách nào cũng mất gì đó", () => {
  const lent = (id: string) => choose(at("phong-ben-du-laptop", (s) => {
    s.items = [];
    s.resources = { food: 2, water: 2, power: 1 };
  }), id, c);
  for (const id of ["doi-hai-goi-mi", "doi-cuc-sac", "tra-cong"]) assert.ok(lent(id).items.includes("laptop"), id);
  assert.equal(lent("doi-hai-goi-mi").resources.food, 0);
  assert.equal(lent("doi-cuc-sac").resources.power, 0);
  assert.ok(lent("tra-cong").survivors.every((x) => x.stats.warmth === 68 && x.stats.hydration === 58));
  assert.ok(!lent("thoi-khoi").items.includes("laptop"));
});
