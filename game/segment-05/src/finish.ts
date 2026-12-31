import * as T from 'three';
import { skyShader, skyUniforms } from '../../shared/sky.ts';

export function palmBark(grain) {
  const mat = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.83, vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.grain = { value: grain };
    shader.vertexShader =
      'attribute vec3 scar; varying vec3 barkSite;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nbarkSite=scar;');
    shader.fragmentShader =
      'uniform sampler2D grain;varying vec3 barkSite;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
    #include <color_fragment>
    // Cylindrical coordinates follow the trunk as it bows. Leaf bases leave
    // a thin raised lip above a recessed, broken, slightly slanted growth scar.
    float barkMask=step(.1,length(barkSite.xy));
    vec2 radial=barkSite.xy;
    float h=barkSite.z;
    vec2 uv=vec2(dot(radial,vec2(.31,.19)),h*.24);
    vec4 stain=texture2D(grain,uv);
    vec4 fissure=texture2D(grain,vec2(radial.y-.67*radial.x+.051*stain.b,h*.31));
    vec4 strand=texture2D(grain,vec2(radial.x*1.67+radial.y*1.12+.13*stain.a,h*.54));
    float phase=h*8.53+.35*sin(h*3.74)+.241*sin(h*5.93+radial.x)+.12*radial.y+.59*(stain.a-.5)+.19*(fissure.b-.5);
    float focus=1.-smoothstep(.16,.83,fwidth(phase));
    float ridge=fract(phase);
    float split=(1.-smoothstep(.025,.123,abs(ridge-.16)))*(.33+fissure.b);
    float edge=1.-smoothstep(.018,.102,abs(ridge-.294));
    float fiber=(strand.b-.53)*.49+(fissure.r-.5)*.32;
    float peeling=smoothstep(.54,.79,stain.b+.21*(fissure.g-.5));
    float relief=(.21*edge-.44*split-.18*ridge+fiber)*focus;
    vec3 color=mix(vec3(.036,.033,.029),vec3(.31,.245,.17),clamp(.26+fiber+.99*(stain.a-.47)+.36*peeling,0.,1.));
    color*=1.+relief+.37*(fissure.a-.53);
    color+=vec3(.073,.052,.032)*edge*focus;
    diffuseColor.rgb=mix(diffuseColor.rgb,color*(.75+.27*smoothstep(.06,.84,h)),barkMask);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
    #include <normal_fragment_maps>
    vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
    vec3 ax=cross(dy,normal),ay=cross(normal,dx);
    float det=dot(dx,ax);
    vec3 gradient=(ax*dFdx(relief)+ay*dFdy(relief))*sign(det);
    normal=normalize(normal-barkMask*.0045*gradient/max(.0000001,abs(det)));
    `,
        );
  };
  return mat;
}

// A water-worn pebble flattened at its base. Small variations in the
// shoulders change both its silhouette and the shape of the reflection.
export function pebble() {
  const shape = new T.SphereGeometry(1, 32, 21);
  const p = shape.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const k =
      1 +
      0.115 * Math.sin(2.83 * x + 1.62 * z + 0.49) +
      0.066 * Math.cos(4.72 * z + y * 1.44) +
      0.038 * Math.sin(x * 3.84 - 3 * y);
    p.setXYZ(
      i,
      x * k + 0.115 * y * y,
      (y < 0 ? 0.73 : 1) * y * (1 + 0.19 * z - 0.13 * x),
      z * k * 0.94 + 0.086 * x * x,
    );
  }
  shape.computeVertexNormals();
  return shape;
}

export function beachGlass(grain) {
  const mat = new T.MeshPhysicalMaterial({ transmission: 1, roughness: 0.084, ior: 1.46 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, skyUniforms, { grain: { value: grain } });
    shader.vertexShader = `
     varying vec3 P,W,N,tint; varying vec4 screen; varying float radius;
     void main(){
       mat3 basis=mat3(instanceMatrix);
       vec3 sq=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
       N=normalize(basis*(normal/sq));
       vec4 world=instanceMatrix*vec4(position,1.);
       W=world.xyz;
       P=position+fract(.21*instanceMatrix[3].xyz)*14.;
       tint=instanceColor;
       screen=projectionMatrix*viewMatrix*world;
       radius=sqrt(sq.x);gl_Position=screen;
     }`;
    shader.fragmentShader =
      skyShader +
      `
     uniform sampler2D grain,transmissionSamplerMap;
     varying vec4 screen;varying float radius;
     varying vec3 P,W,N,tint;
     void main(){
       vec3 n=normalize(N),v=normalize(cameraPosition-W),r=reflect(-v,n);
       float ndv=clamp(dot(n,v),0.,1.);
       float rim=pow(1.-ndv,2.1);
       vec2 st=P.xz+.44*P.y;
       vec4 field=texture2D(grain,st*.22);
       vec4 flecks=texture2D(grain,st*.54+field.ba*.19);
       float phase=ndv*7.34+13.4*field.a+7.1*field.b+2.56*r.y+flecks.b*2.7;
       vec3 rainbow=.5+.5*cos(phase+vec3(0.,2.08,4.21));
       float film=smoothstep(.44,.76,field.b+.65*(flecks.b-.5)+rim*.25)*(.62+.38*fract(P.y*.12));
       vec2 coord=screen.xy/screen.w*.5+.5;
       vec3 ray=refract(-v,n,.684);
       vec2 shift=(mat3(viewMatrix)*ray).xy*radius*ndv/screen.w;
       vec3 through=vec3(texture2D(transmissionSamplerMap,coord+shift*1.038).r,
         texture2D(transmissionSamplerMap,coord+shift).g,texture2D(transmissionSamplerMap,coord+shift*.962).b);
       vec3 core=mix(vec3(.32,.77,.876),tint,.73);
       through=min(through,vec3(1.33))*mix(core,vec3(.82,.85,.96),.39*(1.-ndv));
       through*=.42+.54*smoothstep(-.75,.36,r.y)+.27*field.b;
       vec3 cloud=skyRadiance(vec3(r.x,abs(r.y),r.z));
       float skyBand=smoothstep(.04,.44,r.y);
       vec3 body=mix(tint*.12,tint*.53,skyBand);
       body*=.66+.4*field.a;
       body+=pow(rainbow,vec3(1.46))*(.104+.69*film)*(.19+rim+film*.64);
       body=mix(body,cloud,.034+.25*rim);
       float sun=pow(max(dot(solarDir,r),0.),127.)*directSun;
       float sparkle=pow(max(dot(normalize(vec3(-.48,.71,.43)),r),0.),87.);
       float internal=pow(1.-abs(sin(phase*1.43+field.b*5.)),6.)*smoothstep(.24,.66,-r.y);
       vec3 shine=(sun*5.+sparkle*2.9+internal*.77)*vec3(1.2,1.07,.92);
       shine+=smoothstep(.81,.93,flecks.g)*(.16+.66*film)*vec3(1.,.91,.65);
       float light=1.-.61*atmosphere.x-.51*atmosphere.z;
       float opacity=clamp(.27+.30*film+.69*rim+sun+sparkle+.28*internal,.14,1.);
       gl_FragColor=vec4(through*(1.-opacity)+((body+rim*rainbow*.46)*opacity+shine)*max(.15,light),1.);
     }`;
  };
  return mat;
}
