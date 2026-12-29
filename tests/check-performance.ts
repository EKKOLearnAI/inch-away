import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BufferGeometry, Mesh } from 'three';
import { terrainWindow } from '../game/journey/terrain.ts';
import { drivingQuality } from '../game/shared/driving-quality.ts';

test('只有持续低帧才调整内部分辨率，倒车、停车和切换均可恢复', () => {
  const sample = drivingQuality();
  function drive(s: number, fps: number, speed: number, frames: number) {
    let scale = 1;
    for (let i = 0; i < frames; i++) scale = sample(s, 1 / fps, speed);
    return scale;
  }
  assert.equal(drive(1100, 30, 0, 120), 1);
  assert.equal(drive(1100, 40, 4, 12), 1);
  assert.equal(drive(1100, 40, 4, 20), 0.84);
  assert.equal(drive(1100, 40, 4, 60), 0.74);
  assert.equal(drive(1100, 60, 4, 90), 0.74);
  assert.equal(drive(1100, 60, 4, 780), 1);
  assert.ok(drive(1550, 35, -2, 40) < 1);
  assert.equal(drive(1550, 30, 0, 1), 1);
  assert.ok(drive(1550, 35, 4, 40) < 1);
  assert.equal(sample(1550, 0, 4), 1);
  assert.equal(drive(2090, 30, 4, 120), 1);
  assert.ok(drive(53, 45, 3, 40) < 1);
  assert.equal(sample(222, 1 / 60, 3), 1);
});

test('选段按时间分批加载，优先车旁，再次跳转会放弃旧任务', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const terrain = terrainWindow();
  const built: number[] = [];
  for (let center = 0; center >= -400; center -= 20) {
    terrain.register(new Mesh(), center, function* () {
      for (let i = 0; i < 8; i++) {
        now++;
        yield;
      }
      built.push(center);
      return new BufferGeometry();
    });
  }
  terrain.select();
  assert.ok(terrain.update(-80));
  assert.equal(now, 4);
  assert.equal(built.length, 0);
  terrain.select();
  const gate = { target: { z: -100 } };
  for (let i = 0; i < 60; i++) {
    const start = now;
    if (!terrain.update(-322, gate)) break;
    assert.ok(now - start <= 4);
  }
  assert.equal(built[0], -320);
  assert.ok(built.includes(-100));
  assert.equal(new Set(built).size, built.length);
  assert.ok(terrain.active.size <= 12);
  assert.ok([...terrain.active].every((tile) => tile.mesh.geometry !== tile.distant));
  const count = built.length;
  terrain.update(-100, { target: { z: -322 } }, true);
  assert.equal(built.length, count);
  terrain.update(-220);
  assert.ok(built.includes(-220), '直接取景仍然需要同步准备近景');
});
