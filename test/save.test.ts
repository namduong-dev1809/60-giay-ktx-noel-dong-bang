import assert from "node:assert/strict";
import { test } from "node:test";
import { choose, endDay, newGame, startJournal, suggestPlan } from "../src/rules.ts";
import { clearSave, loadSave, save } from "../src/save.ts";
import { realContent } from "./content.ts";

const c = realContent();
const store = new Map<string, string>();
const memory = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
const use = (x: object) => Object.defineProperty(globalThis, "localStorage", { value: x, configurable: true });
const start = () => startJournal(newGame(c, 7), ["laptop", ...Array(6).fill("mi-goi"), ...Array(9).fill("binh-nuoc")], c);

test("lưu rồi tải lại: chơi tiếp ra đúng kết quả như không tải lại, kể cả khi có người đi vắng", () => {
  use(memory);
  let a = start();
  for (let i = 0; i < 12 && a.phase === "journal"; i++) {
    save(a);
    const b = loadSave(c)!;
    assert.deepEqual(b, a);
    const step = (s: typeof a) => {
      if (s.currentEvent) return choose(s, c.events.find((e) => e.id === s.currentEvent)!.choices.find((x) => !x.conditions.length)!.id, c);
      const p = suggestPlan(s, c);
      if (!s.survivors.some((x) => x.away) && !s.survivors[0]!.collapsed && !s.survivors[0]!.sick && !s.survivors[0]!.justBack) p.survivors.nam!.action = "expedition";
      return endDay(s, p, c);
    };
    assert.deepEqual(step(b), (a = step(a)));
  }
  clearSave();
  assert.equal(loadSave(c), null);
});

test("bản lưu hỏng hoặc không khớp content thì bỏ qua", () => {
  use(memory);
  const bad = (break_: (s: any) => void) => {
    const s = structuredClone(start());
    break_(s);
    save(s);
    return loadSave(c);
  };
  assert.ok(bad(() => {}));
  assert.equal(bad((s) => (s.phase = "ended")), null);
  assert.equal(bad((s) => (s.currentEvent = "event-da-go")), null);
  assert.equal(bad((s) => s.scheduled.push({ event: "event-da-go", day: 3 })), null);
  assert.equal(bad((s) => s.items.push("do-da-go")), null);
  assert.equal(bad((s) => delete s.lastSeen), null);
  assert.equal(bad((s) => delete s.survivors[1].streaks), null);
  assert.equal(bad((s) => (s.resources.food = null)), null);
  assert.equal(bad((s) => s.survivors.pop()), null);
  for (const raw of ["{", "null", "[]", "1"]) store.set("save", raw), assert.equal(loadSave(c), null);
});

test("bản lưu cũ chưa có đồ hỏng và vỏ rỗng vẫn chơi tiếp được", () => {
  use(memory);
  const s: any = structuredClone(start());
  delete s.wrecks;
  delete s.used;
  delete s.arriving;
  for (const x of s.survivors) delete x.sick;
  save(s);
  assert.deepEqual([loadSave(c)!.wrecks, loadSave(c)!.used], [[], { food: 0, water: 0, power: 0 }]);
  assert.deepEqual(loadSave(c)!.arriving, []);
  assert.ok(loadSave(c)!.survivors.every((x) => x.sick === null));
});

test("localStorage bị chặn: không ném lỗi", () => {
  const deny = () => { throw new Error("blocked"); };
  use({ getItem: deny, setItem: deny, removeItem: deny });
  save(start());
  clearSave();
  assert.equal(loadSave(c), null);
});
