import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { narrowing, section } from '../segment-03/src/route.ts';
import { blockedBy } from '../segment-03/src/drive.ts';
import { summitStart, station } from './src/pass.ts';
import { settle, surface } from '../shared/accumulation.ts';

// Snow depth follows simulated time even if the rendering rate changes.
function pack(fps, intensity, wind = 3) {
  Object.assign(surface.value, { x: 0, y: 0, z: 0, w: 0 });
  for (let i = 0; i < fps * 12; ++i)
    settle(1 / fps, { preset: 'snow', wind, intensity, brightness: 100 });
  return { ...surface.value };
}
const heavy = pack(10, 100),
  light = pack(30, 45),
  windy = pack(60, 100, 16);
assert.ok(heavy.x > 2 * light.x && heavy.z > 2 * light.z);
assert.ok(Math.abs(windy.x - heavy.x) < 0.001 && Math.abs(windy.y - heavy.y) < 0.001);
assert.ok(Math.abs(pack(30, 100).x - heavy.x) < 0.001);
for (const preset of ['rain', 'clear']) {
  pack(10, 100);
  const thaw = () => settle(0.1, { preset, wind: 1, intensity: 90, brightness: 100 });
  for (let i = 0; i < 25; ++i) thaw();
  assert.ok(surface.value.w > 0 && surface.value.x < heavy.x && surface.value.z < heavy.z);
  for (let i = 0; i < 300; ++i) thaw();
  assert.ok(surface.value.x === 0 && surface.value.y === 0 && surface.value.z === 0);
}
for (const preset of ['cloudy', 'fog', 'snow', 'storm']) {
  pack(60, 100);
  const thaw = (dt) => settle(dt, { preset, wind: 0, intensity: 0, brightness: 100 });
  thaw(2);
  assert.ok(surface.value.x > 0 && surface.value.x < heavy.x && surface.value.y < heavy.y);
  const partial = surface.value.x;
  settle(1, { preset: 'snow', wind: 16, intensity: 1, brightness: 100 });
  assert.ok(surface.value.x >= partial);
  thaw(31);
  assert.equal(surface.value.x + surface.value.y, 0);
}

// A shower on dry ground also leaves a film, even with no snow to melt.
function afterRain(fps) {
  Object.assign(surface.value, { x: 0, y: 0, z: 0, w: 0 });
  const step = (preset, seconds) => {
    for (let i = 0; i < seconds * fps; ++i)
      settle(1 / fps, { preset, intensity: 80, wind: 4, brightness: 100 });
    return surface.value.w;
  };
  const wet = step('rain', 2);
  const lingering = step('cloudy', 2);
  assert.ok(lingering > 0 && lingering < wet);
  assert.equal(step('clear', 10), 0);
  assert.equal(surface.value.z, 0);
  return lingering;
}
assert.ok(Math.abs(afterRain(10) - afterRain(30)) < 0.001);

// The ridge narrows smoothly before the shared departure and opens at the lake.
for (let s = 0; s <= summitStart; s++) assert.equal(narrowing(s), 0);
for (let s = summitStart; s < -station.z; s++) {
  const delta = narrowing(s + 1) - narrowing(s);
  assert.ok(delta >= 0 && delta < 0.055);
}
assert.equal(narrowing(-station.z), 1);
assert.equal(narrowing(1141), 1);
assert.equal(narrowing(1341), 0);
assert.equal(narrowing(975), 1);
const { x, width } = section(975);
assert.equal(blockedBy(x + width, -975, 0, []), null);
assert.equal(blockedBy(x + 2 * width, -975, 0, []), '山路边缘');

const browser = await chromium.launch({
  channel: 'chrome',
  args: process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-gpu'],
});
const issues = [];
async function open(search, mobile = false) {
  const page = await browser.newPage({
    offline: true,
    hasTouch: mobile,
    isMobile: mobile,
    viewport: mobile ? { width: 390, height: 844 } : { width: 1060, height: 690 },
  });
  page.on('console', (m) => {
    if (m.type() === 'error') issues.push(m.text().slice(0, 450));
  });
  page.on('pageerror', (e) => issues.push(e.message));
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) issues.push(req.url());
  });
  await page.goto(new URL('../index.html' + search, import.meta.url).href);
  await page.waitForFunction(() => window.sceneReady);
  return page;
}
try {
  const page = await open('?capture&weather=clear#segment-03');
  assert.equal(await page.locator('#weather-toggle').count(), 0);
  const shots = await page.evaluate(() => {
    const { scene, renderer, road } = journey;
    const light = scene.children.find((o) => o.isDirectionalLight);
    const sample = document.createElement('canvas');
    sample.width = 96;
    sample.height = 56;
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    const brightness = () => {
      ctx.drawImage(renderer.domElement, 0, 0, 96, 56);
      const { data } = ctx.getImageData(0, 0, 96, 56);
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) sum += data[i + 1];
      return sum / (96 * 56);
    };
    const images = {};
    setPose(road.lane(-899), -899);
    images.initial = weather.settings.preset;
    const direction = () => light.position.clone().sub(light.target.position).normalize().toArray();
    for (const preset of ['clear', 'fair', 'cloudy', 'rain', 'snow', 'storm', 'fog', 'sunset']) {
      weather.set(preset);
      drawFrame(0);
      images[preset] = { brightness: brightness(), sun: light.intensity, direction: direction() };
      if (preset === 'storm') {
        weather.strike();
        drawFrame(0.01);
        images.peak = brightness();
        drawFrame(0.6);
        images.after = brightness();
      }
    }
    weather.set('clear', { azimuth: 90, elevation: 30, brightness: 50 });
    drawFrame(0);
    images.manual = direction();
    images.dimmed = brightness();
    return images;
  });
  assert.equal(shots.initial, 'clear');
  assert.ok(shots.clear.sun > shots.cloudy.sun * 3);
  assert.ok(shots.clear.brightness > shots.dimmed);
  assert.ok(shots.peak > shots.storm.brightness + 5 && shots.peak > shots.after + 5);
  assert.ok(Math.abs(shots.manual[0] - Math.sqrt(0.75)) < 0.001 && Math.abs(shots.manual[1] - 0.5) < 0.001);
  assert.equal(
    new Set(
      Object.values(shots)
        .map((s) => s.brightness)
        .filter(Boolean),
    ).size,
    8,
  );
  console.log('八种天气、太阳方向、曝光与闪电', JSON.stringify(shots));
  // View the sun over open water. Compare each pixel on a ring outside
  // the disk with its neighbours to separate narrow rays from a smooth halo.
  const sun = await page.evaluate(() => {
    const { scene, road, renderer, camera } = journey;
    const light = scene.children.find((o) => o.isDirectionalLight);
    const canvas = renderer.domElement;
    const sample = document.createElement('canvas');
    sample.width = sample.height = 121;
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    function read(preset, elevation, lift) {
      weather.set(preset, { reset: true, cover: 0, azimuth: -90, elevation });
      setPose(road.lane(-2140), -2140, 1.81, 0, lift);
      const dir = light.position.clone().sub(light.target.position).normalize();
      const at = dir.add(camera.position).project(camera);
      const x = (0.5 + at.x * 0.5) * canvas.width;
      const y = (0.5 - at.y * 0.5) * canvas.height;
      ctx.drawImage(canvas, 60 - x, 60 - y);
      const data = ctx.getImageData(0, 0, 121, 121).data;
      const green = (a, r = 52) =>
        data[4 * (Math.round(60 + r * Math.cos(a)) + 121 * Math.round(60 + r * Math.sin(a))) + 1];
      let peak = 0;
      for (let a = 0; a < 2 * Math.PI; a += 0.015)
        peak = Math.max(peak, green(a) - (green(a - 0.16) + green(a + 0.16)) / 2);
      return { peak, disk: green(0, 0) };
    }
    return [read('clear', 35, -4.55), read('sunset', undefined, -3), read('clear', 9, -4.18)];
  });
  console.log('高太阳、晚霞和手动低太阳的射线对比度及日轮亮度', sun);
  assert.ok(sun.every((s) => s.disk > 225));
  assert.ok(sun[0].peak > 20 && sun.slice(1).every((s) => s.peak < 8));
  const cycle = await page.evaluate(() => {
    const { scene, road, renderer } = journey;
    const sun = scene.children.find(o => o.isDirectionalLight);
    const sample = document.createElement('canvas');
    sample.width = 80;
    sample.height = 45;
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    function read(hour) {
      weather.set('clear', { hour, brightness: 100 });
      drawFrame(0);
      ctx.drawImage(renderer.domElement, 0, 0, 80, 45);
      const data = ctx.getImageData(0, 0, 80, 45).data;
      const mean = data.filter((_, i) => i % 4 === 1).reduce((a, b) => a + b, 0) / 3600;
      return { ...weather.settings, intensity: sun.intensity, mean };
    }
    const noon = read(12), dusk = read(18.45), midnight = read(0);
    weather.set('clear', { hour: 23.9, timeScale: 24 });
    drawFrame(30);
    const wrapped = weather.settings;
    weather.reset();
    weather.set(weather.settings.preset, { hour: 22.5, timeScale: 0 });
    const stops = [952, 1444, 2140, 282].map(s => {
      setPose(road.lane(-s), -s);
      return weather.settings;
    });
    return { noon, dusk, midnight, wrapped, stops };
  });
  assert.ok(cycle.noon.intensity > 4 && cycle.midnight.intensity === 0 && cycle.dusk.intensity === 0);
  assert.ok(cycle.noon.mean > cycle.dusk.mean && cycle.dusk.mean > cycle.midnight.mean && cycle.midnight.mean > 5);
  assert.ok(cycle.midnight.elevation < 0 && Math.abs(cycle.wrapped.hour - 0.1) < 1e-6);
  assert.deepEqual(cycle.stops.map(s => s.preset), ['snow', 'fair', 'fair', 'fair']);
  assert.ok(cycle.stops.every(s => s.hour === 22.5 && s.elevation < 0));
  console.log('日照、暮光、夜景和跨段太阳时通过', cycle.noon.mean, cycle.dusk.mean, cycle.midnight.mean);
  // Compare the shoulders in fair weather, excluding the car, sky and peaks.
  // Sample rendered pixels so a green overlay in either the ground shader
  // or the grass instances is visible even when their base colours match.
  const straw = await page.evaluate(() => {
    const { renderer, road } = journey;
    const sample = document.createElement('canvas');
    sample.width = 160;
    sample.height = 96;
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    weather.set('fair', { hour: 9, timeScale: 0 });
    return [791, 805, 834, 856, 876].map((s) => {
      setPose(road.lane(-s), -s);
      ctx.drawImage(renderer.domElement, 0, 0, sample.width, sample.height);
      let warm = 0;
      for (const x of [15, 106]) {
        const { data } = ctx.getImageData(x, 60, 27, 24);
        for (let i = 0; i < data.length; i += 4) {
          if (data[i] > data[i + 1] + 8 && data[i + 1] > data[i + 2] + 8) warm++;
        }
      }
      return warm / (2 * 27 * 24);
    });
  });
  const ridge = (straw[0] + straw[1]) / 2;
  assert.ok(ridge > 0.45 && straw.slice(2).every((p) => p > ridge - 0.15), JSON.stringify(straw));
  console.log('风机山脊、站前、交接点和站后路肩的暖色占比', straw);
  // Sample the same patch across the sky/ridge boundary and a second patch
  // on the car. In dense fog only the near patch should retain its contrast.
  const fog = await page.evaluate(() => {
    const { renderer, road } = journey;
    setPose(road.lane(-899), -899);
    const sample = document.createElement('canvas');
    sample.width = 160;
    sample.height = 96;
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    function contrast(x, y, w, h) {
      const rgba = ctx.getImageData(x, y, w, h).data;
      const green = rgba.filter((_, i) => i % 4 === 1);
      return Math.max(...green) - Math.min(...green);
    }
    return [30, 93, 100, 30].map((haze) => {
      weather.set('fog', { haze });
      drawFrame(0);
      ctx.drawImage(renderer.domElement, 0, 0, sample.width, sample.height);
      return { haze, ridge: contrast(50, 4, 60, 24), car: contrast(69, 55, 22, 32) };
    });
  });
  assert.ok(fog[0].ridge > 18 && fog[3].ridge > 18, JSON.stringify(fog));
  assert.ok(
    fog.slice(1, 3).every((s) => s.ridge < 9 && s.car > 60),
    JSON.stringify(fog),
  );
  console.log('浓雾隐藏远山，车身保持可见，降低雾量后远山恢复', fog);
  const layers = await page.evaluate(() => {
    const { scene, state, road } = journey;
    const lid = scene.getObjectByName('Snow on luggage');
    const results = [];
    for (const s of [6, 282, 899]) {
      weather.set('snow', { intensity: 100 });
      setPose(road.lane(-s), -s);
      for (let i = 0; i < 10; i++) drawFrame(1);
      const parked = weather.surface;
      const raised = lid.visible;
      state.ride.speed = 4.7;
      for (let i = 0; i < 10; i++) drawFrame(0.1);
      const moving = weather.surface;
      state.ride.speed = -2.8;
      drawFrame(1);
      const reverse = weather.surface;
      weather.set('cloudy');
      drawFrame(1);
      const fading = weather.surface;
      weather.set('rain', { intensity: 100 });
      state.ride.speed = 0;
      for (let i = 0; i < 12; i++) drawFrame(1);
      results.push({ raised, parked, moving, reverse, fading, melted: !lid.visible, wet: weather.surface.wet });
    }
    return results;
  });
  assert.ok(
    layers.every(
      ({ raised, parked, moving, reverse, fading, melted, wet }) =>
        raised && parked.road > 0.35 && melted && wet > 0.5 &&
        ['hood', 'roof'].every((k) => parked[k] <= moving[k] && moving[k] <= reverse[k] &&
          fading[k] < reverse[k] && fading[k] > 0),
    ),
  );
  console.log('三段行驶及倒车保留积雪、停雪渐融、雨后融雪与湿痕通过');
  await page.close();
  for (const mobile of [false, true]) {
    const ui = await open('?test#segment-03', mobile);
    const activate = (selector) => (mobile ? ui.locator(selector).tap() : ui.locator(selector).click());
    if (mobile) await activate('#weather-toggle');
    else await ui.keyboard.press('t');
    const passSettings = ['37%', '65%', '3 m/s', '18%', '100%'];
    const readings = () => ui.locator('#weather-panel > label:not(:has([name=azimuth],[name=elevation])) output').allTextContents();
    assert.equal(await ui.locator('[data-weather=snow]').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await readings(), passSettings);
    const play = ui.locator('#weather-play');
    assert.equal(await ui.evaluate(() => weather.settings.timeScale), 24);
    await activate('#weather-play');
    assert.equal(await ui.evaluate(() => weather.settings.timeScale), 0);
    assert.equal(await ui.locator('#weather-sun small').textContent(), '日出 06:00 · 日落 18:00');
    await activate('#weather-sun summary');
    await ui.locator('[name=latitude]').press('End');
    await ui.locator('[name=dayOfYear]').press('Home');
    assert.equal(await ui.locator('#weather-sun small').textContent(), '极夜');
    await ui.locator('[name=latitude]').press('Home');
    assert.equal(await ui.locator('#weather-sun small').textContent(), '极昼');
    await activate('#weather-sun summary');
    await activate('#weather-reset');
    await activate('#weather-play');
    await ui.locator('[name=hour]').press('Home');
    assert.equal(await ui.locator('#weather-sun strong').textContent(), '00:00');
    assert.ok(await ui.evaluate(() => weather.settings.elevation < 0));
    await ui.locator('[name=elevation]').press('Home');
    assert.equal(await ui.evaluate(() => weather.settings.elevation), -90);
    assert.equal(await play.textContent(), '跟随时间');
    await ui.locator('[name=elevation]').press('End');
    assert.ok(await ui.evaluate(() => {
      drawFrame(1);
      const sun = journey.scene.children.find(o => o.isDirectionalLight);
      return weather.settings.elevation === 90 && sun.shadow.matrix.elements.every(Number.isFinite);
    }));
    await activate('#weather-play');
    await ui.waitForFunction(() => weather.settings.hour > 0 && weather.settings.timeScale === 24 && !weather.settings.manualSun);
    await activate('#weather-reset');
    if (!mobile) {
      const [before, forest, back] = await ui.evaluate(() => {
        const jump = (s) => setPose(journey.road.lane(-s), -s);
        drawFrame(2);
        const before = weather.surface;
        jump(1444);
        const forest = weather.surface;
        jump(952);
        return [before, forest, weather.surface];
      });
      assert.ok(before.road > 0 && before.roof > 0);
      assert.equal(forest.road, 0);
      assert.equal(forest.roof, before.roof);
      assert.equal(back.road, before.road);
    }
    await activate('[data-weather=sunset]');
    await activate('[data-weather=snow]');
    assert.deepEqual(await readings(), passSettings);
    await ui.locator('[name=azimuth]').press('Home');
    assert.equal(await ui.evaluate(() => weather.settings.azimuth), -180);
    await activate('#weather-reset');
    assert.deepEqual(await readings(), passSettings);
    await activate('[data-weather=rain]');
    const slider = ui.locator('[name=intensity]');
    assert.ok(await slider.isVisible());
    await slider.press('Home');
    assert.equal(await ui.evaluate(() => weather.settings.intensity), 0);
    await slider.press('ArrowRight');
    assert.equal(await ui.evaluate(() => weather.settings.intensity), 1);
    assert.equal(await ui.evaluate(() => journey.state.ride.steer), 0);
    await activate('#weather-flash');
    if (mobile) await activate('#weather-close');
    else await ui.keyboard.press('Escape');
    assert.ok(await ui.locator('#weather-panel').isHidden());
    await activate('#choose-segment');
    await activate('[data-segment="01"]');
    assert.equal(await ui.evaluate(() => weather.settings.preset), 'rain');
    await activate('#weather-toggle');
    await activate('#weather-reset');
    assert.equal(await ui.evaluate(() => weather.settings.preset), 'fair');
    await activate('[data-weather=snow]');
    assert.deepEqual(await readings(), ['82%', '65%', '3 m/s', '48%', '100%']);
    await activate('#weather-reset');
    await activate('#choose-segment');
    await activate('[data-segment="03"]');
    await activate('#weather-toggle');
    assert.deepEqual(await readings(), passSettings);
    await ui.close();
  }
  assert.deepEqual(issues, []);
  console.log('天气面板、选段保留、键盘与触屏操作通过');
} finally {
  await browser.close();
}
