import { treeForm } from './tree-form.js'
import { V, at, D, tone, ink, arc, wave, cos, sin, PI, abs, rng } from './geometry.js'

// A small palmate leaf built around five tapered fingers. The vein on each finger
// and the crimped margin share the same surface, including on the reverse side.
function fan(k, p, angle, radius, tint, dip, roll, macro, rand = k.r) {
  const leaf = k.layer('leaf')
  const origin = at(p, angle, radius * 0.4, radius * 0.11)
  const red = ink(tint, 0x8a3615, 0.52)
  if (k.detail || macro) k.layer('stem').stem([p, origin], 0.018 * radius, 0.011 * radius, red, 4)
  else origin.copy(p)
  const count = macro ? 3 : 2
  const tip = ink(tint, 0xffbb38, 0.26)
  if (k.road) {
    const base = leaf.p.length / 3
    leaf.point(origin, tone(tint, 0.64))
    for (let i = 0; i < 9; i++) {
      const b = (i - 4) * 0.33
      const r = radius * (i % 2 ? 0.64 : 1.36) * (1 - 0.23 * abs(b))
      leaf.point(at(origin, angle + b, r, r * (dip + roll * sin(b))), i % 2 ? tint : tip)
      if (i) leaf.i.push(base, base + i, base + i + 1)
    }
    return
  }
  for (let i = -count; i <= count; i++) {
    const a = angle + i * 0.61,
      len = radius * (1 - 0.132 * abs(i) ** 1.45) * rand(0.93, 1.1)
    const skew = cos(i * 0.61),
      H = radius * roll * sin(i * 0.61)
    const n = macro ? 18 : k.detail ? 4 : 3
    const line = (t) => at(origin, a, len * t, len * (dip * t - 0.25 * t * t + 0.176 * wave(t)) + t * H)
    leaf.grid(n, macro ? 4 : 2, (t, u, j) => {
      const side = 2 * u - 1
      const width = len * (0.019 * (1 - t) + 0.222 * wave(t ** 0.77) ** 1.21) * (j % 2 ? 1 : 0.74)
      const spot = at(line(t), a + PI * 0.5, side * width, (side * skew * roll - 0.31 * abs(side)) * width)
      leaf.point(
        spot,
        tone(ink(tint, tip, t * t), (0.67 + t * 0.51) * (side === 0 ? 1.12 : 1 + 0.12 * side)),
        u,
        t,
      )
    })
    if (macro) {
      const vein = k.layer('silk')
      vein.stem(
        arc(18, (t) => line(t * 0.96)),
        radius * 0.009,
        radius * 0.001,
        0xffce62,
        4,
        0xffb036,
      )
      for (let q = 4; q < 15; q += 2)
        for (const side of [-1, 1]) {
          const t = q / 18,
            u = t + 0.097,
            w = len * 0.165 * wave(u ** 0.77) ** 1.21
          vein.stem(
            [line(t), at(line(u), a + PI / 2, w * side, (side * skew * roll - 0.31) * w)],
            radius * 0.003,
            0.00008,
            0xef9224,
            3,
          )
        }
    }
  }
}
export function mapleTwig(k) {
  const s = k.layer('stem'),
    { r } = k
  const curve = (t) => V(0.025 * sin(t * 5) + 0.27 * t * t, 0.71 * t - 0.032, 0.064 * sin(t * 6))
  s.stem(arc(19, curve), 0.018, 0.003, 0x41241b, 10, 0x9e3d16)
  for (let i = 0; i < 5; i++) {
    const t = 0.27 + i * 0.155,
      a = (i % 2) * PI + r(-0.63, 0.63)
    const p = curve(t),
      end = at(p, a, 0.24 - t * 0.116, 0.088)
    s.stem([p, end], 0.007, 0.003, 0x77270f, 6)
    for (let j = -1; j <= 1; j++) {
      fan(
        k,
        end,
        a + j * 1.07,
        r(0.12, 0.18),
        ink(0xb4190d, 0xe98610, r()),
        r(-0.36, 0.65),
        r(-0.7, 0.7),
        true,
      )
    }
  }
}
export function maple(k) {
  const { r, detail, growth: g } = k
  const bend = r(-0.28, 0.24)
  const curve = (t) =>
    V(-0.28 * sin(6.5 * t) + (0.36 + bend + g.lean) * t, 4.16 * t, 0.19 * sin(7 * t) + 0.23 * t)
  const {
    stem,
    twig,
    trunk,
    leaves: q,
    finish,
  } = treeForm(k, { height: 4.16, curve, base: 0.272, foot: 1.18, rootCount: 9, tint: 0xf2ca96 })
  const spin = r(-0.4, 0.4)
  for (let i = 0; i < 12; i++) {
    const rr = rng(k.seed + i * 5117)
    const f = i / 12,
      a = i * 2.4 + spin + rr(-0.12, 0.12)
    const pos = 0.32 + 0.645 * f + g.fork * (1 - f),
      sector = g.crown(a, pos)
    if (sector.blocked) continue
    const L = rr(1.77, 2.35) * (1 - 0.56 * f ** 3) * g.spread,
      H = rr(0.55, 1.29) * g.mature
    const limb = stem(
      trunk,
      pos,
      (t) => D(a + 0.15 * sin(6 * t + i), L * t, H * (t + 0.14 * sin(5 * t)) + 0.14 * t * sin(7 * t + i)),
      0.14 - 0.044 * f,
      0.014,
      21,
      true,
    )
    const palette = tone(ink(0x93200b, 0xf67511, 0.11 + 0.65 * f), g.shade * (0.57 + 0.46 * sector.L))
    for (let j = 0; j < 8; j++) {
      const t = 0.31 + 0.092 * j + rr(-0.021, 0.021),
        b = a + (j % 2 ? 1 : -1) * rr(0.76, 1.42)
      const extent = rr(0.4, 0.83) * g.mature,
        dh = rr(0.13, 0.61) * g.mature
      const fork = stem(
        limb,
        t,
        (u) =>
          D(b + 0.18 * sin(5 * u), extent * u, dh * u + 0.064 * wave(u) + 0.085 * u * u).addScaledVector(
            D(a, 0.26 * g.mature),
            wave(u * 0.71),
          ),
        0.045 - 0.013 * t,
        0.007,
        12,
      )
      const color = ink(palette, rr() < 0.2 ? 0xffad13 : 0xb70709, rr(0.08, 0.54))
      for (let v = 0; v < 5; v++) {
        const az = b + (v % 2 ? -1 : 1) * rr(0.29, 1.28)
        const len = rr(0.23, 0.52) * g.mature,
          rise = rr(-0.09, 0.32) * g.mature
        const shoot = twig(
          fork,
          0.25 + 0.18 * v,
          (u) => D(az + 0.23 * sin(5 * u), len * u, u * rise + 0.042 * wave(u)),
          6,
          0.009,
          0.002,
        )
        const n = detail ? 9 : 5
        for (let m = 1; m <= n; m++) {
          const u = m / n,
            dir = az + (m === n ? 0 : (m % 2 ? 1 : -1) * q(0.65, 1.51))
          fan(
            k,
            shoot(u),
            dir,
            q(0.086, 0.148) * (detail ? 1 : 1.21),
            tone(color, q(0.61, 1.26)),
            q(-0.58, 0.63),
            q(-0.67, 0.67),
            false,
            q,
          )
        }
      }
    }
  }
  finish()
}
