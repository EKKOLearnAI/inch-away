import assert from 'node:assert/strict';
import { test } from 'node:test';
import { vehicleState, type Obstacle } from '../game/shared/motion.ts';
import { itinerary } from '../game/journey/segments.ts';
import { localPoint } from '../game/journey/passage.ts';
import { canBoard, leaveCar, walk, type Footfall } from '../game/journey/walking.ts';
const flat = { nearby: (): Obstacle[] => [], footing: () => 0 };
const park = () => vehicleState({ x: 0, z: 8, yaw: 0 }, itinerary.last.exitZ);

test('行车中不能下车，驾驶侧被挡住时改用另一侧，四周被堵时留在车内', () => {
  const car = park();
  assert.equal(leaveCar(flat, { ...car, speed: -0.1 }), null);
  const tree = { x: -1.16, z: 8, r: 0.33, name: '树' };
  const route = { ...flat, nearby: () => [tree] };
  const p = leaveCar(route, car);
  assert.ok(p && p.x > 0 && canBoard(car, p));
  assert.equal(leaveCar({ ...flat, nearby: () => [{ ...tree, r: 5 }] }, car), null);
  assert.equal(leaveCar({ ...flat, footing: (x, z) => (x || z !== 8 ? -2 : 0) }, car), null);
});

test('步行绕开车身、障碍物和断崖，移动后仍能原路上车', () => {
  const car = park(), original = { ...car };
  const route = {
    nearby: () => [{ x: -1.16, z: 5.4, r: 0.28, name: '路桩' }],
    footing: (_x: number, z: number) => z > 8.4 ? -1 : z / 12,
  };
  const p = leaveCar(route, car);
  assert.ok(p);
  walk(route, car, p, 3, 0, 0, 1);
  assert.ok(p.z >= 5.87 && p.z < 5.92 && !canBoard(car, p));
  assert.equal(p.elevation, p.z / 12);
  walk(route, car, p, 3, 0, 0, -1);
  assert.ok(p.z > 8.35 && p.z <= 8.4 && canBoard(car, p));
  walk(route, car, p, 1, 0, 1, 0);
  assert.ok(p.x <= -0.798 && p.x > -0.85);
  assert.deepEqual(car, original);
});

test('五个起点均可下车，移动跟随视角，斜向不加速', () => {
  for (const { start } of itinerary.list) {
    const car = vehicleState(start, itinerary.last.exitZ);
    const p = leaveCar(flat, car);
    assert.ok(p && canBoard(car, p));
    // Step diagonally toward the road, away from the narrow snow shoulder.
    walk(flat, car, p, 0.2, -car.follow, 1, 1);
    assert.ok(Math.abs(p.distance - 0.246) < 1e-8);
    assert.ok(Math.abs(p.yaw + Math.PI / 4) < 0.1);
    const first = { ...p };
    walk(flat, car, p, 0.2, Math.PI / 2 - car.follow, 0, 1);
    assert.ok(p.x < first.x && p.z === first.z);
  }
});

test('只能驾车穿过传送门，步行不会进入两段之间的空白地带', () => {
  for (const { forward, reverse } of itinerary.links) {
    for (const { source, sign } of [forward, reverse]) {
      const car = vehicleState({
        x: source.x + sign * Math.sin(source.yaw) * 2,
        z: source.z + sign * Math.cos(source.yaw) * 2,
        yaw: source.yaw,
      }, itinerary.last.exitZ);
      const p = leaveCar(flat, car);
      assert.ok(p);
      walk(flat, car, p, 3, 0, 0, sign);
      const gap = localPoint(source, p.x, p.z).z * sign;
      assert.ok(gap >= 0.19 && gap < 0.25, String(gap));
    }
  }
});

test('落脚与步幅同步。停下和抵住车身时不会连续制造脚印', () => {
  const car = park();
  const p = leaveCar(flat, car);
  assert.ok(p);
  const steps: Footfall[] = [];
  for (let i = 0; i < 90; i++) {
    walk(flat, car, p, 1 / 60, 0, 0, 1);
    if (p.step) steps.push(p.step);
  }
  assert.deepEqual(steps.map((s) => s.side), [1, -1, 1, -1, 1]);
  assert.ok(steps.every((s, i) => !i || Math.abs(steps[i - 1].z - s.z - 0.34) < 0.002));
  walk(flat, car, p, 1 / 60, 0, 0, 0);
  assert.equal(p.step, null);
  const blocked = leaveCar(flat, car);
  assert.ok(blocked);
  for (let i = 0; i < 60; i++) walk(flat, car, blocked, 1 / 60, 0, 1, 0);
  assert.equal(blocked.speed, 0);
  assert.equal(blocked.step, null);
});
