import * as T from 'three';
import { mesh, group, vec, geometry, rand, TAU } from '../../shared/lib.ts';
import { skyUniforms } from '../../shared/sky.ts';
import { weatherNoise } from '../../shared/outdoor.ts';
import { section } from '../../segment-03/src/route.ts';
import { jets, spray } from '../../segment-03/src/cascades.ts';
import { height } from '../../segment-02/src/ground.ts';
import { courses, brook, streamWidth, waterY } from './valley.ts';
import { falls } from './path.ts';

// Keep the running water below the banks. In the opposite bank a short
// plunge pool uses the same shader but radial ripples around the impact.
function stream(parent, environment, clock) {
  const water = new T.ShaderMaterial({
    uniforms: {
      clock,
      localScene: environment,
      weather: skyUniforms.atmosphere,
      solar: skyUniforms.solarDir,
      directSun: skyUniforms.directSun,
    },
    vertexShader: `
      varying vec3 wp;
      varying vec2 bed;
      void main(){
        wp=position;
        bed=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
    fragmentShader: `
      uniform float clock;
      uniform samplerCube localScene;
      uniform vec4 weather;
      uniform vec3 solar;
      uniform float directSun;
      varying vec3 wp;
      varying vec2 bed;
      ${weatherNoise}
      void main(){
        vec2 flow=wp.xz-vec2(.044, .74)*clock;
        float wave=patchNoise(flow*vec2(4.,9.));
        float grain=patchNoise(flow*vec2(13.,27.)+wave*2.);
        float bank=1.-smoothstep(.64,1.18,abs(bed.x));
        vec3 normal=normalize(vec3((grain-.5)*.11,1.,(wave-.5)*.07+sin(wp.x*4.-clock*2.)*.056));
        vec3 ray=reflect(normalize(wp-cameraPosition),normal);
        vec4 tree=textureCube(localScene,ray);
        vec3 sheen=tree.rgb+(1.-tree.a)*vec3(.47,.56,.43);
        vec3 gravel=mix(vec3(.068,.104,.045),vec3(.022,.126,.109),bank)*(.49+.61*patchNoise(wp.xz*9.));
        float grazing=1.-abs(ray.y);
        vec3 surface=mix(gravel,sheen,.13+.44*grazing*grazing);
        surface+=vec3(1.6,1.4,.91)*pow(max(0.,dot(ray,solar)),220.)*(1.-weather.x)*directSun;
        float rim=smoothstep(.9,1.,grain+.09*wave);
        surface+=vec3(.14,.18,.16)*rim;
        gl_FragColor=vec4(surface*(1.-.39*weather.x),1.);
      }`,
  });
  for (const [start, end] of courses) {
    for (let lo = start; lo < end; lo += 21) {
      const pts = [],
        faces = [],
        uv = [];
      const last = Math.min(end, lo + 21);
      for (let j = 0; j <= (last - lo) * 8; j++) {
        const s = lo + j / 8,
          p = section(s);
        for (let i = -8; i <= 8; i++) {
          const u = i * 0.19;
          const k = pts.length / 3;
          pts.push(p.x + (brook(s) + streamWidth(s) * u) * p.width, waterY(s), -s);
          uv.push(u, s);
          if (j && i > -8) faces.push(k - 18, k - 17, k, k - 18, k, k - 1);
        }
      }
      mesh(parent, geometry(pts, faces, null, uv), water, 0, 0, 0, false).name = '林间溪流';
    }
  }
}

export function waters(parent, environment, clock) {
  stream(parent, environment, clock);
  return falls.map((s, index) => {
    const p = section(s);
    const lip = p.x + 6.93 * p.width;
    const drop = [7.8, 5.3, 9.37, 11.3][index];
    const reach = 1.82;
    const y = height(lip - reach, -s) + 0.12;
    const at = (u, h, v) => vec(lip - v, y + drop + h, -s + u);
    const f = {
      width: [1.16, 0.87, 1.3, 2.1][index],
      drop,
      flight: Math.sqrt((2 * drop) / 9.81),
      drift: 0.08,
      reach,
      rz: 0,
      at,
      impact: at(0.08, -drop, reach),
    };
    const root = group(parent);
    root.name = '苔壁悬瀑';
    jets(root, f, clock, '林间瀑布');
    spray(root, clock, [f]);
    function bank(rock, cluster) {
      for (let j = 0; j < 21; j++) {
        const a = (j - 10) * 0.54;
        const h = drop * (1 - 0.48 * Math.abs(a / 5)) + 0.41 * Math.sin(1.7 * a);
        rock(lip + 2.02 + rand(0.17, 1.18), y + h * 0.23, -s + a, 2.26, h * 1.12, 0x78834b);
        cluster(lip + 2.2, y + h, -s + a, rand(0.49, 0.92));
        if (Math.abs(a) < 1.35) continue;
        const r = rand(1.15, 1.86);
        rock(lip + 1.09, y + h * 0.1, -s + a, r * 0.83, h * rand(0.53, 0.8), 0x657e39);
        cluster(lip - 0.53, y + h * 0.43, -s + a, 0.42);
      }
      rock(lip + 0.82, y + drop - 0.72, -s, 1.37, 1.06, 0x858450);
      for (let i = 0; i < 30; i++) {
        const a = rand(0, TAU),
          r = rand(0.36, 1.16);
        rock(lip - reach + Math.cos(a) * 1.36, y - 0.21, -s + 1.6 * Math.sin(a), r, r, 0x657835);
      }
    }
    return { s, bank };
  });
}

// A lantern has a stationary amber halo. A firefly flashes, coasts and
// changes course. Positions are fixed in the valley, even when reversing.
export function motes(parent, lights, clock) {
  const swarm = lights.map(([x, y, z, r]) => [x, y, z, rand(0, TAU), r, 1, 0]);
  for (let i = 0; i < 4870; i++) {
    const s = rand(1373, 1843),
      p = section(s);
    const high = i % 3 === 0,
      sign = i % 2 === 0 ? 1 : -1;
    const bank = sign * (2.55 + 0.73 * Math.sin(s * 0.3 + sign) + rand(-1.25, 2.65));
    const x = p.x + (high ? rand(-8.6, 8.6) : bank);
    const ground = Math.max(p.y, height(x, -s));
    const y = ground + (high ? rand(2.8, 9.7) : 0.58 + rand() ** 1.65 * 3.35);
    swarm.push([x, y, -s, rand(0, TAU), 0.038 + 0.071 * rand() ** 2, 0, rand()]);
  }
  swarm.sort((a, b) => b[2] - a[2]);
  const g = new T.BufferGeometry();
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      swarm.flatMap((p) => p.slice(0, 3)),
      3,
    ),
  );
  g.setAttribute(
    'life',
    new T.Float32BufferAttribute(
      swarm.flatMap((p) => p.slice(3)),
      4,
    ),
  );
  const screen = { value: 720 };
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { clock, weather: skyUniforms.atmosphere, screen },
    vertexShader: `
      uniform float clock,screen;
      uniform vec4 weather;
      attribute vec4 life;
      varying vec3 hue;
      varying vec3 light;
      void main() {
        vec3 p=position;
        float phase=life.x, lamp=life.z, seed=life.w;
        float t=clock*(.49+.51*seed)+phase;
        float energy=.32+.03*sin(t*.82);
        if(lamp<.5) {
          float sweep=t+.51*sin(1.19*t+phase)+.21*cos(.72*t);
          p+=vec3(.54*sin(sweep)+.13*sin(2.46*t),.25*cos(sweep*1.28)+.08*sin(3.1*t+phase),.56*cos(sweep*.8+phase));
          // Staggered rise, afterglow and an occasional second flash.
          float beat=fract(clock*(.26+.32*seed)+phase+.033*sin(t*1.84));
          float flash=smoothstep(.0,.11,beat)*(1.-smoothstep(.13,.52,beat));
          float echo=smoothstep(.37,.46,beat)*(1.-smoothstep(.47,.69,beat));
          energy=.038+.96*flash+.42*echo*smoothstep(.32,.77,seed);
          energy*=(.65+.35*seed)*(1.-.54*weather.x+.27*weather.z);
        }
        vec4 v=viewMatrix*vec4(p,1.);
        float d=length(v.xyz);
        float fade=smoothstep(.95,3.05,d)*(1.-smoothstep(19.,43.,d));
        float scale=clamp(screen/720.,.58,2.);
        float projected=life.y*projectionMatrix[1][1]*screen/max(-v.z,1.);
        float size=lamp>.5?clamp(projected*1.19,4.,122.):clamp(projected*1.74,8.*scale,42.*scale);
        float core=clamp(projected*.13,1.55*scale,3.65*scale);
        float defocus=1.-smoothstep(1.,6.5,d);
        core*=1.+.63*defocus;
        hue=mix(vec3(1.,.434,.061),vec3(.96,.87,.237),seed*seed);
        light=vec3(energy*fade,core/size,lamp);
        gl_PointSize=size;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: `
      varying vec3 hue,light;
      void main() {
        vec2 q=gl_PointCoord*2.-1.;
        float d2=dot(q,q);
        float rim=1.-smoothstep(.54,1.,d2);
        float core=exp(-d2/(light.y*light.y));
        vec3 pearl=mix(hue,vec3(1.,.98,.74),.43);
        vec3 glow=hue*(.159*exp(-4.5*d2)+.7*exp(-33.*d2));
        vec3 insect=glow+pearl*(4.35*core);
        vec3 lamp=hue*(.62*exp(-4.*d2)+1.34*exp(-31.*d2));
        gl_FragColor=vec4(mix(insect,lamp,light.z)*light.x*rim,1.);
      }`,
  });
  const fireflies = new T.Points(g, m);
  fireflies.name = '林间萤火';
  fireflies.renderOrder = 5;
  const size = new T.Vector2();
  fireflies.onBeforeRender = (renderer) => {
    screen.value = renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(size).y;
  };
  parent.add(fireflies);
  const at = (s) => {
    let a = 0,
      b = swarm.length;
    while (a < b) {
      const i = (a + b) >>> 1;
      if (-swarm[i][2] < s) a = i + 1;
      else b = i;
    }
    return a;
  };
  return (s) => {
    // Include the camera arm and a flight radius beyond the fading end.
    const first = at(s - 56),
      end = at(s + 56);
    g.setDrawRange(first, end - first);
    fireflies.visible = end > first;
  };
}
