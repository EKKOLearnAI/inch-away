import {
  V,
  D,
  Y,
  at,
  ink,
  tone,
  c,
  blade,
  arc,
  wave,
  cos,
  sin,
  PI,
  abs,
  max,
  min,
  tau,
  sqrt,
} from './geometry.js'

// The underside, skirt and wart placements follow the same warped cap profile.
function amanita(k, base, H, R, age) {
  const { r, detail } = k,
    cream = k.layer('silk'),
    skin = k.layer('cap')
  const a = r(0, tau),
    lean = H * r(0.05, 0.2),
    phase = r(0, tau)
  const pole = (t) => at(base, a, lean * (0.72 * t + 0.32 * sin(t * 3.41)), t * H - 0.027)
  const summit = pole(1),
    stoop = r(-0.16, 0.15)
  const lift = R * (1.24 - 0.76 * age)
  const rim = (t, b) =>
    1 + t * (0.042 * sin(3 * b + phase) + 0.022 * cos(6 * b + 2) + 0.013 * cos(b * 9 + phase))
  const warp = (t, b) =>
    t * R * (0.031 * sin(5 * b + phase) + 0.017 * sin(8 * b + 1) + 0.011 * sin(13 * b) + stoop * cos(b + 0.4))
  const color = k.road && k.variant === 2 ? 0xf49425 : ink(0xc31805, 0xe63005, r())
  const hat = (f, b) => {
    const t = sin(PI * 0.5 * f)
    return at(
      summit,
      b,
      R * rim(t, b) * t,
      warp(t, b) + lift * cos(PI * 0.5 * f) * (1 - 0.62 * age * t ** 2) + 0.046 * R,
    )
  }
  cream.stem(
    arc(32, pole),
    (t) => H * (0.075 + 0.039 * (1 - t) + 0.066 * Math.exp(-(((t - 0.13) * 9) ** 2)) + 0.033 * t ** 8),
    0,
    0xa58352,
    detail ? 36 : 14,
    0xffeac7,
    0.077,
  )
  cream.grid(
    12,
    detail ? 72 : 28,
    (t, u) => {
      const b = tau * u,
        h = 0.815 - 0.169 * t + 0.02 * sin(6 * b) * t
      const width = H * (0.071 + 0.106 * t * t) * (0.99 + 0.068 * sin(b * 13.0) + 0.033 * sin(b * 23))
      cream.point(at(pole(h), b, width), tone(ink(0xe7ba80, 0xfff5de, t), 0.92 + 0.115 * sin(24 * b)), u, t)
    },
    true,
  )
  skin.grid(
    detail ? 44 : 18,
    detail ? 120 : 55,
    (t, u) => {
      const b = u * tau
      const shade = ink(k.road && k.variant === 2 ? 0xc85209 : 0x9c0804, color, min(1, t * 1.64))
      const edge = ink(shade, 0xfc9016, t ** 5 * 0.91)
      skin.point(
        hat(t, b),
        tone(edge, 0.95 + 0.061 * cos(71 * b) * t ** 8 + 0.051 * sin(19 * t + 4 * b)),
        u,
        t,
      )
    },
    true,
  )
  const under = (t, b) => at(summit, b, t * R * rim(t, b), warp(t, b) + R * (0.046 * t - 0.066 * wave(t)))
  cream.grid(
    k.road ? 5 : 13,
    detail ? 120 : 55,
    (t, u) => cream.point(under(t, tau * u), ink(0xbc7a50, 0xffedba, t ** 1.6), u, t),
    true,
  )
  if (detail) {
    const n = 104
    for (let i = 0; i < n; i++) {
      const start = [0.135, 0.54, 0.218, 0.39][i % 4]
      const b = (tau * (i + r(-0.14, 0.14))) / n
      cream.grid(12, 4, (t, u) => {
        const h = start + (1 - start) * t,
          f = abs(u * 2 - 1)
        const p = under(h, b + (u - 0.5) * (0.036 + 0.008 * sin(t * 5)))
        p.y -= R * (0.016 + 0.078 * wave(h) ** 0.75) * (0.99 - f * f * 1.14) * (1 - t ** 12)
        cream.point(p, ink(0xb87b50, 0xffefd4, (1 - f * f) * 0.69 + 0.31 * t), u, t)
      })
    }
  }
  const count = detail ? 86 : k.road ? 43 : 66
  for (let i = 0; i < count; i++) {
    const f = 0.92 * (1 - (Math.acos((i + r(0.1, 0.85)) / count) * 2) / PI),
      b = i * 2.4
    const p = hat(f, b),
      axis = V()
        .crossVectors(hat(f, b + 0.005).sub(p), hat(f + 0.003, b).sub(p))
        .normalize()
    const q = r(0.022, 0.067) * R * (1 - 0.23 * f)
    cream.oval(p, q * 1.19, q * 0.51, q, 0xffdbab, axis, detail ? 13 : 8, 0xfff8db)
    if (i % 3 === 0)
      cream.oval(hat(f + 0.042, b + 0.077), q * 0.52, q * 0.31, q * 0.42, 0xf7cc80, axis, 6, 0xffffff)
  }
}
export function mushrooms(k) {
  // Each roadside stem has its own placement, age and collision cylinder.
  if (k.road) return amanita(k, V(), 1, 0.53, [0.8, 0.95, 0.54][k.variant])
  amanita(k, V(-0.126, 0, -0.085), k.r(0.83, 0.95), k.r(0.47, 0.55), k.r(0.67, 1))
  amanita(k, V(0.321, 0, 0.124), k.r(0.348, 0.422), k.r(0.231, 0.28), k.r(0.31, 0.57))
  amanita(k, V(-0.243, 0, 0.337), 0.192, 0.155, 0.09)
}

// Surface samples carry the moss to the rock instead of intersecting a green sphere.
export function rock(k) {
  const { r, detail } = k,
    stone = k.layer('stone'),
    m = k.layer('velvet')
  const phase = r(0, tau)
  const point = (a, b) => {
    const warp =
      0.061 * cos(4 * a + phase + 2 * b) + 0.036 * sin(a * 7 - b * 5 + 1) + 0.024 * cos(11 * a - 2 * b)
    const y = sin(b),
      rr = cos(b),
      f = 1 + warp * rr + 0.044 * sin(7 * b + phase)
    return V(
      0.56 * rr * f * cos(a) - 0.113 * y,
      0.093 + (y >= 0 ? 0.407 : 0.176) * y * f + 0.043 * rr * sin(a + phase),
      0.412 * rr * f * sin(a),
    )
  }
  stone.grid(
    k.road ? 12 : 48,
    k.road ? 21 : 88,
    (t, u) => {
      const p = point(tau * u, (t - 0.5) * PI)
      stone.point(p, tone(0xc5bb9a, 0.68 + 0.48 * t), u * 1.94, t)
    },
    true,
  )
  for (let j = 0; j < (detail ? 2600 : k.road ? 182 : 780); j++) {
    const a = r(0, tau),
      b = r(0.01, 1.551),
      p = point(a, b)
    const patch = sin(18 * p.x + p.z * 5) + cos(17 * p.z - p.x * 7) + sin(44 * p.x + 13 * p.z) * 0.57
    if (b + patch * 0.23 < 0.81 || r() > cos(b) + 0.25) continue
    const normal = point(a, b + 0.008)
      .sub(p)
      .cross(point(a + 0.008, b).sub(p))
      .normalize()
    const w = (detail ? 0.023 : k.road ? 0.063 : 0.036) * r(0.41, 1.31)
    const lime = ink(0x435311, 0x91a92a, 0.22 + 0.21 * patch + r(-0.17, 0.24))
    const mossBase = ink(0x1d2c0c, 0x3e4f14, r(0.12, 0.6))
    m.oval(p, w * 1.21, 0.58 * w, w, mossBase, normal, detail ? 8 : 5, lime)
    if (detail) {
      const side = normal
        .clone()
        .cross(V(1, 0, 0.02))
        .normalize()
      const perp = normal.clone().cross(side)
      for (let i = 0; i < 23; i++) {
        const angle = i * 2.4,
          rr = 0.92 * sqrt((i + 0.5) / 23),
          x = cos(angle) * rr,
          z = sin(angle) * rr
        const stem = p
          .clone()
          .addScaledVector(side, x * w)
          .addScaledVector(perp, z * w)
        const top = stem
          .clone()
          .addScaledVector(normal, w * r(0.58, 1.03) * (1 - 0.33 * rr * rr))
          .addScaledVector(side, x * w * 0.16)
          .addScaledVector(perp, z * w * 0.14)
        const l = stem.clone().lerp(top, 0.63),
          u = w * r(0.06, 0.135)
        const tipIndex = m.p.length / 3
        for (const sign of [-1, 1])
          m.point(
            l
              .clone()
              .addScaledVector(side, sign * u)
              .addScaledVector(perp, 0.5 * sign * u * sin(angle)),
            mossBase,
          )
        m.point(top, tone(lime, 1.29))
        m.i.push(tipIndex, tipIndex + 1, tipIndex + 2)
      }
    }
    if (r() < 0.038) {
      const tip = p
        .clone()
        .addScaledVector(normal, 0.028)
        .add(D(a, r(0.009, 0.049), r(0.047, 0.119)))
      m.stem([p, tip], 0.0023, 0.0013, 0x55401a, 4, 0xb9520b)
      m.oval(tip, 0.005, 0.013, 0.006, 0x87421a, D(a, 0.8, 0.52), 7, 0xf3b347)
    }
  }
}

// Loose litter, a few wind-blown curled leaves and contrasting patches of cushion moss.
export function floorCover(k, rad, road = false) {
  const { r } = k,
    litter = k.layer('stem'),
    grit = k.layer('moss'),
    pads = k.layer('velvet'),
    m = k.layer('leaf')
  const samples = road ? 6800 : 1460
  for (let i = 0; i < samples; i++) {
    const a = r(0, tau),
      t = sqrt(r()) * 0.986,
      x = rad * t * 0.936 * cos(a),
      z = rad * t * 0.936 * sin(a)
    const bare =
      road &&
      (rad > 5 ? abs(z - 2.36 + 0.74 * sin(x * 0.68)) < 1.92 : abs(z - 0.19 * sin(x * 1.5) - 0.34) < 1.02)
    const patch = 0.49 * cos(x * 11 - z * 4) + 0.48 * sin(z * 8) + 0.4 * cos(z * 23 - x * 13)
    const sand = bare || patch < -0.34
    const w = r(0.011, 0.055) * (road ? (rad > 5 ? 3.28 : 1.04) : rad * 0.92)
    const g = V(x, -0.004, z)
    if (sand) {
      if (r() < (bare ? 0.19 : 0.32)) {
        const color = ink(0x382516, 0x8b714e, r())
        grit.oval(g, w, 0.57 * w, 0.72 * w, tone(color, 0.6), D(a, 0.32, 1), 6, color)
      }
      continue
    }
    const hue = ink(0x253a0b, 0x93a339, r(0.08, 0.58) + patch * 0.19)
    pads.oval(g, 1.33 * w, w * 0.49, w * 1.03, 0x1a2706, Y, road ? 5 : 7, hue)
    for (let j = 0; j < (road ? 3 : 7); j++) {
      const b = j * 2.4 + a,
        h = r(0.68, 2.24) * w
      const start = at(g, b, r(0.12, 0.73) * w)
      blade(
        m,
        road ? 2 : 3,
        2,
        b,
        (u) => [at(start, b, w * 0.46 * u ** 2, h * u), 0.14 * w * (1 - u * 0.99)],
        (u, f) => tone(hue, (0.14 + 1.63 * u) * (f === 0 ? 1.25 : 0.93)),
      )
    }
  }
  for (let j = 0; j < (road ? 112 : 14); j++) {
    const p = D(r(0, tau), rad * r(0.3, 0.78), 0.012)
    const l = r(0.086, 0.167) * (road ? (rad > 5 ? 2.46 : 1.22) : rad),
      a = r(0, tau),
      hue = ink(0x9d4009, 0xf5ae29, r())
    const path = (t) => at(p, a, l * t, 0.012 * wave(t) + 0.004 * t)
    blade(
      litter,
      10,
      4,
      a,
      (t, j) => [path(t), wave(t) ** 0.78 * l * (j % 2 ? 0.18 : 0.21), t * 0.36],
      (t, f) => tone(hue, f === 0 ? 1.24 : 0.83 + 0.11 * cos(18 * t)),
      0.41,
    )
  }
}
