// Nút và bảng Cài đặt. Mở bảng là tạm dừng Phase 1; Phase 2 vốn không chạy theo thời gian.
import { isMuted, pauseMusic, setVolume, sfx, toggleMute, volume } from "./audio.ts";
import type { Bus } from "./audio.ts";
import { el } from "./dom.ts";

const BUS: Record<Bus, string> = { sfx: "Hiệu ứng", music: "Nhạc nền" };

const corner = el("button", { type: "button", class: "corner", click: openSettings }, "Cài đặt (Esc)");
const panel = el("dialog", {
  class: "card settings", "aria-labelledby": "settings-title",
  click: (e) => e.target === panel && panel.close(),
  close: () => (pauseMusic(false), corner.blur()), // blur để trả Space lại cho việc nhặt đồ
}) as HTMLDialogElement;

export const isPaused = (): boolean => panel.open;

export function openSettings(): void {
  if (!panel.open) panel.showModal(), pauseMusic(true);
}

function slider(bus: Bus): HTMLElement {
  const shown = el("output", {}, `${volume[bus]}%`);
  const input = el("input", {
    type: "range", min: 0, max: 100, step: 5, value: volume[bus],
    input: (e) => (setVolume(bus, Number((e.target as HTMLInputElement).value)), (shown.textContent = `${volume[bus]}%`)),
    change: () => bus === "sfx" && sfx.pick(), // nghe thử mức mới
  });
  return el("label", { class: "volume" }, el("span", {}, BUS[bus]), input, shown);
}

export function mountSettings(): void {
  panel.append(
    el("h1", { id: "settings-title" }, "Cài đặt"),
    el("p", { class: "note" }, "Trò chơi đang tạm dừng."),
    slider("sfx"),
    slider("music"),
    el("label", {}, el("input", { type: "checkbox", checked: isMuted(), change: () => void toggleMute() }), el("span", {}, "Tắt hết tiếng")),
    el("div", {}, el("button", { type: "button", class: "primary", autofocus: true, click: () => panel.close() }, "Xong")),
  );
  document.body.append(corner, panel);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    // Đang có bảng hay sổ mở thì để trình duyệt tự đóng, trừ khi phím bị giữ.
    if (e.repeat) return e.preventDefault();
    if (document.querySelector("dialog[open]")) return;
    e.preventDefault();
    openSettings();
  });
}
