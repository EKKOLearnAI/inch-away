import { carSnow, surface } from './accumulation.ts';
import { skyUniforms } from './sky.ts';
import * as T from 'three';
import { clamp } from './lib.ts';

// One repeating spray tile. Keep its seed independent of the roadside scenery.
// Each large drop has an irregular head and a thinning trail of satellites.
function sprayTile() {
  const canvas = document.createElement('canvas');
  const size = 1024;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillRect(0, 0, size, size);
  let seed = 731;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function drop(x, y, r, length, angle) {
    x = (x + size) % size;
    y = (y + size) % size;
    const d = r * length;
    const dx = x < d ? size : x > size - d ? -size : 0;
    const dy = y < d ? size : y > size - d ? -size : 0;
    ctx.beginPath();
    for (const u of dx ? [0, dx] : [0])
      for (const v of dy ? [0, dy] : [0]) {
        ctx.moveTo(x + u, y + v);
        ctx.ellipse(x + u, y + v, d, r, angle, 0, 2 * Math.PI);
      }
    ctx.fill();
  }
  for (let i = 0; i < 2400; i++) {
    const x = size * random(),
      y = size * random();
    const r = 1.4 + 11 * random() ** 6;
    const angle = -0.05 - random() * 0.89;
    const length = 1 + random() ** 3 * 2.5;
    const shade = Math.round(128 + random() * 127);
    ctx.fillStyle = 'rgb(' + shade + ',0,0)';
    drop(x, y, r, length, angle);
    for (let j = 0; j < 6; j++) {
      const along = (random() ** 3 * 6 - 1) * r * length;
      const across = (random() - 0.5) * (2 * r + Math.abs(along) * 0.47);
      drop(
        x + along * Math.cos(angle),
        y + along * Math.sin(angle) + across,
        r * (0.12 + 0.38 * random()),
        1 + random(),
        angle,
      );
    }
  }
  const tile = new T.CanvasTexture(canvas);
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.anisotropy = 4;
  return tile;
}

// Keep the original finish, including the slight tint along the bottom edge.
const originalPaint = `
  vec2 uv=vec2(panel.x+panel.z,panel.y)*1.54;
  float a=texture2D(clay,uv).r, b=texture2D(clay,uv*3.17).g;
  float dirt=smoothstep(.20,.34,a+b*1.32+(.382-panel.y)*.81);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.092,.04),dirt*.68);
  totalEmissiveRadiance+=diffuseColor.rgb*vec3(.064,.098,.003);
`;

const samples = `
  vec3 residue(vec2 st) {
    float soil=texture2D(clay,st*.83).r;
    float grain=texture2D(clay,st*3.6).r;
    float drops=texture2D(spray,st*.82+(grain-.08)*.009).r;
    float fine=texture2D(spray,st.yx*2.16).r;
    return vec3(soil,grain,max(drops,fine*.46));
  }
`;

// The car points down -Z. Spray rises behind the front wheels and collects
// on the engine cover. Blend side and end projections around the curved wings.
const body = `
  float endWeight=smoothstep(1.46,1.86,abs(panel.z));
  float rear=smoothstep(1.32,1.92,panel.z);
  vec2 sideUV=vec2(panel.z-.31*panel.y, panel.y-.44*abs(panel.x)+.21*sign(panel.x));
  vec2 endUV=vec2(panel.x, panel.y-.38*abs(panel.z));
  endUV=mat2(.84,.54,-.54,.84)*endUV*1.28;
  vec3 pattern=mix(residue(sideUV),residue(endUV),endWeight);
  float archDistance=length(vec2(abs(panel.z)-axle, panel.y-wheelRadius));
  float arch=(1.-smoothstep(.385,.56,archDistance))*smoothstep(.62,.81,abs(panel.x));
  float fan=exp(-pow(abs(panel.z+.84-(panel.y-.3)*1.55)*1.95,2.));
  float load=.94-(panel.y-.3)*1.92+.29*fan+.39*arch+.24*rear-.14*smoothstep(1.28,1.95,-panel.z);
  float reach=(1.-smoothstep(.57,.99,panel.y-.105*rear))*(.64+.36*fan+.27*rear);
`;

// Rims and tread are batched in wheel space, so deposits roll with the tyres.
const wheel = `
  vec3 pattern=residue(rimUV);
  float load=.12+.70*smoothstep(.10,wheelRadius,length(panel.xy));
  float reach=.9;
`;

const weather = `
  float soil=pattern.r, grain=pattern.g, drops=pattern.b;
  float broken=clamp((soil-.077)*4.8+(grain-.077)*2.3,-.45,.45);
  float crust=load+broken-(1.-dirtLevel)*.68-.48*metalnessFactor;
  float film=smoothstep(-.42,.59,crust);
  float caked=smoothstep(.48,.72,crust);
  float flecks=smoothstep(.13,.56,drops+.28*broken-.24*(1.-dirtLevel))*reach;
  float mud=max(caked,flecks);
  float cover=(1.-pow(1.-dirtLevel,2.35))*clamp(mix(.49*film,1.,mud),0.,1.);
  cover*=1.-.19*metalnessFactor;
  vec3 powder=vec3(.34,.215,.105);
  vec3 earth=mix(vec3(.067,.029,.012),vec3(.255,.143,.063),smoothstep(.026,.126,soil));
  vec3 deposit=mix(powder,earth,smoothstep(.24,.85,mud+.14*film))*(.65+min(grain,.21)*4.2);
  deposit*=mix(.54,1.,smoothstep(.02,.18,diffuseColor.r));
  diffuseColor.rgb=mix(diffuseColor.rgb,deposit,cover);
  totalEmissiveRadiance*=1.-cover;
  roughnessFactor=mix(roughnessFactor,.89,cover);
  metalnessFactor*=1.-cover;
`;

export function roadDirt(bodyMaterials, wheelMaterials, mudMap, axle, radius) {
  const uniforms = {
    packDepth: surface,
    rain: skyUniforms.rain,
    clay: { value: mudMap },
    spray: { value: null },
    dirtLevel: { value: 0 },
    axle: { value: axle },
    wheelRadius: { value: radius },
  };
  const coated = [];
  function finish(material, paint, rotating) {
    coated.push(material);
    material.customProgramCacheKey = () => 'road-dirt-' + paint + '-' + rotating;
    material.onBeforeCompile = (shader) => {
      const active = !!uniforms.spray.value;
      if (!active && !paint) return;
      Object.assign(shader.uniforms, uniforms);
      const coating = paint && !rotating;
      const varyings =
        (coating ? 'varying float coatUp;' : '') +
        'varying vec3 panel;\n' +
        (rotating ? 'varying vec2 rimUV;\n' : '');
      const vertex =
        '#include <begin_vertex>\npanel=position;' +
        (coating ? 'coatUp=normal.y;' : '') +
        (rotating ? 'rimUV=uv;' : '');
      shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>', vertex);
      const header = `
        uniform sampler2D clay, spray;
        uniform float dirtLevel, axle, wheelRadius, rain; uniform vec4 packDepth;
        ${active ? samples : ''}
      `;
      const surface = `
        #include <metalnessmap_fragment>
        ${paint ? originalPaint : ''}
        ${active ? (rotating ? wheel : body) + weather : ''}
        ${coating ? carSnow : ''}
      `;
      shader.fragmentShader =
        varyings + header + shader.fragmentShader.replace('#include <metalnessmap_fragment>', surface);
    };
  }
  for (const key of ['paint', 'chrome', 'tyre', 'seal']) finish(bodyMaterials[key], key === 'paint', false);
  if (bodyMaterials.skin) finish(bodyMaterials.skin, true, false);
  for (const [key, material] of Object.entries(wheelMaterials)) finish(material, key === 'paint', true);

  return (level) => {
    uniforms.dirtLevel.value = Number.isFinite(level) ? clamp(level) : 0;
    // Clean trips skip the spray texture and extra samples. Compile only once
    // on first use, then animate the level through the shared uniform.
    if (uniforms.dirtLevel.value > 0 && !uniforms.spray.value) {
      uniforms.spray.value = sprayTile();
      for (const m of coated) {
        m.defines.ROAD_DIRT = 1;
        m.needsUpdate = true;
      }
    }
  };
}
