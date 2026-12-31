import * as T from 'three';
import { rand, smooth } from '../../shared/lib.ts';
import { skyUniforms } from '../../shared/sky.ts';
import { maxTyreSpeed } from '../../shared/motion.ts';
import { snowCover, undisturbed } from './snowpack.ts';

// Draw fine dust and denser crumbs in a single pass. Each grain has a
// world-space trajectory. Only its translucent cross-section faces the eye.
function snowCloud(scene, name, capacity) {
  const particles = Array.from({ length: capacity }, () => ({ life: 0, fine: false, duration: 0, size: 0, spin: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));
  const geometry = new T.PlaneGeometry(2, 2);
  const grain = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  geometry.setAttribute('grain', grain.setUsage(T.DynamicDrawUsage));
  const material = new T.ShaderMaterial({
    uniforms: { weather: skyUniforms.atmosphere, sun: skyUniforms.solarDir },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec3 grain;
      varying vec2 q;
      varying vec3 tint;
      void main() {
        vec4 eye = viewMatrix * instanceMatrix * vec4(0.,0.,0.,1.);
        q=position.xy;
        float a=grain.y;
        eye.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*(q*vec2(instanceMatrix[0].x,instanceMatrix[1].y));
        gl_Position=projectionMatrix*eye;
        tint=grain;
      }`,
    fragmentShader: `
      varying vec2 q;
      varying vec3 tint;
      uniform vec4 weather;
      uniform vec3 sun;
      void main() {
        float fine=tint.z;
        float r=length(q)+.09*sin(6.*q.x+3.*q.y+tint.y)*sin(5.*q.y);
        float alpha=tint.x*(1.-smoothstep(mix(.42,.0,fine),1.,r));
        float light=.71+.35*max(0.,sun.y)+.1*q.y+.08*sin(tint.y);
        vec3 ice=mix(vec3(.59,.75,.95),vec3(1.12,1.23,1.31),light);
        gl_FragColor=vec4(ice*(1.-.43*weather.x),alpha);
      }`,
  });
  const dust = new T.InstancedMesh(geometry, material, capacity);
  dust.name = name;
  dust.frustumCulled = false;
  dust.count = 0;
  dust.layers.set(2);
  dust.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(dust);
  const matrix = new T.Matrix4();
  let cursor = 0;
  function spawn() {
    return particles[cursor++ % capacity];
  }
  function clear() {
    dust.count = cursor = 0;
    for (const p of particles) p.life = 0;
  }
  function fall(dt, floor) {
    if (!dt || !cursor) return;
    let count = 0;
    for (const p of particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) continue;
      const drag = Math.exp(-(p.fine ? 3.8 : 0.74) * dt);
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.y += (p.vy - 4.905 * dt) * dt;
      p.vx *= drag;
      p.vz *= drag;
      p.vy = (p.vy - 9.81 * dt) * drag;
      if (p.vy < 0 && p.y <= floor(p.x, p.z)) {
        p.life = 0;
        continue;
      }
      const age = 1 - p.life / p.duration;
      const size = p.size * (p.fine ? 0.62 + 1.93 * age : 1 - 0.25 * age);
      const opacity = (p.fine ? 0.37 : 0.86) * (1 - smooth(0.09, 0.94, age));
      grain.setXYZ(count, opacity, p.spin + age * 3, p.fine ? 1 : 0);
      dust.setMatrixAt(count++, matrix.makeScale(size, size * 0.71, 1).setPosition(p.x, p.y, p.z));
    }
    if (!count) cursor = 0;
    dust.count = count;
    if (count) dust.instanceMatrix.needsUpdate = grain.needsUpdate = true;
  }
  return { spawn, clear, fall };
}

export function wheelSpray(scene, car, pack, height) {
  const cloud = snowCloud(scene, 'Snow spray', 320);
  const floor = (x, z) => height(x, z) + pack.rise(x, z);
  const last = car.contacts.map(() => ({ x: NaN, z: NaN, phase: 0 }));
  function reset() {
    cloud.clear();
    for (const w of last) {
      w.x = w.z = NaN;
      w.phase = 0;
    }
  }

  function emit(w, prev, ride, dt, fresh) {
    const dx = w.x - prev.x,
      dz = w.z - prev.z;
    const distance = Math.hypot(dx, dz);
    prev.x = w.x;
    prev.z = w.z;
    if (!dt || !ride.speed || !(distance > 0 && distance < 0.8)) return;
    const speed = Math.min(maxTyreSpeed, distance / dt);
    const cover = snowCover(w.x, w.z);
    const depth = Math.max(cover, fresh * 0.46);
    if (!depth || speed < 0.16) return;

    // Probe just beyond the rolling contact before writing the new track.
    // Reversing swaps the leading axle. The following tyre only disturbs
    // loose crumbs left on top unless it cuts fresh snow on a bend.
    const fx = dx / distance,
      fz = dz / distance;
    const leading = w.front === (ride.speed > 0);
    const old = cover ? pack.sample(w.x + fx * 0.24, w.z + fz * 0.24)[0] : leading ? 0 : 1;
    const bite = 1 - 0.82 * old;
    const energy = smooth(0.12, 4.9, speed);
    const yaw = ride.yaw + (w.front ? ride.steer : 0);
    const nx = Math.cos(yaw) * w.side,
      nz = -Math.sin(yaw) * w.side;
    const rate = (16 + 46 * bite) * depth * (0.32 + energy * 0.68);
    prev.phase += distance * rate;
    while (prev.phase >= 1) {
      prev.phase--;
      const p = cloud.spawn();
      const fine = rand() < 0.54;
      const offset = rand(0.103, 0.18);
      const along = (leading ? 0.14 : -0.09) - prev.phase / rate;
      p.x = w.x + nx * offset + fx * along;
      p.z = w.z + nz * offset + fz * along;
      p.y = floor(p.x, p.z) + 0.01;
      const impulse = (0.14 + 0.86 * energy) * (0.69 + 0.31 * bite) * Math.sqrt(depth);
      const out = rand(0.56, 2.2) * impulse;
      const forward = (leading ? rand(0.03, 0.31) : rand(-0.33, -0.07)) * speed;
      p.vx = nx * out + fx * forward;
      p.vz = nz * out + fz * forward;
      p.vy = rand(0.56, 2.02) * impulse;
      p.fine = fine;
      p.size = (fine ? rand(0.024, 0.064) : rand(0.004, 0.017)) * (0.55 + 0.45 * impulse);
      p.spin = rand(0, Math.PI * 2);
      p.life = p.duration = fine ? rand(0.28, 0.58) : rand(0.32, 0.6);
    }
  }
  function scatter(step, fresh) {
    const depth = Math.max(snowCover(step.x, step.z), fresh * 0.48);
    if (!depth) return;
    const bite = depth * (1 - 0.8 * pack.sample(step.x, step.z)[0]);
    const y = floor(step.x, step.z);
    for (let i = 0; i < 16 * bite; i++) {
      const p = cloud.spawn();
      const angle = step.yaw + rand(-2.3, 2.3);
      const x = -Math.sin(angle), z = -Math.cos(angle);
      const speed = rand(0.28, 0.93) * Math.sqrt(bite);
      p.x = step.x + x * 0.083;
      p.y = y + 0.026;
      p.z = step.z + z * 0.083;
      p.vx = x * speed;
      p.vy = rand(0.54, 1.44) * Math.sqrt(bite);
      p.vz = z * speed;
      p.fine = i % 3 === 0;
      p.size = p.fine ? rand(0.027, 0.054) : rand(0.005, 0.015);
      p.spin = rand(0, 6.28);
      p.life = p.duration = rand(0.24, 0.48);
    }
  }
  function update(ride, dt, fresh, step = null) {
    if (!ride || Math.hypot(last[0].x - car.contacts[0].x, last[0].z - car.contacts[0].z) > 1) reset();
    if (!ride) return;
    for (const [i, w] of car.contacts.entries()) emit(w, last[i], ride, dt, fresh);
    if (step) scatter(step, fresh);
    cloud.fall(dt, floor);
  }
  return { update, reset };
}

// Let an occasional clump shake loose from a real snowy shoot, splitting
// into a handful of crumbs and a soft plume. No ground-level emitter.
export function boughSnow(parent, tips, height) {
  const cloud = snowCloud(parent, '枝头落雪', 48);
  const floor = (x, z) => height(x, z) + undisturbed(x, z);
  let next = 0,
    previous = 0;
  return (s, dt) => {
    if (Math.abs(s - previous) > 1) {
      cloud.clear();
      next = 0.47;
    }
    previous = s;
    if (!dt) return;
    if (s < 910 || s > 1260) return cloud.fall(dt, floor);
    next -= dt;
    if (next <= 0) {
      const tip = tips.find((p) => -p.z - s > 2 && -p.z - s < 18);
      next = tip ? rand(3.5, 7.5) : 0.35;
      if (tip) {
        for (let i = 0; i < 34; i++) {
          const p = cloud.spawn();
          p.fine = i % 3 === 0;
          p.x = tip.x + rand(-0.12, 0.12);
          p.y = tip.y;
          p.z = tip.z + rand(-0.1, 0.1);
          p.vx = rand(-0.76, 0.53);
          p.vz = rand(-0.62, 0.66);
          p.vy = rand(-0.58, 0.2);
          p.size = p.fine ? rand(0.07, 0.18) : rand(0.013, 0.046);
          p.spin = rand(0, Math.PI * 2);
          p.life = p.duration = p.fine ? 1.7 : 1.38;
        }
      }
    }
    cloud.fall(dt, floor);
  };
}
