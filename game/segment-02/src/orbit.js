import { placeCamera } from '../../shared/orbit.js';
import { vec, smooth } from './lib.js';
import { height } from './ground.js';
import { section } from '../../segment-03/src/route.js';
import { openness, ridgeAmount, canopy } from './route.js';

const up = vec(0, 1, 0);

export function orbitCamera(camera, car, view, obstacles, route, dt = 0) {
  const surface = route?.height ?? height;
  const { ride, spin } = view;
  const portrait = innerWidth < innerHeight;
  const z = ride ? ride.z : car.position.z;
  const s = -z;
  if (route && route.itinerary?.at(z).id === '05') {
    const yaw = ride.follow,
      sunken = smooth(2122, 2136, s) * (1 - smooth(2145, 2156, s));
    const entry = 1 - smooth(2008, 2020, s);
    const lookout = smooth(2280, 2315, s);
    // Look across the inner curve at the shallow reef and the offshore islands.
    const strand = smooth(2030, 2058, s) * (1 - smooth(2254, 2284, s));
    const bayView = smooth(2070, 2096, s) * (1 - smooth(2122, 2141, s));
    const boom = 7.04 + 0.28 * sunken - 0.54 * strand;
    const heading = yaw - route.yaw(z) * 0.96 * entry - 0.217 * bayView + 0.075 * (strand - bayView);
    const eye = vec(0, (portrait ? 2.41 : 1.95) + 0.28 * sunken + (portrait ? 1.68 : 1.31) * strand, boom)
      .applyAxisAngle(up, heading)
      .add(car.position);
    const center = vec(
      -0.39 * entry - 1.4 * lookout - 0.34 * strand,
      (portrait ? 1.84 : 1.23) +
        (portrait ? 0.83 : 1.88) * entry +
        1.42 * lookout +
        (portrait ? 0.014 : -0.03) * strand,
      -2.8,
    )
      .applyAxisAngle(up, heading)
      .add(car.position);
    return placeCamera(
      camera,
      car,
      view,
      obstacles,
      // The wheels follow the submerged sand, but the low camera should
      // clear the water when the arm swings out towards the sea.
      (x, z) => Math.max(0, surface(x, z)),
      {
        eye,
        center,
        reach: boom,
        widen: portrait ? 1.058 + 0.043 * entry : 1.33 + 0.4 * entry + 0.26 * lookout + 0.19 * strand,
      },
      dt,
    );
  }
  const open = openness(s);
  const ridge = ridgeAmount(s);
  const arrival = smooth(836, 855, s) * (1 - smooth(858, 874, s));
  const road = smooth(804, 820, s);
  // Hold the summit in frame over the last crest, then look down into the turn.
  const crest = portrait ? 0 : smooth(812, 826, s) * (1 - smooth(833, 851, s));
  const traverse = smooth(864, 889, s);
  const pitch = s > 856 ? section(s).grade / section(s).width : 0;
  const snow = smooth(919, 970, s) * (1 - smooth(1191, 1242, s));
  const wooded = canopy(s);
  const leave = 1 - smooth(1348, 1366, s);
  const bay = smooth(1295, 1328, s) * leave;
  const vista = smooth(1054, 1078, s) * (1 - smooth(1288, 1336, s));
  const followYaw = (ride ? ride.follow : (view.yaw ?? 0)) + 0.238 * smooth(1327, 1348, s) * leave;
  const elev = (ride ? ride.elevation : car.position.y) + (route?.cameraLift(s) ?? 0);
  // In the open meadow & mountain ridge, pitch slightly upward toward the horizon so blue sky,
  // spinning wind turbines, and distant snow-capped peaks frame the tiny yellow Beetle!
  const lookAhead = vec(0, 0, -(1.6 * open + 1.2 * ridge)).applyAxisAngle(up, followYaw);
  const center = vec(
    car.position.x + lookAhead.x,
    elev +
      0.89 +
      0.68 * open +
      (portrait ? 0.42 : 0.14) * ridge +
      (portrait ? 0.36 : 0.78) * arrival +
      1.0 * traverse +
      1.4 * pitch -
      0.36 * road +
      0.2 * crest -
      1.02 * vista -
      (portrait ? 0.07 : 0.22) * snow +
      (portrait ? 0.57 : 0.15) * bay,
    car.position.z + lookAhead.z,
  );
  const eyeDist = 8.21 + 0.85 * open + 0.45 * ridge;
  const eyeH = 1.91 - 0.18 * open + 0.08 * ridge;
  const eye = vec(car.position.x, elev + 0.89, car.position.z).add(
    vec(0, eyeH, eyeDist).applyAxisAngle(up, followYaw),
  );

  if (portrait) {
    eye.y += 1.18;
    eye.z += 0.32;
    center.y -= 0.26;
  }

  const rear = (1 + Math.cos(spin)) * 0.5;
  center.x += (portrait ? 3.31 : 2.65) * arrival * rear;
  center.x -= (portrait ? 1.54 : 1.36) * bay * rear;
  eye.y +=
    road * 0.66 -
    (0.51 * arrival + 0.09 * traverse + 5.8 * pitch) +
    vista * 0.84 +
    0.58 * snow +
    (portrait ? 0.58 : -0.17) * bay;

  // Come down from the lake panorama to the height of the hanging bells.
  const oak = smooth(1783, 1807, s);
  eye.y -= (portrait ? 1.38 : 1.62) * wooded;
  center.y += (portrait ? 0.69 : 1.15) * wooded + (portrait ? 0.92 : 1.23) * oak;
  return placeCamera(
    camera,
    car,
    view,
    obstacles,
    surface,
    {
      eye,
      center,
      reach: 6.15 + 1.15 * open + 0.5 * ridge + 2.21 * wooded,
      snow: 0.29 * snow,
      turnout:
        1 +
        (portrait ? 0.1 * arrival : 0.12 * open + 0.14 * crest + 0.21 * arrival + 0.31 * wooded + 0.16 * oak),
      widen: (1 + (portrait ? 0.06 : 0.249) * traverse) * (1 + (portrait ? 0.055 : 0.22) * bay),
    },
    dt,
  );
}
