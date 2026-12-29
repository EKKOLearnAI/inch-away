import { V, c, at, D, tone, ink, wave, cos, sin, tau, PI, abs, min, max, rng } from './geometry.js'
import { treeForm, lamina } from './tree-form.js'

function crown(k, kind) {
  const { r, detail, growth: g } = k,
    oak = kind === 'oak',
    willow = kind === 'willow'
  const L = [1, 1.14, 0.89][k.variant] * g.spread
  const height = (oak ? 5.33 : willow ? 5.06 : 3.85) * r(0.92, 1.07) * [1, 0.92, 1.12][k.variant]
  const base = oak ? 0.43 : willow ? 0.366 : 0.295
  const dx = ([0.19, -0.94, 1.17][k.variant] + r(-0.61, 0.61)) * (oak ? 0.76 : 1) + g.lean
  const bend = (r() < 0.5 ? 1 : -1) * r(0.17, 0.47)
  const dz = r(-0.34, 0.41)
  const curve = (t) =>
    V(dx * t + bend * sin(t * 6.8) + 0.062 * sin(t * 17), height * t, dz * t + 0.2 * sin(t * 8.4))
  const tree = treeForm(k, {
    curve,
    height,
    base,
    foot: oak ? 1.87 : 1.42,
    rootCount: oak ? 10 : 8,
    grounded: true,
    tint: oak ? 0xe1d8c9 : willow ? 0xc4c1ad : 0xc7aca2,
  })
  const { stem, twig, trunk, leaves: q } = tree
  const count = Math.floor(r(12, 16)) - (g.young ? 3 : 0),
    spin = r(-0.53, 0.53),
    low = r(0.237, 0.32) + g.fork
  for (let i = 0; i < count; i++) {
    // Each scaffold has its own random stream. Losing one to shade cannot re-roll its neighbours.
    const rr = rng(k.seed + 691 * i + 3953)
    const f = i / (count - 1),
      a = spin + i * 2.399 + rr(-0.33, 0.33)
    const origin = low + (0.982 - low) * f + rr(-0.022, 0.022) * (1 - f)
    const { L: light, blocked } = g.crown(a, origin)
    const reach = (oak ? 3.26 : willow ? 2.65 : 2.57) * rr(0.81, 1.18) * L * (1 - 0.79 * f ** 2.73)
    const lift = (willow ? 1.44 : oak ? 1.87 : 1.34) * rr(0.77, 1.24) * (1 - 0.32 * f) * g.mature
    const swing = rr(-0.27, 0.27),
      high = (willow ? 0.61 : rr(-0.26, 0.39)) * g.mature
    const delta = (t) =>
      D(
        a + swing * t + 0.086 * sin(7 * t),
        reach * t,
        lift * t + high * wave(t) + g.mature * (0.14 * sin(9 * t) + 0.052 * sin(16 * t)),
      )
    if (blocked) continue
    const bough = stem(trunk, origin, delta, base * (0.544 - 0.34 * f), 0.023, 22, true, {
      load: willow ? 0.082 : 0.047,
    })
    if (willow) {
      for (let j = 1; j <= 6; j++) {
        const b = a + (j % 2 ? 1 : -1) * rr(0.62, 1.41),
          len = rr(0.45, 0.88) * g.mature,
          h = rr(0.22, 0.55)
        const whip = twig(bough, 0.25 + j * 0.09, (t) => D(b, len * t, h * wave(t * 0.94)), 9, 0.015, 0.003, {
          hue: 0x74511e,
          tip: 0x92a132,
        })
        const n = detail ? 19 : 11
        for (let m = 1; m <= n; m++) {
          const dir = b + (m % 2 ? 1 : -1) * q(0.42, 1.54)
          lamina(
            k.layer('leaf'),
            whip(m / n),
            dir,
            q(0.114, 0.219),
            0.024,
            0.89 - (1.49 * m) / n,
            0.28 * sin(m),
            ink(0x748b28, 0xb3cd47, q()),
            'willow',
            detail,
          )
        }
      }
    }
    const forks = (willow ? 6 : rr() < 0.55 ? 8 : 7) - (g.young ? 1 : 0)
    for (let j = 0; j < forks; j++) {
      const u = 0.233 + (j * 0.721) / (forks - 1) + rr(-0.028, 0.028)
      const side = j % 2 ? 1 : -1,
        angle = a + side * rr(0.52, 1.48)
      const length = rr(0.66, 1.48) * (willow ? 0.84 : 1) * g.mature
      const h = (willow ? rr(-0.18, 0.64) : rr(0.12, 1.09)) * g.mature
      const sag = (willow ? rr(0.31, 0.58) : rr(-0.13, 0.18)) * g.mature
      const fork = stem(
        bough,
        u,
        (t) =>
          D(
            angle + 0.16 * sin(6 * t),
            length * t,
            h * t + sag * wave(t) + 0.065 * sin(11 * t) * g.mature,
          ).addScaledVector(D(a), g.mature * 0.23 * wave(t * 0.71)),
        (0.09 - 0.037 * u) * (oak ? 1 : 0.81),
        0.009,
        12,
      )
      const sector = oak
        ? ink(0x163f21, 0x90b33a, rr(0.05, 0.35) + 0.39 * f)
        : willow
          ? ink(0x385b24, 0xb6cf4a, rr(0.14, 0.59) + 0.29 * f)
          : ink(0xe46283, 0xffc1cb, rr(0.12, 0.8))
      if (g.old && rr() < 0.13 && f > 0.3) continue
      const shoots = k.road ? 4 : willow ? 6 : oak ? 7 : 6
      for (let m = 0; m < shoots; m++) {
        const v = 0.154 + (0.82 * m) / (shoots - 1) + rr(-0.023, 0.023)
        const b = angle + (m % 2 ? 1 : -1) * rr(0.37, 1.52)
        const color = tone(sector, rr(0.75, 1.27) * (0.58 + 0.46 * light) * g.shade)
        if (willow) {
          drape(k, tree, fork, v, b, color, rr)
          continue
        }
        const len = rr(0.36, 0.78) * g.mature,
          rise = rr(-0.12, 0.57) * g.mature
        const sprig = twig(
          fork,
          v,
          (t) => D(b + 0.21 * sin(4 * t), len * t, rise * t + 0.104 * wave(t) * g.mature),
          8,
          0.017,
          0.0036,
        )
        if (oak) {
          const n = detail ? 13 : 9
          const spray = (line, dir, tint, n) => {
            for (let z = 0; z < n; z++) {
              const az = dir + (z % 2 ? 1 : -1) * q(0.42, 1.84)
              const u = 0.12 + (0.88 * z) / (n - 1)
              const l = q(0.109, 0.182) * (detail ? 1 : 1.16)
              lamina(
                k.layer('leaf'),
                line(u),
                az,
                l,
                l * 0.307,
                q(-0.83, 0.87),
                q(-1.03, 1.03),
                ink(tone(tint, q(0.66, 1.29)), 0xe6b147, q() ** 5 * 0.11),
                'oak',
                detail,
              )
            }
          }
          spray(sprig, b, color, n)
          for (const side of [-1, 1]) {
            const phi = b + side * rr(0.67, 1.34),
              extent = rr(0.21, 0.43) * g.mature,
              rake = rr(-0.12, 0.24)
            const bud = twig(
              sprig,
              side < 0 ? 0.37 : 0.63,
              (t) => D(phi, t * extent, t * rake + 0.057 * wave(t)),
              4,
              0.005,
              0.0014,
            )
            spray(bud, phi, tone(color, q(0.74, 1.3)), detail ? 9 : 6)
          }
          if (detail && !g.young && q() < 0.164) acorn(k, sprig(0.56), q)
        } else {
          const n = detail ? 10 : 7
          for (let z = 0; z < n; z++) {
            const az = b + (z % 2 ? 1 : -1) * q(0.29, 1.52)
            const p = sprig(0.12 + (0.88 * z) / (n - 1))
            if (z % 3 === 0)
              lamina(
                k.layer('leaf'),
                p,
                az + 0.88,
                q(0.09, 0.164),
                0.046,
                q(-0.4, 0.67),
                q(-0.6, 0.7),
                ink(0x742e12, 0x98a737, q()),
                'cherry',
                detail,
              )
            blossom(k, p, az, q(0.046, 0.086) * (detail ? 1 : 1.21), ink(color, 0xffe9e3, q(0.13, 0.89)), q)
          }
        }
      }
    }
  }
  tree.finish()
}
function acorn(k, p, q) {
  const down = D(q(0, tau), 0.33, -1).normalize(),
    g = k.layer('fruit')
  const top = p.clone().addScaledVector(down, 0.031)
  g.stem([p, top], 0.004, 0.003, 0x684622, 4)
  g.oval(top.clone().addScaledVector(down, 0.023), 0.021, 0.034, 0.021, 0xbf8034, down, 9, 0x8b411c)
  g.oval(top, 0.025, 0.017, 0.025, 0x513019, down, 9, 0x795424)
}

function drape(k, tree, fork, v, a, color, r) {
  const { detail, leaves: q, twig } = tree,
    g = k.growth
  const p = fork(v)
  const reach = r(0.18, 0.56),
    fall = max(0.06, min(p.y - 0.36, p.y * r(0.34, 0.885))),
    phase = r(0, tau)
  const sweep = r(0.09, 0.33)
  const n = Math.ceil(13 + fall * 8.5)
  const line = twig(
    fork,
    v,
    (t) =>
      D(a + 0.15 * sin(7 * t), reach * (1 - (1 - t) ** 5), -fall * t ** 1.56 + 0.064 * wave(t))
        .add(V(sweep * t * t + 0.046 * t * sin(19 * t + phase), 0, 0.082 * t * sin(12 * t + phase)))
        .addScaledVector(g.wind, fall * t * t * 0.45),
    n,
    0.011,
    0.0014,
    { hue: 0x777025, tip: 0xa2a03b, rigid: true },
  )
  const count = detail ? n : Math.ceil(n * 0.62)
  const spin = q(0, tau)
  for (let i = 1; i <= count; i++) {
    const u = i / count,
      angle = u < 0.18 ? a + q(-1.6, 1.6) : spin + i * 2.4
    const len = q(0.131, 0.239) * (detail ? 1 : 1.11)
    lamina(
      k.layer('leaf'),
      line(u),
      angle,
      len,
      len * (detail ? 0.112 : 0.127),
      q(-0.8, 0.44) - 0.61 * u,
      q(-0.8, 0.8),
      tone(ink(color, 0xcad94c, u * 0.17), q(0.72, 1.23)),
      'willow',
      detail,
    )
  }
}
// A cup of five indented petals with a raised central disc.
function blossom(k, p, a, size, hue, q) {
  const up = D(a, q(0.65, 1.08), q(-0.53, 1.14)).normalize()
  const x = D(a + PI / 2),
    z = V().crossVectors(up, x)
  const center = p.clone().addScaledVector(up, size * 0.82)
  const petal = k.layer('petal'),
    corolla = k.layer('fruit')
  if (k.road) {
    // A single cupped five-point corolla keeps the outer petal rhythm at driving distance.
    const b = petal.p.length / 3
    petal.point(p, c(0xe69047))
    for (let j = 0; j < 10; j++) {
      const t = (j * PI) / 5
      const radius = size * (j % 2 ? 0.91 : 1.65)
      petal.point(
        center
          .clone()
          .addScaledVector(x, cos(t) * radius)
          .addScaledVector(z, sin(t) * radius),
        hue,
      )
      petal.i.push(b, b + 1 + j, b + 1 + ((j + 1) % 10))
    }
    return
  }
  corolla.stem([p, center], 0.003, 0.004, 0x993443, 3)
  if (q() < 0.088) {
    petal.oval(center, size * 0.39, size * 0.55, size * 0.39, 0xac244c, up, 6, hue)
    return
  }
  const tw = q(0, tau)
  for (let j = 0; j < 5; j++) {
    const angle = tw + (j * tau) / 5
    const along = x.clone().multiplyScalar(cos(angle)).addScaledVector(z, sin(angle))
    const across = V().crossVectors(up, along)
    const pitch = q(0.24, 0.54)
    petal.grid(k.detail ? 3 : 2, 2, (t, u) => {
      const f = u * 2 - 1
      const w = wave(t ** 1.48) * 0.58 + 0.21 * t * t
      const pos = center
        .clone()
        .addScaledVector(along, size * t * (1 - 0.087 * t ** 6 * (1 - abs(f))))
        .addScaledVector(across, w * size * f)
        .addScaledVector(up, size * (pitch * t * t + 0.094 * abs(f)))
      petal.point(pos, ink(0xb6325a, hue, Math.min(1, 0.17 + t * 1.37)), u, t)
    })
  }
  if (k.detail)
    corolla.oval(
      center.clone().addScaledVector(up, size * 0.13),
      size * 0.18,
      size * 0.14,
      size * 0.18,
      0xec7a27,
      up,
      5,
      0xffde67,
    )
}
export const oak = (k) => crown(k, 'oak')
export const cherry = (k) => crown(k, 'cherry')
export const willow = (k) => crown(k, 'willow')

export function birch(k) {
  const { r, detail, growth: g } = k
  const height = r(7.52, 8.41) * [1, 0.95, 1.12][k.variant],
    drift = r(-0.58, 0.54) + g.lean
  const curve = (t) => V(0.16 * sin(t * 7) + drift * t, height * t, 0.2 * sin(t * 5) + 0.12 * sin(t * 12))
  const tree = treeForm(k, { height, base: 0.175, foot: 1.01, curve, white: true, grounded: true })
  const { stem, twig, trunk, leaves: q } = tree
  const stems = [2, 3, 1][k.variant]
  for (let i = 0; i < stems; i++) {
    const a = i === 1 ? r(-0.4, 0.25) + g.lean : r(2.87, 3.7) + g.lean,
      h = height * g.rise * r(0.68, 0.91),
      span = r(1.07, 1.91) * g.spread
    const line =
      i === 0
        ? trunk
        : stem(
            trunk,
            0.046,
            (t) =>
              D(a + 0.095 * cos(t * 11), 0.36 * (1 - (1 - t) ** 8) + span * t, h * t).addScaledVector(
                g.wind,
                0.95 * t * t,
              ),
            0.147,
            0.016,
            29,
            true,
            { leader: true },
          )
    const offset = r(0, tau),
      n = i ? 13 : 21
    for (let j = 0; j < n; j++) {
      const rr = rng(k.seed + i * 6971 + j * 5653)
      const f = j / (n - 1),
        b = offset + j * 2.4 + rr(-0.52, 0.52)
      const v = (i ? 0.27 : 0.345) + f * (i ? 0.72 : 0.65) + g.fork * (1 - f)
      const zone = g.crown(b, v)
      if (zone.blocked) continue
      const len = rr(0.95, 1.68) * g.spread * (1 - 0.76 * f ** 3) * (i ? 0.87 : 1)
      const rise = rr(0.63, 1.51) * g.mature * (1 - 0.48 * f ** 2)
      const branch = stem(
        line,
        v,
        (t) => D(b + 0.07 * sin(t * 7), len * t, rise * t + 0.085 * sin(t * 8) + 0.18 * wave(t)),
        0.057 - 0.032 * f,
        0.006,
        13,
      )
      const shade = tone(ink(0xd66b07, 0xffd624, rr(0.08, 0.86)), g.shade * (0.61 + 0.42 * zone.L))
      for (let m = 0; m < 7; m++) {
        const dir = b + (m % 2 ? 1 : -1) * rr(0.54, 1.42)
        const drop = (rr(-0.68, 0.53) + 0.41 * f) * g.mature,
          reach = rr(0.39, 0.77) * g.mature
        const lateral = twig(
          branch,
          0.16 + 0.138 * m,
          (t) => D(dir + 0.25 * sin(3 * t), reach * t, drop * t * t + 0.15 * wave(t)),
          8,
          0.014,
          0.003,
          { hue: 0x64411e },
        )
        for (let u = 0; u < 3; u++) {
          const angle = dir + (u - 1) * 1.14,
            bend = rr(-0.32, 0.22)
          const spur = twig(
            lateral,
            0.38 + 0.3 * u,
            (t) => D(angle, 0.34 * t * g.mature, bend * t + 0.045 * wave(t)),
            4,
            0.006,
            0.001,
          )
          const count = detail ? 11 : 7
          for (let z = 1; z <= count; z++) {
            const p = spur(z / count),
              ang = angle + (z % 2 ? 1 : -1) * q(0.48, 1.66)
            const l = q(0.078, 0.147) * (detail ? 1 : 1.22)
            lamina(
              k.layer('leaf'),
              p,
              ang,
              l,
              0.43 * l,
              q(-0.94, 0.67),
              q(-1.24, 1.24),
              tone(ink(shade, 0xffef4d, q(0.02, 0.53)), q(0.54, 1.29)),
              'birch',
              detail,
            )
          }
        }
      }
    }
  }
  tree.finish()
}
