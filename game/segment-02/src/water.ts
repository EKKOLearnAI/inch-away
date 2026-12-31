import * as T from 'three';
import { puddleStep, puddleSurface, wheelRings, ringCount, shoulder, waveSpeed } from '../../shared/puddles.ts';
import { maxTyreSpeed, speedFraction } from '../../shared/motion.ts';
import { section } from '../../segment-03/src/route.ts';
import { roadPools } from './route.ts';
import { puddleGrid } from '../../shared/puddle-grid.ts';
import { mat, vec, smooth, rand } from './lib.ts';
import { lane, height, waterHeight, poolLevel, blockLen, terrainRows } from './ground.ts';

const lifetime = 1.32,
  gravity = 9.81;

function puddles(scene, rings, wakeDirs, tyres, maps, mirror, joined) {
  mirror.register(roadPools, lane, poolLevel);
  const surface = puddleSurface(rings, wakeDirs, tyres, maps, mirror.uniforms);
  for (const [at, , , length, snow, flow] of roadPools) {
    const lo = at - 1.45 * length,
      hi = at + 1.45 * length;
    // A pool can cross a tile boundary where the spacing changes.
    const start = 52 + Math.ceil((hi - 52) / blockLen) * blockLen;
    for (let base = start; base > lo; base -= blockLen) {
      const dz = blockLen / terrainRows(base, joined);
      const first = Math.floor((Math.max(lo, base - blockLen) - base) / dz);
      const last = Math.ceil((Math.min(hi, base) - base) / dz);
      puddleGrid(
        scene,
        surface,
        { lane, height, waterHeight },
        {
          z0: base + first * dz,
          rows: last - first,
          dz,
          dx: flow ? (z) => 0.05 * section(-z).width : 0.1,
          halfCols: flow ? 40 : 23,
          subdivisions: flow ? 2 : 5,
          snow,
          flow,
        },
      );
    }
  }
}

export function water(scene, car, maps, mirror, joined = false) {
  const rings = Array.from({ length: ringCount }, () => new T.Vector4(0, 0, 0, 0));
  const strength = new Float32Array(ringCount);
  const wakeDirs = Array.from({ length: wheelRings }, () => new T.Vector3());
  const tyres = car.contacts.map(() => new T.Vector2());
  puddles(scene, rings, wakeDirs, tyres, maps, mirror, joined);
  const m = mat(0x9cb4c2, 0.06, 0.08, {
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    emissive: 0x16222c,
  });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
      float glint=pow(max(0.,dot(normal,vec3(-.36,.51,.78))),9.);
      diffuseColor.a*=.31+.62*rim+.72*glint;
      outgoingLight+=vec3(1.,.98,.92)*(.02+.42*rim+2.25*glint);
      #include <opaque_fragment>
    `,
    );
  };
  const maxDrops = 768;
  const spray = new T.InstancedMesh(new T.SphereGeometry(1, 7, 5), m, maxDrops);
  spray.name = 'Tyre spray';
  spray.frustumCulled = false;
  spray.count = 0;
  spray.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(spray);
  const pool = Array.from({ length: maxDrops }, () => ({ live: false, age: 0, r: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));
  const tracks = car.contacts.map(() => ({ gap: 0, depth: 0, x: null, z: 0 }));
  const up = vec(0, 1, 0),
    velocity = vec(),
    dummy = new T.Object3D();
  let nextRing = 0,
    nextDrop = 0,
    nextImpact = wheelRings,
    lastDistance = 0,
    active = false;

  function press(x, z, side, yaw, speed, track, elapsed, dt) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const nx = side * c,
      nz = -side * s;
    const depth = Math.max(0, waterHeight(x, z) - height(x, z));
    const power = speedFraction(speed);
    const surge = smooth(0.041, 0.113, depth) * power;
    const entering = smooth(0.003, 0.037, depth - track.depth);
    track.depth = depth;
    const force = smooth(0.002, 0.057, depth) * power;
    if (force < 0.012) return;
    const radius = car.tyreRadius;
    const immersed = Math.min(radius, depth);
    const lead = Math.sign(speed) * Math.sqrt(immersed * (2 * radius - immersed)) * 0.76;
    const ox = x - s * lead,
      oz = z - c * lead;
    const amount = force * (0.9 + 0.08 * surge + 0.11 * entering);
    rings[nextRing].set(ox, oz, elapsed, amount);
    wakeDirs[nextRing].set(nx, nz, surge);
    strength[nextRing] = amount;
    nextRing = (nextRing + 1) % wheelRings;

    const n = Math.round(rand(8, 15) * amount * power * (1 + 0.48 * surge));
    for (let j = 0; j < n; j++) {
      const delay = rand(0.042, 0.114);
      const edge = shoulder + waveSpeed * delay + rand(-0.012, 0.027);
      const drift = rand(-0.067, 0.067);
      const px = ox + nx * edge + s * drift;
      const pz = oz + nz * edge + c * drift;
      if (Math.abs(px - lane(pz)) > 2.1) continue;
      const y = waterHeight(px, pz);
      const wet = smooth(0.001, 0.028, y - height(px, pz));
      if (wet < 0.12) continue;
      const kick = Math.sqrt(wet) * amount;
      const outward = rand(0.83, 2.08) * kick;
      const along = rand(-0.16, 0.14) * speed;
      const drop = takeDrop();
      drop.live = true;
      drop.x = px;
      drop.z = pz;
      drop.y = y + (0.022 + 0.035 * surge) * kick;
      drop.vx = nx * outward + s * along;
      drop.vz = nz * outward + c * along;
      drop.vy = (0.35 + 0.19 * surge + rand() ** 1.42 * (0.97 + 0.096 * surge)) * kick;
      drop.r = (0.0023 + rand() ** 1.72 * 0.0061) * (0.57 + 0.48 * kick);
      drop.age = elapsed - delay - dt;
    }
  }

  function sample(ride, travel, dt) {
    for (const [i, point] of car.contacts.entries()) {
      const track = tracks[i];
      const { x, y, z, side, front } = point;
      const yaw = ride.yaw + (front ? ride.steer || 0 : 0);
      const dx = x - track.x,
        dz = z - track.z;
      const length = Math.hypot(dx, dz);
      const valid = track.x !== null && length > 0 && length < 0.55;
      const distance = valid ? length : Math.min(Math.abs(travel), 0.117);
      const speed = Math.sign(travel) * Math.min(maxTyreSpeed, distance / dt);
      if (waterHeight(x, z) <= y + 0.002 || Math.abs(x - lane(z)) > 2.1) {
        track.depth = 0;
        track.gap = 0;
      } else {
        for (; track.gap <= distance; track.gap += rand(0.094, 0.135)) {
          const t = valid ? 1 - track.gap / distance : 0;
          press(valid ? x - t * dx : x, valid ? z - t * dz : z, side, yaw, speed, track, t * dt, dt);
        }
        track.gap -= distance;
      }
      track.x = x;
      track.z = z;
    }
  }

  function animate(ride, dt, distance) {
    let rippling = false;
    for (let i = 0; i < ringCount; i++) {
      const r = rings[i];
      if (!r.w) continue;
      r.z += dt;
      const duration = i < wheelRings ? lifetime : 0.41;
      r.w = (strength[i] * (1 - smooth(0.03, duration, r.z))) / (1 + r.z * 1.45);
      rippling ||= r.w > 0;
    }
    if (distance) sample(ride, distance, dt);
    let count = 0;
    for (const drop of pool) {
      if (!drop.live) continue;
      drop.age += dt;
      if (drop.age <= 0) continue;
      const step = Math.min(dt, drop.age);
      drop.x += drop.vx * step;
      drop.z += drop.vz * step;
      drop.y += drop.vy * step - gravity * step * step * 0.5;
      drop.vy -= gravity * step;
      for (const contact of car.contacts) {
        const dx = drop.x - contact.x,
          dz = drop.z - contact.z;
        if (dx * dx + dz * dz < 0.08 ** 2) {
          drop.live = false;
          break;
        }
      }
      if (!drop.live) continue;
      if (drop.vy < 0) {
        const waterY = waterHeight(drop.x, drop.z),
          floor = height(drop.x, drop.z);
        if (drop.y <= Math.max(waterY, floor)) {
          drop.live = false;
          if (drop.r > 0.0074 && waterY > floor + 0.006 && Math.abs(drop.x - lane(drop.z)) < 2.1) {
            rings[nextImpact].set(drop.x, drop.z, 0, 0.68);
            strength[nextImpact] = 0.68;
            if (++nextImpact === ringCount) nextImpact = wheelRings;
            rippling = true;
          }
          continue;
        }
      }
      dummy.position.set(drop.x, drop.y, drop.z);
      const r = drop.r * (1 - 0.52 * drop.age);
      dummy.scale.set(r, r * (1.24 + Math.abs(drop.vy) * 0.44), r);
      dummy.quaternion.setFromUnitVectors(up, velocity.set(drop.vx, drop.vy, drop.vz).normalize());
      dummy.updateMatrix();
      spray.setMatrixAt(count++, dummy.matrix);
    }
    spray.count = count;
    spray.instanceMatrix.needsUpdate = true;
    return rippling || count > 0 || !!distance;
  }

  function takeDrop() {
    const drop = pool[nextDrop];
    nextDrop = (nextDrop + 1) % maxDrops;
    return drop;
  }
  return (ride, dt, walker = null) => {
    car.contacts.forEach(({ x, z }, i) => tyres[i].set(x, z));
    if (!ride) {
      if (active) {
        for (const r of rings) r.w = 0;
        for (const d of pool) d.live = false;
        spray.count = 0;
      }
      for (const t of tracks) {
        t.depth = 0;
        t.gap = 0;
        t.x = null;
      }
      lastDistance = 0;
      active = false;
      return false;
    }
    if (dt <= 0) return active;
    if (walker) {
      const force = puddleStep(walker, height, waterHeight, lane, 2.1, rings[nextRing], wakeDirs[nextRing], takeDrop);
      if (force) {
        strength[nextRing] = force;
        nextRing = (nextRing + 1) % wheelRings;
        active = true;
      }
    }
    const distance = walker ? 0 : ride.distance - lastDistance;
    lastDistance = ride.distance;
    active = (active || !!distance) && animate(ride, dt, distance);
    return active;
  };
}
