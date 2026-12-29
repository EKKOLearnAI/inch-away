import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser = await chromium.launch({
  channel: 'chrome',
  args: process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-gpu'],
});
try {
  const mobile = process.argv.includes('--touch');
  const page = await browser.newPage({
    offline: true,
    isMobile: mobile,
    hasTouch: mobile,
    viewport: mobile ? { width: 390, height: 844 } : { width: 1240, height: 720 },
  });
  page.on('pageerror', (e) => console.log('error', e.message.slice(0, 600)));
  page.on('console', (e) => console.log(e.type(), e.text().slice(0, 300)));
  const url = new URL('../index.html?test', import.meta.url);
  const weather = process.argv.find((v) => v.startsWith('--weather='))?.slice(10);
  if (weather) url.searchParams.set('weather', weather);
  await page.goto(url.href);
  await page.waitForFunction(() => window.sceneReady, null, { timeout: 60000 });
  console.log('启动到可驾驶时的采样时间（毫秒）', await page.evaluate(() => performance.now()));
  const logs = await page.evaluate(async (quick) => {
    const { state, renderer, road, detail } = journey;
    const result = {};
    let previous = 0,
      prevTurn = '';
    const r = state.ride;
    function key(code, down) {
      dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
    }
    // Drive through the post office, sample the meadows and lakes, then
    // continue from the weather station through the bay to the ancient tree.
    const samples = quick
      ? [
          [-7, -3, '树屋水坑'],
          [111, 116, '邮局'],
          [119, 222, '邮局传送门'],
          [222, 230, '草甸玛尼堆'],
          [279, 285, '草甸浅滩'],
          [452, 460, '湖畔风机'],
          [610, 618, '山脊观景台'],
          [852, 858, '气象站'],
          [863, 951, '气象站传送门'],
          [1049, 1058, '垭口'],
          [1134, 1144, '雾凇林'],
          [1334, 1345, '云瀑湾'],
          [1349, 1443, '云瀑湾传送门'],
          [1437, 1458, '菌伞溪谷'],
          [1570, 1593, '溪瀑'],
          [1790, 1803, '千灯古树'],
          [1800, 2006, '千灯古树传送门'],
          [2007, 2028, '海螺拱门'],
          [2103, 2118, '岛湾弯道'],
          [2131, 2150, '潮汐浅滩'],
          [2299, 2315, '潮汐灯塔'],
        ]
      : [
          [null, 25, '树屋'],
          [null, 43, '蘑菇'],
          [null, 63, '木桥'],
          [null, 100, '花坡'],
          [null, 115, '邮局'],
          [null, 220, '邮局传送门'],
          [null, 233, '林线'],
          [269, 290, '草甸'],
          [609, 629, '湖湾'],
          [840, 860, '气象站'],
          [null, 950, '气象站传送门'],
          [null, 1024, '雪线'],
          [null, 1064, '垭口'],
          [null, 1160, '雾凇林'],
          [null, 1248, '融雪下坡'],
          [null, 1346, '云瀑湾'],
          [null, 1444, '云瀑湾传送门'],
          [null, 1498, '菌伞溪谷'],
          [null, 1640, '溪瀑'],
          [null, 1765, '古木长廊'],
          [null, 1803, '千灯古树'],
          [null, 2006, '千灯古树传送门'],
          [null, 2034, '海螺拱门'],
          [null, 2118, '岛湾弯道'],
          [null, 2150, '潮汐浅滩'],
          [null, 2315, '潮汐灯塔'],
        ];
    for (const [start, end, label] of samples) {
      if (start != null) {
        key('KeyW', false);
        if (prevTurn) key(prevTurn, false);
        prevTurn = '';
        setPose(road.lane(-start), -start);
        previous = 0;
      }
      key('KeyW', true);
      const frames = [];
      let ticks = 0;
      while (-r.z < end && !r.blocked && frames.length < 3000) {
        if (++ticks > 10000) throw new Error(label + ' 未能完成驾驶采样');
        const dist = 2.3;
        const error = Math.atan2(r.x - road.lane(r.z - dist), dist) - r.yaw;
        const turn = 1.22 * error - r.steer;
        const nextTurn = Math.abs(turn) < 0.014 ? '' : turn > 0 ? 'KeyA' : 'KeyD';
        if (nextTurn !== prevTurn) {
          if (prevTurn) key(prevTurn, false);
          if (nextTurn) key(nextTurn, true);
          prevTurn = nextTurn;
        }
        // Browser refresh callbacks can outnumber actual rendered frames.
        const frame = renderer.info.render.frame;
        const next = await new Promise((r) => requestAnimationFrame(r));
        if (frame === renderer.info.render.frame) continue;
        if (previous) frames.push(next - previous);
        previous = next;
      }
      frames.sort((a, b) => a - b);
      result[label] = {
        fps: Math.round((1000 * frames.length) / frames.reduce((a, b) => a + b, 0)),
        p95: Math.round(frames[Math.floor(frames.length * 0.95)]),
        over50: frames.filter((a) => a > 50.5).length,
        max: Math.round(frames.at(-1)),
        count: frames.length,
        geos: renderer.info.memory.geometries,
        active: detail.active.size,
        blocked: r.blocked,
        reached: -r.z >= end,
      };
      console.log(label, JSON.stringify(result[label]));
      if (r.blocked) break;
    }
    if (quick) {
      key('KeyW', false);
      if (prevTurn) key(prevTurn, false);
      key('Space', true);
      // Let the wheels, suspension and wake settle before sampling ambient motion.
      await new Promise((resolve) => setTimeout(resolve, 2200));
      key('Space', false);
      const countFrames = async () => {
        let count = 0;
        const start = performance.now();
        while (performance.now() - start < 1000) {
          const frame = renderer.info.render.frame;
          await new Promise(requestAnimationFrame);
          if (frame !== renderer.info.render.frame) count++;
        }
        return count;
      };
      const parked = await countFrames();
      dispatchEvent(new Event('blur'));
      const away = await countFrames();
      dispatchEvent(new Event('focus'));
      // Reverse away from the water when resuming at the lighthouse.
      key('KeyS', true);
      const resumed = await countFrames();
      key('KeyS', false);
      console.log('潮汐灯塔停车、失焦、重新驾驶时每秒渲染次数', parked, away, resumed);
      // The waves must stay animated at rest. Compare to this device's
      // driving rate, without requiring a 60 Hz display.
      if (parked < Math.min(24, resumed * 0.65) || parked > 62 || away || !resumed || resumed > 62)
        throw new Error('渲染频率异常');
    }
    return result;
  }, process.argv.includes('--quick'));
  assert.ok(Object.values(logs).every((s) => !s.blocked && s.reached && s.active <= 12));
} finally {
  await browser.close();
}
