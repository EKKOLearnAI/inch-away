import * as T from 'three';
import { skyUniforms as sky } from './sky.ts';

// Altitude-aware directional sunlight & shadow frustum following the Beetle from forest floor to mountain ridge.
export function sunlight(scene: T.Scene, renderer: T.WebGLRenderer, capture: boolean, handheld: boolean) {
  const sun = new T.DirectionalLight(0xffda94, 4.77);
  const offset = new T.Vector3(-0.94, 8.08, -11).multiplyScalar(3.6);
  const right = new T.Vector3().crossVectors(sun.up, offset).normalize();
  const up = new T.Vector3().crossVectors(offset, right).normalize();
  const half = 17.5;
  const resolution = Math.min(capture ? 4096 : handheld ? 1536 : 2048, renderer.capabilities.maxTextureSize);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(resolution);
  Object.assign(sun.shadow.camera, {
    near: 0.25,
    far: 96,
    left: -half,
    right: half,
    top: half,
    bottom: -half,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.000063;
  sun.shadow.normalBias = 0.014;

  const hemi = new T.HemisphereLight(0xfff4df, 0xffbb87, 0.97);
  scene.add(sun, sun.target, hemi);

  const forestSunCol = new T.Color(0xffda94);
  const alpineSunCol = new T.Color(0xfff1d2);
  const forestSkyCol = new T.Color(0xfff4df);
  const alpineSkyCol = new T.Color(0xd7ecff);
  const forestGroundCol = new T.Color(0xffbb87);
  const alpineGroundCol = new T.Color(0x8c8762);

  const sunset = new T.Color(0xff984e),
    twilight = new T.Color(0xd4ccff);
  const overcast = new T.Color(0xdce7fa),
    ground = new T.Color(0x9197a0);
  const nightSky = new T.Color(0x94bafa), nightGround = new T.Color(0x535b88);
  const direction = new T.Vector3();
  const step = (2 * half) / resolution;
  const target = sun.target.position;
  const previous = new T.Vector3(Infinity, Infinity, Infinity);
  let shadowAge = 0;
  return (position: T.Vector3, movingParts: boolean, reuseDt = 0) => {
    const open = sky.skyOpen.value;
    const { x: gray, z: dusk } = sky.atmosphere.value;
    const storm = sky.storm.value;
    sun.color.copy(forestSunCol).lerp(alpineSunCol, open);
    sun.intensity = T.MathUtils.lerp(4.77, 4.35, open);
    hemi.color.copy(forestSkyCol).lerp(alpineSkyCol, open);
    hemi.groundColor.copy(forestGroundCol).lerp(alpineGroundCol, open);
    hemi.intensity = T.MathUtils.lerp(0.97, 1.18, open);

    sun.color.lerp(sunset, dusk).lerp(overcast, gray);
    sun.intensity *= (1 - gray * 0.947) * (1 - 0.23 * dusk) * sky.directSun.value;
    hemi.color.lerp(twilight, dusk).lerp(overcast, gray);
    hemi.groundColor.lerp(ground, gray);
    hemi.intensity *= (1 + gray * 1.02 - 0.25 * dusk) * (1 - storm * 0.38);
    hemi.color.lerp(nightSky, sky.night.value);
    hemi.groundColor.lerp(nightGround, sky.night.value);
    hemi.intensity = T.MathUtils.lerp(hemi.intensity, 0.56 - gray * 0.18, sky.night.value);
    // A fraction of a shadow texel at road height. Let static scenes keep
    // their shadow map between ticks without quantizing the visible sun.
    const changed = direction.distanceToSquared(sky.solarDir.value) > 1e-8;
    // In dense shade, reuse a map for at most one 60 Hz frame. Keep its
    // projection fixed and redraw immediately on a turn, a cut or a sun change.
    shadowAge += reuseDt;
    if (!movingParts && !changed) {
      if (previous.equals(position)) return;
      if (reuseDt && shadowAge < 0.031 && previous.distanceToSquared(position) < 0.0121) return;
    }
    shadowAge = 0;
    if (changed) {
      direction.copy(sky.solarDir.value);
      offset.copy(direction).multiplyScalar(49);
      right.crossVectors(sun.up, offset).normalize();
      if (Math.abs(direction.y) > 0.99999999) right.set(1, 0, 0);
      up.crossVectors(offset, right).normalize();
    }
    previous.copy(position);
    target.copy(position);
    for (const axis of [right, up]) {
      const d = target.dot(axis);
      target.addScaledVector(axis, Math.round(d / step) * step - d);
    }
    sun.position.copy(target).add(offset);
    if (sun.intensity > 0 || !sun.shadow.map) renderer.shadowMap.needsUpdate = true;
  };
}

const shadowFunctions = T.ShaderChunk.shadowmap_pars_fragment.replace(
  'return shadow;',
  `vec2 edge = abs(shadowCoord.xy - .5);
   return mix(shadow, 1., smoothstep(.35, .495, max(edge.x, edge.y)));`,
);
// On sub-pixel triangles MSAA may extrapolate vertex colour far outside the
// flower or blade. Sample at a covered point before lighting and the HDR resolve.
const centroidColor = (stage) =>
  T.ShaderChunk['color_pars_' + stage].replaceAll('varying ', 'centroid varying ');

export function softenShadowBoundary(scene) {
  const materials = new Set<T.Material>();
  scene.traverse(({ material }) => {
    if (material?.isMeshStandardMaterial || (material?.isMeshBasicMaterial && material.vertexColors))
      materials.add(material);
  });
  for (const m of materials) {
    const original = m.onBeforeCompile;
    const key = m.customProgramCacheKey();
    m.customProgramCacheKey = () => 'alpine-' + key;
    m.onBeforeCompile = function (shader, renderer) {
      original.call(this, shader, renderer);
      if (this.vertexColors) {
        shader.vertexShader = shader.vertexShader.replace(
          '#include <color_pars_vertex>',
          centroidColor('vertex'),
        );
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_pars_fragment>',
          centroidColor('fragment'),
        );
      }
      if (this instanceof T.MeshBasicMaterial) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          '#include <color_fragment>\ndiffuseColor.rgb = clamp(diffuseColor.rgb, 0., 1.5);',
        );
        return;
      }
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <shadowmap_pars_fragment>',
        shadowFunctions,
      );
    };
  }
}
