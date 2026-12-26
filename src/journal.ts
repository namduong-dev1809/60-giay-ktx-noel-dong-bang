// Phase 2: phòng KTX toàn màn hình, sổ tay bung đè lên khi cần. Mọi thay đổi state đi qua rules.ts.
import { music, sfx } from "./audio.ts";
import { curtain, el } from "./dom.ts";
import { iconEl, supplyOf, whatIcon } from "./icons.ts";
import { changeLabel, choiceTags, labelText, RES } from "./labels.ts";
import type { Label } from "./labels.ts";
import { alive, checkAll, choose, endDay, funItem, home, nameOf, nightCold, planCost, planError, suggestPlan, tripCold, tripOf } from "./rules.ts";
import { clearSave, save } from "./save.ts";
import { rattleDoor, sceneView } from "./scene.ts";
import { RESOURCES, SUBMITTED } from "./types.ts";
import type { Content, DayAction, DayPlan, GameState, JournalEntry, StatId, Trip } from "./types.ts";

const STAT: Record<StatId, string> = { satiety: "No", hydration: "Nước", warmth: "Ấm" };
const TABS = { log: "Nhật ký", event: "Sự kiện", plan: "Kế hoạch" };
type Tab = keyof typeof TABS;
const WAITING = "Đã xong bài, đang chờ sóng để nộp. Nhớ chừa 1 pin.";
const SENT = "Đã nộp bài kèm tin kêu cứu. Ráng trụ tới lúc đoàn cứu hộ vào được KTX.";
const ACTION: Record<DayAction, string> = { rest: "Nghỉ", work: "Làm đồ án", expedition: "Ra ngoài" };

export function runJournal(root: HTMLElement, c: Content, start: GameState, onEnd: (s: GameState) => void): void {
  let s = start;
  let plan = suggestPlan(s, c);
  const b = c.balance;
  let tab: Tab = "log";
  let page = s.day; // trang nhật ký đang xem
  let news = s.day > 1 ? s.journal.slice(-1) : []; // ngày 1 đã mở sẵn trang Nhật ký. Chuyện đêm qua, hiện ngay trong phòng để khỏi phải mở sổ; chơi tiếp thì nhắc lại mục cuối
  let decided = ""; // lựa chọn hôm nay. Kết quả nằm ở trang nhật ký sáng mai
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
    page = s.day;
    sfx.page();
    render();
    book.showModal();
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
    morning.replaceChildren(
      el("header", {}, el("h2", {}, `Ngày ${s.day}`), ...buttons), // nút nằm trên cùng để không nhảy chỗ khi chữ dài ngắn khác nhau
      ...news.slice(-6).map((j) => el("div", {}, el("p", {}, j.text), ...chips(j, c))),
      ...(waiting() ? [el("p", { class: "note" }, waiting())] : []),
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
    const parts = [...who("Ăn", (p) => p.eat), ...who("Uống", (p) => p.drink), ...who("Làm đồ án", (p) => p.action === "work"), ...who("Ra ngoài", (p) => p.action === "expedition"), ...who("Uống thuốc", (p) => p.medicine === true), ...(plan.heat ? ["Bật túi sưởi"] : [])];
    return parts.length ? `${parts.join(". ")}.` : home(s).length ? "Hôm nay cả phòng nghỉ, để dành đồ." : "Phòng trống, chỉ còn chờ người về.";
  }

  const pass = () => update(endDay(s, plan, c));
  const waiting = () => (s.flags[SUBMITTED] ? SENT : s.progress >= b.progressMax ? WAITING : "");

  function turnTo(next: Tab, focusId = "journal-title"): void {
    if (next === tab) return;
    tab = next;
    page = s.day;
    sfx.page();
    render(focusId);
    book.querySelector(".leaf")!.classList.add("turn");
  }

  function update(next: GameState): void {
    const newDay = next.day !== s.day;
    if (newDay) (news = next.journal.filter((j) => j.day > s.day)), (decided = ""); // gồm cả kết quả event hôm qua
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
    knock();
    shelter.append(curtain(`Ngày ${s.day}`));
  }

  /** Tiêu đề và nút cố định, chỉ phần thân cuộn. */
  function render(focusId?: string): void {
    const old = book.querySelector<HTMLElement>(".body");
    const key = `${tab} ${page} ${s.day} ${s.currentEvent}`;
    const top = old?.dataset.key === key ? old.scrollTop : 0; // vẽ lại vì vừa đánh dấu một ô thì giữ nguyên chỗ đang đọc
    const view = { log: logView, event: eventView, plan: planView }[tab]();
    const body = el("div", { class: "body", tabindex: "0", "aria-label": TABS[tab] }, ...view.body);
    body.dataset.key = key;
    const sheet = el("div", { class: "page", id: "page", role: "tabpanel", "aria-labelledby": `tab-${tab}` },
      el("div", { class: "leaf" },
        el("header", { class: "head" }, el("h1", { id: "journal-title", tabindex: "-1" }, `Ngày ${tab === "log" ? page : s.day}`), ...(tab === "log" ? [turner(-1, "← Ngày trước"), turner(1, "Ngày sau →")] : [])),
        ...(tab === "log" && page < s.day ? [] : [stock()]), // kho là của hôm nay, xem trang cũ thì không hiện
        body,
        el("div", { class: "go" }, ...view.foot),
      ),
    );
    const tabs = el("div", { class: "tabs", role: "tablist", "aria-label": "Các trang sổ" }, ...(Object.keys(TABS) as Tab[]).map((k) =>
      el("button", { type: "button", role: "tab", id: `tab-${k}`, "aria-controls": "page", "aria-selected": String(k === tab), click: () => turnTo(k, `tab-${k}`) },
        TABS[k], ...(k === "event" && s.currentEvent ? [el("b", {}, "!")] : []))));
    book.replaceChildren(sheet, tabs, el("button", { type: "button", class: "shut", "aria-label": "Đóng sổ", click: () => book.close() }, "Đóng (Esc)"));
    body.scrollTo({ top, behavior: "instant" });
    if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
  }

  const turner = (step: 1 | -1, text: string) =>
    el("button", { type: "button", class: "turner", hidden: page + step < 1 || page + step > s.day, click: () => ((page += step), sfx.page(), render("journal-title")) }, text);

  function stock(): HTMLElement {
    const cost = tab !== "plan" ? { food: 0, water: 0, power: 0 } : planCost(s, plan, c);
    const tools = s.items.map((id) => c.items.find((x) => x.id === id)!);
    return el("div", { class: "stock" },
      ...RESOURCES.map((r) => {
        const it = supplyOf(c, r);
        return el("span", { class: cost[r] > s.resources[r] ? "bad" : "" }, ...(it ? [iconEl(it)] : []), `${RES[r]} ${s.resources[r]}${cost[r] ? ` (dùng ${cost[r]})` : ""}`);
      }),
      ...tools.map((it) => el("span", {}, iconEl(it), it.name)),
      bar("Đồ án", "progress", s.progress, b.progressMax, "progress"),
      ...(waiting() ? [el("b", { class: "waiting" }, waiting())] : []),
    );
  }

  function bar(label: string, what: string, value: number, max: number, kind = ""): HTMLElement {
    const low = !kind && value < b.work.tiredBelow;
    return el("div", { class: `bar ${kind} ${low ? "low" : ""}` },
      el("span", {}, whatIcon(c, what, 22), label),
      el("div", { class: "track" }, el("div", { class: "fill", style: `width:${(value / max) * 100}%` })),
      el("span", { class: "n" }, String(Math.round(value))),
    );
  }

  /** Một dòng cho mỗi người: chỉ số bên trái, lựa chọn (nếu có) bên phải. */
  function person(x: GameState["survivors"][number], ...controls: Node[]): HTMLElement {
    const ch = b.characters.find((y) => y.id === x.id)!;
    return el("fieldset", { class: "person", style: `--shirt:${ch.color}` },
      el("legend", { title: ch.trait.text }, ch.name, ...(x.sick && !x.collapsed ? [el("b", { class: "sick" }, "Ốm")] : []), ...(x.stress && !x.collapsed ? [el("b", { class: "sick dazed" }, "Ngáo")] : [])),
      x.collapsed ? el("p", {}, "Đang ở trạm y tế.") : x.away ? el("p", {}, "Đang ở ngoài, chưa biết hôm nào về.") : el("div", { class: "bars" }, ...(Object.keys(STAT) as StatId[]).map((k) => bar(STAT[k], k, x.stats[k], b.statMax))),
      ...controls,
      ...(controls.length ? [el("p", { class: "note trait" }, ch.trait.text)] : []),
      ...(x.justBack && !x.sick && !x.collapsed ? [el("p", { class: "note" }, "Vừa về sáng nay, ở phòng một đêm rồi mới đi tiếp được.")] : []),
      ...(x.stress && !x.collapsed && !x.away ? [el("p", { class: "note" }, dazed(x.stress.left))] : []),
      ...(x.sick && !x.collapsed ? [el("p", { class: "note" }, `Đang sốt, chỉ nằm nghỉ được. Cần thêm ${x.sick.left} đêm được ăn hoặc uống và có túi sưởi thì khỏi.`)] : []),
    );
  }

  function dazed(left: number): string {
    const fun = funItem(s, c), nights = Math.ceil(left / (1 + (fun?.fun ?? 0)));
    return `Đang ngáo, làm đồ án chậm và dễ làm hỏng đồ. Nghỉ thêm ${nights} đêm là tỉnh${fun ? `, nhờ có ${fun.name}` : ". Có đồ giải trí trong phòng thì nhanh hơn"}.`;
  }

  const next = (text: string, to: Tab) => el("button", { type: "button", class: "primary", click: () => turnTo(to) }, text);
  interface View { body: Node[]; foot: Node[] }

  function logView(): View {
    const entries = s.journal.filter((j) => j.day === page);
    return {
      body: entries.length ? entries.map((j) => story(j, c)) : [el("p", { class: "story" }, "Một đêm trôi qua, không có gì đáng ghi.")],
      foot: page < s.day ? [] : [next(s.currentEvent ? "Hôm nay có chuyện" : "Chia đồ", s.currentEvent ? "event" : "plan")],
    };
  }

  function eventView(): View {
    const people = () => el("div", { class: "status" }, ...s.survivors.map((x) => person(x)));
    const ev = c.events.find((e) => e.id === s.currentEvent);
    if (!ev) {
      const done = s.journal.some((j) => j.day > s.day); // đã chọn, kể cả khi vừa tải lại trang
      return {
        body: [
          el("h2", {}, done ? "Đã quyết xong" : "Hôm nay yên ắng"),
          el("p", { class: "story" }, done ? `${decided ? `${decided}. ` : ""}Chuyện rồi ra sao, sáng mai mở nhật ký mới biết. Được mất gì cũng tới mai mới tính.` : "Không có chuyện gì xảy ra."),
          people(),
          planNote(),
        ],
        foot: risky() ? [next("Chia đồ", "plan")] : [el("button", { type: "button", class: "primary", click: pass }, "Qua ngày"), el("button", { type: "button", click: () => turnTo("plan") }, "Chia đồ lại")],
      };
    }
    return {
      body: [
        el("h2", {}, ev.title),
        el("p", { class: "story" }, ev.text),
        el("div", { class: "choices" }, ...ev.choices.map((ch) => {
          const ok = checkAll(ch.conditions, s);
          const tags = choiceTags(ch, s, c);
          return el("button", { type: "button", class: "choice", disabled: !ok, click: () => ((decided = ch.text.replace(/[.!?…]+$/, "")), update(choose(s, ch.id, c))) },
            el("span", {}, ch.text, ...tags.map((x) => el("i", { class: `tag ${x.missing ? "missing" : ""}`, title: labelText(x) }, ...face(x, c, x.spell)))),
            ...(ok || tags.some((x) => x.missing) ? [] : [el("small", {}, "chưa đủ điều kiện")]));
        })),
        people(),
      ],
      foot: [],
    };
  }

  function planView(): View {
    const err = s.currentEvent ? "Giải quyết chuyện hôm nay ở trang Sự kiện đã." : planError(s, plan, c);
    const hasTool = s.items.includes(b.work.requiresItem);
    const check = (id: string, label: string, value: boolean, set: (v: boolean) => void) =>
      el("label", {}, el("input", { type: "checkbox", id, checked: value, change: (e) => (set((e.target as HTMLInputElement).checked), render(id)) }), el("span", {}, label));
    const radio = (id: string, name: string, checked: boolean, disabled: boolean, pick: () => void, ...label: (Node | string)[]) =>
      el("label", {}, el("input", { type: "radio", id, name, checked, disabled, change: () => (pick(), render(id)) }), el("span", {}, ...label));
    const packable = c.items.filter((it) => s.items.includes(it.id) && tripOf(c, it.id));
    const rows = s.survivors.map((x) => {
      if (x.collapsed || x.away) return person(x);
      const p = plan.survivors[x.id]!;
      const trip = tripOf(c, p.gear);
      return person(x,
        el("div", { class: "controls" },
          el("div", {},
            check(`${x.id}-eat`, "Ăn mì", p.eat, (v) => (p.eat = v)),
            check(`${x.id}-drink`, "Uống nước", p.drink, (v) => (p.drink = v)),
            ...(x.sick && s.items.includes(b.sick.cureItem) ? [check(`${x.id}-medicine`, "Uống thuốc cảm", p.medicine === true, (v) => (v ? (p.medicine = true) : delete p.medicine))] : [])),
          el("div", {}, ...(Object.keys(ACTION) as DayAction[]).map((a) =>
            radio(`${x.id}-${a}`, `${x.id}-action`, p.action === a, (x.sick !== null && a !== "rest") || (a === "expedition" && x.justBack === true) || (a === "work" && (!hasTool || s.progress >= b.progressMax)), () => (p.action = a), ACTION[a])))),
        ...(p.action !== "expedition" ? [] : [el("div", { class: "pack", role: "radiogroup", "aria-label": `${nameOf(c, x.id)} mang theo` },
          el("b", {}, packable.length ? "Mang theo:" : "Không có món nào đáng mang theo."),
          ...(packable.length ? [radio(`${x.id}-gear-none`, `${x.id}-gear`, !p.gear, false, () => delete p.gear, "Không mang")] : []),
          ...packable.map((it) => radio(`${x.id}-gear-${it.id}`, `${x.id}-gear`, p.gear === it.id, false, () => (p.gear = it.id), iconEl(it, 28), it.name)),
          el("p", { class: "note" }, `Mất ${tripCold(c, p.gear)} ấm lúc đi.${trip ? ` ${tripText(trip)}` : ""}`))]),
      );
    });
    return {
      body: [
        el("h2", {}, "Kế hoạch hôm nay"),
        ...rows,
        check("heat", `Bật túi sưởi cho cả phòng (${b.heat.powerCost} pin, ấm +${b.heat.warmthGain})`, plan.heat, (v) => (plan.heat = v)),
        el("p", { class: "note" }, `Mì: no +${b.rationGain.food}. Nước: +${b.rationGain.water}. Làm đồ án tốn ${b.work.powerCost} pin cho cả nhóm, mỗi người thêm ${b.work.progress}% (một nửa nếu có chỉ số dưới ${b.work.tiredBelow}), mất thêm ${b.work.warmthCost} ấm. Ra ngoài mất ${tripCold(c)} ấm, đi ${b.expedition.days.min} tới ${b.expedition.days.max} ngày. Tay không thì dễ về trắng tay, không có đồ giữ ấm thì dễ ốm. Ấm dưới ${b.sick.coldBelow} qua đêm cũng dễ ốm. Mỗi đêm mất: no ${b.decay.satiety}, nước ${b.decay.hydration}, ấm ${nightCold(s, c).toLocaleString("vi")}.`),
      ],
      foot: [
        el("button", { type: "button", class: "primary", disabled: err !== null || !alive(s).length, click: pass }, "Qua ngày"),
        el("p", { class: "error", role: "status" }, err ?? ""),
      ],
    };
  }

  /** Có người tới gõ cửa phòng. Chờ màn đen sang ngày mờ đi mới thấy cửa rung, và cũng kịp nạp file tiếng. */
  function knock(): void {
    const id = s.currentEvent;
    if (c.events.find((e) => e.id === id)?.knock) setTimeout(() => shelter.isConnected && s.currentEvent === id && (sfx.knock(), rattleDoor()), 1500);
  }

  remind();
  knock();
  if (s.day === 1) open("log");
}

/** Món mang theo giúp gì và dễ mất tới đâu. */
function tripText(t: Trip): string {
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  return [
    ...(t.loot ? ["Dễ kiếm thêm đồ."] : []),
    ...((t.risk ?? 1) < 1 ? ["Ít khi phải về tay không."] : []),
    ...(t.breaks ? [`${pct(t.breaks)} bị hỏng.`] : []),
    ...(t.lost ? [`${pct(t.lost)} bị rơi mất.`] : []),
  ].join(" ");
}

/** Dãy nhãn +/- của một mục nhật ký, rỗng nếu không có gì thay đổi. */
/** Chữ + icon. Tên bị icon thay vẫn nằm trong DOM cho trình đọc màn hình. */
const face = (x: Label, c: Content, spell = false): (Node | string)[] =>
  x.what ? [`${x.text} `, whatIcon(c, x.what, 25), el("span", { class: spell ? "" : "sr" }, x.name!)] : [x.text];

function chips(j: JournalEntry, c: Content): HTMLElement[] {
  return j.changes?.length ? [el("ul", { class: "chips" }, ...j.changes.map((x) => {
    const label = changeLabel(x, c);
    return el("li", { class: x.delta > 0 ? "up" : "down", title: labelText(label) }, ...face(label, c));
  }))] : [];
}

const story = (j: JournalEntry, c: Content): HTMLElement => el("div", { class: "entry" }, el("p", { class: "story" }, j.text), ...chips(j, c));

/** Cả ván, cho màn kết. Ngày mới nhất nằm trên, chuyện trong cùng một ngày xếp theo thứ tự xảy ra. */
export function journalLog(s: GameState, c: Content): HTMLElement {
  return el("ol", { class: "log", tabindex: "0" }, ...[...s.journal].sort((x, y) => y.day - x.day).map((j) => el("li", {}, el("b", {}, `Ngày ${Math.min(j.day, s.day)}. `), j.text, ...chips(j, c))));
}
