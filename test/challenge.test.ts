import assert from "node:assert/strict";
import { test } from "node:test";
import { checkAll, choose, endDay, lockedOut, newGame, nightCold, startJournal, suggestPlan, tune } from "../src/rules.ts";
import { loadSave, save } from "../src/save.ts";
import { grab, newScavenge, speedOf } from "../src/scavengeSim.ts";
import { validateContent } from "../src/validate.ts";
import { realContent } from "./content.ts";

const c = realContent();
const all = c.balance.challenges.map((x) => x.id);

test("không chọn gì thì ván y như chế độ Chuẩn, và tune không sửa content gốc", () => {
  assert.deepEqual(tune(c, [], "nam").balance, c.balance);
  tune(c, all, "chan");
  assert.deepEqual(c, realContent());
});

test("mỗi người chạy một kiểu: số slot tay và tốc độ", () => {
  const full = (id: string) => {
    const t = tune(c, [], id), g = newScavenge(t, 1);
    const empty = speedOf(g, t);
    g.loot = Array.from({ length: 9 }, () => ({ item: "mi-goi", ...g.pos }));
    while (grab(g, t));
    return { slots: g.carry.length, empty, loaded: speedOf(g, t) };
  };
  const nam = full("nam"), minh = full("minh"), chan = full("chan");
  assert.deepEqual([nam.slots, minh.slots, chan.slots], [4, 3, 5]);
  assert.ok(Math.abs(minh.empty / nam.empty - 1.18) < 1e-9 && Math.abs(chan.empty / nam.empty - 0.85) < 1e-9);
  assert.ok(minh.loaded / minh.empty > nam.loaded / nam.empty, "Minh ít bị chậm hơn khi đầy tay");
});

test("Chân ôm được loa kẹo kéo với laptop trong một lượt, Nam thì không", () => {
  for (const [id, ok] of [["chan", true], ["nam", false]] as const) {
    const t = tune(c, [], id), g = newScavenge(t, 1);
    g.loot = ["loa-keo-keo", "laptop"].map((item) => ({ item, ...g.pos }));
    assert.ok(grab(g, t));
    assert.equal(grab(g, t), ok);
  }
});

test("thử thách đè đúng thông số, bật chung được", () => {
  const t = tune(c, all, "minh");
  assert.equal(t.balance.scavenge.blackoutSeconds, 0);
  assert.equal(newScavenge(t, 1).timeLeft, 35);
  const s = startJournal(newGame(t, 1, all), [], t);
  assert.equal(nightCold(s, c), 4);
  assert.equal(nightCold(s, t), 7.2);
  const quilt = { ...s, items: ["chan-bong"] }; // hệ số nhân sau khi đã trừ phần chăn đỡ
  assert.equal(nightCold(quilt, t), Math.round(nightCold(quilt, c) * 18) / 10);
});

test("bão cực đại làm cả người đi đường lạnh nhanh hơn", () => {
  const trek = (ids: string[]) => {
    const t = tune(c, ids), s = startJournal(newGame(t, 3, ids), [], t);
    s.currentEvent = null;
    const p = suggestPlan(s, t);
    p.survivors.nam!.action = "expedition";
    return endDay(s, p, t).survivors[0]!.stats.warmth;
  };
  assert.ok(trek(["bao-cuc-dai"]) < trek([]));
});

test("thử thách đi theo bản lưu; bản lưu cũ coi như không bật gì", () => {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", { value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }, configurable: true });
  const s: any = startJournal(newGame(c, 1, ["bao-cuc-dai"]), ["mi-goi"], c);
  save(s);
  assert.deepEqual(loadSave(c)!.challenges, ["bao-cuc-dai"]);
  save({ ...s, challenges: ["da-go"] });
  assert.equal(loadSave(c), null);
  delete s.challenges;
  save(s);
  assert.deepEqual(loadSave(c)!.challenges, []);
});

test("kẹt ngoài cửa là đúng người vừa chạy", () => {
  const s = lockedOut(newGame(c, 1, ["nuoc-rut"]), "chan", c);
  assert.deepEqual(s.survivors.filter((x) => x.away).map((x) => x.id), ["chan"]);
  assert.deepEqual([s.ending, s.challenges], ["ket-ngoai-cua", ["nuoc-rut"]]);
});

test("validator bắt thử thách đè nhầm chỗ và món không ai ôm nổi", () => {
  const errors = (edit: (x: any) => void) => {
    const x: any = realContent();
    edit(x);
    return validateContent(x).errors.join("\n");
  };
  assert.equal(errors(() => {}), "");
  assert.match(errors((x) => (x.balance.challenges[0].set = { scavenge: { secondz: 5 } })), /secondz/);
  assert.match(errors((x) => (x.balance.challenges[0].set = { characters: 5 })), /characters/);
  assert.match(errors((x) => (x.items.find((i: any) => i.id === "loa-keo-keo").slots = 4)), /slots/);
  assert.match(errors((x) => (x.balance.characters[2].run.encumbrance = 0.2)), /đầy tay/);
});

test("đột kích chỉ tới khi phòng nhiều đồ", () => {
  const raid = c.events.find((e) => e.id === "dot-kich-phong-cuoi-day")!;
  const at = (food: number, day: number) => {
    const s = startJournal(newGame(c, 1), [], c);
    return { ...s, day, resources: { food, water: 0, power: 0 }, currentEvent: raid.id };
  };
  assert.ok(raid.knock);
  assert.ok(checkAll(raid.conditions, at(7, 8)));
  assert.ok(!checkAll(raid.conditions, at(6, 8)) && !checkAll(raid.conditions, at(9, 7)));
  assert.deepEqual(choose(at(7, 8), "chia-mi", c).arriving, [{ type: "resource", resource: "food", delta: -2 }]);
});

test("mọi event đột kích đều cần phòng giàu, không lặp, và lấy món nào thì phòng còn đủ món đó", () => {
  const rich = (x: unknown) => /"res\.\w+","op":">=","value":7/.test(JSON.stringify(x));
  const raids = c.events.filter((e) => rich(e.conditions));
  assert.equal(raids.length, 6);
  for (const e of raids) {
    assert.ok(e.knock && !("repeat" in e.trigger), e.id);
    for (const ch of e.choices) for (const o of ch.outcomes) for (const x of o.effects) {
      if (x.type !== "resource" || x.delta >= 0) continue;
      const need = [...e.conditions, ...ch.conditions, ...(o.conditions ?? [])].some((k) => "var" in k && k.var === `res.${x.resource}` && k.value >= -x.delta);
      assert.ok(need, `${e.id}/${ch.id} lấy ${x.resource} mà không kiểm tra còn đủ`);
    }
  }
});
