import * as T from 'three';
import { section, snowStart, snowEnd } from './route.ts';
import type { Footfall, Walker } from '../../journey/walking.ts';

// Store compaction in road coordinates. Full-journey memory remains on the
// CPU. Only the 40 units near the tyres go to the GPU, even after reversing.
const span = 6,
  windowLength = 40,
  samplesX = 36,
  samplesS = 40;
const columns = span * samplesX,
  rows = windowLength * samplesS;
const start = snowStart - 32,
  end = snowEnd + 32;
const stride = columns * 4;
const texels = new Uint8Array(rows * stride);
const map = new T.DataTexture(texels, columns, rows, T.RGBAFormat);
map.magFilter = map.minFilter = T.LinearFilter;
map.needsUpdate = true;
const origin = { value: start };
export const driftUniforms = { snowPrints: { value: map }, printOrigin: origin };
const smooth = (a, b, t) => {
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

// Measured in scene units. The tyre radius is 0.234. Only the upper
// layer yields; both the suspension and the displaced mesh ride on the base.
const loose = 0.226,
  packed = 0.102,
  berm = 0.045,
  apron = 0.055;
export function snowCover(x, z) {
  const s = -z;
  if (s <= snowStart - 21 || s >= snowEnd + 20) return 0;
  const p = section(s);
  return (
    smooth(snowStart - 21, snowStart, s) *
    (1 - smooth(snowEnd, snowEnd + 20, s)) *
    (1 - smooth(2.52, 3.81, Math.abs(x - p.x) / p.width))
  );
}
export const undisturbed = (x, z) => loose * snowCover(x, z);
export const bearing = (x, z) => packed * snowCover(x, z);

// Pairs of long hind pads landing ahead of two staggered forepaws.
// Store a shallow dent in the same pressure field so driving over it
// replaces the print and changing the viewing angle never lifts it off the road.
function hareTracks(pixels) {
  for (const [at, dir] of [
    [978, 1],
    [1106, -1],
    [1174, 1],
  ]) {
    for (let hop = -3; hop <= 3; hop++) {
      const u = hop * 0.81 + 0.04 * Math.sin(at + hop);
      const s = at + dir * (0.43 * u + 0.047 * u * u);
      for (const [du, ds, length] of [
        [0.13, -0.09, 0.117],
        [0.16, 0.09, 0.113],
        [-0.14, -0.04, 0.069],
        [-0.23, 0.044, 0.067],
      ]) {
        const cx = u + du,
          cs = s + ds + dir * 0.43 * du;
        const row = Math.floor((cs - start) * samplesS);
        const col = Math.floor((cx + span / 2) * samplesX);
        for (let j = row - 5; j <= row + 5; j++) {
          for (let i = col - 5; i <= col + 5; i++) {
            if (i < 0 || i >= columns) continue;
            const dx = (i + 0.5) / samplesX - span / 2 - cx;
            const dz = (j + 0.5) / samplesS + start - cs;
            const r = Math.hypot(dx / length, (dz - dir * 0.43 * dx) / 0.056);
            const k = j * stride + i * 4;
            pixels[k] = Math.max(pixels[k], Math.round(95 * (1 - smooth(0.4, 1, r))));
          }
        }
      }
    }
  }
}

export function snowpack() {
  let pixels,
    last = [],
    count = 0;
  function reset() {
    if (pixels) {
      pixels = null;
      Object.assign(map.image, { data: texels });
      map.needsUpdate = true;
    }
    last = [];
    count = 0;
  }
  // Lay a swept footprint, including the small round contact patch at
  // each end. Max blending keeps overlapping front and rear tyres at
  // the same bearing depth without digging through the firm base.
  function press(a, b, yaw) {
    const vx = b.x - a.x,
      vs = b.s - a.s,
      len = Math.hypot(vx, vs);
    const dx = len > 1e-6 ? vx / len : -b.direction * Math.sin(yaw);
    const ds = len > 1e-6 ? vs / len : b.direction * Math.cos(yaw);
    const lo = Math.max(0, Math.floor((Math.min(a.s, b.s) - 0.36 - start) * samplesS));
    const hi = Math.min(
      (end - start) * samplesS - 1,
      Math.ceil((Math.max(a.s, b.s) + 0.36 - start) * samplesS),
    );
    for (let j = lo; j <= hi; j++) {
      const s = start + (j + 0.5) / samplesS,
        p = section(s);
      const u0 = ((Math.min(a.x, b.x) - 0.36 - p.x) / p.width + span * 0.5) * samplesX;
      const u1 = ((Math.max(a.x, b.x) + 0.36 - p.x) / p.width + span * 0.5) * samplesX;
      const min = Math.max(0, Math.floor(u0)),
        max = Math.min(columns - 1, Math.ceil(u1));
      for (let i = min; i <= max; i++) {
        const x = p.x + ((i + 0.5) / samplesX - span * 0.5) * p.width;
        const along = (x - a.x) * dx + (s - a.s) * ds;
        const across = (x - a.x) * ds - (s - a.s) * dx;
        const front = Math.max(0, along - len, -along);
        const side = Math.abs(across);
        const idx = j * stride + i * 4;
        if (front > 0.202 || side > 0.277) continue;
        const r = Math.sqrt(across * across + front * front * 0.71);
        const pressure = 1 - smooth(0.082, 0.174, r);
        // Irregular clumps pushed to both sides stay fixed to the ground
        // when the tyres revisit a rut in the opposite direction.
        const clump = 0.17 * Math.sin(13 * x + 24 * s) + 0.21 * Math.sin(7 * x - 18 * s);
        const lip =
          (1 - smooth(0.011, 0.09, Math.abs(side - 0.192 - 0.021 * clump))) *
          (1 - smooth(0.009, 0.145, front)) *
          (0.86 + 0.35 * clump);
        const phase = (a.travel + along * b.direction - side * 0.58) * 6.2;
        const block = 1 - smooth(0.09, 0.34, Math.abs(phase - Math.round(phase)));
        const groove = smooth(0.015, 0.047, side) * (1 - smooth(0.089, 0.122, side));
        if (pressure > 0 && pressure * 255 >= pixels[idx] - 0.5) {
          pixels[idx] = Math.round(255 * pressure);
          pixels[idx + 2] = Math.round(255 * block * groove);
        }
        pixels[idx + 1] = Math.max(pixels[idx + 1], Math.round(255 * lip));
      }
    }
    count++;
  }
  // The chassis brushes the centre ridge up to the curved bumper, 0.63
  // beyond the axle. Its footprint follows body yaw, even with wheels turned.
  // This only compresses loose snow; the tread channels belong to the tyres.
  function brush(ride) {
    const c = Math.cos(ride.yaw),
      sn = Math.sin(ride.yaw);
    const extent = 1.72 * Math.abs(c) + 0.72 * Math.abs(sn);
    const reach = 1.72 * Math.abs(sn) + 0.72 * Math.abs(c);
    const first = Math.floor((-ride.z - extent - start) * samplesS);
    const lastRow = Math.ceil((-ride.z + extent - start) * samplesS);
    for (let j = first; j <= lastRow; j++) {
      const s = start + (j + 0.5) / samplesS;
      const p = section(s);
      const min = Math.max(0, Math.floor(((ride.x - reach - p.x) / p.width + span / 2) * samplesX));
      const max = Math.min(columns - 1, Math.ceil(((ride.x + reach - p.x) / p.width + span / 2) * samplesX));
      for (let i = min; i <= max; i++) {
        const dx = p.x + ((i + 0.5) / samplesX - span / 2) * p.width - ride.x;
        const ds = s + ride.z;
        const side = Math.abs(dx * c + ds * sn);
        const nose = Math.abs(ds * c - dx * sn) + 0.54 * side * side;
        const sweep = (1 - smooth(0.48, 0.67, side)) * (1 - smooth(1.46, 1.65, nose));
        const k = j * stride + i * 4 + 3;
        pixels[k] = Math.max(pixels[k], Math.round(sweep * 255));
      }
    }
  }
  // Stamp the boot into the same pressure field as the tyres. Its heel and
  // toe compress less than the car, so a step never fills a deeper rut.
  function boot(step: Footfall) {
    const c = Math.cos(step.yaw), sn = Math.sin(step.yaw);
    const row = Math.floor((-step.z - start) * samplesS);
    for (let j = row - 8; j <= row + 8; j++) {
      const s = start + (j + 0.5) / samplesS, p = section(s);
      const col = Math.floor(((step.x - p.x) / p.width + span / 2) * samplesX);
      for (let i = Math.max(0, col - 8); i <= Math.min(columns - 1, col + 8); i++) {
        const dx = p.x + ((i + 0.5) / samplesX - span / 2) * p.width - step.x;
        const ds = s + step.z;
        const u = Math.abs(dx * c + ds * sn), v = ds * c - dx * sn;
        const edge = Math.hypot(Math.max(0, u - 0.036), Math.max(0, Math.abs(v) - 0.071));
        const heel = 1 - 0.36 * (1 - smooth(0.008, 0.026, Math.abs(v + 0.038)));
        const pressure = Math.round(182 * heel * (1 - smooth(0.021, 0.065, edge)));
        const k = j * stride + i * 4;
        if (pressure > pixels[k]) {
          pixels[k] = pressure;
          pixels[k + 2] = Math.round(pressure * smooth(0.2, 0.8, Math.cos(87 * v - u * 20)));
        }
        const lip = 1 - smooth(0.006, 0.036, Math.abs(edge - 0.068));
        pixels[k + 1] = Math.max(pixels[k + 1], Math.round(lip * 87));
      }
    }
    count++;
  }
  function update(ride, wheels, walker?: Walker, step?: Footfall) {
    const observer = walker ?? ride;
    if (!observer || -observer.z < start + 2 || -observer.z > end - 2) {
      last = [];
      return;
    }
    const s = -observer.z;
    if (!pixels) {
      pixels = new Uint8Array((end - start) * samplesS * stride);
      hareTracks(pixels);
    }
    const from = Math.max(
      start,
      Math.min(end - windowLength, Math.floor((s - windowLength * 0.5) * 4) * 0.25),
    );
    let dirty = from !== origin.value;
    if (step && snowCover(step.x, step.z) > 0) {
      boot(step);
      dirty = true;
    }
    for (const [i, w] of (walker ? [] : wheels).entries()) {
      const a = last[i];
      const b = {
        x: w.x,
        s: -w.z,
        side: w.side,
        travel: ride.distance ?? 0,
        direction: ride.speed < 0 ? -1 : 1,
      };
      const step = a ? Math.hypot(a.x - b.x, a.s - b.s) : Infinity;
      if (step < 0.009) continue;
      // No streak between two camera cuts, or when changing episode.
      press(step < 0.84 ? a : b, b, ride.yaw + (w.front ? ride.steer : 0));
      last[i] = b;
      dirty = true;
    }
    if (dirty) {
      if (!walker) brush(ride);
      origin.value = from;
      const offset = (from - start) * samplesS * stride;
      Object.assign(map.image, { data: pixels.subarray(offset, offset + rows * stride) });
      map.needsUpdate = true;
    }
  }
  // Diagnostics use the exact same cells as the displaced mesh.
  function sample(x, z) {
    const p = section(-z);
    const i = Math.floor(((x - p.x) / p.width + span * 0.5) * samplesX);
    const j = Math.floor((-z - start) * samplesS);
    if (!pixels || i < 0 || i >= columns || j < 0 || j >= (end - start) * samplesS) return [0, 0, 0, 0];
    const k = j * stride + i * 4;
    return [pixels[k], pixels[k + 1], pixels[k + 2], pixels[k + 3]].map((c) => c / 255);
  }
  function rise(x, z) {
    const cover = snowCover(x, z);
    if (!cover) return 0;
    const [pressure, lip, tread, belly] = sample(x, z);
    return (
      cover * ((loose - apron * belly + berm * lip) * (1 - pressure) + packed * pressure + 0.006 * tread)
    );
  }
  return {
    rise,
    reset,
    update,
    sample,
    get stamps() {
      return count;
    },
  };
}

export const driftShader = `
  uniform sampler2D snowPrints;
  uniform float printOrigin;
  float layer(float u,float s) {
    float cold=smoothstep(${snowStart - 21}.,${snowStart}.,s)*(1.-smoothstep(${snowEnd}.,${snowEnd + 20}.,s));
    return cold*(1.-smoothstep(2.52,3.81,abs(u)));
  }
  vec4 footprint(float u,float s){
    vec2 coord=vec2(.5+u/${span}.,(s-printOrigin)/${windowLength}.);
    if(max(abs(coord.x-.5),abs(coord.y-.5))>=.499)return vec4(0.);
    return texture2D(snowPrints,coord)*(1.-smoothstep(.36,.495,abs(coord.y-.5)));
  }
  float snowRise(vec4 trace) {
    return mix(${loose}-${apron}*trace.a+${berm}*trace.g,${packed},trace.r)+.006*trace.b;
  }
`;
export const driftVertex = `
  float cover=layer(across.x,-position.z);
  if(cover>0.) transformed.y+=cover*snowRise(footprint(across.x,-position.z));
`;
export const driftColor = `
  float sPow=vMapUv.y*4.75;
  float snowCover=layer(vAcross,sPow);
  vec4 print=vec4(0.);
  if(snowCover>0.){
    print=footprint(vAcross,sPow);
    float compressed=print.r*(.90+.1*smoothstep(.06,.21,rock.r));
    vec3 baseIce=mix(vec3(.24,.368,.507),vec3(.132,.219,.337),print.b);
    float rim=print.g*(1.-print.r);
    diffuseColor.rgb=mix(diffuseColor.rgb,baseIce,snowCover*compressed);
    diffuseColor.rgb*=1.+snowCover*(.18*rim-.061*print.a-.15*print.r*(1.-print.r));
  }
`;
// The silhouette comes from the displaced ground. Use finer gradients for
// light along the grooves than the vertex grid alone can reproduce.
export const driftNormal = `
  // Measure the gradient in road coordinates. A grazing view of a rut
  // must not invert its lighting where a screen-space Jacobian changes sign.
  if(snowCover>.001&&print.r+print.g+print.a>.001){
    float du=snowRise(footprint(vAcross-.035,sPow))-snowRise(footprint(vAcross+.035,sPow));
    float ds=snowRise(footprint(vAcross,sPow+.035))-snowRise(footprint(vAcross,sPow-.035));
    vec2 axis=normalize(vec2(1.,vSlope));
    vec3 bump=vec3(du*axis.x,0.,ds+du*axis.y);
    normal=normalize(normal+mat3(viewMatrix)*bump*snowCover*10.1);
  }
`;
