import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { start, section, stationTurn, colS, exitZ, destination, snowStart, snowEnd } from './src/route.js';
import { handoff } from '../segment-02/src/route.js';
const { chromium } = createRequire(new URL('../segment-02/package.json', import.meta.url))('playwright-core');

assert.equal(start, handoff);
assert.ok(snowStart < colS && snowEnd - snowStart > 240);
assert.ok(section(stationTurn).x < start.x - 1);
assert.ok(Math.abs(section(stationTurn).slope) < 1e-9);
assert.ok(section(876).y > section(-start.z).y + 1.2);
for (let s = -start.z; s < -exitZ; s += 0.1) {
  const a = section(s),
    b = section(s + 0.1);
  assert.ok(Math.abs(a.slope - b.slope) < 0.005);
  assert.ok(Math.abs(a.grade - b.grade) < 0.003);
  if (s < colS) {
    assert.ok(b.y >= a.y - 1e-6);
    assert.ok(s < stationTurn ? a.slope <= 1e-8 : a.slope >= -1e-8);
  }
}
const browser = await chromium.launch({
  channel: 'chrome',
  args: process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-gpu'],
});
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1240, height: 720 } });
  const issues = [];
  page.on('console', (m) => {
    if (m.type() === 'error') issues.push(m.text().slice(0, 300));
  });
  page.on('pageerror', (e) => issues.push(e.message));
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) issues.push(req.url());
  });
  await page.goto(new URL('./index.html?test', import.meta.url).href);
  await page.waitForFunction(() => window.sceneReady);
  const pose = () => page.evaluate(() => ({ ...episode.state.ride }));
  const initial = await pose();
  assert.deepEqual(await page.evaluate(() => weather.settings), {
    preset: 'snow', name: '飘雪', cover: 37, intensity: 65, wind: 3, haze: 18,
    elevation: 7, azimuth: 122, brightness: 100,
  });
  assert.deepEqual([initial.x, initial.z, initial.yaw, initial.limit], [start.x, start.z, start.yaw, exitZ]);
  const physical = await page.evaluate(() => {
    const { car, snow, scene, lane, laneYaw, height } = episode;
    const cloud = scene.getObjectByName('Snow spray');
    const floor = (x, z) => height(x, z) + snow.pack.rise(x, z);
    function roll(s, speed = 0, distance = 0, dt = 0) {
      const z = -s,
        x = lane(z),
        yaw = laneYaw(z);
      car.park(x, z, yaw, snow.support);
      snow.update({ x, z, yaw, speed, steer: 0, distance }, dt);
    }
    let clearance = Infinity,
      contactError = 0;
    // Probe the lower edge of the plate in the pitched and rolled body frame.
    const point = car.position.clone();
    for (const s of [943, 951, 963, 978, 1015, 1054, 1111, 1136, 1198, 1216, 1226, 1231]) {
      roll(s);
      for (const u of [-0.221, 0, 0.221]) {
        car.localToWorld(point.set(u, 0.32 - 0.119 / 2, -2.104));
        clearance = Math.min(clearance, point.y - floor(point.x, point.z));
      }
      for (const w of car.contacts) contactError = Math.max(contactError, Math.abs(w.y - floor(w.x, w.z)));
    }
    function pass(from, direction) {
      let total = 0;
      for (let i = 0; i <= 54; i++) {
        const distance = direction * i * 0.12;
        roll(from + distance, direction * 4, distance, i ? 0.03 : 0);
        if (i > 20) total += cloud.count;
      }
      return total;
    }
    const fresh = pass(1083, 1),
      repeated = pass(1083, 1),
      reverse = pass(1154, -1);
    snow.reset();
    return { clearance, contactError, fresh, repeated, reverse };
  });
  console.log('车牌与雪面间距、轮胎接地误差、新雪与旧辙扬雪量、倒车扬雪量', physical);
  assert.ok(physical.clearance > 0 && physical.contactError < 0.025);
  assert.ok(physical.fresh > physical.repeated * 1.4 && physical.repeated > 0 && physical.reverse > 0);
  assert.equal(await page.locator('#next').isVisible(), false);
  await page.keyboard.down('s');
  await page.waitForFunction(() => episode.state.ride.z > -855);
  await page.keyboard.up('s');
  await page.keyboard.down('w');
  await page.waitForFunction(() => episode.state.ride.z < -857);
  await page.keyboard.up('w');
  assert.equal((await pose()).blocked, null);
  assert.equal(await page.locator('#next').isVisible(), false);
  const moveTo = (s) =>
    page.evaluate((s) => {
      const { lane, laneYaw, state, height } = episode;
      const x = lane(-s),
        yaw = laneYaw(-s);
      Object.assign(state.ride, {
        x,
        z: -s,
        yaw,
        follow: yaw,
        elevation: height(x, -s),
        speed: 0,
        blocked: null,
        steer: 0,
      });
    }, s);
  await moveTo(1052);
  await page.keyboard.down('w');
  await page.waitForFunction(() => episode.state.ride.z < -1055);
  assert.ok(
    await page.evaluate(() => {
      const { scene, car, snow } = episode;
      const { pack } = snow;
      return (
        pack.stamps > 4 &&
        car.contacts.length === 4 &&
        car.contacts.every((w) => pack.sample(w.x, w.z)[0] > 0.9) &&
        scene.getObjectByName('Snow spray').count > 0
      );
    }),
  );
  await page.keyboard.up('w');
  await page.keyboard.down('Space');
  await page.waitForFunction(
    () => !episode.state.ride.speed && !episode.scene.getObjectByName('Snow spray').count,
  );
  await page.keyboard.up('Space');
  // Drive and back across the same patch. Test the actual tyre positions
  // and the ridges outside each track, including after a texture window change.
  await moveTo(1133);
  await page.keyboard.down('w');
  await page.waitForFunction(() => episode.state.ride.z < -1136);
  await page.keyboard.up('w');
  await page.keyboard.down('Space');
  await page.waitForFunction(() => !episode.state.ride.speed);
  await page.keyboard.up('Space');
  const marks = await page.evaluate(() => {
    const {
      snow,
      car,
      state: { ride },
    } = episode;
    const { pack } = snow;
    return car.contacts.map(({ x, z, side }) => {
      const pressure = pack.sample(x, z)[0];
      const lip = pack.sample(
        x + side * 0.192 * Math.cos(ride.yaw),
        z - side * 0.192 * Math.sin(ride.yaw),
      )[1];
      const ahead = pack.sample(x - 4 * Math.sin(ride.yaw), z - 4 * Math.cos(ride.yaw))[0];
      return { x, z, pressure, lip, ahead };
    });
  });
  for (const w of marks) {
    assert.ok(w.pressure > 0.9 && w.lip > 0.5 && w.ahead === 0, JSON.stringify(w));
  }
  await page.keyboard.down('s');
  await page.waitForFunction(() => episode.state.ride.z > -1134);
  await page.keyboard.up('s');
  assert.ok(
    await page.evaluate(() => episode.car.contacts.every((w) => episode.snow.pack.sample(w.x, w.z)[0] > 0.9)),
  );
  await moveTo(1282);
  await page.waitForFunction(() => !episode.scene.getObjectByName('Snow spray').count);
  await moveTo(1135);
  await page.waitForFunction(() => episode.state.ride.z === -1135);
  assert.ok(
    await page.evaluate((points) => points.every((w) => episode.snow.pack.sample(w.x, w.z)[0] > 0.9), marks),
  );
  await moveTo(-exitZ - 2);
  await page.keyboard.down('w');
  await page.waitForFunction(() => episode.state.ride.blocked === '路段终点');
  assert.ok(Math.abs((await pose()).z - exitZ) < 0.001);
  assert.ok((await page.locator('#notice').innerText()).includes(destination));
  await page.keyboard.up('w');
  const { time, aligned, synced } = await page.evaluate(() => {
    const { scene } = episode;
    const falls = scene.getObjectsByProperty('name', '悬泉');
    const pools = scene.getObjectsByProperty('name', '岛顶泉潭');
    const outlets = scene
      .getObjectsByProperty('name', 'Glacial lake')
      .find((o) => o.material.uniforms.outlets).material.uniforms.outlets.value;
    const clock = falls[0].material.uniforms.clock;
    const effects = [
      ...falls,
      ...pools,
      scene.getObjectByName('飞溅水珠'),
      scene.getObjectByName('瀑底水雾'),
    ];
    const synced = effects.every((o) => o.material.uniforms.clock === clock);
    // Check the geometry at impact against the actual points used by the
    // lake shader. Moving a spring should move the foam with it.
    const aligned =
      pools.length === falls.length &&
      outlets.length === falls.length &&
      falls.every((o, i) => {
        const { position, uv } = o.geometry.attributes;
        const p = outlets[i];
        let closest = Infinity;
        for (let k = 0; k < uv.count; k++) {
          if (uv.getY(k) !== 1) continue;
          closest = Math.min(closest, Math.hypot(position.getX(k) - p.x, position.getZ(k) - p.y));
        }
        return closest < p.z;
      });
    return { time: clock.value, aligned, synced };
  });
  assert.ok(aligned && synced, '瀑流、落水点和停车时的水雾动画应保持同步');
  await page.waitForFunction(
    (t) => episode.scene.getObjectByName('悬泉').material.uniforms.clock.value > t + 0.5,
    time,
  );
  await page.keyboard.down('s');
  await page.waitForFunction(() => episode.state.ride.z > episode.state.ride.limit + 1);
  await page.keyboard.up('s');
  assert.equal((await pose()).blocked, null);
  assert.deepEqual(issues, []);
  console.log('Station, continuous grade, pass, snow tracks, spray, waterfall stop and reverse OK');
} finally {
  await browser.close();
}
