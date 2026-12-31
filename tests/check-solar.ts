import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceHour, daylightHours, morning, solarPosition, solarTime } from '../game/shared/solar.ts';

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-7, `${a} ≠ ${b}`);

test('默认 24 倍速，现实一小时走完一昼夜，暂停和低帧率不改变进度', () => {
  const { timeScale } = morning;
  assert.equal(timeScale, 24);
  near(advanceHour(9, 3600, timeScale), 9);
  near(advanceHour(9, 600, timeScale), 13);
  near(advanceHour(23.9, 30, timeScale), 0.1);
  near(advanceHour(22.5, 3600, 0), 22.5);
  let hour = 23.5;
  for (let i = 0; i < 600; ++i) hour = advanceHour(hour, 0.25, timeScale);
  near(hour, 0.5);
  assert.equal(solarTime(17.25), '17:15');
  assert.equal(solarTime(0), '00:00');
});

test('春分日东方升起、西方落下，午夜和正午高度相反', () => {
  const at = (hour: number) => solarPosition({ ...morning, hour });
  near(daylightHours(morning), 12);
  near(at(6).elevation, 0);
  near(at(6).azimuth, 90);
  near(at(18).azimuth, -90);
  near(at(18).elevation, 0);
  near(at(12).elevation, 55);
  near(at(0).elevation, -55);
  assert.ok(at(5.9).elevation < 0 && at(18.1).elevation < 0);
});

test('季节和纬度改变日长，极昼、极夜和天顶的角度都有限', () => {
  const summer = { ...morning, dayOfYear: 172 };
  assert.ok(daylightHours(summer) > 12 && daylightHours({ ...summer, latitude: -35 }) < 12);
  near(daylightHours({ ...summer, latitude: 80 }), 24);
  near(daylightHours({ ...summer, latitude: -80 }), 0);
  for (const latitude of [-90, 0, 90]) {
    for (let hour = 0; hour < 24; hour += 0.25) {
      const pos = solarPosition({ ...morning, hour, latitude });
      assert.ok(Math.abs(pos.azimuth) <= 180 && Math.abs(pos.elevation) <= 90);
    }
  }
});
