import { observatory } from './observatory.ts';
import { alpineScenery } from './alpine.ts';
import * as T from 'three';
import { PI, TAU, vec, group, mesh, mat, box, ball, cyl, rod, batch } from './lib.ts';
import { lane, height } from './ground.ts';
import { windTurbines, weatherSite } from './route.ts';

// 1. Towering miniature-realist Alpine Wind Turbines along the upper meadow & mountain ridge.
export function buildWindTurbines(scene, obstacles, sites = windTurbines) {
  const concrete = mat(0xb8b5aa, 0.92);
  const towerWhite = mat(0xf4f4f0, 0.46, 0.08);
  const hubWhite = mat(0xf8f8f5, 0.36, 0.12);
  const bladeWhite = mat(0xf7f7f3, 0.38, 0.06);
  const tipRed = mat(0xd83b24, 0.42);
  const steelDark = mat(0x3f474f, 0.52, 0.42);
  const beaconMat = mat(0xff4224, 0.2, 0, { emissive: 0xff2c12, emissiveIntensity: 3.4 });

  // Sculpt one tapered aerodynamic blade geometry and reuse it across all 12 turbines!
  const bladeShape = new T.Shape();
  bladeShape.moveTo(0, 0);
  bladeShape.quadraticCurveTo(0.085, 0.16, 0.068, 0.34);
  bladeShape.quadraticCurveTo(0.044, 0.72, 0.018, 1.0);
  bladeShape.lineTo(-0.01, 1.0);
  bladeShape.quadraticCurveTo(-0.025, 0.65, -0.028, 0.25);
  bladeShape.quadraticCurveTo(-0.024, 0.08, 0, 0);
  const bladeGeo = new T.ExtrudeGeometry(bladeShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 12,
  });
  bladeGeo.translate(0, 0, -0.011);
  // Subtle aerodynamic pitch twist
  bladeGeo.rotateY(0.16);

  const rotors = [];
  for (const [s, offset, hubH, radius, speed, phase, onRidgeKnoll] of sites) {
    const z = -s;
    const x = lane(z) + offset;
    const y = height(x, z) - 0.35;
    const root = group(scene, x, y, z);
    root.name = '风力发电机';

    // Face the prevailing ridge breeze slightly angled toward the oncoming driver!
    const faceYaw = offset > 0 ? -0.38 : 0.38;
    root.rotation.y = faceYaw;

    // Concrete octagonal pad + steel access door + base collar
    cyl(root, concrete, 0, 0.55, 0, 2.05, 1.4, 1.68, 8).name = '风机基座';
    cyl(root, steelDark, 0, 1.28, 0, 0.94, 0.18, 0.9, 16);
    box(root, steelDark, 0, 2.05, 0.82, 0.48, 1.22, 0.16, 0.02);

    // Gracefully tapered tubular mast
    const baseR = 0.84;
    const topR = 0.34;
    cyl(root, towerWhite, 0, 1.25 + hubH * 0.5, 0, baseR, hubH, topR, 20);
    // Subtle dark collar ring near top & red aviation band
    cyl(root, steelDark, 0, 1.25 + hubH - 0.25, 0, topR * 1.08, 0.22, topR * 1.08, 16);
    cyl(
      root,
      tipRed,
      0,
      1.25 + hubH * 0.68,
      0,
      T.MathUtils.lerp(baseR, topR, 0.68) * 1.015,
      0.42,
      T.MathUtils.lerp(baseR, topR, 0.7) * 1.015,
      18,
    );

    // Streamlined nacelle at top of mast
    const topY = 1.25 + hubH;
    const nacelle = group(root, 0, topY + 0.35, 0);
    box(nacelle, hubWhite, 0, 0, -0.35, 1.02, 0.96, 2.55, 0.26);
    // Rear cooling cowling & aviation beacon mast
    box(nacelle, steelDark, 0, 0.56, -1.25, 0.08, 0.45, 0.08);
    ball(nacelle, beaconMat, 0, 0.84, -1.25, 0.11, 0.11, 0.11, 10);

    // Spinning rotor assembly (spinner cone + 3 aerodynamic blades + red tips)
    const rotor = group(nacelle, 0, 0, 1.02);
    rotor.name = '风机叶轮';
    rotor.rotation.z = phase;
    const cone = cyl(rotor, hubWhite, 0, 0, 0.36, 0.48, 0.96, 0.06, 18);
    cone.rotation.x = PI / 2;
    ball(rotor, hubWhite, 0, 0, 0.02, 0.48, 0.48, 0.38, 16);

    for (let k = 0; k < 3; k++) {
      const arm = group(rotor);
      arm.rotation.z = (TAU * k) / 3;
      const b = mesh(arm, bladeGeo, bladeWhite, 0, 0.28, 0.06);
      b.scale.set(radius, radius, radius * 0.85);
      // Red safety tip cuff
      const tip = box(
        arm,
        tipRed,
        0.012 * radius,
        0.28 + radius * 0.9,
        0.06,
        0.045 * radius,
        radius * 0.16,
        0.026 * radius,
        0.008,
      );
      tip.rotation.y = 0.16;
    }

    rotors.push({ rotor, speed, beacon: beaconMat, phase });
    if (onRidgeKnoll && Math.abs(offset) < 18) {
      obstacles.push({ x, z, r: 2.15, top: Infinity, name: '风力发电机' });
    }
  }
  return rotors;
}

// 2. Summit Alpine Weather Station (云脊气象小站) at the end of Episode 2!
export function buildWeatherStation(scene, maps, obstacles) {
  const sx = weatherSite.x;
  const sz = weatherSite.z;
  const sy = height(sx, sz);

  const wallWhite = mat(0xf7f2e6, 0.84);
  const roofRed = mat(0xb83a28, 0.62, 0.15);
  const stoneBase = mat(0xafa79e, 0.92, 0, { map: maps.mossy_rock_diff, normalMap: maps.mossy_rock_nor_gl });
  const steel = mat(0x525c66, 0.45, 0.55);
  const chrome = mat(0xd8dfe6, 0.24, 0.78);
  const beaconRed = mat(0xff3b22, 0.2, 0, { emissive: 0xff2a10, emissiveIntensity: 4.5 });

  const station = group(scene, sx, sy, sz);
  station.rotation.y = weatherSite.yaw;

  // Continuous footing behind staggered courses of alpine fieldstone.
  // The top overlaps the timber deck and the lowest course sinks into turf.
  box(station, stoneBase, 0, -0.16, 0.55, 6.96, 1.91, 5.38, 0.045);
  const stones = [0xb09c83, 0x90887b, 0x726b64, 0x978c7a].map((tint) => mat(tint, 0.94));
  for (let face = 0; face < 4; face++) {
    const wall = group(station, 0, 0, 0.55);
    wall.rotation.y = (face * PI) / 2;
    const length = face % 2 ? 5.38 : 7.07,
      depth = face % 2 ? 3.48 : 2.69;
    for (let j = 0; j < 4; j++) {
      const count = (face % 2 ? 7 : 9) + (j % 2);
      let left = -length / 2;
      for (let i = 1; i <= count; i++) {
        const right = length * (i / count - 0.5) + (i < count ? 0.15 * Math.sin(i * 8 + j * 11) : 0);
        const finish = stones[(i * 7 + face + j * j + Math.floor(i / 3)) % stones.length];
        box(
          wall,
          finish,
          (left + right) / 2,
          j * 0.229 - 0.084,
          depth,
          right - left - 0.016,
          0.22,
          0.148 + 0.036 * Math.cos(i + j),
          0.034,
        );
        left = right;
      }
    }
  }
  observatory(station);

  // Sink the instrument pad into the same sculpted bed as the lodge.
  const yard = group(station, -4.1, 0, -4.4);
  yard.userData.modelPart = '气象观测台';
  box(yard, stoneBase, 0, -0.59, 0, 3.9, 1.44, 3.9, 0.06);
  box(yard, stones[1], 0, 0.121, 0, 3.95, 0.066, 3.95, 0.03);

  const screen = group(yard, -0.55, 0, 0.45);
  for (const lx of [-0.36, 0.36])
    for (const lz of [-0.36, 0.36]) box(screen, wallWhite, lx, 0.58, lz, 0.07, 1.16, 0.07);
  box(screen, wallWhite, 0, 1.48, 0, 0.94, 0.86, 0.86, 0.03);
  for (let k = -3; k <= 3; k++) box(screen, chrome, 0, 1.48 + k * 0.1, 0.44, 0.78, 0.03, 0.04);
  box(screen, wallWhite, 0, 1.96, 0, 1.1, 0.12, 1.02, 0.02);

  // Rain gauge cylinder (雨量筒)
  cyl(yard, chrome, 0.85, 0.52, 0.85, 0.16, 0.88, 0.16, 16);
  cyl(yard, steel, 0.85, 0.98, 0.85, 0.18, 0.08, 0.14, 16);

  // Tall meteorological anemometer mast (测风塔) + spinning 3-cup anemometer + wind vane!
  const mast = group(yard, 0.55, 0, -0.75);
  cyl(mast, chrome, 0, 3.4, 0, 0.09, 6.8, 0.055, 12);
  box(mast, steel, -0.35, 5.4, 0, 1.93, 0.06, 0.06);
  cyl(mast, steel, -1.2, 5.5, 0, 0.034, 0.22, 0.034, 8);
  rod(mast, steel, [0, 4.73, 0], [-1.05, 5.4, 0], 0.025);
  ball(mast, beaconRed, 0, 6.9, 0, 0.11, 0.11, 0.11, 10);

  batch(station);

  // Animated 3-cup anemometer & wind vane (unbatched so they spin freely!)
  const spinner = group(yard, 0.55, 5.62, -0.75);
  spinner.name = '三杯风速计';
  for (let k = 0; k < 3; k++) {
    const a = (TAU * k) / 3;
    const arm = group(spinner);
    arm.rotation.y = a;
    rod(arm, chrome, [0, 0, 0], [0.36, 0, 0], 0.014);
    ball(arm, roofRed, 0.38, 0, 0, 0.075, 0.075, 0.055, 10);
  }
  const vane = group(yard, -0.65, 5.58, -0.75);
  vane.name = '风向标';
  rod(vane, chrome, [-0.34, 0, 0], [0.34, 0, 0], 0.016);
  box(vane, roofRed, -0.32, 0.04, 0, 0.24, 0.16, 0.02);

  // Red-and-white striped alpine windsock (风向袋) on a slim pole beside the turnout
  const sockPole = group(station, 4.15, 0, 2.35);
  sockPole.name = '风向袋';
  cyl(sockPole, stoneBase, 0, 0, 0, 0.25, 0.46, 0.19, 10);
  cyl(sockPole, wallWhite, 0, 2.1, 0, 0.06, 4.2, 0.045, 10);
  const sockPivot = group(sockPole, 0, 4.1, 0);
  for (let k = 0; k < 5; k++) {
    const seg = cyl(
      sockPivot,
      k % 2 === 0 ? roofRed : wallWhite,
      0.24 + k * 0.26,
      0,
      0,
      0.21 - k * 0.026,
      0.27,
      0.184 - k * 0.026,
      12,
    );
    seg.rotation.z = PI / 2;
  }

  // Collision circles covering the cabin & instrument yard
  for (const [dx, dz, r] of [
    [-2.2, 2.15, 1.32],
    [2.2, 2.15, 1.32],
    [0, 3.12, 1.2],
    [-1.35, 3.44, 0.904],
    [-1.4, -0.2, 2.2],
    [1.4, -0.2, 2.2],
    [yard.position.x, yard.position.z, 2.3],
    [4.15, 2.35, 0.3],
  ]) {
    const p = station.localToWorld(vec(dx, 0, dz));
    obstacles.push({ x: p.x, z: p.z, r, top: Infinity, name: '气象小站' });
  }

  return { spinner, vane, sockPivot };
}

export function landmarks(scene, maps, obstacles) {
  const rotors = buildWindTurbines(scene, obstacles);
  const stationParts = buildWeatherStation(scene, maps, obstacles);
  alpineScenery(scene, maps);
  let time = 0;
  return (dt) => {
    time += dt;
    for (const r of rotors) {
      r.rotor.rotation.z -= dt * r.speed;
    }
    // Spin the 3-cup anemometer & gently oscillate the wind vane & windsock in the summit breeze!
    stationParts.spinner.rotation.y += dt * 4.8;
    stationParts.vane.rotation.y = 0.4 + Math.sin(time * 1.1) * 0.24;
    stationParts.sockPivot.rotation.y = -0.35 + Math.sin(time * 2.4) * 0.16;
    stationParts.sockPivot.rotation.z = -0.14 + Math.sin(time * 5.2) * 0.08;
    return true;
  };
}
