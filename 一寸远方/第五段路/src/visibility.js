// Small objects share an instanced draw, but each has its own position.
// Dissolve coverage at full scale instead of growing the model from zero.
// A fixed screen-space threshold keeps the depth buffer valid for the
// translucent sea and glass, without sorting hundreds of transparent meshes.
export function shoreFade(material, station, full, end) {
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-shore-' + full + '-' + end;
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    shader.uniforms.shoreStation = station;
    const main = /void\s+main\s*\(\s*\)\s*\{/;
    shader.vertexShader =
      'uniform float shoreStation; varying float coverage;\n' +
      shader.vertexShader.replace(
        main,
        `
      void main(){
        float siteZ=modelMatrix[3].z;
        #ifdef USE_INSTANCING
          siteZ+=instanceMatrix[3].z;
        #endif
        coverage=1.-smoothstep(${full.toFixed(1)},${end.toFixed(1)},abs(siteZ+shoreStation));
        if(coverage<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
      `,
      );
    shader.fragmentShader =
      'varying float coverage;\n' +
      shader.fragmentShader.replace(
        main,
        `
      void main(){
        if(coverage<1.){
          float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          if(noise>=coverage)discard;
        }
      `,
      );
  };
  return material;
}

// Cull an entire batch only when even its nearest instance has faded.
// Measure the actual extremities, including stones scattered across a seam.
export function batchRange(items, end) {
  const matrix = items.instanceMatrix.array;
  let from = Infinity,
    to = -Infinity;
  for (let i = 14; i < matrix.length; i += 16) {
    from = Math.min(from, -matrix[i]);
    to = Math.max(to, -matrix[i]);
  }
  return { items, from: from - end, to: to + end };
}
