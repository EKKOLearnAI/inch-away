import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { vec, TAU } from '../shared/lib.ts';
import { radius, rise } from './passage.ts';

const curve = (t, r = 0, z = 0) => vec((radius + r) * Math.sin(t), (rise + r) * Math.cos(t), z);

// Cast brass hoops around an enamel core. Batch by finish, including the
// hammered rim, compass points, mounting bands and the inset star.
export function arch(parent) {
  const brass = [],
    inset = [],
    light = [];
  function wire(list, points, r) {
    list.push(
      new T.TubeGeometry(new T.CatmullRomCurve3(points), Math.max(12, points.length * 2), r, 8, false),
    );
  }
  function bead(list, pt, w, h, a = 0, depth = w) {
    list.push(
      new T.SphereGeometry(1, 10, 8)
        .scale(w, h, depth)
        .rotateZ(-a)
        .translate(pt.x, pt.y, pt.z),
    );
  }
  function band(list, r, z, tube, from = -2.6, to = 2.6) {
    wire(
      list,
      Array.from({ length: 76 }, (_, i) => curve(from + ((to - from) * i) / 75, r, z)),
      tube,
    );
  }
  band(inset, 0.143, 0, 0.149);
  band(brass, 0.14, -0.026, 0.17);
  for (const face of [-1, 1]) {
    for (const r of [0.026, 0.259]) band(brass, r, face * 0.12, 0.034);
    band(light, -0.013, face * 0.09, 0.024);
    band(brass, 0.179, face * 0.16, 0.012);
    for (let i = -29; i <= 29; i++) {
      const t = i * 0.078;
      const h = i % 5 ? 0.026 : 0.061;
      bead(i % 5 ? brass : light, curve(t, 0.121, face * 0.161), 0.012, h, t, 0.013);
    }
    // A four-pointed compass rose, echoed by the small stars at the sides.
    for (const t of [0, -1.36, 1.36]) {
      const size = t === 0 ? 1 : 0.53;
      const pos = curve(t, 0.148, face * 0.194);
      const bezel = new T.TorusGeometry(0.212 * size, 0.023 * size, 8, 36);
      brass.push(bezel.translate(...pos.toArray()));
      bead(inset, pos, 0.215 * size, 0.215 * size, t, 0.037);
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8 + t,
          l = (i % 2 ? 0.21 : i % 4 ? 0.33 : 0.466) * size;
        const p = pos.clone().add(vec(Math.sin(a) * l * 0.5, Math.cos(a) * l * 0.5, face * 0.061));
        const shape = new T.OctahedronGeometry(1)
          .scale((i % 2 ? 0.035 : 0.079) * size, l * 0.55, 0.052 * size)
          .rotateZ(-a);
        (i % 2 ? brass : light).push(shape.translate(...p.toArray()));
      }
      bead(light, pos.clone().add(vec(0, 0, face * 0.09)), 0.088 * size, 0.088 * size);
    }
  }
  for (const dir of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const bow = [];
      for (let k = 0; k <= 50; k++) {
        const f = k / 50;
        const a = (0.04 + j * 0.33 + f * (1.46 - j * 0.24)) * dir;
        bow.push(curve(a, 0.264 + (0.17 + 0.09 * j) * Math.sin(Math.PI * f) ** 2, 0.04 * Math.sin(f * TAU)));
      }
      wire(brass, bow, 0.018);
      bead(light, bow[25], 0.044, 0.074, dir * 0.84);
    }
    for (let j = 0; j < 7; j++) {
      const t = dir * (1.49 + j * 0.092);
      const p = curve(t, 0.32, 0.016);
      bead(brass, p, 0.071, 0.183, t + dir * 0.73, 0.059);
      bead(light, p, 0.024, 0.055, t, 0.081);
    }
    for (const angle of [1.37, 1.93, 2.14, 2.25]) {
      const p = curve(dir * angle, 0.137);
      brass.push(
        new T.CylinderGeometry(0.225, 0.226, 0.126, 16)
          .rotateZ(Math.PI / 2 - angle * dir)
          .translate(...p.toArray()),
      );
    }
  }
  function cast(list, material) {
    const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
    const mesh = new T.Mesh(mergeGeometries(parts), material);
    parent.add(mesh);
    for (const g of new Set([...list, ...parts])) g.dispose();
    return mesh;
  }
  cast(
    brass,
    new T.MeshStandardMaterial({ color: 0xe2ac59, metalness: 0.72, roughness: 0.31, emissive: 0x381700 }),
  );
  cast(inset, new T.MeshStandardMaterial({ color: 0x123933, roughness: 0.31, metalness: 0.38 }));
  const trim = cast(light, new T.MeshBasicMaterial({ color: new T.Color(4, 2.13, 0.63) }));
  return trim;
}

// Sparks spiral in the plane of the rim, then drift into the road. This
// is a single draw, with world-space sizes for both portrait and landscape.
export function fire(parent, uniforms) {
  const g = new T.BufferGeometry(),
    points = [];
  for (let i = 0; i < 460; i++) points.push((i * 0.6180339) % 1, (i * 0.444971) % 1, (i * 0.314672) % 1);
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  const dust = new T.Points(
    g,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      uniform float time,extent,nearby,fade;
      varying float glow;
      void main(){
        float age=fract(position.x+time*(.18+position.y*.27));
        float turn=6.283*position.z+age*(.5+position.y)*1.34+time*.21;
        float scatter=age*age*(position.y-.29)*1.68;
        vec3 p=vec3(sin(turn)*(2.52+scatter),cos(turn)*(3.02+scatter),.08+age*age*position.y*2.63);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(extent*(.052+.189*position.z*position.z)/max(.1,-eye.z),1.,52.);
        glow=sin(3.14159*age)*(.41+1.8*position.y)*fade*(1.+nearby)*smoothstep(-2.,-1.7,p.y);
      }`,
      fragmentShader: `
      varying float glow;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float d=dot(p,p);
        gl_FragColor=vec4(vec3(1.,.59,.16)*glow*(exp(-22.*d)*4.7+.65*exp(-4.*d)),1.);
      }`,
    }),
  );
  dust.renderOrder = 9;
  dust.frustumCulled = false;
  parent.add(dust);
}
