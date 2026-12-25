// Phase 2: phòng trú ẩn toàn màn hình, sổ tay bung đè lên khi cần. Mọi thay đổi state đi qua rules.ts.
import { music, sfx } from "./audio.ts";
import { el } from "./dom.ts";
import { iconEl, supplyOf } from "./icons.ts";
import { alive, canSubmit, checkAll, choose, endDay, home, modifier, nameOf, nightCold, planCost, planError, submit, suggestPlan } from "./rules.ts";
import { clearSave, save } from "./save.ts";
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
  let plan = suggestPlan(s, c);
  const b = c.balance;
  let tab: Tab = "log";
  let news = s.day > 1 ? s.journal.slice(-1) : []; // ngày 1 đã mở sẵn trang Nhật ký. Chuyện đêm qua, hiện ngay trong phòng để khỏi phải mở sổ; chơi tiếp thì nhắc lại mục cuối
  let sure = false; // đã bấm nộp bài dở một lần
  // <dialog> lo sẵn Esc để đóng, giữ focus trong sổ và lớp nền tối.
  const book = el("dialog", { class: "notebook", "aria-labelledby": "journal-title", close: () => (sfx.page(), remind()), click: (e) => e.target === book && book.close() }) as HTMLDialogElement;
  const icon = el("button", { type: "button", class: "bookicon", click: () => open() });
  const morning = el("section", { class: "morning", "aria-label": "Sáng nay" });
  const shelter = el("div", { class: "shelter" }, sceneView(c, () => s), morning, icon, book);
  root.replaceChildren(shelter);
  music("bgm-shelter");
  save(s);

  document.addEventListener("keydown", function onTab(e) {
    if (!shelter.isConnected) return document.removeEventListener("keydown", onTab);
    if (e.key !== "Tab" || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || document.querySelector("dialog[open]")) return;
    e.preventDefault();
    if (!e.repeat) open();
  });

  function open(at?: Tab): void {
    tab = at ?? (s.currentEvent ? "event" : "plan");
    sure = false;
    sfx.page();
    render();
    book.showModal();
    shrink();
    document.getElementById("journal-title")?.focus();
  }

  /** Biểu tượng sổ ở góc phòng, nhắc việc còn dở. */
  function remind(): void {
    if (s.phase === "ended") return; // sự kiện close tới trễ, sau khi đã sang màn kết
    const todo = s.currentEvent ? "Có chuyện!" : "Chưa chia đồ";
    icon.classList.toggle("urgent", s.currentEvent !== null);
    icon.setAttribute("aria-label", `Mở sổ tay. ${todo}`);
    icon.replaceChildren(el("b", {}, todo), el("span", {}, "Sổ tay (Tab)"));
    greet();
  }

  /** Mẩu giấy trong phòng: chuyện đêm qua, và nút qua ngày luôn khi không có gì phải quyết. */
  function greet(): void {
    const again = (e: Event) => (e as KeyboardEvent).repeat && e.preventDefault(); // giữ phím Enter không được lướt qua nhiều ngày
    const button = (text: string, click: () => void) => el("button", { type: "button", class: "primary", click, keydown: again }, text);
    const buttons = s.currentEvent ? [button("Xem có chuyện gì", () => open())] : risky() ? [button("Mở sổ chia đồ", () => open())] : [button("Qua ngày", pass)];
    if (!s.currentEvent && s.progress >= b.progressMax) buttons.push(button("Nộp bài", hand));
    morning.replaceChildren(
      el("header", {}, el("h2", {}, `Ngày ${s.day}`), ...buttons), // nút nằm trên cùng để không nhảy chỗ khi chữ dài ngắn khác nhau
      ...news.slice(-4).map((j) => el("p", {}, j.text)),
      ...(s.currentEvent ? [] : [planNote()]),
    );
    if (!book.open) morning.querySelector("button")?.focus({ preventScroll: true });
  }

  /** Kế hoạch đang có không chạy được hoặc làm ai đó gục: bắt xem trang Kế hoạch, không cho bấm lướt qua. */
  const risky = () => planError(s, plan, c) !== null || alive(endDay(s, plan, c)).length < alive(s).length;
  const planNote = () => (risky() ? el("p", { class: "error" }, "Cứ thế này thì đêm nay có người gục.") : el("p", { class: "note" }, planText()));

  /** Tóm tắt kế hoạch trong một dòng. */
  function planText(): string {
    const who = (label: string, pick: (p: DayPlan["survivors"][string]) => boolean) => {
      const names = home(s).filter((x) => pick(plan.survivors[x.id]!)).map((x) => nameOf(c, x.id));
      return names.length ? [`${label}: ${names.join(", ")}`] : [];
    };
    const parts = [...who("Ăn", (p) => p.eat), ...who("Uống", (p) => p.drink), ...who("Làm đồ án", (p) => p.action === "work"), ...who("Ra ngoài", (p) => p.action === "expedition"), ...(plan.heat ? ["Bật túi sưởi"] : [])];
    return parts.length ? `${parts.join(". ")}.` : home(s).length ? "Hôm nay cả phòng nghỉ, để dành đồ." : "Phòng trống, chỉ còn chờ người về.";
  }

  const pass = () => update(endDay(s, plan, c));
  const hand = () => update(submit(s, c));

  function turnTo(next: Tab, focusId = "journal-title"): void {
    if (next === tab) return;
    tab = next;
    sfx.page();
    render(focusId);
    book.querySelector(".leaf")!.classList.add("turn");
  }

  function update(next: GameState): void {
    const newDay = next.day !== s.day;
    if (newDay) news = next.journal.slice(s.journal.length);
    s = next;
    // Lưu cả sau khi chọn event, để tải lại trang không chọn lại được.
    if (s.phase === "ended") clearSave();
    else save(s);
    if (s.phase === "ended") return sfx.page(), music(null), onEnd(s);
    if (!newDay) return (plan = suggestPlan(s, c, plan)), sfx.page(), render("journal-title");
    // Qua đêm: sổ gập lại, trời sáng, chuyện đêm qua hiện trên mẩu giấy trong phòng.
    plan = suggestPlan(s, c, plan);
    if (book.open) book.close();
    else sfx.page();
    remind(); // không chờ sự kiện close: nó tới trễ, bấm nhanh sẽ gặp mẩu giấy cũ
    shelter.append(el("div", { class: "dawn", "aria-hidden": "true", animationend: (e) => (e.target as HTMLElement).remove() }, `Ngày ${s.day}`));
  }

  /** Trang không cuộn: chữ dài quá khổ giấy thì thu nhỏ cho vừa. */
  function shrink(): void {
    const page = book.querySelector<HTMLElement>(".page"), leaf = book.querySelector<HTMLElement>(".leaf");
    if (!book.open || !page || !leaf) return;
    // Không dùng getBoundingClientRect: lúc sổ đang bung ra, transform làm số đo nhỏ hơn thật.
    for (let z = 1; z >= 0.4; z -= 0.03) {
      leaf.style.zoom = String(z);
      if (page.scrollHeight <= page.clientHeight) return;
    }
  }
  window.addEventListener("resize", function onResize() {
    if (!shelter.isConnected) return window.removeEventListener("resize", onResize);
    shrink();
  });

  function render(focusId?: string): void {
    const page = el("div", { class: "page", id: "page", role: "tabpanel", "aria-labelledby": `tab-${tab}` },
      el("div", { class: "leaf" },
        el("h1", { id: "journal-title", tabindex: "-1" }, `Ngày ${s.day}`),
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
      x.collapsed ? el("p", {}, "Đang ở trạm y tế.") : x.away ? el("p", {}, "Đang ở ngoài, chưa biết hôm nào về.") : el("div", { class: "bars" }, ...(Object.keys(STAT) as StatId[]).map((k) => bar(STAT[k], x.stats[k], b.statMax))),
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
      // Mục 0 là lời mở đầu, đã có ở trang Nhật ký.
      const today = s.journal.filter((j, i) => i > 0 && j.day === s.day).map((j) => el("p", { class: "story" }, j.text));
      return [
        el("h2", {}, today.length ? "Chuyện hôm nay" : "Hôm nay yên ắng"),
        ...(today.length ? today : [el("p", { class: "story" }, "Không có chuyện gì xảy ra.")]),
        el("div", { class: "status" }, ...s.survivors.map((x) => person(x))),
        planNote(),
        risky() ? next("Chia đồ", "plan") : el("div", { class: "go" }, el("button", { type: "button", class: "primary", click: pass }, "Qua ngày"), el("button", { type: "button", click: () => turnTo("plan") }, "Chia đồ lại")),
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
      if (x.collapsed || x.away) return person(x);
      const p = plan.survivors[x.id]!;
      return person(x, el("div", { class: "controls" },
        el("div", {},
          check(`${x.id}-eat`, "Ăn mì", p.eat, (v) => (p.eat = v)),
          check(`${x.id}-drink`, "Uống nước", p.drink, (v) => (p.drink = v))),
        el("div", {}, ...(Object.keys(ACTION) as DayAction[]).map((a) =>
          el("label", {},
            el("input", {
              type: "radio", id: `${x.id}-${a}`, name: `${x.id}-action`, checked: p.action === a, disabled: a === "work" && (!hasTool || s.progress >= b.progressMax),
              change: () => ((p.action = a), render(`${x.id}-${a}`)),
            }), el("span", {}, ACTION[a])))),
      ));
    });
    return [
      el("h2", {}, "Kế hoạch hôm nay"),
      ...rows,
      check("heat", `Bật túi sưởi cho cả phòng (${b.heat.powerCost} pin, ấm +${b.heat.warmthGain})`, plan.heat, (v) => (plan.heat = v)),
      el("p", { class: "note" }, `Mì: no +${b.rationGain.food}. Nước: +${b.rationGain.water}. Làm đồ án tốn ${b.work.powerCost} pin cho cả nhóm, mỗi người thêm ${b.work.progress}% (một nửa nếu có chỉ số dưới ${b.work.tiredBelow}), mất thêm ${b.work.warmthCost} ấm. Ra ngoài mất ${b.expedition.warmthCost + modifier(s, c, "expeditionWarmthCost")} ấm, đi ${b.expedition.days.min} tới ${b.expedition.days.max} ngày. Mỗi đêm mất: no ${b.decay.satiety}, nước ${b.decay.hydration}, ấm ${nightCold(s, c)}.`),
      el("div", { class: "go" },
        el("button", { type: "button", class: "primary", disabled: err !== null || !alive(s).length, click: pass }, "Qua ngày"),
        ...(canSubmit(s, c) ? [submitButton()] : []),
        el("p", { class: "error", role: "status" }, err ?? "")),
    ];
  }

  function submitButton(): HTMLElement {
    const done = s.progress >= b.progressMax;
    const text = done ? "Nộp bài" : sure ? `Nộp luôn bản ${s.progress}%? Bấm lần nữa` : `Nộp dở (${s.progress}%)`;
    return el("button", { type: "button", id: "submit", click: () => (done || sure ? hand() : ((sure = true), render("submit"))) }, text);
  }

  remind();
  if (s.day === 1) open("log");
}

/** Ngày mới nhất nằm trên, chuyện trong cùng một ngày xếp theo thứ tự xảy ra. */
export function journalLog(s: GameState): HTMLElement {
  if (!s.journal.length) return el("p", { class: "note" }, "Chưa có gì để ghi.");
  return el("ol", { class: "log", tabindex: "0" }, ...[...s.journal].sort((x, y) => y.day - x.day).map((j) => el("li", {}, el("b", {}, s.phase !== "ended" && j.day === s.day ? "Hôm nay. " : `Ngày ${j.day}. `), j.text)));
}
