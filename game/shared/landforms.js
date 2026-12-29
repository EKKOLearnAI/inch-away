import { smooth } from './lib.js';

// A high saddle and a low shoulder share a crest. Keep the two flanks
// asymmetric, with a long spur and short rock face instead of a conical peak.
export function summitDistance(dx, dz, warp, px, pz) {
  const a = 0.73 * Math.sin(px * 1.63 + pz * 0.39);
  const u = dx + a * dz + 0.74 * warp;
  const v = dz - a * 0.5 * dx - 0.28 * warp;
  const cross = Math.sqrt(u * u + 8) - 2.8;
  const spine = Math.sqrt(v * v + 30) - 5.45;
  return Math.max(cross * 0.94, spine * 0.84) + 0.35 * Math.min(cross, spine) + 0.15 * u - 0.108 * v;
}

// Spreading bedrock and short ravines across the outside of bends. No
// change under the car, the lookout or the turbine pads.
export function ridgeFace(x, z, u, n, knoll) {
  const d = Math.abs(u);
  if (d <= 5.2 || d >= 34) return 0;
  const edge = smooth(5.2, 13, d) * (1 - smooth(23, 34, d)) * (1 - smooth(0.1, 1.04, knoll));
  const stratum = z + 0.33 * u + 1.38 * n(x * 0.078, z * 0.07);
  const apron = n(x * 0.017 + 2.8, stratum * 0.043);
  const fault = Math.abs(n(x * 0.042, stratum * 0.095 + 3));
  const rib = 0.44 - Math.abs(n(0.087 * x, 0.207 * stratum));
  const eroded = smooth(0.35, 0.04, fault) * (0.46 + 0.54 * smooth(-0.5, 0.53, apron));
  const bedding = 0.39 * x + 0.153 * stratum + 0.31 * apron;
  const band = Math.tanh(2.7 * Math.sin(bedding)) * smooth(0.36, 0.86, fault + 0.22 * apron);
  return edge * (3.19 * apron + 1.65 * rib - 2.36 * eroded + 1.1 * band + 0.39 * n(0.25 * x, 0.39 * z));
}

// The road beyond the portal needs a low bed only inside its own corridor.
// Preserve the lake shore elsewhere, then lift two successive headlands.
// The skyline dips directly behind the falls.
export function bayRanges(x, s, center, h, n) {
  const clear = 1 - smooth(29, 77, Math.abs(x - center));
  const shore = smooth(1397, 1450, s);
  const d = Math.hypot((x - 34) * 0.96, (s - 1401) * 0.88);
  const strength = smooth(1400, 1460, s) * (1 - smooth(165, 268, Math.abs(x - 34)));
  if (strength > 0) {
    const y = n(x * 0.018, s * 0.015),
      wave = n(x * 0.042 + 2, s * 0.037),
      ripple = n(0.119 * x, 0.1 * s);
    const r = d + 6 * y + 2.6 * wave;
    const foot = smooth(79, 99, d);
    const saddle = smooth(7, 102, Math.abs(x - 65 + 0.45 * (s - 1428)));
    const point = (c, w) => Math.max(0, 1 - Math.abs(r - c) / w);
    const shoulder = point(108, 32) * (7 + 11 * saddle + 4 * y);
    const hill = point(153, 55) * (16 + 24 * saddle + 9 * y);
    const divide = point(233, 102) * (31 + 33 * saddle + 12 * y);
    const ribs = 4.5 * (0.44 - Math.abs(n(0.039 * x + 0.021 * s, 0.012 * s))) + 2.25 * wave + 0.72 * ripple;
    const inland = 31.8 + Math.max(shoulder, hill, divide) + ribs + 2.3 * y;
    h += (inland - h) * strength * foot;
  }
  return h - Math.max(0, h - 18) * shore * clear;
}

// The albedo changes with exposure. Long joints cross the short bedding
// fractures, with world-space scale on the sloping road mesh and remote tiles.
export const slopeShader = `
    float exposure=face*smoothstep(3.,7.,shore);
    if(exposure>.001){
      vec2 uv=vec2(dot(p,vec2(.59,.81)),y+.22*p.x-.13*p.y);
      float bed=uv.y+1.32*stain+.47*rock+.82*seam+.36*sin(.73*uv.x+uv.y*.35);
      float joints=texture2D(stone,vec2(uv.x*.36+bed*.084,bed*.061)).g;
      float fault=texture2D(stone,vec2(uv.x*.14-bed*.05,bed*.093)).r;
      float weathered=smoothstep(.06,.27,joints+.21*fault);
      float layer=texture2D(stone,vec2(uv.x*.176,bed*.34+fault)).r;
      float crease=abs(fract(bed*.71+.24*joints)-.52);
      float split=(1.-smoothstep(.012,.082+fwidth(bed),crease))*smoothstep(.035,.21,layer)*(1.-smoothstep(.10,.34,fwidth(bed)));
      vec3 slate=mix(vec3(.056,.063,.074),vec3(.286,.245,.187),smoothstep(.053,.35,joints+.56*layer));
      float base=.54+1.46*rock+.72*grit+.27*seam;
      vec3 rib=slate*base*(1.-.48*split)*(.57+.32*weathered+1.1*fault+.73*layer);
      float sod=smoothstep(.44,.81,n.y+fine*.92-.36*joints);
      ground=mix(ground,mix(rib,grass*(.61+fine*2.),sod),exposure*.82);
    }
`;

export const perspectiveShader = `
  // Lower valleys collect more haze than the skyline. Evaluate with the
  // length of the camera ray so these bands stay still on an orbit.
  float vista=smoothstep(205.,272.,-eyePosition.z)*(1.-grove);
  if(vista>0.){
    vec3 world=worldFromEye*v+eyePosition;
    float depth=length(v);
    float pool=1.-smoothstep(23.,82.,world.y);
    float layers=.11*smoothstep(44.,171.,depth)*(.29+.71*pool)
                 +.121*smoothstep(140.,364.,depth)+.197*smoothstep(334.,635.,depth);
    float beyond=bay*smoothstep(110.,288.,depth);
    density=1.-(1.-density)*(1.-vista*layers)*(1.-.39*beyond);
    mist=mix(mist,mix(vec3(.25,.41,.61),vec3(.56,.71,.84),pool),vista*.18);
  }
`;
