// Filtered noise plus individual taps on the roof. Sources share the game's
// existing master volume. Synthesize the buffers only in wet weather.
export function weatherSound(ctx, bus) {
  const rate = 24000;
  let seed = 11121;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  function sample(seconds, thunder) {
    const count = Math.round(rate * seconds);
    const buffer = ctx.createBuffer(2, count, rate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      let low = 0,
        mid = 0,
        soft = 0;
      for (let i = 0; i < count; i++) {
        const t = i / rate;
        const w = random() * 2 - 1;
        low += 0.026 * (w - low);
        mid += 0.29 * (w - mid);
        soft += 0.045 * (low - soft);
        if (thunder) {
          const crack = Math.exp(-t * 10.8);
          const echoes = Math.exp(-Math.abs(t - 0.42) * 6) + 0.57 * Math.exp(-Math.abs(t - 1.23) * 4.5);
          const rumble = (low - soft * 0.9) * (0.84 + echoes) * Math.exp(-t * 0.66);
          data[i] =
            Math.tanh(
              (rumble * 2.65 + crack * (mid * 0.36 + w * 0.091) + echoes * mid * 0.064) *
                Math.min(1, t * 300),
            ) * Math.min(1, (seconds - t) * 5);
        } else {
          const gust =
            0.87 +
            0.07 * Math.sin((t * Math.PI * 4) / seconds) +
            0.06 * Math.cos((t * Math.PI * 10) / seconds);
          data[i] = gust * ((mid - low) * 0.18 + w * 0.029 + low * 0.21);
        }
      }
      if (!thunder) {
        for (let k = 0; k < seconds * 225; k++) {
          const start = Math.floor(random() * count),
            size = random();
          let tick = 0;
          for (let j = 0; j < 600; j++) {
            tick += (0.13 + size * 0.5) * (random() * 2 - 1 - tick);
            data[(start + j) % count] +=
              tick * (0.04 + size ** 4 * 0.28) * Math.exp(-j / (58 + size * 65)) * Math.min(1, j / 11);
          }
        }
      }
    }
    return buffer;
  }
  let rain, thunder;
  function shower(amount, time = ctx.currentTime) {
    if (!amount && !rain) return;
    if (!rain) {
      rain = ctx.createGain();
      rain.gain.value = 0;
      const src = ctx.createBufferSource();
      src.buffer = sample(6.41, false);
      src.loop = true;
      src.connect(rain).connect(bus);
      src.start(time);
    }
    rain.gain.setTargetAtTime(0.86 * amount, time, 0.32);
  }
  function roll(delay, time = ctx.currentTime) {
    thunder ??= sample(4.7, true);
    const src = ctx.createBufferSource(),
      gain = ctx.createGain();
    src.buffer = thunder;
    src.playbackRate.value = 0.9 + random() * 0.2;
    gain.gain.value = 0.59 - 0.15 * delay;
    src.connect(gain).connect(bus);
    src.start(time + delay);
  }
  return { shower, roll };
}
export function bindWeatherSound(ctx, bus) {
  const audio = weatherSound(ctx, bus);
  function update() {
    const settings = window.weather.settings;
    audio.shower(['rain', 'storm'].includes(settings.preset) ? settings.intensity / 100 : 0);
  }
  addEventListener('weatherchange', update);
  addEventListener('thunder', (e) => audio.roll(e.detail));
  update();
}
