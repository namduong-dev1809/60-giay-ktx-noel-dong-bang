// Ưu tiên file trong public/sfx/, file nào chưa có thì dùng tiếng tổng hợp bằng Web Audio.
type Clip = "page-flip" | "pickup" | "drop" | "power-out" | "tick" | "alarm" | "ambient-storm" | "heart" | "power-on" | "power-off";
// Vite liệt kê sẵn file đang có, nhờ vậy không gọi file thiếu và không sinh lỗi 404 trong console.
const files = Object.keys(import.meta.glob("/public/sfx/*.mp3"));
const clips = new Map<string, AudioBuffer>();
let storm = false; // đã tới lúc có tiếng bão nền
let stormOn = false;
let ac: AudioContext | null = null;
let out: GainNode; // file hiệu ứng, và tiếng tổng hợp đi qua synth
let synth: GainNode;
let wind: GainNode;

export type Bus = "sfx" | "storm";
export const volume: Record<Bus, number> = { sfx: 100, storm: 100 }; // phần trăm
const LEVEL: Partial<Record<Clip, number>> = { "page-flip": 0.44, pickup: 0.48 }; // mức chọn lúc nghe duyệt
let muted = false;
try {
  muted = localStorage.getItem("muted") === "1";
  for (const bus of ["sfx", "storm"] as const) {
    const v = Number(localStorage.getItem(`volume-${bus}`) ?? 100);
    if (v >= 0 && v <= 100) volume[bus] = v;
  }
} catch {} // bị chặn storage thì chỉ không nhớ lựa chọn

function save(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {}
}
function applyVolume(): void {
  if (!ac) return;
  out.gain.value = muted ? 0 : volume.sfx / 100;
  wind.gain.value = muted ? 0 : volume.storm / 100;
}
export function setVolume(bus: Bus, percent: number): void {
  volume[bus] = percent;
  save(`volume-${bus}`, String(percent));
  applyVolume();
}
export const isMuted = (): boolean => muted;
export function toggleMute(): void {
  muted = !muted;
  save("muted", muted ? "1" : "0");
  ready();
  applyVolume();
}

/** Trình duyệt chỉ cho phát tiếng sau thao tác của người chơi, nên tạo context khi cần tới. */
function ready(): AudioContext | null {
  if (muted) return null;
  if (!ac) {
    if (!globalThis.AudioContext) return null;
    ac = new AudioContext();
    const master = ac.createGain();
    master.gain.value = 0.8; // chừa khoảng cho lúc nhiều tiếng chồng nhau
    master.connect(ac.destination);
    [out, synth, wind] = [ac.createGain(), ac.createGain(), ac.createGain()];
    out.connect(master);
    wind.connect(master);
    synth.gain.value = 0.6;
    synth.connect(out);
    applyVolume();
    void load(ac);
  }
  if (ac.state === "suspended") void ac.resume().catch(() => {});
  return ac;
}

async function load(a: AudioContext): Promise<void> {
  await Promise.all(files.map(async (path) => {
    try {
      const res = await fetch(import.meta.env.BASE_URL + path.slice("/public/".length));
      if (res.ok) clips.set(path.slice(path.lastIndexOf("/") + 1, -4), await a.decodeAudioData(await res.arrayBuffer()));
    } catch {} // file hỏng thì vẫn còn tiếng tổng hợp
  }));
  startStorm();
}

/** Phát file nếu có. rate là tốc độ kèm cao độ. Trả false để nơi gọi dùng tiếng tổng hợp. */
function play(name: Clip, rate = 1): boolean {
  const a = ready();
  const buffer = clips.get(name);
  if (!a || !buffer) return false;
  const src = a.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  const g = a.createGain();
  g.gain.value = LEVEL[name] ?? 1;
  src.connect(g).connect(out);
  src.start();
  return true;
}
const vary = () => 0.95 + Math.random() * 0.1;

function startStorm(): void {
  const buffer = clips.get("ambient-storm");
  if (!ac || !buffer || !storm || stormOn) return;
  stormOn = true;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const g = ac.createGain();
  g.gain.setValueAtTime(0, ac.currentTime);
  g.gain.linearRampToValueAtTime(1, ac.currentTime + 2);
  src.connect(g).connect(wind);
  src.start();
}
document.addEventListener("visibilitychange", () => {
  if (ac) void (document.hidden ? ac.suspend() : ac.resume()).catch(() => {});
});

function envelope(a: AudioContext, at: number, len: number, vol: number): GainNode {
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  g.connect(synth);
  return g;
}

function tone(type: OscillatorType, from: number, to: number, len: number, vol: number, delay = 0): void {
  const a = ready();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + len);
  o.connect(envelope(a, t, len, vol));
  o.start(t);
  o.stop(t + len);
}

function noise(from: number, to: number, len: number, vol: number, delay = 0): void {
  const a = ready();
  if (!a) return;
  const t = a.currentTime + delay;
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * len), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = 0.9;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + len);
  src.connect(f).connect(envelope(a, t, len, vol));
  src.start(t);
}

export const sfx = {
  /** Bão nền, gọi nhiều lần vẫn chỉ chạy một vòng lặp. */
  storm: () => ((storm = true), ready(), startStorm()),
  pick: () => void (play("pickup", vary()) || (tone("triangle", 420, 880, 0.09, 0.4), noise(2500, 4000, 0.05, 0.15))),
  full: () => tone("square", 170, 110, 0.14, 0.12),
  store: () => void (play("drop", vary()) || (tone("sine", 190, 60, 0.18, 0.8), noise(500, 180, 0.12, 0.5), tone("triangle", 660, 660, 0.12, 0.25, 0.08), tone("triangle", 990, 990, 0.2, 0.25, 0.16))),
  tick: (high: boolean) => void (play("tick", high ? 1 : 0.9) || (tone("square", high ? 1900 : 1300, high ? 1500 : 1000, 0.035, 0.16), noise(4200, 3000, 0.02, 0.25))),
  /** Còi hú hai vòng rồi chốt một tiếng trầm. */
  timeUp: () => {
    if (play("alarm")) return;
    for (const d of [0, 0.5]) tone("sawtooth", 520, 1040, 0.25, 0.3, d), tone("sawtooth", 1040, 520, 0.25, 0.3, d + 0.25);
    tone("sine", 140, 45, 0.5, 0.9, 1);
  },
  heart: () => void (play("heart") || (tone("sine", 78, 42, 0.13, 0.9), tone("sine", 66, 38, 0.16, 0.7, 0.19))),
  powerOn: () => void (play("power-on") || (tone("sawtooth", 100, 104, 0.22, 0.14), noise(5200, 3000, 0.06, 0.25))),
  powerOff: () => void (play("power-off") || noise(2600, 500, 0.07, 0.3)),
  /** Cầu dao sập: tiếng BỤP rồi điện tụt dần. */
  blackout: () => void (play("power-out") || (tone("sine", 150, 34, 0.5, 1), noise(900, 120, 0.22, 0.8), tone("sawtooth", 210, 28, 0.9, 0.16, 0.04))),
  page: () => void (play("page-flip", vary()) || (noise(900, 4200, 0.2, 0.4), noise(3200, 700, 0.18, 0.3, 0.16))),
};
