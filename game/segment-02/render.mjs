import { chromium } from 'playwright-core';
import { writeFile, mkdir } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const width = +(process.argv[2] || 1920),
  height = +(process.argv[3] || 1080);
const road = fileURLToPath(new URL('.', import.meta.url));
const dir = process.argv[4] || resolve(road, '../../demo-media/inch-away', basename(road));
await mkdir(dir, { recursive: true });

const browser = await chromium.launch({
  channel: 'chrome',
  args: process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-gpu'],
});
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, offline: true });
  let errors = 0;
  page.on('console', (m) => {
    if (m.type() === 'error') errors++;
    console.log(m.type(), m.text().slice(0, 1400));
  });
  page.on('pageerror', (e) => {
    console.warn(e);
    errors++;
  });
  await page.goto(new URL('index.html?capture', import.meta.url).href);
  await page.waitForFunction(() => window.sceneReady, null, { timeout: 25000 });
  const views = [
    '01-post-office-start',
    '02-treeline-gate',
    '03-meadow-ford',
    '04-ridge-turbines',
    '05-ridge-overlook',
    '06-weather-station',
  ];
  for (let shot = 0; shot < views.length; shot++) {
    const base64 = await page.evaluate((shot) => {
      window.viewScene(shot);
      return document.querySelector('canvas').toDataURL().split(',')[1];
    }, shot);
    await writeFile(
      dir + '/' + views[shot] + (height > width ? '-mobile' : '') + '.png',
      Buffer.from(base64, 'base64'),
    );
  }
  if (errors) throw Error('render errors');
} finally {
  await browser.close();
}
