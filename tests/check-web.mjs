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
  const pose = () => page.evaluate(() => ({ ...journey.state.ride }));
  const start = await pose();
  const release = await accelerate(page, mobile);
  await page.waitForFunction(() => journey.state.ride.speed > 0 && window.soundStarts.some(
    (s) => s.loop && Math.round(s.length) === 31,
  ));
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
  await select('#choose-segment');
  await page.waitForSelector('#segments[open]');
  assert.equal(await page.locator('#segments [data-segment]').count(), itinerary.list.length);
  assert.equal(await page.locator('#segments [data-portal]').count(), itinerary.links.length);
  await page.evaluate(() => Promise.all([...document.querySelectorAll('#segments img')].map((img) => img.decode())));
  await select('#segments [data-segment="05"]');
  await page.waitForSelector('#segments', { state: 'hidden' });
  assert.equal(new URL(page.url()).hash, '#segment-05');
  assert.equal((await pose()).z, itinerary.byHash.get('#segment-05').start.z);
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
