import { surface } from './accumulation.ts';
import * as T from 'three';
import { clamp, smooth } from './lib.ts';
import { mirrorView } from './mirror.ts';

// Reuse the windows' environment map for the trees and sky. Only the car
// needs a second viewpoint, and only where it can reflect in standing water.
export function puddleMirror(scene, renderer, camera, car, handheld, travelers: T.Group[] = []) {
  camera.layers.enable(3);
  const eye = new T.PerspectiveCamera();
  eye.layers.set(4);
  scene.traverse((o) => {
    if (o.isLight) o.layers.enable(4);
  });
  for (const body of [car, ...travelers]) {
    body?.traverse((o) => {
      if (o.isMesh && !o.material.transparent) o.layers.enable(4);
    });
  }

  const target = new T.WebGLRenderTarget(1, 1);
  const uniforms = {
    localScene: car.surroundings,
    carImage: { value: target.texture },
    carProjector: { value: new T.Matrix4() },
    carAmount: { value: 0 },
  };
  const pools = [];
  function register(locations, lane, level) {
    for (const [z, offset, w, h] of locations) pools.push({ x: lane(z) + offset, z, w, h, level });
  }

  let lastLight = -1,
    lastPack = -1;
  const previous = new T.Matrix4(),
    lens = new T.Matrix4(),
    body = new T.Matrix4();
  const frustum = new T.Frustum(),
    matrix = new T.Matrix4(),
    sphere = new T.Sphere();
  function update(changed = false) {
    const subject = travelers.find((t) => t.visible) ?? car;
    const { x, z } = subject.position;
    // The reflected silhouette stretches from the wheels towards the eye.
    // Skip the car pass for pools ahead of both the car and its reflection.
    const dx = camera.position.x - x,
      dz = camera.position.z - z;
    const span = Math.hypot(dx, dz);
    const fraction = Math.min(
      1.6 / Math.max(0.001, span),
      0.84 / (1.68 + Math.abs(camera.position.y - subject.position.y)),
    );
    const reach = fraction * span;
    const u = x + dx * fraction,
      v = z + dz * fraction;
    let nearest,
      distance = 1.75 + reach;
    frustum.setFromProjectionMatrix(
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    for (const p of pools) {
      const along = Math.max(0, Math.abs(v - p.z) - p.h);
      if (along > distance) continue;
      const gap = Math.hypot(along, Math.max(0, Math.abs(u - p.x) - p.w));
      if (gap >= distance) continue;
      sphere.center.set(p.x, p.level(p.z), p.z);
      sphere.radius = Math.hypot(p.w, p.h);
      if (!frustum.intersectsSphere(sphere)) continue;
      nearest = p;
      distance = gap;
    }
    uniforms.carAmount.value = 1 - smooth(1 + reach, 1.75 + reach, distance);
    if (!nearest) return;
    subject.updateMatrix();
    if (
      !changed && lastPack === Math.floor(surface.value.x * 15) &&
      lastLight === scene.userData.lightVersion &&
      previous.equals(camera.matrixWorld) &&
      lens.equals(camera.projectionMatrix) &&
      body.equals(subject.matrix)
    )
      return;
    const { level, h } = nearest;
    const at = clamp(z, nearest.z - h, nearest.z + h);
    const slope = (level(at + 0.45) - level(at - 0.45)) / 0.9;
    const intercept = level(at) - at * slope;
    if (camera.position.y < intercept + slope * camera.position.z + 0.015) {
      uniforms.carAmount.value = 0;
      return;
    }
    lastPack = Math.floor(surface.value.x * 15);
    lastLight = scene.userData.lightVersion;
    previous.copy(camera.matrixWorld);
    lens.copy(camera.projectionMatrix);
    body.copy(subject.matrix);
    mirrorView(eye, camera, intercept, uniforms.carProjector.value, slope);
    const size = handheld ? 288 : 448;
    target.setSize(
      Math.round(size * Math.min(1, camera.aspect)),
      Math.round(size / Math.max(1, camera.aspect)),
    );
    const last = renderer.getRenderTarget(),
      background = scene.background;
    const pending = renderer.shadowMap.needsUpdate,
      alpha = renderer.getClearAlpha();
    try {
      scene.background = null;
      renderer.setClearAlpha(0);
      renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, eye);
    } finally {
      renderer.setRenderTarget(last);
      renderer.shadowMap.needsUpdate = pending;
      renderer.setClearAlpha(alpha);
      scene.background = background;
    }
  }
  return { register, update, uniforms };
}
