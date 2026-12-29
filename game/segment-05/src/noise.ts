import * as T from 'three';

// Seamless multi-octave noise. Pack two gradients and two independent fields
// into one mipmapped lookup for the moving water and the steep island slopes.
export function coastalNoise() {
  const size = 256,
    samples = size * size;
  let seed = 40277;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  function field() {
    const values = new Float32Array(samples);
    for (let cells = 4, gain = 0.485; cells <= 128; cells *= 2, gain *= 0.569) {
      const lattice = Float32Array.from({ length: cells * cells }, random);
      const read = (x, y) => lattice[(y % cells) * cells + (x % cells)];
      for (let i = 0; i < samples; i++) {
        const x = ((i % size) * cells) / size,
          y = ((i >> 8) * cells) / size;
        const a = Math.floor(x),
          b = Math.floor(y);
        const u = (x - a) ** 2 * (3 - 2 * (x - a)),
          v = (y - b) ** 2 * (3 - 2 * (y - b));
        values[i] +=
          gain *
          ((read(a, b) * (1 - u) + read(a + 1, b) * u) * (1 - v) +
            (read(a, b + 1) * (1 - u) + read(a + 1, b + 1) * u) * v);
      }
    }
    return values;
  }
  const p = field(),
    q = field(),
    data = new Uint8Array(4 * samples);
  const byte = (x) => Math.min(255, Math.max(0, x * 255));
  for (let i = 0; i < samples; i++) {
    const x = i % size,
      y = i - x;
    data[i * 4] = byte(0.5 + 6.4 * (p[y + ((x + 1) % size)] - p[y + ((x + size - 1) % size)]));
    data[i * 4 + 1] = byte(0.5 + 6.4 * (p[(i + size) % samples] - p[(i + samples - size) % samples]));
    data[i * 4 + 2] = byte(p[i]);
    data[i * 4 + 3] = byte(q[i]);
  }
  const map = new T.DataTexture(data, size, size, T.RGBAFormat);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipMapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}
