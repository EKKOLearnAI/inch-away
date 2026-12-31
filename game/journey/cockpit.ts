import { beetleCabin, driverX } from '../model-library/models/beetle-cabin.ts';
import { traveler } from '../model-library/models/traveler.ts';
import { clamp, vec } from '../shared/lib.ts';
import { speedFraction, type Ride } from '../shared/motion.ts';
import type { Group, PerspectiveCamera } from 'three';

export const seat = vec(driverX, 0.517, -0.076);
export const driverScale = 0.75;

export function cockpit(car: Group) {
  const cabin = beetleCabin();
  const driver = traveler(true);
  driver.root.position.copy(seat);
  driver.root.scale.setScalar(driverScale);
  car.add(cabin.root, driver.root);
  const hand = vec(), down = vec(0, -1, 0);
  let previous = NaN;

  function update(ride: Pick<Ride, 'speed' | 'steer'>, occupied: boolean, inside: boolean) {
    driver.root.visible = occupied;
    driver.head.visible = !inside;
    driver.coat.visible = driver.scarf.visible = !inside;
    cabin.needle.rotation.z = 2.33 - 4.66 * speedFraction(ride.speed);
    if (previous === ride.steer) return;
    previous = ride.steer;
    cabin.wheel.rotation.z = ride.steer * 1.28;
    driver.head.rotation.y = ride.steer * 0.44;
    driver.head.rotation.z = -ride.steer * 0.08;
    // Transform the two grip points to shoulder space. Keep hands on the
    // same parts of the rim as the steering wheel turns.
    for (const { side, arm } of driver.limbs) {
      hand.set(side * 0.158, 0.094, 0);
      cabin.wheel.localToWorld(hand);
      driver.body.worldToLocal(hand).sub(arm.position);
      arm.scale.y = hand.length() / 0.222;
      arm.quaternion.setFromUnitVectors(down, hand.normalize());
    }
  }
  update({ steer: 0, speed: 0 }, true, false);
  return update;
}

// Keep the dashboard rigidly registered to the windscreen, including
// suspension pitch on a slope. Look around without moving the car's heading.
export function driverView(camera: PerspectiveCamera, car: Group, view) {
  camera.aspect = innerWidth / innerHeight;
  const portrait = camera.aspect < 1;
  camera.fov = clamp((portrait ? 61 : 53) * view.zoom, 36, 92);
  camera.position.set(driverX, 1.222, portrait ? -0.21 : -0.068);
  car.localToWorld(camera.position);
  camera.rotation.set(clamp(-0.146 - view.lift * 0.18, -0.9, 0.72), view.spin, 0, 'YXZ');
  camera.quaternion.premultiply(car.quaternion);
  camera.userData.proximity = 1;
  camera.userData.lookingUp = 0;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return 4.2;
}
