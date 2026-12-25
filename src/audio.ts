// Ưu tiên file trong public/sfx/. Hiệu ứng thiếu file thì dùng tiếng tổng hợp bằng Web Audio, nhạc nền thiếu file thì im.
type Clip = "page-flip" | "pickup" | "drop" | "power-out" | "knock";
type Track = "bgm-scavenge" | "bgm-shelter";
// Vite liệt kê sẵn file đang có, nhờ vậy không gọi file thiếu và không sinh lỗi 404 trong console.
const shipped = Object.keys(import.meta.glob("/public/sfx/*.mp3"));
// Nhạc có bản quyền để nghe riêng khi chạy `npm run dev`: thư mục nằm ngoài git, bản build không dùng tới.
const own = import.meta.env.DEV ? Object.keys(import.meta.glob("/nhac-rieng/*.mp3")) : [];
const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1, -4);
const files = [...shipped.filter((f) => !own.some((o) => nameOf(o) === nameOf(f))), ...own];
const clips = new Map<string, AudioBuffer>();
const FADE = 1.2; // giây chuyển nhạc
let track: Track | null = null; // bản nhạc màn hiện tại cần
let paused = false;
let position = 0; // giây đã phát của track, để tạm dừng xong thì phát tiếp
let playing: { track: Track; src: AudioBufferSourceNode; gain: GainNode; since: number } | null = null;
let ac: AudioContext | null = null;
let out: GainNode; // file hiệu ứng, và tiếng tổng hợp đi qua synth
let synth: GainNode;
let bgm: GainNode;

export type Bus = "sfx" | "music";
export const volume: Record<Bus, number> = { sfx: 100, music: 100 }; // phần trăm
const LEVEL: Partial<Record<Clip | Track, number>> = {
  "page-flip": 0.44, pickup: 0.48, // mức chọn lúc nghe duyệt
};
if (own.length) Object.assign(LEVEL, { "bgm-scavenge": 0.42, "bgm-shelter": 0.25 }); // hai bản riêng to hơn bản CC0
let muted = false;
try {
  muted = localStorage.getItem("muted") === "1";
  for (const bus of ["sfx", "music"] as const) {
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
  bgm.gain.value = muted ? 0 : volume.music / 100;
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
    [out, synth, bgm] = [ac.createGain(), ac.createGain(), ac.createGain()];
    out.connect(master);
    bgm.connect(master);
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
      const res = await fetch(import.meta.env.BASE_URL + path.replace(/^\/(public\/)?/, ""));
      if (res.ok) clips.set(nameOf(path), await a.decodeAudioData(await res.arrayBuffer()));
    } catch {} // file hỏng thì coi như thiếu file
    syncMusic(); // nhạc nạp xong sau khi vào màn thì phát luôn
  }));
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

/** Đổi nhạc nền, null là tắt dần. */
export function music(next: Track | null): void {
  if (next !== track) position = 0;
  track = next;
  ready();
  syncMusic();
}
export function pauseMusic(on: boolean): void {
  paused = on;
  syncMusic();
}

/** Đưa bản đang phát về đúng track và paused. */
function syncMusic(): void {
  const want = paused ? null : track;
  if (!ac || (playing?.track ?? null) === want) return;
  const now = ac.currentTime;
  const fade = paused || position ? 0.15 : FADE;
  if (playing) {
    const { src, gain, since } = playing;
    if (playing.track === track) position = (position + now - since) % src.buffer!.duration;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, fade / 4);
    src.stop(now + fade * 1.5);
    playing = null;
  }
  const buffer = want && clips.get(want);
  if (!want || !buffer) return;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(LEVEL[want] ?? 1, now + fade);
  src.connect(gain).connect(bgm);
  src.start(now, position);
  playing = { track: want, src, gain, since: now };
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
  /** Gọi trong thao tác bấm đầu tiên để kịp nạp file. */
  load: () => void ready(),
  pick: () => void (play("pickup", vary()) || (tone("triangle", 420, 880, 0.09, 0.4), noise(2500, 4000, 0.05, 0.15))),
  full: () => tone("square", 170, 110, 0.14, 0.12),
  store: () => void (play("drop", vary()) || (tone("sine", 190, 60, 0.18, 0.8), noise(500, 180, 0.12, 0.5), tone("triangle", 660, 660, 0.12, 0.25, 0.08), tone("triangle", 990, 990, 0.2, 0.25, 0.16))),
  /** Cầu dao sập: tiếng BỤP rồi điện tụt dần. */
  blackout: () => void (play("power-out") || (tone("sine", 150, 34, 0.5, 1), noise(900, 120, 0.22, 0.8), tone("sawtooth", 210, 28, 0.9, 0.16, 0.04))),
  /** Gõ cửa: cốc, cốc cốc. */
  knock: () => void (play("knock") || [0, 0.32, 0.5].forEach((at) => (tone("sine", 210, 120, 0.09, 0.8, at), noise(900, 300, 0.05, 0.4, at)))),
  page: () => void (play("page-flip", vary()) || (noise(900, 4200, 0.2, 0.4), noise(3200, 700, 0.18, 0.3, 0.16))),
};
