import { checkForestSound, checkRecording, monitorSound } from '../shared/check-audio.mjs';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { drive, startRide, blockedBy } from './src/drive.ts';

import { routeLength, entryZ, exitZ, handoff, previewEndZ } from './src/route.ts';
assert.ok(routeLength() >= 4 * routeLength(entryZ, -12.6));
assert.ok(routeLength(8.7, exitZ) >= 4 * routeLength(8.7, -12.6));
const tick = (r, overrides = {}, obstacles = []) =>
  drive(r, 1 / 30, { gas: false, reverse: false, turn: 0, brake: false, ...overrides }, obstacles);
const end = { ...startRide(), ...handoff, z: exitZ + 0.12 };
for (let i = 0; i < 40; i++) tick(end, { gas: true });
assert.ok(Math.abs(end.z - exitZ) < 0.0001 && end.speed === 0, 'episode boundary');
const beyond = startRide(handoff);
for (let i = 0; i < 44; i++) tick(beyond, { gas: true });
assert.ok(
  beyond.z < exitZ - 2 && beyond.limit === previewEndZ && beyond.yaw === handoff.yaw,
  'continue along the road',
);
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
const car = { ...startRide(), x: 0, z: 5, yaw: 0 };
const rock = [{ name: '岩石', x: 0, z: 0, r: 1.1 }];
for (let i = 0; i < 100; i++) tick(car, { gas: true }, rock);
assert.equal(car.blocked, '岩石');
assert.equal(car.speed, 0);
assert.equal(blockedBy(car.x, car.z, car.yaw, rock), null);
const stopZ = car.z;
for (let i = 0; i < 25; i++) tick(car, { reverse: true }, rock);
assert.ok(car.z > stopZ + 0.3);

await checkRecording(new URL('./index.html', import.meta.url), new URL('./src/birds.m4a', import.meta.url));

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
    assert.equal(await page.locator('#auto,#ride,#look,#music,#sound,#mixer,#reset,nav,input').count(), 0);
    assert.equal(await page.locator('#notice').innerText(), '');
    assert.equal(await page.evaluate(() => typeof window.viewScene), 'undefined');

    // A single first input must work without activating a start screen.
    // Two successive complete turns made as half-width drag gestures must
    // alternate exactly between the rear and the opposite side of the car.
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
    assert.ok(before.span > 100);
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
    assert.ok(forward.span > 100 && forward.pixels !== before.pixels, 'accelerate and steer');
    const reverse = await buttonPoint('reverse');
    await page.mouse.move(...reverse);
    await page.mouse.down();
    await page.waitForTimeout(680);
    await page.mouse.up();
    const backing = await fingerprint();
    assert.ok(backing.span > 100 && backing.pixels !== forward.pixels, 'reverse');
    assert.ok((await dragHalf()).pixels !== backing.pixels);
    await checkForestSound(page, [2, 31]);
    const levels = await page.evaluate(() => window.channels.map((v) => +v.toFixed(4)));
    assert.deepEqual(levels, [0.448, 0.45], 'engine and forest birds');
    await page.reload();
    await page.waitForFunction(() => window.sceneReady);
    const first = await fingerprint();
    if (mobile) await page.touchscreen.tap(186, 314);
    else await page.mouse.click(460, 210);
    await page.keyboard.press('3');
    await page.keyboard.press('f');
    assert.ok((await fingerprint()).pixels === first.pixels, 'tap and old camera keys do not leave driving');

    const opposite = await dragHalf();
    assert.ok(opposite.span > 100 && opposite.pixels !== first.pixels);
    assert.ok((await dragHalf()).pixels === first.pixels, 'return after 360°');
    assert.ok((await dragHalf()).pixels === opposite.pixels, 'no limit after 540°');
    assert.ok((await dragHalf()).pixels === first.pixels, 'return after 720°');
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
      assert.ok(zoom.span > 100 && zoom.pixels !== first.pixels);
      assert.ok((await dragHalf()).pixels !== zoom.pixels);
    } else {
      await page.mouse.wheel(0, -102);
      assert.notEqual((await fingerprint()).pixels, first.pixels, 'mouse zoom');
    }
    await page.keyboard.press('r');
    assert.ok((await fingerprint()).pixels === first.pixels);

    const lookUp = async () => {
      const x = width * 0.46;
      if (mobile) {
        await touch('touchStart', [[x, 695]]);
        await touch('touchMove', [[x, 442]]);
        await touch('touchMove', [[x, 103]]);
        await touch('touchEnd', []);
      } else {
        await page.mouse.move(x, 648);
        await page.mouse.down();
        await page.mouse.move(x, 64, { steps: 6 });
        await page.mouse.up();
      }
      return fingerprint();
    };
    const top = await lookUp();
    assert.ok(top.span > 90 && top.pixels !== first.pixels, 'sky has a visible canopy');
    await page.keyboard.press('r');
    assert.ok((await fingerprint()).pixels === first.pixels, 'restore chase camera');
    if (!mobile) {
      // Count instances of the 7x5 droplet sphere without adding debug
      // state or changing any of the scene code in the distributed page.
      await page.evaluate(() => {
        const gl = document.querySelector('canvas').getContext('webgl2');
        const draw = gl.drawElementsInstanced;
        window.drops = 0;
        gl.drawElementsInstanced = function (mode, count, type, offset, n) {
          if (count === 168) window.drops = Math.max(window.drops, n);
          return draw.call(this, mode, count, type, offset, n);
        };
      });
      await page.keyboard.down('w');
      await page.waitForFunction(() => window.drops > 40);
      await page.waitForFunction(() => document.querySelector('#notice').textContent.includes('请倒车'));
      await page.waitForTimeout(1800);
      const parked = await fingerprint();
      await page.evaluate(() => (window.drops = 0));
      await page.waitForTimeout(460);
      assert.equal(await page.evaluate(() => window.drops), 0, 'stationary wheels make no spray');
      assert.ok(parked.pixels === (await fingerprint()).pixels, 'blocked position holds with throttle pressed');
      await page.keyboard.up('w');
      await page.keyboard.down('s');
      await page.waitForTimeout(800);
      await page.keyboard.up('s');
      assert.ok(parked.pixels !== (await fingerprint()).pixels, 'reverse out of obstruction');
    }
    await page.setViewportSize({ width: 781, height: 800 });
    assert.ok((await fingerprint()).span > 100);
    assert.deepEqual(issues, []);
    console.log(mobile ? 'Touch viewport OK' : 'Desktop OK');
    await page.close();
  }
} finally {
  await browser.close();
}
