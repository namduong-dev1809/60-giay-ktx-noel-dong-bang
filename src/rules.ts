// Luật chơi Phase 2. Không đụng DOM, không có hằng số cân bằng: mọi con số lấy từ balance.json.
// Hàm export nhận state và trả state mới, không sửa state truyền vào.
import { RESOURCES, STATS } from "./types.ts";
import type { Condition, Conditions, Content, DayPlan, Effect, Ending, GameEvent, GameState, ItemId, ModifierId, Survivor } from "./types.ts";

export function newGame(c: Content, seed: number): GameState {
  return {
    phase: "scavenge",
    day: 1,
    resources: { food: 0, water: 0, power: 0 },
    items: [],
    survivors: c.balance.characters.map((ch) => ({ id: ch.id, stats: { ...ch.start }, collapsed: false, streaks: { hungry: 0, work: 0 } })),
    progress: 0,
    flags: {},
    scheduled: [],
    seenEvents: [],
    currentEvent: null,
    journal: [],
    ending: null,
    rngState: seed | 0,
  };
}

export const alive = (s: GameState): Survivor[] => s.survivors.filter((x) => !x.collapsed);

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
  if ("alive" in cond) return alive(s).some((x) => x.id === cond.alive);
  if ("streak" in cond) return alive(s).some((x) => x.id === cond.who && x.streaks[cond.streak] >= cond.days);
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
  if (name === "aliveCount") return alive(s).length;
  const res = RESOURCES.find((r) => name === `res.${r}`);
  if (res) return s.resources[res];
  const stat = STATS.find((x) => name === `min.${x}`)!;
  return Math.min(...alive(s).map((x) => x.stats[stat])); // không còn ai: Infinity
}

const clamp = (x: number, max: number) => Math.max(0, Math.min(max, x));

function applyEffects(s: GameState, effects: Effect[], c: Content, actor?: Survivor): void {
  for (const e of effects) {
    switch (e.type) {
      case "resource": s.resources[e.resource] = Math.max(0, s.resources[e.resource] + e.delta); break;
      case "progress": s.progress = clamp(s.progress + e.delta, c.balance.progressMax); break;
      case "addItem": if (!s.items.includes(e.item)) s.items.push(e.item); break;
      case "removeItem": s.items = s.items.filter((x) => x !== e.item); break;
      case "setFlag": s.flags[e.flag] = e.value; break;
      case "scheduleEvent": s.scheduled.push({ event: e.event, day: s.day + e.inDays }); break;
      case "stat":
        for (const x of alive(s)) if (e.target === "all" || x.id === (e.target === "actor" ? actor?.id : e.target)) x.stats[e.stat] += e.delta;
        break;
    }
  }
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

const log = (s: GameState, text: string) => void s.journal.push({ day: s.day, text });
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
  const usable = (e: GameEvent) => !s.seenEvents.includes(e.id) && checkAll(e.conditions, s);
  const due = s.scheduled.filter((x) => x.day <= s.day).map((x) => c.events.find((e) => e.id === x.event)!).filter(usable);
  // Event hẹn trước đã tới ngày mà không đạt điều kiện thì bỏ; đạt nhưng bị xếp sau thì chờ hôm sau.
  s.scheduled = s.scheduled.filter((x) => x.day > s.day || due.slice(1).some((e) => e.id === x.event));
  const pick = (type: "random" | "grudge") =>
    pickWeighted(s, c.events.filter((e) => e.trigger.type === type && usable(e)), (e) => ("weight" in e.trigger ? e.trigger.weight : 0));
  const ev = due[0] ?? (random(s) < c.balance.grudgeChance ? pick("grudge") : undefined) ?? pick("random");
  s.currentEvent = ev?.id ?? null;
  if (ev) s.seenEvents.push(ev.id);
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
  drawEvent(s, c);
  return s;
}

export function choose(prev: GameState, choiceId: string, c: Content): GameState {
  const s = structuredClone(prev);
  const ev = c.events.find((e) => e.id === s.currentEvent);
  const choice = ev?.choices.find((x) => x.id === choiceId);
  if (!ev || !choice || !checkAll(choice.conditions, s)) throw new Error(`Lựa chọn không hợp lệ: ${s.currentEvent}/${choiceId}`);
  const out = pickWeighted(s, choice.outcomes.filter((o) => checkAll(o.conditions ?? [], s)), (o) => o.weight)!;
  s.currentEvent = null;
  log(s, `${ev.title}: ${out.text}`);
  applyEffects(s, out.effects, c);
  settle(s, c);
  return alive(s).length ? s : finish(s, c);
}

export function planCost(s: GameState, plan: DayPlan, c: Content): GameState["resources"] {
  const p = alive(s).map((x) => plan.survivors[x.id]!);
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
  for (const r of RESOURCES) if (cost[r] > s.resources[r]) return `Không đủ ${label[r]}: cần ${cost[r]}, còn ${s.resources[r]}.`;
  const actions = alive(s).map((x) => plan.survivors[x.id]!.action);
  if (actions.includes("work") && !s.items.includes(c.balance.work.requiresItem)) return "Không có laptop nên không làm đồ án được.";
  if (actions.filter((a) => a === "expedition").length > c.balance.expedition.maxPerDay) return `Mỗi ngày chỉ ${c.balance.expedition.maxPerDay} người được ra ngoài.`;
  return null;
}

/** Qua đêm. Thứ tự các bước theo SPEC mục 2. */
export function endDay(prev: GameState, plan: DayPlan, c: Content): GameState {
  if (prev.phase !== "journal" || prev.currentEvent) throw new Error("Chưa thể qua ngày");
  const err = planError(prev, plan, c);
  if (err) throw new Error(err);
  const b = c.balance;
  const s = structuredClone(prev);
  const team = alive(s).map((x) => ({ x, p: plan.survivors[x.id]! }));

  const cost = planCost(s, plan, c);
  for (const r of RESOURCES) s.resources[r] -= cost[r];

  for (const { x, p } of team) {
    if (p.eat) x.stats.satiety = Math.min(b.statMax, x.stats.satiety + b.rationGain.food);
    if (p.drink) x.stats.hydration = Math.min(b.statMax, x.stats.hydration + b.rationGain.water);
    if (plan.heat) x.stats.warmth = Math.min(b.statMax, x.stats.warmth + b.heat.warmthGain);
  }

  for (const { x, p } of team) {
    x.streaks.hungry = !p.eat && team.some((t) => t.p.eat) ? x.streaks.hungry + 1 : 0;
    x.streaks.work = p.action === "work" ? x.streaks.work + 1 : 0;
  }

  const before = s.progress;
  for (const { x } of team.filter((t) => t.p.action === "work")) {
    const tired = Math.min(...STATS.map((k) => x.stats[k])) < b.work.tiredBelow;
    s.progress = Math.min(b.progressMax, s.progress + Math.floor(b.work.progress * (tired ? b.work.tiredMultiplier : 1)));
    x.stats.warmth -= b.work.warmthCost;
  }
  if (s.progress !== before) log(s, `Đồ án: ${before}% lên ${s.progress}%.`);

  for (const { x } of team.filter((t) => t.p.action === "expedition")) {
    x.stats.warmth -= Math.max(0, b.expedition.warmthCost + modifier(s, c, "expeditionWarmthCost"));
    const out = pickWeighted(s, b.expedition.outcomes.filter((o) => checkAll(o.conditions, s)), (o) => o.weight)!;
    log(s, `${nameOf(c, x.id)} ra ngoài. ${out.text}`);
    applyEffects(s, out.effects, c, x);
  }

  for (const { x } of team) {
    x.stats.satiety -= b.decay.satiety;
    x.stats.hydration -= b.decay.hydration;
    x.stats.warmth -= Math.max(0, b.decay.warmth + modifier(s, c, "warmthDecay"));
  }
  settle(s, c);

  if (!alive(s).length || s.day >= b.totalDays) return finish(s, c);
  s.day++;
  drawEvent(s, c);
  return s;
}
