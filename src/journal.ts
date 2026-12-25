// Phase 2: phòng trú ẩn toàn màn hình, sổ tay bung đè lên khi cần. Mọi thay đổi state đi qua rules.ts.
import { music, sfx } from "./audio.ts";
import { el } from "./dom.ts";
import { iconEl, supplyOf } from "./icons.ts";
import { alive, checkAll, choose, endDay, modifier, planCost, planError } from "./rules.ts";
import { sceneView } from "./scene.ts";
import { RESOURCES } from "./types.ts";
import type { Content, DayAction, DayPlan, GameState, ResourceId, StatId } from "./types.ts";

const RES: Record<ResourceId, string> = { food: "Mì", water: "Nước", power: "Pin" };
const STAT: Record<StatId, string> = { satiety: "No", hydration: "Nước", warmth: "Ấm" };
const TABS = { log: "Nhật ký", event: "Sự kiện", plan: "Kế hoạch" };
type Tab = keyof typeof TABS;
const ACTION: Record<DayAction, string> = { rest: "Nghỉ", work: "Làm đồ án", expedition: "Ra ngoài" };

export function runJournal(root: HTMLElement, c: Content, start: GameState, onEnd: (s: GameState) => void): void {
  let s = start;
  let plan = freshPlan();
  const b = c.balance;
  let tab: Tab = "log";
  let unread = false; // có chuyện đêm qua chưa đọc
  // <dialog> lo sẵn Esc để đóng, giữ focus trong sổ và lớp nền tối.
  const book = el("dialog", { class: "notebook", "aria-labelledby": "journal-title", close: () => (sfx.page(), remind()), click: (e) => e.target === book && book.close() }) as HTMLDialogElement;
  const icon = el("button", { type: "button", class: "bookicon", click: open });
  const shelter = el("div", { class: "shelter" }, sceneView(c, () => s), icon, book);
  root.replaceChildren(shelter);
  music("bgm-shelter");

  document.addEventListener("keydown", function onTab(e) {
    if (!shelter.isConnected) return document.removeEventListener("keydown", onTab);
    if (e.key !== "Tab" || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || document.querySelector("dialog[open]")) return;
    e.preventDefault();
    if (!e.repeat) open();
  });

  function open(): void {
    tab = unread ? "log" : s.currentEvent ? "event" : "plan";
    unread = false;
    sfx.page();
    render();
    book.showModal();
    shrink();
    document.getElementById("journal-title")?.focus();
  }

  /** Biểu tượng sổ ở góc phòng, nhắc việc còn dở. */
  function remind(): void {
    const todo = s.currentEvent ? "Có chuyện!" : "Chưa chia đồ";
    icon.classList.toggle("urgent", s.currentEvent !== null);
    icon.setAttribute("aria-label", `Mở sổ tay. ${todo}`);
    icon.replaceChildren(el("b", {}, todo), el("span", {}, "Sổ tay (Tab)"));
  }

  function turnTo(next: Tab, focusId = "journal-title"): void {
    if (next === tab) return;
    tab = next;
    sfx.page();
    render(focusId);
    book.querySelector(".leaf")!.classList.add("turn");
  }

  function freshPlan(): DayPlan {
    return { heat: false, survivors: Object.fromEntries(s.survivors.map((x) => [x.id, { eat: false, drink: false, action: "rest" as const }])) };
  }

  function update(next: GameState): void {
    const newDay = next.day !== s.day;
    s = next;
    if (s.phase === "ended") return sfx.page(), music(null), onEnd(s);
    if (!newDay) return sfx.page(), render("journal-title");
    // Qua đêm: sổ gập lại, trời sáng, ngắm phòng rồi mới mở sổ đọc tiếp.
    plan = freshPlan();
    unread = true;
    book.close();
    shelter.append(el("div", { class: "dawn", "aria-hidden": "true", animationend: (e) => (e.target as HTMLElement).remove() }, `Ngày ${s.day}`));
  }

  /** Trang không cuộn: chữ dài quá khổ giấy thì thu nhỏ cho vừa. */
  function shrink(): void {
    const page = book.querySelector<HTMLElement>(".page"), leaf = book.querySelector<HTMLElement>(".leaf");
    if (!book.open || !page || !leaf) return;
    const css = getComputedStyle(page);
    const room = page.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
    for (let z = 1; z >= 0.4; z -= 0.03) {
      leaf.style.zoom = String(z);
      if (leaf.getBoundingClientRect().height <= room) return;
    }
  }
  window.addEventListener("resize", function onResize() {
    if (!shelter.isConnected) return window.removeEventListener("resize", onResize);
    shrink();
  });

  function render(focusId?: string): void {
    const page = el("div", { class: "page", id: "page", role: "tabpanel", "aria-labelledby": `tab-${tab}` },
      el("div", { class: "leaf" },
        el("h1", { id: "journal-title", tabindex: "-1" }, `Ngày ${s.day} / ${b.totalDays}`),
        stock(),
        ...{ log: logView, event: eventView, plan: planView }[tab](),
      ),
    );
    const tabs = el("div", { class: "tabs", role: "tablist", "aria-label": "Các trang sổ" }, ...(Object.keys(TABS) as Tab[]).map((k) =>
      el("button", { type: "button", role: "tab", id: `tab-${k}`, "aria-controls": "page", "aria-selected": String(k === tab), click: () => turnTo(k, `tab-${k}`) },
        TABS[k], ...(k === "event" && s.currentEvent ? [el("b", {}, "!")] : []))));
    book.replaceChildren(page, tabs, el("button", { type: "button", class: "shut", "aria-label": "Đóng sổ", click: () => book.close() }, "Đóng (Esc)"));
    if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
    shrink();
  }

  function stock(): HTMLElement {
    const cost = tab !== "plan" ? { food: 0, water: 0, power: 0 } : planCost(s, plan, c);
    const tools = s.items.map((id) => c.items.find((x) => x.id === id)!);
    return el("div", { class: "stock" },
      ...RESOURCES.map((r) => {
        const it = supplyOf(c, r);
        return el("span", { class: cost[r] > s.resources[r] ? "bad" : "" }, ...(it ? [iconEl(it)] : []), `${RES[r]} ${s.resources[r]}${cost[r] ? ` (dùng ${cost[r]})` : ""}`);
      }),
      ...tools.map((it) => el("span", {}, iconEl(it), it.name)),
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

  /** Một dòng cho mỗi người: chỉ số bên trái, lựa chọn (nếu có) bên phải. */
  function person(x: GameState["survivors"][number], ...controls: Node[]): HTMLElement {
    const ch = b.characters.find((y) => y.id === x.id)!;
    return el("fieldset", { class: "person", style: `--shirt:${ch.color}` },
      el("legend", {}, ch.name),
      x.collapsed ? el("p", {}, "Đang ở trạm y tế.") : el("div", { class: "bars" }, ...(Object.keys(STAT) as StatId[]).map((k) => bar(STAT[k], x.stats[k], b.statMax))),
      ...controls,
    );
  }

  const next = (text: string, to: Tab) => el("div", { class: "go" }, el("button", { type: "button", class: "primary", click: () => turnTo(to) }, text));

  function logView(): HTMLElement[] {
    return [el("h2", {}, "Nhật ký"), journalLog(s), next(s.currentEvent ? "Hôm nay có chuyện" : "Chia đồ", s.currentEvent ? "event" : "plan")];
  }

  function eventView(): HTMLElement[] {
    const ev = c.events.find((e) => e.id === s.currentEvent);
    if (!ev) {
      const today = s.journal.filter((j) => j.day === s.day).map((j) => el("p", { class: "story" }, j.text));
      return [
        el("h2", {}, today.length ? "Chuyện hôm nay" : "Hôm nay yên ắng"),
        ...(today.length ? today : [el("p", { class: "story" }, "Không có chuyện gì xảy ra.")]),
        el("div", { class: "status" }, ...s.survivors.map((x) => person(x))),
        next("Chia đồ", "plan"),
      ];
    }
    return [
      el("h2", {}, ev.title),
      el("p", { class: "story" }, ev.text),
      el("div", { class: "choices" }, ...ev.choices.map((ch) => {
        const ok = checkAll(ch.conditions, s);
        return el("button", { type: "button", class: "choice", disabled: !ok, click: () => update(choose(s, ch.id, c)) }, el("span", {}, ch.text), ...(ok ? [] : [el("small", {}, "chưa đủ điều kiện")]));
      })),
      el("div", { class: "status" }, ...s.survivors.map((x) => person(x))),
    ];
  }

  function planView(): HTMLElement[] {
    const err = s.currentEvent ? "Giải quyết chuyện hôm nay ở trang Sự kiện đã." : planError(s, plan, c);
    const hasTool = s.items.includes(b.work.requiresItem);
    const check = (id: string, label: string, value: boolean, set: (v: boolean) => void) =>
      el("label", {}, el("input", { type: "checkbox", id, checked: value, change: (e) => (set((e.target as HTMLInputElement).checked), render(id)) }), el("span", {}, label));
    const rows = s.survivors.map((x) => {
      if (x.collapsed) return person(x);
      const p = plan.survivors[x.id]!;
      return person(x, el("div", { class: "controls" },
        el("div", {},
          check(`${x.id}-eat`, "Ăn mì", p.eat, (v) => (p.eat = v)),
          check(`${x.id}-drink`, "Uống nước", p.drink, (v) => (p.drink = v))),
        el("div", {}, ...(Object.keys(ACTION) as DayAction[]).map((a) =>
          el("label", {},
            el("input", {
              type: "radio", id: `${x.id}-${a}`, name: `${x.id}-action`, checked: p.action === a, disabled: a === "work" && !hasTool,
              change: () => ((p.action = a), render(`${x.id}-${a}`)),
            }), el("span", {}, ACTION[a])))),
      ));
    });
    return [
      el("h2", {}, "Kế hoạch hôm nay"),
      ...rows,
      check("heat", `Bật túi sưởi cho cả phòng (${b.heat.powerCost} pin, ấm +${b.heat.warmthGain})`, plan.heat, (v) => (plan.heat = v)),
      el("p", { class: "note" }, `Mì: no +${b.rationGain.food}. Nước: +${b.rationGain.water}. Làm đồ án tốn ${b.work.powerCost} pin cho cả nhóm, mỗi người thêm ${b.work.progress}% (một nửa nếu có chỉ số dưới ${b.work.tiredBelow}), mất thêm ${b.work.warmthCost} ấm. Ra ngoài mất thêm ${b.expedition.warmthCost + modifier(s, c, "expeditionWarmthCost")} ấm. Mỗi đêm mất: no ${b.decay.satiety}, nước ${b.decay.hydration}, ấm ${b.decay.warmth + modifier(s, c, "warmthDecay")}.`),
      el("div", { class: "go" },
        el("button", { type: "button", class: "primary", disabled: err !== null || !alive(s).length, click: () => update(endDay(s, plan, c)) }, "Qua ngày"),
        el("p", { class: "error", role: "status" }, err ?? "")),
    ];
  }

  remind();
  icon.focus();
}

export function journalLog(s: GameState): HTMLElement {
  if (!s.journal.length) return el("p", { class: "note" }, "Chưa có gì để ghi.");
  return el("ol", { class: "log", tabindex: "0" }, ...[...s.journal].reverse().map((j) => el("li", {}, el("b", {}, s.phase !== "ended" && j.day === s.day ? "Hôm nay. " : `Ngày ${j.day}. `), j.text)));
}
