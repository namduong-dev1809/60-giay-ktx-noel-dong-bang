// Luật chơi Phase 2. Không đụng DOM, không có hằng số cân bằng: mọi con số lấy từ balance.json.
// Hàm export nhận state và trả state mới, không sửa state truyền vào.
import { LOCKED_OUT, RESOURCES, STATS } from "./types.ts";
import type { Change, Condition, Conditions, Content, DayAction, DayPlan, Effect, Ending, GameEvent, GameState, ItemId, JournalEntry, ModifierId, Survivor, Trip } from "./types.ts";

export function newGame(c: Content, seed: number): GameState {
  return {
    phase: "scavenge",
    day: 1,
    resources: { food: 0, water: 0, power: 0 },
    items: [],
    wrecks: [],
    used: { food: 0, water: 0, power: 0 },
    survivors: c.balance.characters.map((ch) => ({ id: ch.id, stats: { ...ch.start }, collapsed: false, sick: null, streaks: { hungry: 0, work: 0 }, away: null })),
    progress: 0,
    flags: {},
    scheduled: [],
    lastSeen: {},
    currentEvent: null,
    arriving: [],
    journal: [],
    ending: null,
    rngState: seed | 0,
  };
}

export const alive = (s: GameState): Survivor[] => s.survivors.filter((x) => !x.collapsed);
/** Người đang ở phòng: chưa gục và không đi vắng. */
export const home = (s: GameState): Survivor[] => alive(s).filter((x) => !x.away);

/** mulberry32, trả số trong [0, 1). Sửa s.rngState. */
export function random(s: { rngState: number }): number {
  s.rngState = (s.rngState + 0x6d2b79f5) | 0;
  let t = s.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function pickWeighted<T>(s: GameState, list: T[], weight: (x: T) => number): T | undefined {
  let roll = random(s) * list.reduce((sum, x) => sum + weight(x), 0);
  return list.find((x) => (roll -= weight(x)) < 0) ?? list.at(-1);
}

export function check(cond: Condition, s: GameState): boolean {
  if ("not" in cond) return !check(cond.not, s);
  if ("any" in cond) return cond.any.some((x) => check(x, s));
  if ("hasItem" in cond) return s.items.includes(cond.hasItem);
  if ("flag" in cond) return s.flags[cond.flag] === true;
  if ("alive" in cond) return home(s).some((x) => x.id === cond.alive);
  if ("sick" in cond) return home(s).some((x) => x.id === cond.sick && x.sick);
  if ("streak" in cond) return home(s).some((x) => x.id === cond.who && x.streaks[cond.streak] >= cond.days);
  const a = readVar(cond.var, s);
  switch (cond.op) {
    case "<": return a < cond.value;
    case "<=": return a <= cond.value;
    case "==": return a === cond.value;
    case ">=": return a >= cond.value;
    case ">": return a > cond.value;
  }
}

export const checkAll = (conds: Conditions, s: GameState): boolean => conds.every((x) => check(x, s));

function readVar(name: Extract<Condition, { var: unknown }>["var"], s: GameState): number {
  if (name === "day" || name === "progress") return s[name];
  if (name === "aliveCount") return home(s).length;
  if (name === "sickDown") return s.survivors.filter((x) => x.collapsed && x.sick).length;
  const res = RESOURCES.find((r) => name === `res.${r}`);
  if (res) return s.resources[res];
  const stat = STATS.find((x) => name === `min.${x}`)!;
  return Math.min(...home(s).map((x) => x.stats[stat])); // không còn ai: Infinity
}

const clamp = (x: number, max: number) => Math.max(0, Math.min(max, x));

function applyEffects(s: GameState, effects: Effect[], c: Content, actor?: Survivor): void {
  for (const e of effects) {
    switch (e.type) {
      case "resource": s.resources[e.resource] = Math.max(0, s.resources[e.resource] + e.delta); break;
      case "progress": s.progress = clamp(s.progress + e.delta, c.balance.progressMax); break;
      case "addItem": if (!s.items.includes(e.item)) s.items.push(e.item); break;
      case "removeItem": drop(s, e.item, e.broken); break;
      case "setFlag": s.flags[e.flag] = e.value; break;
      case "scheduleEvent": s.scheduled.push({ event: e.event, day: s.day + e.inDays }); break;
      case "sendOut": {
        // Người cuối cùng ở phòng và người ốm không bao giờ bị đẩy đi.
        const x = home(s).length >= 2 ? home(s).find((y) => y.id === e.who && !y.sick) : undefined;
        if (x) leave(s, x, e.days, c, e.gear), (x.away!.errand = true);
        break;
      }
      case "sick": if (actor && !actor.sick) actor.sick = { left: between(s, c.balance.sick.careNights) }; break;
      case "submit": break; // choose() lo, sau khi mọi effect khác đã xong
      case "stat":
        for (const x of home(s)) if (e.target === "all" || x.id === (e.target === "actor" ? actor?.id : e.target)) x.stats[e.stat] += e.delta;
        break;
    }
  }
}

/** Mất một món. broken thì xác nó còn nằm lại trong phòng. */
function drop(s: GameState, id: ItemId, broken = false): void {
  if (broken && s.items.includes(id) && !s.wrecks.includes(id)) s.wrecks.push(id);
  s.items = s.items.filter((x) => x !== id);
}

/** Kho, đồ án và chỉ số của những người đang ở phòng lúc trước đã đổi bao nhiêu. */
function diff(a: GameState, b: GameState): Change[] {
  const carried = new Set(b.survivors.map((x) => x.away?.gear)); // đang cầm theo, không phải mất
  const people = home(a);
  return [
    ...RESOURCES.map((r) => ({ what: r, delta: b.resources[r] - a.resources[r] })),
    { what: "progress", delta: b.progress - a.progress },
    ...b.items.filter((x) => !a.items.includes(x)).map((what) => ({ what, delta: 1 })),
    ...a.items.filter((x) => !b.items.includes(x) && !carried.has(x)).map((what) => ({ what, delta: -1 })),
    ...STATS.flatMap((what): Change[] => {
      const each = people.map((x) => ({ what, delta: Math.round(b.survivors.find((y) => y.id === x.id)!.stats[what] - x.stats[what]), who: x.id }));
      return each.length && each.every((x) => x.delta === each[0]!.delta) ? [{ what, delta: each[0]!.delta }] : each;
    }),
  ].filter((x) => x.delta);
}

/** Chặn chỉ số về khoảng hợp lệ, rồi ghi nhận ai gục. */
function settle(s: GameState, c: Content): void {
  for (const x of alive(s)) {
    for (const k of STATS) x.stats[k] = clamp(x.stats[k], c.balance.statMax);
    if (STATS.some((k) => x.stats[k] <= 0)) {
      x.collapsed = true;
      log(s, `${nameOf(c, x.id)} gục, được đưa lên trạm y tế.`);
    }
  }
}

/** Chuyện của hôm nay nằm ở trang nhật ký sáng mai. */
function log(s: GameState, text: string, page = s.day + 1): JournalEntry {
  const entry: JournalEntry = { day: page, text };
  s.journal.push(entry);
  return entry;
}
export const nameOf = (c: Content, id: string): string => c.balance.characters.find((x) => x.id === id)!.name;

export function modifier(s: GameState, c: Content, id: ModifierId): number {
  return c.items.reduce((sum, it) => sum + (it.kind === "tool" && s.items.includes(it.id) ? (it.modifiers?.[id] ?? 0) : 0), 0);
}

export function pickEnding(s: GameState, c: Content): Ending {
  return [...c.endings].sort((a, b) => b.priority - a.priority).find((e) => checkAll(e.conditions, s))!;
}

function finish(s: GameState, c: Content): GameState {
  s.phase = "ended";
  s.currentEvent = null;
  s.ending = pickEnding(s, c).id;
  return s;
}

function drawEvent(s: GameState, c: Content): void {
  if (!home(s).length) return; // phòng trống
  awaitSignal(s, c);
  const rested = (e: GameEvent) => e.trigger.type === "scheduled" || !(e.id in s.lastSeen) || s.day - s.lastSeen[e.id]! >= c.balance.eventCooldown;
  const usable = (e: GameEvent) => rested(e) && checkAll(e.conditions, s);
  const due = s.scheduled.filter((x) => x.day <= s.day).map((x) => c.events.find((e) => e.id === x.event)!).filter(usable);
  // Event hẹn trước đã tới ngày mà không đạt điều kiện thì bỏ; đạt nhưng bị xếp sau thì chờ hôm sau.
  s.scheduled = s.scheduled.filter((x) => x.day > s.day || due.slice(1).some((e) => e.id === x.event));
  // Chuyện chưa gặp luôn được bốc trước; hết sạch mới kể lại chuyện cũ. `repeat` là đường cứu nên không phải chờ.
  const fresh = (e: GameEvent) => !(e.id in s.lastSeen) || ("repeat" in e.trigger && e.trigger.repeat);
  const pick = (type: "random" | "grudge", old = false) =>
    pickWeighted(s, c.events.filter((e) => e.trigger.type === type && usable(e) && (old || fresh(e))), (e) => ("weight" in e.trigger ? e.trigger.weight : 0));
  const draw = () => (random(s) < c.balance.quietChance ? undefined : (random(s) < c.balance.grudgeChance ? pick("grudge") : undefined) ?? pick("random") ?? pick("random", true));
  const ev = due[0] ?? draw();
  s.currentEvent = ev?.id ?? null;
  if (ev) s.lastSeen[ev.id] = s.day;
  else quietDay(s, c);
}

/** Xong bài thì hẹn ngày có sóng. Lỡ một đợt sóng thì hẹn đợt sau. */
function awaitSignal(s: GameState, c: Content): void {
  const { event, days, text } = c.balance.signal;
  if (s.progress < c.balance.progressMax || s.scheduled.some((x) => x.event === event)) return;
  s.scheduled.unshift({ event, day: s.day + between(s, days) }); // đứng đầu để không bị event hẹn khác đẩy lùi
  if (!(event in s.lastSeen)) log(s, text, s.day);
}
const between = (s: GameState, { min, max }: { min: number; max: number }): number => min + Math.floor(random(s) * (max - min + 1));

/** Ghi một câu cho ngày yên bình, tránh lặp câu vừa dùng gần đây. */
function quietDay(s: GameState, c: Content): void {
  const recent = new Set(s.journal.slice(-60).map((j) => j.text));
  const lines = c.quiet.filter((q) => checkAll(q.conditions ?? [], s));
  const fresh = lines.filter((q) => !recent.has(q.text));
  const line = pickWeighted(s, fresh.length ? fresh : lines, () => 1);
  if (line) log(s, line.text, s.day);
}

/** Hết Phase 1 mà người đi vơ đồ chưa về tới cửa: ván kết thúc ngay. */
export function lockedOut(prev: GameState, c: Content): GameState {
  const s = structuredClone(prev);
  s.flags[LOCKED_OUT] = true;
  s.survivors[0]!.away = { days: 1, left: 1 }; // người chơi điều khiển nhân vật đầu tiên
  return finish(s, c);
}

/** Hết Phase 1: đưa đồ đã cất vào kho và mở ngày 1. */
export function startJournal(prev: GameState, stored: ItemId[], c: Content): GameState {
  const s = structuredClone(prev);
  for (const id of stored) {
    const it = c.items.find((x) => x.id === id)!;
    if (it.kind === "supply") s.resources[it.gives.resource] += it.gives.amount;
    else if (!s.items.includes(id)) s.items.push(id);
  }
  s.phase = "journal";
  log(s, [c.opening.story, ...c.opening.remarks.map((group) => group.find((r) => checkAll(r.conditions ?? [], s))!.text)].join(" "), s.day);
  drawEvent(s, c);
  return s;
}

/** Phòng như thể đã trừ những gì event hôm nay sẽ lấy: đồ đã hứa đưa đi thì đêm nay không dùng được nữa. */
function owed(s: GameState, c: Content): GameState {
  const t = structuredClone(s);
  applyEffects(t, s.arriving.filter((e) => e.type === "stat" || e.type === "removeItem" || (e.type === "resource" && e.delta < 0)), c);
  return t;
}

export function choose(prev: GameState, choiceId: string, c: Content): GameState {
  const s = structuredClone(prev);
  const ev = c.events.find((e) => e.id === s.currentEvent);
  const choice = ev?.choices.find((x) => x.id === choiceId);
  if (!ev || !choice || !checkAll(choice.conditions, s)) throw new Error(`Lựa chọn không hợp lệ: ${s.currentEvent}/${choiceId}`);
  const out = pickWeighted(s, choice.outcomes.filter((o) => checkAll(o.conditions ?? [], s)), (o) => o.weight)!;
  s.currentEvent = null;
  const entry = log(s, `${ev.title}: ${out.text}`);
  // Được mất gì thì sáng mai mới tính. Nộp bài thì xong luôn; người bị đẩy ra ngoài thì chịu chỉ số trước khi đi.
  const has = (type: Effect["type"]) => out.effects.some((e) => e.type === type);
  const waits = (e: Effect) => !has("submit") && (["resource", "progress", "addItem", "removeItem"].includes(e.type) || (e.type === "stat" && !has("sendOut")));
  s.arriving = out.effects.filter(waits);
  applyEffects(s, out.effects.filter((e) => !waits(e)), c);
  settle(s, c);
  const later = structuredClone(s);
  applyEffects(later, s.arriving, c);
  settle(later, c);
  entry.changes = diff(prev, later);
  if (!alive(s).length) return finish(s, c);
  return out.effects.some((e) => e.type === "submit") ? handIn(s, c) : s;
}

export function planCost(s: GameState, plan: DayPlan, c: Content): GameState["resources"] {
  const p = home(s).map((x) => plan.survivors[x.id]!);
  return {
    food: p.filter((x) => x.eat).length,
    water: p.filter((x) => x.drink).length,
    power: (plan.heat ? c.balance.heat.powerCost : 0) + (p.some((x) => x.action === "work") ? c.balance.work.powerCost : 0),
  };
}

/** Lý do kế hoạch không chạy được, hoặc null nếu hợp lệ. */
export function planError(s: GameState, plan: DayPlan, c: Content): string | null {
  const cost = planCost(s, plan, c);
  const label = { food: "mì", water: "nước", power: "pin" };
  const left = owed(s, c);
  for (const r of RESOURCES) if (cost[r] > left.resources[r]) return `Không đủ ${label[r]}: cần ${cost[r]}, còn ${left.resources[r]}${left.resources[r] < s.resources[r] ? " (đã trừ phần của chuyện hôm nay)" : ""}.`;
  const actions = home(s).map((x) => plan.survivors[x.id]!.action);
  if (actions.includes("work") && !s.items.includes(c.balance.work.requiresItem)) return "Không có laptop nên không làm đồ án được.";
  for (const p of home(s).map((x) => plan.survivors[x.id]!))
    if (p.action === "expedition" && p.gear && (!left.items.includes(p.gear) || !tripOf(c, p.gear))) return "Món định mang theo không còn trong phòng.";
  for (const x of home(s)) {
    const p = plan.survivors[x.id]!;
    if (x.sick && p.action !== "rest") return `${nameOf(c, x.id)} đang ốm, chỉ nằm nghỉ được.`;
    if (x.justBack && p.action === "expedition") return `${nameOf(c, x.id)} vừa về, phải ở phòng một đêm rồi mới đi tiếp được.`;
    if (p.medicine && (!x.sick || !s.items.includes(c.balance.sick.cureItem))) return "Không có thuốc, hoặc người này không ốm.";
  }
  if (home(s).filter((x) => plan.survivors[x.id]!.medicine).length > 1) return "Chỉ còn đủ thuốc cho một người.";
  const { maxAway } = c.balance.expedition;
  if (actions.includes("expedition") && actions.filter((a) => a === "expedition").length + alive(s).length - home(s).length > maxAway) return `Cùng lúc chỉ ${maxAway} người được ra ngoài.`;
  return null;
}

export function tripOf(c: Content, id: ItemId | undefined): Trip | undefined {
  const it = c.items.find((x) => x.id === id);
  return it?.kind === "tool" ? it.trip : undefined;
}

/** Warmth mất lúc lên đường, tuỳ món mang theo. */
export const tripCold = (c: Content, gear?: ItemId): number => Math.max(0, c.balance.expedition.warmthCost + (tripOf(c, gear)?.warmth ?? 0));

/** Warmth mỗi người ở phòng mất đêm nay. Càng về sau càng lạnh. */
export function nightCold(s: GameState, c: Content): number {
  const { decay, cold } = c.balance;
  return Math.max(0, decay.warmth + Math.min(cold.max, Math.floor(s.day / cold.everyDays)) + modifier(s, c, "warmthDecay"));
}

/**
 * Kế hoạch điền sẵn: ai sắp kiệt sức hoặc đang ốm thì được ăn, uống, sưởi; ai hôm qua làm đồ án thì làm tiếp.
 * Đủ để bấm thẳng qua một ngày yên bình, người chơi vẫn sửa được.
 */
export function suggestPlan(now: GameState, c: Content, yesterday?: DayPlan): DayPlan {
  const s = owed(now, c);
  const b = c.balance;
  const plan: DayPlan = { heat: false, survivors: Object.fromEntries(s.survivors.map((x) => [x.id, { eat: false, drink: false, action: "rest" as DayAction }])) };
  const need = (k: "satiety" | "hydration") => home(s).filter((x) => x.stats[k] - b.decay[k] < b.work.tiredBelow).sort((x, y) => x.stats[k] - y.stats[k]);
  need("satiety").slice(0, s.resources.food).forEach((x) => (plan.survivors[x.id]!.eat = true));
  need("hydration").slice(0, s.resources.water).forEach((x) => (plan.survivors[x.id]!.drink = true));
  for (const x of home(s).filter((y) => y.sick)) { // người ốm phải được ăn hoặc uống mới đỡ
    const p = plan.survivors[x.id]!, left = planCost(s, plan, c);
    const food = s.resources.food - left.food, water = s.resources.water - left.water;
    if (p.eat || p.drink || food + water <= 0) continue;
    if (food > 0 && (water <= 0 || x.stats.satiety < x.stats.hydration)) p.eat = true;
    else p.drink = true;
  }
  plan.heat = s.resources.power >= b.heat.powerCost && home(s).some((x) => x.sick || x.stats.warmth - nightCold(s, c) < b.work.tiredBelow);
  const spare = s.resources.power - (plan.heat ? b.heat.powerCost : 0);
  if (s.progress < b.progressMax && spare >= b.work.powerCost && s.items.includes(b.work.requiresItem))
    for (const x of home(s)) if (x.sick) continue; else if (yesterday ? yesterday.survivors[x.id]?.action === "work" : x.streaks.work > 0) plan.survivors[x.id]!.action = "work";
  return plan;
}

/** Qua đêm. Phòng trống thì các đêm tự trôi cho tới khi có người về. */
export function endDay(prev: GameState, plan: DayPlan, c: Content): GameState {
  if (prev.phase !== "journal" || prev.currentEvent) throw new Error("Chưa thể qua ngày");
  const err = planError(prev, plan, c);
  if (err) throw new Error(err);
  const s = structuredClone(prev);
  do {
    night(s, plan, c);
    if (!alive(s).length) return finish(s, c);
    s.day++;
  } while (!home(s).length);
  drawEvent(s, c);
  return s;
}

/** Thứ tự các bước theo SPEC mục 2. */
function night(s: GameState, plan: DayPlan, c: Content): void {
  const b = c.balance;
  const stats = (e: Effect) => e.type === "stat";
  applyEffects(s, s.arriving.filter(stats), c); // trước khi có ai rời phòng
  for (const x of home(s)) for (const k of STATS) x.stats[k] = Math.min(b.statMax, x.stats[k]);
  const team = home(s).map((x) => ({ x, p: plan.survivors[x.id]! }));
  for (const { x } of team) delete x.justBack;

  if (team.length) {
    const cost = planCost(s, plan, c);
    for (const r of RESOURCES) (s.resources[r] -= cost[r]), (s.used[r] += cost[r]);
  }
  const names = (label: string, pick: (p: DayPlan["survivors"][string]) => boolean) => {
    const who = team.filter((t) => pick(t.p)).map((t) => nameOf(c, t.x.id));
    return who.length ? [`${label}: ${who.join(", ")}.`] : [];
  };
  const did = [...names("Ăn mì", (p) => p.eat), ...names("Uống nước", (p) => p.drink), ...names("Làm đồ án", (p) => p.action === "work"), ...names("Uống thuốc cảm", (p) => p.medicine === true), ...(plan.heat && team.length ? ["Cả phòng bật túi sưởi."] : [])];
  const cured = team.find((t) => t.p.medicine)?.x;
  if (cured) drop(s, b.sick.cureItem);

  for (const { x, p } of team) {
    if (p.eat) x.stats.satiety = Math.min(b.statMax, x.stats.satiety + b.rationGain.food);
    if (p.drink) x.stats.hydration = Math.min(b.statMax, x.stats.hydration + b.rationGain.water);
    if (plan.heat) x.stats.warmth = Math.min(b.statMax, x.stats.warmth + b.heat.warmthGain);
  }

  for (const { x, p } of team) {
    if (p.eat) x.streaks.hungry = 0;
    else if (team.some((t) => t.p.eat)) x.streaks.hungry++;
    x.streaks.work = p.action === "work" ? x.streaks.work + 1 : 0;
  }

  const start = s.progress;
  for (const { x } of team.filter((t) => t.p.action === "work")) {
    const tired = Math.min(...STATS.map((k) => x.stats[k])) < b.work.tiredBelow;
    s.progress = Math.min(b.progressMax, s.progress + Math.floor(b.work.progress * (tired ? b.work.tiredMultiplier : 1)));
    x.stats.warmth -= b.work.warmthCost;
  }
  if (did.length) {
    const cost = planCost(s, plan, c);
    log(s, did.join(" ")).changes = [...RESOURCES.map((r) => ({ what: r, delta: -cost[r] })), { what: "progress", delta: s.progress - start }, { what: b.sick.cureItem, delta: cured ? -1 : 0 }].filter((x) => x.delta);
  }

  const cold = nightCold(s, c);
  for (const { x, p } of team) {
    if (p.action === "expedition") {
      const days = between(s, b.expedition.days);
      const gear = c.items.find((it) => it.id === p.gear);
      leave(s, x, days, c, p.gear);
      log(s, `${nameOf(c, x.id)} ra ngoài kiếm đồ${gear ? `, mang theo ${low(gear.name)}` : ""}, hẹn vài hôm nữa về.`);
      continue;
    }
    x.stats.satiety -= b.decay.satiety;
    x.stats.hydration -= b.decay.hydration;
    x.stats.warmth -= cold;
    if (x.sick && x !== cured) for (const k of STATS) x.stats[k] -= b.sick.decay[k];
  }

  for (const x of alive(s)) {
    if (!x.away) continue;
    wear(x, c, () => STATS.forEach((k) => (x.stats[k] -= b.decay[k] * b.expedition.roadDecay)));
    if (--x.away.left <= 0) comeBack(s, x, c);
  }
  settle(s, c);
  applyEffects(s, s.arriving.filter((e) => !stats(e)), c);
  s.arriving = [];
  health(s, plan, team.map((t) => t.x).filter((x) => !x.away && !x.collapsed), c);
}

/** Cuối đêm: người ốm được chăm đủ thì đỡ dần, người khoẻ mà lạnh quá thì đổ bệnh. */
function health(s: GameState, plan: DayPlan, team: Survivor[], c: Content): void {
  const b = c.balance.sick;
  const carrier = team.some((x) => x.sick);
  for (const x of team) {
    const p = plan.survivors[x.id]!, name = nameOf(c, x.id), { warmth } = x.stats;
    if (x.sick) {
      if (p.medicine || ((p.eat || p.drink) && plan.heat && --x.sick.left <= 0)) (x.sick = null), log(s, `${name} hạ sốt, khỏi ốm rồi.`);
    } else if (warmth < b.coldBelow && random(s) < b.coldChance) fallSick(s, x, c, `${name} lạnh quá, sáng dậy sốt và ho sù sụ.`);
    else if (carrier && !plan.heat && warmth < b.spreadBelow && random(s) < b.spreadChance) fallSick(s, x, c, `Phòng lạnh ngắt, ${name} bị lây cảm.`);
  }
}

function fallSick(s: GameState, x: Survivor, c: Content, text: string): void {
  x.sick = { left: between(s, c.balance.sick.careNights) };
  x.streaks.work = 0;
  log(s, text);
}

/** Rời phòng, đêm đầu tiên tính ngay đêm nay. */
function leave(s: GameState, x: Survivor, days: number, c: Content, wanted?: ItemId): void {
  const gear = s.items.find((id) => id === wanted);
  x.away = { days, left: days, ...(gear && { gear }) };
  if (gear) drop(s, gear); // món mang theo rời phòng cùng người
  x.streaks.work = 0;
  wear(x, c, () => void (x.stats.warmth -= tripCold(c, gear)));
}

/** Chuyện trên đường không làm ai gục: chỉ số không tụt dưới roadFloor, hoặc dưới mức sẵn có nếu đã thấp hơn. */
function wear(x: Survivor, c: Content, hurt: () => void): void {
  const was = { ...x.stats };
  hurt();
  for (const k of STATS) x.stats[k] = Math.max(x.stats[k], Math.min(was[k], c.balance.expedition.roadFloor));
}

function comeBack(s: GameState, x: Survivor, c: Content): void {
  const { loot, outcomes } = c.balance.expedition;
  const { days, errand, gear } = x.away!;
  const trip = tripOf(c, gear);
  giveBack(s, x);
  const had = structuredClone(s);
  // Đi vì event thì lời dẫn của event đã kể lý do, không bốc thêm chuyện của chuyến expedition.
  const out = errand ? undefined : pickWeighted(s, outcomes.filter((o) => (!o.gear || o.gear === gear) && checkAll(o.conditions, s)), (o) => o.weight * (o.noLoot ? (gear ? (trip?.risk ?? 1) : c.balance.expedition.bareRisk) : 1))!;
  if (out) wear(x, c, () => applyEffects(s, out.effects, c, x));
  const amount = out?.noLoot ? 0 : days * loot.perDay * Math.max(loot.min, 1 - Math.max(0, s.day - loot.fadeFrom) * loot.fadePerDay) + (trip?.loot ?? 0);
  for (let n = Math.floor(amount) + (random(s) < amount % 1 ? 1 : 0); n > 0; n--) s.resources[pickWeighted(s, [...RESOURCES], (r) => loot.weights[r])!]++;
  let fate = "";
  if (trip && gear) {
    const roll = random(s), name = c.items.find((it) => it.id === gear)!.name;
    if (roll < trip.breaks) drop(s, gear, true), (fate = ` ${name} hỏng mất rồi, chỉ còn cái xác mang về.`);
    else if (roll < trip.breaks + trip.lost) drop(s, gear), (fate = ` ${name} rơi đâu mất dọc đường.`);
  }
  log(s, `${nameOf(c, x.id)} về sau ${days} ngày.${out ? ` ${out.text}` : ""}${fate}`).changes = diff(had, s);
  if (!x.sick && !((trip?.warmth ?? 0) < 0) && random(s) < c.balance.sick.tripChance) fallSick(s, x, c, `${nameOf(c, x.id)} dầm gió tuyết về, người nóng hầm hập.`);
}

/** Người đi vắng về phòng, cất lại món mang theo. */
function giveBack(s: GameState, x: Survivor): void {
  const { gear } = x.away!;
  if (gear && !s.items.includes(gear)) s.items.push(gear);
  x.away = null;
  x.justBack = true;
}

const low = (name: string) => name.charAt(0).toLowerCase() + name.slice(1);

export const canSubmit = (s: GameState, c: Content): boolean => s.phase === "journal" && !s.currentEvent && s.progress >= c.balance.submitFrom && s.progress < c.balance.progressMax;

/** Người chơi tự chốt bản dở, chỉ ra ending một phần. Đủ progressMax thì phải chờ event có sóng. */
export function submit(prev: GameState, c: Content): GameState {
  if (!canSubmit(prev, c)) throw new Error("Chưa nộp bài được");
  return handIn(structuredClone(prev), c);
}

function handIn(s: GameState, c: Content): GameState {
  for (const x of alive(s)) {
    if (!x.away) continue;
    giveBack(s, x);
    log(s, `${nameOf(c, x.id)} về tới phòng vừa kịp lúc bấm nộp.`);
  }
  return finish(s, c);
}
