import * as T from 'three';
import { sand, lane, coastSegment } from './route.ts';

// Maintain a circular buffer of tread strips under the back wheels, using
// signed travel for reversing. Fade in the wet zone, and break on jumps.
export function imprints(root, car) {
  const max = 720,
    geo = new T.BufferGeometry();
  const vertices = new T.BufferAttribute(new Float32Array(max * 18), 3);
  const uv = new T.BufferAttribute(new Float32Array(max * 12), 2);
  geo.setAttribute('position', vertices);
  geo.setAttribute('uv', uv);
  for (const a of [vertices, uv]) a.setUsage(T.DynamicDrawUsage);
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    vertexShader: `
    varying vec2 t;varying float h;
    void main(){t=uv;h=position.y;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}
   `,
    fragmentShader: `
    varying vec2 t;varying float h;
    void main(){
      float r=abs(t.x);
      float teeth=smoothstep(.25,.67,abs(sin(t.y*40.+r*1.85)));
      float groove=smoothstep(.56,.8,cos(26.*r));
      vec3 sand=mix(vec3(.19,.104,.087),vec3(1.39,1.21,.99),smoothstep(.61,.89,r));
      gl_FragColor=vec4(sand,(.183+.14*groove+.15*teeth)*(1.-smoothstep(.8,1.,r))*smoothstep(-.01,.065,h));
    }`,
  });
  mat.forceSinglePass = true;
  const track = new T.Mesh(geo, mat);
  root.add(track);
  track.name = '潮沙车辙';
  track.frustumCulled = false;
  let index = 0,
    count = 0;
  const last = [];
  function reset() {
    last.length = 0;
    count = index = 0;
    geo.setDrawRange(0, 0);
  }
  reset();
  function stamp(i, w, yaw, distance) {
    const before = last[i],
      delta = before ? Math.hypot(before.x - w.x, before.z - w.z) : 0;
    if (before && delta < 0.068) return;
    const point = (sign) => {
      const x = w.x + sign * 0.137 * Math.cos(yaw),
        z = w.z - sign * 0.137 * Math.sin(yaw);
      return [x, sand(x, z) + 0.008, z];
    };
    const after = { x: w.x, z: w.z, left: point(-1), right: point(1), d: distance };
    last[i] = after;
    if (!before || delta > 0.7) return;
    for (const [j, p] of [before, before, after, before, after, after].entries()) {
      const left = j % 2 === 0,
        k = index * 6 + j;
      vertices.setXYZ(k, ...((left ? p.left : p.right) as XYZ));
      uv.setXY(k, left ? -1 : 1, p.d);
    }
    count = Math.min(max, count + 1);
    index = (index + 1) % max;
    geo.setDrawRange(0, count * 6);
    vertices.needsUpdate = uv.needsUpdate = true;
  }
  function update(ride) {
    // A direct departure starts eight metres inside the portal. Reconstruct
    // that short approach once, ending at the actual rear contact patches.
    if (
      !last.length &&
      -ride.z === coastSegment.departureS &&
      ride.distance === 0 &&
      Math.abs(ride.x - lane(ride.z)) < 0.001
    ) {
      const { x: halfTrack, y: axle } = car.wheelOffset;
      for (let k = 70; k > 0; k--) {
        const z = ride.z + k * 0.1,
          yaw = Math.atan2(lane(z + 0.05) - lane(z - 0.05), 0.1);
        const c = Math.cos(yaw),
          s = Math.sin(yaw);
        for (const [i, w] of car.contacts.entries()) {
          if (w.front) continue;
          stamp(
            i,
            { x: lane(z) + halfTrack * w.side * c + axle * s, z: z + axle * c - halfTrack * w.side * s },
            yaw,
            -k * 0.1,
          );
        }
      }
    }
    for (const [i, w] of car.contacts.entries()) if (!w.front) stamp(i, w, ride.yaw, ride.distance);
  }
  return { reset, update };
}
