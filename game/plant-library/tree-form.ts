import * as T from 'three'
import { skin } from '../segment-04/src/wood-skin.ts'
import { V, D, at, Y, arc, tone, ink, sin, cos, tau, max, wave, rng } from './geometry.ts'
import { barkDetails, fracture } from './weathering.ts'

// Every branch returns the interpolated centre of the rings which were actually drawn.
// Children and leaves attach to that polyline, even with fewer rings in a distant crown.
function path(points, radius) {
  const n = points.length - 1
  const line = (t) => {
    const u = Math.min(n, Math.max(0, t * n)),
      i = Math.min(n - 1, Math.floor(u))
    return points[i].clone().lerp(points[i + 1], u - i)
  }
  line.radius = radius
  return line
}
export function treeForm(k, spec) {
  const { r, detail, growth: g } = k
  const leaves = rng(k.seed ^ 0xa2fe3b),
    scars = rng(k.seed ^ 0xbf42d)
  const { height, foot, curve, white = false, grounded = false, rootCount = 8, tint = 0xedba8c } = spec
  const base = spec.base * g.girth
  const spines = [],
    wood = k.layer(white ? 'paper' : 'branches'),
    sticks = k.layer('stem')
  const scale = 5
  function weld(points, rad) {
    const spline = new T.CatmullRomCurve3(points),
      n = points.length * 2
    const frame = spline.computeFrenetFrames(n, false)
    let prev,
      length = 0
    spines.push(
      arc(n, (t, i) => {
        const center = spline.getPoint(t).multiplyScalar(scale)
        if (prev) length += prev.distanceTo(center)
        prev = center
        return { center, r: rad(t) * scale, u: frame.normals[i], v: frame.binormals[i], distance: length }
      }),
    )
  }
  const trunkR = (t) => base * (0.093 + 0.907 * (1 - t) ** 1.18 + 0.39 * Math.exp(-19 * t))
  const trunk = path(
    arc(44, (t) => {
      const v = curve(t)
      v.y *= g.rise
      v.x *= g.mature
      v.z *= g.mature
      return v
        .addScaledVector(g.wind, height * 0.248 * g.mature * t ** 1.78)
        .addScaledVector(g.gap, height * 0.35 * t * t)
        .addScaledVector(g.sun, 0.032 * height * t * t)
    }),
    trunkR,
  )
  const stop = white ? 0.46 : 0.76
  weld(
    arc(24, (t) => trunk(t * stop)),
    (t) => trunkR(t * stop),
  )
  const resume = stop - 0.097
  wood.stem(
    arc(22, (t) => trunk(resume + t * (1 - resume))),
    (t) => trunkR(resume + t * (1 - resume)),
    0,
    white ? 0xe6dfce : tint,
    15,
    white ? 0xb7a582 : tint,
    0.086,
  )

  function branch(parent, u, offset, start, end, n, style, settings: { graft?: boolean; fine?: boolean; hue?: number; tip?: number; load?: number; rigid?: boolean; leader?: boolean } = {}) {
    const { graft = false, fine = false, hue = 0x684125, tip = 0x8a583a, load = 0, rigid = false } = settings
    const limit = parent.radius(u)
    // Bound the section at each insertion, including the final twig near a shoot's tip.
    const R = Math.min(
      start * (fine ? Math.sqrt(g.girth) : g.girth),
      limit * (style === 'leader' ? 0.81 : 0.72),
    )
    const tipR = Math.min(end * Math.sqrt(g.girth), R * (style === 'dead' ? 0.82 : 0.46))
    const taper = (t) => tipR + (R - tipR) * (1 - t) ** 0.89
    const origin = parent(u)
    const d = offset(1)
    const dir = Math.atan2(d.z, d.x)
    const level = Math.min(1, origin.y / (height * g.rise))
    const zone = g.crown(dir, level)
    const ext = Math.hypot(d.x, d.z)
    // Keep upward leaders, lateral boughs and pendulous whips distinct.
    const gain = rigid ? 1 : Math.pow(zone.reach, graft ? 0.85 : 0.39) * (g.young && graft ? 0.84 : 1)
    const bend = rigid ? 0 : (zone.angle - dir) * (graft ? 0.8 : 0.47)
    const compliance = (g.old ? 1.12 : g.young ? 0.8 : 1) * (load + 0.041) * ext ** 1.42
    const steps = k.road ? Math.max(2, Math.ceil(n * (fine ? 0.28 : 0.43))) : Math.max(3, Math.ceil(n * 0.69))
    const points = arc(detail ? n : steps, (t) => {
      const p = offset(t)
      if (!rigid) {
        const x = p.x,
          z = p.z
        p.x = gain * (x * cos(bend * t) - z * sin(bend * t))
        p.z = gain * (x * sin(bend * t) + z * cos(bend * t))
        p.addScaledVector(g.wind, ext * t * t * (fine ? 0.34 : 0.2))
        p.addScaledVector(g.sun, (1 - zone.L) * ext * t * t * 0.17)
        p.y += 0.18 * (1 - zone.L) * ext * t - compliance * t * t
      }
      return p.add(origin)
    })
    const line = path(points, taper)
    if (k.audit)
      k.audit.push({
        style,
        u,
        limit,
        R,
        tipR,
        light: zone.L,
        origin: origin.toArray(),
        end: line(1).toArray(),
      })
    const joint = graft && R > (detail ? 0.101 : 0.145)
    const seam = joint ? Math.floor((points.length - 1) * 0.27) : 0
    if (joint) {
      const last = Math.ceil((points.length - 1) * 0.43)
      weld(points.slice(0, last + 1), (t) => taper((t * last) / (points.length - 1)))
    }
    const startT = seam / (points.length - 1)
    const size = detail ? (R > 0.1 ? 13 : 7) : 6
    const body = fine ? sticks : style === 'dead' ? k.layer(white ? 'paper' : 'bark') : wood
    // Narrow shoots keep the very same attachment points, with one tapered strip per segment.
    if (fine && k.road) {
      const axis = points.at(-1).clone().sub(points[0]).normalize()
      const across = V()
        .crossVectors(axis, Math.abs(axis.y) < 0.91 ? Y : V(1))
        .normalize()
      body.grid(steps, 1, (t, u, j) =>
        body.point(
          points[j].clone().addScaledVector(across, (u * 2 - 1) * taper(t) * 1.45),
          ink(hue, tip, t),
          u,
          t,
        ),
      )
      return line
    }
    body.stem(
      points.slice(seam),
      (t) => taper(startT + t * (1 - startT)),
      0,
      fine ? hue : white ? 0xe3d8bd : tint,
      fine ? (detail ? 4 : 3) : size,
      fine ? tip : white ? 0x6b4732 : 0xbc8c67,
      fine ? 0 : 0.097,
    )
    return line
  }
  const stem = (parent, u, delta, R, tip, n = 14, graft = false, extra: Parameters<typeof branch>[7] = {}) =>
    branch(parent, u, delta, R, tip, n, extra.leader ? 'leader' : graft ? 'bough' : 'fork', {
      graft,
      ...extra,
    })
  const twig = (parent, u, delta, n = 6, R = 0.013, end = 0.002, extra: Parameters<typeof branch>[7] = {}) =>
    branch(parent, u, delta, R, end, n, 'twig', { fine: true, ...extra })

  // Roadside trees are planted on the actual hillside after rotation and
  // scaling. Start their shared prototype on level soil, even for a willow.
  const soil = grounded && k.road ? () => 0 : g.ground
  const footRadius = foot * Math.min(1.025, g.mature)
  const h = height * g.rise
  for (let i = 0; i < rootCount; i++) {
    const a = (i * tau) / rootCount + r(-0.22, 0.22),
      d = footRadius * r(0.56, 0.936)
    const bend = r(-0.43, 0.43),
      width = base * r(0.32, 0.61)
    const ground = (angle, len, y) => {
      const p = D(angle, len, y)
      p.y += soil(p.x, p.z) * (!grounded && g.habitat === 'bank' && y > 0 ? 0.54 : 1)
      return p
    }
    const rise = d * r(0.036, 0.105)
    const knee = ground(a, d * 0.56, grounded ? Math.min(width * 0.23, rise) : rise)
    // Thin root tips must still span a cell of the coarse surface net.
    const tip = grounded ? (k.road ? 0.066 : 0.041) : 0.034
    const root = [
      trunk((base * 1.88) / h),
      grounded ? ground(a, d * 0.28, width * 0.55) : at(trunk((base * 0.85) / h), a, d * 0.28, 0),
      knee,
      ground(a + bend * 0.55, d * 0.8, grounded ? -tip * 0.32 : 0.017),
      ground(a + bend, d, grounded ? -tip * 1.65 : -0.094),
    ]
    weld(root, (t) => tip + width * (1 - t) ** 1.23)
    if (i % 2 === 0) {
      const end = at(knee, a - bend - 0.92, d * 0.405)
      const fork = at(knee, a - bend - 0.6, d * 0.17, 0.009)
      if (grounded) fork.y = soil(fork.x, fork.z)
      end.y = soil(end.x, end.z) - (grounded ? tip * 1.6 : 0.06)
      weld([knee, fork, end], (t) => (grounded ? tip : 0.033) + width * 0.28 * (1 - t))
    }
  }
  function snag(u, a, length, thickness) {
    const tilt = scars(0.12, 0.61)
    const stub = branch(
      trunk,
      u,
      (t) => D(a + 0.12 * sin(t * 4), length * t, length * (tilt * t + 0.064 * sin(5 * t))),
      thickness,
      thickness * 0.67,
      9,
      'dead',
      { graft: true, rigid: true },
    )
    fracture(k, stub, scars)
  }
  if (!g.young) {
    const first = (k.id === 'fir' ? 0.091 : 0.136) + scars(0.006, 0.051)
    const az = scars(0.74, 1.84)
    snag(first, az, base * scars(1.31, 1.74), base * (g.old ? 0.305 : 0.237))
    if (g.old || g.shaded) {
      // A weathered limb with two tapering dry tips, at a different azimuth for every seed.
      const dir = az + scars(1.36, 2.18)
      const length = base * scars(2.41, 3.77)
      const dead = branch(
        trunk,
        first + 0.11,
        (t) => D(dir + 0.125 * sin(t * 7), length * t, length * (0.14 * sin(5 * t) + 0.53 * t)),
        base * 0.24,
        0.019,
        15,
        'dead',
        { graft: true },
      )
      fracture(k, dead, scars)
      for (const side of [-1, 1]) {
        const t = 0.66 + 0.12 * side
        const twigTip = twig(
          dead,
          t,
          (v) => D(dir + side * 0.88 + 0.24 * sin(v * 6), v * 0.31, 0.19 * v + 0.085 * wave(v)),
          5,
          0.018,
          0.0023,
          { hue: 0x5b3826, tip: 0x996c4b },
        )
        twig(twigTip, 0.7, (v) => D(dir + side * 1.86, 0.13 * v, 0.1 * v), 3, 0.004, 0.001)
      }
    }
  }
  function finish() {
    const data = { points: [], colors: [], faces: [], fibres: [], uv: [] }
    skin(data, spines, detail ? (white ? 0.166 : 0.214) : k.road ? 0.41 : 0.309)
    const s = k.layer(white ? 'paper' : 'bark')
    const offset = s.p.length / 3
    for (let i = 0; i < data.points.length; i += 3) {
      const v = V()
        .fromArray(data.points, i)
        .multiplyScalar(1 / scale)
      const ground = soil(v.x, v.z)
      // Keep the underside closed without the spherical stump protruding
      // below the roots in a free-standing model preview.
      if (v.y < ground) {
        const depth = ground - v.y
        v.y = ground - (grounded ? 0.012 * Math.tanh(depth / 0.045) : depth * 0.41)
      }
      const j = i / 3
      const hue = tone(white ? 0xeee8d9 : tint, (white ? 1.48 : 1.6) * data.colors[i])
      s.point(v, hue, data.uv[2 * j] * 0.41 + 0.15 * data.uv[2 * j + 1], data.fibres[j] * 0.128)
    }
    for (const i of data.faces) s.i.push(i + offset)
    barkDetails(k, s, offset, trunk, base, white, soil)
  }
  return { r, detail, leaves, trunk, stem, twig, finish }
}
// A bent, folded leaf. Cross sections follow the inclination, including on drooping willow sprays.
export function lamina(g, p, a, length, width, lift, roll, hue, kind, detail) {
  const long = D(a, cos(lift), sin(lift))
  const normal = D(a, -sin(lift), cos(lift))
  const axis = D(a + Math.PI / 2, cos(roll)).addScaledVector(normal, sin(roll))
  if (g.road) {
    const b = g.p.length / 3
    const mid = p
      .clone()
      .addScaledVector(long, length * 0.49)
      .addScaledVector(normal, length * 0.05)
    width *= 1.45
    g.point(p, tone(hue, 0.55))
    g.point(mid.clone().addScaledVector(axis, width), tone(hue, 0.95))
    g.point(p.clone().addScaledVector(long, length), tone(hue, 1.25))
    g.point(mid.addScaledVector(axis, -width), tone(hue, 0.84))
    g.i.push(b, b + 1, b + 2, b, b + 2, b + 3)
    return
  }
  const n = detail ? (kind === 'oak' ? 8 : kind === 'willow' ? 4 : 6) : 3
  const curve = kind === 'willow' ? 0.057 : 0.105
  g.grid(n, detail ? 2 : 1, (t, u, j) => {
    const side = 2 * u - 1
    let spread = width * wave(t) ** 0.79
    if (kind === 'oak') spread *= (0.51 + 0.91 * t) * (j % 2 ? 1 : 0.74)
    if (kind === 'birch') spread *= 1.42 - t
    if (kind === 'willow') spread *= 1.14 - 0.44 * t
    const point = p
      .clone()
      .addScaledVector(long, t * length)
      .addScaledVector(axis, spread * side)
      .addScaledVector(normal, curve * length * wave(t) - 0.31 * spread * Math.abs(side))
    g.point(point, tone(hue, (0.56 + 0.6 * t) * (side === 0 ? 1.25 : 0.94 + 0.14 * side)), u, t)
  })
}
