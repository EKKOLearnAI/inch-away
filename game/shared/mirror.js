import * as T from 'three';

// Mirror the eye, then use the water plane as an oblique near plane. This
// excludes the submerged banks even when the reflected camera is underground.
export function mirrorView(mirror, camera, level, projector, slope = 0) {
  // Plane equation y = level + slope * z. Road puddles follow the local grade.
  const plane = new T.Plane(new T.Vector3(0, 1, -slope), -level).normalize();
  mirror.position.copy(camera.position).addScaledVector(plane.normal, -2 * plane.distanceToPoint(camera.position));
  const direction = camera.getWorldDirection(new T.Vector3());
  direction.reflect(plane.normal);
  mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
  mirror.up.reflect(plane.normal);
  mirror.lookAt(direction.add(mirror.position));
  mirror.updateMatrixWorld();
  mirror.projectionMatrix.copy(camera.projectionMatrix);
  const e = mirror.projectionMatrix.elements;
  e[0] *= 0.91;
  e[5] *= 0.91;
  plane.applyMatrix4(mirror.matrixWorldInverse);
  const near = new T.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  const farCorner = new T.Vector4(Math.sign(near.x), Math.sign(near.y), 1, 1).applyMatrix4(
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert(),
  );
  near.multiplyScalar(2 / near.dot(farCorner));
  e[2] = near.x;
  e[6] = near.y;
  e[10] = near.z + 1;
  e[14] = near.w;
  mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
  projector.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
}
