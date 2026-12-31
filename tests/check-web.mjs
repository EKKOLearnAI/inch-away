import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { monitorSound } from '../game/shared/check-audio.mjs';
import { itinerary } from '../game/journey/segments.ts';

async function accelerate(page, mobile) {
  if (!mobile) {
    await page.keyboard.down('w');
    return () => page.keyboard.up('w');
  }
  const cdp = await page.context().newCDPSession(page);
  const b = await page.locator('[data-action="gas"]').boundingBox();
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await send('touchStart', [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }]);
  return () => send('touchEnd', []);
}

async function checkWalking(page, mobile) {
  const change = () => mobile ? page.tap('#travel-mode') : page.keyboard.press('e');
  const switchView = () => mobile ? page.tap('#car-view') : page.keyboard.press('v');
  const swap = () => mobile ? page.tap('#switch-traveler') : page.keyboard.press('g');
  const focusAhead = () => page.evaluate(() => journey.camera.userData.focusAhead);
  const seats = () => page.evaluate(() => {
    const seated = journey.car.children.filter((o) => o.visible && o.userData.modelId?.endsWith('traveler'));
    return seated.sort((a, b) => a.position.x - b.position.x).map((o) => o.userData.modelId);
  });
  assert.deepEqual(await seats(), ['traveler', 'braided-traveler']);
  await page.evaluate(() => {
    const crew = (root) => root.children.filter((o) => o.userData.modelId?.endsWith('traveler'));
    const cabin = crew(journey.car), outside = crew(journey.scene);
    window.occupied = { missing: 0, both: 0, sliding: 0, returning: 0 };
    function check() {
      const inside = cabin.filter((o) => o.visible);
      const people = [...inside, ...outside.filter((o) => o.visible)];
      const { occupied, journey: { state } } = window;
      if (inside.length === 0 || people.length !== 2 || people[0].userData.modelId === people[1].userData.modelId)
        occupied.missing++;
      if (state.walker?.change?.kind === 'return') occupied.returning++;
      if (state.walker?.change?.kind === 'swap') {
        if (inside.length === 2) occupied.both++;
        if (inside.length === 1 && Math.abs(inside[0].position.x) < 0.16) occupied.sliding++;
      }
      window.crewFrame = requestAnimationFrame(check);
    }
    check();
  });
  await switchView();
  await page.waitForFunction(() => journey.state.cockpit && journey.camera.position.distanceTo(journey.car.position) < 1.1);
  assert.equal(await focusAhead(), 0);
  assert.ok(await page.evaluate(() => journey.car.getObjectByName('左麻花辫').parent.visible));
  await switchView();
  await page.waitForFunction(() => !journey.state.cockpit && journey.camera.position.distanceTo(journey.car.position) > 2);
  assert.ok(await page.evaluate(() => journey.car.getObjectByName('左麻花辫').parent.visible));
  await switchView();
  const parked = await page.evaluate(() => ({ ...journey.state.ride }));
  await change();
  await page.waitForSelector('#walk-stick');
  const airborne = () => page.waitForFunction(() => {
    const { state, scene } = journey;
    const child = scene.getObjectByName('麻花辫女孩');
    return state.walker?.change && child.visible && child.scale.x < 0.83 &&
      child.position.y > state.walker.elevation + 0.1 && !state.walker.step;
  });
  await airborne();
  assert.ok(await page.locator('#switch-traveler').isDisabled());
  await page.keyboard.press('g');
  assert.equal(await page.evaluate(() => journey.state.driver), 'original');
  assert.deepEqual(await seats(), ['traveler']);
  await page.keyboard.press('e');
  await page.waitForFunction(() => journey.state.walker && !journey.state.walker.change);
  assert.ok(await focusAhead() > 0, 'The walking lens keeps the path ahead in focus');
  assert.ok(await page.locator('#cruise').isHidden());
  await page.keyboard.press('p');
  assert.equal(await page.locator('#cruise').getAttribute('aria-pressed'), 'false');
  assert.ok(await page.evaluate(() => !journey.state.cockpit && journey.scene.getObjectByName('麻花辫女孩').scale.x === 1));
  const start = await page.evaluate(() => ({ ...journey.state.walker }));
  assert.ok(start.x > parked.x);
  await swap();
  await page.waitForFunction(() => journey.state.walker?.change?.kind === 'return');
  await page.keyboard.press('g');
  await page.keyboard.press('e');
  await page.waitForFunction(() => journey.state.driver === 'girl' && !journey.state.walker?.change &&
    journey.scene.getObjectByName('背包小旅人').visible);
  assert.deepEqual(await seats(), ['braided-traveler']);
  await swap();
  await page.waitForFunction(() => journey.state.driver === 'original' && !journey.state.walker?.change &&
    journey.scene.getObjectByName('麻花辫女孩').visible);
  assert.deepEqual(await seats(), ['traveler']);
  const still = await page.evaluate(() => ({ ...journey.state.walker }));
  assert.ok(still.x < parked.x);
  assert.equal(still.stamina, start.stamina);
  const braidTilt = () => page.evaluate(() => journey.scene.getObjectByName('麻花辫女孩')
    .getObjectByName('右麻花辫').rotation.x);
  const resting = await braidTilt();
  assert.ok(!(await page.locator('#car-view').isVisible()));
  let release, approachCar;
  if (mobile) {
    const cdp = await page.context().newCDPSession(page);
    const b = await page.locator('#walk-stick').boundingBox();
    const boost = await page.locator('[data-action="hurry"]').boundingBox();
    const point = { id: 0, x: b.x + b.width / 2, y: b.y + b.height / 2 };
    const right = { id: 1, x: boost.x + boost.width / 2, y: boost.y + boost.height / 2 };
    const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await touch('touchStart', [point, right]);
    await touch('touchMove', [{ ...point, y: point.y - b.height * 0.4 }, right]);
    release = () => touch('touchEnd', []);
    approachCar = async () => {
      await touch('touchStart', [point]);
      await touch('touchMove', [{ ...point, x: point.x + b.width * 0.4 }]);
      return release;
    };
  } else {
    await page.keyboard.down('Shift');
    await page.keyboard.down('w');
    release = async () => { await page.keyboard.up('w'); await page.keyboard.up('Shift'); };
    approachCar = async () => {
      await page.keyboard.down('d');
      return () => page.keyboard.up('d');
    };
  }
  // The longer running stride must actually land before checking its sound.
  await page.waitForFunction(() => journey.state.walker.phase >= 1 && journey.state.walker.speed > 2.24);
  assert.ok(await braidTilt() < resting - 0.1);
  assert.ok(await page.evaluate(() => journey.state.walker.stamina < 1));
  await release();
  await page.waitForFunction(() => journey.state.walker.speed === 0);
  const footfalls = () => page.evaluate(() => window.soundStarts.filter((s) => !s.loop && Math.abs(s.length - 0.24) < 0.001).length);
  const heard = await footfalls();
  assert.ok(heard > 0);
  await page.waitForTimeout(200);
  assert.equal(await footfalls(), heard, 'No repeated footfalls while standing still');
  const after = await page.evaluate(() => ({ ...journey.state.ride }));
  for (const key of ['x', 'z', 'yaw', 'distance']) assert.equal(after[key], parked[key]);
  if (!mobile) {
    await page.keyboard.press('i');
    await waitForMouseLock(page);
    assert.ok(await page.locator('#travel-actions').isHidden());
  }
  const stop = await approachCar();
  await page.waitForFunction(() => journey.state.walker.blocked === '小黄车' &&
    document.querySelector('#notice').style.opacity === '1');
  assert.ok(await page.locator('#notice[data-obstacle]').isVisible());
  assert.match(await page.locator('#notice').innerText(), mobile ? /点「上车」/ : /按 E 上车/);
  await stop();
  await page.waitForFunction(() => !journey.state.walker.blocked);
  if (!mobile) {
    await page.keyboard.press('i');
    await page.waitForFunction(() => !document.pointerLockElement && !document.body.classList.contains('immersive'));
  }
  await change();
  await airborne();
  assert.equal(await page.locator('#notice').innerText(), '已回到副驾');
  await page.waitForFunction(() => !journey.state.walker && !journey.scene.getObjectByName('麻花辫女孩').visible);
  assert.equal(await focusAhead(), 0, 'Boarding restores the driving lens');
  assert.deepEqual(await seats(), ['traveler', 'braided-traveler']);
  // Both are on board. Swap directly, then return the former driver to the passenger seat.
  await swap();
  await page.waitForFunction(() => journey.state.driver === 'girl' && !journey.state.walker?.change &&
    journey.scene.getObjectByName('背包小旅人').visible);
  assert.deepEqual(await seats(), ['braided-traveler']);
  await change();
  await page.waitForFunction(() => !journey.state.walker);
  assert.deepEqual(await seats(), ['braided-traveler', 'traveler']);
  const occupied = await page.evaluate(() => {
    cancelAnimationFrame(window.crewFrame);
    return window.occupied;
  });
  assert.equal(occupied.missing, 0);
  assert.ok(occupied.returning && occupied.both && occupied.sliding);
  await switchView();
  await page.waitForFunction(() => journey.state.cockpit && !journey.car.getObjectByName('左麻花辫').parent.visible);
  await switchView();
  assert.ok(await page.locator('[data-action="gas"]').isVisible());
  console.log(mobile ? 'Touch' : 'Keyboard', 'two travelers, handoff, camera, movement, hints and re-entry passed', occupied);
}

async function checkCruise(page, mobile) {
  const toggle = () => mobile ? page.tap('#cruise') : page.keyboard.press('p');
  const active = async () => await page.locator('#cruise').getAttribute('aria-pressed') === 'true';
  const view = () => mobile ? page.tap('#car-view') : page.keyboard.press('v');
  if (!mobile) {
    // Exercise the actual controller with the full obstacle index. Simulate
    // the long drive without waiting for eight minutes of rendered frames.
    const trips = await page.evaluate(() => {
      const { road, nearby, state } = journey;
      return road.itinerary.list.map(({ start }, index) => {
        const r = { ...state.ride, ...start, speed: 0, steer: 0, follow: start.yaw, blocked: null };
        let maxError = 0, crossings = 0;
        for (let i = 0; i < 40000; ++i) {
          const input = road.cruiseInput(r, road.lane);
          const z = r.z;
          road.drive(r, index ? 1 / 30 : [1 / 60, 0.065, 1 / 30][i % 3], input, nearby(r.z));
          if (z - r.z > 1) crossings++;
          maxError = Math.max(maxError, Math.abs(r.x - road.lane(r.z)));
          if (r.blocked || (input.brake && !r.speed)) break;
        }
        return { maxError, crossings, gap: r.z - r.limit, speed: r.speed, blocked: r.blocked };
      });
    });
    for (const [index, trip] of trips.entries()) {
      assert.equal(trip.blocked, null);
      assert.equal(trip.crossings, trips.length - index - 1);
      assert.equal(trip.speed, 0);
      assert.ok(trip.maxError < 0.4 && trip.gap > 0 && trip.gap < 0.7, JSON.stringify(trip));
    }
  }
  await page.evaluate(() => {
    const pose = journey.road.itinerary.portals.get('#portal-01');
    setPose(pose.x, pose.z, pose.yaw);
  });
  await toggle();
  assert.ok(await active());
  await view();
  await page.waitForFunction(() => journey.state.cockpit && journey.road.itinerary.at(journey.state.ride.z).id === '02');
  assert.ok(await active());
  await view();
  if (mobile) await page.tap('[data-action=left]');
  else await page.keyboard.press('Space');
  assert.ok(!await active());
  await page.evaluate(() => {
    const { road } = journey;
    const z = road.itinerary.last.exitZ + 4;
    setPose(road.lane(z), z);
  });
  await toggle();
  await page.waitForFunction(() => !journey.state.ride.speed && document.querySelector('#notice').textContent.includes('巡航结束'));
  assert.ok(!await active());
  await toggle();
  assert.ok(!await active());
  await page.evaluate(() => {
    const { x, z, yaw } = journey.road.itinerary.list[0].start;
    setPose(x, z, yaw + Math.PI);
  });
  await toggle();
  assert.ok(!await active());
  await page.evaluate(() => {
    const { x, z, yaw } = journey.road.itinerary.list[0].start;
    setPose(x, z, yaw);
  });
  await toggle();
  await page.waitForFunction(() => journey.state.ride.speed > 0);
  const snapshot = () => page.evaluate(() => ({
    frame: journey.renderer.info.render.frame, z: journey.state.ride.z, hour: weather.settings.hour,
  }));
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const visible = await snapshot();
  await page.waitForFunction(({ frame, z, hour }) => !document.hidden &&
    journey.renderer.info.render.frame > frame && journey.state.ride.z < z - 0.5 && weather.settings.hour > hour,
    visible, { timeout: 5000 });
  assert.ok(await active());
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  const hidden = await snapshot();
  await page.waitForTimeout(300);
  assert.deepEqual(await snapshot(), hidden);
  assert.ok(await active());
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  await page.waitForFunction(z => inchAway.active && journey.state.ride.z < z - 0.25, hidden.z);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  assert.ok(await active());
  await toggle();
  assert.ok(!await active());
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const stopped = await snapshot();
  await page.waitForTimeout(250);
  assert.deepEqual(await snapshot(), stopped);
  assert.equal(await page.evaluate(() => journey.state.ride.speed), 0);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  console.log(mobile ? 'Touch' : 'Keyboard', 'cruise, portal, takeover, arrival, visible blur and background pause passed');
}

function waitForMouseLock(page, locked = true) {
  return page.waitForFunction(locked => document.body.classList.contains('immersive') &&
    document.pointerLockElement === (locked ? journey.renderer.domElement : null), locked);
}

async function checkImmersive(page) {
  const view = () => page.evaluate(() => [journey.state.spin, journey.state.lift]);
  await page.click('#immersive-toggle');
  await waitForMouseLock(page);
  for (const selector of ['#journey-tools', '#weather', '#travel-actions', '.controls', '#notice'])
    assert.ok(await page.locator(selector).isHidden(), selector);
  const before = await view();
  await page.mouse.move(500, 320);
  await page.mouse.move(560, 350);
  const turned = await view();
  assert.notEqual(turned[0], before[0]);
  assert.notEqual(turned[1], before[1]);
  await page.keyboard.down('Alt');
  await waitForMouseLock(page, false);
  await page.mouse.move(620, 410);
  assert.deepEqual(await view(), turned);
  await page.keyboard.up('Alt');
  await waitForMouseLock(page);
  await page.keyboard.press('p');
  await page.waitForFunction(() => journey.state.ride.speed > 0);
  assert.ok(await page.locator('#notice').isHidden());
  await page.keyboard.down('Alt');
  await waitForMouseLock(page, false);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.keyboard.up('Alt');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await waitForMouseLock(page, false);
  assert.equal(await page.locator('#cruise').getAttribute('aria-pressed'), 'true');
  await page.mouse.click(400, 420);
  await waitForMouseLock(page);
  await page.keyboard.press('p');
  await page.evaluate(() => setPose(journey.road.lane(13.45), 13.45, 0));
  await page.keyboard.down('s');
  await page.waitForFunction(() => journey.state.ride.blocked && document.querySelector('#notice').style.opacity === '1');
  assert.ok(await page.locator('#notice[data-obstacle]').isVisible());
  assert.match(await page.locator('#notice').innerText(), /向前驶离/);
  await page.keyboard.up('s');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.pointerLockElement && !document.body.classList.contains('immersive'));
  assert.ok(await page.locator('#immersive-toggle').isVisible());
  await page.evaluate(() => {
    const { x, z, yaw } = journey.road.itinerary.list[0].start;
    setPose(x, z, yaw);
  });
  console.log('Immersive driving, free look, Alt, focus, obstacle hints and Escape passed');
}

async function checkDriverView(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.keyboard.press('e');
  assert.ok(await page.evaluate(() => journey.state.walker && !journey.state.walker.change));
  const old = await page.evaluate(() => {
    const { walker } = journey.state;
    const x = walker.x;
    walker.x += 5;
    return x;
  });
  await page.keyboard.press('g');
  assert.match(await page.locator('#notice').innerText(), /走到车旁再换人/);
  assert.equal(await page.evaluate(() => journey.state.driver), 'girl');
  await page.evaluate((x) => { journey.state.walker.x = x; }, old);
  await page.keyboard.press('g');
  assert.ok(await page.evaluate(() => journey.state.driver === 'original' && journey.state.walker && !journey.state.walker.change));
  await page.keyboard.press('e');
  assert.equal(await page.evaluate(() => journey.state.walker), null);
  await page.keyboard.press('v');
  // Cross a portal in each direction. A camera tied to the old terrain or
  // following the transfer with a delayed spring would leave the cabin.
  const crossed = await page.evaluate(() => {
    const { road, camera, car, state, nearby, gateway } = journey;
    const r = state.ride;
    const passed = [];
    for (const { forward, reverse } of road.itinerary.links) {
      for (const { key, sign, source, to } of [forward, reverse]) {
        setPose(source.x + sign * 0.08 * Math.sin(source.yaw),
          source.z + sign * 0.08 * Math.cos(source.yaw), source.yaw);
        const before = car.worldToLocal(camera.position.clone());
        r.speed = sign * 2.7;
        road.drive(r, 0.05, { gas: sign > 0, reverse: sign < 0, turn: 0, brake: false }, nearby(r.z));
        drawFrame(0.05);
        const after = car.worldToLocal(camera.position.clone());
        if (state.cockpit && road.itinerary.at(r.z).id === to && after.distanceTo(before) < 1e-6 &&
          camera.matrixWorld.elements.every(Number.isFinite) && gateway.pulse.x === 0.5 && gateway.pulse.y === 0.5)
          passed.push(key);
      }
    }
    return passed;
  });
  assert.deepEqual(crossed, itinerary.links.flatMap(({ forward, reverse }) => [forward.key, reverse.key]));
  console.log('Reduced motion and first-person camera across all eight portal directions passed');
}

async function checkPage(page, url, mobile) {
  const errors = [];
  const origin = new URL(url).origin;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== origin) errors.push(r.url());
  });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.url()); });
  await page.addInitScript(monitorSound);
  await page.goto(url + '?test#segment-01');
  await page.waitForFunction(() => window.sceneReady || document.body.innerText.includes('失败'), null, { timeout: 90000 });
  assert.deepEqual(errors, []);
  assert.ok(await page.evaluate(() => window.sceneReady && window.inchAway.active));
  await checkWalking(page, mobile);
  await checkCruise(page, mobile);
  if (!mobile) await checkImmersive(page);
  else assert.ok(await page.locator('#immersive-toggle').isHidden());
  const pose = () => page.evaluate(() => ({ ...journey.state.ride }));
  const start = await pose();
  const release = await accelerate(page, mobile);
  await page.waitForFunction(() => journey.state.ride.speed > 0 && window.soundStarts.some(
    (s) => s.loop && Math.round(s.length) === 31,
  ));
  if (!mobile) {
    await page.keyboard.press('v');
    await page.waitForFunction(() => journey.state.cockpit && journey.state.ride.speed > 0);
    await page.keyboard.press('e');
    await page.keyboard.press('g');
    assert.equal(await page.evaluate(() => journey.state.walker), null);
    assert.equal(await page.evaluate(() => journey.state.driver), 'girl');
    await page.keyboard.press('v');
  }
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.waitForFunction(() => !inchAway.active && master.context.state === 'suspended');
  const paused = await pose();
  assert.ok(paused.z < start.z);
  assert.equal(paused.speed, 0);
  assert.equal(await page.locator('.held').count(), 0);
  await release();
  await page.waitForTimeout(250);
  assert.equal(await page.evaluate(() => master.context.state), 'suspended');
  assert.deepEqual(await pose(), paused);
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  await page.waitForFunction(() => inchAway.active && master.context.state === 'running' && master.gain.value > 0.9);
  assert.equal((await pose()).z, paused.z);

  const select = (selector) => mobile ? page.tap(selector) : page.click(selector);
  await select('#travel-mode');
  await page.waitForSelector('#walk-stick');
  await select('#choose-segment');
  await page.waitForSelector('#segments[open]');
  assert.equal(await page.locator('#segments [data-segment]').count(), itinerary.list.length);
  assert.equal(await page.locator('#segments [data-portal]').count(), itinerary.links.length);
  await page.evaluate(() => Promise.all([...document.querySelectorAll('#segments img')].map((img) => img.decode())));
  await select('#segments [data-segment="05"]');
  await page.waitForSelector('#segments', { state: 'hidden' });
  assert.equal(new URL(page.url()).hash, '#segment-05');
  assert.equal(await page.evaluate(() => journey.state.walker), null);
  assert.ok(await page.evaluate(() => journey.state.driver === 'girl' &&
    localStorage.getItem('inch-away.driver') === 'girl' &&
    journey.car.getObjectByName('麻花辫女孩（车内）').position.x < 0 &&
    journey.car.getObjectByName('背包小旅人（车内）').position.x > 0));
  assert.ok(await page.locator('[data-action="gas"]').isVisible());
  assert.equal((await pose()).z, itinerary.byHash.get('#segment-05').start.z);
  if (!mobile) await checkDriverView(page);
  assert.deepEqual(errors, []);
  console.log(mobile ? 'Touch' : 'Keyboard', 'driving, background release, sound, picker and local assets passed');
}

const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
let browser;
try {
  browser = await chromium.launch({
    channel: 'chrome',
    args: process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-gpu'],
  });
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      hasTouch: mobile,
      viewport: mobile ? { width: 390, height: 844 } : { width: 1240, height: 720 },
    });
    await checkPage(page, server.resolvedUrls.local[0], mobile);
    await page.close();
  }
} finally {
  await browser?.close();
  await server.close();
}
