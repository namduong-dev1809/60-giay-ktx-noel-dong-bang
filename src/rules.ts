// Luật chơi Phase 2. Không đụng DOM, không có hằng số cân bằng: mọi con số lấy từ balance.json.
// Hàm export nhận state và trả state mới, không sửa state truyền vào.
import { RESOURCES, STATS } from "./types.ts";
import type { Condition, Conditions, Content, DayAction, DayPlan, Effect, Ending, GameEvent, GameState, ItemId, ModifierId, Survivor } from "./types.ts";

export function newGame(c: Content, seed: number): GameState {
  return {
    phase: "scavenge",
    day: 1,
    resources: { food: 0, water: 0, power: 0 },
    items: [],
    survivors: c.balance.characters.map((ch) => ({ id: ch.id, stats: { ...ch.start }, collapsed: false, streaks: { hungry: 0, work: 0 }, away: null })),
    progress: 0,
    flags: {},
    scheduled: [],
    lastSeen: {},
    currentEvent: null,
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
      case "removeItem": s.items = s.items.filter((x) => x !== e.item); break;
      case "setFlag": s.flags[e.flag] = e.value; break;
      case "scheduleEvent": s.scheduled.push({ event: e.event, day: s.day + e.inDays }); break;
      case "sendOut": {
        // Người cuối cùng ở phòng không bao giờ bị đẩy đi.
        const x = home(s).length >= 2 ? home(s).find((y) => y.id === e.who) : undefined;
        if (x) leave(s, x, e.days, c), (x.away!.errand = true);
        break;
      }
      case "stat":
        for (const x of home(s)) if (e.target === "all" || x.id === (e.target === "actor" ? actor?.id : e.target)) x.stats[e.stat] += e.delta;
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
  if (!home(s).length) return; // phòng trống
  const rested = (e: GameEvent) => e.trigger.type === "scheduled" || !(e.id in s.lastSeen) || s.day - s.lastSeen[e.id]! >= c.balance.eventCooldown;
  const usable = (e: GameEvent) => rested(e) && checkAll(e.conditions, s);
  const due = s.scheduled.filter((x) => x.day <= s.day).map((x) => c.events.find((e) => e.id === x.event)!).filter(usable);
  // Event hẹn trước đã tới ngày mà không đạt điều kiện thì bỏ; đạt nhưng bị xếp sau thì chờ hôm sau.
  s.scheduled = s.scheduled.filter((x) => x.day > s.day || due.slice(1).some((e) => e.id === x.event));
  const pick = (type: "random" | "grudge") =>
    pickWeighted(s, c.events.filter((e) => e.trigger.type === type && usable(e)), (e) => ("weight" in e.trigger ? e.trigger.weight : 0));
  const draw = () => (random(s) < c.balance.quietChance ? undefined : (random(s) < c.balance.grudgeChance ? pick("grudge") : undefined) ?? pick("random"));
  const ev = due[0] ?? draw();
  s.currentEvent = ev?.id ?? null;
  if (ev) s.lastSeen[ev.id] = s.day;
  else quietDay(s, c);
}

/** Ghi một câu cho ngày yên bình, tránh lặp câu vừa dùng gần đây. */
function quietDay(s: GameState, c: Content): void {
  const recent = new Set(s.journal.slice(-30).map((j) => j.text));
  const lines = c.quiet.filter((q) => checkAll(q.conditions ?? [], s));
  const fresh = lines.filter((q) => !recent.has(q.text));
  const line = pickWeighted(s, fresh.length ? fresh : lines, () => 1);
  if (line) log(s, line.text);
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
  log(s, [c.opening.story, ...c.opening.remarks.map((group) => group.find((r) => checkAll(r.conditions ?? [], s))!.text)].join(" "));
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
  for (const r of RESOURCES) if (cost[r] > s.resources[r]) return `Không đủ ${label[r]}: cần ${cost[r]}, còn ${s.resources[r]}.`;
  const actions = home(s).map((x) => plan.survivors[x.id]!.action);
  if (actions.includes("work") && !s.items.includes(c.balance.work.requiresItem)) return "Không có laptop nên không làm đồ án được.";
  const { maxAway } = c.balance.expedition;
  if (actions.includes("expedition") && actions.filter((a) => a === "expedition").length + alive(s).length - home(s).length > maxAway) return `Cùng lúc chỉ ${maxAway} người được ra ngoài.`;
  return null;
}

/** Warmth mỗi người ở phòng mất đêm nay. Càng về sau càng lạnh. */
export function nightCold(s: GameState, c: Content): number {
  const { decay, cold } = c.balance;
  return Math.max(0, decay.warmth + Math.min(cold.max, Math.floor(s.day / cold.everyDays)) + modifier(s, c, "warmthDecay"));
}

/**
 * Kế hoạch điền sẵn: ai sắp kiệt sức thì được ăn, uống, sưởi; ai hôm qua làm đồ án thì làm tiếp.
 * Đủ để bấm thẳng qua một ngày yên bình, người chơi vẫn sửa được.
 */
export function suggestPlan(s: GameState, c: Content, yesterday?: DayPlan): DayPlan {
  const b = c.balance;
  const plan: DayPlan = { heat: false, survivors: Object.fromEntries(s.survivors.map((x) => [x.id, { eat: false, drink: false, action: "rest" as DayAction }])) };
  const need = (k: "satiety" | "hydration") => home(s).filter((x) => x.stats[k] - b.decay[k] < b.work.tiredBelow).sort((x, y) => x.stats[k] - y.stats[k]);
  need("satiety").slice(0, s.resources.food).forEach((x) => (plan.survivors[x.id]!.eat = true));
  need("hydration").slice(0, s.resources.water).forEach((x) => (plan.survivors[x.id]!.drink = true));
  plan.heat = s.resources.power >= b.heat.powerCost && home(s).some((x) => x.stats.warmth - nightCold(s, c) < b.work.tiredBelow);
  const spare = s.resources.power - (plan.heat ? b.heat.powerCost : 0);
  if (s.progress < b.progressMax && spare >= b.work.powerCost && s.items.includes(b.work.requiresItem))
    for (const x of home(s)) if (yesterday ? yesterday.survivors[x.id]?.action === "work" : x.streaks.work > 0) plan.survivors[x.id]!.action = "work";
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
  const team = home(s).map((x) => ({ x, p: plan.survivors[x.id]! }));

  if (team.length) {
    const cost = planCost(s, plan, c);
    for (const r of RESOURCES) s.resources[r] -= cost[r];
  }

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

  const before = s.progress;
  for (const { x } of team.filter((t) => t.p.action === "work")) {
    const tired = Math.min(...STATS.map((k) => x.stats[k])) < b.work.tiredBelow;
    s.progress = Math.min(b.progressMax, s.progress + Math.floor(b.work.progress * (tired ? b.work.tiredMultiplier : 1)));
    x.stats.warmth -= b.work.warmthCost;
  }
  if (s.progress !== before) log(s, `Đồ án: ${before}% lên ${s.progress}%.`);

  const cold = nightCold(s, c);
  for (const { x, p } of team) {
    if (p.action === "expedition") {
      const { min, max } = b.expedition.days;
      const days = min + Math.floor(random(s) * (max - min + 1));
      leave(s, x, days, c);
      log(s, `${nameOf(c, x.id)} ra ngoài kiếm đồ, hẹn vài hôm nữa về.`);
      continue;
    }
    x.stats.satiety -= b.decay.satiety;
    x.stats.hydration -= b.decay.hydration;
    x.stats.warmth -= cold;
  }

  for (const x of alive(s)) {
    if (!x.away) continue;
    wear(x, c, () => STATS.forEach((k) => (x.stats[k] -= b.decay[k] * b.expedition.roadDecay)));
    if (--x.away.left <= 0) comeBack(s, x, c);
  }
  settle(s, c);
}

/** Rời phòng, đêm đầu tiên tính ngay đêm nay. */
function leave(s: GameState, x: Survivor, days: number, c: Content): void {
  x.away = { days, left: days };
  x.streaks.work = 0;
  wear(x, c, () => void (x.stats.warmth -= Math.max(0, c.balance.expedition.warmthCost + modifier(s, c, "expeditionWarmthCost"))));
}

/** Chuyện trên đường không làm ai gục: chỉ số không tụt dưới roadFloor, hoặc dưới mức sẵn có nếu đã thấp hơn. */
function wear(x: Survivor, c: Content, hurt: () => void): void {
  const was = { ...x.stats };
  hurt();
  for (const k of STATS) x.stats[k] = Math.max(x.stats[k], Math.min(was[k], c.balance.expedition.roadFloor));
}

function comeBack(s: GameState, x: Survivor, c: Content): void {
  const { loot, outcomes } = c.balance.expedition;
  const { days, errand } = x.away!;
  x.away = null;
  const had = { ...s.resources };
  // Đi vì event thì lời dẫn của event đã kể lý do, không bốc thêm chuyện của chuyến expedition.
  const out = errand ? undefined : pickWeighted(s, outcomes.filter((o) => checkAll(o.conditions, s)), (o) => o.weight)!;
  if (out) wear(x, c, () => applyEffects(s, out.effects, c, x));
  const amount = out?.noLoot ? 0 : days * loot.perDay * Math.max(loot.min, 1 - Math.max(0, s.day - loot.fadeFrom) * loot.fadePerDay);
  for (let n = Math.floor(amount) + (random(s) < amount % 1 ? 1 : 0); n > 0; n--) s.resources[pickWeighted(s, [...RESOURCES], (r) => loot.weights[r])!]++;
  const label = { food: "mì", water: "nước", power: "pin" };
  const haul = RESOURCES.filter((r) => s.resources[r] > had[r]).map((r) => `${s.resources[r] - had[r]} ${label[r]}`);
  log(s, `${nameOf(c, x.id)} về sau ${days} ngày${haul.length ? `, mang theo ${haul.join(", ")}` : ""}.${out ? ` ${out.text}` : ""}`);
}

export const canSubmit = (s: GameState, c: Content): boolean => s.phase === "journal" && !s.currentEvent && s.progress >= c.balance.submitFrom;

/** Người chơi tự bấm nộp bài. Chưa đủ progressMax thì chỉ ra ending một phần. */
export function submit(prev: GameState, c: Content): GameState {
  if (!canSubmit(prev, c)) throw new Error("Chưa nộp bài được");
  const s = structuredClone(prev);
  for (const x of alive(s)) {
    if (!x.away) continue;
    x.away = null;
    log(s, `${nameOf(c, x.id)} về tới phòng vừa kịp lúc bấm nộp.`);
  }
  return finish(s, c);
}
