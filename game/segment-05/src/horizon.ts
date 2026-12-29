import * as T from 'three';
import { mirrorView } from '../../shared/mirror.ts';

// Mirror only the silhouettes on the horizon. No glass, wet sand, car or
// portal is rendered into this texture; the foreground has its own reflection.
export function horizon(root, renderer, camera) {
  const scene = root.parent;
  const layer = 6;
  scene.traverse((o) => {
    if (o.isLight || o.name === '远海岛屿') o.layers.enable(layer);
  });
  root.getObjectByName('潮汐灯塔').traverse((o) => o.layers.enable(layer));
  const eye = new T.PerspectiveCamera();
  eye.layers.set(layer);
  const map = new T.WebGLRenderTarget(480, 480);
  const projection = new T.Matrix4();
  const uniforms = { distantScene: { value: map.texture }, islandProjection: { value: projection } };
  const last = new T.Matrix4(),
    lens = new T.Matrix4();
  let previous;
  function reflect() {
    if (camera.position.y < 0.02) return;
    if (
      previous === scene.userData.lightVersion &&
      last.equals(camera.matrixWorld) &&
      lens.equals(camera.projectionMatrix)
    )
      return;
    previous = scene.userData.lightVersion;
    last.copy(camera.matrixWorld);
    lens.copy(camera.projectionMatrix);
    mirrorView(eye, camera, 0, projection);
    const active = renderer.getRenderTarget(),
      bg = scene.background,
      alpha = renderer.getClearAlpha(),
      shadow = renderer.shadowMap.needsUpdate;
    try {
      scene.background = null;
      renderer.setClearAlpha(0);
      renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(map);
      renderer.render(scene, eye);
    } finally {
      scene.background = bg;
      renderer.setClearAlpha(alpha);
      renderer.shadowMap.needsUpdate = shadow;
      renderer.setRenderTarget(active);
    }
  }
  return { uniforms, reflect };
}
