import * as T from 'three';
import { col, geometry, mesh, pick, rand, setSeed, smooth, TAU, vec } from '../../shared/lib.ts';
import { skyUniforms } from '../../shared/sky.ts';
import { weatherNoise } from '../../shared/outdoor.ts';
import { n } from '../../segment-02/src/ground.ts';
import { Twigs, grove, botanicalMaterial } from './botany.ts';
import { treeMaterial } from './foliage.ts';
import { maple, golds, greens } from './gardens.ts';
import { islands, shelves } from './springs.ts';

function cliff(maps) {
  return new T.ShaderMaterial({
    uniforms: {
      stone: { value: maps.mossy_rock_diff },
      soil: { value: maps.mud_forest_diff },
      sun: skyUniforms.solarDir,
      directSun: skyUniforms.directSun,
      weather: skyUniforms.atmosphere,
    },
    vertexShader: `
      varying vec3 pos,N,rock;
      void main(){
        pos=position; N=normal; rock=color;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    vertexColors: true,
    fragmentShader: `
      varying vec3 pos,N,rock;
      uniform sampler2D stone,soil;
      uniform vec3 sun;
      uniform float directSun;
      uniform vec4 weather;
      ${weatherNoise}
      void main(){
        vec3 face=normalize(cross(dFdx(pos),dFdy(pos)));
        vec3 norm=normalize(mix(N,face,.68));
        // Tilted beds cut through neighbouring blocks. Joints run down the
        // cliff and collect damp streaks beneath the lip of the spring.
        vec2 p=vec2(pos.x*.91-pos.z*.42, pos.y + .077*pos.z);
        vec2 uv=p+vec2(.054*p.y,-.18*p.x);
        float up=smoothstep(.52,.93,norm.y);
        uv=mix(uv,pos.xz,up);
        float grit=texture2D(stone,uv*.51+pos.z*.19).r;
        float grain=texture2D(stone,uv*vec2(.29,.116)).g;
        float fleck=texture2D(soil,pos.xz*.31+pos.y*.19).g;
        float strata=patchNoise(uv*vec2(.26,.58)+grain*.63);
        float joint=patchNoise(uv*vec2(1.4,.14)+grit*.48);
        float split=patchNoise(uv*vec2(.117,1.26)+grain*.32+.54*joint);
        float fissure=patchNoise(uv*vec2(3.8,.54)+.52*strata+grain*.55);
        float seam=smoothstep(.01,.083,abs(split-.43)) * smoothstep(.0,.076,abs(fissure-.37));
        float exposed=rock.x*(.24+.69*joint+.35*strata+.37*fissure)*(.47+.53*seam);
        float wet=rock.z*(.49+.51*joint);
        vec3 slate=mix(vec3(.066,.083,.109),vec3(.36,.318,.27),smoothstep(.26,.85,joint*.38+strata*.44+grain));
        slate*=.34+2.34*grain+1.02*grit;
        vec3 moss=mix(vec3(.023,.055,.023),vec3(.19,.269,.061),smoothstep(.094,.38,fleck+grain));
        float green=smoothstep(.49,.79,rock.y+.36*norm.y+fleck+.29*joint-.14*strata);
        vec3 albedo=mix(slate,moss,green)*mix(vec3(1.),vec3(.25,.42,.53),wet);
        float light=max(0.,dot(norm,sun))*directSun;
        float sky=clamp(.51+.49*norm.y,.0,1.);
        float bounce=max(0.,dot(norm,normalize(vec3(-.73,.44,.65))));
        vec3 diffuse=vec3(.098,.142,.23)+vec3(.24,.34,.45)*sky;
        diffuse+=(vec3(.93,.85,.72)*bounce*bounce+vec3(.81,.72,.61)*light)*(1.-weather.x*.64);
        gl_FragColor=vec4(albedo*diffuse*exposed,1.);
      }`,
  });
}

// Reuse the rim and bowl triangles at water level. The banks occlude the
// shallows, even in coves where a rectangular water plane would protrude.
function pool(parent, xyz, faces, uv, clock) {
  const spring = new T.ShaderMaterial({
    uniforms: { clock, weather: skyUniforms.atmosphere },
    vertexShader: `
      varying vec2 flow; varying vec3 pos;
      void main(){
        flow=uv; pos=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 flow; varying vec3 pos; uniform float clock; uniform vec4 weather;
      ${weatherNoise}
      void main(){
        float current=smoothstep(.4,1.,flow.y);
        vec2 p=pos.xz;
        float eddy=patchNoise(p*.75-vec2(.11,.24)*clock);
        float ripple=patchNoise(p*vec2(2.,6.)+eddy*2.-clock*vec2(.46,1.3));
        float sky=pow(1.-max(0.,normalize(cameraPosition-pos).y),3.);
        float shelf=smoothstep(.19,.78,length(flow-vec2(.04,.12))+.18*(eddy-.5));
        vec3 c=mix(vec3(.003,.058,.098),vec3(.025,.25,.219),shelf);
        c*=.5+eddy+.39*ripple;
        c+=vec3(.42,.73,.94)*(.54*sky+smoothstep(.77,.985,ripple)*.45);
        float rapids=patchNoise(vec2(flow.x*54.,flow.y*38.-clock*4.1)+ripple);
        c+=current*vec3(.59,.98,1.)*smoothstep(.56,.98,rapids+.14*current);
        gl_FragColor=vec4(c*(1.-.45*weather.x),1.);
      }`,
  });
  mesh(parent, geometry(xyz, faces, null, uv), spring, 0, 0, 0, false).name = '岛顶泉潭';
}

// A single indexed surface per island. Each ring proceeds from the foot
// up to the rim, then inwards across the basin. Extra outcrops use the
// same bedding coordinates, with dark contact edges at their bases.
function ledge(parent, material, isle, index, plants, ivy, clock) {
  const { at, rx, rz, depth, width } = isle;
  const seed = 17 + index * 93.8;
  const radius = (a) => {
    const u = Math.cos(a),
      v = Math.sin(a);
    const rough =
      0.119 * n(seed + u * 1.87, v * 1.74) +
      0.074 * n(seed + u * 4.5, v * 4.6) +
      0.032 * n(seed + u * 10, v * 11);
    return 1 + rough * (width && v > 0 ? smooth(0.1, 0.36, Math.abs(u)) : 1);
  };
  const top = (u, v) => {
    const rise = 0.083 * n(u * 1.74 + seed, v * 1.83) + 0.036 * n(u * 5.1, v * 4.13) - 0.054 * u - 0.052 * v;
    if (!width) return rx * rise;
    const bowl = Math.hypot((u - 0.043) * 1.72, (v - 0.08) * 1.47) + 0.11 * n(u * 5, v * 6);
    const channel = Math.abs(u * rx) / width;
    const bank = smooth(0.81, 1.13, bowl) * (1 - smooth(0.42, 0.74, v) * (1 - smooth(0.43, 0.82, channel)));
    const bed = -0.044 + 0.042 * smooth(0.72, 0.96, v);
    return rx * (bed + bank * (0.082 + Math.max(-0.019, rise)));
  };
  const xyz = [],
    colors = [],
    faces = [];
  function vertex(u, h, v, light, moss, count, j, i) {
    const k = xyz.length / 3;
    const p = at(u * rx, h, v * rz);
    xyz.push(p.x, p.y, p.z);
    const wet = width ? smooth(0.23, 0.71, v) * (1 - smooth(0.35, 1.35, Math.abs(u * rx) / width)) : 0;
    colors.push(light, moss, wet);
    if (j) {
      const next = k + (i === count - 1 ? 1 - count : 1);
      faces.push(k - count, k, next, k - count, next, next - count);
    }
  }
  const profile = [
    [1, 0],
    [0.94, 0.21],
    [0.865, 0.37],
    [0.83, 0.46],
    [0.78, 0.55],
    [0.74, 0.62],
    [0.67, 0.65],
    [0.641, 0.63],
    [0.625, 0.7],
    [0.51, 0.72],
    [0.38, 0.78],
    [0.354, 0.81],
    [0.33, 0.8],
    [0.259, 0.83],
    [0.16, 0.86],
    [0.095, 0.92],
    [0.063, 0.9],
    [0.034, 0.988],
    [0.009, 1],
    [0, 0.964],
  ];
  for (let i = 1; i <= 16; i++) profile.push([0, 0.964 * (1 - i / 16)]);
  const count = index ? 64 : 168;
  const pond = [],
    surface = [],
    coords = [],
    pockets = [];
  for (const [j, [t, r]] of profile.entries()) {
    for (let i = 0; i < count; i++) {
      const a = (TAU * i) / count,
        c = Math.cos(a),
        s = Math.sin(a);
      const groove = n(c * 12 + seed + t, s * 12 - t * 0.61);
      const tooth = n(c * 4 + seed, s * 4);
      const fracture = n(c * 8 + t * 7, s * 9 + seed + t * 8);
      const edge = smooth(0, 0.136, t);
      const radiusHere = r * (radius(a) + edge * (0.074 * groove + 0.045 * fracture + 0.058 * tooth));
      const u = radiusHere * c + t * 0.13 * Math.cos(seed),
        v = radiusHere * s - t * 0.09;
      const terrace = (0.134 * tooth + 0.043 * fracture + 0.025 * groove) * edge * r;
      const h = top(u, v) * (1 - t) - depth * (t + terrace);
      const light = (0.69 + 0.31 * groove * edge + 0.15 * fracture * edge) * (1 - 0.56 * t);
      const ledge = smooth(0.36, 0.72, tooth + 0.63 * groove) * smooth(0.75, 0.41, t);
      vertex(u, h, v, light, 0.69 * (1 - smooth(0.0, 0.17, t)) + 0.49 * ledge, count, j, i);
      if (!index && t > 0.14 && ledge > 0.61 && groove > 0.22 && i % 3 === 0 && j % 2 === 0) {
        pockets.push([u, h, v]);
      }
      if (width && t === 0) {
        const k = pond.length / 3;
        pond.push(...at(u * rx, 0, v * rz).toArray());
        coords.push(u, v);
        if (k >= count) {
          const next = k + (i === count - 1 ? 1 - count : 1);
          surface.push(k - count, k, next, k - count, next, next - count);
        }
      }
    }
  }
  if (width) pool(parent, pond, surface, coords, clock);

  // Fractured buttresses, with much smaller fragments on the shelves.
  function block(u, v, h, w, deep, height, cover) {
    const turn = rand(0, TAU),
      tilt = rand(-0.18, 0.16);
    const sides = 7,
      shape = Array.from({ length: sides }, () => rand(0.73, 1.21));
    const steps = [
      [1, 0],
      [0.89, 0.58],
      [0.76, 0.75],
      [0.44, 1],
      [0.29, 0.91],
      [0.085, 0.97],
      [0.01, 0.71],
      [0, 0],
    ];
    for (const [j, [t, r]] of steps.entries()) {
      for (let i = 0; i < sides; i++) {
        const a = turn + (TAU * i) / sides;
        const size = r * shape[i] * rand(0.89, 1.1);
        const du = (w * Math.cos(a) * size + tilt * t * height) / rx - ((0.48 * t * height) / depth) * u;
        const dv = (deep * Math.sin(a) * size) / rz - ((0.48 * t * height) / depth) * v;
        const y = h - height * t + r * (0.15 * du * rx + rand(-0.041, 0.041) * height);
        vertex(u + du, y, v + dv, 1.08 - 0.74 * t, cover * (1 - smooth(0, 0.35, t)), sides, j, i);
      }
    }
  }
  function bush(u, h, v, size, trail) {
    const origin = at(u * rx, h - 0.09 * size, v * rz);
    const leaf = col(pick([0x567032, 0x416237, 0x31513b, 0x526d22]));
    const pale = leaf.clone().multiplyScalar(1.42);
    for (let k = 0; k < 27; k++) {
      const a = k * 2.4;
      const tip = origin
        .clone()
        .addScaledVector(vec(Math.cos(a), rand(-0.28, 0.71), Math.sin(a)), size * rand(0.39, 1));
      ivy.fan(origin, tip, size * rand(0.055, 0.123), pale, leaf, size * rand(0.083, 0.34));
    }
    if (!trail) return;
    for (let j = 0; j < 4; j++) {
      const length = rand(0.043, 0.243) * depth * (0.74 + 0.3 * Math.sin(17 * u + 11 * v));
      let p = origin.clone();
      for (let k = 0; k < 10; k++) {
        const a = rand(0, TAU);
        const reach = k === 0 ? size * 0.69 : size * 0.077;
        const q = p.clone().add(vec(reach * Math.cos(a), -length * 0.1, reach * Math.sin(a)));
        ivy.branch(p, q, 0.018 * size, 0.012 * size, leaf, null, 3);
        ivy.fan(
          p,
          q.clone().add(vec(size * 0.155 * Math.cos(a), -0.08, size * 0.155 * Math.sin(a))),
          0.074 * size,
          pale,
          leaf,
          0.026,
        );
        p = q;
      }
    }
  }
  const columns = index ? 28 : 123;
  for (let j = 0; j < columns; j++) {
    const a = (TAU * (j + rand(0.03, 0.9))) / columns;
    const c = Math.cos(a),
      s = Math.sin(a);
    const tier = j % 3;
    const r = radius(a) * [0.864, 0.762, 0.653][tier];
    const u = c * r,
      v = s * r;
    if (width && s > 0 && Math.abs(u * rx) < width * 0.84) continue;
    const t = [rand(0.026, 0.153), rand(0.15, 0.41), rand(0.4, 0.65)][tier];
    const h = top(u, v) * (1 - t) - depth * t;
    const w = rx * rand(0.054, 0.147);
    block(u, v, h, w, w * rand(0.84, 1.18), depth * rand(0.12, 0.43), rand(0.15, 0.65));
    if (rand() < 0.68) bush(u, h, v, w * rand(0.75, 1.19), rand() < 0.27);
    if (tier === 0) {
      const rim = 0.978 * radius(a);
      const y = top(c * rim, s * rim);
      block(c * rim, s * rim, y + w * 0.17, w * 0.69, w * 0.69, w * 1.43, 0.54);
      bush(c * rim, y + w * 0.12, s * rim, w * 0.98, rand() < 0.52);
    }
  }
  for (let j = 0; j < (index ? 16 : 59); j++) {
    const a = rand(0, TAU),
      r = radius(a) * rand(0.42, 0.92);
    const u = r * Math.cos(a),
      v = r * Math.sin(a),
      h = top(u, v);
    if (width && h < 0.1) continue;
    const w = rx * rand(0.026, 0.088);
    if (j % 3 === 0) block(u, v, h + w * 0.46, w, w * 0.73, w * 1.3, 0.15);
    else bush(u, h, v, w, false);
  }
  if (width) {
    for (const side of [-1, 1]) {
      const u = (side * width * 0.64) / rx;
      block(u, 0.95, 0.26, width * 0.19, width * 0.27, depth * 0.16, 0.31);
      bush(u, 0.28, 0.95, width * 0.22, true);
    }
    block((width * 0.195) / rx, 0.972, 0.026, width * 0.074, width * 0.135, 1.28, 0.12);
  }
  if (!index) {
    // Long, uneven shelves interrupt the radial outline. The inset foot of
    // each spur overlaps the island; the tips remain above the spray.
    for (const [u, v, y, w, length] of shelves) {
      block(u, v, y, w, w * 0.82, length, 0.98);
      const side = Math.sign(u);
      for (let i = 0; i < 4; i++) {
        const du = u + (side * w * (0.24 + 0.14 * i)) / rx;
        const dv = v + (w * rand(0.16, 0.47)) / rz;
        const h = y - length * rand(0.03, 0.21);
        block(du, dv, h, w * 0.39, w * 0.38, length * rand(0.49, 1.03), 0.91);
        bush(du, h, dv, w * rand(0.34, 0.67), true);
      }
      // Exposed roots curl over each lip, then fork into hanging strands.
      const wood = col(0x674130),
        moss = col(0x718239);
      for (let i = 0; i < 6; i++) {
        const a = 0.3 + i * 0.22;
        const origin = at(u * rx, y - w * 0.14, v * rz);
        let tip = origin;
        const reach = w * rand(0.96, 1.29),
          fall = rand(0.37, 0.92) * length;
        for (let k = 1; k <= 12; k++) {
          const t = k / 12;
          const d = reach * smooth(0, 0.29, t);
          const q = origin
            .clone()
            .add(
              vec(
                side * d * Math.cos(a) + 0.17 * Math.sin(t * 9 + i),
                -fall * t * t,
                d * Math.sin(a) + 0.16 * Math.sin(t * 14 + i),
              ),
            );
          const r = 0.126 * (1 - t);
          ivy.branch(tip, q, r + 0.026, r + 0.016, wood, moss, 5);
          if (k === 7 || k === 10) {
            const end = q.clone().add(vec(side * rand(0.09, 0.41), -rand(0.51, 1.37), 0.12));
            ivy.branch(q, end, r, 0.009, wood, null, 4);
          }
          tip = q;
        }
      }
    }
  }
  const ground = mesh(parent, geometry(xyz, faces, colors), material, 0, 0, 0, false);
  ground.name = index ? '浮岩' : '云上林岛';

  function tree(u, v, w, h, kind) {
    const p = at(u * rx, top(u, v) - 0.12, v * rz);
    plants[kind].push([p.x, p.y, p.z, w, h, rand(0, TAU), col(0xfff3df), rand(-0.19, 0.21)]);
  }
  if (!index) {
    tree(-0.66, 0.29, 10.6, 6.71, 0);
    tree(0.67, -0.18, 5.7, 4.3, 1);
    tree(0.79, 0.07, 4.2, 3.1, 2);
    tree(-0.81, -0.16, 4.6, 3.4, 1);
  } else if (index === 1) {
    tree(0.62, -0.24, 4.1, 3.4, 1);
    tree(0.39, -0.56, 3.1, 2.3, 2);
  } else if (index === 2 || index === 4) {
    tree(-0.4, -0.39, rx * 0.84, rx * 0.73, 1);
    tree(-0.12, 0.11, rx * 0.58, rx * 0.63, 1);
    tree(0.37, 0.06, rx * 0.51, rx * 0.42, 2);
  }
  for (const [u, h, v] of pockets) {
    // Low, spreading crowns grow from cracks that open onto a shelf.
    const p = at(u * rx, h, v * rz);
    const size = rand(0.83, 2.47);
    plants[1].push([p.x, p.y - 0.19, p.z, size, size * 0.58, rand(0, TAU), col(0xbace9c), rand(-0.39, 0.46)]);
  }
}

export function archipelago(parent, maps, clock) {
  setSeed(82039);
  const material = cliff(maps);
  const plants = [[], [], []],
    ivy = new Twigs();
  islands.forEach((isle, i) => ledge(parent, material, isle, i, plants, ivy, clock));
  setSeed(34851);
  const foliage = treeMaterial(maps);
  const bronze = [0xa5390d, 0xe26313, 0xffa60e, 0xffce39, 0xffef86];
  for (const [i, palette] of [bronze, greens, golds].entries()) {
    grove(parent, i ? '浮岛枫树' : '金叶树', maple(palette, i !== 0), foliage, plants[i], false);
  }
  mesh(parent, ivy.build(), botanicalMaterial(), 0, 0, 0, false).name = '崖边灌木与藤蔓';
}
