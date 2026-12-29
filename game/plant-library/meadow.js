import { V, Y, D, at, c, tone, ink, blade, arc, wave, sin, cos, tau, PI, max, abs, pow } from './geometry.js'

// A keel, shoulders and a wavy edge carried along a gently twisting centerline.
function grassLeaf(k, start, a, length, w, bow, hue, dry = false) {
  const { r, detail } = k
  const roll = r(-1.25, 1.25),
    drift = r(-0.55, 0.55),
    phase = r(0, tau)
  const path = (t) =>
    at(
      start,
      a + drift * t * t,
      length * (0.08 * t + (0.31 + 0.58 * bow) * t * t),
      length * (t * (1.35 - 0.28 * bow) - bow * t * t * 0.94),
    )
  const width = (t) => w * (0.64 + 0.52 * sin(t * 3.7)) * (1 - 0.99 * pow(t, 3.7))
  const tilt = (t) => roll * t + 0.17 * sin(7 * t + phase)
  const green = ink(hue, 0xe7cb57, dry ? 0.58 : 0.06)
  blade(
    k.layer('leaf'),
    detail ? 26 : 8,
    detail ? 8 : 2,
    a,
    (t) => [path(t), width(t), tilt(t), a + drift * t * t * 2],
    (t, f) =>
      tone(
        ink(green, 0xd7953c, pow(t, dry ? 2 : 19) * 0.89),
        (0.19 + t * 0.78 + 0.19 * wave(t)) * (f === 0 ? 1.55 : 0.86 + 0.21 * abs(f) + 0.16 * f),
      ),
    0.235,
  )
  if (detail && !dry && w > 0.017 && sin(phase * 45) > 0.39) {
    const t = 0.38 + 0.32 * sin(phase)
    const p = path(t),
      d = 0.32 * w
    const bead = k.layer('dew')
    p.y += d * 0.78
    bead.oval(p, d, d * 0.84, d, 0x5a891c, Y, 14, 0xffffff)
    bead.oval(at(p, a - 0.62, d * 0.53, 0.49 * d), d * 0.31, d * 0.27, d * 0.29, 0xe7f8ee, Y, 8, 0xffffff)
  }
  if (detail) {
    const ridge = arc(14, (t) => path(0.91 * t))
    k.layer('leaf').stem(ridge, w * 0.032, 0.00017, 0x668329, 4, 0xe0de6f)
  }
}
export function sedge(k) {
  const { r } = k
  for (let i = 0; i < 38; i++) {
    const a = i * 2.4 + r(-0.16, 0.16),
      f = i / 38
    const start = D(a, r(0.01, 0.1) * f, -0.019)
    grassLeaf(
      k,
      start,
      a,
      r(0.44, 0.85) * (1 - 0.26 * f),
      r(0.011, 0.026),
      r(0.12, 0.31) + 0.69 * f,
      ink(0x317338, 0xb5bf36, r()),
      i > 30 && r() < 0.7,
    )
  }
}
export function foxtail(k) {
  const { r, detail } = k,
    s = k.layer('leaf'),
    husk = k.layer('silk')
  const spin = r(0, tau)
  for (let j = 0; j < 4; j++) {
    const a = spin + j * 2.39,
      H = [1.24, 1.04, 0.91, 0.74][j] * r(0.92, 1.08),
      lean = r(0.16, 0.33) + 0.043 * j
    const p = (t) => D(a + 0.15 * sin(t * 4), lean * t * t, H * t - 0.023)
    s.stem(arc(19, p), 0.014, 0.006, 0x44541d, 8, 0xb5b440)
    for (let i = 0; i < 4; i++) {
      const f = i * 0.151 + 0.036
      const base = p(f)
      grassLeaf(
        k,
        base,
        a + i * 2.56 + r(-0.41, 0.41),
        r(0.28, 0.56) - 0.043 * i,
        r(0.014, 0.03),
        r(0.23, 0.77),
        ink(0x42721f, 0x88a93b, r()),
      )
      s.oval(p(f + 0.006), 0.015, 0.018, 0.015, 0x999547, Y, 8)
    }
    const bent = r(0.32, 0.83)
    const tip = (t) =>
      p(1).add(D(a, H * (0.095 * t + bent * 0.16 * t * t), H * (0.237 * t - 0.061 * bent * t * t)))
    husk.stem(arc(12, tip), 0.013, 0.004, 0xa88437, 7, 0xf7ce74)
    const count = detail ? 185 : k.road ? 26 : 78
    for (let i = 0; i < count; i++) {
      const t = (i + 0.2) / count,
        ang = i * 2.4 + j,
        base = tip(t)
      const dir = tip(t + 0.01)
        .sub(base)
        .normalize()
      const u = V()
          .crossVectors(dir, D(a + 1.57))
          .normalize(),
        v = V().crossVectors(dir, u)
      const outward = u.multiplyScalar(cos(ang)).addScaledVector(v, sin(ang))
      const g = H * (0.43 + 0.62 * pow(wave(t), 0.44)) * (1 - 0.17 * t)
      const center = base.clone().addScaledVector(outward, 0.019 * g)
      const color = ink(0x988733, j === 2 ? 0xcbd764 : 0xe3ab48, r(0.18, 1))
      husk.oval(
        center,
        0.008 * g,
        0.018 * g,
        0.008 * g,
        color,
        outward.clone().addScaledVector(dir, 1.2),
        detail ? 6 : 4,
        0xffdf7e,
      )
      for (let b = 0; b < (detail ? 4 : 1); b++) {
        const end = base
          .clone()
          .addScaledVector(outward, g * r(0.027, 0.055))
          .addScaledVector(dir, g * r(0.023, 0.061))
        end.x += r(-0.004, 0.004)
        husk.stem([center, end], 0.00098, 0.00013, color, 3, 0xffec9e)
      }
    }
  }
  for (let i = 0; i < 16; i++)
    grassLeaf(
      k,
      V(0, -0.021),
      i * 2.4,
      r(0.32, 0.65),
      r(0.009, 0.021),
      r(0.56, 0.99),
      ink(0x587921, 0x92a831, r()),
      i > 11,
    )
}

export function fern(k) {
  const { r, detail } = k,
    s = k.layer('leaf'),
    base = r(0, tau)
  for (let i = 0; i < 10; i++) {
    const a = base + i * 2.4 + r(-0.22, 0.22),
      f = i / 10
    const len = r(0.67, 1.1),
      lift = (0.65 + f * 0.5) * len,
      reach = (0.99 - 0.57 * f) * len
    const turn = r(-0.21, 0.21),
      tint = ink(0x145431, 0x7fb630, r(0.08, 0.7) + 0.23 * f)
    const curve = (t) =>
      D(a + turn * t, reach * (0.3 * t + 0.7 * t * t), lift * (1.55 * t - (1.39 - 0.72 * f) * t * t) - 0.036)
    s.stem(arc(37, curve), len * 0.01, 0.0017, 0x495125, 7, 0xd8dd67)
    for (let j = 0; j < 20; j++)
      for (const sign of [-1, 1]) {
        const t = 0.17 + j * 0.0406 + (sign === 1 ? 0.011 : 0),
          origin = curve(t)
        const span =
          len * (0.027 + 0.132 * pow(wave((t - 0.135) / 0.865), 0.78)) * (1.15 - 0.35 * t) * r(0.87, 1.16)
        const b = a + turn * t * 1.4 + sign * (1.5 - 0.66 * t + r(-0.12, 0.12))
        const twist = r(-0.23, 0.23),
          rise = r(0.18, 0.39) + 0.27 * f - 0.52 * t
        const path = (x) =>
          at(origin, b - sign * 0.19 * x, span * x, span * (rise * x + 0.14 * wave(x) - 0.1 * x ** 3))
        const shade = tone(tint, (0.49 + 0.61 * t) * r(0.86, 1.14))
        blade(
          s,
          detail ? 26 : k.road ? 3 : 6,
          detail ? 4 : k.road ? 1 : 2,
          b,
          (x, q) => [
            path(x),
            span * (0.017 + 0.127 * pow(wave(x ** 0.77), 0.61)) * (q % 2 && detail ? 0.76 : 1),
            sign * (0.12 - t * 0.37) + twist * x,
            b - sign * 0.42 * x,
          ],
          (x, y) => tone(ink(shade, 0xc6db55, x ** 3 * 0.28), y === 0 ? 1.33 : 0.82 + 0.17 * y),
          -0.21,
        )
        if (detail)
          s.stem(
            arc(6, (x) => path(x * 0.84)),
            0.00125,
            0.00009,
            0x7fa633,
            3,
            0xd0d669,
          )
      }
  }
  // Fiddleheads, curved in a vertical plane tangent to the young stem.
  for (let i = 0; i < 3; i++) {
    const a = base + i * 2.32,
      h = [0.87, 0.62, 0.75][i] * r(0.95, 1.1),
      radius = 0.068 * h
    const d = [0.14, 0.11, 0.202][i],
      top = D(a, d, h),
      up = at(top, a, -radius)
    const points = arc(14, (t) => D(a, d * t * t * (2 - t), h * t - 0.015 * (1 - t)))
    for (let j = 1; j <= 57; j++) {
      const u = j / 57,
        b = u * PI * 3.34
      points.push(at(up, a, cos(b) * radius * (1 - 0.88 * u), sin(b) * radius * (1 - 0.88 * u)))
    }
    s.stem(points, 0.012, 0.005, 0x69932a, 8, 0xbbd956)
    for (let j = 14; j < 48; j += 2) {
      const p = points[j],
        dir = p.clone().sub(up).normalize()
      s.oval(p.clone().addScaledVector(dir, 0.011), 0.0037, 0.009, 0.0048, 0x659125, dir, 6, 0xc3dd4c)
    }
  }
}

function petal(k, origin, normal, side, len, width, droop, color) {
  const s = k.layer('silk'),
    tangent = V().crossVectors(normal, side).normalize()
  const roll = k.r(-0.22, 0.22)
  s.grid(k.detail ? 14 : k.road ? 3 : 6, k.detail ? 6 : k.road ? 1 : 4, (t, u) => {
    const f = u * 2 - 1,
      w = width * pow(wave(t ** 1.65), 0.48),
      q = t * (1 - 0.044 * cos(f * 6.28) * t ** 7)
    const spot = origin
      .clone()
      .addScaledVector(side, len * q)
      .addScaledVector(tangent, f * w)
      .addScaledVector(
        normal,
        len * (0.15 * wave(t) + t * droop + 0.047 * f * f * wave(t) + roll * f * t * 0.35),
      )
    s.point(spot, tone(ink(0xf6ac35, color, min1(t * 3.2)), 0.78 + 0.21 * t + 0.085 * cos(11 * f)), u, t)
  })
}
const min1 = (x) => Math.min(1, x)
function bloom(k, top, up, radius, number, color, sag) {
  const s = k.layer('silk'),
    r = k.r
  const x = V()
      .crossVectors(up, V(0, 0, 1))
      .normalize(),
    y = V().crossVectors(x, up)
  const axis = (a) => x.clone().multiplyScalar(cos(a)).addScaledVector(y, sin(a))
  for (let i = 0; i < number; i++) {
    const a = (tau * i) / number + r(-0.04, 0.04)
    petal(
      k,
      top,
      up,
      axis(a),
      radius * r(0.88, 1.07),
      radius * (number < 8 ? 0.53 : 0.163),
      sag + r(-0.13, 0.14),
      color,
    )
  }
  const size = radius * (number < 8 ? 0.22 : 0.34)
  s.oval(top.clone().addScaledVector(up, 0.19 * size), size, 0.56 * size, size, 0xbc580c, up, 14, 0xffb40c)
  if (k.road) return
  const n = k.detail ? 84 : 19
  for (let j = 0; j < n; j++) {
    const t = sqrt((j + 0.24) / n)
    const p = top
      .clone()
      .addScaledVector(axis(j * 2.4), t * size)
      .addScaledVector(up, size * (0.18 + 0.55 * sqrt(1 - t * t)))
    const d = size * (k.detail ? 0.106 : 0.19)
    s.oval(p, d, d * 1.36, d, ink(0xc76609, 0xffc000, t), up, 5, 0xffde40)
  }
}
function sqrt(t) {
  return Math.sqrt(t)
}
export function daisies(k) {
  const { r } = k,
    s = k.layer('leaf'),
    base = r(0, tau)
  for (let i = 0; i < 10; i++) {
    const a = base + i * 2.4,
      h = r(0.53, 0.95) * (1 - 0.027 * i),
      d = r(0.25, 0.46),
      tilt = r(-0.52, 0.52)
    const tip = (t) => D(a + 0.17 * wave(t), d * (0.17 + 0.83 * t * (2 - t)), h * t - 0.017)
    const top = tip(1),
      up = D(a, r(0.14, 0.88), 1).normalize()
    s.stem(arc(13, tip), 0.008, 0.0046, 0x39451b, 7, 0x87a438)
    for (let j = 0; j < 5; j++) {
      const origin = tip(0.064 + j * 0.138),
        b = a + j * 2.47
      const l = r(0.12, 0.232) * (1 - 0.11 * j)
      blade(
        s,
        16,
        4,
        b,
        (t, q) => [
          at(origin, b, t * l, 0.067 * t + l * 0.22 * wave(t)),
          l * wave(t) ** 0.6 * (q % 2 ? 0.094 : 0.154),
          tilt * t,
        ],
        (t, f) => tone(ink(0x254927, 0x80a339, t), f === 0 ? 1.38 : 1),
        -0.22,
      )
    }
    const bud = i % 4 === 3
    s.oval(top, 0.028, bud ? 0.038 : 0.019, 0.028, 0x396021, up, 11, bud ? 0xa3b540 : 0x838a29)
    if (bud)
      k.layer('silk').oval(
        top.clone().addScaledVector(up, 0.026),
        0.021,
        0.023,
        0.021,
        0xefe4ae,
        up,
        9,
        0xfffceb,
      )
    else
      bloom(k, top, up, r(0.092, 0.147), Math.floor(r(15, 23)), ink(0xfff4de, 0xffddd7, r()), r(-0.22, 0.14))
    k.markStem(top)
  }
}
export function sorrel(k) {
  const { r, detail } = k,
    s = k.layer('leaf')
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4,
      b = r(0, tau),
      h = r(0.115, 0.265) + i * 0.009,
      d = r(0.08, 0.39) * (1 - 0.037 * i),
      top = D(a, d, h)
    s.stem(
      arc(9, (t) => D(a, d * (0.4 + 0.6 * t), t * h - 0.02 * (1 - t))),
      0.004,
      0.0024,
      0x863820,
      6,
      0xb1aa57,
    )
    const len = r(0.073, 0.125),
      color = ink(0x357220, 0x8bbe27, r())
    for (let j = 0; j < 3; j++) {
      const az = b + (j * tau) / 3,
        roll = r(-0.45, 0.45)
      for (const side of [-1, 1]) {
        s.grid(detail ? 16 : k.road ? 3 : 7, detail ? 9 : k.road ? 2 : 4, (t, u) => {
          const w = len * t * (0.64 + 0.094 * sin(t * PI)) * side * u
          const x = len * t * (1 - 0.4 * u * u - 0.17 * Math.exp(-22 * u * u))
          const p = at(at(top, az, x, len * (roll * t + 0.21 * wave(t) + 0.21 * u * t)), az + PI * 0.5, w)
          const band = Math.exp(-(((t - 0.55 + 0.115 * u) * 12) ** 2))
          s.point(
            p,
            tone(color, (0.41 + 0.61 * t + 0.38 * band) * (u === 0 ? 1.38 : 1)),
            0.5 + side * u * 0.5,
            t,
          )
        })
      }
    }
    s.oval(top, 0.006, 0.005, 0.006, 0xd8db68)
  }
  for (let j = 0; j < 4; j++) {
    const a = j * 2.41,
      tip = D(a, r(0.08, 0.24), r(0.37, 0.48))
    s.stem([D(a, 0.05, -0.02), tip], 0.003, 0.002, 0x713817, 6, 0x95ba3d)
    bloom(k, tip, D(a, 0.5, 1).normalize(), r(0.048, 0.068), 5, 0xffcc19, 0.43)
  }
}

export function bells(k) {
  const { r } = k,
    leaf = k.layer('leaf'),
    petals = k.layer('silk')
  for (let j = 0; j < 3; j++) {
    const a = j * 2.4 + r(-0.27, 0.27),
      start = D(a, j * 0.112, -0.02)
    for (let i = 0; i < 3; i++) {
      const b = a + 2.09 * i + r(-0.26, 0.26),
        l = r(0.55, 0.9),
        bend = r(0.12, 0.74)
      blade(
        leaf,
        32,
        12,
        b,
        (t) => [
          at(
            start,
            b,
            l * (0.19 * t + 0.55 * t * t),
            l * (t * (1.2 - 0.3 * bend) + 0.09 * wave(t) - bend * t ** 4),
          ),
          l * 0.132 * wave(t ** 1.3) ** 0.77,
          0.32 * sin(t * 4),
        ],
        (t, f) => tone(ink(0x124126, 0x82b836, t), f === 0 ? 1.43 : 0.91 + 0.13 * cos(18 * f)),
        0.29,
      )
    }
    const H = r(0.95, 1.22)
    const stem = (t) => at(start, a, H * (0.11 * t + 0.32 * t ** 5), H * (1.26 * t - 0.31 * t ** 6))
    leaf.stem(arc(25, stem), 0.014, 0.004, 0x3d6528, 8, 0x9dac43)
    for (let i = 0; i < 10; i++) {
      const p = stem(0.52 + i * 0.053),
        b = a + (i % 2 ? 1 : -1) * 1.36
      const w = 0.062 - i * 0.003,
        end = at(p, b, w * 1.95, -0.012)
      leaf.stem(
        arc(9, (t) => at(p, b, w * 1.95 * sin(t * PI * 0.5), 0.037 * wave(t) - 0.012 * t)),
        0.004,
        0.0026,
        0x56953c,
        6,
        0xadba49,
      )
      leaf.oval(end, w * 0.36, w * 0.19, w * 0.36, 0x87aa42, Y, 9)
      petals.grid(
        k.road ? 4 : 16,
        k.road ? 12 : 36,
        (t, u) => {
          const ang = tau * u,
            flute = cos(6 * ang),
            q = t ** 7
          const R = w * (0.09 + 0.84 * wave(t ** 0.75) ** 0.68 + q * (1.06 + 0.08 * flute))
          const v = at(end, ang, R, -w * (1.67 * t + 0.17 * q * flute))
          petals.point(v, ink(0xc7d679, 0xfffbef, min1(t * 3)), u, t)
        },
        true,
      )
      if (k.road) continue
      for (let j = 0; j < 6; j++) {
        const v = at(end, (j * tau) / 6, w * 0.38, -w * 1.36)
        petals.stem([end, v], w * 0.055, w * 0.04, 0xffe8ab, 4)
        petals.oval(v, w * 0.08, w * 0.16, w * 0.08, 0xfaba2c, Y, 6)
      }
    }
  }
}
