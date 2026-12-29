import * as T from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

export async function runtime(title: string) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(31, innerWidth / innerHeight, 0.125, 1720);
  const renderer = new T.WebGLRenderer({
    antialias: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  const el = renderer.domElement;
  const capture = location.search.includes('capture');
  const handheld = matchMedia('(pointer:coarse)').matches;
  el.setAttribute('aria-label', title + '。按 W、A、S、D 或方向键驾驶，空格刹车，拖动查看风景。');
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
  scene.background = new T.Color(0xcde2f2);

  function mount(draw: () => void) {
    function resize() {
      const limit = capture ? 2880 : handheld ? 1024 : 1280;
      renderer.setPixelRatio(Math.min(devicePixelRatio, limit / Math.max(innerWidth, innerHeight)));
      renderer.setSize(innerWidth, innerHeight);
      draw();
    }
    resize();
    document.body.append(el);
    document.querySelector('#loading').remove();
    window.sceneReady = true;
    addEventListener('resize', resize);
  }
  return { scene, camera, renderer, el, capture, handheld, maps, mount };
}

export function loadFailed(error: unknown) {
  document.querySelector('#loading').textContent = '载入失败，请使用支持 WebGL 2 的浏览器';
  console.error(error);
}
