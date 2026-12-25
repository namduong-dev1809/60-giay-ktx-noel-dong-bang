import assert from "node:assert/strict";
import { test } from "node:test";
import { check, choose, endDay, newGame, pickEnding, planError, startJournal } from "../src/rules.ts";
import type { Content, DayAction, DayPlan, GameState } from "../src/types.ts";
import { realContent } from "./content.ts";

const plan = (s: GameState, o: { eat?: boolean; drink?: boolean; action?: DayAction; heat?: boolean } = {}): DayPlan => ({
  heat: o.heat ?? false,
  survivors: Object.fromEntries(s.survivors.map((x) => [x.id, { eat: o.eat ?? false, drink: o.drink ?? false, action: o.action ?? "rest" }])),
});
/** Content không có event, vào thẳng ngày 1 với kho cho trước. */
function quiet(res: Partial<GameState["resources"]> = {}, items: string[] = [], tweak: (c: Content) => void = () => {}) {
  const c = realContent();
  c.events = [];
  tweak(c);
  const s = startJournal(newGame(c, 1), items, c);
  Object.assign(s.resources, res);
  return { c, s };
}

test("startJournal đổi đồ thành kho, đếm tool một lần", () => {
  const { s } = quiet({}, ["mi-goi", "mi-goi", "binh-nuoc", "laptop", "laptop"]);
  assert.deepEqual(s.resources, { food: 2, water: 1, power: 0 });
  assert.deepEqual(s.items, ["laptop"]);
  assert.equal(s.phase, "journal");
});

test("một ngày đủ khẩu phần, sưởi, cả ba làm đồ án", () => {
  const { c, s } = quiet({ food: 3, water: 3, power: 2 }, ["laptop"]);
  const n = endDay(s, plan(s, { eat: true, drink: true, heat: true, action: "work" }), c);
  assert.deepEqual(n.resources, { food: 0, water: 0, power: 0 });
  assert.deepEqual(n.survivors[0]!.stats, { satiety: 80, hydration: 70, warmth: 80 }); // hồi bị chặn ở 100 trước khi trừ
  assert.equal(n.progress, 30);
  assert.equal(n.day, 2);
  assert.equal(s.day, 1, "không sửa state cũ");
});

test("người kiệt sức chỉ làm được nửa năng suất", () => {
  const { c, s } = quiet({ power: 1 }, ["laptop"]);
  s.survivors[0]!.stats.hydration = 29;
  assert.equal(endDay(s, plan(s, { action: "work" }), c).progress, 25);
});

test("chăn và áo mưa giảm mất nhiệt", () => {
  const only = (s: GameState) => {
    const p = plan(s);
    p.survivors.nam!.action = "expedition";
    return p;
  };
  const noLoot = (c: Content) => void (c.balance.expedition.outcomes = [{ weight: 1, conditions: [], text: "x", effects: [] }]);
  const a = quiet({}, [], noLoot);
  const b = quiet({}, ["chan-bong", "ao-mua"], noLoot);
  assert.deepEqual(endDay(a.s, only(a.s), a.c).survivors.map((x) => x.stats.warmth), [40, 65, 65]);
  assert.deepEqual(endDay(b.s, only(b.s), b.c).survivors.map((x) => x.stats.warmth), [62, 72, 72]);
});

test("planError chặn thiếu kho, thiếu laptop, quá số người ra ngoài", () => {
  const { c, s } = quiet({ power: 1 });
  assert.match(planError(s, plan(s, { eat: true }), c)!, /mì/);
  assert.match(planError(s, plan(s, { action: "work" }), c)!, /laptop/);
  assert.match(planError(s, plan(s, { action: "expedition" }), c)!, /1 người/);
  assert.equal(planError(s, plan(s, { heat: true }), c), null);
  assert.throws(() => endDay(s, plan(s, { eat: true }), c));
});

test("không ăn uống: cả ba gục cuối ngày 3, game kết thúc sớm", () => {
  let { c, s } = quiet();
  for (let i = 0; i < 3; i++) s = endDay(s, plan(s), c);
  assert.equal(s.phase, "ended");
  assert.equal(s.day, 3);
  assert.equal(s.ending, "guc-het");
});

test("số ngày đọc từ balance.json", () => {
  for (const days of [1, 2, 7]) {
    let { c, s } = quiet({ food: 99, water: 99, power: 99 }, [], (x) => void (x.balance.totalDays = days));
    let nights = 0;
    while (s.phase === "journal") (s = endDay(s, plan(s, { eat: true, drink: true, heat: true }), c)), nights++;
    assert.equal(nights, days);
    assert.equal(s.ending, "song-ma-rot-mon");
  }
});

test("mức kho tối thiểu trong SPEC (3 mì, 6 nước, 5 pin, laptop) đạt ending tốt nhất", () => {
  let { c, s } = quiet({ food: 3, water: 6, power: 5 }, ["laptop"]);
  // Uống ngày 2 và 4, ăn ngày 3, sưởi ngày 2, làm việc các ngày còn lại.
  for (let d = 1; d <= 5; d++) s = endDay(s, plan(s, { drink: d === 2 || d === 4, eat: d === 3, heat: d === 2, action: d === 2 ? "rest" : "work" }), c);
  assert.equal(s.progress, 100);
  assert.equal(s.ending, "noel-tron-ven");
});

test("ending xét theo priority", () => {
  const { c, s } = quiet();
  s.progress = 100;
  assert.equal(pickEnding(s, c).id, "noel-tron-ven");
  s.survivors[0]!.collapsed = true;
  assert.equal(pickEnding(s, c).id, "nop-bai-thieu-nguoi");
  s.survivors.forEach((x) => (x.collapsed = true));
  assert.equal(pickEnding(s, c).id, "guc-het");
});

test("condition: not, any, min bỏ qua người đã gục", () => {
  const { s } = quiet({ water: 2 }, ["laptop"]);
  assert.ok(check({ not: { hasItem: "ao-mua" } }, s));
  assert.ok(check({ any: [{ flag: "x" }, { var: "res.water", op: "==", value: 2 }] }, s));
  Object.assign(s.survivors[0]!, { collapsed: true, stats: { satiety: 0, hydration: 0, warmth: 0 } });
  assert.ok(check({ var: "min.satiety", op: ">=", value: 70 }, s));
});

test("event chain: cho nước ngày 1 thì hàng xóm trả ơn ngày 3, mỗi event một lần", () => {
  const c = realContent();
  c.events = c.events.filter((e) => ["hang-xom-go-cua", "hang-xom-tra-on", "sap-nguon"].includes(e.id));
  let s = startJournal(newGame(c, 1), Array(9).fill("binh-nuoc"), c);
  assert.equal(s.currentEvent, "hang-xom-go-cua"); // event random duy nhất đủ điều kiện khi chưa có laptop
  assert.throws(() => endDay(s, plan(s), c), /Chưa thể/);
  s = choose(s, "cho-nuoc", c);
  assert.equal(s.resources.water, 8);
  assert.equal(s.flags["da-giup-hang-xom"], true);
  s = endDay(s, plan(s, { drink: true }), c);
  assert.equal(s.currentEvent, null);
  s = endDay(s, plan(s), c);
  assert.equal(s.currentEvent, "hang-xom-tra-on");
  s = choose(s, "lay-pin", c);
  assert.equal(s.resources.power, 2);
  assert.deepEqual(s.scheduled, []);
});

test("choose từ chối lựa chọn bị khoá", () => {
  const c = realContent();
  c.events = c.events.filter((e) => e.id === "hang-xom-go-cua");
  const s = startJournal(newGame(c, 1), [], c);
  assert.throws(() => choose(s, "cho-nuoc", c), /không hợp lệ/);
});

test("cùng seed cho cùng kết quả", () => {
  const run = () => {
    let { c, s } = quiet({ food: 9, water: 9 });
    const p = plan(s);
    p.survivors.nam!.action = "expedition";
    return endDay(s, p, c);
  };
  assert.deepEqual(run(), run());
});

/** Content chỉ còn một event, vừa mở ra ở ngày 1. */
function only(id: string, items: string[] = [], tweak: (s: GameState) => void = () => {}) {
  const c = realContent();
  c.events = c.events.filter((e) => e.id === id);
  const s = startJournal(newGame(c, 1), items, { ...c, events: [] });
  tweak(s);
  return { c, s: { ...s, currentEvent: id } };
}
const texts = (s: GameState, choice: string, c: Content) =>
  new Set(Array.from({ length: 200 }, (_, i) => choose({ ...s, rngState: i * 7919 }, choice, c).journal.at(-1)!.text));

test("condition alive và streak: người đã gục thì cả hai đều sai", () => {
  const { s } = quiet();
  const minh = s.survivors[1]!;
  minh.streaks.hungry = 2;
  assert.ok(check({ alive: "minh" }, s));
  assert.ok(check({ streak: "hungry", who: "minh", days: 2 }, s));
  assert.ok(!check({ streak: "hungry", who: "minh", days: 3 }, s));
  assert.ok(!check({ streak: "work", who: "minh", days: 1 }, s));
  assert.ok(!check({ streak: "hungry", who: "nam", days: 1 }, s));
  minh.collapsed = true;
  assert.ok(!check({ alive: "minh" }, s));
  assert.ok(!check({ streak: "hungry", who: "minh", days: 1 }, s));
});

test("streak đếm ngày liền: chỉ tính nhịn khi có người khác ăn, đứt là về 0", () => {
  const { c, s } = quiet({ food: 9, water: 9, power: 9 }, ["laptop"]);
  const p = plan(s, { drink: true });
  p.survivors.nam = { eat: true, drink: true, action: "work" };
  const d1 = endDay(s, p, c);
  const d2 = endDay(d1, p, c);
  assert.deepEqual(d2.survivors.map((x) => x.streaks), [{ hungry: 0, work: 2 }, { hungry: 2, work: 0 }, { hungry: 2, work: 0 }]);
  const d3 = endDay(d2, plan(d2, { drink: true }), c); // không ai ăn thì không ai bị ra rìa
  assert.deepEqual(d3.survivors.map((x) => x.streaks), Array(3).fill({ hungry: 0, work: 0 }));
  assert.equal(d1.survivors[1]!.streaks.hungry, 1, "không sửa state cũ");
});

test("kết quả theo hoàn cảnh: có mèo thì mới có cảnh mèo vồ kẻ trộm", () => {
  const { c, s } = only("ke-trom-mo-cua");
  const cat = (t: Set<string>) => [...t].some((x) => x.includes("mèo mướp phóng"));
  assert.equal(cat(texts(s, "la-lon-chan-cua", c)), false);
  assert.equal(cat(texts({ ...s, flags: { "meo-o-lai": true } }, "la-lon-chan-cua", c)), true);
});

test("kết quả nhắc tên người đã gục không bao giờ được bốc", () => {
  const { c, s } = only("tieng-nhai-trong-dem", ["mi-goi"]);
  const chan = (t: Set<string>) => [...t].some((x) => x.includes("Chân"));
  assert.equal(chan(texts(s, "gia-vo-ngu", c)), true);
  s.survivors[2]!.collapsed = true;
  assert.equal(chan(texts(s, "gia-vo-ngu", c)), false);
});

test("thù dai: bỏ đói Minh thì hôm sau có chuyện, chia đều thì không", () => {
  const next = (chance: number, minhEats: boolean) => {
    const { c, s } = quiet({ food: 9, water: 9 }, [], (x) => {
      x.balance.grudgeChance = chance;
      x.events = realContent().events.filter((e) => ["tieng-nhai-trong-dem", "loa-keo-hang-xom"].includes(e.id));
    });
    s.currentEvent = null;
    s.seenEvents = [];
    const p = plan(s, { eat: true });
    p.survivors.minh!.eat = minhEats;
    return endDay(s, p, c).currentEvent;
  };
  assert.equal(next(1, false), "tieng-nhai-trong-dem");
  assert.equal(next(1, true), "loa-keo-hang-xom");
  assert.equal(next(0, false), "loa-keo-hang-xom");
});

test("event hẹn trước vẫn đứng trước event thù dai", () => {
  const { c, s } = quiet({ food: 9 }, [], (x) => {
    x.balance.grudgeChance = 1;
    x.events = realContent().events.filter((e) => ["tieng-nhai-trong-dem", "hang-xom-tra-on"].includes(e.id));
  });
  s.scheduled = [{ event: "hang-xom-tra-on", day: 2 }];
  const p = plan(s, { eat: true });
  p.survivors.minh!.eat = false;
  assert.equal(endDay(s, p, c).currentEvent, "hang-xom-tra-on");
});
