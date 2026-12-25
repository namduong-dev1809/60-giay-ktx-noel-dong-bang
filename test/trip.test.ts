import assert from "node:assert/strict";
import { test } from "node:test";
import { changeLabel, choiceTags, labelText } from "../src/labels.ts";
import { choose, endDay, newGame, planError, startJournal, suggestPlan } from "../src/rules.ts";
import type { Content, GameState } from "../src/types.ts";
import { realContent } from "./content.ts";

const start = (c: Content, items: string[], event: string | null = null, seed = 7): GameState => {
  const s = startJournal(newGame(c, seed), items, c);
  s.currentEvent = event;
  return s;
};
const send = (s: GameState, c: Content, gear?: string) => {
  const p = suggestPlan(s, c);
  p.survivors.nam!.action = "expedition";
  if (gear) p.survivors.nam!.gear = gear;
  return p;
};
/** Chỉ còn chuyến đi một ngày, không event, không chuyện dọc đường. */
const bare = (tweak: (c: Content) => void = () => {}) => {
  const c = realContent();
  c.events = [];
  c.balance.expedition.days = { min: 2, max: 2 };
  c.balance.expedition.outcomes = [{ weight: 1, conditions: [], text: "x", effects: [] }];
  tweak(c);
  return c;
};
const trip = (c: Content, id: string) => (c.items.find((x) => x.id === id) as { trip: { breaks: number; lost: number } }).trip;
const twoDays = (c: Content, gear: string) => {
  let s = start(c, [gear, "binh-nuoc"]);
  s = endDay(s, send(s, c, gear), c);
  assert.ok(!s.items.includes(gear), "món mang theo rời phòng");
  assert.equal(s.survivors[0]!.away!.gear, gear);
  return endDay(s, suggestPlan(s, c), c);
};

test("món mang theo rời phòng rồi về lại; hỏng thì để xác, rơi thì mất hẳn", () => {
  const fate = (breaks: number, lost: number) => twoDays(bare((c) => Object.assign(trip(c, "ao-mua"), { breaks, lost })), "ao-mua");
  const ok = fate(0, 0), broken = fate(1, 0), lost = fate(0, 1);
  assert.deepEqual([ok.items, ok.wrecks], [["ao-mua"], []]);
  assert.deepEqual([broken.items, broken.wrecks], [[], ["ao-mua"]]);
  assert.deepEqual([lost.items, lost.wrecks], [[], []]);
  const back = (s: GameState) => s.journal.find((j) => j.text.startsWith("Nam về"))!;
  assert.ok(back(broken).changes!.some((x) => x.what === "ao-mua" && x.delta === -1));
  assert.ok(!back(ok).changes?.some((x) => x.what === "ao-mua"), "về nguyên vẹn thì không phải biến động");
});

test("không mang được món không có hoặc không dành để mang; được cứu thì đồ về theo người", () => {
  const c = bare();
  const s = start(c, ["laptop", "ao-mua"]);
  assert.match(planError(s, send(s, c, "mu-noel"), c)!, /không còn trong phòng/);
  assert.match(planError(s, send(s, c, "laptop"), c)!, /không còn trong phòng/);
  const away = endDay(s, send(s, c, "ao-mua"), c);
  c.events = realContent().events;
  assert.ok(choose({ ...away, currentEvent: "cuu-ho-toi-cong" }, "len-xe", c).items.includes("ao-mua"));
});

test("mang đồ hỗ trợ kiếm được nhiều hơn tay không; tay không 2 ngày về chưa tới 2,5 món", () => {
  const c = realContent();
  c.balance.quietChance = 1;
  c.balance.expedition.days = { min: 2, max: 2 };
  const haul = (gear?: string) => {
    let sum = 0;
    for (let seed = 1; seed <= 800; seed++) {
      let s = start(c, ["cuon-bang-keo"], null, seed);
      for (const plan of [send(s, c, gear), null]) s = endDay(s, plan ?? suggestPlan(s, c), c);
      sum += s.resources.food + s.resources.water + s.resources.power;
    }
    return sum / 800;
  };
  const empty = haul(), taped = haul("cuon-bang-keo");
  assert.ok(empty >= 1.3 && empty <= 2.5, `tay không ${empty}`);
  assert.ok(taped > empty + 0.7, `băng keo ${taped}`);
});

test("cho đi thì không để lại xác, làm hỏng thì có", () => {
  const c = realContent();
  const after = (item: string, event: string, choice: string) => {
    const s = choose(start(c, [item], event), choice, c);
    assert.deepEqual([s.items, s.wrecks], [[item], []], "hôm nay chưa mất");
    const n = endDay(s, suggestPlan(s, c), c);
    assert.ok(!n.items.includes(item));
    return n.wrecks;
  };
  assert.deepEqual(after("mu-noel", "ong-gia-noel-phong-tro", "tang-mu-cho-be"), []);
  assert.deepEqual(after("laptop", "laptop-do-chung", "bo-may-hong"), ["laptop"]);
});

test("vỏ rỗng đếm theo số đã dùng qua đêm", () => {
  const c = bare();
  const s = start(c, ["mi-goi", "mi-goi", "binh-nuoc"]);
  const p = suggestPlan(s, c);
  p.survivors.nam!.eat = p.survivors.minh!.eat = p.survivors.chan!.drink = true;
  assert.deepEqual(endDay(s, p, c).used, { food: 2, water: 1, power: 0 });
});

test("nhãn lựa chọn: giá phải trả, món cần có, thiếu thì đánh dấu", () => {
  const c = realContent();
  const tags = (event: string, choice: string, items: string[]) =>
    choiceTags(c.events.find((e) => e.id === event)!.choices.find((x) => x.id === choice)!, start(c, items, event), c).map((x) => ((x.missing ? "!" : "") + labelText(x)));
  assert.deepEqual(tags("phong-ben-du-laptop", "doi-hai-goi-mi", ["mi-goi", "mi-goi"]), ["-2 Mì"]);
  assert.deepEqual(tags("phong-ben-du-laptop", "doi-hai-goi-mi", ["mi-goi"]), ["!-2 Mì"]);
  assert.deepEqual(tags("laptop-do-chung", "kich-nguon-cai-lai", ["laptop", "sac-du-phong", "sac-du-phong"]), ["-2 Pin", "Có thể mất Laptop"]);
  assert.deepEqual(tags("laptop-do-chung", "dan-bang-keo-cuu-may", ["laptop"]), ["!Cần Cuộn băng keo"]);
  assert.deepEqual(tags("tin-nhan-nguoi-yeu", "gui-tang-gau-bong", ["gau-bong"]), ["-1 Gấu bông"]);
  assert.deepEqual(tags("phong-ben-du-laptop", "thoi-khoi", []), []);
});

test("nhãn biến động là số thật, ai đổi khác nhau thì ghi tên", () => {
  const c = realContent();
  const s = start(c, ["mi-goi", "mi-goi", "mi-goi"], "phong-ben-du-laptop");
  const labels = (n: GameState) => n.journal.at(-1)!.changes!.map((x) => labelText(changeLabel(x, c)));
  assert.deepEqual(labels(choose(s, "doi-hai-goi-mi", c)), ["-2 Mì", "+1 Laptop"]);
  assert.deepEqual(labels(choose(s, "tra-cong", c)), ["+1 Laptop", "-12 Đủ nước", "-12 Ấm"]);
  s.currentEvent = "moi-phong-mot-nguoi";
  assert.deepEqual(labels(choose(s, "cu-nam", c)), [`Nam: -${c.balance.expedition.warmthCost} Ấm`]);
});

test("trang nhật ký ngày N chỉ chứa chuyện dẫn vào sáng ngày N", () => {
  const c = realContent();
  let s = start(c, ["mi-goi", "binh-nuoc"], "phong-ben-du-laptop");
  s = choose(s, "tra-cong", c);
  assert.equal(s.journal[0]!.day, 1);
  assert.equal(s.journal.at(-1)!.day, 2);
  c.balance.quietChance = 1;
  s = endDay(s, suggestPlan(s, c), c);
  assert.equal(s.day, 2);
  const page = s.journal.filter((j) => j.day === 2).map((j) => j.text);
  assert.ok(page[0]!.startsWith("Phòng bên dư"));
  assert.ok(c.quiet.some((q) => q.text === page.at(-1)));
  assert.ok(s.journal.every((j) => j.day <= s.day));
});

test("vừa về thì phải ở phòng một đêm mới đi tiếp, người cuối cùng không sống mãi ngoài đường", () => {
  const c = realContent();
  c.balance.quietChance = 1;
  c.balance.sick.tripChance = c.balance.sick.coldChance = 0;
  c.balance.expedition.outcomes = [{ weight: 1, conditions: [], text: "x", effects: [], noLoot: true }];
  let s = start(c, []);
  s.survivors[1]!.collapsed = s.survivors[2]!.collapsed = true;
  const go = (n: GameState, action: "expedition" | "rest") => {
    const p = suggestPlan(n, c);
    p.survivors.nam = { eat: false, drink: false, action };
    return p;
  };
  s = endDay(s, go(s, "expedition"), c);
  assert.match(planError(s, go(s, "expedition"), c)!, /vừa về/);
  for (let i = 0; i < 60 && s.phase === "journal"; i++) s = endDay(s, go(s, s.survivors[0]!.justBack ? "rest" : "expedition"), c);
  assert.equal(s.phase, "ended");
});
