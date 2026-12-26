// Nhãn ngắn cho giá phải trả của lựa chọn và biến động +/- trong nhật ký. Không đụng DOM: sổ tay vẽ `what` thành icon, `name` để đọc và để rê chuột.
import { check, checkAll, nameOf } from "./rules.ts";
import { RESOURCES, STATS } from "./types.ts";
import type { Change, Choice, Condition, Content, GameState, ItemId, ResourceId, StatId } from "./types.ts";

export const RES: Record<ResourceId, string> = { food: "Mì", water: "Nước", power: "Pin" };
/** "Đủ nước" chứ không phải "Nước", để nhãn không lẫn với bình nước trong kho. */
const STAT: Record<StatId, string> = { satiety: "No", hydration: "Đủ nước", warmth: "Ấm" };

const itemName = (c: Content, id: ItemId): string => c.items.find((x) => x.id === id)?.name ?? id;

export interface Label {
  text: string; // phần đứng trước icon
  what?: string; // ResourceId, StatId, "progress" hoặc ItemId
  name?: string;
}
export interface Tag extends Label {
  missing: boolean; // đang thiếu nên chưa chọn được
  spell?: true; // món chưa có trong phòng thì người chơi chưa biết icon, ghi cả tên
}

export const labelText = (x: Label): string => (x.name ? `${x.text} ${x.name}` : x.text);

export function changeLabel(x: Change, c: Content): Label {
  const res = RESOURCES.find((r) => r === x.what), stat = STATS.find((k) => k === x.what);
  const name = res ? RES[res] : stat ? STAT[stat] : x.what === "progress" ? "Đồ án" : itemName(c, x.what);
  return { text: `${x.who ? `${nameOf(c, x.who)}: ` : ""}${x.delta > 0 ? "+" : ""}${x.delta}${x.what === "progress" ? "%" : ""}`, what: x.what, name };
}

/** Giá phải trả và món cần có của một lựa chọn, suy ra từ content để không bao giờ lệch với luật. */
export function choiceTags(ch: Choice, s: GameState, c: Content): Tag[] {
  const tags: Tag[] = [];
  const outs = ch.outcomes.filter((o) => checkAll(o.conditions ?? [], s));
  const need = new Map<string, number>(); // res.food -> số tối thiểu
  for (const x of ch.conditions) if ("var" in x && x.op === ">=") need.set(x.var, x.value);

  for (const r of RESOURCES) {
    const loss = outs.map((o) => -o.effects.reduce((sum, e) => sum + (e.type === "resource" && e.resource === r ? e.delta : 0), 0));
    const max = Math.max(0, ...loss), min = Math.max(0, Math.min(...loss));
    const want = need.get(`res.${r}`) ?? 0, missing = s.resources[r] < want;
    if (max) tags.push({ text: min === max ? `-${max}` : min ? `-${min} tới -${max}` : `Có thể -${max}`, what: r, name: RES[r], missing });
    if (want > max) tags.push({ text: `Cần ${want}`, what: r, name: RES[r], missing });
  }

  const gone = new Set(outs.flatMap((o) => o.effects.flatMap((e) => (e.type === "removeItem" && s.items.includes(e.item) ? [e.item] : []))));
  for (const id of gone) {
    const sure = outs.every((o) => o.effects.some((e) => e.type === "removeItem" && e.item === id));
    tags.push({ text: sure ? "-1" : "Có thể mất", what: id, name: itemName(c, id), missing: false });
  }
  const other = (x: Condition): void => {
    const missing = !check(x, s);
    if ("hasItem" in x && !gone.has(x.hasItem)) tags.push({ text: "Cần", what: x.hasItem, name: itemName(c, x.hasItem), missing, spell: true });
    if ("alive" in x && missing) tags.push({ text: `${nameOf(c, x.alive)} không có ở phòng`, missing });
    if ("not" in x && "sick" in x.not && missing) tags.push({ text: `${nameOf(c, x.not.sick)} đang ốm`, missing });
    if ("not" in x && "stress" in x.not && missing) tags.push({ text: `${nameOf(c, x.not.stress)} đang ngáo`, missing });
  };
  ch.conditions.forEach(other);
  return tags;
}
