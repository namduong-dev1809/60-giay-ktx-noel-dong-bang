import assert from "node:assert/strict";
import { test } from "node:test";
import { check, choose, endDay, home, newGame, nightCold, pickEnding, planCost, planError, startJournal, suggestPlan } from "../src/rules.ts";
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
  const b = c.balance;
  b.quietChance = 0;
  // Số cố định cho test luật, để chỉnh cân bằng trong balance.json không làm gãy test.
  b.decay = { satiety: 8, hydration: 12, warmth: 9 };
  b.heat.warmthGain = 30;
  Object.assign(b.work, { powerCost: 1, progress: 10, warmthCost: 2 });
  Object.assign(b.expedition, { warmthCost: 15, roadDecay: 0.5, bareRisk: 1 });
  Object.assign(b.sick, { coldChance: 0, tripChance: 0, spreadChance: 0 });
  Object.assign(b.stress, { workChance: 0, indoorChance: 0, gloomChance: 0 });
  for (const x of b.characters) x.trait = { text: "x" };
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
  assert.deepEqual(n.survivors[0]!.stats, { satiety: 92, hydration: 88, warmth: 89 }); // hồi bị chặn ở 100 trước khi trừ
  assert.equal(n.progress, 30);
  assert.equal(n.day, 2);
  assert.equal(s.day, 1, "không sửa state cũ");
});

test("người kiệt sức chỉ làm được nửa năng suất", () => {
  const { c, s } = quiet({ power: 1 }, ["laptop"]);
  s.survivors[0]!.stats.hydration = 29;
  assert.equal(endDay(s, plan(s, { action: "work" }), c).progress, 25);
});

const NOTHING = { weight: 1, conditions: [], text: "x", effects: [], noLoot: true as const };
/** Chỉ một người đi, chuyến dài đúng `days` ngày, về tay không trừ khi tweak khác. */
const trip = (days: number, items: string[] = [], tweak: (c: Content) => void = () => {}) =>
  quiet({ food: 9, water: 9, power: 9 }, items, (c) => {
    c.balance.expedition.days = { min: days, max: days };
    c.balance.expedition.outcomes = [NOTHING];
    tweak(c);
  });
const send = (s: GameState, who = "nam") => {
  const p = plan(s);
  p.survivors[who]!.action = "expedition";
  return p;
};

test("chăn và áo mưa giảm mất nhiệt", () => {
  const a = trip(2), b = trip(2, ["chan-bong", "ao-mua"]);
  assert.deepEqual(endDay(a.s, send(a.s), a.c).survivors.map((x) => x.stats.warmth), [60.5, 71, 71]); // 80 - 15 - nửa của 9
  // Áo mưa để ở phòng thì không giúp gì cho người đi, phải mang theo mới đỡ lạnh.
  assert.deepEqual(endDay(b.s, send(b.s), b.c).survivors.map((x) => x.stats.warmth), [60.5, 74, 74]);
  const packed = send(b.s);
  packed.survivors.nam!.gear = "ao-mua";
  assert.deepEqual(endDay(b.s, packed, b.c).survivors.map((x) => x.stats.warmth), [70.5, 74, 74]);
});

test("đi ba ngày: vắng phòng, không ăn, không làm việc được, về kèm đồ theo số ngày", () => {
  let { c, s } = trip(3, [], (x) => {
    x.balance.expedition.outcomes = [{ weight: 1, conditions: [], text: "x", effects: [] }];
    Object.assign(x.balance.expedition.loot, { perDay: 2, weights: { food: 1, water: 0, power: 0 } });
  });
  s = endDay(s, send(s), c);
  assert.deepEqual(home(s).map((x) => x.id), ["minh", "chan"]);
  assert.ok(!check({ alive: "nam" }, s));
  assert.ok(check({ var: "aliveCount", op: "==", value: 2 }, s));
  assert.match(planError(s, send(s, "minh"), c)!, /Cùng lúc chỉ 1/);
  assert.equal(planCost(s, plan(s, { eat: true }), c).food, 2);
  s = endDay(s, plan(s), c);
  assert.equal(home(s).length, 2);
  s = endDay(s, plan(s), c);
  assert.equal(home(s).length, 3);
  assert.equal(s.resources.food, 9 + 6);
  assert.deepEqual(s.journal.find((j) => j.text.startsWith("Nam về sau 3 ngày.")), { day: 4, text: "Nam về sau 3 ngày. x", changes: [{ what: "food", delta: 6 }] });
});

test("đồ kiếm được giảm dần sau ngày fadeFrom, không dưới mức min", () => {
  const haul = (day: number) => {
    const { c, s } = trip(1, [], (x) => {
      x.balance.expedition.outcomes = [{ weight: 1, conditions: [], text: "x", effects: [] }];
      Object.assign(x.balance.expedition.loot, { perDay: 100, weights: { food: 1, water: 0, power: 0 } });
    });
    s.day = day;
    return endDay(s, send(s), c).resources.food - 9;
  };
  assert.deepEqual([15, 35, 500].map(haul), [100, 80, 40]);
});

test("không ai gục trên đường, kể cả gặp chuyện xui lúc về", () => {
  let { c, s } = trip(4, [], (x) => (x.balance.expedition.outcomes = [{ ...NOTHING, effects: [{ type: "stat", stat: "warmth", target: "actor", delta: -20 }] }]));
  s.survivors[0]!.stats = { satiety: 12, hydration: 5, warmth: 14 };
  s = endDay(s, send(s), c);
  assert.equal(home(s).length, 2);
  while (home(s).length < 3) s = endDay(s, plan(s), c);
  assert.deepEqual(s.survivors[0]!.stats, { satiety: 10, hydration: 5, warmth: 10 });
});

test("phòng trống: các ngày tự trôi tới khi có người về", () => {
  let { c, s } = trip(4);
  s.survivors[1]!.collapsed = s.survivors[2]!.collapsed = true;
  s = endDay(s, send(s), c);
  assert.equal(s.day, 5);
  assert.equal(home(s).length, 1);
});

test("càng về sau càng lạnh, có chặn trên", () => {
  const { c, s } = quiet();
  assert.deepEqual([1, 14, 15, 45, 900].map((day) => nightCold({ ...s, day }, c)), [9, 9, 10, 12, 18]);
});

test("planError chặn thiếu kho, thiếu laptop, quá số người ra ngoài", () => {
  const { c, s } = quiet({ power: 1 });
  assert.match(planError(s, plan(s, { eat: true }), c)!, /mì/);
  assert.match(planError(s, plan(s, { action: "work" }), c)!, /laptop/);
  assert.match(planError(s, plan(s, { action: "expedition" }), c)!, /chỉ 1 người/);
  assert.equal(planError(s, plan(s, { heat: true }), c), null);
  assert.throws(() => endDay(s, plan(s, { eat: true }), c));
});

test("bỏ mặc cả ba: gục hết trong 6 ngày, game kết thúc", () => {
  let { c, s } = quiet();
  for (let i = 0; i < 6; i++) s = endDay(s, plan(s), c);
  assert.equal(s.phase, "ended");
  assert.equal(s.day, 6);
  assert.equal(s.ending, "quen-laptop");
});

test("không có giới hạn ngày: đủ đồ thì sống qua ngày 200", () => {
  let { c, s } = quiet({ food: 9999, water: 9999, power: 9999 });
  for (let i = 0; i < 200; i++) s = endDay(s, plan(s, { eat: true, drink: true, heat: true }), c);
  assert.equal(s.phase, "journal");
  assert.equal(s.day, 201);
});

/** Đứng trước cổng: chọn lên xe cứu hộ. */
const rescue = (s: GameState, c: Content) => {
  c.events = realContent().events;
  return choose({ ...s, currentEvent: "cuu-ho-toi-cong" }, "len-xe", c);
};

test("được cứu thì ván kết thúc ngay, không cần đồ án hay laptop; đủ người là thắng, thiếu người là một phần", () => {
  const { c, s } = quiet();
  const end = (flags: Record<string, boolean>, down = 0) => rescue({ ...s, flags, survivors: s.survivors.map((x, i) => ({ ...x, collapsed: i < down })) }, c).ending;
  assert.equal(end({ "cuu-ho-da-ghi-ten": true }), "song-truoc-hoc-sau");
  assert.equal(end({ "da-nop-bai": true }), "noel-tron-ven");
  assert.equal(end({ "da-nop-bai": true }, 1), "nop-bai-thieu-nguoi");
  assert.equal(end({ "cuu-ho-da-ghi-ten": true }, 2), "song-ma-rot-mon");
  assert.equal(end({ "cuu-ho-da-ghi-ten": true, "hoi-nhin-doi-noi-day": true }, 1), "noi-day-vi-mi");
});

test("được cứu lúc có người đang đi vắng: người ấy vẫn được tính", () => {
  let { c, s } = trip(4);
  s = rescue({ ...endDay(s, send(s), c), flags: { "cuu-ho-da-ghi-ten": true } }, c);
  assert.equal(s.ending, "song-truoc-hoc-sau");
  assert.ok(s.survivors.every((x) => !x.away));
});

test("event gặp lại sau eventCooldown ngày, ngày yên bình có một câu nhật ký", () => {
  let { c, s } = quiet({ food: 999, water: 999, power: 999 });
  c.balance.quietChance = 0;
  c.balance.eventCooldown = 4;
  c.events = realContent().events.filter((e) => e.id === "loa-keo-hang-xom");
  const met: number[] = [];
  for (let i = 0; i < 10; i++) {
    if (s.currentEvent) met.push(s.day), (s = choose(s, c.events[0]!.choices.at(-1)!.id, c));
    else if (s.day > 1) assert.ok(c.quiet.some((q) => s.journal.at(-1)!.text === q.text));
    s = endDay(s, plan(s, { eat: true, drink: true, heat: true }), c);
  }
  assert.deepEqual(met, [2, 6, 10]);
  c.balance.quietChance = 1;
  s.lastSeen = {};
  assert.equal(endDay({ ...s, currentEvent: null }, plan(s), c).currentEvent, null);
});

test("bốc hết event chưa gặp rồi mới lặp lại, trừ event có repeat", () => {
  const met = (repeat: boolean) => {
    let { c, s } = quiet({ food: 999, water: 999, power: 999 });
    c.balance.quietChance = 0;
    c.balance.eventCooldown = 1;
    c.events = realContent().events.filter((e) => e.trigger.type === "random").slice(0, 8).map((e, i) => ({ ...e, conditions: [], trigger: { type: "random" as const, weight: i ? 1 : 999, ...(repeat && !i && { repeat: true as const }) }, choices: [{ id: "x", text: "x", conditions: [], outcomes: [{ weight: 1, text: "x", effects: [] }] }] }));
    const ids: string[] = [];
    for (let i = 0; i < 9; i++) {
      if (s.currentEvent) ids.push(s.currentEvent), (s = choose(s, "x", c));
      s = endDay(s, plan(s, { eat: true, drink: true, heat: true }), c);
    }
    return new Set(ids).size;
  };
  assert.equal(met(false), 8);
  assert.ok(met(true) < 8);
});

test("kế hoạch điền sẵn: chỉ lo người sắp kiệt sức, giữ việc hôm qua, luôn hợp lệ", () => {
  const { c, s } = quiet({ food: 1, water: 1, power: 1 }, ["laptop"]);
  const yesterday = plan(s, { eat: true, action: "work" });
  assert.deepEqual(suggestPlan(s, c, yesterday), plan(s, { action: "work" }));
  s.survivors[0]!.stats.hydration = 40;
  s.survivors[1]!.stats.hydration = 35;
  const p = suggestPlan(s, c, yesterday);
  assert.deepEqual(s.survivors.map((x) => p.survivors[x.id]!.drink), [false, true, false], "thiếu nước thì ưu tiên người khát nhất");
  s.survivors[2]!.stats.warmth = 20;
  const q = suggestPlan(s, c, yesterday); // còn 1 pin: sưởi trước, đồ án sau
  assert.deepEqual([q.heat, q.survivors.nam!.action, planError(s, q, c)], [true, "rest", null]);
  assert.equal(suggestPlan({ ...s, progress: 100, resources: { food: 0, water: 0, power: 9 } }, c, yesterday).survivors.nam!.action, "rest");
});

test("ending xét theo priority", () => {
  const { c, s } = quiet();
  s.progress = 100;
  s.survivors.forEach((x) => (x.collapsed = true));
  assert.equal(pickEnding({ ...s, flags: { "da-nop-bai": true } }, c).id, "nop-roi-ma-khong-kip");
  assert.equal(pickEnding(s, c).id, "xong-bai-ma-chua-nop");
  const lost = (patch: Partial<GameState>) => pickEnding({ ...s, day: 30, progress: 20, items: ["laptop"], ...patch }, c).id;
  assert.equal(lost({}), "guc-het");
  assert.equal(lost({ items: [] }), "quen-laptop");
  assert.equal(lost({ day: 9 }), "guc-ngay-tuan-dau");
  assert.equal(lost({ progress: 70 }), "cuc-pin-cuoi-cung");
  assert.equal(lost({ resources: { food: 3, water: 3, power: 0 } }), "de-danh-toi-cuoi");
  assert.equal(lost({ survivors: s.survivors.map((x) => ({ ...x, sick: { left: 1 } })) }), "ca-phong-cung-sot");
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
  c.balance.quietChance = 0;
  c.events = c.events.filter((e) => ["hang-xom-go-cua", "hang-xom-tra-on", "sap-nguon"].includes(e.id));
  let s = startJournal(newGame(c, 1), Array(9).fill("binh-nuoc"), c);
  assert.equal(s.currentEvent, "hang-xom-go-cua"); // event random duy nhất đủ điều kiện khi chưa có laptop
  assert.throws(() => endDay(s, plan(s), c), /Chưa thể/);
  s = choose(s, "cho-nuoc", c);
  assert.equal(s.resources.water, 9, "sáng mai mới mất");
  assert.equal(s.flags["da-giup-hang-xom"], true);
  s = endDay(s, plan(s, { drink: true }), c);
  assert.equal(s.resources.water, 5);
  assert.equal(s.currentEvent, null);
  s = endDay(s, plan(s), c);
  assert.equal(s.currentEvent, "hang-xom-tra-on");
  s = choose(s, "lay-pin", c);
  assert.equal(s.resources.power, 0, "đồ nhận được sáng mai mới tới");
  assert.equal(endDay(s, plan(s), c).resources.power, 2);
  assert.deepEqual(s.scheduled, []);
});

test("choose từ chối lựa chọn bị khoá", () => {
  const c = realContent();
  c.balance.quietChance = 0;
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

test("streak: chỉ tính nhịn khi có người khác ăn, được ăn mới về 0", () => {
  const { c, s } = quiet({ food: 9, water: 9, power: 9 }, ["laptop"]);
  const p = plan(s, { drink: true });
  p.survivors.nam = { eat: true, drink: true, action: "work" };
  const d1 = endDay(s, p, c);
  const d2 = endDay(d1, p, c);
  assert.deepEqual(d2.survivors.map((x) => x.streaks), [{ hungry: 0, work: 2, indoors: 2 }, { hungry: 2, work: 0, indoors: 2 }, { hungry: 2, work: 0, indoors: 2 }]);
  const d3 = endDay(d2, plan(d2, { drink: true }), c); // không ai ăn thì không ai bị ra rìa thêm
  assert.deepEqual(d3.survivors.map((x) => x.streaks), [{ hungry: 0, work: 0, indoors: 3 }, { hungry: 2, work: 0, indoors: 3 }, { hungry: 2, work: 0, indoors: 3 }]);
  const d4 = endDay(d3, plan(d3, { eat: true }), c);
  assert.ok(d4.survivors.every((x) => x.streaks.hungry === 0));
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

test("thù dai: bỏ đói Minh hai hôm thì có chuyện, chia đều thì không", () => {
  const next = (chance: number, minhEats: boolean) => {
    const { c, s } = quiet({ food: 9, water: 9 }, [], (x) => {
      x.balance.grudgeChance = chance;
      x.events = realContent().events.filter((e) => ["tieng-nhai-trong-dem", "loa-keo-hang-xom"].includes(e.id));
    });
    s.currentEvent = null;
    s.lastSeen = {};
    s.survivors[1]!.streaks.hungry = 1;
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
