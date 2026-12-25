import assert from "node:assert/strict";
import { test } from "node:test";
import { realContent } from "./content.ts";

const all = realContent().endings;
let n = 0;
/** Nạp lại module như khi tải lại trang, với localStorage cho trước. */
async function reload(storage: { getItem(k: string): string | null; setItem(k: string, v: string): void }) {
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
  return (await import(`../src/collection.ts?${n++}`)) as typeof import("../src/collection.ts");
}
const memory = (start?: string) => {
  let v = start ?? null;
  return { getItem: () => v, setItem: (_: string, x: string) => void (v = x) };
};

test("mở ending một lần, tải lại trang vẫn nhớ", async () => {
  const store = memory();
  const a = await reload(store);
  assert.equal(a.tally(all), `0/${all.length}`);
  assert.equal(a.unlock("guc-het"), true);
  assert.equal(a.unlock("guc-het"), false);
  const b = await reload(store);
  assert.equal(b.tally(all), `1/${all.length}`);
  assert.equal(b.unlock("guc-het"), false);
});

test("dữ liệu hỏng, ending đã bị gỡ hay localStorage bị chặn đều không làm hỏng game", async () => {
  for (const bad of ["{", "null", "{}", "[1,null]", '["ending-cu"]']) assert.equal((await reload(memory(bad))).tally(all), `0/${all.length}`);
  const deny = () => { throw new Error("blocked"); };
  const m = await reload({ getItem: deny, setItem: deny });
  assert.equal(m.unlock("guc-het"), true);
  assert.equal(m.tally(all), `1/${all.length}`);
});
