// Kiểm tra content JSON. Dùng chung cho `npm run validate:content` và lúc game load.
import { blocked, reachable, sees } from "./scavengeSim.ts";
import { FLOORS, LOCKED_OUT, SUBMITTED, RESOURCES, STATS, STREAKS } from "./types.ts";
import type { Balance, Content, Room } from "./types.ts";

export const CONTENT_FILES = ["items", "events", "endings", "balance", "room", "quiet", "opening"] as const;
export type RawContent = Record<(typeof CONTENT_FILES)[number], unknown>;
type Obj = Record<string, unknown>;

const OPS = ["<", "<=", "==", ">=", ">"];
const VARS = ["day", "progress", "aliveCount", "sickDown", ...RESOURCES.map((r) => `res.${r}`), ...STATS.map((s) => `min.${s}`)];
const MODIFIERS = ["warmthDecay"];
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function validateContent(raw: RawContent): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const fail = (at: string, msg: string) => void errors.push(`${at}: ${msg}`);

  // ----- Đọc kiểu cơ bản -----
  const obj = (v: unknown, at: string, keys: string[]): Obj => {
    if (typeof v !== "object" || v === null || Array.isArray(v)) return fail(at, "phải là object"), {};
    for (const k of Object.keys(v)) if (!keys.includes(k)) fail(at, `trường lạ "${k}"`);
    return v as Obj;
  };
  const list = (v: unknown, at: string, min = 0): unknown[] => {
    if (!Array.isArray(v)) return fail(at, "phải là mảng"), [];
    if (v.length < min) fail(at, `cần ít nhất ${min} phần tử`);
    return v;
  };
  const str = (v: unknown, at: string): string => (typeof v === "string" && v.trim() ? v : (fail(at, "phải là chuỗi không rỗng"), ""));
  const num = (v: unknown, at: string, min = -Infinity, max = Infinity): number => {
    if (typeof v !== "number" || !Number.isFinite(v)) return fail(at, "phải là số"), 0;
    if (v < min || v > max) fail(at, `${v} nằm ngoài khoảng ${min}..${max}`);
    return v;
  };
  const int = (v: unknown, at: string, min?: number, max?: number): number => {
    const n = num(v, at, min, max);
    if (!Number.isInteger(n)) fail(at, `${n} phải là số nguyên`);
    return n;
  };
  const oneOf = (v: unknown, options: readonly string[], at: string): void => {
    if (!options.includes(v as string)) fail(at, `"${String(v)}" không hợp lệ, chỉ nhận: ${options.join(", ")}`);
  };
  /** Đọc id của cả danh sách, báo id sai dạng hoặc trùng. */
  const ids = (v: unknown, at: string): Set<string> => {
    const out = new Set<string>();
    for (const [i, x] of (Array.isArray(v) ? v : []).entries()) {
      const id = (x as Obj | null)?.id;
      if (typeof id !== "string" || !ID.test(id)) fail(`${at}[${i}].id`, `"${String(id)}" phải là kebab-case không dấu`);
      else if (out.has(id)) fail(`${at}[${i}].id`, `trùng id "${id}"`);
      else out.add(id);
    }
    return out;
  };
  const ref = (v: unknown, known: Set<string>, what: string, at: string): void => {
    if (typeof v !== "string" || !known.has(v)) fail(at, `${what} "${String(v)}" không tồn tại`);
  };

  // ----- Balance trước, vì các file khác cần giới hạn của nó -----
  const b = obj(raw.balance, "balance", ["statMax", "progressMax", "scavenge", "characters", "challenges", "decay", "rationGain", "heat", "work", "expedition", "sick", "stress", "signal", "cold", "quietChance", "eventCooldown", "grudgeChance", "effectLimits"]);
  num(b.grudgeChance, "balance.grudgeChance", 0, 1);
  num(b.quietChance, "balance.quietChance", 0, 1);
  int(b.eventCooldown, "balance.eventCooldown", 1);
  const statMax = num(b.statMax, "balance.statMax", 1);
  const progressMax = num(b.progressMax, "balance.progressMax", 1);
  const numbers = (v: unknown, at: string, keys: readonly string[], min = 0): void => {
    const o = obj(v, at, [...keys]);
    for (const k of keys) num(o[k], `${at}.${k}`, min);
  };
  const sc = obj(b.scavenge, "balance.scavenge", ["seconds", "carrySlots", "oddities", "moveSpeed", "maxStep", "pickupRadius", "hitbox", "encumbrance", "blackoutSeconds", "mouseAimSeconds", "rushSeconds", "panicSeconds", "light"]);
  for (const k of ["seconds", "moveSpeed", "maxStep", "pickupRadius"]) num(sc[k], `balance.scavenge.${k}`, 0.001);
  const baseSlots = int(sc.carrySlots, "balance.scavenge.carrySlots", 1);
  const oddities = int(sc.oddities, "balance.scavenge.oddities", 0);
  numbers(sc.hitbox, "balance.scavenge.hitbox", ["w", "h"], 1);
  numbers(sc.light, "balance.scavenge.light", ["beamLength", "beamHalfAngle", "haloRadius", "doorRadius"], 0.001);
  for (const k of ["blackoutSeconds", "mouseAimSeconds", "rushSeconds", "panicSeconds"]) num(sc[k], `balance.scavenge.${k}`, 0);
  if (num(sc.encumbrance, "balance.scavenge.encumbrance", 0) * baseSlots >= 1) fail("balance.scavenge.encumbrance", "cầm đầy tay thì không đi được nữa");
  numbers(b.decay, "balance.decay", STATS);
  numbers(b.rationGain, "balance.rationGain", ["food", "water"]);
  numbers(b.heat, "balance.heat", ["powerCost", "warmthGain"]);
  const cold = obj(b.cold, "balance.cold", ["everyDays", "max", "factor"]);
  num(cold.factor, "balance.cold.factor", 0);
  int(cold.everyDays, "balance.cold.everyDays", 1);
  num(cold.max, "balance.cold.max", 0);
  const sk = obj(b.sick, "balance.sick", ["cureItem", "careNights", "decay", "coldBelow", "coldChance", "tripChance", "spreadBelow", "spreadChance"]);
  numbers(sk.decay, "balance.sick.decay", STATS);
  for (const k of ["coldBelow", "spreadBelow"]) num(sk[k], `balance.sick.${k}`, 0, statMax);
  for (const k of ["coldChance", "tripChance", "spreadChance"]) num(sk[k], `balance.sick.${k}`, 0, 1);
  const st = obj(b.stress, "balance.stress", ["restNights", "workDays", "workChance", "indoorDays", "indoorChance", "gloomChance", "workMultiplier", "slipChance"]);
  for (const k of ["workDays", "indoorDays"]) int(st[k], `balance.stress.${k}`, 1);
  for (const k of ["workChance", "indoorChance", "gloomChance", "workMultiplier", "slipChance"]) num(st[k], `balance.stress.${k}`, 0, 1);
  const sig = obj(b.signal, "balance.signal", ["event", "days", "text"]);
  str(sig.text, "balance.signal.text");
  for (const [v, at] of [[sk.careNights, "balance.sick.careNights"], [st.restNights, "balance.stress.restNights"], [sig.days, "balance.signal.days"]] as const) {
    const o = obj(v, at, ["min", "max"]);
    int(o.max, `${at}.max`, int(o.min, `${at}.min`, 1));
  }
  numbers(b.effectLimits, "balance.effectLimits", ["resource", "stat", "progress"]);
  const limits = (b.effectLimits ?? {}) as Balance["effectLimits"];

  const itemIds = ids(raw.items, "items");
  const eventIds = ids(raw.events, "events");
  const charIds = ids(b.characters, "balance.characters");
  ids(raw.endings, "endings");

  ref(sk.cureItem, itemIds, "item", "balance.sick.cureItem");
  ref(sig.event, eventIds, "event", "balance.signal.event");

  let carrySlots = Infinity; // của người ít tay nhất: món nào cũng phải có ai chạy cũng ôm nổi
  for (const [i, v] of list(b.characters, "balance.characters", 1).entries()) {
    const at = `balance.characters[${i}]`;
    const o = obj(v, at, ["id", "name", "color", "start", "trait", "run"]);
    str(o.name, `${at}.name`);
    if (!/^#[0-9a-f]{6}$/i.test(String(o.color))) fail(`${at}.color`, "phải có dạng #rrggbb");
    const start = obj(o.start, `${at}.start`, [...STATS]);
    for (const k of STATS) num(start[k], `${at}.start.${k}`, 1, statMax);
    const trait = obj(o.trait, `${at}.trait`, ["text", "work", "stress", "decay", "risk", "loot"]);
    if (str(trait.text, `${at}.trait.text`).length > 90) fail(`${at}.trait.text`, "dài quá 90 ký tự, phải gọn trong một dòng");
    for (const k of ["work", "stress", "risk", "loot"]) if (k in trait) num(trait[k], `${at}.trait.${k}`, 0);
    if ("decay" in trait) for (const [k, n] of Object.entries(obj(trait.decay, `${at}.trait.decay`, [...STATS]))) num(n, `${at}.trait.decay.${k}`);
    const run = obj(o.run, `${at}.run`, ["text", "carrySlots", "speed", "encumbrance"]);
    str(run.text, `${at}.run.text`);
    const slots = "carrySlots" in run ? int(run.carrySlots, `${at}.run.carrySlots`, 1) : baseSlots;
    if ("speed" in run) num(run.speed, `${at}.run.speed`, 0.1);
    if (("encumbrance" in run ? num(run.encumbrance, `${at}.run.encumbrance`, 0) : Number(sc.encumbrance)) * slots >= 1) fail(`${at}.run`, "cầm đầy tay thì không đi được nữa");
    carrySlots = Math.min(carrySlots, slots);
  }
  ids(b.challenges, "balance.challenges");
  for (const [i, v] of list(b.challenges, "balance.challenges", 0).entries()) {
    const at = `balance.challenges[${i}]`;
    const o = obj(v, at, ["id", "name", "text", "set"]);
    str(o.name, `${at}.name`);
    str(o.text, `${at}.text`);
    const known = (set: unknown, now: unknown, path: string): void => {
      for (const [k, n] of Object.entries((set ?? {}) as Obj)) {
        const old = Array.isArray(now) ? undefined : (now as Obj | undefined)?.[k];
        if (typeof n === "object" && n !== null) known(n, old, `${path}.${k}`);
        else if (typeof old !== "number") fail(`${path}.${k}`, "không phải một con số có trong balance.json");
        else num(n, `${path}.${k}`, 0);
      }
    };
    known(o.set, b, `${at}.set`);
  }
  const work = obj(b.work, "balance.work", ["requiresItem", "powerCost", "progress", "warmthCost", "tiredBelow", "tiredMultiplier"]);
  ref(work.requiresItem, itemIds, "item", "balance.work.requiresItem");
  for (const k of ["powerCost", "progress", "warmthCost", "tiredBelow", "tiredMultiplier"]) num(work[k], `balance.work.${k}`, 0);

  // ----- Condition và Effect -----
  const flagsRead = new Map<string, string>();
  const flagsSet = new Map<string, string>([[LOCKED_OUT, "engine"]]);
  const chains = new Map<string, string[]>(); // event -> các event nó hẹn

  const itemUses = new Map<string, number>(); // item -> số điều kiện hasItem đòi có nó

  const condition = (v: unknown, at: string, negated = false): void => {
    const o = obj(v, at, ["var", "op", "value", "hasItem", "flag", "alive", "sick", "stress", "streak", "who", "days", "not", "any"]);
    const kinds = ["var", "hasItem", "flag", "alive", "sick", "stress", "streak", "not", "any"].filter((k) => k in o);
    if (kinds.length !== 1) return fail(at, "phải có đúng một trong: var, hasItem, flag, alive, sick, stress, streak, not, any");
    if (kinds[0] !== "var" && ("op" in o || "value" in o)) fail(at, "op và value chỉ đi với var");
    if (kinds[0] !== "streak" && ("who" in o || "days" in o)) fail(at, "who và days chỉ đi với streak");
    if ("hasItem" in o) {
      ref(o.hasItem, itemIds, "item", at);
      if (!negated) itemUses.set(String(o.hasItem), (itemUses.get(String(o.hasItem)) ?? 0) + 1);
    }
    else if ("flag" in o) flagsRead.set(str(o.flag, `${at}.flag`), at);
    else if ("alive" in o) ref(o.alive, charIds, "nhân vật", `${at}.alive`);
    else if ("sick" in o) ref(o.sick, charIds, "nhân vật", `${at}.sick`);
    else if ("stress" in o) ref(o.stress, charIds, "nhân vật", `${at}.stress`);
    else if ("streak" in o) {
      oneOf(o.streak, STREAKS, `${at}.streak`);
      ref(o.who, charIds, "nhân vật", `${at}.who`);
      int(o.days, `${at}.days`, 1);
    } else if ("not" in o) condition(o.not, `${at}.not`, !negated);
    else if ("any" in o) list(o.any, `${at}.any`, 1).forEach((x, i) => condition(x, `${at}.any[${i}]`, negated));
    else {
      oneOf(o.var, VARS, `${at}.var`);
      oneOf(o.op, OPS, `${at}.op`);
      const max = o.var === "aliveCount" || o.var === "sickDown" ? charIds.size : o.var === "progress" ? progressMax : String(o.var).startsWith("min.") ? statMax : Infinity;
      num(o.value, `${at}.value`, 0, max);
    }
  };
  const conditions = (v: unknown, at: string): number => {
    const l = list(v, at);
    l.forEach((x, i) => condition(x, `${at}[${i}]`));
    return l.length;
  };

  /** Cảnh báo câu nhắc tên một nhân vật mà không điều kiện nào quanh nó (AND) bảo đảm người ấy chưa gục. */
  const mentions = (text: unknown, at: string, ...scopes: unknown[]): void => {
    const guards = scopes.flatMap((x) => (Array.isArray(x) ? (x as (Obj | null)[]) : []));
    if (guards.some((g) => g?.var === "aliveCount" && (g.op === ">=" || g.op === "==") && g.value === charIds.size)) return;
    const missing = (Array.isArray(b.characters) ? (b.characters as (Obj | null)[]) : []).filter(
      (ch) => typeof ch?.name === "string" && new RegExp(`(?<!\\p{L})${ch.name}(?!\\p{L})`, "u").test(String(text)) && !guards.some((g) => g?.alive === ch.id || g?.who === ch.id || g?.sick === ch.id || g?.stress === ch.id),
    );
    if (missing.length) warnings.push(`${at}: nhắc ${missing.map((ch) => ch!.name).join(", ")} mà thiếu alive: "${String(text)}"`);
  };

  const EFFECT_KEYS: Record<string, string[]> = {
    resource: ["resource", "delta"], stat: ["stat", "target", "delta"], progress: ["delta"], rescue: [], sick: ["target"], stress: ["target", "value"],
    addItem: ["item"], removeItem: ["item", "broken"], setFlag: ["flag", "value"], scheduleEvent: ["event", "inDays"], sendOut: ["who", "days", "gear"],
  };
  /** Món mang theo phải có trip trong items. */
  const gear = (v: unknown, at: string): void => {
    if (!(Array.isArray(raw.items) ? (raw.items as (Obj | null)[]) : []).some((x) => x?.id === v && x?.trip)) fail(at, `"${String(v)}" không phải món mang theo được (items thiếu trip)`);
  };
  const rescuers = new Set<string>(); // event có effect rescue
  const effect = (v: unknown, at: string, from: string | null): void => {
    const type = String((v as Obj | null)?.type);
    if (!Object.hasOwn(EFFECT_KEYS, type)) return oneOf(type, Object.keys(EFFECT_KEYS), `${at}.type`);
    const o = obj(v, at, ["type", ...EFFECT_KEYS[type]!]);
    if (type === "resource") {
      oneOf(o.resource, RESOURCES, `${at}.resource`);
      int(o.delta, `${at}.delta`, -limits.resource, limits.resource);
    } else if (type === "stat") {
      oneOf(o.stat, STATS, `${at}.stat`);
      num(o.delta, `${at}.delta`, -limits.stat, from === null ? 0 : limits.stat); // đi ra ngoài không bao giờ khoẻ lên
      if (o.target === "actor") {
        if (from !== null) fail(`${at}.target`, `"actor" chỉ dùng trong expedition`);
      } else if (o.target !== "all") ref(o.target, charIds, "nhân vật", `${at}.target`);
    } else if (type === "progress") num(o.delta, `${at}.delta`, -limits.progress, limits.progress);
    else if (type === "rescue") {
      if (from === null) fail(at, "rescue chỉ dùng trong event");
      else rescuers.add(from);
    } else if (type === "stress") {
      if (typeof o.value !== "boolean") fail(`${at}.value`, "phải là true hoặc false");
      if (o.target === "actor") {
        if (from !== null) fail(`${at}.target`, `"actor" chỉ dùng trong expedition`);
      } else if (o.target !== "all") ref(o.target, charIds, "nhân vật", `${at}.target`);
    } else if (type === "sick") {
      if (from !== null || o.target !== "actor") fail(at, 'sick chỉ dùng trong expedition với target "actor"');
    } else if (type === "addItem" || type === "removeItem") {
      ref(o.item, itemIds, "item", `${at}.item`);
      if ((raw.items as Obj[]).find?.((x) => x?.id === o.item)?.kind === "supply") fail(`${at}.item`, `"${String(o.item)}" là supply, dùng effect resource`);
      if ("broken" in o && o.broken !== true) fail(`${at}.broken`, "chỉ nhận true");
    } else if (type === "setFlag") {
      const flag = str(o.flag, `${at}.flag`);
      if (typeof o.value !== "boolean") fail(`${at}.value`, "phải là true hoặc false");
      if (o.value === true) flagsSet.set(flag, at);
    } else if (type === "sendOut") {
      ref(o.who, charIds, "nhân vật", `${at}.who`);
      int(o.days, `${at}.days`, 1, 2);
      if ("gear" in o) gear(o.gear, `${at}.gear`);
      if (from === null) fail(at, "sendOut chỉ dùng trong event");
    } else {
      ref(o.event, eventIds, "event", `${at}.event`);
      int(o.inDays, `${at}.inDays`, 1);
      const key = from ?? "";
      chains.set(key, [...(chains.get(key) ?? []), String(o.event)]);
    }
  };
  /** sendOut mà điều kiện không bảo đảm thì lời dẫn nói đã đi nhưng người vẫn ngồi đó. */
  const sendsOut = (effects: unknown, at: string, ...scopes: unknown[]): void => {
    const sent = (Array.isArray(effects) ? (effects as (Obj | null)[]) : []).filter((e) => e?.type === "sendOut");
    if (!sent.length) return;
    const guards = scopes.flatMap((x) => (Array.isArray(x) ? (x as (Obj | null)[]) : []));
    if (sent.length > 1) fail(at, "mỗi kết quả chỉ được có một sendOut");
    if (!guards.some((g) => g?.var === "aliveCount" && (g.op === ">=" || g.op === "==") && Number(g.value) >= 2)) fail(at, "sendOut cần điều kiện aliveCount >= 2 ở event, lựa chọn hoặc kết quả");
    for (const e of sent) if (!guards.some((g) => g?.alive === e!.who || g?.who === e!.who)) fail(at, `sendOut "${String(e!.who)}" cần điều kiện alive của người này`);
    for (const e of sent) if (!guards.some((g) => (g?.not as Obj | undefined)?.sick === e!.who)) fail(at, `sendOut "${String(e!.who)}" cần điều kiện not sick của người này`);
  };
  const outcome = (o: Obj, at: string, from: string | null): void => {
    num(o.weight, `${at}.weight`, 0.001);
    str(o.text, `${at}.text`);
    list(o.effects, `${at}.effects`).forEach((e, i) => effect(e, `${at}.effects[${i}]`, from));
  };

  // ----- Items -----
  let spawnTotal = 0;
  const odd: string[] = [];
  for (const [i, v] of list(raw.items, "items", 1).entries()) {
    const at = `items[${i}] ${String((v as Obj | null)?.id)}`;
    const o = obj(v, at, ["id", "name", "description", "sprite", "slots", "spawnCount", "kind", "gives", "modifiers", "trip", "fun", "oddity"]);
    if ("fun" in o && (int(o.fun, `${at}.fun`, 1), o.kind !== "tool")) fail(`${at}.fun`, "chỉ dành cho tool");
    for (const k of ["name", "description", "sprite"]) str(o[k], `${at}.${k}`);
    int(o.slots, `${at}.slots`, 1, carrySlots);
    const count = int(o.spawnCount, `${at}.spawnCount`, 0);
    if ("oddity" in o) {
      odd.push(String(o.id));
      if (o.oddity !== true || o.kind !== "tool" || count !== 1) fail(at, "đồ lạ phải có oddity: true, kind tool và spawnCount 1");
    } else spawnTotal += count;
    oneOf(o.kind, ["supply", "tool"], `${at}.kind`);
    if (o.kind === "supply") {
      const g = obj(o.gives, `${at}.gives`, ["resource", "amount"]);
      oneOf(g.resource, RESOURCES, `${at}.gives.resource`);
      int(g.amount, `${at}.gives.amount`, 1);
      if ("modifiers" in o) fail(at, "supply không có modifiers");
      if ("trip" in o) fail(at, "supply không có trip");
    } else {
      if ("gives" in o) fail(at, "tool không có gives");
      if ("modifiers" in o) for (const [k, n] of Object.entries(obj(o.modifiers, `${at}.modifiers`, MODIFIERS))) num(n, `${at}.modifiers.${k}`);
      if ("trip" in o) {
        const t = obj(o.trip, `${at}.trip`, ["warmth", "loot", "risk", "breaks", "lost"]);
        if ("warmth" in t) num(t.warmth, `${at}.trip.warmth`);
        if ("loot" in t) num(t.loot, `${at}.trip.loot`, 0);
        if ("risk" in t) num(t.risk, `${at}.trip.risk`, 0, 1);
        num(t.lost, `${at}.trip.lost`, 0, 1 - num(t.breaks, `${at}.trip.breaks`, 0, 1));
      }
    }
  }

  if (oddities > odd.length) fail("balance.scavenge.oddities", `cần ${oddities} món đồ lạ nhưng items chỉ có ${odd.length}`);
  spawnTotal += oddities;

  // ----- Events -----
  const roots: string[] = [];
  const scheduledOnly: string[] = [];
  for (const [i, v] of list(raw.events, "events").entries()) {
    const id = String((v as Obj | null)?.id);
    const at = `events[${i}] ${id}`;
    const o = obj(v, at, ["id", "title", "text", "knock", "trigger", "conditions", "choices"]);
    if ("knock" in o && o.knock !== true) fail(`${at}.knock`, "chỉ nhận true");
    str(o.title, `${at}.title`);
    str(o.text, `${at}.text`);
    const t = obj(o.trigger, `${at}.trigger`, ["type", "weight", "repeat"]);
    if ("repeat" in t && (t.repeat !== true || t.type === "scheduled")) fail(`${at}.trigger.repeat`, "chỉ nhận true, và chỉ cho event random hoặc grudge");
    oneOf(t.type, ["random", "scheduled", "grudge"], `${at}.trigger.type`);
    if (t.type === "random" || t.type === "grudge") num(t.weight, `${at}.trigger.weight`, 0.001), roots.push(id);
    else scheduledOnly.push(id);
    if (t.type === "grudge" && !(Array.isArray(o.conditions) && o.conditions.some((x) => typeof x === "object" && x !== null && "streak" in x))) fail(`${at}.conditions`, "event grudge phải có ít nhất một điều kiện streak ở tầng ngoài cùng");
    conditions(o.conditions, `${at}.conditions`);
    for (const k of ["title", "text"]) mentions(o[k], `${at}.${k}`, o.conditions);
    const choices = list(o.choices, `${at}.choices`, 2);
    if (choices.length > 4) fail(`${at}.choices`, "tối đa 4 lựa chọn");
    ids(choices, `${at}.choices`);
    let free = false;
    for (const [j, cv] of choices.entries()) {
      const cat = `${at}.choices[${j}]`;
      const co = obj(cv, cat, ["id", "text", "conditions", "outcomes"]);
      str(co.text, `${cat}.text`);
      mentions(co.text, `${cat}.text`, o.conditions, co.conditions);
      if (conditions(co.conditions, `${cat}.conditions`) === 0) free = true;
      let freeOutcome = false;
      for (const [k, ov] of list(co.outcomes, `${cat}.outcomes`, 1).entries()) {
        const oat = `${cat}.outcomes[${k}]`;
        const oo = obj(ov, oat, ["weight", "text", "conditions", "effects"]);
        if (oo.conditions === undefined || conditions(oo.conditions, `${oat}.conditions`) === 0) freeOutcome = true;
        outcome(oo, oat, id);
        sendsOut(oo.effects, `${oat}.effects`, o.conditions, co.conditions, oo.conditions);
        mentions(oo.text, `${oat}.text`, o.conditions, co.conditions, oo.conditions);
      }
      if (!freeOutcome) fail(`${cat}.outcomes`, "cần ít nhất một kết quả không có conditions, nếu không bấm vào có thể không ra gì");
    }
    if (!free) fail(`${at}.choices`, "cần ít nhất một lựa chọn có conditions rỗng, nếu không người chơi có thể bị kẹt");
  }

  // ----- Expedition -----
  const ex = obj(b.expedition, "balance.expedition", ["maxAway", "warmthCost", "days", "bareRisk", "roadDecay", "roadFloor", "loot", "outcomes"]);
  int(ex.maxAway, "balance.expedition.maxAway", 0);
  const trip = obj(ex.days, "balance.expedition.days", ["min", "max"]);
  int(trip.max, "balance.expedition.days.max", int(trip.min, "balance.expedition.days.min", 1));
  num(ex.bareRisk, "balance.expedition.bareRisk", 0);
  num(ex.roadDecay, "balance.expedition.roadDecay", 0);
  num(ex.roadFloor, "balance.expedition.roadFloor", 1, statMax); // 0 thì có người gục giữa đường
  const loot = obj(ex.loot, "balance.expedition.loot", ["perDay", "weights", "fadeFrom", "fadePerDay", "min"]);
  for (const k of ["perDay", "fadeFrom", "fadePerDay"]) num(loot[k], `balance.expedition.loot.${k}`, 0);
  num(loot.min, "balance.expedition.loot.min", 0, 1);
  numbers(loot.weights, "balance.expedition.loot.weights", RESOURCES);
  num(ex.warmthCost, "balance.expedition.warmthCost", 0);
  let freeOutcome = false;
  for (const [i, v] of list(ex.outcomes, "balance.expedition.outcomes", 1).entries()) {
    const at = `balance.expedition.outcomes[${i}]`;
    const o = obj(v, at, ["weight", "conditions", "text", "effects", "noLoot", "gear"]);
    if ("gear" in o) gear(o.gear, `${at}.gear`);
    if ("noLoot" in o && o.noLoot !== true) fail(`${at}.noLoot`, "chỉ nhận true");
    if (conditions(o.conditions, `${at}.conditions`) === 0 && !("gear" in o)) freeOutcome = true;
    outcome(o, at, null);
    mentions(o.text, `${at}.text`, o.conditions);
  }
  if (!freeOutcome) fail("balance.expedition.outcomes", "cần ít nhất một kết quả có conditions rỗng");

  // ----- Ngày yên bình -----
  let freeLine = false;
  for (const [i, v] of list(raw.quiet, "quiet", 1).entries()) {
    const at = `quiet[${i}]`;
    const o = obj(v, at, ["text", "conditions"]);
    str(o.text, `${at}.text`);
    if (o.conditions === undefined || conditions(o.conditions, `${at}.conditions`) === 0) freeLine = true;
    mentions(o.text, `${at}.text`, o.conditions);
  }
  if (!freeLine) fail("quiet", "cần ít nhất một câu không có conditions");

  // ----- Mở đầu ngày 1 -----
  const op = obj(raw.opening, "opening", ["story", "remarks"]);
  str(op.story, "opening.story");
  for (const [i, group] of list(op.remarks, "opening.remarks").entries()) {
    const lines = list(group, `opening.remarks[${i}]`, 1);
    lines.forEach((v, j) => {
      const at = `opening.remarks[${i}][${j}]`;
      const o = obj(v, at, ["text", "conditions"]);
      str(o.text, `${at}.text`);
      const free = o.conditions === undefined || conditions(o.conditions, `${at}.conditions`) === 0;
      if (free !== (j === lines.length - 1)) fail(at, free ? "không có conditions nên che mất các câu sau" : "câu cuối nhóm phải không có conditions");
    });
  }

  // ----- Endings -----
  const endings = list(raw.endings, "endings", 1).map((v, i) => {
    const at = `endings[${i}] ${String((v as Obj | null)?.id)}`;
    const o = obj(v, at, ["id", "title", "text", "hint", "result", "priority", "conditions"]);
    str(o.title, `${at}.title`);
    str(o.text, `${at}.text`);
    str(o.hint, `${at}.hint`);
    oneOf(o.result, ["win", "partial", "lose"], `${at}.result`);
    return { at, priority: num(o.priority, `${at}.priority`), free: conditions(o.conditions, `${at}.conditions`) === 0 };
  });
  endings.sort((x, y) => y.priority - x.priority);
  endings.forEach((e, i) => {
    if (i > 0 && endings[i - 1]!.priority === e.priority) fail(e.at, `trùng priority ${e.priority} với ${endings[i - 1]!.at}`);
    if (e.free && i < endings.length - 1) fail(e.at, "conditions rỗng nên che mất mọi ending có priority thấp hơn");
  });
  if (endings.length && !endings.at(-1)!.free) fail("endings", "ending có priority thấp nhất phải có conditions rỗng");

  // ----- Flag mồ côi và chain đứt -----
  for (const [flag, at] of flagsRead) if (!flagsSet.has(flag)) fail(at, `flag "${flag}" được đọc nhưng không nơi nào bật`);
  for (const [flag, at] of flagsSet) if (!flagsRead.has(flag)) warnings.push(`${at}: flag "${flag}" được bật nhưng không nơi nào đọc`);
  for (const id of odd) {
    const n = itemUses.get(id) ?? 0;
    if (n < 2) warnings.push(`items ${id}: đồ lạ mới có ${n} chỗ dùng (hasItem), cần ít nhất 2`);
  }
  const live = new Set([...roots, String(sig.event), ...(chains.get("") ?? [])]);
  for (const id of live) for (const next of chains.get(id) ?? []) live.add(next); // Set duyệt cả phần tử vừa thêm
  for (const id of scheduledOnly) if (!live.has(id)) fail(`events ${id}`, "chain đứt: không event nào chạy được dẫn tới event này");

  // ----- Đường thắng: phải có đường tới rescue, và nộp bài cũng phải dẫn tới đó -----
  const sigEvent = (Array.isArray(raw.events) ? (raw.events as (Obj | null)[]) : []).find((e) => e?.id === sig.event);
  if (!JSON.stringify(sigEvent ?? {}).includes(`"flag":"${SUBMITTED}","value":true`)) fail("balance.signal.event", `event này phải có lựa chọn bật flag "${SUBMITTED}"`);
  const from = (start: string[]): Set<string> => {
    const seen = new Set(start);
    for (const id of seen) for (const next of chains.get(id) ?? []) seen.add(next);
    return seen;
  };
  if (![...from([String(sig.event)])].some((id) => rescuers.has(id))) fail("balance.signal.event", "nộp bài xong phải dẫn tới một event có effect rescue, nếu không thì không thắng được");
  if (![...from([...roots, ...(chains.get("") ?? [])])].some((id) => rescuers.has(id))) warnings.push("events: chưa có chuỗi cứu hộ nào đi từ event thường tới effect rescue, không có laptop thì không thắng được");

  // ----- Room -----
  const r = obj(raw.room, "room", ["width", "height", "start", "door", "floors", "obstacles", "spawns"]);
  num(r.width, "room.width", 1);
  num(r.height, "room.height", 1);
  numbers(r.start, "room.start", ["x", "y"]);
  numbers(r.door, "room.door", ["x", "y", "w", "h"]);
  for (const [i, v] of list(r.floors, "room.floors").entries()) {
    const { kind, ...area } = obj(v, `room.floors[${i}]`, ["x", "y", "w", "h", "kind"]);
    numbers(area, `room.floors[${i}]`, ["x", "y", "w", "h"]);
    oneOf(kind, FLOORS, `room.floors[${i}].kind`);
  }
  for (const [i, v] of list(r.obstacles, "room.obstacles").entries()) {
    const o = obj(v, `room.obstacles[${i}]`, ["x", "y", "w", "h", "label", "color"]);
    for (const k of ["x", "y"]) num(o[k], `room.obstacles[${i}].${k}`, 0);
    for (const k of ["w", "h"]) num(o[k], `room.obstacles[${i}].${k}`, 16);
    str(o.label, `room.obstacles[${i}].label`);
    str(o.color, `room.obstacles[${i}].color`);
  }
  const spawns = list(r.spawns, "room.spawns");
  spawns.forEach((v, i) => numbers(v, `room.spawns[${i}]`, ["x", "y"]));
  if (spawns.length < spawnTotal) fail("room.spawns", `có ${spawns.length} điểm nhưng items cần ${spawnTotal}`);

  if (!errors.length) {
    // Tới đây kiểu dữ liệu đã đúng nên cast an toàn.
    const { room, balance } = raw as unknown as Content;
    const { hitbox, pickupRadius } = balance.scavenge;
    if (blocked(room, room.start, hitbox)) fail("room.start", "nằm trong vật cản");
    const walk = reachable(room, hitbox);
    const d = room.door;
    if (!walk.some((p) => p.x > d.x && p.x < d.x + d.w && p.y > d.y && p.y < d.y + d.h)) fail("room.door", "không đi tới được");
    room.spawns.forEach((q: Room["start"], i) => {
      if (!walk.some((p) => Math.hypot(p.x - q.x, p.y - q.y) <= pickupRadius && sees(room, p, q))) fail(`room.spawns[${i}]`, `(${q.x}, ${q.y}) không với tới được`);
    });
  }
  return { errors, warnings };
}
