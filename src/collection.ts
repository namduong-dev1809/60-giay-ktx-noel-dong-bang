// Bộ sưu tập ending: nhớ trong localStorage của trình duyệt, không nằm trong GameState.
import { el } from "./dom.ts";
import type { Ending, EndingId } from "./types.ts";

const KEY = "endings";
export const RESULT: Record<Ending["result"], string> = { win: "Thắng", partial: "Một phần", lose: "Thua" };

// Giữ cả bản trong bộ nhớ để vẫn chạy khi trình duyệt chặn localStorage.
let ids = new Set<EndingId>();
try {
  const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
  if (Array.isArray(saved)) ids = new Set(saved.filter((x) => typeof x === "string"));
} catch { /* bị chặn hoặc dữ liệu hỏng: coi như chưa mở gì */ }

/** Ghi nhận ending vừa đạt. Trả true nếu là lần đầu. */
export function unlock(id: EndingId): boolean {
  if (ids.has(id)) return false;
  ids.add(id);
  try {
    localStorage.setItem(KEY, JSON.stringify([...ids]));
  } catch { /* chỉ nhớ được tới khi đóng trang */ }
  return true;
}

export const tally = (all: Ending[]): string => `${all.filter((e) => ids.has(e.id)).length}/${all.length}`;

export const collectionList = (all: Ending[]): HTMLElement =>
  el("ul", { class: "endings" }, ...all.map((e) =>
    ids.has(e.id)
      ? el("li", {}, el("strong", {}, e.title), el("span", { class: e.result }, RESULT[e.result]), el("p", {}, e.text))
      : el("li", { class: "locked" }, el("strong", {}, "???"), el("span", {}, RESULT[e.result]), el("p", {}, `Gợi ý: ${e.hint}`)),
  ));
