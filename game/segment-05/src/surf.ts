import { gate, exitZ, lane, smooth } from './route.ts';

// The shore on the left gets much closer past the shell arch. A separate
// bed of sound remains audible on the dunes and while the car is parked.
export function surfLevel(x: number, z: number, immersion = 0) {
  const s = -z;
  if (s < gate - 10 || z < exitZ - 1) return 0;
  const beach = smooth(2023, 2042, s) * (1 - smooth(2280, 2302, s));
  const near = smooth(2.7, -1.4, x - lane(z));
  return 0.62 + beach * (0.13 + 0.25 * near) + 0.13 * immersion;
}

// Each bank has its own loop length. At the join the end of a receding
// wave wraps around to the start of its buffer, with no gap in the wash.
function* breakers(ctx: BaseAudioContext, distant: boolean): Generator<void, AudioBuffer> {
  const rate = 22050;
  const intervals = distant ? [4.33, 3.05, 4.19] : [3.66, 4.61, 2.79, 4.82];
  const length = Math.round(intervals.reduce((a, b) => a + b) * rate);
  const buf = ctx.createBuffer(2, length, rate);
  let seed = distant ? 8137 : 12039;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  let start = 0;
  for (const gap of intervals) {
    const power = 0.68 + 0.36 * random();
    const duration = 4.6 + 1.4 * random();
    for (let channel = 0; channel < 2; channel++) {
      const data = buf.getChannelData(channel);
      const offset = Math.round(rate * (start + channel * (0.06 + 0.22 * random())));
      let bass = 0,
        sub = 0,
        mid = 0,
        treble = 0,
        churn = 0,
        spray = 0;
      for (let i = 0; i < duration * rate; i++) {
        if (i && (i & 8191) === 0) yield;
        const t = i / rate;
        // The low surge arrives first. A short breaking crest spreads
        // into a much longer hiss of bubbles and a softer backwash.
        const push = smooth(0, 0.87, t) * smooth(duration, 0.94, t);
        const crest = smooth(0.54, 0.93, t) * smooth(2.86, 1.06, t);
        const ebb = smooth(1.62, 2.73, t) * smooth(duration, 2.81, t);
        const white = 2 * random() - 1;
        bass += 0.057 * (white - bass);
        sub += 0.017 * (bass - sub);
        mid += 0.26 * (white - mid);
        treble += 0.69 * (white - treble);
        churn += 0.00063 * (random() - 0.5 - churn);
        spray += 0.009 * (random() - 0.5 - spray);
        const low = (bass - sub) * (push + 0.22 * ebb);
        const roar = (mid - bass) * (0.23 * push + 0.27 * crest + 0.13 * ebb);
        const foam = (treble - mid) * (0.124 * crest + 0.082 * ebb) * (1 + 9 * spray);
        data[(offset + i) % length] +=
          power * (1 + 15 * churn) * (distant ? 0.62 * low + 0.24 * roar : 0.73 * low + roar + foam);
      }
    }
    start += gap;
  }
  return buf;
}

export function shoreSound(ctx: AudioContext, bus: AudioNode) {
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(bus);
  // Prepare in short slices, including on a direct jump to the beach.
  // Use one start time for both loops even when preparation spans frames.
  function* prepare() {
    const far = yield* breakers(ctx, true);
    const near = yield* breakers(ctx, false);
    const start = ctx.currentTime;
    for (const buffer of [far, near]) {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(out);
      src.start(start, buffer === far ? 2.35 : 0.24);
    }
  }
  const work = prepare();
  function step() {
    if (ctx.state === 'closed') return;
    const until = performance.now() + 1.5;
    do {
      if (work.next().done) return;
    } while (performance.now() < until);
    setTimeout(step, 4);
  }
  setTimeout(step, 0);
  return (level: number, time = ctx.currentTime) => {
    out.gain.setTargetAtTime(0.48 * level, time, level ? 0.28 : 0.11);
  };
}
