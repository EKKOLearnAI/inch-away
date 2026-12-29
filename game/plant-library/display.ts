import { woodFinish } from '../model-library/tree-bark.ts'
import * as T from 'three'
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js'
import { plantKit, V, D, c, tone, tau, cos, sin, rng, ink, Y } from './geometry.ts'
import { floorCover } from './forest.ts'
import { terrain } from './growth.ts'
import { specimen } from './plants.ts'
import { beetle } from '../shared/beetle.ts'
import { shade } from '../shared/lib.ts'

export async function palette(scene) {
  const maps = {}
  await Promise.all(
    Object.entries(window.pigments).map(async ([key, src]) => {
      if (key === 'sky') {
        const env = await new RGBELoader().loadAsync(src)
        env.mapping = T.EquirectangularReflectionMapping
        scene.environment = env
      } else {
        const map = await new T.TextureLoader().loadAsync(src)
        if (!key.endsWith('N')) map.colorSpace = T.SRGBColorSpace
        map.wrapS = map.wrapT = T.RepeatWrapping
        map.anisotropy = 4
        maps[key] = map
      }
    }),
  )
  delete window.pigments
  const mats = {}
  function paint(key, roughness, envMapIntensity, extra = {}) {
    const m = new T.MeshStandardMaterial({
      roughness,
      vertexColors: true,
      side: T.DoubleSide,
      envMapIntensity,
      ...extra,
    })
    m.name = key
    mats[key] = m
    return m
  }
  // Fibres and dappled colour are evaluated in plant space. Silhouettes never depend on alpha masks.
  function flesh(key, rough, light, code) {
    const m = paint(key, rough, 0.31)
    m.customProgramCacheKey = () => key
    m.onBeforeCompile = (s) => {
      s.vertexShader =
        'varying vec3 herbPos; varying vec2 herbUV;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nherbPos=position;herbUV=uv;',
        )
      s.fragmentShader =
        `
        varying vec3 herbPos; varying vec2 herbUV;
        float seedNoise(vec2 p){
          vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
          p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);
        }
        float grain(vec2 p){
          vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(seedNoise(i),seedNoise(i+vec2(1,0)),f.x),mix(seedNoise(i+vec2(0,1)),seedNoise(i+vec2(1)),f.x),f.y);
        }
      ` +
        s.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
        #include <color_fragment>
        vec2 st=herbPos.xz+herbPos.y*vec2(.71,-.96);
        float age=grain(st*23.);
        float fleck=grain(st*138.);
        float width=abs(herbUV.x-.5)*2.;
        diffuseColor.rgb*=.79+age*.26+fleck*.14;
        ${code}
      `,
          )
          .replace(
            '#include <lights_fragment_end>',
            `
        #include <lights_fragment_end>
        float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.87,.46)*(${light}+rim*.09);
      `,
          )
    }
  }
  flesh(
    'leaf',
    0.57,
    0.105,
    `
    float g=herbUV.y-.22*width+.012*age;
    float veins=pow(.5+.5*cos(g*99.),14.)*(1.-smoothstep(.015,.06,fwidth(g)));
    float fibre=grain(herbUV*vec2(81.,5.));
    float edge=smoothstep(.93,1.,width);
    diffuseColor.rgb*=.88+.15*fibre+.16*veins+.14*edge;
    diffuseColor.rgb+=vec3(.027,.022,.001)*smoothstep(.75,.86,age)*edge;
  `,
  )
  flesh('silk', 0.7, 0.085, 'diffuseColor.rgb*=.90+.18*grain(herbUV*vec2(87.,5.));')
  flesh(
    'cap',
    0.31,
    0.02,
    `
    diffuseColor.rgb*=.92+.15*grain(st*292.)+.15*grain(st*8.);
    diffuseColor.rgb+=vec3(.17,.086,.03)*smoothstep(.69,.91,.57*fleck+.43*age);
  `,
  )
  flesh('needle', 0.72, 0.093, 'diffuseColor.rgb*=.83+.22*age;')
  flesh('petal', 0.64, 0.125, 'diffuseColor.rgb*=.91+.11*grain(herbUV*vec2(35.,4.));')
  flesh(
    'paper',
    0.85,
    0.047,
    `
    vec2 cut=vec2(herbPos.x*6.+herbPos.z*5.,herbPos.y*48.+.49*age);
    float scar=grain(cut)*.63+grain(vec2(herbPos.x*9.-herbPos.z*8.,herbPos.y*34.))*.37;
    diffuseColor.rgb*=.94+.11*age-.87*smoothstep(.645,.766,scar);
    diffuseColor.rgb*=1.-.82*smoothstep(.83,.92,grain(cut*vec2(1.,3.1)));
  `,
  )
  paint('wound', 0.89, 0.31)
  paint('fruit', 0.66, 0.26)
  paint('snow', 0.92, 0.37)
  paint('stem', 0.88, 0.24)
  paint('moss', 0.95, 0.25)
  // A fine stipple highlights the gaps between upright moss sporophytes.
  flesh(
    'velvet',
    0.89,
    0.037,
    `
    vec2 mossUV=herbPos.xz+herbPos.y*vec2(.38,.79);
    float grains=grain(mossUV*670.);
    float light=grain(mossUV*247.);
    float buds=smoothstep(.68,.94,grains*.52+light*.48);
    diffuseColor.rgb*=.32+.79*light+.34*grains;
    diffuseColor.rgb+=buds*vec3(.164,.183,.022);
  `,
  )
  paint('dew', 0.078, 1.55, { metalness: 0.29, transparent: true, opacity: 0.66 })
  for (const [name, key] of [
    ['stone', 'rock'],
    ['bark', 'bark'],
    ['branches', 'bark'],
    ['soil', 'earth'],
  ]) {
    const material = paint(name, 0.91, 0.29, {
      map: maps[key],
      normalMap: maps[key + 'N'] ?? null,
      normalScale: new T.Vector2(0.91, 0.91),
    })
    woodFinish(material, name)
  }
  return { mats, maps }
}

export function pod(mats, R, road = false, winter = false, habitat = 'edge') {
  const kit = plantKit(mats, 3467),
    g = kit.layer('soil'),
    depth = R * (road ? 0.112 : 0.25)
  const bumps = (a) => 0.018 * sin(a * 4) + 0.009 * sin(a * 9) + 0.006 * cos(17 * a)
  const size = Math.max(0.65, Math.min(3.4, R * 0.81))
  const rim = (a, f) => D(a, R * f * (1 + bumps(a) * f), 0)
  const top = winter ? kit.layer('snow') : g
  // A shallow slice of the trail. The top stays level at the four tire contacts.
  top.grid(
    19,
    148,
    (t, u) => {
      const p = rim(tau * u, t)
      p.y = -0.002
      let hue = tone(0xf0daaf, 1.15 - 0.43 * t ** 8)
      if (road && R > 5) {
        const path = Math.abs(p.z - 2.36 + 0.74 * sin(p.x * 0.68))
        hue = ink(
          tone(0xffd992, 2.47),
          tone(0x92be46, 1.15 + 0.51 * cos(p.x * 3) + 0.26 * sin(5 * p.z)),
          T.MathUtils.smoothstep(path, 1.26, 2.62),
        )
      }
      if (winter) hue = ink(0xc0d8ec, 0xf2fcff, 0.49 + 0.25 * sin(p.x * 4) + 0.25 * cos(4 * p.z))
      top.point(p, hue, p.x / size, p.z / size)
    },
    true,
  )
  g.grid(
    18,
    148,
    (t, u) => {
      const a = u * tau,
        f = 1 - 0.093 * t - 0.054 * t ** 9 + 0.006 * sin(17 * a + 6 * t) * sin(t * 9)
      const p = rim(a, f)
      p.y = -0.002 - depth * t
      g.point(p, tone(0xf5cc9a, 1.62 - 0.81 * t + 0.07 * sin(18 * t + 14 * bumps(a))), u * 9, t * 0.55)
    },
    true,
  )
  g.grid(
    1,
    148,
    (t, u) => {
      const a = u * tau,
        p = rim(a, (1 - t) * (0.853 + 0.006 * sin(17 * a + 6) * sin(9)))
      p.y = -0.002 - depth
      g.point(p, c(0x402f21), u, t)
    },
    true,
  )
  if (winter) {
    const r = kit.r
    for (let i = 0; i < (road ? 380 : 91); i++) {
      const a = r(0, tau),
        p = D(a, R * r(0.31, 0.968), -0.01)
      if (road && Math.abs(p.z - 2.36) < 1.99) continue
      const w = (road ? 0.42 : 0.19) * r(0.37, 1)
      top.oval(p, w, w * 0.45, w * 0.93, 0x97acd4, Y, 8, 0xf0faff)
    }
  } else floorCover(kit, R, road)
  const result = kit.finish()
  if (!road) shade(result, 0, 0.0008, 0, R * 1.35, R * 1.35, 0.74)
  if (road && R > 5) {
    const random = rng(8731)
    for (const [x, z, radius] of [
      [-7.46, 0.09, 1.6],
      [-4.69, -2.49, 1.95],
      [0.61, -2.61, 2.33],
      [4.68, -1.72, 1.13],
      [7.41, 0.55, 1.74],
    ]) {
      shade(result, x, 0.004, z / 0.57, radius * 1.53, radius * 2.5, 0.72)
    }
    if (!winter) {
      const cache = new Map()
      for (let j = 0; j < 76; j++) {
        const x = random(-9.4, 9.4),
          z = random(-8, 8)
        if (Math.hypot(x, z) > 9.27 || Math.abs(z - 2.36 + 0.74 * sin(x * 0.68)) < 2.23) continue
        const id = ['fern', 'daisy', 'sedge', 'sorrel', 'tail', 'sedge'][j % 6]
        if (!cache.has(id)) cache.set(id, specimen(id, mats, 0, false))
        const herb = cache.get(id).clone(),
          s = random(0.46, 1.05) * (z > 3.9 ? 0.68 : 1)
        herb.position.set(x, 0, z)
        herb.rotation.y = random(0, tau)
        herb.scale.set(s, s / 0.72, s / 0.57)
        result.add(herb)
      }
    }
  }
  if (habitat === 'bank' || habitat === 'ridge') {
    const stand = road && R > 5
    const elevation = (x, z) => terrain(habitat, x, z * (stand ? 0.57 : 1), stand) / (stand ? 0.72 : 1)
    for (const o of result.children) {
      if (o instanceof T.Group) {
        o.position.y += elevation(o.position.x, o.position.z)
        continue
      }
      if (!(o instanceof T.Mesh)) continue
      if (o.material.transparent) {
        const { width, height } = o.geometry.parameters
        o.geometry.dispose()
        o.geometry = new T.PlaneGeometry(width, height, 20, 20)
      }
      const pos = o.geometry.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          y = pos.getY(i),
          z = pos.getZ(i)
        if (o.material.transparent) pos.setZ(i, elevation(o.position.x + x, o.position.z - y))
        else pos.setY(i, y + elevation(x, z) * Math.max(0, Math.min(1, 1 + y / depth)))
      }
      o.geometry.computeVertexNormals()
      o.geometry.computeBoundingSphere()
    }
  }
  result.name = '林地'
  return result
}

export function copse(mats, id, variant, options: import('./growth.ts').GrowthOptions = {}) {
  const group = new T.Group()
  // All five trees use ONE approved variant. Site numbers stay fixed when the camera moves.
  const sites = [
    [-7.46, 0.09, 0.69, -1.14, 143],
    [-4.69, -2.49, 0.9, 0.35, 857],
    [0.61, -2.61, 1, 0, 0],
    [4.68, -1.72, 0.55, -1.46, 381],
    [7.41, 0.55, 0.78, 0.54, 92],
  ]
  for (const [x, z, scale, yaw, site] of sites) {
    const nearby = sites
      .filter((p) => p[4] !== site)
      .map(([xx, zz, size]) => ({ dx: xx - x, dz: zz - z, size }))
    const tree = specimen(id, mats, variant, site === 0, site, { ...options, nearby, scale, yaw, x, z })
    tree.position.set(x, terrain(options.habitat, x, z, true), z)
    tree.rotation.y = yaw
    tree.scale.setScalar(scale)
    group.add(tree)
  }
  return group
}

export function landscape(mats, variant) {
  const group = new T.Group(),
    r = rng(439)
  // Road shoulder with deliberate openings around the Beetle's silhouette.
  const cache = new Map()
  function add(id, x, z, scale = 1, yaw = 0, v = variant) {
    const key = id + v
    if (!cache.has(key)) cache.set(key, specimen(id, mats, v, false))
    const plant = cache.get(key).clone()
    plant.position.set(x, 0, z)
    plant.rotation.y = yaw
    plant.scale.setScalar(scale)
    group.add(plant)
  }
  add('maple', -0.96, -1.57, 0.99, 0.25)
  add('cap', -2.5, -0.35, 1.06, -0.36)
  add('cap', 2.55, 1.05, 0.76, 0.5)
  add('stone', -2.14, 1.65, 1.15)
  add('stone', 1.88, -1.31, 1.68)
  add('stone', 1.65, 2.33, 0.73)
  add('fern', 2.22, -0.94, 1.19)
  add('fern', -1.38, -1, 0.97)
  add('fern', -2.56, 1.49, 0.78, -0.54)
  add('bell', -2.15, -1.36, 1)
  add('bell', 1.18, -1.47, 1.17, -1.2)
  add('tail', -2.99, 0.38, 1.03)
  add('tail', 2.34, 1.81, 0.84, -0.56)
  add('tail', 0.22, -2.25, 0.99)
  for (let i = 0; i < 39; i++) {
    const x = r(-2.69, 2.69),
      z = i % 2 ? r(1.6, 2.85) : r(-2.78, -0.87)
    if (Math.hypot(x, z) > 3.09) continue
    const size = r(0.42, 0.95) * (z > 1.4 && Math.abs(x) < 1.66 ? 0.53 : 1)
    add(['daisy', 'sedge', 'sorrel', 'sedge'][i % 4], x, z, size, r(0, tau), (i + variant) % 3)
  }
  add('daisy', -1.57, 1.88, 0.69)
  add('daisy', 0.48, 2.29, 0.57)
  add('sorrel', 1.32, 2.01, 0.94)
  add('fern', 1.49, -1.42, 1.09, 0.23)
  add('tail', -2.69, -1.18, 1.24, 0.31)
  return group
}

export function carForDisplay(scene, maps) {
  const car = beetle(scene, maps.mud, { handheld: false })
  car.updateSnow()
  car.motion(0, 0.14)
  car.traverse((o) => {
    if (o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial) o.material.envMapIntensity = 0.55
  })
  return car
}
export function contact(scene) {
  const ground = new T.Mesh(
    new T.PlaneGeometry(45, 45),
    new T.ShadowMaterial({ color: 0x433c1c, opacity: 0.095, depthWrite: false }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  const ao = new T.Group()
  shade(ao, 0, 0, 0, 2.76, 2.76, 0.29)
  scene.add(ground, ao)
  return { ground, ao }
}
