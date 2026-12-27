// 落子與提子音效全部即時合成，不使用任何錄音或第三方素材。
let audio: AudioContext | undefined;
const context = () => (audio ??= new AudioContext());

// [頻率 Hz, 音量, 衰減秒數]
type Mode = [number, number, number];
const strike: Mode[] = [
  [3900, 0.22, 0.012],
  [3000, 0.15, 0.015],
  [6200, 0.11, 0.008],
  [2300, 0.11, 0.028],
  [1800, 0.05, 0.03],
];
const clink: Mode[] = [
  [3700, 0.16, 0.018],
  [5400, 0.11, 0.012],
  [2700, 0.07, 0.026],
];

function hit(ctx: AudioContext, at: number, modes: Mode[], volume = 1) {
  for (const [frequency, level, decay] of modes) {
    const o = ctx.createOscillator(),
      gain = ctx.createGain();
    o.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level * volume, at + 0.0005);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    o.connect(gain).connect(ctx.destination);
    o.start(at);
    o.stop(at + decay + 0.01);
  }
  // 撞擊瞬間的雜訊
  const length = Math.ceil(ctx.sampleRate * 0.006),
    buffer = ctx.createBuffer(1, length, ctx.sampleRate),
    data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++)
    data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
  const source = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    gain = ctx.createGain();
  source.buffer = buffer;
  filter.type = "highpass";
  filter.frequency.value = 2800;
  filter.Q.value = 0.7;
  gain.gain.value = 0.6 * volume;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(at);
}

/** 落子聲；有提子時，稍後再加一聲 (提一子) 或一串 (提多子) 棋子碰撞聲。 */
export function stoneSound(captured = 0) {
  const ctx = context(),
    start = ctx.currentTime + 0.01;
  hit(ctx, start, strike);
  if (!captured) return;
  const clinks =
    captured === 1
      ? [[0, 0.8]]
      : [
          [0, 0.8],
          [0.032, 0.4],
          [0.047, 0.45],
          [0.062, 0.35],
          [0.092, 0.55],
          [0.112, 0.3],
        ];
  for (const [offset, volume] of clinks)
    hit(ctx, start + 0.45 + offset, clink, volume);
}

/** 讀秒提示音 */
export function countdownBeep() {
  const ctx = context();
  const o = ctx.createOscillator(),
    gain = ctx.createGain();
  o.type = "triangle";
  o.frequency.value = 880;
  o.frequency.exponentialRampToValueAtTime(260, ctx.currentTime + 0.055);
  gain.gain.setValueAtTime(0.26, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
  o.connect(gain);
  gain.connect(ctx.destination);
  o.start();
  o.stop(ctx.currentTime + 0.09);
}
