import assert from 'node:assert/strict';
import { chromium } from '../segment-02/node_modules/playwright-core/index.mjs';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
try {
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      offline: true,
      hasTouch: touch,
      viewport: touch ? { width: 360, height: 780 } : { width: 1240, height: 720 },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 500));
    });
    const url = new URL('index.html?test#rock-1344', import.meta.url);
    await page.goto(url.href);
    await page.waitForFunction(() => window.sceneReady, null, { timeout: 60000 });
    assert.equal(await page.evaluate(() => journey.state.ride.z), -1344);
    const click = (selector) => (touch ? page.tap(selector) : page.click(selector));
    for (const s of [49, 677, 1001, 1269, 1344, 1456]) {
      await click('#choose-segment');
      await page.waitForSelector('dialog[open]');
      assert.equal(await page.locator('[data-rock]').count(), 6);
      if (
        await page.evaluate(
          () =>
            document.querySelector('.segment-scroll').scrollWidth >
            document.querySelector('.segment-scroll').clientWidth + 1,
        )
      )
        throw Error('菜单超宽');
      await click('[data-rock="' + s + '"]');
      assert.equal(new URL(page.url()).hash, '#rock-' + s);
      const spot = await page.evaluate(() => {
        const { state, nearby, road } = journey;
        const { ride } = state;
        const at = road.itinerary.at(ride.z);
        const hit = at.blockedBy(ride.x, ride.z, ride.yaw, nearby(ride.z), ride.limit);
        return [ride.z, ride.speed, hit || null];
      });
      assert.deepEqual(spot, [-s, 0, null]);
    }
    const result = await page.evaluate(() => {
      const { road, scene, renderer } = journey;
      const types = new Set(),
        shapes = new Set();
      let contacts = 0;
      for (const s of [32, 677, 1001, 1269, 1344, 1456]) {
        setPose(road.lane(-s), -s);
        scene.traverse((o) => {
          if (!['路肩碎砾', '路肩风化岩', '垭口层岩', '长苔溪石', 'Alpine divide'].includes(o.name)) return;
          types.add(o.name);
          if (!shapes.has(o.geometry)) {
            shapes.add(o.geometry);
            for (const attr of Object.values(o.geometry.attributes))
              if (!attr.array.every(Number.isFinite)) throw Error(o.name);
            if (!o.geometry.index.array.every((k) => k < o.geometry.attributes.position.count))
              throw Error(o.name);
          }
          if (['路肩碎砾', '路肩风化岩', '垭口层岩'].includes(o.name)) {
            const m = o.matrixWorld.clone();
            for (let j = 0; j < o.count; j++) {
              o.getMatrixAt(j, m);
              const [x, y, z] = m.elements.slice(12, 15);
              if (y > road.height(x, z) + 0.002) throw Error(o.name + ' 未接地 ' + [x, y, z]);
              contacts++;
            }
          }
        });
      }
      if (renderer.getContext().getError()) throw Error('WebGL 错误');
      return { types: [...types], meshes: shapes.size, contacts };
    });
    console.log(touch ? '触屏模拟' : '桌面', result);
    assert.equal(result.types.length, 5);
    assert.ok(result.contacts > 300);
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
