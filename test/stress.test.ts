import assert from "node:assert/strict";
import { test } from "node:test";
import { check, choose, endDay, newGame, startJournal, suggestPlan } from "../src/rules.ts";
import type { Content, DayAction, GameState } from "../src/types.ts";
import { validateContent } from "../src/validate.ts";
import { realContent } from "./content.ts";

/** Phòng đủ đồ, không event, không ốm; không ai ngáo trừ khi tweak khác. */
function room(tweak: (c: Content) => void = () => {}, items: string[] = ["laptop"]) {
  const c = realContent();
  c.balance.quietChance = 1;
  Object.assign(c.balance.sick, { coldChance: 0, tripChance: 0, spreadChance: 0 });
  Object.assign(c.balance.stress, { restNights: { min: 3, max: 3 }, workChance: 0, indoorChance: 0, gloomChance: 0, slipChance: 0 });
  tweak(c);
  const s = startJournal(newGame(c, 3), items, c);
  s.resources = { food: 90, water: 90, power: 90 };
  return { c, s };
}
const night = (s: GameState, c: Content, action: DayAction, ...who: string[]) => {
  const p = suggestPlan(s, c);
  for (const [id, x] of Object.entries(p.survivors)) x.action = who.includes(id) ? action : "rest";
  return endDay(s, p, c);
};
const dazed = (s: GameState) => s.survivors.filter((x) => x.stress).map((x) => x.id);

test("cày đồ án liền workDays đêm thì ngáo, người nghỉ thì không; Nam dễ dính hơn", () => {
  let { c, s } = room((x) => Object.assign(x.balance.stress, { workDays: 3, workChance: 1 }));
  for (let i = 0; i < 2; i++) s = night(s, c, "work", "minh");
  assert.deepEqual(dazed(s), []);
  s = night(s, c, "work", "minh");
  assert.deepEqual(dazed(s), ["minh"]);
  assert.ok(check({ stress: "minh" }, s) && !check({ stress: "nam" }, s));
  assert.ok(s.journal.some((j) => j.text.startsWith("Minh cày đồ án")));

  const hits = (id: string) => {
    let n = 0;
    for (let seed = 0; seed < 400; seed++) {
      const r = room((x) => Object.assign(x.balance.stress, { workDays: 1, workChance: 0.4 }));
      n += dazed(night({ ...r.s, rngState: seed * 7919 }, r.c, "work", id)).length;
    }
    return n;
  };
  assert.ok(hits("nam") > hits("minh") * 1.3);
});

test("bị nhốt lâu không có gì chơi thì ngáo, có bộ bài Uno hoặc đi ra ngoài thì đếm lại từ đầu", () => {
  const after = (items: string[], days: number) => {
    let { c, s } = room((x) => Object.assign(x.balance.stress, { indoorDays: 4, indoorChance: 1 }), items);
    for (let i = 0; i < days; i++) s = night(s, c, "rest");
    return dazed(s).length;
  };
  assert.deepEqual([after([], 3), after([], 4), after(["bo-bai-uno"], 9)], [0, 3, 0]);
});

test("phòng có người gục thì người còn lại dễ ngáo", () => {
  const { c, s } = room((x) => (x.balance.stress.gloomChance = 1));
  s.survivors[0]!.collapsed = true;
  assert.deepEqual(dazed(night(s, c, "rest")), ["minh", "chan"]);
});

test("nghỉ không cần đồ vẫn tỉnh, có đồ giải trí thì nhanh hơn, làm đồ án thì không đỡ", () => {
  const left = (items: string[], action: DayAction) => {
    const { c, s } = room(() => {}, ["laptop", ...items]);
    s.survivors[0]!.stress = { left: 3 };
    return night(s, c, action, "nam").survivors[0]!.stress?.left ?? 0;
  };
  assert.deepEqual([left([], "rest"), left(["gau-bong"], "rest"), left(["gau-bong", "bo-bai-uno"], "rest"), left([], "work")], [2, 1, 0, 3]);
});

test("đang ngáo thì làm đồ án chậm hơn, có thể làm hỏng đồ, và kế hoạch điền sẵn cho nghỉ", () => {
  const { c, s } = room((x) => (x.balance.stress.slipChance = 1));
  const fresh = night(s, c, "work", "minh");
  s.survivors[1]!.stress = { left: 3 };
  s.survivors[1]!.streaks.work = 2;
  const slow = night(s, c, "work", "minh");
  assert.ok(slow.progress < fresh.progress);
  const sum = (x: GameState) => x.resources.food + x.resources.water + x.resources.power;
  assert.equal(sum(slow), sum(fresh) - 1);
  assert.equal(suggestPlan(s, c).survivors.minh!.action, "rest");
});

test("effect stress của event áp vào sáng mai", () => {
  const { c, s } = room();
  s.survivors[0]!.stress = { left: 3 };
  s.items.push("gau-bong");
  const s1 = choose({ ...s, currentEvent: "nam-noi-chuyen-voi-file" }, "om-gau", c);
  assert.ok(s1.survivors[0]!.stress);
  assert.equal(night(s1, c, "rest").survivors[0]!.stress, null);
});

test("nội tại: Nam làm thêm 1%, Minh mau đói, Chân mất ít ấm mà mau khát", () => {
  const { c, s } = room();
  assert.equal(night(s, c, "work", "nam").progress, night(s, c, "work", "minh").progress + 1);
  const [nam, minh, chan] = night(s, c, "rest").survivors.map((x) => x.stats);
  assert.ok(minh!.satiety < nam!.satiety && chan!.warmth > nam!.warmth && chan!.hydration < nam!.hydration);
});

test("nộp bài xong thì không kể chuyện đồ án nữa, tiến độ đứng yên", () => {
  const { c, s } = room((x) => (x.balance.quietChance = 0));
  const about = new Set(c.events.filter((e) => JSON.stringify(e).includes('"type":"progress"')).map((e) => e.id));
  for (let seed = 0; seed < 150; seed++) {
    const n = night({ ...s, currentEvent: null, progress: 100, flags: { "da-nop-bai": true }, rngState: seed * 7919 }, c, "rest");
    assert.ok(!about.has(n.currentEvent ?? ""), String(n.currentEvent));
  }
});

test("validator: stress, knock, trait và fun sai kiểu", () => {
  const errors = (tweak: (c: any) => void) => {
    const c = realContent();
    tweak(c);
    return validateContent(c as never).errors.join("\n");
  };
  assert.match(errors((c) => c.events[0].conditions.push({ stress: "ai-do" })), /nhân vật "ai-do"/);
  assert.match(errors((c) => (c.events[0].knock = "co")), /knock.*chỉ nhận true/);
  assert.match(errors((c) => c.events[0].choices[0].outcomes[0].effects.push({ type: "stress", target: "nam", value: 1 })), /true hoặc false/);
  assert.match(errors((c) => delete c.balance.characters[0].trait), /trait/);
  assert.match(errors((c) => (c.items[0].fun = 1)), /chỉ dành cho tool/);
  assert.match(errors((c) => c.balance.expedition.outcomes[0].effects.push({ type: "rescue" })), /rescue chỉ dùng trong event/);
});

test("mỗi chuỗi cứu hộ: đi trọn đường không cần laptop, tốn ít nhất 10 ngày, ra đúng ending của nó", () => {
  const chains = { "tan-so-cuu-ho": "song-truoc-hoc-sau", "xe-pha-bang-cong-truong": "xe-pha-bang-don-di", "lien-lac-toa-doi-dien": "lien-minh-lien-toa" };
  for (const [first, ending] of Object.entries(chains)) {
    const { c, s } = room(() => {}, []);
    c.events.find((e) => e.id === "tan-so-cuu-ho")!.choices[0]!.outcomes.splice(1); // bỏ kết quả không ai nghe máy
    let x: GameState = { ...s, day: 12, currentEvent: first };
    while (x.phase === "journal" && x.day < 40) {
      if (!x.currentEvent) { x = night(x, c, "rest"); continue; }
      const open = c.events.find((e) => e.id === x.currentEvent)!.choices.filter((ch) => ch.conditions.every((k) => check(k, x)));
      x = choose(x, (open.find((ch) => ch.outcomes.some((o) => o.effects.some((e) => e.type === "scheduleEvent" || e.type === "rescue"))))!.id, c);
    }
    assert.equal(x.ending, ending);
    assert.ok(x.day - 12 >= 10, `${first}: ${x.day - 12} ngày`);
  }
});
