import { DoubleSide } from 'three';
import { skyUniforms } from './sky.ts';

// World-space breakup keeps the wet patches and the snow line still during an orbit.
export const weatherNoise = `
float dropHash(vec2 p) {
  vec3 q=fract(p.xyx*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float patchNoise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(dropHash(i),dropHash(i+vec2(1.,0.)),f.x),
             mix(dropHash(i+vec2(0.,1.)),dropHash(i+1.),f.x),f.y);
}
`;

const coated = new WeakSet();

// Apply on the actual surface, before lighting, so the same material appears
// in reflections. Double-sided tiles and folded leaves may have reversed winding.
export function outdoorMaterial(material, kind = 'wood') {
  if (coated.has(material) || !material.isMeshStandardMaterial || material.emissive.getHex()) return;
  coated.add(material);
  const original = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  const leaves = kind === 'leaf';
  const tiled = kind === 'tile';
  const both = material.side === DoubleSide || tiled;
  material.customProgramCacheKey = () => `outdoor-${kind}-${both}-${key}`;
  material.onBeforeCompile = function (s, renderer) {
    original.call(this, s, renderer);
    const varying = 'varying vec4 vOutside;\n';
    s.uniforms.packDepth = skyUniforms.packDepth;
    s.uniforms.rain = skyUniforms.rain;
    s.vertexShader =
      varying +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `
      #include <project_vertex>
      vec4 surfacePosition=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        surfacePosition=instanceMatrix*surfacePosition;
      #endif
      float slope=dot(normalize(transformedNormal),viewMatrix[1].xyz);
      vOutside=vec4((modelMatrix*surfacePosition).xyz,
        ${both ? 'abs(slope)' : 'max(slope,0.)'});
      `,
      );
    s.fragmentShader =
      varying +
      'uniform vec4 packDepth; uniform float rain;\n' +
      weatherNoise +
      s.fragmentShader
        .replace(
          '#include <alphatest_fragment>',
          `
      #include <alphatest_fragment>
      float up=clamp(vOutside.w,0.,1.);
      float powder=0.;
      float dampness=max(rain,packDepth.w);
      if(packDepth.z>0. && up>.06) {
        vec2 p=vOutside.xz+vOutside.y*vec2(.37,-.45);
        float grain=.68*patchNoise(p*2.7)+.32*patchNoise(p*11.);
        float snowLoad=min(1.,packDepth.z*2.15);
        float catchment=${tiled ? '.32+.48*up' : leaves ? '.455*up' : '.69*up'};
        powder=smoothstep(.84,1.10,catchment+.61*snowLoad+.61*(grain-.5))
          *smoothstep(.08,.47,up)*smoothstep(0.,.14,snowLoad);
        vec3 ice=vec3(.58,.72,.89)*(.61+.28*grain+.14*up);
        ${leaves ? 'ice*=.58+.34*smoothstep(.007,.175,diffuseColor.g);' : ''}
        ${tiled ? 'ice*=.76+.24*smoothstep(.015,.47,diffuseColor.r);' : ''}
        diffuseColor.rgb=mix(diffuseColor.rgb,ice,powder);
      }
      diffuseColor.rgb*=1.-dampness*(1.-powder)*(.09+.22*up);
      ${leaves ? 'diffuseColor.rgb*=mix(vec3(1.),vec3(.53,1.10,1.57),dampness*(1.-powder));' : ''}
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor*(1.-.48*dampness*up),.94,powder);
      `,
        );
  };
}

export function outdoorSurfaces(root, tiles?) {
  root.traverse(({ material }) => {
    if (material) outdoorMaterial(material, material === tiles ? 'tile' : 'wood');
  });
}
