import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { section } from '../segment-03/src/route.ts';
import { blockedBy, destination, exitZ, handoff, lane, start } from './src/route.ts';
import { falls } from './src/path.ts';
const { chromium } = createRequire(new URL('../segment-02/package.json', import.meta.url))('playwright-core');

assert.equal(start.z, -1444);
assert.equal(start.x, lane(start.z));
assert.equal(handoff.x, lane(handoff.z));
assert.ok(exitZ < handoff.z);
assert.equal(blockedBy(lane(exitZ - 0.1), exitZ - 0.1, 0, []), '路段终点');
assert.equal(blockedBy(lane(-1444) + 3, -1444, 0, []), '林间路肩');
let previous = section(-start.z - 0.1);
for (let i = -start.z * 10; i <= -exitZ * 10; i++) {
  const s = i / 10,
    p = section(s);
  // Check displacement against both endpoint tangents, including the steep lake bend.
  const dx = (previous.slope + p.slope) * 0.05;
  const dy = (previous.grade + p.grade) * 0.05;
  assert.ok(Math.hypot(p.x - previous.x - dx, p.y - previous.y - dy) < 0.00001, '道路断开 ' + s);
  assert.ok(
    Math.abs(p.slope - previous.slope) < 0.006 && Math.abs(p.grade - previous.grade) < 0.001,
    '道路折角 ' + s,
  );
  assert.ok(!blockedBy(p.x, -s, Math.atan(-p.slope), []));
  previous = p;
}

const browser = await chromium.launch({
  channel: 'chrome',
  args: process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-gpu'],
});
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1080, height: 620 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 300));
  });
  await page.goto(new URL('./index.html?test', import.meta.url).href);
  await page.waitForFunction(() => window.sceneReady, null, { timeout: 60000 });
  assert.equal(await page.evaluate(() => journey.state.ride.z), start.z);
  const active = page.locator('#segments [aria-current="step"]');
  assert.equal(await active.getAttribute('data-segment'), '04');
  await page.keyboard.press('l');
  assert.deepEqual(
    await active.locator('img').evaluate(async (el) => {
      await el.decode();
      return [el.naturalWidth, el.naturalHeight];
    }),
    [320, 180],
  );
  await page.keyboard.press('Escape');

  const result = await page.evaluate(() => {
    const { scene, road, state } = journey;
    for (const name of [
      '青玉菌伞',
      '千灯古树',
      '交错主干与板根',
      '蓝翅蝶',
      '铃兰灯',
      '林间溪流',
      '林间瀑布',
    ]) {
      if (!scene.getObjectByName(name)?.geometry) throw new Error(name);
    }
    // Inspect the finished Float32 buffers. Check welded stems and the
    // lowest vertex of each footing and the buried ends of all root spines.
    const stands = ['连根主干', '千灯古树'].flatMap((name) => scene.getObjectsByProperty('name', name));
    const canopy = scene.getObjectsByProperty('name', '枝梢新叶');
    const trees = stands.reduce((n, m) => n + m.count, 0);
    const arches = scene.getObjectsByProperty('name', '交错主干与板根');
    if (arches.length !== 8) throw Error('拱门数量 ' + arches.length);
    const all = [...stands, ...arches];
    for (const m of all) {
      const g = m.geometry;
      const fibre = g.attributes.fibre;
      if (!fibre || !fibre.array.every(Number.isFinite) || !fibre.array.some((v) => v > 1))
        throw Error('主干缺少连续木纹');
      // Check the connected trunk, excluding the tapered twigs.
      const roots = new Int32Array(fibre.count).fill(-1);
      function find(i) {
        while (roots[i] >= 0) i = roots[i];
        return i;
      }
      const triangles = g.index.array;
      for (let i = 0; i < triangles.length; i += 3) {
        for (let j = i + 1; j < i + 3; j++) {
          const a = find(triangles[i]),
            b = find(triangles[j]);
          if (a === b) continue;
          if (roots[a] <= roots[b]) {
            roots[a] += roots[b];
            roots[b] = a;
          } else {
            roots[b] += roots[a];
            roots[a] = b;
          }
        }
      }
      const stem = new Set();
      for (const i of triangles) if (fibre.getX(i) > 0) stem.add(find(i));
      const sizes = Array.from(stem, (id) => -roots[id]).sort((a, b) => b - a);
      const main = [...stem].find((id) => -roots[id] === sizes[0]);
      const foot = g.userData.contacts;
      if (!foot || foot.length < 10 || !foot.every(([i]) => find(i) === main))
        throw Error(
          '根尖与树干未连通 ' +
            m.name +
            ' ' +
            m.parent.name +
            ' ' +
            JSON.stringify(foot?.filter(([i]) => find(i) !== main)),
        );
      if ((sizes[1] ?? 0) > sizes[0] * 0.01) throw Error('树干与分杈没有连成一体 ' + sizes.slice(0, 4));
    }
    for (const oak of stands) {
      const tips = canopy.find(
        (m) =>
          m.parent === (oak.parent.userData.modelId ? oak.parent.parent : oak.parent) &&
          m.instanceMatrix.array.some(
            (v, i) =>
              i % 16 === 0 &&
              v === oak.instanceMatrix.array[0] &&
              oak.instanceMatrix.array.every((u, j) => u === m.instanceMatrix.array[i + j]),
          ),
      );
      if (!tips || !tips.geometry.index.count) throw Error('树冠没有跟随主干');
    }
    let minDepth = Infinity,
      clearance = Infinity;
    const contacts = {};
    for (const m of all) {
      const g = m.geometry,
        pos = g.attributes.position;
      m.updateWorldMatrix(true, false);
      const matrix = m.matrixWorld.clone(),
        p = m.position.clone();
      if (m.isInstancedMesh) {
        const instance = matrix.clone();
        m.getMatrixAt(0, instance);
        matrix.multiply(instance);
      }
      for (const [first, count, kind] of g.userData.contacts) {
        contacts[kind] = (contacts[kind] ?? 0) + 1;
        for (let k = first; k < first + count; k++) {
          p.fromBufferAttribute(pos, k).applyMatrix4(matrix);
          const depth = road.height(p.x, p.z) - p.y;
          minDepth = Math.min(minDepth, depth);
        }
      }
      if (!m.isInstancedMesh) {
        for (let k = 0; k < pos.count; k++) {
          p.fromBufferAttribute(pos, k).applyMatrix4(matrix);
          const d = Math.abs(p.x - road.lane(p.z));
          if (d < 1.95) clearance = Math.min(clearance, p.y - road.height(p.x, p.z));
        }
      }
    }
    if (
      !(minDepth > 0.85) ||
      !trees ||
      contacts.arch !== 16 ||
      contacts.collar !== trees ||
      contacts.root < (trees + contacts.arch) * 8 ||
      !Number.isFinite(clearance) ||
      clearance < 3.65
    )
      throw Error(JSON.stringify({ trees, minDepth, contacts, clearance }));
    const swarm = scene.getObjectByName('林间萤火');
    const clock = swarm.material.uniforms.clock;
    const frame = document.createElement('canvas');
    const ctx = frame.getContext('2d', { willReadFrequently: true });
    frame.width = 768;
    frame.height = 432;
    const pixels = (s) => {
      setPose(road.lane(-s), -s);
      ctx.drawImage(journey.renderer.domElement, 0, 0, frame.width, frame.height);
      return ctx.getImageData(0, 0, frame.width, frame.height).data;
    };
    // Hold time still. A sub-pixel movement across a tile boundary must
    // not switch the entire canopy or remove the sky behind its branches.
    for (const s of [1431, 1442, 1542, 1560, 1610]) {
      const a = pixels(s - 0.00001),
        b = pixels(s + 0.00001);
      let jumps = 0;
      for (let i = 0; i < a.length; i += 4)
        if (
          Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 24
        )
          jumps++;
      if (jumps > frame.width * frame.height * 0.006) throw Error('林间跳变 ' + s + ' ' + jumps);
    }
    setPose(road.lane(-1444), -1444);
    const swarmStart = swarm.geometry.drawRange.start;
    const count = swarm.geometry.drawRange.count;
    if (count <= 0 || count >= swarm.geometry.attributes.position.count) throw Error('萤火未按视距分批');
    const visible = (name) =>
      scene.getObjectsByProperty('name', name).filter((m) => {
        for (let o = m; o; o = o.parent) if (!o.visible) return false;
        return true;
      });
    const cap = visible('青玉菌伞').find((m) => m.geometry.attributes.organ.count > 5000);
    const moss = visible('苔垫与孢子梗')[0];
    const rock = visible('长苔溪石').find(
      (m) =>
        m.parent === moss.parent &&
        m.instanceMatrix.array.some((v, i) => i % 16 === 0 && v === moss.instanceMatrix.array[0]),
    );
    if (
      !cap ||
      !rock ||
      !visible('根侧层孔菌').length ||
      !visible('溪岸细草').length ||
      !visible('溪谷蕨').length ||
      !visible('根脊绒苔').every((m) => m.geometry.userData.tufts > 0) ||
      !visible('根脊绒苔').length ||
      !journey.nearby(-1444).some((o) => o.name === '溪石') ||
      !journey.nearby(-1444).some((o) => o.name === '板根')
    )
      throw Error('缺少近景模型或树根避障');
    const capMesh = cap.geometry,
      ledge = rock.geometry;
    const marker = (m) =>
      Array.from({ length: m.count }, (_, i) =>
        m.instanceMatrix.array.subarray(16 * i, 16 * i + 16).join(','),
      );
    const hosts = new Set(visible('长苔溪石').flatMap(marker));
    for (const m of visible('苔垫与孢子梗')) {
      const { tufts, shoots } = m.geometry.userData;
      if (!(tufts > 0 && shoots > tufts) || !marker(m).every((x) => hosts.has(x)))
        throw Error('苔藓与岩石未对齐');
    }
    setPose(road.lane(-1584), -1584);
    if (swarm.geometry.drawRange.start <= swarmStart) throw Error('萤火范围未前移');
    if (moss.visible || cap.geometry === capMesh || rock.geometry === ledge) throw Error('远处细节未切换');
    setPose(road.lane(-1444), -1444);
    if (swarm.geometry.drawRange.start !== swarmStart) throw Error('萤火范围未恢复');
    if (!moss.visible || cap.geometry !== capMesh || rock.geometry !== ledge) throw Error('返回时近景未恢复');
    const t = clock.value;
    drawFrame(1 / 30);
    const animated = clock.value > t;
    const spray = scene.getObjectsByProperty('name', 'Tyre spray');
    const ride = state.ride;
    setPose(road.lane(-1580), -1580);
    let peak = 0;
    for (let i = 1; i <= 54; i++) {
      const z = -1580 - (i * 4) / 30;
      Object.assign(ride, {
        z,
        x: road.lane(z),
        speed: 4,
        yaw: road.yaw(z),
        distance: ride.distance + 4 / 30,
      });
      drawFrame(1 / 30);
      peak = Math.max(peak, ...spray.map((m) => m.count));
    }
    setPose(road.lane(-1806), -1806);
    return {
      trees,
      contacts,
      minDepth,
      clearance,
      falls: scene.getObjectsByProperty('name', '苔壁悬瀑').length,
      animated,
      peak,
    };
  });
  console.log('奇幻森林实景与浅滩', result);
  assert.equal(result.falls, falls.length);
  assert.ok(result.animated && result.peak > 0);
  await page.keyboard.down('w');
  await page.waitForFunction(() => journey.state.ride.blocked === '路段终点', null, { timeout: 8000 });
  await page.keyboard.up('w');
  assert.ok((await page.locator('#notice').innerText()).includes(destination));
  await page.keyboard.down('s');
  await page.waitForFunction((z) => journey.state.ride.z > z + 1, exitZ, { timeout: 8000 });
  await page.keyboard.up('s');
  assert.deepEqual(errors, []);
  console.log('菌伞溪谷出发、选段缩略图、千灯古树停车和倒车通过');
} finally {
  await browser.close();
}
