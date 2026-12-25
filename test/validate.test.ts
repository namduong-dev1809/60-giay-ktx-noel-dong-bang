import assert from "node:assert/strict";
import { test } from "node:test";
import type { Content } from "../src/types.ts";
import { validateContent } from "../src/validate.ts";
import { realContent } from "./content.ts";

const run = (break_: (c: any) => void) => {
  const c: Content = realContent();
  break_(c);
  return validateContent(c as never);
};

test("content thật hợp lệ, chỉ được phép còn cảnh báo giao việc cho người viết content", () => {
  const r = run(() => {});
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings.filter((w) => !w.includes("mà thiếu alive") && !w.includes("đồ lạ mới có")), []);
});

/** Event mẫu có sendOut. */
const ktx = (c: any) => c.events.find((e: any) => e.id === "moi-phong-mot-nguoi");
const cases: [string, (c: any) => void, RegExp][] = [
  ["trùng id", (c) => c.items.push({ ...c.items[0], spawnCount: 0 }), /trùng id "mi-goi"/],
  ["sai id item", (c) => (c.events[2].conditions[0].hasItem = "lap-top"), /item "lap-top" không tồn tại/],
  ["resource bịa", (c) => (c.events[1].choices[0].outcomes[0].effects[0].resource = "energy"), /"energy" không hợp lệ/],
  ["flag mồ côi", (c) => (c.events[2].choices[1].conditions[0].flag = "da-giup"), /flag "da-giup" được đọc nhưng/],
  ["chain trỏ tới event không có", (c) => (c.events[0].choices[0].outcomes[0].effects[2].event = "tra-on"), /event "tra-on" không tồn tại/],
  ["chain đứt", (c) => c.events[0].choices[0].outcomes[0].effects.pop(), /hang-xom-tra-on: chain đứt/],
  ["hai event scheduled chỉ hẹn lẫn nhau", (c) => {
    c.events[0].choices[0].outcomes[0].effects.pop();
    c.events[1].choices[0].outcomes[0].effects.push({ type: "scheduleEvent", event: "hang-xom-tra-on", inDays: 1 });
  }, /chain đứt/],
  ["mọi lựa chọn đều có điều kiện", (c) => (c.events[0].choices[1].conditions = [{ hasItem: "laptop" }]), /conditions rỗng/],
  ["delta quá tay", (c) => (c.events[1].choices[0].outcomes[0].effects[0].delta = 9), /ngoài khoảng -2..2/],
  ["gõ sai tên trường", (c) => (c.events[0].condition = []), /trường lạ "condition"/],
  ["chuyến đi ngược khoảng", (c) => (c.balance.expedition.days = { min: 4, max: 2 }), /days.max: 2 nằm ngoài/],
  ["đi đường có thể gục", (c) => (c.balance.expedition.roadFloor = 0), /roadFloor: 0 nằm ngoài/],
  ["quietChance quá 1", (c) => (c.balance.quietChance = 35), /ngoài khoảng 0..1/],
  ["ngày yên bình toàn câu có điều kiện", (c) => (c.quiet = [{ text: "x", conditions: [{ alive: "nam" }] }]), /quiet: cần ít nhất một câu/],
  ["actor ngoài expedition", (c) => (c.events[1].choices[0].outcomes[0].effects = [{ type: "stat", stat: "warmth", target: "actor", delta: 1 }]), /"actor" chỉ dùng/],
  ["alive sai tên", (c) => (c.events[0].conditions = [{ alive: "chân" }]), /nhân vật "chân" không tồn tại/],
  ["streak lạ", (c) => (c.events[0].conditions = [{ streak: "sleepy", who: "nam", days: 1 }]), /"sleepy" không hợp lệ/],
  ["streak thiếu days", (c) => (c.events[0].conditions = [{ streak: "work", who: "nam" }]), /days: phải là số/],
  ["who đi với alive", (c) => (c.events[0].conditions = [{ alive: "nam", days: 1 }]), /chỉ đi với streak/],
  ["mọi kết quả đều có điều kiện", (c) => (c.events[0].choices[0].outcomes[0].conditions = [{ alive: "nam" }]), /không có conditions/],
  ["sai id trong điều kiện của kết quả", (c) => c.events[0].choices[0].outcomes.push({ weight: 1, text: "x", conditions: [{ hasItem: "meo" }], effects: [] }), /item "meo" không tồn tại/],
  ["grudge không có streak", (c) => (c.events[0].trigger = { type: "grudge", weight: 1 }), /ít nhất một điều kiện streak/],
  ["grudgeChance quá 1", (c) => (c.balance.grudgeChance = 60), /ngoài khoảng 0..1/],
  ["đồ lạ rải hai cái", (c) => (c.items.find((x: any) => x.oddity).spawnCount = 2), /đồ lạ phải có/],
  ["đồ lạ là supply", (c) => (c.items[0].oddity = true), /đồ lạ phải có/],
  ["thiếu đồ lạ để rải", (c) => (c.balance.scavenge.oddities = 9), /cần 9 món đồ lạ/],
  ["thiếu điểm đặt đồ lạ", (c) => (c.balance.scavenge.oddities = 4), /điểm nhưng items cần/],
  ["sendOut quá 2 ngày", (c) => (ktx(c).choices[0].outcomes[0].effects[0].days = 3), /ngoài khoảng 1..2/],
  ["sendOut sai tên", (c) => (ktx(c).choices[0].outcomes[0].effects[0].who = "ba"), /nhân vật "ba" không tồn tại/],
  ["sendOut thiếu aliveCount", (c) => (ktx(c).conditions = []), /cần điều kiện aliveCount >= 2/],
  ["sendOut thiếu alive", (c) => (ktx(c).choices[0].conditions = []), /cần điều kiện alive/],
  ["trip hỏng cộng mất quá 1", (c) => (c.items.find((x: any) => x.id === "ao-mua").trip = { breaks: 0.7, lost: 0.5 }), /trip.lost: 0.5 nằm ngoài/],
  ["supply có trip", (c) => (c.items[0].trip = { breaks: 0, lost: 0 }), /supply không có trip/],
  ["chuyến đi đòi món không mang được", (c) => (c.balance.expedition.outcomes[0].gear = "laptop"), /không phải món mang theo được/],
  ["broken sai kiểu", (c) => (c.events.find((e: any) => e.id === "ky-su-bang-keo").choices.flatMap((x: any) => x.outcomes).flatMap((o: any) => o.effects).find((f: any) => f.broken).broken = false), /broken: chỉ nhận true/],
  ["sendOut trong expedition", (c) => c.balance.expedition.outcomes[0].effects.push({ type: "sendOut", who: "nam", days: 1 }), /sendOut chỉ dùng trong event/],
  ["mở đầu thiếu câu dự phòng", (c) => c.opening.remarks[0].pop(), /câu cuối nhóm phải không có conditions/],
  ["mở đầu có câu che câu sau", (c) => delete c.opening.remarks[1][0].conditions, /che mất các câu sau/],
  ["mất ending dự phòng", (c) => c.endings.pop(), /priority thấp nhất/],
  ["đồ nằm chỗ không với tới", (c) => (c.room.spawns[0] = { x: 900, y: 90 }), /không với tới/],
  ["ôm đầy tay thì đứng yên", (c) => (c.balance.scavenge.encumbrance = 0.25), /không đi được/],
  ["sai kiểu hoàn toàn", (c) => (c.events = { a: 1 }), /events: phải là mảng/],
  ["phần tử null", (c) => (c.events[0].choices[0].outcomes[0].effects = [null]), /type/],
];
for (const [name, break_, expected] of cases) test(`bắt lỗi: ${name}`, () => assert.match(run(break_).errors.join("\n"), expected));

test("flag bật mà không ai đọc chỉ là cảnh báo", () => {
  const r = run((c) => c.events[2].choices[0].outcomes[0].effects.push({ type: "setFlag", flag: "co-moi", value: true }));
  assert.deepEqual(r.errors, []);
  assert.match(r.warnings.join(), /không nơi nào đọc/);
});

test("nhắc tên mà thiếu alive: cảnh báo đúng chỗ, tính cả điều kiện cấp trên", () => {
  const warned = (event: unknown[], choice: unknown[], outcome: unknown[], text = "Chân cười.") => {
    const r = run((c) => {
      const e = c.events[0];
      e.conditions = event;
      e.choices[0].conditions = choice;
      e.choices[0].outcomes.push({ weight: 1, text, conditions: outcome, effects: [] });
    });
    assert.deepEqual(r.errors, []);
    return r.warnings.filter((w) => w.startsWith("events[0] "));
  };
  const alive = { alive: "chan" };
  assert.match(warned([], [], []).join(), /choices\[0\]\.outcomes\[1\]\.text: nhắc Chân mà thiếu alive/);
  assert.equal(warned([], [], [{ alive: "nam" }]).length, 1);
  assert.equal(warned([], [], [{ not: alive }]).length, 1);
  assert.equal(warned([], [], [{ any: [alive, { hasItem: "laptop" }] }]).length, 1);
  assert.deepEqual(warned([alive], [], []), []);
  assert.deepEqual(warned([], [alive], []), []);
  assert.deepEqual(warned([], [], [alive]), []);
  assert.deepEqual(warned([], [], [{ streak: "hungry", who: "chan", days: 1 }]), []);
  assert.deepEqual(warned([], [], [{ var: "aliveCount", op: ">=", value: 3 }]), []);
  assert.deepEqual(warned([], [], [], "Đập trúng chân bàn, sang tháng Namibia."), []);
});

test("đồ lạ dưới 2 chỗ dùng: chỉ cảnh báo, điều kiện not không tính là dùng", () => {
  const warned = (conds: unknown[]) => {
    const r = run((c) => {
      c.items.push({ ...c.items.find((x: any) => x.oddity), id: "do-thu" });
      c.events[0].choices[0].outcomes.push(...conds.map((x) => ({ weight: 1, text: "x", conditions: [x], effects: [] })));
    });
    assert.deepEqual(r.errors, []);
    return r.warnings.filter((w) => w.startsWith("items do-thu"));
  };
  const has = { hasItem: "do-thu" };
  assert.match(warned([]).join(), /0 chỗ dùng/);
  assert.match(warned([has, { not: has }]).join(), /1 chỗ dùng/);
  assert.deepEqual(warned([has, { any: [has, { flag: "da-giup-hang-xom" }] }]), []);
});
