import { V, D, Y, at, tone, ink, arc, wave, cos, sin, tau, PI, abs, max, min, rng } from './geometry.js'
import { treeForm } from './tree-form.js'

// Narrow, three-dimensional needle sprays. Every needle starts on the shoot, never on a billboard.
function spray(k, tree, line, hue, extent, n, flat) {
  const { leaves: q, detail } = tree,
    g = k.layer('needle')
  const count = detail ? n : Math.ceil(n * (k.road ? 0.19 : 0.46))
  const phase = q(0, tau)
  for (let i = 0; i < count; i++) {
    const u = 0.04 + (0.96 * i) / count
    const p = line(u),
      t = line(u + 0.01)
        .sub(p)
        .normalize()
    const side = V()
        .crossVectors(t, abs(t.y) > 0.91 ? V(1) : Y)
        .normalize(),
      up = V().crossVectors(side, t)
    const a = flat ? (i % 2) * PI + q(-0.84, 0.87) : phase + i * 2.399
    const len = extent * q(0.69, 1.17) * (0.76 + 0.37 * wave(u)) * (detail ? 1 : 1.08)
    const dir = side.multiplyScalar(cos(a)).addScaledVector(up, sin(a))
    const axis = V().crossVectors(dir, t).normalize()
    if (flat) axis.lerp(t, 0.72).normalize()
    const width = len * (detail ? (flat ? 0.097 : 0.049) : k.road ? 0.38 : 0.19)
    const out = p
      .clone()
      .addScaledVector(dir, len * 0.87)
      .addScaledVector(t, len * (0.32 + 0.47 * u))
      .addScaledVector(Y, len * 0.29)
    const mid = p
      .clone()
      .lerp(out, 0.47)
      .addScaledVector(dir, len * 0.072)
    const tint = ink(hue, flat ? 0x8dc4b8 : 0xb0c743, q(0.015, 0.21) + 0.095 * u)
    const b = g.p.length / 3
    g.point(p, tone(hue, 0.45), 0.5, 0)
    g.point(mid.clone().addScaledVector(axis, width), tone(tint, 0.88), 0, 0.47)
    g.point(out, tone(tint, 1.3), 0.5, 1)
    g.point(mid.clone().addScaledVector(axis, -width), tint, 1, 0.47)
    g.i.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
}
export function pine(k) {
  const { r, detail, growth: g } = k
  const height = r(4.9, 5.72) * [1, 0.89, 1.16][k.variant]
  const wind = [1, -1, 1][k.variant]
  const tilt = r(0.85, 1.55) * wind + g.lean
  const hook = r(0.36, 0.71) * wind
  const curve = (t) => V(tilt * t - hook * sin(7 * t) + 0.17 * sin(13 * t), height * t, 0.31 * sin(8 * t))
  const tree = treeForm(k, { base: 0.36, height, curve, foot: 1.67, tint: 0xf2af82 })
  const { stem, twig, trunk, leaves: q } = tree
  const spin = r(-0.51, 0.52),
    N = Math.floor(r(11, 15)) - (g.young ? 3 : 0)
  for (let i = 0; i < N; i++) {
    const f = i / (N - 1),
      pos = 0.25 + 0.74 * f + g.fork * (1 - f)
    const a = i * 2.399 + spin
    const sector = g.crown(a, pos)
    if (sector.blocked) continue
    const rr = rng(k.seed + 139 * i)
    const reach = rr(1.65, 2.78) * g.spread * (1 - 0.72 * f * f),
      lift = rr(0.23, 0.77) * g.mature
    const crook = rr(-0.32, 0.37)
    const bough = stem(
      trunk,
      pos,
      (t) =>
        D(a + 0.13 * sin(8 * t), reach * t, lift * t + crook * wave(t) + 0.11 * sin(9 * t)).addScaledVector(
          V(tilt * g.mature * 0.72),
          t * t,
        ),
      0.178 - 0.115 * f,
      0.016,
      18,
      true,
    )
    const color = tone(ink(0x102b24, 0x2e6336, 0.23 + 0.58 * f), (0.63 + 0.38 * sector.L) * g.shade)
    for (let m = 0; m < 8; m++) {
      const b = a + (m % 2 ? 1 : -1) * rr(0.52, 1.56)
      const len = rr(0.46, 1.05) * g.mature,
        rise = rr(0.13, 0.5) * g.mature
      const branch = stem(
        bough,
        0.28 + m * 0.097,
        (t) =>
          D(b + 0.21 * sin(5 * t), len * t, rise * t + 0.08 * sin(6 * t)).addScaledVector(
            V(tilt * 0.23 * g.mature),
            t,
          ),
        0.056 - 0.003 * m,
        0.009,
        10,
      )
      const tint = ink(color, 0x659447, rr(0.03, 0.44))
      for (let j = 0; j < 7; j++) {
        const angle = b + (j % 2 ? 1 : -1) * rr(0.61, 1.74)
        const extent = rr(0.19, 0.51) * g.mature,
          h = rr(0.12, 0.39) * g.mature
        const shoot = twig(
          branch,
          0.2 + 0.126 * j,
          (t) => D(angle, extent * t, h * t - 0.066 * wave(t)),
          5,
          0.013,
          0.003,
        )
        for (let u = -1; u <= 1; u += k.road ? 2 : 1) {
          const end = twig(
            shoot,
            u ? 0.57 + 0.09 * u : 0.92,
            (t) => D(angle + u, 0.143 * t, 0.18 * t),
            3,
            0.006,
            0.002,
          )
          spray(k, tree, end, tint, 0.144, detail ? 57 : 42, false)
        }
        if (detail && !g.young && q() < 0.034) cone(k, shoot(0), q)
      }
    }
  }
  tree.finish()
}
function cone(k, p, q) {
  const g = k.layer('fruit'),
    dir = D(q(0, tau), 0.33, -1).normalize()
  g.oval(p.clone().addScaledVector(dir, 0.083), 0.055, 0.097, 0.055, 0x4f2511, dir, 9, 0x906438)
  for (let i = 0; i < 32; i++) {
    const t = (i + 0.5) / 32,
      a = i * 2.4
    const node = at(p.clone().addScaledVector(dir, 0.173 * t), a, 0.047 * wave(t))
    g.oval(node, 0.026, 0.034, 0.022, 0x532d1b, dir.clone().add(D(a, 0.51)), 5, 0xc08147)
  }
}

// The snow cap follows a loaded branch. A rounded, scalloped cross section exposes needles below.
function powder(g, line, w, phase, n) {
  g.grid(
    g.road ? Math.ceil(n * 0.54) : n,
    g.road ? 5 : 10,
    (t, u) => {
      const a = tau * u,
        p = line(t),
        direction = line(t + 0.001).sub(p)
      const b = Math.atan2(direction.z, direction.x) + PI / 2
      const f = wave(t) ** 0.35 * (1 + 0.12 * cos(phase + 18 * t) + 0.093 * sin(29 * t + phase))
      const lip = 1 + 0.072 * sin(4 * a + 24 * t)
      const y = w * (0.33 + f * lip * (sin(a) > 0.0 ? 0.64 : 0.41) * sin(a))
      g.point(at(p, b, w * f * lip * cos(a), y), ink(0x789ac5, 0xe9faff, 0.48 + 0.5 * sin(a)), u, t)
    },
    true,
  )
}

export function fir(k) {
  const { r, detail, growth: g } = k
  const height = r(6.8, 7.66) * [1, 1.14, 0.91][k.variant],
    lean = r(-0.46, 0.4) + g.lean
  const curve = (t) => V(lean * t + 0.068 * sin(t * 10), height * t, 0.09 * sin(t * 8))
  const tree = treeForm(k, { height, curve, base: 0.258, foot: 1.24, tint: 0xc49977 })
  const { stem, twig, trunk, leaves: q } = tree
  const ice = k.layer('snow'),
    tiers = [12, 14, 11][k.variant] - (g.young ? 3 : 0),
    width = [1, 0.81, 1.19][k.variant] * g.spread
  const start = max(0.145, r(0.149, 0.22) + g.fork * 0.65),
    load = r(0.59, 0.91)
  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1),
      n = Math.floor(r(6, 9) - f * 1.36),
      spin = r(0, tau)
    for (let m = 0; m < n; m++) {
      const rr = rng(k.seed + i * 49377 + m * 3451),
        snow = rng(k.seed + 1267 * i + 5511 * m)
      const u = start + (0.965 - start) * f + rr(-0.019, 0.019)
      const a = spin + ((m + rr(-0.16, 0.16)) * tau) / n
      const sector = g.crown(a, u)
      if (sector.blocked) continue
      const len = (0.23 + 2.06 * (1 - f) ** 0.95) * rr(0.77, 1.13) * width
      const droop = rr(0.13, 0.33) * (1 - f) * g.mature,
        up = rr(0.083, 0.25) + 0.26 * f
      const weight = load * (1.15 - 0.32 * sector.L) * (1 - 0.42 * Math.cos(a) * g.wind.x)
      const loaded = snow() < weight
      const line = stem(
        trunk,
        u,
        (t) => D(a + 0.047 * sin(t * 6), t * len, -droop * t - 0.12 * wave(t) + up * t ** 5),
        0.079 - 0.051 * f,
        0.009,
        14,
        false,
        { load: loaded ? weight * 0.099 : 0.01 },
      )
      const count = Math.round((15 - 8 * f) * (k.road ? 0.72 : 1))
      const tint = tone(ink(0x0b2c31, 0x246c70, rr(0.13, 0.76)), g.shade)
      if (loaded)
        powder(
          ice,
          (t) => line(0.07 + 0.91 * t),
          (0.207 - 0.118 * f) * Math.sqrt(g.mature),
          snow(0, tau),
          detail ? 19 : 10,
        )
      for (let j = 0; j < count; j++) {
        const v = 0.1 + (0.88 * j) / (count - 1)
        const b = a + (j % 2 ? 1 : -1) * rr(0.67, 1.38)
        const reach = rr(0.38, 0.76) * (1 - 0.62 * f) * (1 - 0.51 * v) * g.mature
        const tilt = rr(-0.27, 0.1)
        const pile = snow() < weight * 0.88
        const sprayLine = twig(
          line,
          v,
          (t) => D(b, reach * t, reach * (tilt * t - 0.2 * wave(t) + 0.11 * t * t)),
          6,
          0.016,
          0.003,
          { load: pile ? 0.119 : 0 },
        )
        spray(k, tree, sprayLine, tint, 0.126 - 0.034 * f, detail ? 52 : 41, true)
        if (pile)
          powder(
            ice,
            sprayLine,
            (0.148 - 0.067 * f - 0.039 * v) * Math.sqrt(g.mature),
            snow(0, tau),
            detail ? 10 : 5,
          )
      }
    }
  }
  for (let j = 0; j < 11; j++) {
    const a = j * 2.4
    const leader = twig(
      trunk,
      0.94 + j * 0.0054,
      (t) => D(a, (0.18 - 0.014 * j) * t, 0.21 * t),
      3,
      0.012,
      0.002,
    )
    spray(k, tree, leader, 0x28695b, 0.091, 38, false)
    if (j % 2) powder(ice, leader, 0.056, j, 7)
  }
  spray(k, tree, (t) => trunk(0.942 + 0.058 * t), 0x2b6655, 0.12, 73, false)
  tree.finish()
}
