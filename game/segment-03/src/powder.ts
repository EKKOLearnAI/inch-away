import * as T from 'three';
import { wheelSpray } from './spray.ts';
import { bearing, snowpack, snowCover } from './snowpack.ts';
import { smooth } from '../../shared/lib.ts';
import { surface } from '../../shared/accumulation.ts';

// Permanent alpine snow deforms under the tyres. Keep the lightweight
// ribbons for temporary, weather-driven snow on the rest of the trip.
export function powder(scene, car, height) {
  const pack = snowpack();
  const capacity = 640;
  const positions = new T.BufferAttribute(new Float32Array(capacity * 18), 3);
  positions.setUsage(T.DynamicDrawUsage);
  const coords = new T.BufferAttribute(new Float32Array(capacity * 12), 2);
  coords.setUsage(T.DynamicDrawUsage);
  const path = new T.BufferGeometry();
  path.setAttribute('position', positions);
  path.setAttribute('uv', coords);
  const material = new T.ShaderMaterial({
    uniforms: { packDepth: surface },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: `
      varying vec2 tread;
      void main(){
        tread=uv;
        gl_Position=projectionMatrix * viewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform vec4 packDepth;
      varying vec2 tread;
      void main(){
        float v=abs(tread.x);
        float bar=smoothstep(.41,.59,abs(fract(tread.y*9.-v*.42)-.5)*1.5);
        gl_FragColor=vec4(.097,.159,.234,(1.-smoothstep(.61,1.,v))*(.16+.12*bar)*smoothstep(.18,.53,packDepth.z));
      }`,
  });
  material.forceSinglePass = true;
  const tracks = new T.Mesh(path, material);
  tracks.name = 'Wheel tracks in snow';
  tracks.frustumCulled = false;
  tracks.visible = false;
  scene.add(tracks);
  const spray = wheelSpray(scene, car, pack, height);
  let previous = [],
    count = 0,
    next = 0;
  function resetLoose() {
    count = next = 0;
    previous = [];
    tracks.visible = false;
  }
  function stamp(i, x, z) {
    const last = previous[i];
    const len = last ? Math.hypot(x - last.x, z - last.z) : 0;
    if (last && len < 0.094) return;
    const u = 0.119 * Math.cos(car.rotation.y),
      v = -0.119 * Math.sin(car.rotation.y);
    const point = (x, z) => [x, height(x, z) + 0.013, z];
    const corner = { x, z, a: point(x - u, z - v), b: point(x + u, z + v), d: (last?.d ?? 0) + len };
    previous[i] = corner;
    if (!last || len > 0.8) return;
    const k = next * 6;
    for (const [j, side, end] of [
      [0, -1, last],
      [1, 1, last],
      [2, -1, corner],
      [3, 1, last],
      [4, 1, corner],
      [5, -1, corner],
    ]) {
      positions.setXYZ(k + j, ...((side < 0 ? end.a : end.b) as XYZ));
      coords.setXY(k + j, side, end.d);
    }
    count = Math.min(capacity, count + 1);
    next = (next + 1) % capacity;
    path.setDrawRange(0, count * 6);
    positions.needsUpdate = coords.needsUpdate = true;
  }
  function update(ride, dt, walker = null) {
    const fresh = smooth(0.18, 0.68, surface.value.z);
    const step = dt && walker?.step?.ground === 'snow' ? walker.step : null;
    spray.update(ride, dt, fresh, step);
    // A stationary capture has no ride object but the car still weighs on the snow.
    const pose = ride ?? { ...car.position, yaw: car.rotation.y, steer: 0 };
    pack.update(pose, car.contacts, walker, step);
    if (!ride || !fresh) {
      if (count || previous.length) resetLoose();
      return;
    }
    if (!dt) {
      const last = previous[0];
      if (last && Math.hypot(last.x - car.contacts[0].x, last.z - car.contacts[0].z) > 1) resetLoose();
      return;
    }
    for (const [i, w] of car.contacts.entries()) {
      if (snowCover(w.x, w.z) > 0.1) previous[i] = null;
      else stamp(i, w.x, w.z);
    }
    tracks.visible = count > 0;
  }
  return {
    support: (x, z) => height(x, z) + bearing(x, z),
    update,
    reset() {
      resetLoose();
      spray.reset();
      pack.reset();
    },
    pack,
  };
}
