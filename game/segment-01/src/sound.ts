import { bindWeatherSound } from '../../shared/weather-sound.ts';
import { speedFraction } from '../../shared/motion.ts';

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

async function decode(ctx, data) {
  const raw = atob(data.split(',')[1]);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return ctx.decodeAudioData(bytes.buffer);
}

export async function forestBed(ctx, destination, data) {
  const bed = ctx.createBufferSource();
  bed.buffer = await decode(ctx, data);
  bed.loop = true;
  const fade = ctx.createGain();
  fade.gain.value = 0;
  fade.gain.setTargetAtTime(1, ctx.currentTime, 0.25);
  bed.connect(fade).connect(destination);
  bed.start();
}

const mix = { engine: 0.448, birds: 0.45 };

export function audioSystem() {
  const { birds } = window.gameAudio;
  delete window.gameAudio;
  let ctx,
    bus,
    setMotor,
    enabled = true;

  function sync() {
    if (!ctx) return;
    const audible = enabled && !document.hidden;
    bus.gain.setTargetAtTime(audible ? 1 : 0, ctx.currentTime, 0.033);
  }
  function channel(level) {
    const gain = ctx.createGain();
    gain.gain.value = level;
    gain.connect(bus);
    return gain;
  }
  function unlock() {
    if (!enabled || !window.AudioContext) return;
    if (!ctx) {
      ctx = new AudioContext();
      bus = ctx.createGain();
      bus.connect(ctx.destination);
      bindWeatherSound(ctx, bus);
      setMotor = motor(ctx, channel(mix.engine));
      setMotor(0, false, true);
      forestBed(ctx, channel(mix.birds), birds).catch((error) => console.warn(error));
      sync();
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
  return (ride, pedal) => setMotor?.(ride.speed, pedal, true);
}
