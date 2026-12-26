// Hợp đồng dữ liệu giữa engine (src/) và nội dung (content/*.json).
// Người viết content chỉ dùng những gì khai báo ở đây; thêm loại Condition/Effect mới là việc của engine.

export const RESOURCES = ["food", "water", "power"] as const;
export type ResourceId = (typeof RESOURCES)[number];
export const STATS = ["satiety", "hydration", "warmth"] as const; // 0..statMax, về 0 là gục
export type StatId = (typeof STATS)[number];
/** Chuyện một người chịu nhiều ngày liền. hungry: nhịn trong khi có người khác ăn. work: làm đồ án. indoors: ru rú trong phòng, không có gì chơi. */
export const STREAKS = ["hungry", "work", "indoors"] as const;
export type StreakId = (typeof STREAKS)[number];
export type CharacterId = string;
export type ItemId = string;
export type EventId = string;
export type EndingId = string;
export type FlagId = string;
export type ChallengeId = string;
/** Engine tự bật khi hết giờ Phase 1 mà chưa đứng ở cửa phòng. */
export const LOCKED_OUT: FlagId = "ket-ngoai-cua";
/** Event có sóng bật khi nộp xong đồ án. Ván vẫn chạy tiếp, chờ cứu hộ. */
export const SUBMITTED: FlagId = "da-nop-bai";

// ---------- Condition ----------

export type CompareOp = "<" | "<=" | "==" | ">=" | ">";
export type NumericVar =
  | "day"
  | "progress"
  | "aliveCount" // số người đang ở phòng: chưa gục và không đi vắng
  | "sickDown" // số người gục trong lúc đang ốm
  | `res.${ResourceId}`
  | `min.${StatId}`; // giá trị thấp nhất trong những người đang ở phòng

export type Condition =
  | { var: NumericVar; op: CompareOp; value: number }
  | { hasItem: ItemId }
  | { flag: FlagId } // đúng khi flag đang bật
  | { alive: CharacterId } // đúng khi người này đang ở phòng: chưa gục và không đi vắng
  | { sick: CharacterId } // đang ở phòng và đang ốm
  | { stress: CharacterId } // đang ở phòng và đang ngáo
  | { streak: StreakId; who: CharacterId; days: number } // đang ở phòng, và tính tới hôm qua đã chịu ít nhất từng này ngày
  | { not: Condition }
  | { any: Condition[] };

/** Mọi phần tử đều phải đúng (AND). Mảng rỗng = luôn đúng. */
export type Conditions = Condition[];

// ---------- Effect ----------

/** "actor" = người vừa đi expedition về, chỉ hợp lệ trong ExpeditionOutcome. */
export type EffectTarget = "all" | "actor" | CharacterId;

export type Effect =
  | { type: "resource"; resource: ResourceId; delta: number }
  | { type: "stat"; stat: StatId; target: EffectTarget; delta: number }
  | { type: "progress"; delta: number }
  | { type: "sick"; target: "actor" } // đổ bệnh luôn, chỉ dùng trong ExpeditionOutcome. Lời dẫn phải kể lý do
  | { type: "stress"; target: EffectTarget; value: boolean } // true: ngáo luôn, false: tỉnh lại. Lời dẫn phải kể lý do
  | { type: "rescue" } // được cứu ra khỏi KTX, ván kết thúc ngay. Đây là cách duy nhất để thắng
  | { type: "addItem"; item: ItemId }
  | { type: "removeItem"; item: ItemId; broken?: true } // broken: hỏng hoặc dùng hết, xác còn nằm lại trong phòng. Bỏ trống = cho đi, mất hẳn
  | { type: "setFlag"; flag: FlagId; value: boolean }
  | { type: "scheduleEvent"; event: EventId; inDays: number } // inDays >= 1, tạo event chain
  | { type: "sendOut"; who: CharacterId; days: number; gear?: ItemId }; // 1..2, người này rời phòng ngay như đi expedition, cầm theo gear nếu có. Phòng phải còn từ 2 người ở nhà và người này không ốm

// ---------- Item ----------

/** Cộng thẳng vào hằng số cùng tên trong balance.json khi item có trong kho. */
export type ModifierId = "warmthDecay";

/** Mang món này theo khi ra ngoài thì được gì, và rủi ro của chính nó. */
export interface Trip {
  warmth?: number; // cộng vào expedition.warmthCost, số âm là đỡ lạnh
  loot?: number; // thêm trung bình bấy nhiêu món mỗi chuyến
  risk?: number; // 0..1, nhân vào weight của các kết quả noLoot
  breaks: number; // 0..1, khả năng hỏng, xác mang về phòng
  lost: number; // 0..1, khả năng rơi mất
}

interface ItemBase {
  id: ItemId;
  name: string;
  description: string;
  sprite: string; // một emoji
  slots: number; // 1..số slot của người chạy ít tay nhất
  spawnCount: number;
}

export type Item =
  | (ItemBase & { kind: "supply"; gives: { resource: ResourceId; amount: number } })
  | (ItemBase & {
      kind: "tool";
      modifiers?: Partial<Record<ModifierId, number>>;
      trip?: Trip; // có thì chọn mang theo được khi ra ngoài
      fun?: number; // đồ giải trí: đêm nghỉ có món này thì hết ngáo nhanh thêm từng này đêm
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
  knock?: true; // có người gõ cửa: phát tiếng gõ và rung cửa phòng khi event hiện ra
  /**
   * random: bốc theo weight. scheduled: chỉ xuất hiện qua effect scheduleEvent.
   * grudge: thù dai, conditions phải có streak; đủ điều kiện thì có balance.grudgeChance chen trước event random.
   */
  trigger: { type: "random" | "grudge"; weight: number; repeat?: true } | { type: "scheduled" };
  conditions: Conditions; // event hẹn trước mà không đạt điều kiện thì bị bỏ
  choices: Choice[]; // ít nhất một choice có conditions rỗng
}

// ---------- Ending ----------

export interface Ending {
  id: EndingId;
  title: string;
  text: string;
  hint: string; // hiện trong Bộ sưu tập khi chưa mở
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
  trait: Trait;
  run: Run;
}

/** Chạy Phase 1 thì khác mọi người chỗ nào. Bỏ trống = dùng số chung trong balance.scavenge. */
export interface Run {
  text: string; // hai ba chữ, hiện ở màn chọn người chạy
  carrySlots?: number;
  speed?: number; // nhân vào moveSpeed
  encumbrance?: number;
}

/** Thử thách tuỳ chọn ở màn đầu: đè tạm vài con số của balance trong đúng ván đó. */
export interface Challenge {
  id: ChallengeId;
  name: string;
  text: string;
  set: Override; // chỉ đè được số đã có sẵn trong balance.json
}
export interface Override { [key: string]: number | Override }

/** Nội tại: một điểm mạnh, một điểm yếu. Số bỏ trống = như mọi người. */
export interface Trait {
  text: string; // một dòng ngắn, hiện trong sổ tay và khi rê chuột
  work?: number; // cộng vào work.progress
  stress?: number; // nhân vào khả năng ngáo vì cày đồ án liên tục
  decay?: Partial<Record<StatId, number>>; // cộng vào decay mỗi đêm
  risk?: number; // nhân vào weight của các kết quả noLoot
  loot?: number; // thêm trung bình bấy nhiêu món mỗi chuyến
}

export interface ExpeditionOutcome extends Outcome {
  conditions: Conditions;
  gear?: ItemId; // chỉ bốc được khi người đi có mang món này
  noLoot?: true; // về tay không: bỏ phần đồ kiếm được theo số ngày đi
}

/** Câu nhật ký ngắn cho ngày không có event. */
export interface QuietLine {
  text: string;
  conditions?: Conditions;
}

/** Mở đầu nhật ký ngày 1: cốt truyện, rồi mỗi nhóm remarks góp câu đầu tiên đạt điều kiện. */
export interface Opening {
  story: string;
  remarks: QuietLine[][]; // câu cuối mỗi nhóm không có conditions
}

export interface Balance {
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
  challenges: Challenge[];
  decay: Record<StatId, number>; // trừ mỗi người mỗi đêm
  rationGain: { food: number; water: number }; // food -> satiety, water -> hydration
  heat: { powerCost: number; warmthGain: number }; // warmthGain cho mỗi người
  work: { requiresItem: ItemId; powerCost: number; progress: number; warmthCost: number; tiredBelow: number; tiredMultiplier: number };
  expedition: {
    maxAway: number; // số người vắng phòng cùng lúc
    warmthCost: number; // trừ một lần lúc lên đường
    days: { min: number; max: number }; // mỗi chuyến kéo dài ngẫu nhiên trong khoảng này
    bareRisk: number; // nhân vào weight của các kết quả noLoot khi đi tay không
    roadDecay: number; // hao hụt mỗi ngày trên đường, tính theo phần của decay
    roadFloor: number; // đi đường không làm chỉ số tụt dưới mức này
    loot: { perDay: number; weights: Record<ResourceId, number>; fadeFrom: number; fadePerDay: number; min: number }; // sau ngày fadeFrom, mỗi ngày giảm fadePerDay, thấp nhất còn min
    outcomes: ExpeditionOutcome[];
  };
  sick: {
    cureItem: ItemId; // uống là khỏi ngay trong đêm, mất món này
    careNights: { min: number; max: number }; // số đêm được chăm đủ (ăn hoặc uống, có túi sưởi) thì khỏi
    decay: Record<StatId, number>; // hao thêm mỗi đêm khi đang ốm
    coldBelow: number; // ngủ dậy mà ấm dưới mức này thì có coldChance bị ốm
    coldChance: number;
    tripChance: number; // ra ngoài về mà không mang món giữ ấm (trip.warmth âm)
    spreadBelow: number; // đêm không bật túi sưởi, có người ốm trong phòng, ấm dưới mức này thì có spreadChance bị lây
    spreadChance: number;
  };
  stress: {
    restNights: { min: number; max: number }; // nghỉ đủ từng này đêm thì tỉnh, có đồ giải trí (item.fun) thì nhanh hơn
    workDays: number; // cày đồ án từ từng này đêm liền thì mỗi đêm có workChance bị ngáo
    workChance: number;
    indoorDays: number; // ru rú trong phòng từng này đêm mà không có gì chơi thì mỗi đêm có indoorChance bị ngáo
    indoorChance: number;
    gloomChance: number; // mỗi đêm khi trong nhóm có người đang ốm hoặc đã gục
    workMultiplier: number; // hiệu quả làm đồ án lúc đang ngáo
    slipChance: number; // mỗi buổi làm lúc đang ngáo: lơ đễnh làm hỏng mất một món trong kho
  };
  signal: { event: EventId; days: { min: number; max: number }; text: string }; // đồ án đủ progressMax thì chờ từng này ngày mới có sóng để nộp
  cold: { everyDays: number; max: number; factor: number }; // mỗi everyDays ngày, warmth mất thêm 1 mỗi đêm, tối đa max. factor nhân vào cả phần mất mỗi đêm
  quietChance: number; // 0..1, ngày không có event dù còn event để bốc
  eventCooldown: number; // số ngày tối thiểu trước khi một event được gặp lại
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

export const FLOORS = ["tile", "loft", "stairs"] as const;
export type FloorKind = (typeof FLOORS)[number];

export interface Room {
  width: number;
  height: number;
  start: { x: number; y: number };
  door: Rect; // chạm chân vào vùng này là cất đồ
  floors: (Rect & { kind: FloorKind })[]; // mảng sàn khác màu, chỉ để vẽ
  obstacles: (Rect & { label: string; color: string })[]; // label bắt đầu bằng "Vách" thì chắn cả ánh sáng
  spawns: { x: number; y: number }[]; // ít nhất bằng tổng spawnCount
}

export interface Content {
  items: Item[];
  events: GameEvent[];
  endings: Ending[];
  balance: Balance;
  room: Room;
  quiet: QuietLine[];
  opening: Opening;
}

// ---------- GameState ----------

export type DayAction = "rest" | "work" | "expedition";

export interface Survivor {
  id: CharacterId;
  stats: Record<StatId, number>;
  collapsed: boolean;
  sick: { left: number } | null; // đang ốm, còn mấy đêm được chăm đủ thì khỏi
  stress: { left: number } | null; // đang ngáo, còn mấy đêm nghỉ thì tỉnh
  streaks: Record<StreakId, number>; // số ngày liền tính tới hôm qua
  away: { days: number; left: number; errand?: true; gear?: ItemId } | null; // đang đi expedition hoặc bị event đẩy ra ngoài (errand): chuyến dài mấy ngày, còn mấy ngày
  justBack?: true; // vừa về sáng nay, phải ở phòng một đêm rồi mới đi tiếp được
}

/** Một biến động, tính từ kho và chỉ số thật trước và sau. who bỏ trống = cả phòng. */
export interface Change {
  what: ResourceId | StatId | "progress" | ItemId;
  delta: number;
  who?: CharacterId;
}

export interface JournalEntry {
  day: number; // trang nhật ký chứa mục này: chuyện của ngày N nằm ở trang N + 1
  text: string;
  changes?: Change[];
}

/**
 * State chung của 2 phase, serialize được bằng JSON.
 * Phase 1 chỉ ghi resources và items một lần, khi hết giờ. Vị trí nhân vật, đồ trên tay
 * và đồng hồ là biến cục bộ của Phase 1, không nằm ở đây.
 */
export interface GameState {
  phase: "scavenge" | "journal" | "ended";
  challenges: ChallengeId[]; // đang bật trong ván này
  day: number; // từ 1, không có giới hạn trên
  resources: Record<ResourceId, number>;
  items: ItemId[]; // chỉ item kind "tool", không trùng
  wrecks: ItemId[]; // đồ đã hỏng còn nằm trong phòng, chỉ để vẽ
  used: Record<ResourceId, number>; // số đã dùng qua các đêm, để vẽ vỏ rỗng
  survivors: Survivor[];
  progress: number; // 0..balance.progressMax
  flags: Record<FlagId, boolean>;
  scheduled: { event: EventId; day: number }[];
  lastSeen: Record<EventId, number>; // ngày gần nhất gặp event này
  currentEvent: EventId | null;
  arriving: Effect[]; // được mất của event hôm nay, sáng mai mới tính
  journal: JournalEntry[];
  ending: EndingId | null;
  rngState: number; // RNG có seed, để tái hiện lỗi và test
}

/** Quyết định người chơi gửi khi bấm "Qua ngày". */
export interface DayPlan {
  heat: boolean;
  survivors: Record<CharacterId, { eat: boolean; drink: boolean; action: DayAction; gear?: ItemId; medicine?: true }>;
}
