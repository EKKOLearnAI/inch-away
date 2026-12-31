import { shoreSound, surfLevel } from '../../segment-05/src/surf.ts';
import { bindWeatherSound } from '../../shared/weather-sound.ts';
import { birdLevel, openness, waterfallLevel } from './route.ts';
import { colS } from '../../segment-03/src/route.ts';
import { speedFraction } from '../../shared/motion.ts';
import type { Footfall } from '../../journey/walking.ts';

// Four irregularly spaced exhaust pulses in two revolutions, with a quieter layer of intake noise.
export function motor(ctx, destination) {
  const output = ctx.createGain(),
    tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 400;
  tone.Q.value = 0.31;
  output.gain.value = 0;
  tone.connect(output).connect(destination);
  const engine = ctx.createOscillator();
  const real = new Float32Array(65),
    imag = new Float32Array(65);
  for (let i = 2; i < real.length; i++) {
    const roll = Math.exp(-i * 0.046) * (i === 8 ? 1.13 : i === 4 ? 0.94 : 1);
    for (const [offset, weight] of [
      [0, 0.95],
      [0.248, 0.69],
      [0.496, 1],
      [0.752, 0.77],
    ]) {
      const phase = i * offset * Math.PI * 2 + 0.14 * Math.sqrt(i);
      real[i] += weight * roll * Math.cos(phase);
      imag[i] += weight * roll * Math.sin(phase);
    }
  }
  engine.setPeriodicWave(ctx.createPeriodicWave(real, imag));
  engine.frequency.value = 7.35;
  engine.connect(tone);
  const wobble = ctx.createOscillator(),
    variation = ctx.createGain();
  wobble.frequency.value = 3.8;
  variation.gain.value = 0.109;
  wobble.connect(variation).connect(engine.frequency);
  const air = ctx.createBufferSource(),
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const signal = noise.getChannelData(0);
  for (let i = 0; i < signal.length; i++) signal[i] = (Math.random() - 0.5) * 0.8;
  air.buffer = noise;
  air.loop = true;
  air.connect(tone);
  air.start();
  wobble.start();
  engine.start();
  return (speed, pedal, driving, time = ctx.currentTime) => {
    const v = speedFraction(speed);
    const revs = 7.16 + v * 14.9 + (pedal ? 6.1 : 0);
    const volume = driving ? 0.036 + 0.069 * v + (pedal ? 0.143 : 0) : 0;
    engine.frequency.setTargetAtTime(revs, time, pedal ? 0.105 : 0.23);
    tone.frequency.setTargetAtTime(185 + v * 372 + (pedal ? 296 : 0), time, 0.09);
    output.gain.setTargetAtTime(volume, time, pedal ? 0.066 : 0.135);
  };
}

// Procedural alpine highland wind synthesizer that rises smoothly above the treeline.
export function mountainWind(ctx, destination) {
  const len = ctx.sampleRate * 4;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  // Pink-ish noise for airy highland wind without harsh hiss
  let b0 = 0,
    b1 = 0,
    b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + w * 0.029;
    b1 = 0.985 * b1 + w * 0.032;
    b2 = 0.95 * b2 + w * 0.048;
    d[i] = (b0 + b1 + b2 + w * 0.015) * 0.42;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 320;
  filter.Q.value = 0.85;

  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.value = 0.14;
  lfoGain.gain.value = 140;
  lfo.connect(lfoGain).connect(filter.frequency);

  const out = ctx.createGain();
  out.gain.value = 0;
  src.connect(filter).connect(out).connect(destination);
  src.start();
  lfo.start();
  // The first sound of the falls reaches the bend before the opening in
  // the trees. The same noise source feeds a low rumble and a softer hiss.
  const water = ctx.createGain();
  water.gain.value = 0;
  water.connect(destination);
  for (const [hz, level] of [
    [185, 0.68],
    [1610, 0.31],
  ]) {
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = hz;
    band.Q.value = 0.52;
    const wet = ctx.createGain();
    wet.gain.value = level;
    src.connect(band).connect(wet).connect(water);
  }
  const spray = ctx.createGain(),
    hiss = ctx.createBiquadFilter();
  spray.gain.value = 0;
  hiss.type = 'bandpass';
  hiss.frequency.value = 2300;
  hiss.Q.value = 0.58;
  src.connect(hiss).connect(spray).connect(destination);
  return (level, now = ctx.currentTime, waterfall = 0, splashing = 0) => {
    spray.gain.setTargetAtTime(splashing * 0.82, now, 0.085);
    out.gain.setTargetAtTime(level * 0.65 * (1 - 0.68 * waterfall), now, 0.35);
    water.gain.setTargetAtTime(waterfall * 0.82, now, 0.46);
  };
}

async function decode(ctx, data) {
  const raw = atob(data.split(',')[1]);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return ctx.decodeAudioData(bytes.buffer);
}

const mix = { engine: 0.448, birds: 0.45, wind: 0.34 };

// Reuse a short noise buffer per surface, with a low heel impact and a
// lighter scrape. Play only at actual contact, through the existing mute bus.
function footsteps(ctx: AudioContext, bus: AudioNode) {
  const buffers = new Map<Footfall['ground'], AudioBuffer>();
  function build(ground: Footfall['ground']) {
    const water = ground === 'water', snow = ground === 'snow';
    const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.24), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    const rate = water ? 2200 : snow ? 3400 : ground === 'sand' ? 1450 : 840;
    const alpha = 1 - Math.exp(-2 * Math.PI * rate / ctx.sampleRate);
    let low = 0, grain = 0, grit = 1;
    for (let i = 0; i < data.length; i++) {
      const t = i / ctx.sampleRate, noise = Math.random() * 2 - 1;
      low += (noise - low) * 0.028;
      grain += (noise - grain) * alpha;
      if (!(i % 117)) grit = 0.28 + Math.random() * 0.72;
      const hit = low * 2.9 * Math.exp(-42 * t);
      const tail = (grain - low) * grit * Math.exp(-(water ? 17 : snow ? 21 : 29) * t);
      const flick = water ? Math.exp(-Math.abs(t - 0.063) * 37) * grain * 0.38 : 0;
      data[i] = (hit + tail + flick) * Math.min(1, t * 460) * (1 - t / 0.24);
    }
    return buffer;
  }
  return (step: Footfall) => {
    if (!buffers.has(step.ground)) buffers.set(step.ground, build(step.ground));
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffers.get(step.ground);
    source.playbackRate.value = 0.92 + Math.random() * 0.14 + step.side * 0.033;
    gain.gain.value = (0.08 + 0.11 * step.speed) * (step.ground === 'water' ? 1.25 : 1);
    source.connect(gain).connect(bus);
    source.start();
  };
}

export function audioSystem(car) {
  let ride = car;
  const { birds } = window.gameAudio;
  delete window.gameAudio;
  let ctx,
    bus,
    setMotor,
    footstep,
    setWind,
    setSurf,
    birdChannel,
    birdBuffer,
    birdSource,
    decoding = false,
    enabled = true;

  function sync() {
    if (!ctx) return;
    const audible = enabled && !document.hidden;
    bus.gain.setTargetAtTime(audible ? 1 : 0, ctx.currentTime, 0.033);
  }

  function updateBirds() {
    const level = birdLevel(-ride.z);
    const gain = birdChannel.gain;
    if (!level) {
      if (birdSource) {
        birdSource.stop();
        birdSource.disconnect();
        birdSource = null;
        gain.cancelScheduledValues(0);
        gain.value = 0;
      }
      return;
    }

    // Don't even decode the forest recording when starting at the station.
    // Check the current position again if the car moved during decoding.
    if (!birdBuffer) {
      if (!decoding) {
        decoding = true;
        decode(ctx, birds)
          .then((buffer) => {
            birdBuffer = buffer;
            updateBirds();
          })
          .catch((error) => console.warn(error));
      }
      return;
    }
    if (!birdSource) {
      birdSource = ctx.createBufferSource();
      birdSource.buffer = birdBuffer;
      birdSource.loop = true;
      birdSource.connect(birdChannel);
      birdSource.start();
    }
    gain.setTargetAtTime(level * mix.birds, ctx.currentTime, 0.15);
  }

  function update(pedal, walker = null) {
    ride = walker ?? car;
    if (!ctx) return;
    setMotor(car.speed, pedal, !walker);
    if (walker?.step && enabled && ctx.state === 'running') {
      footstep ??= footsteps(ctx, bus);
      footstep(walker.step);
    }
    updateBirds();
    const speed = speedFraction(ride.speed);
    const gust = Math.exp(-(((-ride.z - colS) / 27) ** 2));
    const coast = surfLevel(ride.x, ride.z, ride.immersion);
    // Start the two shore loops just before the final crossing.
    if (!setSurf && (coast || (__ENCHANTED__ && __COAST__ && -ride.z > 1796))) setSurf = shoreSound(ctx, bus);
    setSurf?.(coast);
    setWind(
      (coast ? 0.34 : 1) * openness(-ride.z) * (0.65 + 0.35 * speed + 0.23 * gust),
      ctx.currentTime,
      waterfallLevel(-ride.z),
      coast ? Math.sqrt(ride.immersion || 0) * speed : 0,
    );
  }

  function channel(level) {
    const gain = ctx.createGain();
    gain.gain.value = level;
    gain.connect(bus);
    return gain;
  }
  function unlock() {
    // 切到后台后才松手时，不能唤醒音频。
    if (__APP_SHELL__ && !window.inchAway.active) return;
    if (!enabled || !window.AudioContext) return;
    if (!ctx) {
      ctx = new AudioContext();
      bus = ctx.createGain();
      bus.connect(ctx.destination);
      bindWeatherSound(ctx, bus);
      setMotor = motor(ctx, channel(mix.engine));
      birdChannel = channel(0);
      setWind = mountainWind(ctx, channel(mix.wind));
      sync();
      update(false, ride === car ? null : ride);
    }
    if (ctx.state === 'suspended') ctx.resume();
  }
  for (const type of ['pointerdown', 'pointerup', 'click']) addEventListener(type, unlock, true);
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    if (e.code === 'KeyM') {
      enabled = !enabled;
      sync();
    }
    unlock();
  });
  addEventListener('visibilitychange', sync);
  if (__APP_SHELL__) {
    window.inchAway.onActivity((active) => {
      if (!ctx || ctx.state === 'closed') return;
      if (!active) {
        bus.gain.cancelScheduledValues(ctx.currentTime);
        bus.gain.setValueAtTime(0, ctx.currentTime);
        ctx.suspend().catch(() => {});
      } else {
        sync();
        // 如果系统阻止恢复，下次触摸仍可重新启用声音。
        if (enabled) ctx.resume().catch(() => {});
      }
    });
  }
  return update;
}
