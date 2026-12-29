import { fracture, stoneFinish } from '../../shared/stone.ts';
import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { bridgeX, bridgeZ, deck, span } from './route.ts';
import { n, terrain } from './ground.ts';
import { Leaves } from './plants.ts';
import { mat, smooth, clamp, col } from './lib.ts';

const width = 32,
  length = 2 * (span + 0.7),
  level = -0.62;
const bed = (x, z) => terrain(x + bridgeX, z + bridgeZ) - deck;

// The creek flows towards +X. Bake the shallow areas, upstream bow waves,
// broken wakes and sideways deflection once, in bridge-local coordinates.
function flowMap(solids) {
  const w = 1024,
    h = 384;
  const pixels = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    const z = ((j + 0.5) / h - 0.5) * length;
    for (let i = 0; i < w; i++) {
      const x = ((i + 0.5) / w - 0.5) * width;
      const k = 4 * (j * w + i);
      pixels[k] = 255 * clamp((level - bed(x, z)) / 0.78);
      pixels[k + 3] = 128;
    }
  }
  // Rasterize only the small neighbourhood downstream of each obstacle.
  for (const [cx, cz, r] of solids) {
    const i0 = Math.max(0, Math.floor(((cx - 2.2 * r) / width + 0.5) * w));
    const i1 = Math.min(w, Math.ceil(((cx + 9 * r) / width + 0.5) * w));
    const j0 = Math.max(0, Math.floor(((cz - 3 * r) / length + 0.5) * h));
    const j1 = Math.min(h, Math.ceil(((cz + 3 * r) / length + 0.5) * h));
    for (let j = j0; j < j1; j++) {
      for (let i = i0; i < i1; i++) {
        const x = (((i + 0.5) / w - 0.5) * width - cx) / r;
        const z = (((j + 0.5) / h - 0.5) * length - cz) / r;
        const k = 4 * (j * w + i);
        const dist = Math.hypot(x, z * 1.13);
        const lip = Math.exp(-14 * (dist - 1.01) ** 2) * smooth(1.2, -0.1, x);
        const tail = smooth(-0.9, 0.92, x) * smooth(8.8, 0.1, x);
        const wave = Math.abs(z) - 0.89 - 0.19 * x;
        const turbulence = tail * (0.8 * Math.exp(-wave * wave * 9) + 0.6 * Math.exp(-z * z * 0.9));
        const bend = -z * Math.exp(-z * z * 0.57) * smooth(-2.2, 0, x) * smooth(5, 0, x);
        pixels[k + 1] = Math.max(pixels[k + 1], 255 * lip);
        pixels[k + 2] = Math.max(pixels[k + 2], 255 * clamp(turbulence));
        pixels[k + 3] = clamp(pixels[k + 3] + bend * r * 270, 0, 255);
      }
    }
  }
  const field = new T.DataTexture(pixels, w, h);
  field.magFilter = field.minFilter = T.LinearFilter;
  field.needsUpdate = true;
  return field;
}

// Reeds grow in broken groups rooted in the measured waterline on the two banks.
function reeds(bridge) {
  const blades = new Leaves();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 280; i++) {
      const x = 14.2 * (((i * 0.754877666 + 0.53) % 1) - 0.5);
      if (Math.abs(x) < 2.25 || n(x * 0.67, side * 12) < -0.08) continue;
      const z = side * (4.13 + n(x * 13, side) * 0.69);
      const y = bed(x, z);
      if (y < level - 0.09 || y > level + 0.34) continue;
      for (let k = 0; k < 14; k++) {
        const size = 0.47 + 0.29 * n(x * 1.74, k);
        const tone = col(k % 3 ? 0x79983e : 0xa9ad4a);
        blades.blade(
          x,
          y - 0.13,
          z,
          k * 2.4 + x,
          size * 0.79,
          size * 0.77,
          size * 0.37,
          0.022,
          tone,
          4,
          0.47,
        );
      }
    }
  }
  blades.flush(bridge, true, '溪边芦苇');
}

function riverStones(bridge, maps, rocks, solids) {
  const entries = [];
  // Wet stone groups include submerged cobbles, not just the exposed tips.
  for (let i = 0; i < rocks.length; i++) {
    const [x, z, r] = rocks[i];
    const floor = bed(x, z);
    const y = Math.max(floor - r * 0.14, level - 0.17 + 0.07 * n(x, z));
    const top = y + 0.8 * r;
    const ry = Math.max(0.8 * r, (top - floor) * 0.57);
    const radius = r * (1 + 0.25 * n(x * 3, z));
    entries.push([x, top - ry, z, radius, ry]);
    if (top > level && floor < level) {
      const line = radius * Math.sqrt(Math.max(0, 1 - ((top - ry - level) / ry) ** 2));
      if (line > 0.06) solids.push([x, z, line]);
    }
  }
  for (let i = 1; i <= 1950; i++) {
    const x = 28 * (((i * 0.754877666) % 1) - 0.5);
    const z = 10.6 * (((i * 0.569840296) % 1) - 0.5);
    const y = bed(x, z);
    if (y > level + 0.14) continue;
    const r = 0.045 + (0.5 + 0.5 * n(x * 4.3, z * 7.4)) ** 2 * (0.23 + 0.3 * smooth(level - 0.4, level, y));
    entries.push([x, y - 0.022, z, r, 0.63 * r]);
    if (y < level && y + r * 0.5 > level) solids.push([x, z, r * 0.8]);
  }
  const stones = new T.InstancedMesh(
    fracture(4.97, n, 1, 'water'),
    stoneFinish(maps, 'creek'),
    entries.length,
  );
  const o = new T.Object3D();
  entries.forEach(([x, y, z, r, h], i) => {
    o.position.set(x, y, z);
    o.rotation.set(0.17 * Math.sin(i), i * 2.4, 0.1 * Math.cos(i));
    o.scale.set(r, h, r * 0.86);
    o.updateMatrix();
    stones.setMatrixAt(i, o.matrix);
    stones.setColorAt(
      i,
      new T.Color(i % 3 ? 0xece4cd : 0xc3bab3).multiplyScalar(0.73 + 0.34 * Math.sin(i * 7.1)),
    );
  });
  stones.castShadow = stones.receiveShadow = true;
  bridge.add(stones);
  stones.name = '桥下溪石';
}

const shared = `
  uniform float seconds;
  varying vec2 streamPos;
  varying vec4 projection;
`;
const ripples = `
  uniform sampler2D flowMap, reflection;
  // Smooth value noise and its analytic gradient for the two surface slopes.
  vec3 ripple(vec2 p) {
    vec2 cell = floor(p), f = fract(p);
    vec4 a = vec4(cell.x,cell.x+1.,cell.x,cell.x+1.);
    vec4 b = vec4(cell.y,cell.y,cell.y+1.,cell.y+1.);
    vec4 x = fract(a*.1031), y = fract(b*.1030), z = fract(a*.0973);
    vec4 d = x*(y+33.33)+y*(z+33.33)+z*(x+33.33);
    vec4 h = fract((x+y+2.*d)*(z+d));
    vec2 v = f*f*(3.-2.*f);
    vec2 slope = 6.*f*(1.-f);
    float xy = h.w-h.z-h.y+h.x;
    vec2 delta = vec2(h.y,h.z)-h.x;
    return vec3(h.x + dot(delta,v) + xy*v.x*v.y, slope*(delta + xy*v.yx));
  }
`;

export function runningWater(bridge, maps, rocks, piers) {
  reeds(bridge);
  const solids = [...piers];
  riverStones(bridge, maps, rocks, solids);
  const field = flowMap(solids);
  const clock = { value: 0 };
  const stream = new Reflector(new T.PlaneGeometry(width, length, 240, 96), {
    textureWidth: 512,
    textureHeight: 384,
    multisample: 0,
    clipBias: 0.002,
  });
  const target = stream.getRenderTarget();
  target.texture.type = T.UnsignedByteType;
  const mirror = (stream.material as T.ShaderMaterial).uniforms;
  const material = mat(0x285d53, 0.156, 0, { transparent: true });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      seconds: clock,
      flowMap: { value: field },
      reflection: mirror.tDiffuse,
      mirrorMatrix: mirror.textureMatrix,
    });
    s.vertexShader =
      shared +
      'uniform mat4 mirrorMatrix;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       streamPos = vec2(position.x, -position.y);
       projection = mirrorMatrix * vec4(position, 1.);
       transformed.z += .014*sin(streamPos.x*5.3 + streamPos.y*2.7 - seconds*4.1)
                      + .008*sin(streamPos.x*9.4 - streamPos.y*5.2 - seconds*6.9);`,
      );
    s.fragmentShader =
      shared +
      ripples +
      s.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `
      vec4 flow = texture2D(flowMap, streamPos / vec2(${width.toFixed(1)},${length.toFixed(1)}) + .5);
      float shoal = 1.-smoothstep(.06,.8,flow.r);
      float rough = flow.g + flow.b;
      vec2 q = streamPos;
      q.y += (flow.a - .502)*.94 + .085*sin(q.x*1.32+q.y);
      q.x += .14*sin(q.y*3.4+seconds*.6);
      vec3 slow = ripple((q-vec2(seconds*.69,0.))*vec2(2.9,4.8));
      vec3 fast = ripple((q-vec2(seconds*.93,.05))*vec2(6.4,12.) + slow.x*.53);
      vec3 fine = ripple((q-vec2(seconds*.82,-.04))*vec2(16.,36.) + fast.x*.79);
      vec2 slope = (slow.yz*.084 + fast.yz*.068 + fine.yz*.037)*(1.+rough*1.32);
      slope.x += .05*cos(streamPos.x*5.3+streamPos.y*2.7-seconds*4.1);
      normal = normalize(mat3(viewMatrix) * vec3(-slope.x,1.,-slope.y));
      diffuseColor.rgb = mix(vec3(.015,.091,.087), vec3(.12,.19,.123),shoal)*(.83+slow.x*.35);
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      float angle = clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      float fresnel = .115 + .78*pow(1.-angle,3.5);
      vec2 uvMirror = projection.xy/max(.001,projection.w);
      uvMirror += vec2(dot(slope,viewMatrix[0].xz),dot(slope,viewMatrix[2].xz))*.13;
      vec3 reflected = texture2D(reflection,clamp(uvMirror,.002,.998)).rgb;
      float streaks = ripple((q-vec2(seconds*.94,0.))*vec2(2.7,27.)+slow.x*1.4).x;
      float crest = flow.g*(.38+.47*fast.x) + flow.b*(.32+.67*slow.x);
      float foam = smoothstep(.48,1.08, crest + (fine.x-.46)*.9 + (fast.x-.5)*.57);
      foam *= smoothstep(.02,.31,rough);
      float rim = (1.-smoothstep(0.,.14,flow.r)) * (.06+.2*fine.x);
      foam = max(foam,rim) + .34 * flow.b * smoothstep(.48,.93,streaks);
      vec3 light = min(totalSpecular,vec3(3.2));
      vec3 body = totalDiffuse * .8 + light*.84 + vec3(.006,.026,.024);
      outgoingLight = mix(body,reflected,fresnel) + foam * vec3(.52,.64,.59);
      diffuseColor.a = clamp(.28+flow.r*.49+fresnel+.46*foam+light.r,.37,.98);
      #include <opaque_fragment>
    `,
        );
  };
  stream.material = material;
  stream.receiveShadow = true;
  stream.rotation.x = -Math.PI / 2;
  stream.position.y = level;
  bridge.add(stream);
  stream.name = '桥下溪流';
  // The surface keeps moving when parked. Reuse the planar reflection for a
  // fixed viewpoint, and never draw a second scene far from the bridge.
  const reflect = stream.onBeforeRender;
  const lastView = new T.Matrix4(),
    lastLens = new T.Matrix4();
  const frustum = new T.Frustum(),
    viewProjection = new T.Matrix4();
  const bounds = new T.Box3().setFromCenterAndSize(
    new T.Vector3(bridgeX, deck + level, bridgeZ),
    new T.Vector3(width, 0.1, length),
  );
  let drivingCamera;
  stream.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
    if (camera !== drivingCamera) return;
    if (lastView.equals(camera.matrixWorld) && lastLens.equals(camera.projectionMatrix)) return;
    lastView.copy(camera.matrixWorld);
    lastLens.copy(camera.projectionMatrix);
    reflect.call(stream, renderer, scene, camera, geometry, material, group);
  };
  return (camera, dt) => {
    drivingCamera = camera;
    const distance = Math.abs(camera.position.z - bridgeZ);
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    stream.visible = distance < 34 && frustum.setFromProjectionMatrix(viewProjection).intersectsBox(bounds);
    if (!stream.visible || distance > 20) return false;
    clock.value += dt;
    return true;
  };
}
