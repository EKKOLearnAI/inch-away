import * as T from 'three';
import { rand, smooth, vec } from '../../shared/lib.ts';
import { speedFraction } from '../../shared/motion.ts';
import { sand, west } from './route.ts';

// Shallow-water part of the vertex shader. A wave can reach one side of
// the car before the other, even with the rear axle still on dry sand.
function tideAt(x, z, t, wind) {
  x -= west;
  z += 2000;
  const a = 0.784 * x - 0.258 * z - t * 2.32;
  const b = 0.433 * x + 0.32 * z - t * 1.62;
  const e = -0.39 * x + 1.13 * z - t * 2.64;
  return (
    wind * (0.015 * Math.sin(b + 0.65 * Math.sin(a)) + 0.008 * Math.sin(e + 0.4 * a) + 0.005 * Math.sin(a))
  );
}

const interval = 0.083;
const samples = 14;
export const wakeCount = 4 * samples;

// Each pressure pulse pushes a short curved fan out from the tyre's
// leading shoulder. It carries some of the car's momentum, rises, then
// breaks into droplets. Adjacent pulses never share a strip of geometry.
function sprayFans(root, grain) {
  const g = new T.BufferGeometry();
  const rows = 5,
    columns = 17,
    capacity = 36;
  const attr = () =>
    new T.BufferAttribute(new Float32Array(capacity * rows * columns * 3), 3).setUsage(T.DynamicDrawUsage);
  const position = attr(),
    film = attr();
  g.setAttribute('position', position);
  g.setAttribute('film', film);
  const faces = [];
  for (let i = 0; i < capacity; i++)
    for (let j = 1; j < rows; j++)
      for (let k = 1; k < columns; k++) {
        const n = (i * rows + j) * columns + k;
        faces.push(n - columns - 1, n - columns, n, n - columns - 1, n, n - 1);
      }
  g.setIndex(faces);
  const material = new T.ShaderMaterial({
    uniforms: { grain: { value: grain } },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `
      attribute vec3 film; varying vec3 spray;
      void main(){spray=film;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}
    `,
    fragmentShader: `
      varying vec3 spray; uniform sampler2D grain;
      void main(){
        vec4 body=texture2D(grain,spray.xy*vec2(.9,.63),-1.2);
        vec4 mist=texture2D(grain,spray.xy*vec2(2.1,1.58)+body.ba*.26,-1.);
        float v=spray.y;
        float n=body.a+.64*(mist.b-.48)+.33*(mist.g-.5);
        float cell=smoothstep(.37,.68,n);
        float lace=1.-smoothstep(.019,.073,abs(n-.43));
        float edge=smoothstep(.4,.96,v);
        float aerated=.29*cell+.34*lace+.39*edge;
        vec3 c=mix(vec3(.082,.59,.63),vec3(1.97,2.26,2.32),aerated);
        float breakup=smoothstep(.1+.35*v,.38+.32*v,n);
        gl_FragColor=vec4(c,spray.z*(.21+.64*breakup)*(.68+.32*cell)*(1.-smoothstep(.66,1.06,v+.33*(n-.5))));
      }`,
  });
  material.forceSinglePass = true;
  const sheet = new T.Mesh(g, material);
  sheet.name = '轮侧水帘';
  sheet.renderOrder = 2;
  sheet.frustumCulled = false;
  root.add(sheet);
  const fans = Array.from({ length: capacity }, () => ({
    active: false, age: 0, seed: 0, speed: 0, power: 0, x: 0, y: 0, z: 0, fx: 0, fz: 0, nx: 0, nz: 0,
    profile: new Float32Array(columns),
  }));
  let next = 0;
  function launch(p, n, fx, fz, speed, power, age) {
    const f = fans[next];
    next = (next + 1) % capacity;
    Object.assign(f, {
      active: true,
      x: p.x - fx * speed * age,
      z: p.y - fz * speed * age,
      y: n.z,
      nx: n.x,
      nz: n.y,
      fx,
      fz,
      speed,
      power,
      age,
      seed: rand(0, 12),
    });
    for (let k = 0; k < columns; k++) {
      const u = k / (columns - 1);
      f.profile[k] =
        rand(0.83, 1.19) * (0.49 + 0.53 * Math.sin(Math.PI * u)) * (1 + 0.13 * Math.sin(u * 15 + f.seed));
    }
  }
  function draw(dt) {
    let count = 0;
    for (const f of fans) {
      if (!f.active) continue;
      const t = f.age,
        energy = f.power;
      f.age += dt;
      const life = 0.09 + 0.32 * energy;
      if (t >= life) {
        f.active = false;
        continue;
      }
      const fade = (1 - smooth(life * 0.32, life, t)) * Math.min(1, energy * 1.26);
      for (let k = 0; k < columns; k++) {
        const u = k / (columns - 1),
          a = (u - 0.5) * 2.26;
        const arc = Math.sin(a);
        const peak = Math.max(0, t * (2.73 * energy * f.profile[k] - 4.905 * t));
        const strength = fade * Math.sin(Math.PI * u) ** 0.45;
        for (let j = 0; j < rows; j++) {
          const v = j / (rows - 1),
            reach = 0.19 + 0.81 * v;
          const spread = (0.107 + 2.54 * energy * t * reach) * Math.cos(a) * (0.81 + 0.18 * f.profile[k]);
          const forward = f.speed * t * 0.49 + arc * (0.136 + 2.26 * energy * t * reach);
          const w =
            0.074 + spread + 0.051 * Math.sin(v * Math.PI) * energy + 0.024 * v * Math.sin(k * 2.28 + f.seed);
          const h = (peak + 0.057 * energy) * v - 0.012;
          const index = (count * rows + j) * columns + k;
          position.setXYZ(index, f.x + w * f.nx + forward * f.fx, f.y + h, f.z + w * f.nz + forward * f.fz);
          film.setXYZ(index, u + f.seed, v, strength);
        }
      }
      count++;
    }
    sheet.visible = count > 0;
    g.setDrawRange(0, count * (rows - 1) * (columns - 1) * 6);
    if (count) position.needsUpdate = film.needsUpdate = true;
  }
  function reset() {
    for (const f of fans) f.active = false;
    sheet.visible = false;
  }
  reset();
  return { draw, launch, reset };
}

export function wheelWash(root, car, grain) {
  const points = Array.from({ length: wakeCount }, () => new T.Vector4(0, 0, -10, 0));
  const normals = points.map(() => vec());
  const fans = sprayFans(root, grain);
  const impacts = Array.from({ length: 12 }, () => new T.Vector4(0, 0, -5, 0));
  let impactIndex = 0;
  const uniforms = {
    impacts: { value: impacts },
    washActive: { value: 0 },
    wake: { value: points },
    outward: { value: normals },
  };
  const material = new T.MeshStandardMaterial({
    color: 0xc4fbff,
    roughness: 0.19,
    emissive: 0x527c82,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  const limit = 1024;
  const spray = new T.InstancedMesh(new T.SphereGeometry(1, 6, 4), material, limit);
  spray.name = 'Tyre spray';
  spray.count = 0;
  spray.frustumCulled = false;
  spray.renderOrder = 3;
  spray.instanceMatrix.setUsage(T.DynamicDrawUsage);
  root.add(spray);
  const drops = Array.from({ length: limit }, () => ({ live: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, radius: 0, step: 0 }));
  const obj = new T.Object3D(),
    up = vec(0, 1, 0),
    direction = vec();
  const tracks = car.contacts.map(() => ({ last: null, depth: 0, gap: 0, roll: 0 }));
  let cursor = 0,
    previous = 0;
  function reset() {
    for (const p of points) p.set(0, 0, -10, 0);
    for (const d of drops) d.live = false;
    for (const track of tracks) {
      track.last = null;
      track.roll = track.depth = track.gap = 0;
    }
    spray.count = 0;
    uniforms.washActive.value = 0;
    fans.reset();
    for (const ripple of impacts) ripple.w = 0;
  }

  // Release a packet along the same angular fan as the sheet. Larger
  // drops stay low, the finest droplets separate from its ragged crest.
  function emit(p, n, fx, fz, speed, power, delay) {
    const count = Math.ceil(power * rand(23, 43));
    for (let j = 0; j < count; j++) {
      const d = drops[cursor];
      cursor = (cursor + 1) % limit;
      const a = rand(-1.18, 1.14),
        side = rand(1.5, 3.43) * Math.cos(a) * power;
      const radius = rand() ** 1.8;
      const along = rand(0.29, 0.67) * speed + 2.6 * Math.sin(a) * power;
      d.live = true;
      d.x = p.x + n.x * 0.11 + fx * (0.115 * Math.sin(a) - speed * delay);
      d.z = p.y + n.y * 0.11 + fz * (0.115 * Math.sin(a) - speed * delay);
      d.y = n.z + 0.018 * power;
      d.vx = n.x * side + fx * along;
      d.vz = n.y * side + fz * along;
      d.vy = power * (1.1 + rand(1.2, 2.29) * (1 - 0.54 * radius) * Math.cos(a)) + 0.08;
      d.radius = (0.0035 + 0.011 * radius) * (0.62 + 0.51 * power);
      d.step = delay;
    }
  }

  function update(ride, dt, time, windSpeed, walker = null) {
    const wind = 0.68 + 0.32 * Math.min(2.45, windSpeed * 0.2);
    const t = time * (0.86 + 0.14 * wind);
    const travel = ride.distance - previous;
    previous = ride.distance;
    let load = 0;
    for (const [i, w] of car.contacts.entries()) {
      const track = tracks[i],
        first = i * samples;
      const surface = tideAt(w.x, w.z, t, wind);
      const depth = Math.max(0, surface - w.y);
      load += smooth(0.003, 0.128, depth);
      const dx = track.last ? w.x - track.last.x : 0,
        dz = track.last ? w.z - track.last.y : 0;
      const distance = Math.hypot(dx, dz);
      if (!track.last || distance > 0.72 || (!dt && distance > 0.001)) {
        track.last = new T.Vector2();
        for (let j = first; j < first + samples; j++) {
          points[j].set(w.x, w.z, time - 2, 0);
          normals[j].set(0, 0, surface);
        }
        track.roll = track.gap = 0;
      } else if (dt > 0) {
        const moving = distance > 0.0001 && Math.abs(travel) > 0.0001;
        const speed = moving ? distance / dt : 0;
        const fx = moving ? dx / distance : 0,
          fz = moving ? dz / distance : 0;
        const side = w.side * Math.sign(travel);
        const nx = moving ? -fz * side : normals[first].x,
          nz = moving ? fx * side : normals[first].y;
        const impact = smooth(0.015, 0.13, (depth - track.depth) / dt);
        const leading = w.front === travel > 0;
        const force =
          Math.sqrt(smooth(0.002, 0.103, depth)) *
          speedFraction(speed) *
          (leading ? 1.07 : 0.82) *
          (1 + 0.24 * impact);
        const radius = car.tyreRadius,
          wet = Math.min(radius, depth);
        const lead = Math.sqrt(wet * (2 * radius - wet)) * 0.86;
        // Keep a live bow wave plus regularly timed samples left behind
        // in world space. A stop drains the old trail without new spray.
        const p = points[first],
          n = normals[first];
        let dtLeft = dt;
        while (track.gap <= dtLeft) {
          dtLeft -= track.gap;
          for (let j = first + samples - 1; j > first + 1; j--) {
            points[j].copy(points[j - 1]);
            normals[j].copy(normals[j - 1]);
          }
          const u = 1 - dtLeft / dt;
          points[first + 1].set(
            w.x + fx * lead - dx * (1 - u),
            w.z + fz * lead - dz * (1 - u),
            time - dtLeft,
            p.w + (force - p.w) * u,
          );
          normals[first + 1].set(nx, nz, surface);
          track.gap = interval;
        }
        track.gap -= dtLeft;
        p.set(w.x + fx * lead, w.z + fz * lead, time, force);
        n.set(nx, nz, surface);
        if (force > 0.096 && moving) {
          // Sample by travel distance so a slower frame rate neither thins
          // the spray nor piles all droplets into one spot.
          for (; track.roll <= distance; track.roll += rand(0.139, 0.235)) {
            const delay = (distance - track.roll) / speed;
            const power = Math.min(1.09, force * rand(0.89, 1.12));
            fans.launch(p, n, fx, fz, speed, power, delay);
            emit(p, n, fx, fz, speed, power, delay);
          }
          track.roll -= distance;
        } else track.roll = 0;
      }
      track.last.set(w.x, w.z);
      track.depth = depth;
    }
    ride.immersion = load / 4;
    if (walker && dt) {
      const depth = (x, z) => Math.max(0, tideAt(x, z, t, wind) - sand(x, z));
      walker.immersion = smooth(0.003, 0.16, depth(walker.x, walker.z));
      const step = walker.step;
      if (step) {
        step.depth = depth(step.x, step.z);
        if (step.depth > 0.003) {
          const force = (0.31 + 0.69 * smooth(0, 0.093, step.depth)) * Math.min(1, 0.5 + 0.51 * step.speed);
          const ripple = impacts[impactIndex];
          impactIndex = (impactIndex + 1) % impacts.length;
          ripple.set(step.x, step.z, time, -force);
          const c = Math.cos(step.yaw), s = Math.sin(step.yaw);
          const y = tideAt(step.x, step.z, t, wind);
          for (const side of [-1, 1]) {
            emit(ripple, vec(side * c, -side * s, y), -s, -c, step.speed, force * 0.53, 0);
          }
        }
      }
    }
    uniforms.washActive.value = Number(points.some((p) => p.w > 0.006 && time - p.z < 1.08)
      || impacts.some((p) => p.w && time - p.z < (p.w < 0 ? 0.91 : 0.34)));
    fans.draw(dt);
    let count = 0;
    for (const d of drops) {
      if (!d.live) continue;
      const step = d.step ?? dt;
      d.step = null;
      d.x += d.vx * step;
      d.z += d.vz * step;
      d.y += step * (d.vy - 4.905 * step);
      d.vy -= 9.81 * step;
      const level = tideAt(d.x, d.z, t, wind);
      if (d.vy < 0 && d.y <= Math.max(level, sand(d.x, d.z))) {
        if (d.radius > 0.014 && level > sand(d.x, d.z) + 0.012) {
          impacts[impactIndex].set(d.x, d.z, time, d.radius * 43);
          impactIndex = (impactIndex + 1) % impacts.length;
        }
        d.live = false;
        continue;
      }
      obj.position.set(d.x, d.y, d.z);
      const r = d.radius;
      obj.scale.set(r, r * (1.11 + 0.29 * Math.abs(d.vy)), r);
      obj.quaternion.setFromUnitVectors(up, direction.set(d.vx, d.vy, d.vz).normalize());
      obj.updateMatrix();
      spray.setMatrixAt(count++, obj.matrix);
    }
    spray.count = count;
    if (count) spray.instanceMatrix.needsUpdate = true;
  }
  return { update, reset, uniforms };
}
