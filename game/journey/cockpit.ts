import { beetleCabin, driverX } from '../model-library/models/beetle-cabin.ts';
import { travelers } from './travelers.ts';
import { seating, type Seating } from './seating.ts';
import { clamp, smooth, vec } from '../shared/lib.ts';
import { speedFraction, type Ride } from '../shared/motion.ts';
import { localPoint } from './passage.ts';
import type { Walker } from './walking.ts';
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
  let previousSteer = NaN, previousSeats: Seating;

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
    const t = seats.exchange;
    driver.root.visible = seats.outside !== seats.driver;
    passenger.root.visible = seats.outside !== seats.passenger;
    // The camera sits inside the driver's head. Keep the other seat visible.
    driver.head.visible = driver.coat.visible = driver.scarf.visible = !inside;
    passenger.head.visible = passenger.coat.visible = passenger.scarf.visible = true;
    cabin.needle.rotation.z = 2.33 - 4.66 * speedFraction(ride.speed);
    const glance = Math.sin(Math.PI * smooth(0, 0.27, t));
    const slide = smooth(0.31, 0.76, t);
    const rise = Math.sin(Math.PI * slide);
    passenger.head.rotation.set(0.08 * glance,
      inside ? 0.68 * lookRight(spin) : 0.45 * glance + 0.1 * rise, -0.08 * rise);
    if (previousSteer === ride.steer && previousSeats.driver === seats.driver && previousSeats.exchange === t) return;
    previousSeats = seats;
    previousSteer = ride.steer;
    cabin.wheel.rotation.z = ride.steer * 1.28;
    // A glance, release the wheel, then scoot across after the driver
    // clears the seat. Let the incoming driver's hands catch up last.
    driver.root.position.copy(driverSeat);
    driver.body.rotation.set(0, 0, 0);
    driver.head.rotation.set(0, ride.steer * 0.44 - 0.5 * glance, -ride.steer * 0.08);
    arms(driver, 1 - smooth(0.08, 0.22, t));
    passenger.root.position.copy(passengerSeat).lerp(driverSeat, slide);
    passenger.root.position.y += 0.033 * rise;
    passenger.root.position.z -= 0.074 * rise;
    passenger.body.rotation.set(-0.12 * rise, 0.18 * rise, 0.1 * rise);
    arms(passenger, smooth(0.61, 0.84, t));
  }
  update({ steer: 0, speed: 0 }, false, seating('original'));
  return update;
}

// Frame the two seats through the windscreen. Push in as the passenger
// returns and pull back toward the landing side as the old driver leaves.
export function exchangeView(camera: PerspectiveCamera, car: Group, walker: Walker) {
  const { kind, progress } = walker.change;
  const close = kind === 'return' ? smooth(0.18, 0.96, progress) : 1 - smooth(0.26, 0.77, progress);
  const { x, z } = car.position;
  const local = localPoint({ x, z, yaw: car.rotation.y }, walker.x, walker.z);
  const target = vec(local.x * 0.51 * (1 - close) / car.scale.x, 0.98 + 0.16 * close, 0);
  camera.aspect = innerWidth / innerHeight;
  const approach = Math.max(0, -local.z - 0.5) * (1 - close);
  const half = Math.max(1.04 - 0.53 * close + 0.54 * approach, (1.58 - 0.69 * close) / camera.aspect);
  const reach = Math.max(3.45, 1.8 * half);
  camera.position.copy(target);
  camera.position.z -= reach / car.scale.x;
  camera.position.y += 0.48;
  car.localToWorld(camera.position);
  car.localToWorld(target);
  camera.lookAt(target);
  camera.fov = 2 * Math.atan(half / reach) * 180 / Math.PI;
  camera.userData.proximity = 1;
  camera.userData.lookingUp = 0;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return camera.position.distanceTo(target);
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
