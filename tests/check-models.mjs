import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { registry } from '../game/model-library/registry.js';
import { itinerary } from '../game/journey/segments.ts';

async function checkCatalog(page) {
  const entries = await page.evaluate(() =>
    journey.models.map(({ id, modelId, segment, source, versions }) => ({
      id,
      modelId,
      segment,
      source,
      versions: versions.length,
    })),
  );
  const segments = ['00', ...itinerary.list.map((s) => s.id)];
  const counts = Object.fromEntries(
    segments.map((id) => [id, entries.filter((m) => m.segment === id).length]),
  );
  assert.equal(new Set(entries.map((m) => m.id)).size, entries.length);
  assert.deepEqual([...new Set(entries.map((m) => m.segment))].sort(), segments);
  const missing = entries.filter(
    (m) =>
      !m.versions || !m.source.startsWith('game/') || !existsSync(new URL('../' + m.source, import.meta.url)),
  );
  assert.deepEqual(missing, [], '所有造型须登记真实的源码路径');
  for (const id of ['traveler', 'braided-traveler']) {
    assert.equal(entries.find((m) => m.modelId === id)?.versions, 2, id + ' 应有步行和驾驶两种造型');
  }
  for (const [id, meta] of Object.entries(registry)) {
    assert.ok(
      entries.some((m) => m.modelId === id && m.source === 'game/model-library/models/' + id + '.ts'),
      meta.name,
    );
  }
  for (const id of segments) {
    await page.selectOption('#model-segment', id);
    const rows = await page
      .locator('[data-model]')
      .evaluateAll((nodes) => nodes.map((el) => el.dataset.model));
    assert.equal(rows.length, counts[id]);
    assert.ok(rows.every((name) => name.startsWith(id + '/')));
  }
  await page.selectOption('#model-segment', '');
  console.log('模型条目', entries.length, counts);
  return entries.reduce((n, m) => n + m.versions, 0);
}

async function checkTrees(page) {
  const report = await page.evaluate(() => {
    const { models, scene, road } = journey;
    const gates = models.find((o) => o.modelId === 'ancient-arch' && o.segment === '04').versions;
    const meshes = scene.getObjectsByProperty('name', '交错主干与板根');
    if (
      gates.length !== 8 ||
      meshes.length !== 8 ||
      !meshes.every((m) =>
        gates.some(
          (v) =>
            v.parts.some((p) => p.geometry === m.geometry && p.material.userData.previewSurface) &&
            ['侧枝与细梢', '枝头新叶', '铃兰灯', '拱门绒苔'].every((name) =>
              v.parts.some((p) => p.name === name),
            ),
        ),
      )
    )
      throw Error('八座树拱须使用场景中完整的模型');
    const oak = models.find((o) => o.modelId === 'valley-oak').versions;
    if (oak.length !== 4 || !oak.every((v) => v.parts.some((p) => p.geometry.userData.contacts?.length)))
      throw Error('路边古木预览须包含根系');
    const cottage = models.find((o) => o.name === '红门树屋').versions[0].parts;
    const missing = ['树屋主干', '树屋板根', '树屋枝叶'].filter(
      (name) => !cottage.some((p) => p.name === name),
    );
    // Compare the same underside vertices before and after fitting to a slope.
    // On the downhill side even the tops of roots can lie below the tree origin.
    const trees = new Set(['oak', 'willow', 'cherry', 'birch']);
    const samples = new Map();
    for (const item of models) {
      if (!item.source.endsWith('/broadleaf.ts')) continue;
      for (const version of item.versions) {
        const part = version.parts?.[0];
        if (part) samples.set(part.geometry.index, part.geometry.attributes.position);
      }
    }
    let inspected = 0,
      contacts = 0;
    const failures = [];
    scene.traverse((o) => {
      if (!o.isInstancedMesh || !trees.has(o.userData.plant?.id)) return;
      const { position, wood } = o.geometry.attributes;
      const flat = samples.get(o.geometry.index);
      if (!flat || !o.material.map || !o.material.userData.previewSurface)
        throw Error(o.name + ' 缺少预览原型或树皮');
      const matrix = o.matrix.clone(),
        p = o.position.clone();
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, matrix);
        let maxGap = -Infinity;
        for (let j = 0; j < flat.count; j++) {
          if (!wood.getX(j) || flat.getY(j) > 0) continue;
          p.fromBufferAttribute(position, j).applyMatrix4(matrix);
          maxGap = Math.max(maxGap, p.y - road.height(p.x, p.z));
          contacts++;
        }
        if (!Number.isFinite(maxGap) || maxGap > 0) failures.push([o.name, maxGap]);
        inspected++;
      }
    });
    return { missing, inspected, contacts, failures };
  });
  assert.deepEqual(report.missing, []);
  assert.ok(report.inspected > 0);
  assert.deepEqual(report.failures, []);
  console.log('阔叶树根部接地', report.inspected, '株', report.contacts, '个底面顶点');
}

async function checkRender(page, count) {
  await page.setViewportSize({ width: 830, height: 620 });
  const report = await page.evaluate(async () => {
    const canvas = document.querySelector('#model-preview');
    const version = document.querySelector('#model-version');
    const sample = document.createElement('canvas');
    sample.width = 192;
    sample.height = 144;
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const failures = [];
    let rendered = 0;
    await frame();
    for (const row of document.querySelectorAll('[data-model]')) {
      row.click();
      for (let i = 0; i < version.options.length; i++) {
        if (i) {
          version.selectedIndex = i;
          version.dispatchEvent(new Event('change'));
        }
        await frame();
        ctx.clearRect(0, 0, sample.width, sample.height);
        ctx.drawImage(canvas, 0, 0, sample.width, sample.height);
        const pixels = ctx.getImageData(0, 0, sample.width, sample.height).data;
        const faces = document.querySelector('.model-stats dd')?.textContent;
        if (
          !document.querySelector('#model-error').hidden ||
          !faces ||
          faces === '0' ||
          !pixels.some((v, j) => j % 4 === 3 && v > 0)
        )
          failures.push([row.dataset.model, i + 1, faces]);
        rendered++;
      }
    }
    return { failures, rendered };
  });
  assert.equal(report.rendered, count);
  assert.deepEqual(report.failures, []);
  console.log('全部造型均已渲染', report.rendered);
}

async function checkAdjust(page) {
  await page.fill('#model-query', '不存在的模型');
  await page.click('.no-models button');
  await page.fill('#model-query', 'overlook-bench.ts');
  assert.equal(await page.textContent('#model-title'), '观景长椅');
  await page.selectOption('#model-part', '0');
  await page.selectOption('#model-part', '-1');
  await page.fill('#model-query', '椰树');
  await page.selectOption('#model-version', '1');
  for (const mode of ['clay', 'wire', 'paint']) {
    await page.click('[data-mode="' + mode + '"]');
    assert.equal(await page.getAttribute('[data-mode="' + mode + '"]', 'aria-pressed'), 'true');
  }
  await page.click('#model-edit');
  const height = page.locator('#model-editor [name=y]');
  await height.evaluate((input) => {
    input.value = '123';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.match(await page.textContent('#model-save'), /已存/);
  const download = page.waitForEvent('download');
  await page.click('#model-export');
  const values = JSON.parse(readFileSync(await (await download).path(), 'utf8'));
  assert.equal(values.model, '05/椰树');
  assert.equal(values.variant, 2);
  assert.equal(values.y, 123);
  await page.selectOption('#model-version', '0');
  assert.equal(await height.inputValue(), '100');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#model-editor', { state: 'hidden' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('#models', { state: 'hidden' });
  await page.reload();
  await ready(page);
  await page.click('#open-models');
  await page.fill('#model-query', '椰树');
  await page.selectOption('#model-version', '1');
  await page.click('#model-edit');
  assert.equal(await height.inputValue(), '123');
  await page.click('#model-restore');
  assert.equal(await height.inputValue(), '100');
  await page.click('#model-editor button');
  await page.fill('#model-query', '');
  console.log('部件、造型隔离、模式、参数保存、导出与恢复通过');
}

async function checkTouch(page) {
  await page.tap('[data-mode=wire]');
  const box = await page.locator('#model-preview').boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const send = (type, dx) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: dx
        ? [-dx, dx].map((offset) => ({ x: box.x + box.width / 2 + offset, y: box.y + box.height / 2 }))
        : [],
    });
  const snapshot = () =>
    page.evaluate(async () => {
      await new Promise((r) => requestAnimationFrame(r));
      return document.querySelector('#model-preview').toDataURL().length;
    });
  const before = await snapshot();
  await send('touchStart', 30);
  await send('touchMove', 50);
  await send('touchMove', 75);
  await send('touchEnd');
  assert.notEqual(await snapshot(), before);
  await page.tap('#model-home');
  await page.tap('#model-edit');
  await page.tap('#model-editor button');
  await page.selectOption('#model-segment', '05');
  await page.tap('[data-model="05/寄居蟹"]');
  assert.equal(await page.textContent('#model-title'), '寄居蟹');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.tap('#model-edit');
  const panel = await page.locator('#model-editor').boundingBox();
  const canvas = await page.locator('#model-preview').boundingBox();
  assert.ok(panel.x + panel.width <= canvas.x);
  await page.tap('#model-restore');
  await page.tap('#model-editor button');
  console.log('离线直达、双指缩放与横竖屏调整通过');
}

const ready = (page) => page.waitForFunction(() => window.sceneReady, null, { timeout: 90000 });
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
let browser;
try {
  browser = await chromium.launch({
    channel: 'chrome',
    args: process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-gpu'],
  });
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      offline: mobile,
      hasTouch: mobile,
      viewport: mobile ? { width: 390, height: 844 } : { width: 1240, height: 720 },
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text().slice(0, 350));
    });
    await page.goto(
      mobile
        ? new URL('../game/index.html?test&models#segment-05', import.meta.url).href
        : server.resolvedUrls.local[0] + '?test#segment-01',
    );
    await ready(page);
    const pose = () => page.evaluate(() => journey.state.ride.z);
    const start = await pose();
    if (!mobile) await page.keyboard.press('b');
    await page.waitForSelector('#models[open]');
    const count = await checkCatalog(page);
    if (mobile) await checkTouch(page);
    else {
      await checkTrees(page);
      await checkAdjust(page);
      await checkRender(page, count);
    }
    assert.equal(await pose(), start);
    await page.locator('#library-back').click();
    await page.waitForSelector('#models', { state: 'hidden' });
    assert.equal(await pose(), start);
    await page.keyboard.down('w');
    await page.waitForFunction((z) => journey.state.ride.z < z, start);
    await page.keyboard.up('w');
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser?.close();
  await server.close();
}
