import { checkPlantContact } from '../shared/check-plant-contact.mjs';
import { section, colS, side } from '../segment-03/src/route.js';
import { bendStart } from './src/pass.js';
import { checkForestSound, checkRecording, monitorSound } from '../shared/check-audio.mjs';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { drive, startRide, blockedBy } from './src/drive.js';
import {
  birdLevel,
  waterfallLevel,
  windTurbines,
  treelineGateS,
  routeLength,
  startZ,
  exitZ,
  episode1Handoff,
  handoff,
  previewEndZ,
  lane,
  laneYaw,
} from './src/route.js';

checkPlantContact();

// Keep the full alpine route independent of the car's cruising speed.
const totalLength = routeLength(startZ, exitZ);
assert.ok(totalLength >= 760, `Expected >=760 units, got ${totalLength.toFixed(1)}`);

const tick = (r, overrides = {}, obstacles = []) =>
  drive(r, 1 / 30, { gas: false, reverse: false, turn: 0, brake: false, ...overrides }, obstacles);

// Start pose continuity with Episode 1's exit
const initial = startRide();
assert.equal(initial.x, episode1Handoff.x);
assert.equal(initial.z, startZ);
assert.equal(initial.yaw, 0);

// Episode 2 exit boundary & #next preview continuation
const end = { ...startRide(), ...handoff, z: exitZ + 0.12 };
for (let i = 0; i < 40; i++) tick(end, { gas: true });
assert.ok(Math.abs(end.z - exitZ) < 0.001 && end.speed === 0, 'episode 2 boundary');

const beyond = startRide(handoff, true);
assert.equal(beyond.limit, previewEndZ);
assert.equal(beyond.z, handoff.z);
assert.equal(beyond.yaw, handoff.yaw);
// Only this test driver supplies steering. Check both sides of the pass.
let previousHeight = section(-handoff.z).y,
  crest = -Infinity;
for (let i = 0; i < 3700 && !beyond.blocked; i++) {
  const error = Math.atan2(beyond.x - lane(beyond.z - 2.3), 2.3) - beyond.yaw;
  tick(beyond, { gas: true, turn: Math.sign(1.22 * error - beyond.steer) });
  const s = -beyond.z;
  assert.ok(Math.abs(side(beyond.x, beyond.z)) < 0.5, 'stay on the mountain road');
  const { y } = section(s);
  assert.ok(s < colS ? y >= previousHeight - 0.001 : y <= previousHeight + 0.001);
  crest = Math.max(crest, y);
  previousHeight = y;
}
assert.equal(beyond.blocked, '路段终点');
assert.ok(Math.abs(beyond.z - previewEndZ) < 0.001 && Math.abs(beyond.x - section(-previewEndZ).x) < 0.5);
assert.ok(crest > section(bendStart).y + 35 && crest > previousHeight + 8);
assert.ok(routeLength(exitZ, previewEndZ) > 500);
assert.equal(blockedBy(12, -858, -Math.PI / 2, []), null, 'access to station clearing');
assert.equal(blockedBy(-7, -858, 0, []), '山路边缘', 'outside the turnout');

// Steering, progressive return & no road-following lock
const free = startRide();
for (let i = 0; i < 15; i++) tick(free, { turn: 1, gas: true });
const wheel = free.steer;
tick(free, { gas: true });
assert.ok(free.steer > 0 && free.steer < wheel, 'progressive return');
for (let i = 0; i < 25; i++) tick(free, { gas: true });
assert.equal(free.steer, 0);
assert.ok(free.yaw > startRide().yaw, 'steering changes heading');
const heading = free.yaw;
for (let i = 0; i < 36; i++) tick(free, { gas: true });
assert.equal(free.yaw, heading, 'no road-following correction');

// Obstacle collision & reverse out
const car = { ...startRide(), x: 0.28, z: -112, yaw: 0 };
const rock = [{ name: '山石', x: 0.28, z: -117, r: 1.1 }];
for (let i = 0; i < 100; i++) tick(car, { gas: true }, rock);
assert.equal(car.blocked, '山石');
assert.equal(car.speed, 0);
assert.equal(blockedBy(car.x, car.z, car.yaw, rock), null);
const stopZ = car.z;
for (let i = 0; i < 25; i++) tick(car, { reverse: true }, rock);
assert.ok(car.z > stopZ + 0.3);

await checkRecording(new URL('./index.html', import.meta.url), new URL('./src/birds.m4a', import.meta.url));
assert.equal(waterfallLevel(1209), 0);
assert.ok(waterfallLevel(1300) > 0 && waterfallLevel(1300) < 1);
assert.equal(waterfallLevel(-previewEndZ), 1);
assert.equal(birdLevel(-startZ), 1);
assert.ok(birdLevel(treelineGateS - 10) > 0 && birdLevel(treelineGateS - 10) < 1);
for (const s of [treelineGateS, 282, 618, -handoff.z, -previewEndZ]) assert.equal(birdLevel(s), 0);

const browser = await chromium.launch({
  channel: 'chrome',
  args: process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-gpu'],
});
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      offline: true,
      hasTouch: mobile,
      viewport: mobile ? { width: 390, height: 844 } : { width: 1240, height: 720 },
    });
    const issues = [];
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) issues.push(r.url());
    });
    page.on('pageerror', (e) => issues.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') issues.push(m.text().slice(0, 600));
    });
    await page.addInitScript(monitorSound);
    await page.goto(new URL('./index.html?test', import.meta.url).href);
    await page.waitForFunction(
      () => window.sceneReady === true || document.querySelector('#loading')?.textContent.includes('失败'),
      null,
      { timeout: 25000 },
    );
    assert.deepEqual(issues, []);

    const fingerprint = () =>
      page.evaluate(async () => {
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const src = document.querySelector('canvas'),
          out = document.createElement('canvas');
        out.width = 56;
        out.height = 36;
        const c = out.getContext('2d');
        c.drawImage(src, 0, 0, 56, 36);
        const raw = c.getImageData(0, 0, 56, 36).data;
        const red = raw.filter((_, i) => i % 4 === 0);
        return { pixels: out.toDataURL(), span: Math.max(...red) - Math.min(...red) };
      });

    assert.equal(await page.locator('#hud button:visible').count(), 5);
    assert.equal(await page.locator('#notice').innerText(), '');
    assert.equal(await page.evaluate(() => typeof window.viewScene), 'undefined');

    const width = page.viewportSize().width;
    const cdp = mobile ? await page.context().newCDPSession(page) : null;
    const touch = (type, points) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const dragHalf = async () => {
      if (mobile) {
        await touch('touchStart', [[width * 0.75, 300]]);
        await touch('touchMove', [[width * 0.5, 300]]);
        await touch('touchMove', [[width * 0.25, 300]]);
        await touch('touchEnd', []);
      } else {
        await page.mouse.move(width * 0.75, 300);
        await page.mouse.down();
        await page.mouse.move(width * 0.25, 300, { steps: 4 });
        await page.mouse.up();
      }
      return fingerprint();
    };

    const before = await fingerprint();
    assert.ok(before.span > 90);

    const buttonPoint = async (action) => {
      const { x, y, width, height } = await page.locator('[data-action=' + action + ']').boundingBox();
      return [x + width / 2, y + height / 2];
    };
    if (mobile) {
      await touch('touchStart', [await buttonPoint('gas'), await buttonPoint('left')]);
      await page.waitForTimeout(600);
      assert.equal(await page.locator('.held').count(), 2);
      assert.match(await page.locator('#steer span').textContent(), /左/);
      await touch('touchEnd', []);
      await page.waitForTimeout(1200);
      assert.equal(await page.locator('.held').count(), 0);
    } else {
      await page.keyboard.down('w');
      await page.keyboard.down('a');
      await page.waitForTimeout(690);
      assert.match(await page.locator('#steer span').textContent(), /左/);
      await page.keyboard.up('a');
      await page.keyboard.up('w');
      await page.keyboard.down('Space');
      await page.waitForTimeout(400);
      await page.keyboard.up('Space');
    }
    await page.waitForFunction(() => document.querySelector('#steer span').textContent === '0°');
    const forward = await fingerprint();
    assert.ok(forward.span > 90 && forward.pixels !== before.pixels, 'accelerate and steer');

    const reverse = await buttonPoint('reverse');
    await page.mouse.move(...reverse);
    await page.mouse.down();
    await page.waitForTimeout(680);
    await page.mouse.up();
    const backing = await fingerprint();
    assert.ok(backing.span > 90 && backing.pixels !== forward.pixels, 'reverse');

    await checkForestSound(page, [2, 4, 31]);

    await page.reload();
    await page.waitForFunction(() => window.sceneReady, null, { timeout: 25000 });
    const first = await fingerprint();
    const opposite = await dragHalf();
    assert.ok(opposite.span > 90 && opposite.pixels !== first.pixels, 'orbit 180');
    assert.ok((await dragHalf()).pixels === first.pixels, 'return after 360°');

    if (mobile) {
      await touch('touchStart', [
        [145, 400],
        [245, 400],
      ]);
      await touch('touchMove', [
        [80, 400],
        [310, 400],
      ]);
      await touch('touchEnd', []);
      const zoom = await fingerprint();
      assert.ok(zoom.span > 90 && zoom.pixels !== first.pixels);
    } else {
      await page.mouse.wheel(0, -102);
      assert.notEqual((await fingerprint()).pixels, first.pixels, 'mouse zoom');
    }
    await page.keyboard.press('r');
    assert.ok((await fingerprint()).pixels === first.pixels, 'restore chase camera');

    await page.setViewportSize({ width: 781, height: 800 });
    assert.ok((await fingerprint()).span > 90);
    assert.deepEqual(issues, []);
    console.log(mobile ? 'Touch viewport OK' : 'Desktop OK');
    await page.close();
  }

  // Thin petals used to produce fully clipped primary colours high on the
  // slopes. Sample several sub-pixel positions, excluding the car and its lamps.
  const alpine = await browser.newPage({
    offline: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  const errors = [];
  alpine.on('pageerror', (e) => errors.push(e.message));
  alpine.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 600));
  });
  await alpine.goto(new URL('./index.html?capture', import.meta.url).href);
  await alpine.waitForFunction(() => window.sceneReady, null, { timeout: 25000 });
  // Test each corner, including the downhill side, and keep the door clear.
  const turbines = await alpine.evaluate(() => {
    const { scene, height } = episode;
    return scene.getObjectsByProperty('name', '风机基座').map((pad) => {
      const { position } = pad.geometry.attributes;
      const point = pad.position.clone();
      for (let i = 0; i < position.count; i++) {
        pad.localToWorld(point.fromBufferAttribute(position, i));
        const dy = point.y - height(point.x, point.z);
        if (position.getY(i) < 0 ? dy > -0.1 : dy < 0.25)
          throw Error('风机基座露底或被地形掩埋 ' + pad.parent.position.z);
      }
      return -pad.parent.position.z;
    });
  });
  assert.deepEqual(turbines, windTurbines.map(([s]) => s));

  // Each pile has a single mesh and collision disc. Check the actual
  // model against the slope and camera clearance at all five locations.
  const markers = await alpine.evaluate(() => {
    const { scene, obstacles, height, lane } = episode;
    const piles = scene.getObjectsByProperty('name', '玛尼堆');
    return piles.map((pile) => {
      const { x, y, z } = pile.position;
      const marker = obstacles.find((o) => o.name === '垒石路标' && o.z === z);
      setPose(lane(z), z);
      let verge = 0;
      scene.traverseVisible((batch) => {
        if (!batch.isInstancedMesh || !batch.material.userData.flexible) return;
        const m = batch.instanceMatrix.array;
        for (let i = 0; i < batch.count; i++) {
          const k = i * 16 + 12;
          if (Math.abs(m[k + 2] - z) > 3) continue;
          const d = Math.hypot(m[k] - x, m[k + 2] - z);
          if (d < 0.54) throw Error('花草与玛尼堆重合 ' + z);
          if (d < 3) verge++;
        }
      });
      if (!verge) throw Error('玛尼堆附近植被缺失 ' + z);
      const { position, color } = pile.geometry.attributes;
      const point = pile.position.clone();
      let base = Infinity, top = -Infinity, warm = false, cool = false;
      for (let i = 0; i < position.count; i++) {
        pile.localToWorld(point.fromBufferAttribute(position, i));
        if (point.y < y + 0.1) base = Math.min(base, point.y - height(point.x, point.z));
        top = Math.max(top, point.y);
        warm ||= color.getX(i) > color.getZ(i) * 1.25;
        cool ||= color.getZ(i) > color.getX(i) * 1.15;
      }
      if (!pile.visible || !warm || !cool || !(base < 0)) throw Error('玛尼堆未接地或石色缺失 ' + z);
      if (marker?.x !== x || Math.abs(top - marker.top) > 0.001) throw Error('玛尼堆碰撞位置 ' + z);
      return marker;
    });
  });
  assert.deepEqual(markers.map((o) => -o.z), [226, 348, 474, 614, 744]);
  for (const marker of markers) {
    const { x, z } = marker;
    assert.equal(blockedBy(x, z, laneYaw(z), [marker]), marker.name);
    assert.equal(blockedBy(lane(z), z, laneYaw(z), [marker]), null);
  }
  console.log('Turbine foundations, five cairns, plant clearance and driving checks passed');

  // At a fixed pose the finish must change progressively and reset cleanly.
  const levels = await alpine.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const sample = document.createElement('canvas');
    sample.width = canvas.width;
    sample.height = canvas.height;
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    function pixels(level) {
      window.setDirt(level);
      window.viewScene(3, 1.04, 0, 0.49);
      ctx.drawImage(canvas, 0, 0);
      return ctx.getImageData(0, 0, sample.width, sample.height).data;
    }
    const clean = pixels(0);
    return [0.5, 1, 0].map((level) => {
      const data = pixels(level);
      let delta = 0;
      for (let i = 0; i < data.length; i++) delta += Math.abs(data[i] - clean[i]);
      return delta;
    });
  });
  assert.ok(
    levels[0] > 0 && levels[1] > levels[0] && levels[2] === 0,
    'road dirt and clean reset: ' + levels,
  );
  for (const start of [282, 481, 523, 612, 657]) {
    const poses = Array.from({ length: 8 }, (_, i) => {
      const z = -start - i / 10;
      return [lane(z), z, laneYaw(z)];
    });
    const clipped = await alpine.evaluate((poses) => {
      const frame = document.querySelector('canvas');
      const sample = document.createElement('canvas');
      sample.width = frame.width;
      sample.height = Math.floor(frame.height * 0.48);
      const ctx = sample.getContext('2d', { willReadFrequently: true });
      let total = 0;
      for (const pose of poses) {
        window.setPose(...pose);
        ctx.drawImage(frame, 0, 0);
        const { data } = ctx.getImageData(0, 0, sample.width, sample.height);
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i],
            g = data[i + 1],
            b = data[i + 2];
          if (Math.max(r, g, b) >= 248 && Math.min(r, g, b) <= 6) total++;
        }
      }
      return total;
    }, poses);
    assert.ok(clipped < 5, `unexpected clipped colour specks near ${start}: ${clipped}`);
  }
  // Check real scene obstacles, resume, and the road beyond the station.
  await alpine.addInitScript(monitorSound);
  await alpine.goto(new URL('./index.html#station', import.meta.url).href);
  await alpine.waitForFunction(() => window.sceneReady && !document.querySelector('#hud').hidden);
  await alpine.keyboard.down('w');
  await alpine.waitForSelector('#next:visible', { timeout: 14000 });
  await alpine.keyboard.up('w');
  await alpine.keyboard.down('Space');
  await alpine.waitForFunction(() => localStorage.getItem('acorn-post.episode2.exit'));
  await alpine.keyboard.up('Space');
  const parked = await alpine.evaluate(() => JSON.parse(localStorage.getItem('acorn-post.episode2.exit')));
  assert.ok(parked.z <= -855 && parked.z > exitZ && Math.abs(parked.x - handoff.x) < 0.001);
  await alpine.locator('#next').click();
  assert.ok(await alpine.locator('#next').isHidden());
  await alpine.keyboard.down('w');
  await alpine.waitForTimeout(1000);
  await alpine.keyboard.up('w');
  assert.doesNotMatch(await alpine.locator('#notice').innerText(), /遇到/);
  assert.deepEqual(
    await alpine.evaluate(() => window.soundStarts.map((s) => s.length).sort((a, b) => a - b)),
    [2, 4],
    'station and ascent start only the engine and wind',
  );
  console.log('Forest and mountain audio OK');
  assert.deepEqual(errors, []);
  console.log('Meadow, lakes and ridge colour checks OK');
  await alpine.close();
} finally {
  await browser.close();
}
