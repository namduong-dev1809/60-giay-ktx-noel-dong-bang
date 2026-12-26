import "@fontsource/patrick-hand";
import "./style.css";
import { sfx } from "./audio.ts";
import { collectionList, RESULT, tally, unlock } from "./collection.ts";
import { content as c, contentErrors } from "./content.ts";
import { curtain, el } from "./dom.ts";
import { iconEl } from "./icons.ts";
import { journalLog, runJournal } from "./journal.ts";
import { lockedOut, newGame, startJournal, tune } from "./rules.ts";
import type { ChallengeId, CharacterId, GameState } from "./types.ts";
import { clearSave, loadSave } from "./save.ts";
import { heroPortrait, runScavenge } from "./scavenge.ts";
import { sceneView } from "./scene.ts";
import { mountSettings, openSettings } from "./settings.ts";
import { atDoor, slotsOf } from "./scavengeSim.ts";
import { FONT } from "./sketch.ts";

const root = document.getElementById("app")!;
const card = (...children: (Node | string)[]) => root.replaceChildren(el("section", { class: "card" }, ...children));
const button = (text: string, click: () => void, autofocus = true) => el("button", { type: "button", class: "primary", autofocus, click }, text);
const show = (...children: (Node | string)[]) => (card(...children), root.querySelector<HTMLElement>("[autofocus]")?.focus());

// Lựa chọn ở màn đầu, giữ nguyên qua các lần Chơi lại.
let runner: CharacterId = c.balance.characters[0]?.id ?? "";
const dares = new Set<ChallengeId>();

const pct = (x: number) => `${Math.round(x * 100)}%`;

const MAX_SPEED = Math.max(...c.balance.characters.map((x) => x.run.speed ?? 1));
const MAX_SLOTS = Math.max(...c.balance.characters.map((x) => x.run.carrySlots ?? c.balance.scavenge.carrySlots));

function runnerPicker(): HTMLElement {
  return el("fieldset", { class: "runners" }, el("legend", { class: "sr" }, "Ai chạy gom đồ?"), ...c.balance.characters.map((x, i) => {
    const { carrySlots, encumbrance } = tune(c, [], x.id).balance.scavenge;
    const speed = x.run.speed ?? 1;
    return el("label", {},
      el("input", { type: "radio", name: "runner", autofocus: x.id === runner, checked: x.id === runner, change: () => ((runner = x.id), sfx.pick()) }),
      el("span", {}, heroPortrait(c, i), el("strong", {}, x.name), el("em", {}, x.run.text),
        el("small", {}, "Ôm đồ", el("i", { class: "pips" }, ...Array.from({ length: MAX_SLOTS }, (_, n) => el("i", n < carrySlots ? { class: "on" } : {}))), `${carrySlots} slot`),
        el("small", {}, "Tốc độ", el("i", { class: "track" }, el("i", { class: "fill", style: `width:${(speed / MAX_SPEED) * 100}%` })), pct(speed)),
        el("small", { class: "slow" }, `Mỗi slot ôm trên tay chậm ${pct(encumbrance)}`)),
    );
  }));
}

function darePicker(): HTMLElement {
  return el("fieldset", { class: "dares" }, el("legend", {}, "Thử thách (tuỳ chọn)"), ...c.balance.challenges.map((x) =>
    el("label", {}, el("input", { type: "checkbox", checked: dares.has(x.id), change: () => void (dares.delete(x.id) || dares.add(x.id)) }), el("span", {}, el("strong", {}, x.name), el("small", {}, x.text)))));
}

/** Màn phủ kín cửa sổ, nền là phòng KTX đang sống. */
function stage(kind: string, cover: GameState, ...children: Node[]): void {
  root.replaceChildren(el("section", { class: `stage ${kind}` }, sceneView(c, () => cover), el("div", { class: "snowfall", "aria-hidden": "true" }), ...children));
  root.querySelector<HTMLElement>("[autofocus]")?.focus();
}
const turnTo = (screen: () => void) => () => (sfx.load(), sfx.page(), screen());

function title(): void {
  const saved = loadSave(c);
  const cover = saved ?? newGame(c, 1);
  const item = (text: string, click: () => void, note = "") => el("button", { type: "button", click }, text, ...(note ? [el("small", {}, note)] : []));
  const items = [
    ...(saved ? [item("Chơi tiếp", () => (sfx.load(), shelter(saved)), `Ngày ${saved.day}`)] : []),
    item(saved ? "Chơi mới" : "Bắt đầu", turnTo(() => pick(cover, saved?.day))),
    item("Bộ sưu tập", turnTo(() => collection(title)), tally(c.endings)),
    item("Cài đặt", openSettings),
  ];
  items[0]!.toggleAttribute("autofocus", true);
  const move = (e: Event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[(e as KeyboardEvent).key];
    if (!step) return;
    e.preventDefault();
    items[(items.indexOf(document.activeElement as HTMLElement) + step + items.length) % items.length]!.focus();
  };
  stage("title", cover,
    el("div", { class: "menu" },
      el("h1", { "aria-label": "60 Giây KTX: Noel Đóng Băng" }, el("span", { class: "clock" }, "60"), el("span", { class: "big" }, "Giây KTX"), el("span", { class: "ice" }, "Noel Đóng Băng")),
      el("nav", { "aria-label": "Menu chính", keydown: move }, ...items)),
  );
}

/** Chọn người chạy và thử thách. Đang có ván dở (day) thì phải bấm Chạy hai lần mới bỏ ván đó. */
function pick(cover: GameState, day?: number): void {
  const go = el("button", { type: "submit", class: "primary" }, "Chạy!");
  let sure = day === undefined;
  stage("pick", cover, el("form", {
    keydown: (e) => (e as KeyboardEvent).repeat && (e as KeyboardEvent).key === "Enter" && e.preventDefault(), // giữ Enter từ menu thì không được chạy luôn
    submit: (e) => {
      e.preventDefault();
      if (sure) return clearSave(), play();
      sure = true;
      go.textContent = `Bỏ ván ngày ${day}? Bấm lần nữa`;
    },
  },
  el("h1", {}, "Ai chạy gom đồ?"),
  el("p", {}, `Siêu bão ập xuống, ${c.balance.scavenge.seconds} giây nữa KTX cắt điện và sập cửa chống băng. Vơ đồ về phòng, hết giờ mà chưa đứng ở cửa phòng là kẹt ngoài, thua luôn.`),
  runnerPicker(),
  darePicker(),
  el("div", { class: "actions" }, el("button", { type: "button", click: turnTo(title) }, "Quay lại"), el("span", {}, "WASD hoặc phím mũi tên để chạy, Space hoặc E để nhặt"), go)));
}

function collection(back: () => void): void {
  show(el("h1", {}, `Bộ sưu tập ending: ${tally(c.endings)}`), collectionList(c.endings), button("Quay lại", back));
}
const collectionButton = (back: () => void) => button(`Bộ sưu tập (${tally(c.endings)})`, () => collection(back), false);

function shelter(state: GameState): void {
  runJournal(root, tune(c, state.challenges), state, finale);
}

function finale(s: GameState): void {
  const e = c.endings.find((x) => x.id === s.ending)!;
  const fresh = unlock(e.id);
  const ending = () => show(
    sceneView(c, () => s),
    el("p", { class: `result ${e.result}` }, RESULT[e.result], ...(fresh ? [el("strong", { class: "fresh" }, "Mới mở khóa!")] : [])),
    el("h1", {}, e.title), el("p", {}, e.text), el("p", { class: "note" }, `Trụ được ${s.day} ngày. Đồ án: ${s.progress}%.`),
    ...(s.challenges.length ? [el("p", { class: "dared" }, el("strong", {}, "Thử thách:"), ...c.balance.challenges.filter((x) => s.challenges.includes(x.id)).map((x) => el("span", { class: "tag" }, x.name)))] : []),
    journalLog(s, c),
    el("div", { class: "actions" }, button("Chơi lại", title), collectionButton(ending)),
  );
  ending();
  document.body.append(curtain(e.title, `finale ${e.result}`));
}

function play(): void {
  const seed = Number(new URLSearchParams(location.search).get("seed")) || Date.now(); // ?seed=1 để chơi lại đúng một ván
  sfx.load();
  const who = runner, run = tune(c, [...dares], who);
  const fresh = newGame(run, seed, [...dares]);
  runScavenge(root, run, who, seed, (g) => {
    if (!atDoor(g, c)) return finale(lockedOut(fresh, who, c));
    const state = startJournal(fresh, g.stored, c);
    const count = c.items.map((it) => ({ it, n: g.stored.filter((id) => id === it.id).length })).filter((x) => x.n);
    show(
      el("h1", {}, "Hết giờ!"),
      el("p", {}, `Cửa chống băng đã đóng sập. Bạn chạy được ${g.trips} lượt, cất ${slotsOf(g.stored, c)} slot đồ.`),
      el("ul", { class: "haul" }, ...count.map(({ it, n }) => el("li", {}, iconEl(it, 44), `${it.name} × ${n}`))),
      button("Vào phòng KTX", () => shelter(state),
        false, // đang bấm Space lúc hết giờ thì không được nhảy qua màn tổng kết
      ),
    );
  });
}

mountSettings();

function boot(): void {
  if (contentErrors.length) card(el("h1", {}, "Content có lỗi"), el("ul", {}, ...contentErrors.map((e) => el("li", {}, e))));
  else title();
}
// Canvas không tự vẽ lại khi font tới muộn, nên chờ font; lỗi font thì chơi bằng font hệ thống.
document.fonts.load(`20px ${FONT}`, "aăđếộ").then(boot, boot);
