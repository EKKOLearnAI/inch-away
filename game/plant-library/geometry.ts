import * as T from 'three'
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  Y = V(0, 1, 0)
export const { sin, cos, PI, pow, max, min, sqrt, abs } = Math,
  tau = 2 * PI
export const D = (a, r = 1, y = 0) => V(r * cos(a), y, r * sin(a))
export const at = (p, a, r, y = 0) => p.clone().add(D(a, r, y))
export const c = (v) => new T.Color(v)
export const ink = (a, b, t) => c(a).lerp(c(b), t)
export const tone = (a, k) => c(a).multiplyScalar(k)
export const wave = (t) => max(0, sin(PI * t))
export function rng(seed) {
  return (a = 0, b = 1) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return a + ((b - a) * seed) / 4294967296
  }
}

// One indexed surface per finish. Local coordinates and predictable seeds allow independent placement.
export class Surface {
  road: boolean
  tips?: number[]
  cover?: Float32Array
  constructor(road = false) {
    this.road = road
  }
  p = []
  i = []
  rgb = []
  uv = []
  seams = []
  point(p, color, u = 0, v = 0) {
    this.p.push(p.x, p.y, p.z)
    this.rgb.push(color.r, color.g, color.b)
    this.uv.push(u, v)
  }
  grid(n, m, fn, closed = false) {
    const base = this.p.length / 3
    for (let j = 0; j <= n; j++) {
      const start = base + j * (m + 1)
      for (let i = 0; i <= m; i++) {
        fn(j / n, i / m, j, i)
        if (i && j) {
          const k = start + i,
            b = k - m - 1
          this.i.push(b - 1, k - 1, k, b - 1, k, b)
        }
      }
      if (closed) this.seams.push(start, start + m)
    }
  }
  // Parallel transport keeps thin blades and tapering twigs stable through a bend.
  stem(points, r0, r1, color, sides = 6, endColor = color, flute = 0) {
    if (this.road) {
      sides = min(sides, typeof r0 === 'function' ? 6 : 4)
      if (typeof r0 !== 'function' && points.length > 8)
        points = arc(7, (t) => points[Math.round(t * (points.length - 1))])
    }
    const n = points.length - 1,
      start = this.p.length / 3
    let u, tan, v, r
    this.grid(
      n,
      sides,
      (t, f, j, i) => {
        if (i === 0) {
          tan = points[min(j + 1, n)]
            .clone()
            .sub(points[max(0, j - 1)])
            .normalize()
          if (!u) u = abs(tan.z) > 0.94 ? V(1) : V(0, 0, 1)
          u.addScaledVector(tan, -u.dot(tan)).normalize()
          v = V().crossVectors(u, tan)
          r = typeof r0 === 'function' ? r0(t) : r0 * (1 - t) + r1 * t
        }
        const a = tau * f,
          s =
            r * (1 + flute * (0.52 * sin(7 * a + 3 * t) + 0.3 * sin(13 * a - 6 * t) + 0.17 * cos(5 * a + t)))
        this.point(
          points[j]
            .clone()
            .addScaledVector(u, cos(a) * s)
            .addScaledVector(v, sin(a) * s),
          tone(ink(color, endColor, t), 0.97 + 0.07 * cos(3 * a)),
          f,
          t,
        )
      },
      true,
    )
    // Close the two ends so the isolated specimen holds up when turned upside down.
    if (this.road) return
    for (const t of [0, 1]) {
      const edge = start + t * n * (sides + 1),
        centre = this.p.length / 3
      this.point(points[n * t], c(t ? endColor : color), 0.5, t)
      for (let i = 0; i < sides; i++) {
        if (t) this.i.push(centre, edge + i + 1, edge + i)
        else this.i.push(centre, edge + i, edge + i + 1)
      }
    }
  }
  oval(p, w, h, d, color, axis = Y, steps = 8, tip = color) {
    if (this.road) steps = min(steps, 5)
    const up = axis.clone().normalize(),
      x = V()
        .crossVectors(up, abs(up.z) > 0.94 ? V(1) : V(0, 0, 1))
        .normalize(),
      z = V().crossVectors(x, up)
    this.grid(
      max(3, Math.floor(steps * 0.62)),
      steps,
      (t, u) => {
        const a = u * tau,
          b = (t - 0.5) * PI
        this.point(
          p
            .clone()
            .addScaledVector(up, h * sin(b))
            .addScaledVector(x, w * cos(a) * cos(b))
            .addScaledVector(z, d * sin(a) * cos(b)),
          ink(color, tip, t),
          u,
          t,
        )
      },
      true,
    )
  }
  bake() {
    const g = new T.BufferGeometry()
    for (const [name, arr, size] of [
      ['position', this.p, 3],
      ['color', this.rgb, 3],
      ['uv', this.uv, 2],
    ] as const)
      g.setAttribute(name, new T.Float32BufferAttribute(arr, size))
    if (this.tips) g.setAttribute('stemTip', new T.Float32BufferAttribute(this.tips, 4))
    if (this.cover) g.setAttribute('mossCover', new T.BufferAttribute(this.cover, 1))
    g.setIndex(this.i)
    g.computeVertexNormals()
    const N = g.attributes.normal,
      v = V(),
      w = V()
    for (let i = 0; i < this.seams.length; i += 2) {
      const a = this.seams[i],
        b = this.seams[i + 1]
      v.fromBufferAttribute(N, a).add(w.fromBufferAttribute(N, b)).normalize()
      N.setXYZ(a, v.x, v.y, v.z)
      N.setXYZ(b, v.x, v.y, v.z)
    }
    g.computeBoundingSphere()
    return g
  }
}

export const arc = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n, i))
// A folded, twisting ribbon. Each sample gives the centerline, half width and roll.
export function blade(s, n, m, a, profile, shade, fold = 0.22) {
  let p, w, b, k
  if (s.road) {
    n = min(n, 5)
    m = min(m, 2)
  }
  s.grid(n, m, (t, u, j, i) => {
    if (i === 0) [p, w, b = 0, k = a] = profile(t, j)
    const f = u * 2 - 1
    const pt = at(p, k + PI * 0.5, w * f * cos(b), w * (sin(b) * f + fold * abs(f)))
    s.point(pt, shade(t, f, j, i), u, t)
  })
}
export function plantKit(materials, seed, detail = true, road = false) {
  const surfaces = new Map(),
    root = new T.Group()
  function layer(name) {
    if (!surfaces.has(name)) surfaces.set(name, new Surface(road))
    return surfaces.get(name)
  }
  // Retain the attachment of each roadside flower across its material layers.
  function markStem(top) {
    if (!road) return
    for (const [name, s] of surfaces) {
      const tips = (s.tips ??= [])
      for (let i = tips.length / 4; i < s.p.length / 3; i++) {
        const t = name === 'leaf' ? max(0, min(1, s.p[3 * i + 1] / top.y)) : 1
        tips.push(top.x, top.y, top.z, t)
      }
    }
  }
  function finish() {
    for (const [name, s] of surfaces) {
      if (!s.p.length) continue
      const mesh = new T.Mesh(s.bake(), materials[name])
      mesh.name = name
      mesh.castShadow = mesh.receiveShadow = true
      root.add(mesh)
    }
    return root
  }
  return { root, layer, r: rng(seed), detail, road, markStem, finish }
}
