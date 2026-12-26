// Phase 1: bàn phím, âm thanh và vẽ Canvas. Luật và hitbox nằm ở scavengeSim.ts.
import { music, sfx } from "./audio.ts";
import { el } from "./dom.ts";
import { furniture, treeLights } from "./furniture.ts";
import { drawIcon } from "./icons.ts";
import { atDoor, beamAt, ease, grab, isWall, lightAt, nearest, newScavenge, sees, slotsOf, speedOf, step } from "./scavengeSim.ts";
import type { Scavenge } from "./scavengeSim.ts";
import { isPaused } from "./settings.ts";
import { bake, calm, INK, oval, Pen, RATIO, rect } from "./sketch.ts";
import type { CharacterId, Content, Room } from "./types.ts";

const KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const WALL = 104; // dải tường phía trên phòng, cũng là chỗ dán HUD
const PAD = { x: 16, top: 70, bottom: 14 };

/** c đã qua tune() cho đúng người chạy. */
export function runScavenge(root: HTMLElement, c: Content, runner: CharacterId, seed: number, onDone: (g: Scavenge) => void): void {
  const { room, balance: b } = c;
  const sc = b.scavenge;
  const g = newScavenge(c, seed);
  const still = calm();
  const canvas = document.createElement("canvas");
  canvas.className = "room";
  canvas.width = room.width * RATIO;
  canvas.height = (room.height + WALL) * RATIO;
  canvas.style.aspectRatio = `${room.width} / ${room.height + WALL}`;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Khu sinh hoạt chung của KTX nhìn từ trên xuống, phòng KTX ở mép trái");
  root.replaceChildren(canvas, el("p", { class: "hint" }, "Chạy: WASD hoặc phím mũi tên. Rọi đèn: theo hướng chạy, hoặc rê chuột. Nhặt: Space hoặc E. Ôm càng nhiều chạy càng chậm. Esc: tạm dừng."));
  const ctx = canvas.getContext("2d")!;
  ctx.scale(RATIO, RATIO);

  const who = b.characters.findIndex((x) => x.id === runner);
  const item = (id: string) => c.items.find((x) => x.id === id)!;
  const pieces = room.obstacles.map((o, i) => {
    const f = furniture(o.label);
    const img = bake(o.w + PAD.x * 2, o.h + PAD.top + PAD.bottom, PAD.x, PAD.top, i * 97 + 5, (p) => f.draw(p, o.w, o.h, o.color));
    return { o, H: f.H, img, rim: rimOf(img) };
  });
  const lights = room.obstacles.filter((o) => o.label.normalize().startsWith("Cây thông")).flatMap((o) => treeLights(o.w, o.h).map(([x, y]) => [o.x + x, o.y + y] as const));
  const floor = bake(room.width, room.height + WALL, 0, WALL, 3, (p) => drawFloor(p, c));
  const notes = bake(room.width, WALL, 0, 0, 21, (p) => drawNotes(p, c));
  const beam = bakeBeam(c);
  const dark = document.createElement("canvas");
  dark.width = room.width;
  dark.height = room.height + WALL;
  const dctx = dark.getContext("2d")!;

  const held = new Set<string>();
  let toast = { text: "", until: 0 };
  let facing = 1;
  let walk = 0;
  let clock = 0;
  let aim = 0; // hướng đèn pin
  let aimTo = 0;
  let intro = sc.blackoutSeconds;
  let lit = 0; // điện lưới lúc chớp tắt, 0..1
  let over = false;
  const mouse = { x: 0, y: 0, until: -1 };
  let beat = 1; // pha nhịp tim 0..1
  const say = (text: string) => (toast = { text, until: clock + 1.2 });

  const down = (e: KeyboardEvent) => {
    if (isPaused()) return;
    if (KEYS[e.code]) held.add(e.code), e.preventDefault();
    if (e.code === "Space" || e.code === "KeyE") {
      e.preventDefault();
      if (e.repeat) return;
      const n = g.carry.length;
      if (!grab(g, c)) say("Tay không đủ chỗ!"), sfx.full();
      else if (g.carry.length > n) sfx.pick();
    }
  };
  const up = (e: KeyboardEvent) => held.delete(e.code);
  const blur = () => held.clear();
  addEventListener("keydown", down);
  addEventListener("keyup", up);
  addEventListener("blur", blur);
  canvas.addEventListener("pointermove", (e) => {
    const box = canvas.getBoundingClientRect();
    const k = room.width / canvas.clientWidth;
    mouse.x = (e.clientX - box.left - canvas.clientLeft) * k;
    mouse.y = (e.clientY - box.top - canvas.clientTop) * k - WALL;
    mouse.until = clock + sc.mouseAimSeconds;
  });

  if (intro <= 0) sfx.blackout(), music("bgm-scavenge"); // không có màn chớp đèn thì điện sập luôn
  let last = performance.now();
  const frame = (now: number) => {
    // Chuyển tab thì trình duyệt ngừng vẽ; chặn dt để đồng hồ không nhảy cóc.
    const dt = Math.min(0.25, Math.max(0, now - last) / 1000);
    last = now;
    if (isPaused()) return void requestAnimationFrame(frame);
    clock += dt;
    if (intro > 0) return blink(dt);

    let dx = 0, dy = 0;
    for (const k of held) (dx += KEYS[k]![0]), (dy += KEYS[k]![1]);
    dx = Math.sign(dx);
    dy = Math.sign(dy);
    if (dx) facing = dx;
    if (dx || dy) aimTo = Math.atan2(dy, dx);
    turnTorch(dt);
    walk = dx || dy ? walk + (dt * 13 * speedOf(g, c)) / sc.moveSpeed : 0;
    const trips = g.trips;
    step(g, dx, dy, dt, c);
    if (g.trips > trips) say(`Đã cất lượt ${g.trips}`), sfx.store();
    pressure(dt);
    over = g.timeLeft <= 0;
    draw();
    if (!over) return void requestAnimationFrame(frame);
    removeEventListener("keydown", down);
    removeEventListener("keyup", up);
    removeEventListener("blur", blur);
    music(null);
    setTimeout(() => onDone(g), 1700); // đủ lâu để thấy con dấu
  };

  /** Chuột vừa di thì đèn theo chuột, không thì theo hướng chạy. */
  function turnTorch(dt: number): void {
    if (clock < mouse.until) {
      aimTo = Math.atan2(mouse.y - eye().y, mouse.x - eye().x);
      if (Math.abs(Math.cos(aimTo)) > 0.15) facing = Math.sign(Math.cos(aimTo));
    }
    aim += Math.atan2(Math.sin(aimTo - aim), Math.cos(aimTo - aim)) * Math.min(1, dt * 14);
  }

  /** Màn mở đầu: điện sáng hai lần cho kịp liếc rồi sập hẳn. Đồng hồ chưa chạy. */
  function blink(dt: number): void {
    intro -= dt;
    const f = 1 - Math.max(0, intro) / sc.blackoutSeconds;
    const on = still ? f < 0.84 : (f > 0.08 && f < 0.36) || (f > 0.5 && f < 0.84);
    if (!on && lit && f > 0.8) sfx.blackout(), music("bgm-scavenge");
    lit = on ? 1 : 0;
    turnTorch(dt);
    draw();
    requestAnimationFrame(frame);
  }

  /** Nhịp đập của đồng hồ và viền đỏ từ panicSeconds. */
  function pressure(dt: number): void {
    const left = g.timeLeft;
    if (left > sc.panicSeconds || left <= 0) return;
    beat += dt * (1.1 + 0.9 * (1 - left / sc.panicSeconds)); // nhịp mỗi giây, tối đa 2
    beat %= 1;
  }

  const eye = () => ({ x: g.pos.x, y: g.pos.y - 14 });

  function draw(): void {
    const { x, y } = g.pos;
    ctx.drawImage(floor, 0, 0, room.width, room.height + WALL);
    ctx.save();
    ctx.translate(0, WALL);

    const target = nearest(g, c);
    const place = (p: (typeof pieces)[number]) => {
      const hides = x > p.o.x - 10 && x < p.o.x + p.o.w + 10 && y <= p.o.y && y > p.o.y - p.H;
      ctx.globalAlpha = hides ? 0.55 : 1;
      ctx.drawImage(p.img, p.o.x - PAD.x, p.o.y - PAD.top, p.o.w + PAD.x * 2, p.o.h + PAD.top + PAD.bottom);
      ctx.globalAlpha = 1;
    };
    const depth = (p: (typeof pieces)[number]) => p.o.y + p.o.h;
    const sorted = [...pieces].sort((p, q) => depth(p) - depth(q));
    sorted.filter((p) => depth(p) <= y).forEach(place);
    // Đồ chỉ hiện ra khi có ánh sáng rọi tới.
    const shown = g.loot.map((l) => ({ l, a: Math.max(lit, sees(room, g.pos, l) ? Math.min(1, lightAt(eye(), aim, l, c) / 0.3) : 0) })).filter((q) => q.a > 0.02);
    for (const q of shown) (ctx.globalAlpha = q.a), drawLoot(q.l, q.l === target);
    ctx.globalAlpha = 1;
    drawHero(new Pen(ctx, 40 + (Math.floor(walk * 1.3) % 4)), x, y, b.characters[who]!.color, who, facing, walk, aim, slotsOf(g.carry, c));
    sorted.filter((p) => depth(p) > y).forEach(place);

    if (!lit) drawDark(x, y);
    // Ánh màn hình laptop và nhãn slot nằm trên lớp tối để liếc là thấy
    for (const q of shown) {
      ctx.globalAlpha = q.a;
      if (q.l.item === b.work.requiresItem) drawScreenGlow(q.l);
      drawBadge(q.l);
    }
    ctx.globalAlpha = 1;
    for (const [i, [lx, ly]] of lights.entries()) {
      const on = still || Math.sin(clock * 3 + i * 2.1) > -0.2;
      const color = ["#ff5a4a", "#ffd84a", "#6fd3ff"][i % 3]!;
      ctx.fillStyle = color;
      ctx.globalAlpha = on ? 0.16 : 0;
      ctx.beginPath(); ctx.arc(lx, ly, 9, 0, 7); ctx.fill();
      ctx.globalAlpha = on ? 0.8 : 0.2;
      ctx.beginPath(); ctx.arc(lx, ly, 3.4, 0, 7); ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (clock < toast.until) drawToast(toast.text, Math.max(90, Math.min(room.width - 90, x)), Math.max(-20, y - 66));
    else if (!over && g.timeLeft <= sc.panicSeconds && !atDoor(g, c)) drawToast("Về cửa phòng ngay!", Math.max(110, Math.min(room.width - 110, x)), Math.max(-20, y - 66));
    if (intro > 0) drawToast("Điện chập chờn, nhìn kỹ đồ nằm đâu!", 580, -52);
    ctx.restore();
    drawHud();
    if (over) drawStamp();
  }

  function drawStamp(): void {
    ctx.fillStyle = "rgba(8,6,14,.55)";
    ctx.fillRect(0, 0, room.width, room.height + WALL);
    ctx.save();
    ctx.translate(room.width / 2, (room.height + WALL) / 2);
    ctx.rotate(-0.08);
    const p = new Pen(ctx, 3);
    p.shape(rect(-220, -72, 440, 144), { fill: "#e3d3a4", line: 6, ink: "#a3211f", wobble: 2 });
    p.shape(rect(-205, -58, 410, 116), { line: 3, ink: "#a3211f", wobble: 1.6 });
    p.text(atDoor(g, c) ? "HẾT GIỜ!" : "KẸT NGOÀI!", 0, 6, atDoor(g, c) ? 96 : 78, "#a3211f");
    ctx.restore();
  }

  function drawLoot(l: Scavenge["loot"][number], hot: boolean): void {
    const it = item(l.item);
    const lift = hot && !still ? Math.sin(clock * 7) * 2 - 3 : 0;
    ctx.fillStyle = "rgba(20,10,20,.4)";
    ctx.beginPath(); ctx.ellipse(l.x + 4, l.y + 15, 15, 5, 0, 0, 7); ctx.fill();
    drawIcon(ctx, it, l.x, l.y + lift, hot ? 56 : 48, hot);
  }

  function drawScreenGlow(l: Scavenge["loot"][number]): void {
    const r = 46 + (still ? 0 : Math.sin(clock * 2.4) * 3);
    const glow = ctx.createRadialGradient(l.x, l.y - 4, 4, l.x, l.y - 4, r);
    glow.addColorStop(0, "rgba(110,205,255,.5)");
    glow.addColorStop(0.45, "rgba(80,170,255,.24)");
    glow.addColorStop(1, "rgba(60,140,255,0)");
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = glow;
    ctx.fillRect(l.x - r, l.y - 4 - r, r * 2, r * 2);
    ctx.restore();
  }

  function drawBadge(l: Scavenge["loot"][number]): void {
    const it = item(l.item);
    if (it.slots > 1) {
      const p = new Pen(ctx, 9);
      p.shape(oval(l.x + 18, l.y + 13, 12), { fill: it.slots > 2 ? "#ff8a5c" : "#ffe14d", line: 2.6 });
      p.text(`${it.slots}`, l.x + 18, l.y + 14, 22);
    }
  }

  function drawDark(x: number, y: number): void {
    const d = dctx;
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.globalCompositeOperation = "source-over";
    d.clearRect(0, 0, dark.width, dark.height);
    d.fillStyle = "rgba(6,9,26,.955)";
    d.fillRect(0, 0, dark.width, dark.height);
    d.translate(0, WALL);
    // Viền đồ lớn vẽ thẳng lên lớp tối, nên chỗ nào đèn rọi tới thì viền cũng tan theo.
    d.globalAlpha = 0.3;
    for (const p of pieces) d.drawImage(p.rim, p.o.x - PAD.x, p.o.y - PAD.top, p.o.w + PAD.x * 2, p.o.h + PAD.top + PAD.bottom);
    d.globalAlpha = 1;
    d.globalCompositeOperation = "destination-out";
    d.save();
    clipToSight(d, room, g.pos);
    const glow = (cx: number, cy: number, r: number) => {
      const g = d.createRadialGradient(cx, cy, 0, cx, cy, r);
      for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, `rgba(0,0,0,${ease((1 - i / 8) / 0.6)})`);
      d.fillStyle = g;
      d.fillRect(cx - r, cy - r, r * 2, r * 2);
    };
    glow(x, y - 14, sc.light.haloRadius);
    drawBeam(d, x, y - 14, 1);
    d.restore();
    glow(room.door.x, room.door.y + room.door.h / 2, sc.light.doorRadius);
    ctx.drawImage(dark, 0, -WALL);
    ctx.save();
    clipToSight(ctx, room, g.pos);
    drawBeam(ctx, x, y - 14, 0.2);
    ctx.restore();
  }

  function drawBeam(t: CanvasRenderingContext2D, x: number, y: number, alpha: number): void {
    t.save();
    t.translate(x, y);
    t.rotate(aim);
    t.globalAlpha = alpha;
    t.drawImage(beam, 0, -beam.height, beam.width * 2, beam.height * 2); // ảnh nửa độ phân giải
    t.restore();
  }

  function drawToast(text: string, x: number, y: number): void {
    const p = new Pen(ctx, 5);
    ctx.font = "20px sans-serif";
    const w = Math.max(110, text.length * 9.5);
    p.shape([[x - w / 2, y - 15], [x + w / 2, y - 16], [x + w / 2 - 2, y + 13], [x + 6, y + 13], [x, y + 23], [x - 6, y + 13], [x - w / 2 + 2, y + 14]], { fill: "#fbf1da", line: 2.4 });
    p.text(text, x, y, 20);
  }

  function drawHud(): void {
    const rush = g.timeLeft <= sc.rushSeconds;
    const panic = g.timeLeft <= sc.panicSeconds;
    // Hai cú "thịch thịch" trong một nhịp tim
    const pulse = !panic ? 0 : still ? 0.5 : Math.max(Math.exp(-beat * 9), beat > 0.26 ? 0.7 * Math.exp(-(beat - 0.26) * 9) : 0);
    const hot = pulse > 0.4;
    ctx.drawImage(notes, 0, 0, room.width, WALL);
    const p = new Pen(ctx, 7);

    ctx.save();
    ctx.translate(58, 54);
    const shake = still || !rush || over ? 0 : panic ? 1.5 + 2.5 * (1 - g.timeLeft / sc.panicSeconds) : 0.6;
    ctx.translate(Math.sin(clock * 53) * 1.7 * shake, Math.cos(clock * 47) * 1.1 * shake);
    ctx.rotate(Math.sin(clock * 40) * 0.05 * shake);
    ctx.scale(1 + pulse * 0.1, 1 + pulse * 0.1);
    for (const s of [-1, 1]) {
      p.shape(oval(s * 19, -33, 11, 8), { fill: hot ? "#ff6a4d" : "#d9a43c", line: 2.8 });
      p.line([[s * 20, 28], [s * 27, 38]], 4.5);
    }
    p.shape(oval(0, 0, 36), { fill: hot ? "#e0392b" : "#c8453a", line: 3.6 });
    p.shape(oval(0, 0, 28), { fill: hot ? "#ffd9cf" : "#fbf1da", line: 2.2 });
    p.text(`${Math.ceil(g.timeLeft)}`, 0, 2, 38, rush ? "#c01f16" : INK);
    ctx.restore();

    let slot = 0;
    for (const id of g.carry) {
      const it = item(id);
      drawIcon(ctx, it, slotX(slot) + ((it.slots - 1) * 60) / 2, 59, 50);
      if (it.slots > 1) p.line([[slotX(slot) - 18, 82], [slotX(slot + it.slots - 1) + 18, 82]], 2.4);
      slot += it.slots;
    }
    p.text(`Đã cất ${g.trips} lượt`, 855, 41, 23);
    p.text(`${slotsOf(g.stored, c)} slot đồ`, 855, 67, 21, "#7a4a2a");

    if (panic) {
      const w = room.width, h = room.height + WALL;
      const v = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, w * 0.62);
      v.addColorStop(0, "rgba(190,20,14,0)");
      v.addColorStop(1, `rgba(190,20,14,${0.3 + pulse * 0.6})`);
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, w, h);
    }
  }

  requestAnimationFrame((t) => ((last = t), frame(t)));
}

const slotX = (i: number) => 172 + i * 60;

/** Chùm đèn pin chiếu sang phải từ giữa cạnh trái, cùng công thức sáng với luật nhìn thấy đồ. Nửa độ phân giải. */
function bakeBeam(c: Content): HTMLCanvasElement {
  const { beamLength, beamHalfAngle } = c.balance.scavenge.light;
  const cv = document.createElement("canvas");
  cv.width = Math.ceil(beamLength / 2);
  cv.height = Math.ceil(beamLength * Math.sin(Math.min(beamHalfAngle, Math.PI / 2)));
  const t = cv.getContext("2d")!;
  const img = t.createImageData(cv.width, cv.height);
  for (let y = 0; y < cv.height; y++) {
    for (let x = 0; x < cv.width; x++) {
      const v = y - cv.height / 2;
      img.data.set([255, 196, 96, 255 * beamAt(Math.hypot(x, v) * 2, Math.atan2(v, x + 0.01), c)], (y * cv.width + x) * 4);
    }
  }
  t.putImageData(img, 0, 0);
  return cv;
}

/** Cắt bỏ phần nằm sau vách nhìn từ eye. Bản thân vách (cả phần nhô cao) vẫn được rọi sáng. */
function clipToSight(t: CanvasRenderingContext2D, room: Room, eye: { x: number; y: number }): void {
  const FAR = 2000;
  for (const o of room.obstacles.filter(isWall)) {
    // Bóng là hình quạt giữa hai góc lệch nhất. eye không bao giờ nằm trong vách nên quạt luôn hẹp hơn 180 độ.
    const mid = Math.atan2(o.y + o.h / 2 - eye.y, o.x + o.w / 2 - eye.x);
    const corners = rect(o.x, o.y, o.w, o.h).map(([x, y]) => {
      const a = Math.atan2(y - eye.y, x - eye.x) - mid;
      return { x, y, a: Math.atan2(Math.sin(a), Math.cos(a)) };
    }).sort((p, q) => p.a - q.a);
    const lo = corners[0]!, hi = corners[3]!;
    const far = (a: number) => [eye.x + Math.cos(mid + a) * FAR, eye.y + Math.sin(mid + a) * FAR] as const;
    t.beginPath();
    t.rect(-FAR, -FAR, FAR * 3, FAR * 3); // chiều kim đồng hồ
    t.rect(o.x, o.y - 24, o.w, o.h + 24);
    t.moveTo(lo.x, lo.y); // ngược chiều nên khoét thủng (nonzero)
    t.lineTo(hi.x, hi.y);
    for (const k of [1, 0.5, 0, -0.5, -1]) t.lineTo(...far(k > 0 ? hi.a * k : -lo.a * k));
    t.closePath();
    t.clip();
  }
}

/** Chỉ đường viền ngoài của một món đồ, màu ánh trăng. */
function rimOf(img: HTMLCanvasElement): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = img.width;
  cv.height = img.height;
  const t = cv.getContext("2d")!;
  for (let a = 0; a < 6.28; a += Math.PI / 4) t.drawImage(img, Math.cos(a) * 2 * RATIO, Math.sin(a) * 2 * RATIO);
  t.globalCompositeOperation = "source-in";
  t.fillStyle = "#93a6da";
  t.fillRect(0, 0, cv.width, cv.height);
  t.globalCompositeOperation = "destination-out";
  t.drawImage(img, 0, 0);
  return cv;
}

/** Giấy note cố định của HUD: các ô slot và bảng đếm. */
function drawNotes(p: Pen, c: Content): void {
  const n = c.balance.scavenge.carrySlots;
  p.shape(rect(slotX(0) - 34 + 5, 15, n * 60 + 10, 86), { fill: "rgba(20,10,20,.4)", line: 0 });
  p.shape(rect(slotX(0) - 34, 8, n * 60 + 8, 88), { fill: "#f4e2ad", line: 2.8 });
  for (let i = 0; i < n; i++) p.shape(rect(slotX(i) - 26, 33, 52, 54), { fill: "#fbf1da", line: 2.2, wobble: 1.3 });
  p.text("Trên tay", slotX(0) - 24, 21, 18, "#7a4a2a", "left");
  p.shape([[slotX(n - 1) - 6, 2], [slotX(n - 1) + 38, 8], [slotX(n - 1) + 34, 22], [slotX(n - 1) - 10, 15]], { fill: "rgba(226,200,130,.9)", line: 1.2 });
  p.shape([[779, 18], [940, 14], [944, 90], [782, 93]], { fill: "rgba(20,10,20,.4)", line: 0 });
  p.shape([[773, 13], [935, 9], [938, 85], [776, 88]], { fill: "#f6d86b", line: 2.8 });
  p.shape(oval(855, 15, 6), { fill: "#c8453a", line: 2 });
}

function drawFloor(p: Pen, c: Content): void {
  const { width: W, height: H, door: d, obstacles, floors } = c.room;
  // Sàn gỗ
  p.shape(rect(0, 0, W, H), { fill: "#c08a55", line: 0 });
  const tones = ["#c9945d", "#bb8450", "#c48d58", "#b57e4b"];
  for (let y = 0, r = 0; y < H; y += 40, r++) {
    let x = -p.rnd(0, 160);
    while (x < W) {
      const w = p.rnd(130, 230);
      p.shape(rect(x, y, w, 40), { fill: tones[Math.floor(p.rnd(0, 4))]!, line: 1.5, ink: "#6b4427" });
      p.line([[x + 14, y + p.rnd(10, 30)], [x + w * 0.4, y + p.rnd(12, 28)], [x + w - 20, y + p.rnd(10, 30)]], 0.9, "rgba(107,68,39,.55)");
      x += w;
    }
  }
  for (const f of floors) {
    p.shape(rect(f.x, f.y, f.w, f.h), { fill: { tile: "#b9a88c", loft: "#d8ad72", stairs: "#a8703f" }[f.kind], line: f.kind === "tile" ? 0 : 3 });
    if (f.kind === "tile") {
      for (let x = f.x; x < f.x + f.w; x += 48) p.line([[x, f.y], [x, f.y + f.h]], 1.3, "#87765e");
      for (let y = f.y + 48; y < f.y + f.h; y += 48) p.line([[f.x, y], [f.x + f.w, y]], 1.3, "#87765e");
    } else if (f.kind === "loft") for (let y = f.y + 24; y < f.y + f.h; y += 24) p.line([[f.x, y], [f.x + f.w, y + 1]], 1.6, "#94612f");
    // Bậc thang sáng dần khi lên cao
    else for (let i = 0; i < 5; i++) p.shape(rect(f.x + (f.w * i) / 5, f.y, f.w / 5, f.h), { fill: ["#8a5a34", "#9c6a3e", "#b07c4a", "#c48f59", "#d8a368"][i]!, line: 2.4 });
  }
  // Tường và cửa sổ bão tuyết
  p.shape(rect(0, -WALL, W, WALL), { fill: "#8d9a7c", line: 0 });
  for (let x = 12; x < W; x += 34) p.line([[x, -WALL], [x, -12]], 5, "#84916f");
  p.shape(rect(-4, -14, W + 8, 14), { fill: "#7a4e2e", line: 3 });
  p.shape(rect(470, -96, 150, 72), { fill: "#e9dcc0", line: 3 });
  p.shape(rect(478, -88, 134, 56), { fill: "#22335f", line: 2.2 });
  for (const [x, h] of [[482, 24], [508, 34], [540, 20], [570, 38], [594, 26]] as const) p.shape(rect(x, -32 - h, 20, h), { fill: "#141f42", line: 0 });
  for (let i = 0; i < 34; i++) p.shape(oval(p.rnd(482, 608), p.rnd(-85, -36), p.rnd(0.8, 2)), { fill: "#f1f5ff", line: 0 });
  p.line([[545, -88], [545, -32]], 4, "#e9dcc0");
  p.line([[478, -60], [612, -60]], 4, "#e9dcc0");
  p.shape([[466, -26], [624, -27], [626, -18], [464, -17]], { fill: "#f7f6f0", line: 2.6 });
  // Lịch và bóng đèn tắt
  p.shape(rect(664, -88, 50, 58), { fill: "#fbf1da", line: 2.6 });
  p.shape(rect(664, -88, 50, 15), { fill: "#c8453a", line: 2 });
  p.text("24", 689, -51, 28);
  // Thảm và ngách cất đồ
  p.shape([[d.x - 6, d.y - 10], [d.x + d.w + 12, d.y - 6], [d.x + d.w + 16, d.y + d.h + 8], [d.x - 6, d.y + d.h + 12]], { fill: "#b5402f", line: 3.2 });
  p.shape([[d.x - 6, d.y + 2], [d.x + d.w + 2, d.y + 4], [d.x + d.w + 5, d.y + d.h - 3], [d.x - 6, d.y + d.h]], { fill: "#f2c55c", line: 2 });
  for (let y = d.y; y < d.y + d.h + 6; y += 12) p.line([[d.x + d.w + 14, y], [d.x + d.w + 22, y + 1]], 2.2);
  p.text("PHÒNG", d.x + d.w / 2 + 1, d.y + d.h / 2 - 11, 15.5);
  p.text("KTX", d.x + d.w / 2 - 1, d.y + d.h / 2 + 11, 24);
  // Bóng đổ cứng, một hướng cho cả phòng
  for (const o of obstacles) p.shape([[o.x + 6, o.y + o.h], [o.x + 6, o.y + 14], [o.x + o.w, o.y + 2], [o.x + o.w + 15, o.y + 14], [o.x + o.w + 15, o.y + o.h + 12], [o.x + 18, o.y + o.h + 12]], { fill: "rgba(38,18,28,.5)", line: 0 });
}

/** Hình đứng yên của một người, cho màn chọn người chạy. */
export function heroPortrait(c: Content, who: number): HTMLCanvasElement {
  const cv = bake(72, 78, 34, 68, 40 + who, (p) => drawHero(p, 0, 0, c.balance.characters[who]!.color, who, 1, 0, 0, 0), 2);
  cv.setAttribute("aria-hidden", "true");
  return cv;
}

/** Nhân vật, chân ở (x, y). Hai chân là đúng tâm hitbox. who chọn dáng, tóc và mũ, giống ba người ngồi trong phòng ở scene.ts. */
function drawHero(p: Pen, x: number, y: number, shirt: string, who: number, facing: number, walk: number, aim: number, load: number): void {
  const c = p.ctx;
  const swing = Math.sin(walk);
  const bob = Math.abs(swing) * 2.6;
  c.fillStyle = "rgba(38,18,28,.5)";
  c.beginPath(); c.ellipse(x + 5, y + 4, 15, 5.5, 0, 0, 7); c.fill();
  c.save();
  c.translate(x, y);
  c.scale(facing, 1);
  c.rotate(swing * 0.035 + load * 0.03);
  for (const s of [-1, 1]) {
    const fx = s * 4 + swing * s * 5;
    const fy = Math.max(0, swing * s) * -3;
    p.line([[s * 4, -11 - bob], [fx, -1 + fy]], 6.5);
    p.line([[s * 4, -11 - bob], [fx, -2 + fy]], 3.2, "#4a5a78");
    p.shape(oval(fx + 2.5, 2 + fy, 5.5, 3.2), { fill: "#7a4a2a", line: 1.8 });
  }
  c.translate(0, -bob);
  if (load) {
    // Bọc đồ sau lưng phình theo số slot
    p.shape(oval(-11 - load, -19 - load, 7 + load * 1.8, 8 + load * 2), { fill: "#a9824f", line: 2.4 });
    p.line([[-12 - load, -26 - load * 2], [-6, -28]], 2.4);
  }
  p.line([[-7, -23], [-11, -16 + swing * 3], [-9, -11 + swing * 3]], 6);
  p.line([[-7, -23], [-11, -16 + swing * 3], [-9, -12 + swing * 3]], 3, shirt);
  const fat = [0, -1.5, 3][who % 3]!; // Minh mảnh, Chân đô con
  p.shape([[-8 - fat, -27], [8 + fat, -27], [10 + fat, -9], [-10 - fat, -9]], { fill: shirt, line: 2.4 });
  p.line([[-8 - fat, -15], [9 + fat, -15]], 2.2, "#fbf1da");
  p.shape(oval(1, -35, 10.5, 10), { fill: "#f3c79a", line: 2.4 });
  p.shape(oval(5, -36, 1.4, 2.2), { fill: INK, line: 0.6 });
  p.shape(oval(-1.5, -36, 1.4, 2.2), { fill: INK, line: 0.6 });
  p.shape(oval(10.5, -33.5, 2.6, 2.2), { fill: "#eba981", line: 1.4 });
  p.line([[2, -30], [7, -30]], 1.6);
  headwear(p, who, shirt);
  // Tay cầm đèn pin xoay theo hướng chiếu
  const a = facing > 0 ? aim : Math.PI - aim;
  c.translate(5, -20);
  c.rotate(a);
  p.line([[0, 0], [9, 0]], 6.5);
  p.line([[0, 0], [8, 0]], 3.4, shirt);
  p.shape([[8, -2.6], [16, -2.6], [21, -5], [21, 5], [16, 2.6], [8, 2.6]], { fill: "#4a5262", line: 1.8 });
  p.shape(rect(20, -4.5, 2.6, 9), { fill: "#fff0a8", line: 1.2 });
  c.restore();
}

/** Nam đội mũ Noel, Minh tóc đen, đeo kính và băng đô, Chân tóc bù xù quấn khăn vàng. */
function headwear(p: Pen, who: number, shirt: string): void {
  if (who % 3 === 0) {
    p.shape([[-10, -41], [11, -42], [4, -54], [-13, -51], [-17, -43]], { fill: "#c8323c", line: 2.4 });
    p.shape([[-11, -44], [12, -45], [12, -39], [-11, -38]], { fill: "#fffaf0", line: 2 });
    p.shape(oval(-17, -43, 4), { fill: "#fffaf0", line: 1.8 });
  } else if (who % 3 === 1) {
    p.shape([[-11, -34], [-12, -43], [-6, -49], [4, -50], [11, -45], [12, -40], [-6, -39], [-8, -34]], { fill: "#292327", line: 2.2 });
    p.line([[-1, -49], [0, -55], [4, -55]], 2.2);
    for (const x of [-1.5, 5]) p.line(oval(x, -35.5, 3.6), 1.3); // kính
    p.shape([[-12, -43], [12, -44], [12, -39], [-12, -38]], { fill: shirt, line: 2 });
    p.shape([[-12, -42], [-20, -45], [-19, -38]], { fill: shirt, line: 1.8 }); // đuôi băng đô bay phía sau
  } else {
    p.shape([[-11, -33], [-14, -41], [-9, -43], [-10, -49], [-3, -47], [0, -53], [4, -47], [10, -50], [9, -44], [13, -40], [6, -39], [2, -41], [-3, -38], [-7, -39]], { fill: "#5a3d2a", line: 2.2 });
    p.shape([[-10, -29], [10, -29], [11, -23], [-11, -23]], { fill: "#d9b04a", line: 2 });
    p.shape([[-8, -24], [-3, -24], [-5, -13], [-10, -14]], { fill: "#d9b04a", line: 1.8 });
  }
}
