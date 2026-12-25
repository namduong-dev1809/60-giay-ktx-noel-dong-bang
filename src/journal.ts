// Phase 2: giao diện sổ tay. Mọi thay đổi state đi qua rules.ts.
import { el } from "./dom.ts";
import { alive, checkAll, choose, endDay, modifier, planCost, planError } from "./rules.ts";
import type { Content, DayAction, DayPlan, GameState, ResourceId, StatId } from "./types.ts";

const RES: Record<ResourceId, string> = { food: "🍜 Mì", water: "💧 Nước", power: "🔋 Pin" };
const STAT: Record<StatId, string> = { satiety: "No", hydration: "Nước", warmth: "Ấm" };
const ACTION: Record<DayAction, string> = { rest: "Nghỉ", work: "Làm đồ án", expedition: "Ra ngoài" };

export function runJournal(root: HTMLElement, c: Content, start: GameState, onEnd: (s: GameState) => void): void {
  let s = start;
  let plan = freshPlan();
  const b = c.balance;

  function freshPlan(): DayPlan {
    return { heat: false, survivors: Object.fromEntries(s.survivors.map((x) => [x.id, { eat: false, drink: false, action: "rest" as const }])) };
  }

  function update(next: GameState, focusId = "journal-title"): void {
    if (next.day !== s.day) (s = next), (plan = freshPlan());
    s = next;
    if (s.phase === "ended") return onEnd(s);
    render(focusId);
  }

  function render(focusId?: string): void {
    root.replaceChildren(
      el("div", { class: "book" },
        el("section", { class: "page" },
          el("h1", { id: "journal-title", tabindex: "-1" }, `Ngày ${s.day} / ${b.totalDays}`),
          stock(),
          el("div", { class: "people" }, ...s.survivors.map(person)),
          el("h2", {}, "Nhật ký"),
          journalLog(s),
        ),
        el("section", { class: "page" }, ...(s.currentEvent ? eventView() : planView())),
      ),
    );
    if (focusId) document.getElementById(focusId)?.focus();
  }

  function stock(): HTMLElement {
    const cost = s.currentEvent ? { food: 0, water: 0, power: 0 } : planCost(s, plan, c);
    const tools = s.items.map((id) => c.items.find((x) => x.id === id)!).map((x) => `${x.sprite} ${x.name}`);
    return el("div", {},
      el("p", { class: "stock" }, ...(Object.keys(RES) as ResourceId[]).map((r) =>
        el("span", { class: cost[r] > s.resources[r] ? "bad" : "" }, `${RES[r]}: ${s.resources[r]}${cost[r] ? ` (dùng ${cost[r]})` : ""}`))),
      el("p", { class: "tools" }, tools.length ? tools.join("   ") : "Không có đồ dùng nào."),
      bar("Đồ án", s.progress, b.progressMax, "progress"),
    );
  }

  function bar(label: string, value: number, max: number, kind = ""): HTMLElement {
    const low = !kind && value < b.work.tiredBelow;
    return el("div", { class: `bar ${kind} ${low ? "low" : ""}` },
      el("span", {}, label),
      el("div", { class: "track" }, el("div", { class: "fill", style: `width:${(value / max) * 100}%` })),
      el("span", { class: "n" }, String(Math.round(value))),
    );
  }

  function person(x: GameState["survivors"][number]): HTMLElement {
    const ch = b.characters.find((y) => y.id === x.id)!;
    return el("article", { class: x.collapsed ? "person out" : "person", style: `--shirt:${ch.color}` },
      el("h3", {}, ch.name),
      ...(x.collapsed ? [el("p", {}, "Đang ở trạm y tế")] : (Object.keys(STAT) as StatId[]).map((k) => bar(STAT[k], x.stats[k], b.statMax))),
    );
  }

  function eventView(): HTMLElement[] {
    const ev = c.events.find((e) => e.id === s.currentEvent)!;
    return [
      el("h2", {}, ev.title),
      el("p", { class: "story" }, ev.text),
      el("div", { class: "choices" }, ...ev.choices.map((ch) => {
        const ok = checkAll(ch.conditions, s);
        return el("button", { type: "button", disabled: !ok, click: () => update(choose(s, ch.id, c)) }, ok ? ch.text : `${ch.text} (chưa đủ điều kiện)`);
      })),
    ];
  }

  function planView(): HTMLElement[] {
    const err = planError(s, plan, c);
    const hasTool = s.items.includes(b.work.requiresItem);
    const check = (id: string, label: string, value: boolean, set: (v: boolean) => void) =>
      el("label", {}, el("input", { type: "checkbox", id, checked: value, change: (e) => (set((e.target as HTMLInputElement).checked), render(id)) }), ` ${label}`);
    const rows = alive(s).map((x) => {
      const p = plan.survivors[x.id]!;
      const name = b.characters.find((y) => y.id === x.id)!.name;
      return el("fieldset", {},
        el("legend", {}, name),
        check(`${x.id}-eat`, "Ăn mì", p.eat, (v) => (p.eat = v)),
        check(`${x.id}-drink`, "Uống nước", p.drink, (v) => (p.drink = v)),
        el("div", { class: "actions" }, ...(Object.keys(ACTION) as DayAction[]).map((a) =>
          el("label", {},
            el("input", {
              type: "radio", id: `${x.id}-${a}`, name: `${x.id}-action`, checked: p.action === a, disabled: a === "work" && !hasTool,
              change: () => ((p.action = a), render(`${x.id}-${a}`)),
            }), ` ${ACTION[a]}`))),
      );
    });
    return [
      el("h2", {}, "Kế hoạch hôm nay"),
      ...rows,
      check("heat", `Bật túi sưởi cho cả phòng (${b.heat.powerCost} pin, ấm +${b.heat.warmthGain})`, plan.heat, (v) => (plan.heat = v)),
      el("p", { class: "note" }, `Mì: no +${b.rationGain.food}. Nước: +${b.rationGain.water}. Làm đồ án tốn ${b.work.powerCost} pin cho cả nhóm, mỗi người thêm ${b.work.progress}% (một nửa nếu có chỉ số dưới ${b.work.tiredBelow}), mất thêm ${b.work.warmthCost} ấm. Ra ngoài mất thêm ${b.expedition.warmthCost + modifier(s, c, "expeditionWarmthCost")} ấm. Mỗi đêm mất: no ${b.decay.satiety}, nước ${b.decay.hydration}, ấm ${b.decay.warmth + modifier(s, c, "warmthDecay")}.`),
      el("p", { class: "error", role: "status" }, err ?? ""),
      el("button", { type: "button", class: "primary", disabled: err !== null, click: () => update(endDay(s, plan, c)) }, "Qua ngày"),
    ];
  }

  render("journal-title");
}

export function journalLog(s: GameState): HTMLElement {
  if (!s.journal.length) return el("p", { class: "note" }, "Trang giấy còn trắng.");
  return el("ol", { class: "log" }, ...[...s.journal].reverse().map((j) => el("li", {}, el("b", {}, `Ngày ${j.day}. `), j.text)));
}
