// Hợp đồng dữ liệu giữa engine (src/) và nội dung (content/*.json).
// Người viết content chỉ dùng những gì khai báo ở đây; thêm loại Condition/Effect mới là việc của engine.

export const RESOURCES = ["food", "water", "power"] as const;
export type ResourceId = (typeof RESOURCES)[number];
export const STATS = ["satiety", "hydration", "warmth"] as const; // 0..statMax, về 0 là gục
export type StatId = (typeof STATS)[number];
/** Chuyện một người chịu nhiều ngày liền. hungry: nhịn trong khi có người khác ăn. work: làm đồ án. */
export const STREAKS = ["hungry", "work"] as const;
export type StreakId = (typeof STREAKS)[number];
export type CharacterId = string;
export type ItemId = string;
export type EventId = string;
export type EndingId = string;
export type FlagId = string;

// ---------- Condition ----------

export type CompareOp = "<" | "<=" | "==" | ">=" | ">";
export type NumericVar =
  | "day"
  | "progress"
  | "aliveCount"
  | `res.${ResourceId}`
  | `min.${StatId}`; // giá trị thấp nhất trong những người chưa gục

export type Condition =
  | { var: NumericVar; op: CompareOp; value: number }
  | { hasItem: ItemId }
  | { flag: FlagId } // đúng khi flag đang bật
  | { alive: CharacterId } // đúng khi người này chưa gục
  | { streak: StreakId; who: CharacterId; days: number } // chưa gục, và tính tới hôm qua đã chịu ít nhất từng này ngày liền
  | { not: Condition }
  | { any: Condition[] };

/** Mọi phần tử đều phải đúng (AND). Mảng rỗng = luôn đúng. */
export type Conditions = Condition[];

// ---------- Effect ----------

/** "actor" = người đang đi expedition, chỉ hợp lệ trong ExpeditionOutcome. */
export type EffectTarget = "all" | "actor" | CharacterId;

export type Effect =
  | { type: "resource"; resource: ResourceId; delta: number }
  | { type: "stat"; stat: StatId; target: EffectTarget; delta: number }
  | { type: "progress"; delta: number }
  | { type: "addItem"; item: ItemId }
  | { type: "removeItem"; item: ItemId }
  | { type: "setFlag"; flag: FlagId; value: boolean }
  | { type: "scheduleEvent"; event: EventId; inDays: number }; // inDays >= 1, tạo event chain

// ---------- Item ----------

/** Cộng thẳng vào hằng số cùng tên trong balance.json khi item có trong kho. */
export type ModifierId = "warmthDecay" | "expeditionWarmthCost";

interface ItemBase {
  id: ItemId;
  name: string;
  description: string;
  sprite: string; // một emoji
  slots: number; // 1..balance.scavenge.carrySlots
  spawnCount: number;
}

export type Item =
  | (ItemBase & { kind: "supply"; gives: { resource: ResourceId; amount: number } })
  | (ItemBase & {
      kind: "tool";
      modifiers?: Partial<Record<ModifierId, number>>;
      oddity?: true; // đồ lạ: mỗi ván chỉ rải ngẫu nhiên balance.scavenge.oddities món trong nhóm này
    });

// ---------- Event ----------

export interface Outcome {
  weight: number; // > 0, tỉ lệ tương đối trong cùng một choice
  text: string;
  conditions?: Conditions; // không đạt thì không được bốc; bỏ trống = luôn bốc được
  effects: Effect[];
}

export interface Choice {
  id: string;
  text: string;
  conditions: Conditions; // không đạt: hiện mờ, không bấm được
  outcomes: Outcome[]; // ít nhất một outcome không có conditions
}

export interface GameEvent {
  id: EventId;
  title: string;
  text: string;
  /**
   * random: bốc theo weight. scheduled: chỉ xuất hiện qua effect scheduleEvent.
   * grudge: thù dai, conditions phải có streak; đủ điều kiện thì có balance.grudgeChance chen trước event random.
   */
  trigger: { type: "random" | "grudge"; weight: number } | { type: "scheduled" };
  conditions: Conditions; // event hẹn trước mà không đạt điều kiện thì bị bỏ
  choices: Choice[]; // ít nhất một choice có conditions rỗng
}

// ---------- Ending ----------

export interface Ending {
  id: EndingId;
  title: string;
  text: string;
  result: "win" | "partial" | "lose";
  priority: number; // xét từ cao xuống thấp, lấy cái đầu tiên đạt
  conditions: Conditions;
}

// ---------- Balance ----------

export interface Character {
  id: CharacterId;
  name: string;
  color: string; // màu áo, dạng #rrggbb
  start: Record<StatId, number>;
}

export interface ExpeditionOutcome extends Outcome {
  conditions: Conditions;
}

export interface Balance {
  totalDays: number;
  statMax: number;
  progressMax: number;
  scavenge: {
    seconds: number;
    carrySlots: number;
    oddities: number; // số món đồ lạ khác nhau rải trong một ván
    moveSpeed: number; // px/s
    maxStep: number; // giây, mỗi bước va chạm không dài hơn mức này
    pickupRadius: number;
    hitbox: { w: number; h: number }; // tâm đặt ở chân nhân vật
    encumbrance: number; // phần tốc độ mất đi cho mỗi slot đang cầm
    blackoutSeconds: number; // màn điện chớp tắt trước khi đồng hồ chạy
    mouseAimSeconds: number; // đèn pin theo chuột bao lâu sau lần di chuột cuối
    rushSeconds: number; // còn từng này giây thì tích tắc dồn dần
    panicSeconds: number; // còn từng này giây thì có nhịp tim và viền đỏ
    light: { beamLength: number; beamHalfAngle: number; haloRadius: number; doorRadius: number }; // px, radian
  };
  characters: Character[];
  decay: Record<StatId, number>; // trừ mỗi người mỗi đêm
  rationGain: { food: number; water: number }; // food -> satiety, water -> hydration
  heat: { powerCost: number; warmthGain: number }; // warmthGain cho mỗi người
  work: { requiresItem: ItemId; powerCost: number; progress: number; warmthCost: number; tiredBelow: number; tiredMultiplier: number };
  expedition: { maxPerDay: number; warmthCost: number; outcomes: ExpeditionOutcome[] };
  grudgeChance: number; // 0..1, mỗi ngày có event thù dai đủ điều kiện
  effectLimits: { resource: number; stat: number; progress: number }; // biên độ một effect, chỉ validator dùng
}

// ---------- Room (Phase 1) ----------

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Room {
  width: number;
  height: number;
  start: { x: number; y: number };
  door: Rect; // chạm chân vào vùng này là cất đồ
  obstacles: (Rect & { label: string; color: string })[];
  spawns: { x: number; y: number }[]; // ít nhất bằng tổng spawnCount
}

export interface Content {
  items: Item[];
  events: GameEvent[];
  endings: Ending[];
  balance: Balance;
  room: Room;
}

// ---------- GameState ----------

export type DayAction = "rest" | "work" | "expedition";

export interface Survivor {
  id: CharacterId;
  stats: Record<StatId, number>;
  collapsed: boolean;
  streaks: Record<StreakId, number>; // số ngày liền tính tới hôm qua
}

/**
 * State chung của 2 phase, serialize được bằng JSON.
 * Phase 1 chỉ ghi resources và items một lần, khi hết giờ. Vị trí nhân vật, đồ trên tay
 * và đồng hồ là biến cục bộ của Phase 1, không nằm ở đây.
 */
export interface GameState {
  phase: "scavenge" | "journal" | "ended";
  day: number; // 1..balance.totalDays
  resources: Record<ResourceId, number>;
  items: ItemId[]; // chỉ item kind "tool", không trùng
  survivors: Survivor[];
  progress: number; // 0..balance.progressMax
  flags: Record<FlagId, boolean>;
  scheduled: { event: EventId; day: number }[];
  seenEvents: EventId[]; // mỗi event chỉ xuất hiện một lần
  currentEvent: EventId | null;
  journal: { day: number; text: string }[];
  ending: EndingId | null;
  rngState: number; // RNG có seed, để tái hiện lỗi và test
}

/** Quyết định người chơi gửi khi bấm "Qua ngày". */
export interface DayPlan {
  heat: boolean;
  survivors: Record<CharacterId, { eat: boolean; drink: boolean; action: DayAction }>;
}
