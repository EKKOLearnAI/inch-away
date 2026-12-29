// Shared by the welded sample trunk and the lower-resolution road mesh.
// Sample three axes at the buttress so bending a root cannot stretch its UVs.
export const barkProjection = `
  Q=rawP*.42;
  Q.xz+=.014*sin(Q.y*6.+Q.zx*4.)+.005*sin(Q.y*32.+Q.zx*21.);
  M=pow(abs(normalize(rawN)),vec3(4.));
  M/=max(.0001,M.x+M.y+M.z);
  vec3 barkRGB=texture2D(map,Q.zy).rgb*M.x+texture2D(map,Q.xz).rgb*M.y+texture2D(map,Q.xy).rgb*M.z;
  diffuseColor.rgb*=barkRGB*vec3(.96,.98,.99);
`;
export const barkRelief = `
  vec3 nx=texture2D(normalMap,Q.zy).xyz*2.-1.;
  vec3 ny=texture2D(normalMap,Q.xz).xyz*2.-1.;
  vec3 nz=texture2D(normalMap,Q.xy).xyz*2.-1.;
  vec3 relief=vec3(0.,nx.y,nx.x)*M.x+vec3(ny.x,0.,ny.y)*M.y+vec3(nz.x,nz.y,0.)*M.z;
  normal=normalize(normal+mat3(viewMatrix)*mat3(modelMatrix)*relief*(.79/max(1.e-6,length(modelMatrix[0].xyz))));
`;
export const birchPaper = `
  vec2 cut = vec2(rawP.x*.38 + rawP.z*.5,rawP.y*1.76);
  float scar = texture2D(map,cut.yx).r;
  vec3 grain = texture2D(map,vMapUv).rgb;
  vec3 paper = vec3(.66 + grain.r*1.4)*(1. - .71*smoothstep(.17,.29,scar));
  diffuseColor.rgb *= mix(grain*1.65,paper,smoothstep(-.06,.64,rawP.y+scar*.37));
`;

// The detailed specimens and the plant study share the same bark projection.
// The viewer rescales each model to fit, so relief is independent of its scale.
export function woodFinish(material, name) {
  if (name === 'paper') {
    material.customProgramCacheKey = () => 'birch-paper';
    material.normalScale.setScalar(0.42);
    material.onBeforeCompile = (s) => {
      s.vertexShader =
        'varying vec3 rawP;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n rawP = position;');
      s.fragmentShader =
        'varying vec3 rawP;\n' +
        s.fragmentShader.replace(
          '#include <map_fragment>',
          `
          ${birchPaper}
`,
        );
    };
  }
  if (name === 'bark') {
    material.customProgramCacheKey = () => 'trunk';
    material.onBeforeCompile = (s) => {
      // Object-space projection avoids stretching the bark around welded root junctions.
      const vary = 'varying vec3 rawP; varying vec3 rawN; varying float cover;\n';
      s.vertexShader =
        'attribute float mossCover;\n' +
        vary +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nrawP=position;rawN=normal;cover=mossCover;',
        );
      s.fragmentShader =
        vary +
        `
          float mhash(vec3 p){
            p=fract(p*.1031); p+=dot(p,p.zyx+33.33); return fract((p.x+p.y)*p.z);
          }
          float fuzz(vec3 p){
            vec3 i=floor(p),f=fract(p);
            f=f*f*(3.-2.*f);
            return mix(mix(mix(mhash(i),mhash(i+vec3(1,0,0)),f.x),mix(mhash(i+vec3(0,1,0)),mhash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(mhash(i+vec3(0,0,1)),mhash(i+vec3(1,0,1)),f.x),mix(mhash(i+vec3(0,1,1)),mhash(i+vec3(1,1,1)),f.x),f.y),f.z);
          }
        ` +
        s.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
          vec3 Q,M;
          ${barkProjection}
`,
          )
          .replace(
            '#include <normal_fragment_maps>',
            `
          ${barkRelief}
`,
          )
          .replace(
            '#include <color_fragment>',
            `
          #include <color_fragment>
          if(cover>.12){
            float bud=fuzz(rawP*86.);
            float pile=fuzz(rawP*330.);
            float clump=cover+.35*(fuzz(rawP*19.)-.5)+.39*(bud-.5)+.32*(pile-.5);
            vec3 moss=mix(vec3(.021,.039,.004),vec3(.21,.285,.038),smoothstep(.28,.86,bud*.56+pile*.44));
            diffuseColor.rgb=mix(diffuseColor.rgb,moss*(.42+pile*.78),.94*smoothstep(.45,.79,clump));
          }
        `,
          )
          .replace('void main() {', 'uniform mat4 modelMatrix;\nvoid main() {');
    };
  }
  if (name === 'branches') {
    material.customProgramCacheKey = () => 'fluted-bark';
    material.onBeforeCompile = (s) => {
      // Use the continuous longitudinal UV carried through grafts by wood-skin.
      s.fragmentShader = s.fragmentShader.replace(
        '#include <color_fragment>',
        `
          #include <color_fragment>
          vec2 bark=vMapUv;
          float streak=bark.x*74.+sin(bark.y*21.+bark.x*10.)*.97+sin(bark.y*54.-bark.x*16.)*.29;
          float dry=sin(bark.y*29.+bark.x*14.)+sin(1.67*streak+bark.y*9.);
          float crack=(1.-smoothstep(.015,.122,abs(sin(streak))))*smoothstep(-.74,.45,dry);
          float flecks=sin(2.61*streak+.68*sin(19.*bark.y));
          float visible=1.-smoothstep(.25,1.36,fwidth(streak));
          diffuseColor.rgb*=1.09+visible*(.07*flecks-.61*crack);
        `,
      );
    };
  }
}
