// Bản lưu ván đang chơi (Phase 2), một ô duy nhất trong localStorage.
import { RESOURCES, STATS, STREAKS } from "./types.ts";
import type { Content, GameState } from "./types.ts";

const KEY = "save";

export function save(s: GameState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch { /* bị chặn hoặc hết chỗ: ván vẫn chơi tiếp, chỉ không lưu được */ }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(KEY);
  } catch { /* bị chặn thì cũng không có gì để xoá */ }
}

/** Ván đang dở, hoặc null nếu không có, bị hỏng, hay không còn khớp content. */
export function loadSave(c: Content): GameState | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as GameState | null;
    if (!s) return null;
    s.wrecks ??= []; // bản lưu từ trước khi có đồ hỏng
    s.used ??= { food: 0, water: 0, power: 0 };
    s.arriving ??= [];
    s.challenges ??= []; // bản lưu từ trước khi có thử thách
    for (const x of s.survivors) (x.sick ??= null), (x.stress ??= null), (x.streaks.indoors ??= 0); // bản lưu từ trước khi có bệnh, ngáo
    return playable(s, c) ? s : null;
  } catch {
    return null; // JSON hỏng, thiếu trường hoặc localStorage bị chặn
  }
}

/** Đủ mọi thứ rules.ts và giao diện sẽ đọc. Thiếu hẳn một trường thì ném lỗi, loadSave bắt. */
function playable(s: GameState, c: Content): boolean {
  const num = (...xs: unknown[]) => xs.every(Number.isFinite);
  const event = (id: string) => c.events.some((e) => e.id === id);
  return (
    s.phase === "journal" &&
    num(s.day, s.progress, s.rngState, ...RESOURCES.flatMap((r) => [s.resources[r], s.used[r]]), ...Object.values(s.lastSeen)) &&
    s.challenges.every((id) => c.balance.challenges.some((x) => x.id === id)) &&
    typeof s.flags === "object" && s.flags !== null &&
    [...s.items, ...s.wrecks, ...s.arriving.flatMap((e) => (e.type === "addItem" ? [e.item] : [])), ...s.survivors.flatMap((x) => x.away?.gear ?? [])].every((id) => c.items.some((it) => it.id === id)) &&
    s.scheduled.every((x) => event(x.event) && num(x.day)) &&
    (s.currentEvent === null || event(s.currentEvent)) &&
    s.journal.every((j) => typeof j.text === "string" && num(j.day, ...(j.changes ?? []).map((x) => x.delta))) &&
    s.survivors.length === c.balance.characters.length &&
    s.survivors.every((x, i) => x.id === c.balance.characters[i]!.id && typeof x.collapsed === "boolean" && num(...STATS.map((k) => x.stats[k]), ...STREAKS.map((k) => x.streaks[k])) && (x.sick === null || num(x.sick.left)) && (x.stress === null || num(x.stress.left)) && (x.away === null || num(x.away.days, x.away.left))) &&
    s.survivors.some((x) => !x.collapsed)
  );
}
