import { V, D, rng, cos, sin } from './geometry.ts'

// The growing conditions are long-term averages. Viewing the specimen at sunset
// must not change its geometry. Coordinates here are local to the trunk.
export const habitats = { edge: '林缘', shade: '密林', ridge: '风口', bank: '溪岸' }
export const ages = { young: '幼树', mature: '成树', old: '老树' }
const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
const radii = { maple: 3, oak: 4.23, willow: 3.8, cherry: 3.69, birch: 2.1, pine: 3.13, fir: 2.46 }
export function terrain(habitat, x, z, stand = false) {
  const y = habitat === 'ridge' ? 0.117 * x - 0.03 * z : habitat === 'bank' ? -0.113 * z + 0.021 * x : 0
  // Ease the slope back to zero on the display's driving lane.
  return stand
    ? 0.29 * Math.tanh(y * 2.48) * clamp((Math.abs(x) - 2) * 0.4 + (0.22 - z) * 0.61)
    : clamp(y, -0.179, 0.202)
}
export interface GrowthOptions {
  habitat?: string; age?: string; yaw?: number; scale?: number; x?: number; z?: number
  nearby?: { dx: number; dz: number; size: number }[]
  sun?: number; wind?: number; road?: boolean; audit?: object
}
export function conditions(id, site, opts: GrowthOptions = {}) {
  const { habitat = 'edge', age = 'mature', yaw = 0, nearby = [], scale = 1 } = opts
  const shaded = habitat === 'shade',
    ridge = habitat === 'ridge',
    bank = habitat === 'bank'
  const young = age === 'young',
    old = age === 'old'
  const s = rng(Math.imul(site, 0x3567a88b))
  const variation = (lo, hi, standard) => (site ? s(lo, hi) : standard)
  const lean = variation(-0.48, 0.48, 0)
  // The stream leaves a clear corridor to the front left of the stand.
  const sun = D((opts.sun ?? (shaded ? 2.66 : bank ? 2.52 : 2.29)) + yaw)
  const wind = D((opts.wind ?? 0.14) + yaw, (ridge ? 1 : bank ? 0.14 : 0.06) * (id === 'fir' ? 0.64 : 1))
  const wet = bank ? 1 : ridge ? 0.16 : shaded ? 0.76 : 0.49
  const radius = radii[id] * scale * (young ? 0.66 : old ? 1.12 : 1)
  const shadows = nearby.map(({ dx, dz, size }) => {
    const dist = Math.hypot(dx, dz),
      other = radii[id] * size * (young ? 0.66 : old ? 1.12 : 1)
    return {
      angle: Math.atan2(dz, dx) + yaw,
      width: Math.atan2(other, dist) + 0.32,
      weight: clamp(1.55 - dist / (radius + other)) * clamp(size / scale, 0.41, 1.3),
      top: size / scale,
    }
  })
  function light(a, level) {
    const dot = cos(a) * sun.x + sin(a) * sun.z
    let shade = (shaded ? 0.9 : 0.19) * (1 - level * 0.82) * (0.73 - 0.27 * dot)
    if (bank) shade += 0.57 * clamp(0.32 - dot) * (1 - 0.65 * level)
    for (const n of shadows) {
      const sector = clamp((cos(a - n.angle) - cos(n.width)) / (1 - cos(n.width)))
      shade += sector * n.weight * clamp(1.22 * (n.top - level) + 0.29)
    }
    return clamp(1 - shade, 0.035, 1)
  }
  // Estimate the largest opening in the crown by integrating light around the stem.
  const gap = V()
  let crowd = 0
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12,
      L = light(a, 0.41)
    gap.addScaledVector(D(a), L / 12)
    crowd += (1 - L) / 24
  }
  const rise =
    (young ? 0.68 : old ? 0.904 : 1) * variation(0.92, 1.08, 1) * (1 + crowd * 0.26) * (ridge ? 0.86 : 1)
  const spread =
    variation(0.86, 1.1, 1) *
    (young ? 0.61 : old ? 1.09 : 1) *
    (ridge ? 0.88 : bank ? 1.08 : 1) *
    (1 - 0.33 * crowd)
  const girth = (young ? 0.48 : old ? 1.24 : 1) * (1 - 0.33 * crowd) * (ridge ? 1.09 : 1)
  const mature = young ? 0.59 : old ? 1.12 : 1
  // Elevation falls to the exposed edge of the soil. Keep the car's lane flat.
  function ground(x, z) {
    const X = cos(yaw) * x + sin(yaw) * z,
      Z = -sin(yaw) * x + cos(yaw) * z
    if (opts.x !== undefined)
      return (
        (terrain(habitat, opts.x + X * scale, opts.z + Z * scale, true) -
          terrain(habitat, opts.x, opts.z, true)) /
        scale
      )
    return terrain(habitat, X, Z)
  }
  function crown(a, level) {
    const L = light(a, level),
      cross = light(a + 0.43, level) - light(a - 0.43, level)
    const windward = -(cos(a) * wind.x + sin(a) * wind.z)
    const reach =
      (0.42 + 0.59 * L) * (1 - 0.47 * windward) * (bank ? 1 + 0.21 * (cos(a) * sun.x + sin(a) * sun.z) : 1)
    return { L, angle: a + 0.51 * cross, reach, blocked: L < 0.21 && level < 0.56 }
  }
  return {
    age,
    habitat,
    young,
    old,
    shaded,
    ridge,
    wet,
    sun,
    wind,
    gap,
    crowd,
    ground,
    light,
    crown,
    rise,
    spread,
    girth,
    mature,
    lean: lean * mature,
    fork: variation(-0.048, 0.067, 0) + 0.29 * crowd + (young ? -0.042 : bank ? -0.052 : 0),
    shade: variation(0.87, 1.1, 1),
  }
}
