import assert from 'node:assert/strict';
import { test } from 'node:test';
import { vehicleState, type Obstacle } from '../game/shared/motion.ts';
import { itinerary } from '../game/journey/segments.ts';
import { localPoint } from '../game/journey/passage.ts';
import { bootPose, canBoard, leaveCar, walk, type Footfall } from '../game/journey/walking.ts';
import { companion, seating } from '../game/journey/seating.ts';
import { brushPlants, flexible } from '../game/shared/plant-contact.ts';
import { snowpack } from '../game/segment-03/src/snowpack.ts';
import { MeshStandardMaterial } from 'three';

const flat = { nearby: (): Obstacle[] => [], footing: () => 0 };
const park = () => vehicleState({ x: 0, z: 8, yaw: 0 }, itinerary.last.exitZ);

test('停稳后副驾优先从右边下车，司机从左边下车，检查两侧的安全落点', () => {
  const car = park();
  assert.equal(leaveCar(flat, { ...car, speed: -0.1 }), null);
  assert.equal(leaveCar(flat, car)?.x, 1.16);
  assert.equal(leaveCar(flat, car, 'driver')?.x, -1.16);
  const tree = { x: -1.16, z: 8, r: 0.57, name: '树' };
  const route = { ...flat, nearby: () => [tree] };
  const p = leaveCar(route, car, 'driver');
  assert.ok(p && p.x > 0 && canBoard(car, p));
  const right = { ...flat, nearby: () => [{ ...tree, x: 1.16 }] };
  const fallback = leaveCar(right, car);
  assert.ok(fallback && fallback.x < 0 && canBoard(car, fallback));
  assert.equal(leaveCar({ ...flat, nearby: () => [{ ...tree, r: 5 }] }, car), null);
  assert.equal(leaveCar({ ...flat, footing: (x, z) => (x || z !== 8 ? -2 : 0) }, car), null);
});

test('副驾先回来，司机再离座，两个方向的交接都不会同时下车', () => {
  const car = park();
  const landing = leaveCar(flat, car, 'driver');
  assert.ok(landing);
  for (const driver of ['original', 'girl'] as const) {
    const passenger = companion(driver);
    assert.equal(seating(driver).outside, null);
    assert.equal(seating(driver, landing).outside, passenger);
    for (let i = 0; i <= 100; i++) {
      const progress = i / 100;
      const boarding = seating(driver, { ...landing, change: { kind: 'return', progress, landing } });
      assert.equal(boarding.outside, i < 100 ? passenger : null);
      const swap = seating(driver, { ...landing, change: { kind: 'swap', progress } });
      assert.equal(swap.outside, i > 23 ? driver : null);
      assert.ok(swap.flight >= 0 && swap.flight <= 1);
    }
    assert.equal(seating(passenger, landing).outside, driver);
  }
});

test('步行绕开车身、障碍物和断崖，移动后仍能原路上车', () => {
  const car = park(), original = { ...car };
  const route = {
    nearby: () => [{ x: -1.16, z: 5.4, r: 0.28, name: '路桩' }],
    footing: (_x: number, z: number) => z > 8.4 ? -1 : z / 12,
  };
  const p = leaveCar(route, car, 'driver');
  assert.ok(p);
  walk(route, car, p, 3, 0, 0, 1);
  assert.equal(p.blocked, '路桩');
  assert.ok(p.z >= 5.87 && p.z < 5.92 && !canBoard(car, p));
  assert.equal(p.elevation, p.z / 12);
  walk(route, car, p, 3, 0, 0, -1);
  assert.equal(p.blocked, '陡坎');
  assert.ok(p.z > 8.35 && p.z <= 8.4 && canBoard(car, p));
  walk(route, car, p, 1, 0, 1, 0);
  assert.equal(p.blocked, '小黄车');
  assert.ok(p.x <= -0.798 && p.x > -0.85);
  assert.deepEqual(car, original);
});

test('正面受阻保留原因，沿车身斜走、松开方向和转身离开时清除', () => {
  const car = park(), p = leaveCar(flat, car, 'driver');
  assert.ok(p);
  walk(flat, car, p, 0.6, 0, 1, 0);
  assert.equal(p.blocked, '小黄车');
  walk(flat, car, p, 0.15, 0.05, 1, 0);
  assert.ok(p.speed > 0 && p.blocked === '小黄车');
  walk(flat, car, p, 0.15, 0, 1, 1);
  assert.ok(p.speed > 0.8 && !p.blocked);
  walk(flat, car, p, 0.1, 0, 1, 0);
  assert.equal(p.blocked, '小黄车');
  walk(flat, car, p, 0.1, 0, 0, 0);
  assert.equal(p.blocked, null);
  walk(flat, car, p, 0.1, 0, 1, 0);
  assert.equal(p.blocked, '小黄车');
  walk(flat, car, p, 0.1, 0, -1, 0);
  assert.equal(p.blocked, null);
});

test('步行受阻能区分陡坡、林地边缘和海岸深水区', () => {
  const car = park(), p = leaveCar(flat, car, 'driver');
  assert.ok(p);
  walk({ ...flat, footing: (_, z) => z < 7.9 ? 1 : 0 }, car, p, 0.3, 0, 0, 1);
  assert.equal(p.blocked, '陡坡');
  walk(flat, car, p, 10, 0, -1, 0, true);
  assert.equal(p.blocked, '林地边缘');
  const coast = vehicleState(itinerary.last.start, itinerary.last.exitZ);
  const beach = leaveCar(flat, coast, 'driver');
  assert.ok(beach);
  walk(flat, coast, beach, 3, -coast.follow, -1, 0);
  assert.equal(beach.blocked, '深水区');
});

test('五个起点均可下车，移动跟随视角，斜向不加速', () => {
  for (const { start } of itinerary.list) {
    const car = vehicleState(start, itinerary.last.exitZ);
    const p = leaveCar(flat, car, 'driver');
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
      assert.equal(p.blocked, '传送门');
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
  const blocked = leaveCar(flat, car, 'driver');
  assert.ok(blocked);
  for (let i = 0; i < 60; i++) walk(flat, car, blocked, 1 / 60, 0, 1, 0);
  assert.equal(blocked.speed, 0);
  assert.equal(blocked.step, null);
  const wet = { ...p, immersion: 1 };
  walk(flat, car, wet, 0.05, 0, 0, 1);
  walk(flat, car, p, 0.05, 0, 0, 1);
  assert.ok(wet.speed > 0 && wet.speed < p.speed);
});

test('小跑有双脚腾空的阶段，切换步态不跳步，每次鞋印落在支撑脚下', () => {
  const car = park();
  const p = leaveCar(flat, car);
  assert.ok(p);
  const steps: Footfall[] = [];
  let airborne = 0;
  for (let i = 0; i < 240; i++) {
    const old = p.phase;
    const running = i >= 30 && i < 180;
    walk(flat, car, p, 1 / 60, 0, 0, 1, running);
    assert.ok(p.phase > old && p.phase - old < 0.09);
    if (bootPose(p, 1).lift > 0.03 && bootPose(p, -1).lift > 0.03) airborne++;
    if (p.step) {
      const boot = bootPose(p, p.step.side);
      assert.ok(boot.lift < 0.001);
      assert.ok(Math.abs(p.step.z - (p.z + boot.z - 0.029)) < 1e-6);
      steps.push(p.step);
    }
  }
  assert.ok(airborne > 20);
  assert.ok(steps.every((s, i) => s.side === (i % 2 ? -1 : 1)));
  const steady = steps.filter(s => s.speed > 2.47);
  assert.ok(steady.length >= 7);
  assert.ok(steady.every((s, i) => !i || Math.abs(steady[i - 1].z - s.z - 0.54) < 0.002));
  assert.ok(p.run < 0.001);
});

test('小跑只消耗移动中的体力，耗尽后平稳降速，恢复四成才可再次小跑', () => {
  const car = park();
  const p = leaveCar(flat, car);
  assert.ok(p);
  const move = (frames: number, forward: number, hurry: boolean) => {
    for (let i = 0; i < frames; i++) walk(flat, car, p, 1 / 60, 0, 0, forward, hurry);
  };
  move(60, 0, true);
  assert.equal(p.stamina, 1);
  move(60, 1, true);
  assert.ok(p.speed > 2.47 && p.speed <= 2.48 && Math.abs(p.stamina - 0.8) < 1e-6);
  move(242, 1, true);
  assert.ok(p.tired && p.stamina < 0.01);
  move(60, 1, true);
  assert.ok(p.tired && Math.abs(p.speed - 1.23) < 0.001);
  move(120, 0, false);
  assert.ok(!p.tired && p.stamina > 0.4);
  move(30, 1, true);
  assert.ok(p.speed > 2.46);
  move(360, 0, false);
  assert.equal(p.stamina, 1);
  const blocked = leaveCar(flat, car, 'driver');
  assert.ok(blocked);
  walk(flat, car, blocked, 1, 0, 1, 0);
  for (let i = 0; i < 60; i++) walk(flat, car, blocked, 1 / 60, 0, 1, 0, true);
  assert.equal(blocked.speed, 0);
  assert.ok(blocked.stamina > 0.99);
});

test('脚印压进同一片雪，远离车辆后仍能留下印记，回到车边不产生跨区车辙', () => {
  const start = itinerary.list[2];
  const z = -975, x = start.lane(z);
  const car = vehicleState({ x, z, yaw: 0 }, itinerary.last.exitZ);
  const pack = snowpack();
  const wheel = { x, z, side: 1, front: false };
  pack.update(car, [wheel]);
  const wheelPressure = pack.sample(x, z)[0];
  const p = leaveCar(flat, car);
  assert.ok(p);
  const foot: Footfall = { x, z, yaw: 0, side: -1, ground: 'snow', depth: 0, speed: 1 };
  pack.update(car, [wheel], p, foot);
  assert.equal(pack.sample(x, z)[0], wheelPressure);
  const far = { x: start.lane(-1005), z: -1005 };
  Object.assign(p, far);
  const before = pack.rise(far.x, far.z);
  pack.update(car, [wheel], p, { ...foot, ...far });
  assert.ok(pack.rise(far.x, far.z) < before);
  assert.ok(pack.sample(far.x, far.z)[0] > 0.5);
  const n = pack.stamps;
  pack.update(car, [wheel], p);
  pack.update(car, [wheel]);
  assert.equal(pack.stamps, n);
  assert.equal(pack.sample(x, z)[0], wheelPressure);
  pack.reset();
  assert.equal(pack.rise(far.x, far.z), before);
});

test('旅人压弯的草会回弹，停车处的草保持受压', () => {
  const material = flexible(new MeshStandardMaterial());
  const shader = { uniforms: {} as Record<string, { value: { image: { data: Uint8Array } } }>, vertexShader: '' };
  material.onBeforeCompile(shader, null);
  const data = shader.uniforms.brushField.value.image.data;
  const tilt = (x: number) => data[Math.floor(x * 8) * 4 + 2];
  const car = { position: { x: 0, z: 0 }, rotation: { y: 0 }, wheelOffset: { x: 0.5, y: 0.86 } };
  const person = { x: 2, z: 0 };
  brushPlants(car, 0, person);
  assert.ok(tilt(0) > 180 && tilt(2) > 180 && tilt(3) === 0);
  for (let i = 0; i < 180; i++) {
    person.x = Math.min(3, person.x + 0.04);
    brushPlants(car, 1 / 60, person);
  }
  assert.ok(tilt(0) > 180 && tilt(2) < 5 && tilt(3) > 180);
});
