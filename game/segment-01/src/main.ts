import { MeshStandardMaterial } from 'three';
import { brushPlants } from '../../shared/plant-contact.ts';
import { sceneFps } from '../../shared/frames.ts';
import { powder } from '../../segment-03/src/powder.ts';
import { createWeather } from '../../shared/weather.ts';
import { puddleMirror } from '../../shared/puddle-mirror.ts';
import * as T from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { controls } from './controls.ts';
import { ground, height, lane } from './ground.ts';
import { woodlandScene } from './woodland.ts';
import { water } from './water.ts';
import { beetle } from '../../shared/beetle.ts';
import { orbitCamera } from './orbit.ts';
import { sunlight, softenShadowBoundary } from './sunlight.ts';
import { drivingQuality } from '../../shared/driving-quality.ts';
import { cinema } from './cinema.ts';

async function init() {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(31, innerWidth / innerHeight, 0.125, 67);
  const renderer = new T.WebGLRenderer({
    antialias: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  const el = renderer.domElement;
  const capture = location.search.includes('capture');
  const handheld = matchMedia('(pointer:coarse)').matches;
  el.setAttribute('aria-label', '一寸远方1。按 W、A、S、D 或方向键驾驶，空格刹车，拖动查看风景。');
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const maps: Record<string, T.Texture> = {},
    loader = new T.TextureLoader();
  await Promise.all(
    Object.entries(window.maps).map(async ([name, data]) => {
      if (name === 'autumn_forest_04') {
        const env = await new RGBELoader().loadAsync(data);
        env.mapping = T.EquirectangularReflectionMapping;
        scene.environment = env;
      } else {
        const m = await loader.loadAsync(data);
        if (name.endsWith('diff')) m.colorSpace = T.SRGBColorSpace;
        m.wrapS = m.wrapT = T.RepeatWrapping;
        m.anisotropy = 8;
        maps[name] = m;
      }
    }),
  );
  delete window.maps;
  scene.background = new T.Color(0xffebbd);
  const followSun = sunlight(scene, renderer, capture, handheld);
  const shadow = ground(scene, maps);
  const obstacles = [];
  const { dust, updateCreek } = woodlandScene(scene, maps, obstacles);
  const car = beetle(scene, maps.brown_mud_02_diff, { handheld });
  const snow = powder(scene, car, height);
  const mirror = puddleMirror(scene, renderer, camera, car, handheld);
  car.setDirt(Number(new URLSearchParams(location.search).get('dirt')));
  const updateWater = water(scene, car, maps, mirror);
  scene.traverse((o) => {
    if (!('material' in o) || !(o.material instanceof MeshStandardMaterial)) return;
    o.material.envMapIntensity = o.material.roughness < 0.19 ? 0.848 : 0.348;
  });
  softenShadowBoundary(scene);
  const weather = createWeather(scene, renderer, camera, capture, handheld);
  const quality = drivingQuality();
  const render = cinema(renderer, camera, scene, weather.drops, car);
  let parked = -1,
    previousSteer = 0;
  function compose(view, dt = 0, elapsed = dt) {
    const { shot, ride } = view;
    const activeSky = weather.update(dt, 0, undefined, elapsed);
    car.motion(ride?.distance, ride?.steer, ride?.brake, weather.headlights);
    if (ride || shot !== parked) {
      const road = shot === 1,
        facing = shot === 2;
      const z = ride?.z ?? (road ? 5.17 : 1.035);
      const x = ride?.x ?? lane(z) - (road ? 0.44 : facing ? 0.024 : 0.285);
      const yaw = ride?.yaw ?? (road ? -0.12 : facing ? Math.PI + 0.553 : 0.543);
      car.park(x, z, yaw, height);
      shadow(x, z, yaw, car.wheelOffset);
      const steer = ride?.steer ?? 0;
      followSun(car.position, previousSteer !== steer || (dt > 0 && Math.abs(z + 82.4) < 14));
      previousSteer = steer;
      parked = ride ? -1 : shot;
    } else followSun(car.position, false);
    if (ride) scene.userData.sails.rotation.z -= dt * 0.42;
    else scene.userData.sails.rotation.z = 0;
    const bending = brushPlants(car, dt);
    car.updateSnow();
    snow.update(ride, dt);
    const wakes = updateWater(ride, dt);
    const focus = orbitCamera(camera, car, view, obstacles, dt);
    const flowing = updateCreek(camera, dt);
    car.reflect(renderer, dt);
    mirror.update();
    render(focus, 0, capture || !ride ? 1 : quality(-ride.z, dt, ride.speed));
    return sceneFps(activeSky, bending || weather.precipitating || wakes || flowing) || weather.clockFps;
  }
  const state = controls(el, compose, capture, obstacles);
  // Static compositions are only used by the offline image exporter.
  if (capture) {
    window.setDirt = car.setDirt;
    window.viewScene = (shot = 0, spin = 0, lift = 0, zoom = 1) =>
      compose({ shot, spin, lift, zoom, ride: null });
  }
  function resize() {
    const limit = capture ? 2880 : handheld ? 1024 : 1280;
    renderer.setPixelRatio(Math.min(devicePixelRatio, limit / Math.max(innerWidth, innerHeight)));
    renderer.setSize(innerWidth, innerHeight);
    dust.uniforms.scale.value = el.height / 890;
    compose(state);
  }
  resize();
  document.body.append(el);
  document.querySelector('#loading').remove();
  window.sceneReady = true;
  addEventListener('resize', resize);
}
init().catch((e) => {
  document.querySelector('#loading').textContent = '载入失败，请使用支持 WebGL 2 的浏览器';
  console.error(e);
});
