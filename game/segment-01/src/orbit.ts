import { placeCamera } from '../../shared/orbit.ts';
import { vec, smooth } from './lib.ts';
import { height } from './ground.ts';
const up = vec(0, 1, 0);

export function orbitCamera(camera, car, view, obstacles, dt = 0) {
  const { shot, ride } = view;
  const portrait = innerWidth < innerHeight,
    road = shot === 1,
    front = shot === 2;
  let center = road ? vec(-0.186, 0.94, 3.25) : front ? vec(0.36, 0.934, 0.5) : vec(0.58, 1.08, -0.11);
  let eye = road ? vec(0.293, 3.56, 14.74) : front ? vec(-0.43, 2.46, 8.69) : vec(-0.97, 2.556, 9.68);
  if (ride) {
    const opening = smooth(38, 58, -ride.z) * (1 - smooth(93, 98, -ride.z));
    const arrival = smooth(97, 112, -ride.z);
    center = vec(ride.x, ride.elevation + 0.89 + 0.49 * opening + 0.53 * arrival, ride.z);
    eye = center.clone().add(vec(0, 1.91, 8.21).applyAxisAngle(up, ride.follow));
  }
  if (portrait) {
    center.x += ride ? 0 : road ? 0.21 : front ? 0.09 : 0.29;
    eye.y += 1.22;
    eye.z += 0.34;
    center.y -= 0.29;
  }
  return placeCamera(camera, car, view, obstacles, height, { eye, center, reach: 6.15 }, dt);
}
