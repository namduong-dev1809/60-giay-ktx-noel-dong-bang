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

test("content thật hợp lệ", () => assert.deepEqual(run(() => {}), { errors: [], warnings: [] }));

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
  ["ngày vượt totalDays", (c) => (c.events[0].conditions[0].value = 6), /ngoài khoảng 0..5/],
  ["actor ngoài expedition", (c) => (c.events[1].choices[0].outcomes[0].effects = [{ type: "stat", stat: "warmth", target: "actor", delta: 1 }]), /"actor" chỉ dùng/],
  ["mất ending dự phòng", (c) => c.endings.pop(), /priority thấp nhất/],
  ["đồ nằm chỗ không với tới", (c) => (c.room.spawns[0] = { x: 900, y: 90 }), /không với tới/],
  ["sai kiểu hoàn toàn", (c) => (c.events = { a: 1 }), /events: phải là mảng/],
  ["phần tử null", (c) => (c.events[0].choices[0].outcomes[0].effects = [null]), /type/],
];
for (const [name, break_, expected] of cases) test(`bắt lỗi: ${name}`, () => assert.match(run(break_).errors.join("\n"), expected));

test("flag bật mà không ai đọc chỉ là cảnh báo", () => {
  const r = run((c) => c.events[2].choices.splice(1, 1));
  assert.deepEqual(r.errors, []);
  assert.match(r.warnings.join(), /không nơi nào đọc/);
});
