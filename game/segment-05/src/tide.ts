import * as T from 'three';
import { lane, sand, west } from './route.ts';
import { wakeCount } from './wash.ts';
import { skyShader, skyUniforms } from '../../shared/sky.ts';
import { geometry, mesh } from '../../shared/lib.ts';

// Both surfaces sample the same bathymetry. On the sand bar the water
// actually intersects the beach, so the edge runs up and drains back.
const noise = `
float hash21(vec2 p){
 vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
 q+=dot(q,q.yzx+19.19);
 return fract((q.x+q.y)*q.z);
}
float surfNoise(vec2 p){
 vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(hash21(i),hash21(i+vec2(1,0)),u.x),mix(hash21(i+vec2(0,1)),hash21(i+1.),u.x),u.y);
}
`;

function beachMaterial(clock, park, contacts) {
  const material = new T.MeshStandardMaterial({ roughness: 0.86 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.beachTime = clock;
    shader.uniforms.bug = park;
    shader.uniforms.crabTracks = contacts;
    shader.vertexShader =
      'varying vec3 strand;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nstrand=position;');
    shader.fragmentShader =
      'varying vec3 strand; uniform float beachTime;uniform vec4 bug;uniform vec3 crabTracks[4];\n' +
      noise +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
    vec2 p=strand.xz-vec2(${west.toFixed(1)},-2000.);
    float wet=1.-smoothstep(-.02,.16,strand.y);
    float scatter=surfNoise(p*1.7)+.32*surfNoise(p*12.);

    float line=sin(p.x*16.+p.y*7.+scatter*3.+sin(p.y*2.3));
    float fine=(hash21(floor(p*144.))-.5)*(1.-smoothstep(.004,.047,length(fwidth(p))));
    vec3 dry=mix(vec3(.83,.61,.46),vec3(1.,.902,.796),.29+scatter*.49);
    diffuseColor.rgb=mix(dry,vec3(.65,.43,.31),.57*wet)*(.866+.19*fine-.042*line+.056*surfNoise(p*55.));
    if(strand.y<.065){
      float d=max(0.,-strand.y);
      vec2 q=p*3.1+vec2(-.42,.25)*beachTime;
      float a=surfNoise(q*.32+beachTime*.11);
      float c=surfNoise(q+1.6*a);
      float caustic=pow(max(0.,1.-abs(c-surfNoise(p*2.4-.31*beachTime+vec2(a,c)))),18.);
      float ripples=sin(13.*p.x-3.7*p.y+5.*a+1.23*scatter);
      vec3 clearSand=mix(vec3(.039,.441,.36),vec3(.004,.135,.171),smoothstep(0.,.41,d));
      clearSand*=exp(-d*vec3(3.,1.83,1.28));
      clearSand*=(.74+.29*scatter+.10*ripples+.19*fine+.46*caustic);
      diffuseColor.rgb=mix(diffuseColor.rgb,clearSand,smoothstep(-.032,.064,-strand.y));
    }
    vec2 q=strand.xz-bug.xy;
    q=abs(mat2(bug.z,bug.w,-bug.w,bug.z)*q);
    float contact=exp(-3.6*dot(q*vec2(.72,.39),q*vec2(.72,.39)));
    vec2 wheel=(q-vec2(.498,.865))*vec2(5.,3.3);
    diffuseColor.rgb*=1.-.71*contact-.61*exp(-dot(wheel,wheel));
    if(dot(q,q)<440.) for(int i=0;i<4;i++){
      vec2 foot=(strand.xz-crabTracks[i].xy)/max(.001,crabTracks[i].z);
      diffuseColor.rgb*=1.-.69*exp(-5.6*dot(foot,foot));
    }
  `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor-=.49*wet;',
        );
  };
  return material;
}
// Swell groups meet at oblique angles. The drift of the envelope is
// slower than that of the crests travelling through it. Attenuate the
// displacements in the tide pools, keeping a thin moving film on the sand.
const waveVertex = `
 varying vec3 sea;
 varying float depthBelow,crest;
 uniform sampler2D grain;
 uniform float time,windSpeed;
 void main(){
   vec2 p=position.xz-vec2(${west.toFixed(1)},-2000.);
   float d=max(-position.y,0.);
   float swell=smoothstep(.01,1.84,d);
   float wind=.68+.32*clamp(windSpeed*.2,0.,2.45);
   float t=time*(.86+.14*wind);
   vec2 groups=texture2D(grain,p*.012+vec2(-.009,.003)*t).ba-.5;
   vec2 q=p+groups*3.6;
   float a=dot(q,vec2(.784,-.258))-t*2.32;
   float b=dot(p,vec2(.433,.32))-t*1.62+3.4*groups.y;
   float c=dot(q,vec2(1.32,.68))-3.19*t+.61*sin(b);
   float e=dot(p,vec2(-.39,1.13))-2.64*t-2.5*groups.x;
   float h=.51*sin(a)+.33*sin(b)+.24*sin(c)+.18*sin(e);
   crest=h+.21*(h*h-.22)+.37*groups.x;
   float runup=.015*sin(b+.65*sin(a))+.008*sin(e+c*.4);
   float farFade=1.-smoothstep(39.,119.,length(cameraPosition.xz-position.xz));
   float level=runup*wind+(.008+.082*swell)*crest*wind*farFade;
   // Keep the driving shelf in phase with the tyre contacts in wash.ts.
   float aa=dot(p,vec2(.784,-.258))-t*2.32;
   float bb=dot(p,vec2(.433,.32))-t*1.62;
   float ee=dot(p,vec2(-.39,1.13))-t*2.64;
   float film=wind*(.015*sin(bb+.65*sin(aa))+.008*sin(ee+.4*aa)+.005*sin(aa));
   level=mix(film,level,smoothstep(.32,1.6,d));
   depthBelow=level-position.y;
   sea=vec3(position.x,level,position.z);
   gl_Position=projectionMatrix*viewMatrix*vec4(sea,1.);
 }`;

const waveFragment =
  skyShader +
  noise +
  `
 varying vec3 sea;
 varying float depthBelow,crest;
 uniform float time,windSpeed;
 uniform mat4 islandProjection;
 uniform sampler2D distantScene;
 uniform mat4 carProjector;
 uniform sampler2D carImage;
 uniform float carAmount;
 uniform sampler2D grain;
 uniform vec2 observer;
 uniform float washActive;
 uniform vec4 impacts[12];
 uniform vec4 wake[${wakeCount}];
 uniform vec3 outward[${wakeCount}];
 void main(){
   vec2 p=sea.xz-vec2(${west.toFixed(1)},-2000.);
   vec3 V=normalize(cameraPosition-sea);
   float d=depthBelow,range=length(cameraPosition-sea);
   // Independent drifts distort the smaller waves, and then the foam.
   vec2 axis=vec2(.914,-.407);
   vec2 q=mat2(axis.x,-axis.y,axis.y,axis.x)*p;
   vec4 drift=texture2D(grain,q*.031+vec2(-.019,.006)*time);
   vec4 chop=texture2D(grain,q*vec2(.19,.071)+vec2(-.044,.013)*time+.116*drift.ba,-1.4);
   vec4 small=texture2D(grain,p*vec2(.31,.48)+vec2(.019,-.053)*time+.129*chop.ab,-1.1);
   vec2 ripple=(drift.rg-.5)*.58+(chop.rg-.5)*1.42+(small.rg-.5)*.86;
   float nearWater=1.-smoothstep(12.,87.,range);
   vec2 coast=q+drift.ab*.63;
   vec2 curl=vec2(
     surfNoise(coast*vec2(1.56,.76)+vec2(-.77,.34)*time),
     surfNoise(p*vec2(2.73,3.2)+vec2(-1.,.29)*time+1.67*chop.ab)
   );
   float froth=surfNoise(p*12.+2.*curl+vec2(-time*.62,.76*time));
   float grit=surfNoise(p*33.+vec2(-time*.5,time*.71)+froth*2.);
   ripple+=(curl-.5)*1.63+(vec2(froth,grit)-.5)*.47;
   float breeze=clamp(windSpeed*.072+.53,.46,1.4);
   vec3 face=normalize(cross(dFdx(sea),dFdy(sea)));
   vec2 tilt=clamp(face.xz,-.52,.52)*nearWater;
   vec2 gradient=.46*tilt+ripple*(.009+.046*nearWater)*breeze;
   float dist=length(sea.xz-observer);
   float trail=0.;
   vec2 push=vec2(0.);
   if(washActive>0.&&dist<7.&&d<.66){
     // A short train of pressure footprints follows each wheel through
     // turns. The outer lip expands faster than the churned centre.
     for(int i=0;i<${wakeCount};i++){
       vec4 mark=wake[i];
       float age=time-mark.z;
       if(mark.w<.006||age>1.08)continue;
       vec2 axis=outward[i].xy;
       vec2 to=sea.xz-mark.xy;
       float across=dot(to,axis);
       float along=dot(to,vec2(-axis.y,axis.x));
       float radius=.116+age*(.62+.63*mark.w);
       float offset=across-radius+.082*(froth-.5)+.12*(chop.b-.5);
       float width=.078+.126*age;
       float t=offset/width;
       float falloff=mark.w*(1.-smoothstep(.04,.94,age));
       float lip=exp(-t*t-10.8*along*along)*falloff;
       float churn=exp(-9.8*along*along-13.*pow(abs(across-.28*radius),2.))*falloff;
       trail+=lip*(.09+.49*grit)+churn*(.043+.13*froth);
       push+=axis*(t*lip*.41+churn*.14*(grit-.5));
     }
     for(int i=0;i<12;i++){
        vec4 drop=impacts[i];
        float age=time-drop.z;
        bool boot=drop.w<0.;
        float life=boot?.91:.34;
        if(drop.w==0.||age>life)continue;
        vec2 gap=sea.xz-drop.xy;
        float dist=length(gap);
        float edge=dist-(boot?.09:.038)-.57*age;
        float ring=abs(drop.w)*exp(-edge*edge*(boot?488.:1860.))*(1.-smoothstep(.0,life,age));
        push+=gap/max(dist,.0001)*ring*.32;
        trail+=ring*.45;
     }
     trail=clamp(trail*(.12+.56*froth+.41*grit),0.,.92)*smoothstep(.001,.022,d);
     gradient+=push+(curl-.5)*trail*.23;
   }
   vec3 N=normalize(vec3(gradient.x,1.,gradient.y));
   vec3 R=reflect(-V,N);
   float f=pow(1.-max(dot(N,V),0.),3.);
   vec3 skyDir=vec3(R.x,abs(R.y),R.z);
   vec3 sky=skyRadiance(skyDir);
   vec4 projected=islandProjection*vec4(sea,1.);
   vec2 reflected=.5+.5*projected.xy/max(.01,projected.w)+vec2(.006,.012)*ripple;
   if(projected.w>0.&&all(greaterThan(reflected,vec2(0.)))&&all(lessThan(reflected,vec2(1.)))){
     vec4 island=texture2D(distantScene,reflected);
     sky=sky*(1.-island.a)+island.rgb*.73+vec3(.027,.062,.092)*island.a;
   }
   // The outer reef makes dark channels and bright sandbars under calm water.
   float shoal=drift.b+.074*(curl.y-.5)+.29*(drift.a-.5);
   vec3 jade=mix(vec3(.004,.215,.244),vec3(.015,.535,.448),smoothstep(.31,.76,shoal));
   float sound=smoothstep(.14,1.29,d-.12*shoal);
   vec3 water=mix(jade,vec3(.002,.145,.236),sound);
   float shoals=smoothstep(.51,.69,shoal)*smoothstep(1.41,3.5,d);
   water+=vec3(.003,.142,.101)*shoals;
   water*=.88+.17*drift.a+.17*chop.a+.071*crest;
   float light=max(.1,1.-.69*atmosphere.x-.55*atmosphere.z);
   water*=max(.14,light);
   float reflection=.018+f*.50;
   water=mix(water,sky*vec3(.67,.83,.93),reflection);
   float dotSun=max(dot(solarDir,R),0.);
   float shine=smoothstep(.73,.986,curl.x+.5*(chop.g-.5)+.36*(small.b-.5)+.41*(froth-.5));
   float glint=pow(dotSun,211.)*3.+pow(dotSun,901.)*7.;
   glint+=pow(shine,5.)*smoothstep(.61,.86,curl.y)*smoothstep(.13,.29,d)*(1.-smoothstep(12.,45.,range))*4.1;
   glint*=directSun;
   water+=vec3(1.,.94,.86)*glint*light;
   // The wash is a narrow broken contour, not whitecaps over open water.
   vec4 lace=texture2D(grain,q*vec2(.26,.178)-.023*time+.083*small.ba);
   float swirl=.39*(curl.x-.5)+.31*(curl.y-.5)+.24*(froth-.5);
   float white=lace.a+.45*(lace.b-.5)+.31*(small.b-.5)+swirl;
   float shore=1.-smoothstep(.003,.027,abs(d-.019-.069*(white-.54)));
   float cell=1.-smoothstep(.002,.052,abs(white-.49+.035*(grit-.5)));
   float fringe=(1.-smoothstep(.06,.41,d))*(.135+.95*smoothstep(.38,.74,white+.19*crest));
   float foam=clamp(shore*(.31+.61*froth)+fringe*cell+min(1.,trail)*.92,0.,1.);
   water=mix(water,vec3(1.48,1.67,1.67)*light,foam);
   float alpha=.238+.741*smoothstep(.078,.84,d);
   if(carAmount>0.&&dist<9.){
     vec4 uv=carProjector*vec4(sea,1.);
     vec2 coord=.5+.5*uv.xy/uv.w+.005*ripple+.048*push;
     if(uv.w>0.&&all(greaterThan(coord,vec2(0.)))&&all(lessThan(coord,vec2(1.)))){
       vec4 image=texture2D(carImage,coord);
       float amt=image.a*carAmount*.62*(1.-trail*.93);
       water=mix(water,image.rgb,amt);
       alpha+=.48*amt;
     }
   }
   gl_FragColor=vec4(water,clamp(alpha+f*.29+foam*.93+glint*.51,0.,1.));
 }`;

// Extend the last rows to the horizon. Put fine samples around the lane
// and shoreline and use a sparse grid on the open sea.
function patch(start) {
  const cols = [0];
  for (let k = 1; k <= 68; k++) {
    const d = k < 33 ? k * 0.1375 : k < 57 ? 4.4 + (k - 32) * 0.38 : 13.52 + (k - 56) ** 2 * 0.49;
    cols.push(d);
    cols.unshift(-d);
  }
  const pos = [],
    indices = [];
  const rows = Array.from({ length: 81 }, (_, i) => start + i * 0.3125);
  if (start === 1950) rows.unshift(1240, 1850, 1930);
  if (start === 2350) rows.push(2400, 2500, 3100);
  cols.unshift(-145, -320, -890);
  cols.push(145, 320, 890);
  for (const [i, s] of rows.entries()) {
    const center = lane(-s);
    for (const [j, u] of cols.entries()) {
      const k = pos.length / 3;
      const x = center + u;
      pos.push(x, sand(x, -s), -s);
      if (i && j) indices.push(k - cols.length - 1, k - cols.length, k, k - cols.length - 1, k, k - 1);
    }
  }
  // A single shoreline profile lets the water intersect the same sand
  // and rocks before and after the vehicle crosses a tile boundary.
  return geometry(pos, indices);
}
export function tides(root, mirror, wash, grain, horizon, contacts) {
  const clock = { value: 0 },
    observer = { value: new T.Vector2() },
    park = { value: new T.Vector4() };
  const ground = beachMaterial(clock, park, contacts);
  const sea = new T.ShaderMaterial({
    uniforms: {
      ...skyUniforms,
      ...mirror.uniforms,
      ...horizon,
      time: clock,
      grain: { value: grain },
      observer,
      ...wash,
    },
    vertexShader: waveVertex,
    fragmentShader: waveFragment,
    transparent: true,
    depthWrite: true,
  });
  // The reflection follows the ford and the tide pools along both bends.
  mirror.register(
    Array.from({ length: 34 }, (_, i) => [-1995 - i * 10, -0.7, 3.6, 5]),
    lane,
    () => 0,
  );
  for (let s = 1950; s <= 2350; s += 25) {
    const geo = patch(s);
    const sandbank = mesh(root, geo, ground, 0, 0, 0, false);
    sandbank.name = '珊瑚白沙';
    sandbank.layers.enable(1);
    const wave = mesh(root, geo, sea, 0, 0, 0, false);
    wave.name = '潮池与海浪';
    wave.renderOrder = 1;
    wave.layers.enable(1);
  }
  return (ride, dt, subject = ride) => {
    clock.value += dt;
    observer.value.set(subject.x, subject.z);
    park.value.set(ride.x, ride.z, Math.cos(ride.yaw), Math.sin(ride.yaw));
  };
}
