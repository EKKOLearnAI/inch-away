import { beetleCabin, driverX } from '../model-library/models/beetle-cabin.ts';
import { travelers } from './travelers.ts';
import { seating, type Seating } from './seating.ts';
import { clamp, smooth, vec } from '../shared/lib.ts';
import { speedFraction, type Ride } from '../shared/motion.ts';
import type { Group, PerspectiveCamera } from 'three';

export const driverSeat = vec(driverX, 0.517, -0.076);
export const passengerSeat = vec(-driverX, 0.517, -0.076);
export const driverScale = 0.75;
const lookRight = (spin: number) => smooth(0.24, 0.98, -Math.sin(spin));

export function cockpit(car: Group) {
  const cabin = beetleCabin();
  car.add(cabin.root);
  const crew = travelers(car, true);
  for (const person of Object.values(crew)) person.root.scale.setScalar(driverScale);
  const hand = vec(), down = vec(0, -1, 0), lap = vec();
  let previousSteer = NaN;

  function arms(person: typeof crew.original, grip: number) {
    // Reach from a resting position in the lap to the two moving grips.
    for (const { side, arm } of person.limbs) {
      lap.set(-side * 0.07, -0.154, -0.152);
      hand.set(side * 0.158, 0.094, 0);
      cabin.wheel.localToWorld(hand);
      person.body.worldToLocal(hand).sub(arm.position).lerp(lap, 1 - grip);
      arm.scale.y = hand.length() / 0.222;
      arm.quaternion.setFromUnitVectors(down, hand.normalize());
    }
  }

  function update(ride: Pick<Ride, 'speed' | 'steer'>, inside: boolean, seats: Seating, spin = 0) {
    const driver = crew[seats.driver], passenger = crew[seats.passenger];
    driver.root.visible = seats.outside !== seats.driver;
    passenger.root.visible = seats.outside !== seats.passenger;
    // The camera sits inside the driver's head. Keep the other seat visible.
    driver.head.visible = driver.coat.visible = driver.scarf.visible = !inside;
    passenger.head.visible = passenger.coat.visible = passenger.scarf.visible = true;
    cabin.needle.rotation.z = 2.33 - 4.66 * speedFraction(ride.speed);
    passenger.head.rotation.y = inside ? 0.68 * lookRight(spin) : 0;
    if (previousSteer === ride.steer) return;
    previousSteer = ride.steer;
    cabin.wheel.rotation.z = ride.steer * 1.28;
    driver.root.position.copy(driverSeat);
    driver.head.rotation.set(0, ride.steer * 0.44, -ride.steer * 0.08);
    arms(driver, 1);
    passenger.root.position.copy(passengerSeat);
    arms(passenger, 0);
  }
  update({ steer: 0, speed: 0 }, false, seating('original'));
  return update;
}

// Keep the dashboard rigidly registered to the windscreen, including
// suspension pitch on a slope. Look around without moving the car's heading.
export function driverView(camera: PerspectiveCamera, car: Group, view) {
  camera.aspect = innerWidth / innerHeight;
  const portrait = camera.aspect < 1;
  // Lean forward slightly when looking across, so the passenger is
  // framed in profile instead of filling the lens with the back of a hat.
  const look = lookRight(view.spin);
  const z = portrait ? -0.21 : -0.068;
  camera.fov = clamp(((portrait ? 61 : 53) + 15 * look) * view.zoom, 36, 92);
  camera.position.set(driverX - 0.065 * look, 1.222, z + (-0.346 - z) * look);
  car.localToWorld(camera.position);
  camera.rotation.set(clamp(-0.146 - view.lift * 0.18, -0.9, 0.72), view.spin - 0.42 * look, 0, 'YXZ');
  camera.quaternion.premultiply(car.quaternion);
  camera.userData.proximity = 1;
  camera.userData.lookingUp = 0;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return 4.2;
}
