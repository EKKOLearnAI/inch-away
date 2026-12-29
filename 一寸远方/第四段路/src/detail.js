import * as T from 'three';

// Only screen-space undergrowth uses this filter. Tree and arch shadows
// and reflected scenery must survive when the camera pans away from them.
export function fieldOfView() {
  const frustum = new T.Frustum(),
    clip = new T.Matrix4();
  return (camera) => {
    frustum.setFromProjectionMatrix(
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    return frustum;
  };
}

// Pack visible instances in their original order. Keep immutable matrices
// for the return drive, and upload only when membership has changed.
export function understoryBatch(mesh, limit, host = mesh) {
  const matrix = host.instanceMatrix.array.slice();
  const color = host.instanceColor.array.slice();
  const order = Int32Array.from({ length: mesh.count }, (_, i) => i);
  const local = new T.Matrix4();
  const geom = mesh.geometry;
  if (!geom.boundingSphere) geom.computeBoundingSphere();
  const bounds = Array.from(order, (i) => {
    local.fromArray(matrix, 16 * i);
    const ball = geom.boundingSphere.clone().applyMatrix4(local);
    ball.radius += 0.075;
    return ball;
  });
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.instanceColor.setUsage(T.DynamicDrawUsage);
  return (frustum, eye) => {
    let count = 0,
      dirty = false;
    for (let i = 0; i < order.length; i++) {
      const b = bounds[i];
      if (b.center.distanceToSquared(eye) > (limit + b.radius) ** 2 || !frustum.intersectsSphere(b)) continue;
      if (order[count] !== i) {
        order[count] = i;
        mesh.instanceMatrix.array.set(matrix.subarray(i * 16, i * 16 + 16), count * 16);
        mesh.instanceColor.array.set(color.subarray(i * 3, i * 3 + 3), count * 3);
        dirty = true;
      }
      count++;
    }
    if (dirty) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
    mesh.count = count;
    mesh.visible = count > 0;
  };
}

// Opaque, depth-writing coverage. A stable threshold per pixel avoids
// transparent sorting errors where many leaves overlap. Both ends of the
// band are continuous and the CPU never discards a still visible blade.
export function soften(material, near, far, close = false) {
  const previous = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-grove-' + [near, far, close].join('-');
  material.onBeforeCompile = function (s, r) {
    previous.call(this, s, r);
    s.fragmentShader = s.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `
      #include <clipping_planes_fragment>
      float dist=length(vViewPosition);
      float retain=1.-smoothstep(${near.toFixed(2)},${far.toFixed(2)},dist);
      ${close ? 'retain*=smoothstep(.42,1.64,dist);' : ''}
      if(retain<1. && retain<=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))))discard;
    `,
    );
  };
}

// Collapse the fine surface onto the lower resolution shell before
// replacing its index buffer. All instances use their own world position.
export function morph(material, position, start, end) {
  const previous = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-morph-' + start;
  material.onBeforeCompile = function (s, r) {
    previous.call(this, s, r);
    s.uniforms.trail = position;
    s.vertexShader =
      'attribute vec3 distant; uniform float trail;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float separation=abs(instanceMatrix[3].z+trail);
        transformed=mix(position,distant,smoothstep(${start.toFixed(2)},${end.toFixed(2)},separation));
      `,
      );
  };
}

// The shadow pass reads only the silhouette. Switch an index, never the
// shared position buffer. This keeps all groups of occluders stable as
// the camera moves, even when the colour pass shows finer surface detail.
export function shadowOutline(mesh, full, index) {
  if (!mesh || full.index === index) return;
  const original = full.index;
  mesh.onBeforeShadow = () => {
    if (mesh.geometry === full) full.setIndex(index);
  };
  mesh.onAfterShadow = () => {
    if (mesh.geometry === full) full.setIndex(original);
  };
}
