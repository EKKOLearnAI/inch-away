import assert from 'node:assert/strict';
import { chromium } from '../segment-02/node_modules/playwright-core/index.mjs';

// Exercise the actual offline bundle. Distant trees are detached from the
// scene and small batches are repacked, so one traversal at startup misses them.
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 350));
  });
  await page.goto(new URL('../index.html?capture', import.meta.url).href);
  await page.waitForFunction(() => window.sceneReady, null, { timeout: 90000 });
  const audit = await page.evaluate(() => {
    const { scene, road, renderer } = journey;
    const checked = new Set(),
      individuals = new Map(),
      rocks = new Set(),
      contacts = new Set();
    const geological = new Set(['路肩风化岩', '路肩碎砾', '垭口层岩', '长苔溪石', 'Alpine divide']);
    const sites = [
      0, 17, 45, 70, 115, 146, 190, 217, 284, 420, 677, 845, 910, 952, 1001, 1120, 1180, 1269, 1324, 1347,
      1444, 1509, 1574, 1688, 1780, 1807,
    ];
    for (const s of [...sites, 1347, 677, 17, 0]) {
      setPose(road.lane(-s), -s, road.yaw(-s));
      scene.traverseVisible((o) => {
        const plant = o.userData.plant;
        if (!plant && !geological.has(o.name)) return;
        if (!plant) rocks.add(o.name);
        const geo = o.geometry;
        if (!checked.has(geo)) {
          const n = geo.attributes.position.count;
          if (!geo.index.count || !geo.index.array.every((i) => i < n)) throw Error('三角面索引 ' + o.name);
          for (const attr of Object.values(geo.attributes))
            if (attr.count !== n || !attr.array.every(Number.isFinite)) throw Error('顶点数据 ' + o.name);
          checked.add(geo);
        }
        if (!o.isInstancedMesh || !o.count) return;
        if (
          !o.instanceMatrix.array.every(Number.isFinite) ||
          (o.instanceColor && !o.instanceColor.array.every(Number.isFinite))
        )
          throw Error('实例数据 ' + o.name);
        const points = plant ? (individuals.get(plant.id) ?? new Set()) : contacts;
        for (let i = 0; i < o.count; i++) {
          const pos = 16 * i + 12;
          const [x, y, z] = o.instanceMatrix.array.subarray(pos, pos + 3);
          if (Math.abs(z + s) > 38) continue;
          const d = Math.abs(x - road.lane(z));
          if (!plant) {
            if (o.name === '长苔溪石') continue;
            if (y > road.height(x, z) + 0.002) throw Error('岩石未接地 ' + o.name + ' ' + [x, y, z]);
          } else if (plant.age && d < 2.35) throw Error('树干占道 ' + o.name + ' ' + [x, z]);
          if (d < 3.5 && y > road.height(x, z) + 0.08) throw Error('近景浮空 ' + o.name + ' ' + [x, y, z]);
          points.add(x + ',' + z);
        }
        if (plant && points.size) individuals.set(plant.id, points);
      });
      if (renderer.getContext().getError()) throw Error('WebGL ' + s);
    }
    // Only the wind slider changes between frames. At zero dt even the
    // wheels, clouds and distant grass keep their phase. Resetting the wind
    // must restore the identical frame.
    const s = 272;
    setPose(road.lane(-s), -s, road.yaw(-s));
    for (let i = 0; i < 40; i++) journey.detail.update(-s);
    function sample(wind) {
      weather.set('fair', { wind });
      drawFrame(0);
      return renderer.domElement.toDataURL();
    }
    sample(0);
    const calm = sample(0),
      breeze = sample(12);
    if (calm === breeze || sample(0) !== calm) throw Error('风速调节或复位异常');
    // Check the live shader input as well as the offline simulation.
    const x = road.lane(-265) + 2.1;
    setPose(x, -265, 0);
    let contact, blossoms = 0;
    scene.traverseVisible((mesh) => {
      if (!mesh.material?.userData.flexible || !mesh.isInstancedMesh) return;
      const { position, stemTip } = mesh.geometry.attributes;
      if (stemTip) {
        if (stemTip.count !== position.count || !stemTip.array.every(Number.isFinite))
          throw Error('花茎与花头的连接数据异常');
        blossoms++;
      }
      const uniforms = renderer.properties.get(mesh.material).uniforms;
      if (uniforms?.brushField) contact = uniforms;
    });
    if (!contact || !blossoms) throw Error('花草未接入车辆接触场');
    const field = contact.brushField.value.image;
    if (!field.data.some(Boolean)) throw Error('车身没有压弯花草');
    journey.state.ride.z -= 0.08;
    drawFrame(0.04);
    if (contact.brushCenter.value.y !== journey.state.ride.z) throw Error('车辆接触位置未更新');
    return {
      types: [...rocks],
      contacts: contacts.size,
      geometries: checked.size,
      sampled: Object.fromEntries(Array.from(individuals, ([k, v]) => [k, v.size])),
    };
  });
  console.log(audit);
  assert.deepEqual(errors, []);
  assert.equal(audit.types.length, 5);
  assert.ok(audit.contacts > 300);
  const ids = 'sedge tail fern sorrel daisy bell cap stone twig maple oak willow cherry birch pine fir'.split(
    ' ',
  );
  assert.deepEqual(Object.keys(audit.sampled).sort(), ids.sort());
} finally {
  await browser.close();
}
