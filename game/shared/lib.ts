import { rememberBatch } from '../model-library/parts.ts';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const vec = (...n: number[]) => new T.Vector3(...n),
  col = (c: T.ColorRepresentation) => new T.Color(c),
  TAU = Math.PI * 2,
  PI = Math.PI;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export function smooth(a: number, b: number, v: number) {
  v = clamp((v - a) / (b - a));
  return v * v * (3 - 2 * v);
}
let state = 1377;
// Resume a saved layout at the same point even if the preceding foliage changes.
export function setSeed(seed: number) {
  state = seed;
}
export const rand = (lo = 0, hi = 1) =>
  lo + (hi - lo) * ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296);
export const pick = <A>(a: readonly A[]) => a[Math.floor(rand(0, a.length))];
export const mat = (color: T.ColorRepresentation, roughness = 0.7, metalness = 0, props: T.MeshStandardMaterialParameters = {}) =>
  new T.MeshStandardMaterial({ color, roughness, metalness, ...props });
export function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const obj = new T.Group();
  parent.add(obj);
  obj.position.set(x, y, z);
  return obj;
}
export function mesh(parent, g, m, x = 0, y = 0, z = 0, shadow = true) {
  const item = new T.Mesh(g, m);
  item.position.set(x, y, z);
  item.castShadow = shadow;
  item.receiveShadow = true;
  parent.add(item);
  return item;
}
export function box(p, m, x, y, z, w, h, d, r = 0) {
  const g = r ? new RoundedBoxGeometry(w, h, d, 3, r) : new T.BoxGeometry(w, h, d);
  return mesh(p, g, m, x, y, z);
}
export function ball(parent, m, x, y, z, w, h = w, d = w, n = 20) {
  const a = mesh(parent, new T.SphereGeometry(1, n, Math.floor(n * 0.7)), m, x, y, z);
  a.scale.set(w, h, d);
  return a;
}
export function cyl(parent, m, x, y, z, r, h, top = r, n = 24) {
  return mesh(parent, new T.CylinderGeometry(top, r, h, n), m, x, y, z);
}
export function ring(parent, m, x, y, z, r, wire, n = 36) {
  return mesh(parent, new T.TorusGeometry(r, wire, 10, n), m, x, y, z);
}
export function rod(p, m, a, b, r, top = r, n = 10) {
  const v = vec(...a),
    u = vec(...b),
    mid = v.clone().lerp(u, 0.5);
  const o = cyl(p, m, ...mid.toArray(), r, v.distanceTo(u), top, n);
  o.quaternion.setFromUnitVectors(vec(0, 1, 0), u.sub(v).normalize());
  return o;
}
export function tube(p, m, points, r, n = 20, sides = 8) {
  const v = points.map((a) => vec(...a));
  return mesh(p, new T.TubeGeometry(new T.CatmullRomCurve3(v), n, r, sides), m);
}
export function geometry(points, faces, colors?, uvs?) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setIndex(faces);
  if (colors?.length) g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  if (uvs?.length) g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}
export function canvasMap(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// Collapse rigid details sharing a finish to a single draw per material.
export function batch(root) {
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert(),
    buckets = new Map();
  rememberBatch(root);
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.material.transparent || o.geometry.attributes.color) return;
    let a = buckets.get(o.material);
    if (!a) {
      a = [];
      buckets.set(o.material, a);
    }
    a.push(o);
  });
  for (const [m, items] of buckets) {
    if (items.length < 2) continue;
    const parts = items.map((o) => {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      if (!g.attributes.uv)
        g.setAttribute(
          'uv',
          new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2),
        );
      o.removeFromParent();
      return g;
    });
    mesh(root, mergeGeometries(parts), m);
  }
}
const contact = canvasMap(128, 128, (c) => {
  let g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'white');
  g.addColorStop(0.4, '#ffffffab');
  g.addColorStop(1, '#fff0');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
});
export function shade(p, x, y, z, w, d, opacity = 0.72) {
  const m = new T.MeshBasicMaterial({
    color: 0x170e08,
    map: contact,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const o = mesh(p, new T.PlaneGeometry(w, d), m, x, y, z, false);
  o.rotation.x = -Math.PI / 2;
  return o;
}

export function readDisplacement(maps) {
  const im = maps.brown_mud_02_disp.image,
    c = document.createElement('canvas');
  c.width = im.width;
  c.height = im.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(im, 0, 0);
  const { data } = ctx.getImageData(0, 0, c.width, c.height);
  return (u, v) =>
    data[
      (Math.floor((u - Math.floor(u)) * c.width) + Math.floor((Math.ceil(v) - v) * c.height) * c.width) * 4
    ] /
      255 -
    0.5;
}
