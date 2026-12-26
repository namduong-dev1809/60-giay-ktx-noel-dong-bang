import assert from "node:assert/strict";
import { test } from "node:test";
import { check, choose, endDay, lockedOut, newGame, planError, startJournal, suggestPlan } from "../src/rules.ts";
import type { Content, GameState } from "../src/types.ts";
import { validateContent } from "../src/validate.ts";
import { realContent } from "./content.ts";

/** Phòng đủ đồ, không event; mọi xác suất ốm bằng 0 trừ khi tweak khác. */
function room(tweak: (c: Content) => void = () => {}, items: string[] = ["laptop"]) {
  const c = realContent();
  c.balance.quietChance = 1;
  Object.assign(c.balance.sick, { coldChance: 0, tripChance: 0, spreadChance: 0, careNights: { min: 2, max: 2 } });
  Object.assign(c.balance.stress, { workChance: 0, indoorChance: 0, gloomChance: 0 });
  for (const x of c.balance.characters) x.trait = { text: "x" };
  c.balance.expedition.days = { min: 1, max: 1 };
  c.balance.expedition.outcomes = [{ weight: 1, conditions: [], text: "x", effects: [], noLoot: true }];
  tweak(c);
  const s = startJournal(newGame(c, 3), items, c);
  s.resources = { food: 30, water: 30, power: 30 };
  return { c, s };
}
const rest = (s: GameState, c: Content) => {
  const p = suggestPlan(s, c);
  for (const x of Object.values(p.survivors)) x.action = "rest";
  return p;
};

test("ngủ lạnh dưới coldBelow thì ốm, đủ ấm thì không", () => {
  const { c, s } = room((x) => (x.balance.sick.coldChance = 1));
  s.survivors[0]!.stats.warmth = 20;
  const n = endDay(s, { ...rest(s, c), heat: false }, c);
  assert.deepEqual(n.survivors.map((x) => x.sick !== null), [true, false, false]);
  assert.ok(check({ sick: "nam" }, n));
  assert.ok(n.journal.some((j) => j.text.startsWith("Nam lạnh quá")));
});

test("ra ngoài không có đồ giữ ấm thì ốm, mang áo mưa thì không", () => {
  const back = (gear?: string) => {
    const { c, s } = room((x) => (x.balance.sick.tripChance = 1), ["ao-mua"]);
    const p = rest(s, c);
    p.survivors.nam = { ...p.survivors.nam!, action: "expedition", ...(gear && { gear }) };
    return endDay(s, p, c).survivors[0]!;
  };
  assert.ok(back().sick);
  assert.equal(back("ao-mua").sick, null);
});

test("đang ốm thì không làm đồ án, không ra ngoài, hao thêm mỗi đêm", () => {
  const { c, s } = room();
  s.survivors[0]!.sick = { left: 2 };
  for (const action of ["work", "expedition"] as const) {
    const p = rest(s, c);
    p.survivors.nam!.action = action;
    assert.match(planError(s, p, c)!, /Nam đang ốm/);
  }
  const idle = { heat: false, survivors: Object.fromEntries(s.survivors.map((x) => [x.id, { eat: false, drink: false, action: "rest" as const }])) };
  const [nam, minh] = endDay(s, idle, c).survivors;
  assert.equal(minh!.stats.warmth - nam!.stats.warmth, c.balance.sick.decay.warmth);
  assert.equal(nam!.sick!.left, 2, "không chăm thì không đỡ");
});

test("chăm đủ số đêm thì khỏi, uống thuốc thì khỏi ngay và mất thuốc", () => {
  const { c, s } = room();
  s.survivors[0]!.sick = { left: 2 };
  const p = suggestPlan(s, c);
  assert.ok(p.heat && (p.survivors.nam!.eat || p.survivors.nam!.drink), "kế hoạch điền sẵn lo cho người ốm");
  const d1 = endDay(s, p, c);
  assert.equal(d1.survivors[0]!.sick!.left, 1);
  assert.equal(endDay(d1, suggestPlan(d1, c), c).survivors[0]!.sick, null);

  s.items.push("thuoc-cam");
  const q = rest(s, c);
  q.survivors.nam!.medicine = true;
  const cured = endDay(s, q, c);
  assert.equal(cured.survivors[0]!.sick, null);
  assert.ok(!cured.items.includes("thuoc-cam"));
  q.survivors.minh!.medicine = true;
  assert.ok(planError(s, q, c), "người khoẻ thì không uống");
});

test("lây khi phòng lạnh, bật túi sưởi thì không lây", () => {
  const { c, s } = room((x) => (x.balance.sick.spreadChance = 1));
  s.survivors[0]!.sick = { left: 5 };
  s.survivors[1]!.stats.warmth = c.balance.sick.spreadBelow;
  const sick = (heat: boolean) => endDay(s, { ...rest(s, c), heat }, c).survivors.map((x) => x.sick !== null);
  assert.deepEqual(sick(false), [true, true, false]);
  assert.deepEqual(sick(true), [true, false, false]);
});

test("đi ra ngoài thật thì về luôn yếu hơn lúc đi", () => {
  const c = realContent();
  c.balance.quietChance = 1;
  for (let seed = 1; seed <= 200; seed++) {
    let s = startJournal(newGame(c, seed), ["mi-goi"], c);
    const before = { ...s.survivors[0]!.stats };
    const p = suggestPlan(s, c);
    p.survivors.nam = { eat: false, drink: false, action: "expedition" };
    s = endDay(s, p, c);
    while (s.survivors[0]!.away) s = endDay(s, suggestPlan(s, c), c);
    for (const k of ["satiety", "hydration", "warmth"] as const) assert.ok(s.survivors[0]!.stats[k] < before[k], `${seed} ${k}`);
  }
});

test("xong đồ án thì phải trụ tới lúc có sóng, tốn 1 pin mới nộp được; hết pin thì chờ đợt sau. Nộp xong ván vẫn chạy tới lúc cứu hộ tới", () => {
  const { c, s } = room();
  const { event, days } = c.balance.signal;
  s.progress = 100;
  s.currentEvent = null;
  const until = (x: GameState) => { while (!x.currentEvent) x = endDay(x, suggestPlan(x, c), c); return x; };
  const met = until(s);
  assert.equal(met.currentEvent, event);
  assert.ok(met.day >= s.day + 1 + days.min && met.day <= s.day + 1 + days.max);
  const done = choose(met, "cam-pin-nop-bai", c);
  assert.deepEqual([done.phase, done.flags["da-nop-bai"]], ["journal", true]);
  const saved = until(done); // không bị hẹn thêm đợt sóng nào nữa
  assert.equal(saved.currentEvent, "cuu-ho-toi-cong");
  assert.ok(!saved.scheduled.some((x) => x.event === event));
  assert.equal(choose(saved, "len-xe", c).ending, "noel-tron-ven");

  const broke = { ...met, resources: { ...met.resources, power: 0 } };
  assert.throws(() => choose(broke, "cam-pin-nop-bai", c), /không hợp lệ/);
  assert.equal(until(choose(broke, "cho-dot-song-sau", c)).currentEvent, event);
});

test("tai nạn sụt hố băng: về tay không, chắc chắn ốm, không gục", () => {
  const real = realContent().balance.expedition.outcomes.find((o) => o.effects.some((e) => e.type === "sick"))!;
  const { c, s } = room((x) => (x.balance.expedition.outcomes = [real]), ["ao-mua"]);
  s.survivors[0]!.stats.warmth = 12;
  const p = rest(s, c);
  p.survivors.nam = { eat: false, drink: false, action: "expedition", gear: "ao-mua" };
  const n = endDay(s, p, c);
  assert.ok(n.survivors[0]!.sick && !n.survivors[0]!.collapsed);
  assert.equal(n.resources.power, s.resources.power - (p.heat ? 1 : 0));
});

test("hết giờ mà kẹt ngoài cửa thì thua ngay", () => {
  const c = realContent();
  const s = lockedOut(newGame(c, 1), "nam", c);
  assert.deepEqual([s.phase, s.ending], ["ended", "ket-ngoai-cua"]);
});

test("validator chặn chuyến đi làm khoẻ lên, sendOut người ốm và event sóng không nộp được", () => {
  const errors = (tweak: (c: Content) => void) => {
    const c = realContent();
    tweak(c);
    return validateContent(c as never).errors.join("\n");
  };
  assert.equal(errors(() => {}), "");
  assert.match(errors((c) => c.balance.expedition.outcomes[0]!.effects.push({ type: "stat", stat: "warmth", target: "actor", delta: 5 })), /ngoài khoảng/);
  assert.match(errors((c) => { const e = c.events.find((x) => x.id === "bao-ve-reo-ten-chan")!; e.conditions = e.conditions.filter((x) => !("not" in x)); }), /not sick/);
  assert.match(errors((c) => { for (const ch of c.events.find((x) => x.id === c.balance.signal.event)!.choices) for (const o of ch.outcomes) o.effects = []; }), /da-nop-bai/);
  assert.match(errors((c) => { for (const e of c.events) for (const ch of e.choices) for (const o of ch.outcomes) o.effects = o.effects.filter((x) => x.type !== "rescue"); }), /effect rescue/);
});
