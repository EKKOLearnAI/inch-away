// Record the game's own WebGL drawing buffer at a fixed timestep. Drive the
// same engine, wind and weather sound generators on the frame timeline.
import { chromium } from 'playwright-core';
import { build } from 'esbuild';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ffmpeg = process.env.FFMPEG || 'ffmpeg';
const snow = process.argv[2] === 'snow';
const name = snow ? '积雪与融雪' : '山路雨天与雷电';
const fps = 30,
  seconds = snow ? 30 : 19;
const root = fileURLToPath(new URL('.', import.meta.url));
const out = resolve(root, '../../demo-media/inch-away/weather');
await mkdir(out, { recursive: true });
const temp = await mkdtemp(resolve(tmpdir(), 'inch-away-'));
const browser = await chromium.launch({
  channel: 'chrome',
  args: process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-gpu'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, offline: true });
  const issues = [];
  page.on('pageerror', (e) => issues.push(e.message));
  page.on('console', (e) => {
    if (e.type() === 'error') issues.push(e.text().slice(0, 700));
  });
  await page.goto(new URL('../index.html?capture#segment-03', import.meta.url).href);
  await page.waitForFunction(() => window.sceneReady);
  const synth = await build({
    stdin: {
      contents:
        "export {weatherSound} from '../shared/weather-sound.js'; export {motor,mountainWind} from './src/sound.js';",
      resolveDir: root,
    },
    format: 'iife',
    globalName: 'synth',
    write: false,
    bundle: true,
  });
  await page.addScriptTag({ content: synth.outputFiles[0].text });
  const movie = resolve(temp, 'game.mp4');
  const encoder = spawn(
    ffmpeg,
    [
      '-hide_banner',
      '-loglevel',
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
      '3',
      '-preset',
      'veryfast',
      '-crf',
      '16',
      movie,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  const closed = once(encoder, 'close');
  await page.exposeFunction('frame', async (data) => {
    if (!encoder.stdin.write(Buffer.from(data, 'base64'))) await once(encoder.stdin, 'drain');
  });
  await page.exposeFunction('progress', (s) => console.log(name, s));
  await page.exposeFunction('soundtrack', (data) =>
    writeFile(resolve(temp, 'sound.pcm'), Buffer.from(data, 'base64')),
  );
  try {
    await page.evaluate(
      async ({ fps, seconds, snow }) => {
        const { state, road, renderer, nearby } = journey;
        const ride = state.ride;
        const rate = 48000;
        const ctx = new OfflineAudioContext(2, seconds * rate, rate);
        const channel = (level) => {
          const gain = ctx.createGain();
          gain.gain.value = level;
          gain.connect(ctx.destination);
          return gain;
        };
        const engine = synth.motor(ctx, channel(0.36));
        const wind = synth.mountainWind(ctx, channel(0.28));
        const sky = synth.weatherSound(ctx, channel(1));
        const dt = 1 / fps;
        let t = 0;
        addEventListener('thunder', (e) => {
          sky.roll(e.detail, t);
          progress(['闪电', t, '雷声', t + e.detail]);
        });
        function set(key, intensity) {
          weather.set(key, { intensity });
          sky.shower(['rain', 'storm'].includes(key) ? intensity / 100 : 0, t);
        }
        const pose = (s) => setPose(road.lane(-s), -s);
        function view(spin, lift, zoom) {
          Object.assign(state, { spin, lift, zoom });
        }
        function ramp(lo, hi) {
          const u = Math.max(0, Math.min(1, (t - lo) / (hi - lo)));
          return u * u * (3 - 2 * u);
        }
        for (let i = 0; i < fps * seconds; i++) {
          t = i / fps;
          let gas = false,
            brake = false;
          if (!snow) {
            if (i === 0) {
              set('rain', 77);
              pose(4.03);
              wind(0.12, 0);
            }
            if (t < 4) {
              const v = ramp(0, 4);
              view(2.74 + 0.31 * v, 0.29 - 0.13 * v, 0.82 - 0.115 * v);
            } else if (t < 8) {
              if (i === 120) {
                set('rain', 94);
                pose(281.88);
                wind(0.59, t);
              }
              const v = ramp(4, 8);
              view(0.21 - 0.25 * v, 0.34 + 0.46 * v, 0.65 + 0.12 * v);
              gas = t > 6.04;
            } else {
              if (i === 240) {
                set('storm', 96);
                pose(899);
                wind(0.92, t);
              }
              view(
                0.04 - 0.09 * ramp(8, 17),
                -0.48 -
                  0.22 * ramp(8, 10.1) +
                  0.33 * ramp(10.1, 13.1) -
                  0.37 * ramp(13.1, 15.4) +
                  0.39 * ramp(15.6, 19),
                1.03,
              );
              if (i === 294 || i === 452) weather.strike();
              gas = t > 10.5;
            }
          } else {
            if (i === 0) {
              set('snow', 100);
              pose(899);
              wind(0.73, 0);
            }
            if (t < 16) {
              const v = ramp(0, 16);
              view(2.68 - 0.41 * v, 0.14 + 0.55 * v, 0.69 - 0.092 * v);
            } else if (t < 21) {
              view(0.15 - 0.23 * ramp(16, 21), 0.43, 0.7);
              gas = t < 19.66;
              brake = t >= 19.66 && t < 20.8;
            } else {
              if (i === 630) set('rain', 96);
              view(2.28 + 0.36 * ramp(21, 30), 0.44, 0.65);
            }
          }
          const ahead = 2.3;
          const error = Math.atan2(ride.x - road.lane(ride.z - ahead), ahead) - ride.yaw;
          const turn = Math.max(-1, Math.min(1, (1.22 * error - ride.steer) / (dt * 1.06)));
          road.drive(ride, dt, { gas, reverse: false, turn: gas ? turn : 0, brake }, nearby(ride.z));
          if (ride.blocked) throw Error(ride.blocked);
          ride.elevation += (road.height(ride.x, ride.z) - ride.elevation) * (1 - Math.exp(-dt * 5.2));
          engine(ride.speed, gas, true, t);
          drawFrame(dt);
          if (i % 90 === 0) await progress([t, ride.z, weather.surface]);
          await frame(renderer.domElement.toDataURL('image/jpeg', 0.97).split(',')[1]);
        }
        const sound = await ctx.startRendering();
        const pcm = new Int16Array(sound.length * 2);
        for (let ch = 0; ch < 2; ch++) {
          const samples = sound.getChannelData(ch);
          for (let i = 0; i < samples.length; i++) {
            const fade = Math.min(1, i / 3600, (samples.length - i) / 17000);
            pcm[2 * i + ch] = Math.round(32767 * fade * Math.tanh(samples[i] * 1.12));
          }
        }
        const bytes = new Uint8Array(pcm.buffer);
        let str = '';
        for (let i = 0; i < bytes.length; i += 32768)
          str += String.fromCharCode(...bytes.subarray(i, i + 32768));
        await soundtrack(btoa(str));
      },
      { fps, seconds, snow },
    );
  } finally {
    encoder.stdin.end();
  }
  const [status] = await closed;
  if (status !== 0 || issues.length) throw Error('录制失败 ' + status + ' ' + issues.join(' / '));
  execFileSync(ffmpeg, [
    '-v',
    'error',
    '-y',
    '-i',
    movie,
    '-f',
    's16le',
    '-ar',
    '48000',
    '-ac',
    '2',
    '-i',
    resolve(temp, 'sound.pcm'),
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    resolve(out, name + '.mp4'),
  ]);
  console.log(name, seconds, '秒');
} finally {
  await browser.close();
  await rm(temp, { recursive: true, force: true });
}
