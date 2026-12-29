// Capture the playable route at fixed coordinates. All geometry, reflections
// and lighting come from the offline builds. No network requests or overlays.
import { chromium } from '../segment-02/node_modules/playwright-core/index.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const route = process.argv.includes('--route');
const target = route ? '../index.html' : 'index.html';
const baseline = process.argv.find((a) => a.startsWith('--before='))?.slice(9);
const folder = route ? 'route-comparison' : 'rock-preview';
const out = fileURLToPath(new URL('../../demo-media/inch-away/' + folder + '/', import.meta.url));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
const width = 1440,
  height = 810;
try {
  const page = await browser.newPage({ offline: true, viewport: { width, height } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 430));
  });
  const load = async (file) => {
    await page.goto(new URL(file + '?capture', import.meta.url).href);
    await page.waitForFunction(() => window.sceneReady, null, { timeout: 90000 });
    await page.evaluate(() => {
      window.photo = (s, spin = 0, lift = 0) => {
        const { road, renderer, detail } = journey;
        setPose(road.lane(-s), -s, road.yaw(-s), spin, lift);
        for (let j = 0; j < 42; j++) detail.update(-s);
        drawFrame(0);
        return renderer.domElement.toDataURL('image/jpeg', 0.977);
      };
    });
  };
  const stops = route
    ? [
        [20, '林间小径 · 红伞与铃兰'],
        [677, '风机山脊 · 峰谷与岩壁'],
        [1001, '风雪垭口 · 层岩与积雪'],
        [1444, '菌伞溪谷 · 溪石与草木'],
      ]
    : [
        [677, '风机山脊'],
        [1001, '雪口层岩'],
        [1269, '红枫岩壁'],
        [1347, '云瀑远山'],
      ];
  const stills = async (file) => {
    await load(file);
    const views = [];
    for (const [s] of stops) views.push(await page.evaluate((s) => photo(s), s));
    return views;
  };
  if (!process.argv.includes('--only-film')) {
    if (!baseline) throw Error('请用 --before= 指定替换前的连续版 HTML 路径');
    const before = await stills(pathToFileURL(baseline).href);
    const after = await stills(target);
    const board = await page.evaluate(
      async ({ stops, before, after }) => {
        const c = document.createElement('canvas'),
          ctx = c.getContext('2d');
        const w = 1120,
          h = 630,
          band = 76;
        c.width = w * 2 + 6;
        c.height = (h + band) * stops.length;
        ctx.fillStyle = '#f5f3e9';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.imageSmoothingQuality = 'high';
        for (const [i, [, name]] of stops.entries()) {
          for (const j of [0, 1]) {
            const img = new Image();
            img.src = (j ? after : before)[i];
            await img.decode();
            const y = (h + band) * i,
              x = j * (w + 6);
            ctx.drawImage(img, x, y + band, w, h);
            ctx.fillStyle = j ? '#295244' : '#665e4c';
            ctx.font = '600 37px "Songti SC",serif';
            ctx.textAlign = 'center';
            ctx.fillText(name + '   ·   ' + (j ? '新版' : '原版'), x + w * 0.5, y + 50);
          }
        }
        return c.toDataURL('image/jpeg', 0.952);
      },
      { stops, before, after },
    );
    const save = (name, data) => writeFile(out + name + '.jpg', Buffer.from(data.split(',')[1], 'base64'));
    await save(route ? '四段实景对照' : '四处山石同机位对照', board);
    if (route) {
      for (const [i, [, name]] of stops.entries()) await save(name, after[i]);
      for (const [s, name] of [
        [65, '风车花坡'],
        [1150, '雪岭冷杉'],
        [1269, '秋谷岩壁'],
        [1347, '云瀑湾'],
        [1781, '千灯古树'],
      ])
        await save(name, await page.evaluate((s) => photo(s), s));
    } else await save('云瀑湾', after[3]);
    await page.evaluate(() => weather.set('clear'));
    await save('晴天回望湖湾', await page.evaluate(() => photo(1345, 0.73)));
    console.log('四处同机位对照、湖湾与晴空侧景已保存');
  }
  if (process.argv.includes('--film')) {
    await page.setViewportSize({ width: 1280, height: 720 });
    await load(target);
    const fps = 30;
    const ff = spawn(
      'ffmpeg',
      [
        '-v',
        'error',
        '-y',
        '-f',
        'image2pipe',
        '-framerate',
        String(fps),
        '-vcodec',
        'mjpeg',
        '-i',
        'pipe:0',
        '-an',
        '-vf',
        'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
        '-colorspace',
        'bt709',
        '-color_primaries',
        'bt709',
        '-color_trc',
        'bt709',
        '-c:v',
        'libx264',
        '-threads',
        '4',
        '-crf',
        '17',
        '-preset',
        'veryfast',
        '-movflags',
        'faststart',
        out + (route ? '一寸远方-四段实景.mp4' : '一寸远方-山石行车.mp4'),
      ],
      { stdio: ['pipe', 'ignore', 'inherit'] },
    );
    const closed = once(ff, 'close');
    await page.exposeFunction('supply', async (data) => {
      if (!ff.stdin.write(Buffer.from(data, 'base64'))) await once(ff.stdin, 'drain');
    });
    try {
      // Each shot starts with the standard ride. Steering, wheel travel and
      // collisions use the same integrator as interactive driving.
      for (const shot of route
        ? [
            [15, 3, 0.06, -0.18, -0.08, 0.14],
            [45, 3, -0.05, -0.29, 0.12, 0.17],
            [267, 3, 0.02, -0.16, 0.06, 0.1],
            [666, 4, 0.15, -0.19, 0.2, 0.06],
            [991, 4, -0.03, 0.31, 0.06, 0.12],
            [1257, 3, -0.1, 0.19, 0.07, 0.12],
            [1335, 4, 0.06, 0.73, 0.02, 0.15, true],
            [1441, 4, 0.08, 0.29, 0.05, -0.03],
          ]
        : [
            [43, 3, 0.12, -0.26, 0.03, 0.19],
            [666, 4, 0.15, -0.19, 0.2, 0.06],
            [991, 4, -0.03, 0.31, 0.06, 0.12],
            [1257, 4, -0.1, 0.19, 0.07, 0.12],
            [1335, 6, 0.06, 0.73, 0.02, 0.15, true],
            [1445, 3, 0.13, 0.46, 0.03, 0.01],
          ]) {
        const end = await page.evaluate(
          async ({ shot, fps }) => {
            const [s, seconds, a, b, c, d, stop] = shot;
            const { renderer, road, state, nearby } = journey;
            const r = state.ride,
              dt = 1 / fps;
            photo(s, a, c);
            r.speed = 3.56;
            for (let i = 0; i < seconds * fps; i++) {
              const t = i / (seconds * fps - 1),
                f = t * t * (3 - 2 * t);
              state.spin = a + (b - a) * f;
              state.lift = c + (d - c) * f;
              const error = Math.atan2(r.x - road.lane(r.z - 2.3), 2.3) - r.yaw;
              const turn = Math.max(-1, Math.min(1, (1.22 * error - r.steer) / (dt * 1.06)));
              const brake = !!stop && i > fps * 2.18;
              road.drive(r, dt, { gas: !brake, reverse: false, turn: brake ? 0 : turn, brake }, nearby(r.z));
              if (r.blocked || r.transfer) throw Error('行车中断 ' + [r.z, r.blocked, r.transfer]);
              r.elevation += (road.height(r.x, r.z) - r.elevation) * (1 - Math.exp(-dt * 5.2));
              drawFrame(dt);
              await supply(renderer.domElement.toDataURL('image/jpeg', 0.967).split(',')[1]);
            }
            return -r.z;
          },
          { shot, fps },
        );
        console.log('行车取景', shot[0], end.toFixed(2));
      }
    } finally {
      ff.stdin.end();
    }
    assert.equal((await closed)[0], 0);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
