// Keep static instances sharing the same geometry/material, but give each
// stretch its own bounds. Three can then reject it separately in the main,
// shadow and reflection views, with no per-frame instance buffer uploads.
export function patches(items, size, position = (item) => item) {
  const cells = new Map();
  for (const item of items) {
    const [x, , z] = position(item);
    const key = Math.floor(x / size) + ',' + Math.floor(z / size);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(item);
  }
  return cells.values();
}

// Instances are planted in world coordinates. Fade each at its own position,
// then cull the whole batch only once even its near edge is out of range.
// Allow for the trailing camera or a reverse view on the other side of the car.
export function viewRange(full, end) {
  function apply(material) {
    const original = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => `range-${full}-${end}-${key}`;
    material.onBeforeCompile = function (shader, renderer) {
      original.call(this, shader, renderer);
      const varying = 'varying float vCoverage;\n';
      shader.vertexShader =
        varying +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
        #include <project_vertex>
        float gap=abs(instanceMatrix[3].z-cameraPosition.z);
        vCoverage=1.-smoothstep(${full.toFixed(1)},${end.toFixed(1)},gap);
        if(vCoverage==0.) gl_Position=vec4(2.,2.,2.,1.);
        `,
        );
      // Stable screen-door coverage keeps opaque depth, alpha masks and fog.
      shader.fragmentShader =
        varying +
        shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          `
        #include <clipping_planes_fragment>
        if(vCoverage<1. && fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))>=vCoverage) discard;
        `,
        );
    };
    return material;
  }
  return { apply, reach: (halfSpan) => end + halfSpan + 10 };
}
