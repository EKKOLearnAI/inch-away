import { V, Y, tone, ink, rng, sin, cos, tau, max, min, abs } from './geometry.ts'

// Follow the cambium around a snapped branch. The cambium is recessed from
// the jagged outer shell, so the section still reads at a grazing angle.
export function fracture(k, line, r) {
  const g = k.layer('wound'),
    rad = line.radius(1)
  const axis = line(1).sub(line(0.93)).normalize()
  const x = V()
    .crossVectors(axis, abs(axis.y) > 0.89 ? V(1) : Y)
    .normalize()
  const z = V().crossVectors(axis, x)
  const center = line(1),
    phase = r(0, tau)
  const sides = k.detail ? 40 : 18
  const chips = Array.from({ length: sides }, () => r() ** 4)
  const rings = k.detail ? 24 : 10
  g.grid(
    rings,
    sides,
    (t, u, j, i) => {
      const a = u * tau
      const edge = t ** 11
      const chip = chips[i % sides]
      const width = rad * t * (1 + 0.068 * sin(4 * a + phase) + 0.058 * sin(7 * a) + 0.058 * chip)
      const height = rad * (0.076 + 0.033 * sin(9 * a + phase) * t + edge * (0.18 + 0.76 * chip))
      const p = center
        .clone()
        .addScaledVector(x, width * cos(a))
        .addScaledVector(z, width * sin(a))
        .addScaledVector(axis, height)
      const growth = 0.36 + 0.24 * sin(t * 42 + 1.09 * sin(3 * a) * t) + 0.12 * cos(a * 4 + phase)
      const color = t > 0.85 ? ink(0x623c23, 0x352114, edge) : ink(0x512b17, 0xcf9158, growth)
      g.point(p, tone(color, chip > 0.54 && t > 0.23 ? 0.34 : 1), u, t)
    },
    true,
  )
  const outside = k.layer(k.id === 'birch' ? 'paper' : 'bark')
  outside.grid(
    3,
    sides,
    (t, u, j, i) => {
      const a = tau * u,
        chip = chips[i % sides]
      const radius = rad * (1 + 0.068 * sin(4 * a + phase) + 0.058 * sin(7 * a) + 0.058 * chip + 0.19 * t)
      const height = rad * ((0.256 + 0.033 * sin(9 * a + phase) + 0.76 * chip) * (1 - t) - 0.86 * t)
      outside.point(
        center
          .clone()
          .addScaledVector(x, radius * cos(a))
          .addScaledVector(z, radius * sin(a))
          .addScaledVector(axis, height),
        ink(0xe5c499, 0x8d795c, chip),
        u,
        t,
      )
    },
    true,
  )
}

// Sample the actual fused root surface, not an idealised cylinder.
// Correlated patches favour sheltered, damp, upward-facing crevices.
export function barkDetails(k, s, offset, trunk, base, white, soil) {
  const g = k.growth,
    q = rng(k.seed ^ 391103),
    pads = k.layer('velvet')
  if (!white) s.cover = new Float32Array(s.p.length / 3)
  const normals = new Float32Array(s.p.length)
  const a = V(),
    b = V(),
    c = V(),
    normal = V()
  for (let i = 0; i < s.i.length; i += 3) {
    if (s.i[i] < offset) continue
    a.fromArray(s.p, 3 * s.i[i])
    b.fromArray(s.p, 3 * s.i[i + 1]).sub(a)
    c.fromArray(s.p, 3 * s.i[i + 2]).sub(a)
    normal.crossVectors(b, c)
    for (let j = 0; j < 3; j++) {
      const n = s.i[i + j] * 3
      normals[n] += normal.x
      normals[n + 1] += normal.y
      normals[n + 2] += normal.z
    }
  }
  const height = trunk(1).y,
    range = (0.31 + base * 2) * (0.54 + g.wet) * (g.young ? 0.62 : g.old ? 1.29 : 1)
  const limit = k.detail ? 620 : 117
  const patches = []
  for (let j = offset * 3; j < s.p.length; j += 3) {
    const p = a.fromArray(s.p, j)
    const h = p.y - soil(p.x, p.z)
    if (h < 0.004 || h > range) continue
    normal.fromArray(normals, j).normalize()
    const outward = b.copy(p).sub(trunk(max(0, min(1, p.y / height))))
    if (normal.dot(outward) < 0) normal.negate()
    if (normal.y < -0.15) continue
    const cool = 0.5 - 0.5 * normal.dot(g.sun)
    const patch =
      0.23 * cos(7 * p.x + 5 * p.z - 4 * p.y) +
      0.18 * sin(15 * p.z + 9 * p.y) +
      0.15 * sin(21 * p.x - 13 * p.z + 15 * p.y)
    const strength =
      0.54 * g.wet +
      0.21 * normal.y +
      0.26 * cool +
      patch -
      (0.57 * h) / range -
      (white ? 0.19 : 0) -
      (g.young ? 0.23 : 0)
    if (strength < 0.21) continue
    if (!white) s.cover[j / 3] = min(1, strength)
    const w = min(0.89, (strength - 0.21) * 1.47)
    const hue = ink(0x4f6022, 0xabb642, q())
    s.rgb[j] += w * (hue.r - s.rgb[j])
    s.rgb[j + 1] += w * (hue.g * 1.58 - s.rgb[j + 1])
    s.rgb[j + 2] += w * (hue.b - s.rgb[j + 2])
    if (!normal.lengthSq() || strength < 0.62 || q() > w * 0.57) continue
    patches.push({ p: p.clone(), normal: normal.clone(), hue, strength })
  }
  // Stratify pads across the whole surface instead of exhausting the budget on one root.
  const stride = Math.max(1, patches.length / limit)
  for (let i = 0; i < patches.length; i += stride) {
    const { p, normal, hue, strength } = patches[Math.floor(i)]
    const size = q(0.007, 0.022) * (g.old ? 1.17 : 1)
    const point = p.clone().addScaledVector(normal, -0.082 * size)
    pads.oval(
      point,
      size,
      size * q(0.29, 0.5),
      size * q(0.78, 1.42),
      0x24300c,
      normal,
      k.detail ? 7 : 5,
      tone(hue, 0.53),
    )
    if (k.detail && strength > 0.76 && q() < 0.18) {
      const sprout = k.layer('moss')
      const top = point
        .clone()
        .addScaledVector(normal, size * 1.32)
        .addScaledVector(Y, 0.036)
      sprout.stem([point, top], 0.003, 0.0016, 0x768825, 3)
      sprout.oval(top, 0.005, 0.011, 0.005, 0xaa6417, normal, 5, 0xf5bb54)
    }
  }
}
