import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// Only the typed arrays and source images are shared with the game. No driving
// shader hooks, reflection cameras, distance masks or weather in the studio.
function sample(parts) {
  const group = new T.Group();
  const textures = new Map();
  const geometries = new Map();
  const materials = new Map();
  const texture = (map) => {
    if (!map || map.isRenderTargetTexture) return null;
    if (!textures.has(map)) textures.set(map, map.clone());
    return textures.get(map);
  };
  for (const { geometry: source, material: finish, matrix, color } of parts) {
    if (!geometries.has(source)) {
      const g = new T.BufferGeometry();
      for (const key of [
        'position',
        'normal',
        'color',
        'uv',
        'moss',
        'wood',
        'mossCover',
        'fibre',
        'rootGrowth',
      ]) {
        if (source.attributes[key]) g.setAttribute(key, source.attributes[key]);
      }
      g.setIndex(source.index);
      g.setDrawRange(source.drawRange.start, source.drawRange.count);
      if (!g.attributes.normal) g.computeVertexNormals();
      geometries.set(source, g);
    }
    const geometry = geometries.get(source);
    const id = color || finish;
    if (!materials.has(id)) {
      const glass = finish.name === 'Vehicle glazing';
      const tint =
        finish.color?.clone() ??
        new T.Color(glass ? 0x344957 : geometry.attributes.color ? 0xffffff : 0x539eb7);
      if (color) tint.multiply(color);
      const textured = geometry.attributes.uv;
      const material = new T.MeshStandardMaterial({
        color: tint,
        transparent: glass && finish.transparent,
        opacity: glass && finish.transparent ? 0.28 : 1,
        side: T.DoubleSide,
        vertexColors: Boolean(geometry.attributes.color),
        map: textured ? texture(finish.map) : null,
        normalMap: textured ? texture(finish.normalMap) : null,
        normalScale: finish.normalScale?.clone() ?? new T.Vector2(1, 1),
        alphaTest: finish.alphaTest || 0,
        roughness: finish.roughness ?? (glass ? 0.1 : 0.68),
        metalness: finish.metalness ?? (glass ? 0.45 : 0),
        envMapIntensity: finish.metalness > 0.6 ? 0.75 : 0.32,
        emissive: finish.emissive ?? 0,
        emissiveIntensity: Math.min(1, finish.emissiveIntensity ?? 0),
      });
      finish.userData.previewSurface?.(material, texture);
      materials.set(id, { material, tint, roughness: material.roughness, metalness: material.metalness });
    }
    const mesh = new T.Mesh(geometry, materials.get(id).material);
    mesh.applyMatrix4(matrix);
    mesh.userData.finish = mesh.material;
    group.add(mesh);
  }
  // For indexed water patches and terrain skirts, unused grid vertices can
  // lie far outside the rendered triangles. Frame only the drawn surface.
  const bounds = new T.Box3();
  const point = new T.Vector3();
  for (const child of group.children as T.Mesh[]) {
    child.updateMatrix();
    const { attributes, index, drawRange } = child.geometry;
    const end = Math.min(index?.count ?? attributes.position.count, drawRange.start + drawRange.count);
    for (let i = drawRange.start; i < end; i++) {
      point.fromBufferAttribute(attributes.position, index ? index.getX(i) : i);
      bounds.expandByPoint(point.applyMatrix4(child.matrix));
    }
  }
  const center = bounds.getCenter(new T.Vector3());
  const size = bounds.getSize(new T.Vector3());
  const radius = Math.max(1e-5, size.length() / 2);
  for (const child of group.children) child.position.sub(center);
  group.scale.setScalar(1 / radius);
  return {
    group,
    materials,
    radius,
    size,
    direction: parts.find((p) => p.geometry.userData.previewDirection)?.geometry.userData.previewDirection,
    dispose() {
      for (const g of geometries.values()) g.dispose();
      for (const { material } of materials.values()) material.dispose();
      for (const map of textures.values()) map.dispose();
    },
  };
}

export type Thumbnail = HTMLCanvasElement & {
  model: { name: string; segment: string; versions: { parts?: unknown[]; generate?: () => unknown[] }[] };
};
export function studio(canvas, environment) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.84;
  const scene = new T.Scene();
  scene.environment = environment.clone();
  const key = new T.DirectionalLight(0xfff0d4, 2.35);
  key.position.set(4, 6, 4);
  const rim = new T.DirectionalLight(0xd0edff, 2.25);
  rim.position.set(-3, 2, -5);
  scene.add(key, rim, new T.HemisphereLight(0xf1f6ff, 0xe3ceac, 1.1));
  const clay = new T.MeshStandardMaterial({ color: 0xeae4d8, side: T.DoubleSide, roughness: 0.78 });
  const wire = new T.MeshBasicMaterial({ color: 0x19535a, wireframe: true, side: T.DoubleSide });
  const camera = new T.PerspectiveCamera(32, 1, 0.005, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.minDistance = 0.12;
  controls.maxDistance = 45;
  controls.zoomToCursor = true;
  const smallCamera = camera.clone();
  let current,
    frame,
    rotation,
    last = 0;
  const thumbQueue = new Set<Thumbnail>();
  function fit(model, eye, aspect, car) {
    const size = model.size.clone().divideScalar(model.radius);
    const flat = size.y < Math.max(size.x, size.z) * 0.28;
    const dir = model.direction
      ? new T.Vector3(...model.direction).normalize()
      : new T.Vector3(car ? 0.84 : 0.57, flat ? 1.28 : 0.42, car ? -1 : 1).normalize();
    eye.aspect = aspect;
    eye.updateProjectionMatrix();
    eye.position.copy(dir);
    eye.lookAt(0, 0, 0);
    const inverse = eye.quaternion.clone().invert();
    const half = Math.tan((eye.fov * Math.PI) / 360);
    let distance = 0;
    for (const x of [-0.5, 0.5])
      for (const y of [-0.5, 0.5])
        for (const z of [-0.5, 0.5]) {
          const p = new T.Vector3(x, y, z).multiply(size).applyQuaternion(inverse);
          distance = Math.max(distance, p.z + Math.max(Math.abs(p.x) / aspect, Math.abs(p.y)) / half);
        }
    eye.position.multiplyScalar(distance * 1.13);
  }
  // One on-demand GL context paints both the main canvas and visible thumbnails.
  function paint(model, eye, output) {
    const { width, height } = output;
    const surface = renderer.domElement;
    if (surface.width < width || surface.height < height)
      renderer.setSize(Math.max(surface.width, width), Math.max(surface.height, height), false);
    renderer.setViewport(0, 0, width, height);
    renderer.setScissor(0, 0, width, height);
    renderer.setScissorTest(true);
    scene.add(model.group);
    renderer.render(scene, eye);
    scene.remove(model.group);
    const ctx = output.getContext('2d');
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(surface, 0, surface.height - height, width, height, 0, 0, width, height);
  }
  function request() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  let dirty = true;
  function invalidate() {
    dirty = true;
    request();
  }
  function draw(time) {
    frame = 0;
    if (document.hidden) return;
    if (current && rotation) {
      current.group.rotation.y += Math.min(50, time - last) * 0.00048;
      last = time;
      dirty = true;
      request();
    }
    if (current && dirty) {
      paint(current, camera, canvas);
      dirty = false;
    }
    for (const el of thumbQueue) {
      thumbQueue.delete(el);
      if (!el.isConnected || el.dataset.ready) continue;
      const { parts, generate } = el.model.versions[0];
      const model = sample(parts ?? generate());
      fit(
        model,
        smallCamera,
        el.width / el.height,
        el.model.segment === '00' && el.model.name === '黄色甲壳虫',
      );
      paint(model, smallCamera, el);
      model.dispose();
      el.dataset.ready = '1';
      break;
    }
    if (thumbQueue.size) request();
  }
  const observer = new IntersectionObserver((items) => {
    for (const { target, isIntersecting } of items) {
      const canvas = target as Thumbnail;
      if (isIntersecting && !canvas.dataset.ready) thumbQueue.add(canvas);
      else thumbQueue.delete(canvas);
    }
    if (thumbQueue.size) request();
  });
  const resize = new ResizeObserver(() => {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    const scale = Math.min(2, devicePixelRatio, 1536 / Math.max(canvas.clientWidth, canvas.clientHeight));
    canvas.width = Math.round(canvas.clientWidth * scale);
    canvas.height = Math.round(canvas.clientHeight * scale);
    reset();
  });
  resize.observe(canvas);
  controls.addEventListener('change', invalidate);
  document.addEventListener('visibilitychange', invalidate);
  function reset() {
    if (!current) return;
    current.group.rotation.y = 0;
    controls.target.set(0, 0, 0);
    fit(current, camera, canvas.width / canvas.height, current.car);
    controls.update();
    invalidate();
  }
  return {
    thumbnails(items) {
      observer.disconnect();
      thumbQueue.clear();
      for (const item of items) if (!item.dataset.ready) observer.observe(item);
    },
    select(parts, car) {
      current?.dispose();
      current = sample(parts);
      current.car = car;
      reset();
    },
    adjust(values, mode) {
      if (!current) return;
      const { group, materials, radius } = current;
      group.scale.set(values.x, values.y, values.z).multiplyScalar(0.01 / radius);
      for (const child of group.children as T.Mesh[]) {
        child.material = mode === 'clay' ? clay : mode === 'wire' ? wire : child.userData.finish;
      }
      for (const { material, tint, roughness, metalness } of materials.values()) {
        material.color
          .set(values.tint)
          .multiply(tint)
          .multiplyScalar(values.light / 100);
        material.roughness = T.MathUtils.clamp(roughness + values.roughness / 100, 0, 1);
        material.metalness = T.MathUtils.clamp(metalness + values.metalness / 100, 0, 1);
      }
      invalidate();
    },
    spin(on) {
      rotation = on;
      invalidate();
    },
    reset,
    dispose() {
      resize.disconnect();
      observer.disconnect();
      document.removeEventListener('visibilitychange', invalidate);
      controls.dispose();
      cancelAnimationFrame(frame);
      current?.dispose();
      clay.dispose();
      wire.dispose();
      scene.environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
