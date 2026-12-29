import { shoreFade, batchRange } from './visibility.js';
import * as T from 'three';
import { col, rand, setSeed, TAU, vec } from '../../shared/lib.js';
import { limestoneColor, limestoneRelief } from './limestone.js';
import { Surface } from './sculpt.js';
import { lane, sand, ford } from './route.js';

const { sin, cos, sign, abs } = Math;

// Split limestone slabs. Turquoise light is absorbed at different rates by
// depth, so the submerged half of each stone stays visible below the surface.
function limestone(seed) {
  const g = new Surface();
  const corner = (x) => sign(x) * abs(x) ** 0.74;
  g.grid(10, 16, (v, u) => {
    const t = (v - 0.5) * Math.PI,
      a = u * TAU;
    const ledge = 0.083 * sin(3 * a + seed) + 0.072 * sin(5 * a - 2 * v + seed);
    const r = corner(cos(t)) * (0.93 + ledge + 0.084 * cos(v * 10 + a));
    const x = corner(sin(a)) * r,
      z = corner(cos(a)) * r;
    const y = corner(sin(t)) * 0.85 + 0.12 * x - 0.14 * z + 0.087 * cos(6 * x + 4 * z + seed);
    return [vec(x + 0.16 * y, y, z), col(0xfff7e9), 0.72 + 0.27 * v + 0.07 * cos(a * 4 + t)];
  });
  return g.finish();
}

function reefMaterial(grain, clock) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.74 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.grain = { value: grain };
    shader.uniforms.waterTime = clock;
    shader.vertexShader =
      'varying vec3 site;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `
       #include <worldpos_vertex>
       site=(instanceMatrix*vec4(transformed,1.)).xyz;
    `,
      );
    shader.fragmentShader =
      'varying vec3 site;uniform sampler2D grain; uniform float waterTime;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      float stoneMask=1.;
      ${limestoneColor}
      vec4 flow=texture2D(grain,site.xz*.37+.044*waterTime);
      float caustic=pow(1.-abs(flow.a-grit.b),19.);
      float d=max(0.,-site.y);
      vec3 aqua=vec3(.011,.197,.214)*exp(-d*vec3(2.8,1.24,.7));
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*aqua*(1.+.66*caustic),smoothstep(-.042,.086,-site.y));
    `,
        )
        .replace('#include <normal_fragment_maps>', limestoneRelief);
  };
  return mat;
}

export function reef(root, grain, clock, station) {
  setSeed(65874);
  const forms = [limestone(1), limestone(3), limestone(6)];
  const material = shoreFade(reefMaterial(grain, clock), station, 54, 87);
  const obj = new T.Object3D();
  const banks = [];
  for (let start = 2030; start < 2310; start += 20) {
    const cells = forms.map(() => []);
    setSeed(start * 9373);
    function scatter(s, u, r, h, pale = false) {
      const x = lane(-s) + u,
        y = sand(x, -s);
      if (y > 0.01 || abs(u) < 1.54 + r) return;
      obj.position.set(x, y - 0.03, -s);
      obj.rotation.set(rand(-0.19, 0.23), rand(0, TAU), rand(-0.18, 0.18));
      obj.scale.set(r, h, r * rand(0.64, 1.43));
      obj.updateMatrix();
      const color = pale
        ? 0xffe8cd
        : [0x9cb5b0, 0x789a96, 0x88aca9, 0xeae4ca, 0xf6e3bd][Math.floor(rand(0, 5))];
      cells[Math.floor(rand(0, 3))].push([obj.matrix.clone(), col(color)]);
    }
    for (let i = 0; i < 18; i++) {
      const s = start + rand(0, 20),
        u = -rand(3.34, 10.6);
      const size = rand(0.18, 0.88);
      for (let j = 0; j < 5; j++) {
        const r = size * (j === 0 ? 1 : rand(0.13, 0.62));
        const sub = rand(-0.19, 0.36);
        scatter(
          s + rand(-1.6, 1.6) * size,
          u + rand(-0.94, 1.46) * size,
          r,
          Math.max(0.05, Math.min(0.18 + sub, r * 0.46)),
        );
      }
    }
    for (let i = 0; i < 4; i++) {
      const s = start + rand(0, 20),
        u = -rand(2.09, 3.96);
      if (ford(s) > 0.5 || sin(s * 0.41) < 0.11) continue;
      const r = rand(0.24, 0.74);
      scatter(s, u, r, r * 0.61, true);
      scatter(s + 0.43, u - 0.27, r * 0.42, r * 0.54, true);
    }
    for (let j = 0; j < 57; j++) {
      const s = start + rand(0, 20),
        u = -rand(1.73, 4.67);
      const r = rand(0.049, 0.193);
      scatter(s, u, r, r * 0.41);
    }
    if (start === 2110) {
      scatter(2110.1, -2.67, 0.51, 0.37, true);
      scatter(2110.45, -2.39, 0.27, 0.24, true);
      scatter(2114.6, -2.8, 0.64, 0.49, true);
      scatter(2115.2, -2.41, 0.32, 0.26, true);
    }
    for (const [i, list] of cells.entries()) {
      if (!list.length) continue;
      const stones = new T.InstancedMesh(forms[i], material, list.length);
      stones.name = '浅滩白礁';
      stones.receiveShadow = true;
      for (const [k, [m, c]] of list.entries()) {
        stones.setMatrixAt(k, m);
        stones.setColorAt(k, c);
      }
      root.add(stones);
      banks.push(batchRange(stones, 87));
    }
  }
  return (s) => {
    for (const { items, from, to } of banks) items.visible = s >= from && s <= to;
  };
}
