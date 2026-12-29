import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { coastSegment, lane, sand, exitZ } from './src/route.js';
import { surfLevel } from './src/surf.js';
const { chromium } = createRequire(new URL('../segment-02/package.json', import.meta.url))('playwright-core');

assert.equal(coastSegment.handoff.x, lane(coastSegment.handoff.z));
for (let i = coastSegment.entryS * 10; i <= -exitZ * 10; i++) {
  const z = -i / 10,
    x = lane(z);
  assert.ok(Math.abs(x - lane(z + 0.1)) < 0.1);
  assert.equal(coastSegment.blockedBy(x, z, 0, []), null);
}
assert.equal(coastSegment.blockedBy(lane(-2140) + 4, -2140, 0, []), '深水区');
assert.equal(coastSegment.blockedBy(lane(exitZ), exitZ - 0.01, 0, []), '路段终点');
assert.ok(sand(lane(-2140), -2140) < 0);
assert.equal(surfLevel(0, -1806), 0);
assert.ok(surfLevel(lane(-2008), -2008) > 0);
assert.ok(surfLevel(lane(-2110) - 1, -2110) > surfLevel(lane(-2110) + 1, -2110));

const browser = await chromium.launch({
  channel: 'chrome',
  args: process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-gpu'],
});
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 540, height: 960 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 600));
  });
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  await page.goto(new URL('./index.html?capture', import.meta.url).href);
  await page.waitForFunction(() => window.sceneReady || document.body.innerText.includes('失败'), null, {
    timeout: 60000,
  });
  assert.deepEqual(errors, []);
  const report = await page.evaluate(() => {
    const { state, scene, road, nearby, renderer } = journey;
    const r = state.ride;
    const beach = scene.getObjectByName('珠光海岸');
    const tracks = beach.getObjectByName('潮沙车辙').geometry;
    const spray = beach.getObjectByName('Tyre spray');
    const geometries = ['珍珠母螺拱', '蔷薇海星', '扇贝', '椰叶', '潮池与海浪'].map(
      (name) => beach.getObjectByName(name).geometry.attributes.position.count,
    );
    const glass = beach.getObjectByName('潮池海玻璃').material.transmission;
    const grain = beach.getObjectByName('椰干').geometry.getAttribute('scar').count;
    const start = [r.z, weather.settings.haze, weather.settings.wind, beach.visible];
    const palms = journey.obstacles.filter((o) => o.name === '椰树').length;
    const islands = beach.children.filter((o) => o.name === '远海岛屿').length;
    const reef = beach.children.filter((o) => o.name === '浅滩白礁').reduce((n, o) => n + o.count, 0);
    const clumps = beach.children.some((o) => o.name === '海滨露兜');
    const flowers = new Set(beach.children.filter((o) => o.name === '沙丘野花').map((o) => o.geometry)).size;
    const minerals = beach.children
      .filter((o) => o.name === '远海岛屿')
      .every((o) => o.geometry.hasAttribute('mineral'));
    const firstCount = tracks.drawRange.count;
    const hermit = beach.getObjectByName('寄居蟹');
    const legs = hermit.children.filter((o) => o.name === '步足');
    const before = legs.map((leg) => leg.quaternion.clone());
    const forest = beach.getObjectByName('海岛阔叶林');
    const branches = forest.material.alphaTest > 0 && forest.geometry.getAttribute('uv').count > 1000;
    const sea = beach.getObjectByName('潮池与海浪').material.uniforms;
    const pressure = () =>
      journey.car.contacts.map(({ x, z, side }, i) => {
        const p = sea.wake.value[(i * sea.wake.value.length) / 4];
        const forward = (x - p.x) * Math.sin(r.yaw) + (z - p.y) * Math.cos(r.yaw);
        return { forward, side, power: p.w };
      });
    const advance = (frames) => {
      for (let i = 0; i < frames; i++) {
        const error = Math.atan2(r.x - road.lane(r.z - 2.3), 2.3) - r.yaw;
        road.drive(
          r,
          1 / 30,
          { gas: true, reverse: false, brake: false, turn: Math.sign(1.22 * error - r.steer) },
          nearby(r.z),
        );
        drawFrame(1 / 30);
      }
    };
    advance(16);
    const more = tracks.drawRange.count - firstCount;
    // The first hermit pauses to forage before taking its first step.
    drawFrame(1.5);
    const walking =
      legs.length === 4 &&
      legs.some((leg, i) => leg.quaternion.angleTo(before[i]) > 0.01) &&
      !!hermit.getObjectByName('斑纹螺壳');
    const dry = [r.immersion, spray.count, sea.washActive.value];
    road.resetSurface();
    setPose(road.lane(-2104) - 1.28, -2104);
    r.speed = 3.4;
    for (let i = 0; i < 5; i++) {
      road.drive(r, 1 / 30, { gas: true, reverse: false, brake: false, turn: 0 }, nearby(r.z));
      drawFrame(1 / 30);
    }
    const side = pressure();
    const leftOnly =
      side.some((w) => w.side < 0 && w.power > 0) && side.every((w) => w.side < 0 || w.power === 0);
    road.resetSurface();
    setPose(road.lane(-2138), -2138);
    r.speed = 4.725;
    advance(28);
    const slowed = r.speed;
    const bow = pressure().every((w) => w.forward > 0 && w.power > 0);
    const drops = spray.count;
    const fan = beach.getObjectByName('轮侧水帘');
    const fanHeights = fan.geometry.getAttribute('position');
    const projected =
      fan.visible &&
      fan.geometry.drawRange.count > 0 &&
      Array.from({ length: fanHeights.count }, (_, i) => fanHeights.getY(i)).some((y) => y > 0.08);
    const ripples = sea.impacts.value.some((p) => p.w > 0);
    const cloudMap = sea.cloudMap.value;
    const skyReady = cloudMap?.isRenderTargetTexture && cloudMap.image.width >= 1024;
    const c = document.createElement('canvas'),
      ctx = c.getContext('2d');
    c.width = 54;
    c.height = 96;
    ctx.drawImage(renderer.domElement, 0, 0, 54, 96);
    const pixels = ctx.getImageData(0, 0, 54, 96).data.filter((_, i) => i % 4 === 0);
    const contrast = Math.max(...pixels) - Math.min(...pixels);
    const submerged = journey.car.contacts.every((w) => w.y < 0);
    r.speed = 0;
    for (let i = 0; i < 17; i++) drawFrame(1 / 12);
    const calm = [spray.count, sea.washActive.value, beach.getObjectByName('轮侧水帘').visible];
    r.speed = -2.85;
    for (let i = 0; i < 7; i++) {
      road.drive(r, 1 / 30, { gas: false, reverse: true, brake: false, turn: 0 }, nearby(r.z));
      drawFrame(1 / 30);
    }
    const backing = pressure().every((w) => w.forward < 0 && w.power > 0);
    road.resetSurface();
    setPose(road.lane(-2156), -2156);
    r.speed = 3.7;
    advance(11);
    const dryAgain = [r.immersion, spray.count, r.speed];
    setPose(road.lane(-2317.86), -2317.86);
    advance(11);
    const end = [r.z, r.blocked];
    setPose(road.lane(-2314), -2314, 0, 0, -5.25, 1);
    drawFrame(1 / 30);
    ctx.drawImage(renderer.domElement, 0, 0, c.width, c.height);
    const sky = ctx.getImageData(0, 0, c.width, c.height).data;
    let clouds = 0,
      blue = 0;
    for (let i = 0; i < sky.length; i += 4) {
      if (sky[i] > 175 && sky[i + 2] > 195) clouds++;
      if (sky[i + 2] - sky[i] > 94 && sky[i + 2] > 155) blue++;
    }
    const overhead = [clouds, blue];
    // Cross the old batch and detail boundaries in both directions.
    // The edge of a 20 m batch can only be culled outside the fade.
    const landmarks = beach.children.filter((o) =>
      ['椰叶', '椰干', '潮池与海浪', '远海岛屿', '月亮螺', '扇贝'].includes(o.name),
    );
    const reference = landmarks.map((o) => o.geometry);
    let maxChanged = 0;
    const small = beach.children.filter(
      (o) => o.isInstancedMesh && ['沙丘野花', '浅滩白礁', '潮池海玻璃', '碎珊瑚', '小海星'].includes(o.name),
    );
    for (const s of [2070, 2092, 2102, 2119, 2190]) {
      const at = (delta) => {
        setPose(road.lane(-s - delta), -s - delta, 0, 0, 0, 1.72);
        for (const [i, o] of landmarks.entries()) {
          if (!o.visible || o.geometry !== reference[i])
            throw new Error('Landmark changed ' + o.name + ' ' + s);
        }
        // No omitted batch may contain a contributing instance.
        for (const o of small)
          if (!o.visible) {
            const end = o.name === '浅滩白礁' ? 87 : ['潮池海玻璃', '碎珊瑚'].includes(o.name) ? 75 : 62;
            const z = o.instanceMatrix.array;
            for (let j = 14; j < z.length; j += 16) {
              if (Math.abs(z[j] + s + delta) < end - 0.001)
                throw new Error('Early culling ' + o.name + ' ' + s);
            }
          }
        ctx.drawImage(renderer.domElement, 0, 0, c.width, c.height);
        return ctx.getImageData(0, 0, c.width, c.height).data;
      };
      let before = at(-0.002);
      for (const delta of [0.002, -0.002]) {
        const after = at(delta);
        const changed = before.reduce((n, v, i) => n + Number(Math.abs(v - after[i]) > 45), 0);
        if (changed > 64) throw new Error('Frame discontinuity ' + s + ' ' + delta + ' ' + changed);
        maxChanged = Math.max(maxChanged, changed);
        before = after;
      }
    }
    setPose(road.lane(-1798), -1798);
    const reset = [tracks.drawRange.count, spray.count, beach.visible, weather.settings.haze];
    return {
      flowers,
      minerals,
      walking,
      maxChanged,
      projected,
      ripples,
      skyReady,
      overhead,
      branches,
      dry,
      leftOnly,
      slowed,
      bow,
      calm,
      backing,
      dryAgain,
      palms,
      islands,
      reef,
      clumps,
      glass,
      grain,
      start,
      geometries,
      more,
      drops,
      submerged,
      contrast,
      end,
      reset,
    };
  });
  console.log(report);
  assert.deepEqual(report.start, [-2008, 0, 3, true]);
  assert.ok(report.palms > 0 && report.palms <= 12 && !report.clumps);
  assert.ok(report.islands >= 3 && report.reef > 0 && report.branches);
  assert.deepEqual(report.dry, [0, 0, 0]);
  assert.ok(report.leftOnly && report.bow && report.backing);
  assert.ok(report.slowed > 3.4 && report.slowed < 4.3);
  assert.deepEqual(report.calm, [0, 0, false]);
  assert.deepEqual(report.dryAgain, [0, 0, 4.725]);
  assert.ok(report.flowers === 5 && report.minerals && report.projected && report.ripples && report.skyReady);
  assert.ok(report.walking);
  assert.ok(report.overhead.every((n) => n > 250));
  assert.ok(report.glass > 0 && report.grain > 0);
  assert.ok(report.geometries.every((n) => n > 1000));
  assert.ok(report.more > 0 && report.drops > 0 && report.submerged && report.contrast > 100);
  assert.ok(report.end[0] >= exitZ && report.end[0] < exitZ + 0.1);
  assert.equal(report.end[1], '路段终点');
  assert.deepEqual(report.reset, [0, 0, false, 40]);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
