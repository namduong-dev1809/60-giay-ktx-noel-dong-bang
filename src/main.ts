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
import { mountSettings } from "./settings.ts";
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

function runnerPicker(): HTMLElement {
  return el("fieldset", { class: "runners" }, el("legend", {}, "Ai chạy gom đồ?"), ...c.balance.characters.map((x, i) => {
    const { carrySlots, encumbrance } = tune(c, [], x.id).balance.scavenge;
    return el("label", {},
      el("input", { type: "radio", name: "runner", checked: x.id === runner, change: () => (runner = x.id) }),
      el("span", {}, heroPortrait(c, i), el("strong", {}, x.name), el("em", {}, x.run.text), el("small", {}, `${carrySlots} slot tay`), el("small", {}, `Tốc độ ${pct(x.run.speed ?? 1)}`), el("small", {}, `Mỗi slot chậm ${pct(encumbrance)}`)),
    );
  }));
}

function darePicker(): HTMLElement {
  const label = () => `Thử thách: ${dares.size ? `đang bật ${dares.size}` : "tắt"}`;
  const head = el("summary", {}, label());
  return el("details", { class: "dares", open: dares.size > 0 }, head, ...c.balance.challenges.map((x) =>
    el("label", {}, el("input", { type: "checkbox", checked: dares.has(x.id), change: () => (dares.delete(x.id) || dares.add(x.id), (head.textContent = label())) }), el("span", {}, el("strong", {}, x.name), ` ${x.text}`))));
}

function title(): void {
  const names = c.balance.characters.map((x) => x.name).join(", ");
  const saved = loadSave(c);
  const cover = saved ?? newGame(c, 1);
  show(
    sceneView(c, () => cover),
    el("h1", {}, "60 Giây KTX: Noel Đóng Băng"),
    el("p", {}, `Đêm 24/12, siêu bão băng ập xuống, cả thành phố đóng băng không biết tới bao giờ. Loa KTX hú còi: ${c.balance.scavenge.seconds} giây nữa cắt cầu dao tổng, cửa chống băng ở khu sinh hoạt chung đóng sập.`),
    el("p", {}, `Vơ đồ chạy về phòng KTX cho ${names}. Món có nhãn số chiếm nhiều slot tay hơn. Hết giờ mà chưa đứng ở cửa phòng là kẹt ngoài, thua luôn.`),
    runnerPicker(),
    darePicker(),
    el("p", { class: "note" }, "WASD hoặc phím mũi tên để chạy, Space hoặc E để nhặt."),
    el("div", { class: "actions" }, ...(saved ? [button(`Chơi tiếp (Ngày ${saved.day})`, () => (sfx.load(), shelter(saved))), restartButton(saved.day)] : [button("Bắt đầu", play)]), collectionButton(title)),
  );
}

const collectionButton = (back: () => void) =>
  button(`Bộ sưu tập (${tally(c.endings)})`, () => show(el("h1", {}, `Bộ sưu tập ending: ${tally(c.endings)}`), collectionList(c.endings), button("Quay lại", back)), false);

/** Chơi mới là mất ván đang dở, nên phải bấm hai lần. */
function restartButton(day: number): HTMLElement {
  let sure = false;
  const b = button("Chơi mới", () => {
    if (sure) return clearSave(), play();
    sure = true;
    b.textContent = `Bỏ ván ngày ${day}? Bấm lần nữa`;
  }, false);
  return b;
}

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
