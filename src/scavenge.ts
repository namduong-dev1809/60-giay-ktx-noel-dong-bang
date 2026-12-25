// Phase 1: bàn phím và vẽ Canvas. Luật nằm ở scavengeSim.ts.
import { el } from "./dom.ts";
import { grab, nearest, newScavenge, slotsOf, step } from "./scavengeSim.ts";
import type { Scavenge } from "./scavengeSim.ts";
import type { Content } from "./types.ts";

const KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const HUD = 56;

export function runScavenge(root: HTMLElement, c: Content, seed: number, onDone: (g: Scavenge) => void): void {
  const g = newScavenge(c, seed);
  const canvas = document.createElement("canvas");
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = c.room.width * ratio;
  canvas.height = (c.room.height + HUD) * ratio;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Phòng trọ nhìn từ trên xuống");
  root.replaceChildren(canvas, el("p", { class: "hint" }, "Di chuyển: WASD hoặc phím mũi tên. Nhặt: Space hoặc E. Chạy vào vùng sáng bên trái để cất đồ."));
  const ctx = canvas.getContext("2d")!;
  ctx.scale(ratio, ratio);

  const held = new Set<string>();
  let toast = { text: "", until: 0 };
  let facing = 1;
  let walk = 0;
  let clock = 0;
  const say = (text: string) => (toast = { text, until: clock + 1.2 });

  const down = (e: KeyboardEvent) => {
    if (KEYS[e.code]) held.add(e.code), e.preventDefault();
    if (e.code === "Space" || e.code === "KeyE") {
      e.preventDefault();
      if (!e.repeat && !grab(g, c)) say("Tay không đủ chỗ!");
    }
  };
  const up = (e: KeyboardEvent) => held.delete(e.code);
  const blur = () => held.clear();
  addEventListener("keydown", down);
  addEventListener("keyup", up);
  addEventListener("blur", blur);

  let last = performance.now();
  const frame = (now: number) => {
    // Chuyển tab thì trình duyệt ngừng vẽ; chặn dt để đồng hồ không nhảy cóc.
    const dt = Math.min(0.25, Math.max(0, now - last) / 1000);
    last = now;
    clock += dt;
    let dx = 0, dy = 0;
    for (const k of held) (dx += KEYS[k]![0]), (dy += KEYS[k]![1]);
    dx = Math.sign(dx);
    dy = Math.sign(dy);
    if (dx) facing = dx;
    walk = dx || dy ? walk + dt * 12 : 0;
    const trips = g.trips;
    step(g, dx, dy, dt, c);
    if (g.trips > trips) say(`Đã cất lượt ${g.trips}`);
    draw();
    if (g.timeLeft > 0) return void requestAnimationFrame(frame);
    removeEventListener("keydown", down);
    removeEventListener("keyup", up);
    removeEventListener("blur", blur);
    onDone(g);
  };

  function draw(): void {
    const { room, balance: b } = c;
    ctx.save();
    ctx.fillStyle = "#14161f";
    ctx.fillRect(0, 0, room.width, HUD);
    ctx.translate(0, HUD);
    ctx.fillStyle = "#4a3a30";
    ctx.fillRect(0, 0, room.width, room.height);
    ctx.fillStyle = "#43342b";
    for (let y = 0; y < room.height; y += 64) ctx.fillRect(0, y, room.width, 32);

    const d = room.door;
    ctx.fillStyle = `rgba(255, 205, 110, ${0.45 + 0.15 * Math.sin(clock * 4)})`;
    ctx.fillRect(d.x, d.y, d.w, d.h);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff3d0";
    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.fillText("CẤT", d.x + d.w / 2, d.y + d.h / 2);

    for (const o of room.obstacles) {
      ctx.fillStyle = "rgba(0,0,0,.35)";
      ctx.beginPath(); ctx.roundRect(o.x + 3, o.y + 5, o.w, o.h, 6); ctx.fill();
      ctx.fillStyle = o.color;
      ctx.beginPath(); ctx.roundRect(o.x, o.y, o.w, o.h, 6); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.12)";
      ctx.fillRect(o.x + 4, o.y + 4, o.w - 8, 4);
      ctx.fillStyle = "rgba(255,255,255,.75)";
      ctx.font = "12px system-ui, sans-serif";
      ctx.fillText(o.label, o.x + o.w / 2, o.y + o.h / 2, o.w - 8);
    }

    // Tối dần theo khoảng cách tới đèn pin, đồ vật vẽ sau nên vẫn thấy được.
    const { x, y } = g.pos;
    const dark = ctx.createRadialGradient(x, y - 10, 90, x, y - 10, 520);
    dark.addColorStop(0, "rgba(8,10,24,0)");
    dark.addColorStop(1, "rgba(8,10,24,.5)");
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, room.width, room.height);

    const target = nearest(g, c);
    for (const l of g.loot) {
      const it = c.items.find((i) => i.id === l.item)!;
      ctx.fillStyle = l === target ? "#ffe08a" : "rgba(255,255,255,.22)";
      ctx.beginPath(); ctx.arc(l.x, l.y, l === target ? 19 : 16, 0, 7); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = "20px system-ui, sans-serif";
      ctx.fillText(it.sprite, l.x, l.y + 1);
      if (it.slots > 1) {
        ctx.font = "bold 11px system-ui, sans-serif";
        ctx.fillText(`×${it.slots}`, l.x + 17, l.y + 14);
      }
    }

    // Nhân vật 32x32, chân ở (x, y).
    const bob = Math.abs(Math.sin(walk)) * 3;
    const foot = Math.sin(walk) * 4;
    ctx.fillStyle = "rgba(0,0,0,.4)";
    ctx.beginPath(); ctx.ellipse(x, y + 3, 11, 5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#23263a";
    ctx.fillRect(x - 6 + foot / 2, y - 4, 5, 8);
    ctx.fillRect(x + 1 - foot / 2, y - 4, 5, 8);
    ctx.fillStyle = b.characters[0]!.color;
    ctx.beginPath(); ctx.roundRect(x - 9, y - 17 - bob, 18, 15, 5); ctx.fill();
    ctx.fillStyle = "#f0c9a0";
    ctx.beginPath(); ctx.arc(x, y - 21 - bob, 8, 0, 7); ctx.fill();
    ctx.fillStyle = "#222";
    ctx.fillRect(x + facing * 3 - 1, y - 22 - bob, 2, 3);
    ctx.fillStyle = "#c8323c";
    ctx.beginPath(); ctx.moveTo(x - 9, y - 25 - bob); ctx.lineTo(x + 9, y - 25 - bob); ctx.lineTo(x - facing * 7, y - 38 - bob); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillRect(x - 9, y - 27 - bob, 18, 4);
    ctx.beginPath(); ctx.arc(x - facing * 7, y - 38 - bob, 3, 0, 7); ctx.fill();

    if (clock < toast.until) {
      ctx.font = "bold 15px system-ui, sans-serif";
      ctx.fillStyle = "#ffe08a";
      ctx.fillText(toast.text, Math.max(80, x), Math.max(16, y - 54));
    }
    ctx.restore();

    // HUD
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.font = "bold 28px system-ui, sans-serif";
    ctx.fillStyle = g.timeLeft <= 10 ? "#ff6b6b" : "#fff";
    ctx.fillText(`${Math.ceil(g.timeLeft)}s`, 16, HUD / 2);
    const icons = g.carry.flatMap((id) => {
      const it = c.items.find((i) => i.id === id)!;
      return [it.sprite, ...Array<string>(it.slots - 1).fill("·")];
    });
    ctx.textAlign = "center";
    for (let i = 0; i < b.scavenge.carrySlots; i++) {
      ctx.fillStyle = "#2a2e40";
      ctx.beginPath(); ctx.roundRect(110 + i * 46, 8, 40, 40, 6); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = "22px system-ui, sans-serif";
      ctx.fillText(icons[i] ?? "", 130 + i * 46, HUD / 2);
    }
    ctx.textAlign = "right";
    ctx.fillStyle = "#cfd3e6";
    ctx.font = "15px system-ui, sans-serif";
    ctx.fillText(`Lượt đã cất: ${g.trips}   Slot đã cất: ${slotsOf(g.stored, c)}`, room.width - 16, HUD / 2);
  }

  requestAnimationFrame((t) => ((last = t), frame(t)));
}
