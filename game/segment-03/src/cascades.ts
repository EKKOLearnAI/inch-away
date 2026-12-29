import * as T from 'three';
import { geometry, mesh, rand, setSeed, TAU } from '../../shared/lib.ts';
import { skyUniforms } from '../../shared/sky.ts';
import { weatherNoise } from '../../shared/outdoor.ts';
import { springs, shelves } from './springs.ts';

// Position along a jet is parameterised by flight time. The ellipse starts
// horizontal at the lip and turns with the velocity as gravity takes over.
export function jets(parent, f, clock, name = '悬泉') {
  const xyz = [],
    faces = [],
    uv = [],
    jets = [];
  const { width, drop, flight, reach, drift, rz, at } = f;
  function stream(offset, size, speed, opacity, spread, shelf?) {
    const seed = rand(0, 37);
    const [startU, startY, startV] = shelf ?? [0, 0, rz];
    const localDrop = drop + startY;
    const duration = Math.sqrt(localDrop / drop);
    const sides = size > 0.19 ? 22 : 9;
    const rows = size > 0.19 ? 76 : 46;
    for (let j = -5; j <= rows; j++) {
      const t = j / rows,
        fall = Math.max(0, t);
      const radius = width * size * (1 - 0.46 * Math.sin(2.6 * fall) + 0.84 * fall ** 3);
      const tilt = Math.atan2(2 * localDrop * fall, reach * duration * speed);
      const edge = startU + width * offset + drift * duration * duration * fall * fall + spread * fall;
      const along = startV + reach * duration * t * speed;
      const y = startY - localDrop * fall * fall;
      for (let i = 0; i < sides; i++) {
        const a = (TAU * i) / sides,
          k = xyz.length / 3;
        const r = radius * Math.sin(a) * (0.19 + 0.72 * fall);
        const u = edge + radius * Math.cos(a);
        const v = along + r * Math.sin(tilt);
        const p = at(u, y + r * Math.cos(tilt), v);
        xyz.push(p.x, p.y, p.z);
        uv.push(Math.cos(a), t);
        jets.push(seed, opacity, duration, size * width);
        if (j > -5) {
          const next = k + (i === sides - 1 ? 1 - sides : 1);
          faces.push(k - sides, next - sides, k, k, next - sides, next);
        }
      }
    }
  }
  // A stone tooth splits off the narrower fall. A few shallow channels
  // leave the rim more slowly and break apart behind the main jet.
  stream(-0.155, 0.29, 1, 0.98, -0.08);
  stream(0.341, 0.11, 0.87, 0.71, 0.27);
  stream(-0.472, 0.048, 0.71, 0.48, -0.39);
  stream(0.472, 0.039, 0.75, 0.33, 0.53);
  for (let i = 0; i < (width > 2 ? 7 : 3); i++) {
    const x = rand(-0.44, 0.097);
    stream(x, rand(0.06, 0.131), rand(0.73, 1.19), rand(0.22, 0.42), x * 1.41 + rand(-0.31, 0.46));
  }
  // Short seeps issue from mossy clefts on the front shelves. They break
  // into mist above the water rather than forming a second large plunge pool.
  if (f === springs[0]) {
    for (const [u, v, h, , , lip] of shelves) {
      if (!lip) continue;
      const shelf = [u * f.rx, h, (v + lip) * rz];
      stream(0, 0.057, 0.61, 0.73, -0.23, shelf);
      stream(0.09, 0.026, 0.51, 0.49, 0.18, shelf);
    }
  }
  const g = geometry(xyz, faces, null, uv);
  g.setAttribute('jet', new T.Float32BufferAttribute(jets, 4));
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { clock, flight: { value: flight }, weather: skyUniforms.atmosphere },
    vertexShader: `
      attribute vec4 jet;
      uniform float clock,flight;
      varying vec4 flow; varying vec3 shade;
      void main(){
        float t=max(0.,uv.y);
        float age=uv.y*flight*jet.z-clock;
        float wave=age*9.6+jet.x;
        vec3 p=position;
        float bulge=.31*sin(wave)+.14*sin(2.4*wave+uv.x*1.8);
        float scatter=t*(.036+.27*t);
        p.x+=scatter*(.51*sin(wave*1.4)+.89*sin(wave*.52));
        p.x+=uv.x*bulge*(.037+t*jet.w);
        p.z+=scatter*.69*sin(wave+jet.x*.96);
        p.y+=.041*sin(wave+uv.x*3.6)*(1.-t);
        flow=vec4(uv,age,jet.x);
        shade=vec3(jet.y,jet.z,jet.w);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      uniform vec4 weather; varying vec4 flow; varying vec3 shade;
      ${weatherNoise}
      void main(){
        float t=max(0.,flow.y);
        float x=flow.x;
        float s=flow.z;
        float seed=flow.w;
        float width=max(.25,shade.z);
        // Features advect with the water parcel. Fine striations near the
        // lip stretch into aerated, translucent clumps on the lower fall.
        vec2 p=vec2(x*width+seed,s);
        float surge=patchNoise(p*vec2(1.7,6.5));
        float roll=patchNoise(p*vec2(4.2,15.7)+2.*surge);
        float streak=patchNoise(vec2(24.*p.x+1.74*roll,p.y*9.6+.61*surge));
        float foam=patchNoise(p*vec2(22.,65.)+2.2*roll);
        float air=.32*roll+.12*streak+.32*surge+.24*foam;
        float crest=1.-smoothstep(.025,.14,abs(flow.y));
        float froth=smoothstep(.34,.78,air+.19*crest+.061*t);
        vec3 clear=mix(vec3(.027,.139,.169),vec3(.137,.221,.314),smoothstep(.0,.25,t));
        vec3 c=mix(clear,vec3(1.04,1.38,1.61),froth);
        c*=.57+.23*streak+.31*foam-.27*x;
        float silhouette=1.-smoothstep(.42,1.18,abs(x)+(.33+.85*t)*(.5-roll));
        float gaps=smoothstep(.26,.61,air+.19-.32*t+.14*shade.z);
        float opacity=shade.x*silhouette*gaps*(.57+.43*froth);
        opacity*=smoothstep(-.065,-.012,flow.y)*(1.-.32*smoothstep(.56,.99,t));
        if(shade.y<.99) opacity*=1.-smoothstep(.38,.94,t+.15*(foam-.5));
        gl_FragColor=vec4(c*(1.-.46*weather.x),opacity);
      }`,
  });
  const water = mesh(parent, g, material, 0, 0, 0, false);
  water.name = name;
  water.renderOrder = 1;
}

// Fine drops spin off the descending column and rebound above the lake.
// Static buffers and a shared clock keep both views of each droplet in sync.
export function spray(parent, clock, sources: Pick<(typeof springs)[number], 'at' | 'width' | 'impact' | 'flight' | 'drift' | 'reach' | 'rz'>[] = springs) {
  const xyz = [],
    velocity = [],
    life = [];
  for (const f of sources) {
    const size = Math.sqrt(f.width / 3);
    for (let i = 0; i < Math.round(4500 * size); i++) {
      const splash = i % 2 === 0;
      const a = rand(0, TAU);
      const speed = rand(0.7, 4.7) * size;
      const rise = rand(1.2, 6.9) * size;
      const x = rand(-0.44, 0.35) * f.width;
      const p = splash ? f.impact.clone() : f.at(x, 0, f.rz);
      if (splash) {
        p.x += x + rand(-0.61, 0.56) * size;
        p.z += rand(-1.2, 0.82) * size;
      }
      xyz.push(p.x, p.y, p.z);
      const duration = splash ? (2 * rise) / 9.81 : f.flight;
      const end = f.at(x + f.drift + rand(-1.43, 1.21) * size, 0, f.rz + rand(0.69, 1.29) * f.reach);
      velocity.push(
        splash ? Math.cos(a) * speed : (end.x - p.x) / duration,
        splash ? rise : 0,
        splash ? Math.sin(a) * speed : (end.z - p.z) / duration,
      );
      life.push(duration, rand(), rand(0.013, 0.097) * size);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute('velocity', new T.Float32BufferAttribute(velocity, 3));
  g.setAttribute('life', new T.Float32BufferAttribute(life, 3));
  g.computeBoundingSphere();
  g.boundingSphere.radius += 8;
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { clock, weather: skyUniforms.atmosphere },
    vertexShader: `
      attribute vec3 velocity,life;
      uniform float clock; varying float alpha;
      void main(){
        float age=fract(life.y+clock/life.x);
        float t=age*life.x;
        vec3 p=position+velocity*t;
        p.y-=4.905*t*t;
        vec4 v=viewMatrix*vec4(p,1.);
        float size=life.z*projectionMatrix[1][1]*410./max(1.,-v.z);
        gl_PointSize=clamp(size,1.,4.);
        alpha=min(1.,size)*(.11+.31*life.y)*smoothstep(.0,.47,age)*(1.-smoothstep(.83,1.,age));
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: `
      varying float alpha; uniform vec4 weather;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(vec3(1.12,1.42,1.53)*(1.-.47*weather.x),alpha*(1.-smoothstep(.13,.51,r)));
      }`,
  });
  const drops = new T.Points(g, material);
  drops.name = '飞溅水珠';
  drops.renderOrder = 2;
  parent.add(drops);
}

// Smaller puffs near the impact expand into a low plume drifting downwind.
function mist(parent, clock) {
  const xyz = [],
    uv = [],
    phase = [],
    path = [],
    faces = [];
  for (const f of springs) {
    const scale = Math.sqrt(f.width / 3);
    for (let i = 0; i < 148; i++) {
      const k = xyz.length / 3;
      const airborne = i >= 56;
      const cloud = i % 4 === 0;
      const u = f.width * (cloud ? 0.34 : -0.16) + rand(-0.62, 0.62) * scale;
      const p = airborne ? f.at(u, 0, f.rz) : f.impact.clone();
      const end = f.at(u + f.drift + rand(-1.46, 1.38) * scale, -f.drop, f.rz + f.reach * rand(0.72, 1.27));
      if (!airborne) {
        p.x += scale * rand(-1.6, 1.13);
        p.z += scale * rand(-0.79, 1.05);
      }
      const delta = airborne ? end.sub(p).toArray() : [0, 0, 0];
      const q = airborne
        ? [rand(), scale * rand(0.44, 1.46), 1 / f.flight, cloud ? 0.26 : 0.44]
        : [
            rand(),
            scale * (cloud ? rand(3.4, 5.6) : rand(0.57, 2.54)),
            cloud ? rand(0.12, 0.28) : rand(0.41, 1.04),
            cloud ? 0.131 : 0.21,
          ];
      for (const corner of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        xyz.push(p.x, p.y, p.z);
        uv.push(...corner);
        phase.push(...q);
        path.push(...delta);
      }
      faces.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  }
  // A thin drifting bank passes through the open air between the spires.
  for (let i = 0; i < 17; i++) {
    const k = xyz.length / 3;
    const p = springs[0].at(rand(-37, 24), rand(-23, -14), rand(-12, 7));
    const q = [rand(), rand(5.6, 10.2), rand(0.023, 0.042), rand(0.089, 0.16)];
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      xyz.push(p.x, p.y, p.z);
      uv.push(u, v);
      phase.push(...q);
      path.push(28, 1, 5);
    }
    faces.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const g = geometry(xyz, faces, null, uv);
  g.setAttribute('phase', new T.Float32BufferAttribute(phase, 4));
  g.setAttribute('path', new T.Float32BufferAttribute(path, 3));
  g.computeBoundingSphere();
  g.boundingSphere.radius += 48;
  const material = new T.ShaderMaterial({
    uniforms: { clock, weather: skyUniforms.atmosphere },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec4 phase; attribute vec3 path;
      uniform float clock;
      varying vec2 v; varying vec3 age;
      void main(){
        float t=fract(clock*phase.z+phase.x);
        vec3 p=position;
        float w=phase.y;
        bool falling=path.y<0.;
        bool veil=path.y>0.;
        if(veil) p+=path*vec3(t,sin(t*5.+phase.x*12.),t);
        else if(falling) p+=path*vec3(t,t*t,t);
        else{
          p.x+=w*t*(.96+1.62*sin(phase.x*51.));
          p.y+=w*t*(.36+.74*phase.x);
          p.z+=w*t*cos(phase.x*38.);
        }
        vec4 eye=viewMatrix*vec4(p,1.);
        if(veil){
          eye.xy+=uv*vec2(1.58,.29)*w*(.7+.45*t);
          age=vec3(t,phase.x,phase.w*smoothstep(.0,.32,t)*(1.-smoothstep(.57,1.,t)));
        }else if(falling){
          eye.xy+=uv*vec2(1.,1.83)*w*(.18+t);
          age=vec3(t,phase.x,phase.w*smoothstep(.09,.65,t)*(1.-smoothstep(.92,1.,t)));
        }else{
          eye.xy+=uv*vec2(1.47,1.)*w*(.52+1.21*t);
          age=vec3(t,phase.x,phase.w*smoothstep(.0,.17,t)*(1.-smoothstep(.16,1.,t)));
        }
        v=uv;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      uniform vec4 weather;
      varying vec2 v; varying vec3 age;
      ${weatherNoise}
      void main(){
        vec2 p=vec2(v.x,v.y-.83*age.x)+age.y*42.;
        float billow=patchNoise(p*3.7);
        float turbulent=.64*billow+.36*patchNoise(p*9.+billow*2.);
        float a=(1.-smoothstep(.03,1.,length(v)+.64*(.5-turbulent)))*age.z;
        vec3 c=vec3(.49,.72,.93)*(.29+1.13*turbulent);
        gl_FragColor=vec4(c*(1.-.51*weather.x),a);
      }`,
  });
  const fog = mesh(parent, g, material, 0, 0, 0, false);
  fog.name = '瀑底水雾';
  fog.renderOrder = 3;
}

export function cascades(parent, clock) {
  setSeed(126783);
  for (const f of springs) jets(parent, f, clock);
  spray(parent, clock);
  mist(parent, clock);
}
