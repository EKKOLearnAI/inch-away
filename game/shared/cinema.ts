import { perspectiveShader } from './landforms.ts';
import { postLight } from './post-light.ts';
import { skyShader, skyUniforms } from './sky.ts';
import * as T from 'three';

const vertexShader = `
 varying vec2 uv0;
 void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const common = `
 varying vec2 uv0;
 uniform vec2 px;
 uniform float near,far,focus,lookingUp,proximity,altitude;
 uniform sampler2D depth,frame;
 float rng(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
 float zAt(vec2 p){return near*far/(far+(near-far)*texture2D(depth,p).r);}
 vec2 spin(vec2 v){return mat2(-.73737,.67549,-.67549,-.73737)*v;}
`;
const lightPass = (aoSamples: number, shaftSamples: number) =>
  common +
  `
 #include <packing>
 uniform mat4 viewToLight;
 uniform vec2 frustum;
 uniform sampler2D sunShadow;
 uniform vec3 sun;
 uniform mat3 worldFromEye;
 uniform mat4 carFromEye;
 uniform float headlights;
 ${skyShader}
 ${postLight}
 vec3 pos(vec2 p){return zAt(p)*vec3((p*2.-1.)*frustum,-1.);}
 float ambientOcclusion(vec3 v,vec3 normal,float jitter){
  float angle=jitter*6.283, total=0.;
  vec2 dir=vec2(cos(angle),sin(angle));
  for(int i=0;i<${aoSamples};i++){
   dir=spin(dir);
   float t=(float(i)+.5)/${aoSamples}.;
   vec2 offset=max(vec2(1.85)*px,vec2(.31*t*t+.008)/(-v.z*frustum*2.))*dir;
   vec3 d=pos(uv0+offset)-v;
   float len=length(d)+.0001;
   float cosA=dot(d,normal)/len;
   total+=max(0.,cosA-.116-.001/len)*(1.-smoothstep(.043,.418,len));
  }
  return exp(-3.85*total/${aoSamples}.);
 }
 float beam(vec3 v,float jitter){
  vec3 start=viewToLight[3].xyz;
  vec3 end=(viewToLight*vec4(v*min(1.,21./(-v.z)),1.)).xyz;
  float s=0.;
  for(int i=0;i<${shaftSamples};i++){
   float t=(float(i)+jitter)/${shaftSamples}.;
   vec3 p=mix(start,end,t);
   float shadow=unpackRGBAToDepth(texture2D(sunShadow,p.xy));
   float light=step(p.z-.00022,shadow);
   vec2 diff=abs(p.xy-.5);
   float fade=1.-smoothstep(.42,.5,max(diff.x,diff.y));
   s+=light*fade*smoothstep(0.,.56,t);
  }
  return s/${shaftSamples}.;
 }
 void main(){
  vec3 v=pos(uv0);
  vec3 N=normalize(cross(dFdx(v),dFdy(v))+vec3(0.,0.,1.e-7));
  float jitter=mix(rng(gl_FragCoord.xy),.5,.75*altitude);
  float ao=ambientOcclusion(v,N,jitter);
  vec3 c=texture2D(frame,uv0).rgb;
  if(any(isnan(c))||any(isinf(c))) c=vec3(.21,.14,.08);
  if(isnan(ao)||isinf(ao)) ao=1.;
  // Keep distant alpine mountains clean from screen-space AO artifacts
  float aoFade=1.-smoothstep(28.,68.,-v.z);
  c=clamp(c,0.,8.)*mix(1.,ao,aoFade);
  float d=max(0.,-v.z-focus-.42);
  float alignment=max(0.,dot(normalize(v),sun));
  float g=pow(alignment,6.);
  // Forest mist (dense warm golden-green) smoothly transitions to crisp highland azure aerial perspective
  // so distant snow-capped mountain chains, valley lakes & far wind turbines read with crisp depth!
  float forestDensity=(1.-exp(-.00172*d*d))*.843;
  float alpineDensity=(1.-exp(-.0014*d))*.75;
  float density=mix(forestDensity,alpineDensity,altitude);
  vec3 forestMist=mix(vec3(.093,.149,.124),vec3(1.078,.782,.396),min(1.,g*1.65));
  vec3 alpineMist=mix(vec3(.26,.45,.72),vec3(.51,.65,.86),min(1.,g*1.05));
  vec3 mist=mix(forestMist,alpineMist,altitude);
  float gray=atmosphere.x, dusk=atmosphere.z;
  // Past the last spur, clear air above the water and low sunlit vapour
  // below the far treeline separate the suspended rocks from the valley.
  float coast=smoothstep(1880.,1950.,-eyePosition.z);
  float grove=smoothstep(1358.,1412.,-eyePosition.z)*(1.-coast);
  float bay=smoothstep(1227.,1320.,-eyePosition.z)*(1.-grove)*(1.-coast);
  vec3 ray=worldFromEye*normalize(v);
  float clear=bay*(1.-gray)*(1.-dusk);
  if(-eyePosition.z>792. && -eyePosition.z<1205.) {
    float ridge=smoothstep(792.,895.,-eyePosition.z)*(1.-smoothstep(1080.,1205.,-eyePosition.z));
    float height=(worldFromEye*v).y+eyePosition.y;
    float valley=1.-smoothstep(43.,88.,height);
    float distanceHaze=smoothstep(26.,139.,d)*ridge*(.026+.313*valley);
    density=1.-(1.-density)*(1.-distanceHaze);
    mist=mix(mist,vec3(.522,.675,.793),.49*ridge*valley);
  }
  if(bay>0.){
    vec3 world=worldFromEye*v+eyePosition;
    float farBank=smoothstep(69.,267.,d);
    float back=pow(max(0.,dot(ray,normalize(vec3(-.54,.23,-1.)))),9.);
    float base=35.+3.7*sin(world.x*.07+world.z*.027)+1.6*sin(world.z*.17);
    float groundMist=1.-smoothstep(base-4.,base+23.,world.y);
    float valleyMist=.019*smoothstep(4.,85.,d)+.423*farBank
                     +.225*groundMist*smoothstep(88.,166.,d);
    density=mix(density,valleyMist,bay);
    vec3 cool=mix(vec3(.134,.267,.47),vec3(.424,.635,.802),groundMist);
    vec3 amber=mix(vec3(.36,.39,.51),vec3(.925,.704,.512),groundMist);
    mist=mix(mist,mix(cool,amber,.46*back),bay);
    float silk=back*smoothstep(2.,113.,d)*(.66+.34*groundMist);
    c*=mix(vec3(1.),vec3(1.094,.994,.884)+vec3(.29,.161,.012)*silk,clear);
    c+=clear*silk*vec3(.032,.014,.004);
  }
  if(grove>0.){
    float low=1.-smoothstep(.01,.66,ray.y);
    float distanceFog=1.-exp(-.004*d-.00048*d*d);
    density=mix(density,distanceFog,grove);
    // Resolve the small pools of sunlight using the same light-space
    // depth as the shafts, so highlights stay fixed to the ground on orbit.
    vec3 lightCoord=(viewToLight*vec4(v,1.)).xyz;
    vec2 extent=abs(lightCoord.xy-.5);
    float inside=1.-smoothstep(.34,.49,max(extent.x,extent.y));
    float sunDepth=unpackRGBAToDepth(texture2D(sunShadow,lightCoord.xy));
    float glade=inside*smoothstep(-.0006,.00016,sunDepth-lightCoord.z+.00019);
    glade*=max(0.,dot(worldFromEye*N,solarDir))*(1.-gray)*directSun;
    vec3 contrast=vec3(.89,.931,.898)*(1.+.29*smoothstep(.11,.54,c.g));
    c*=mix(vec3(1.),contrast+vec3(.94,.887,.67)*glade,grove);
    vec3 filtered=mix(vec3(.065,.128,.109),vec3(.22,.29,.19),.12+g*.68);
    mist=mix(mist,filtered*(1.17-.22*low),grove);
  }
  ${perspectiveShader}
  vec3 haze=mix(vec3(.516,.625,.764),vec3(.177,.221,.294),storm);
  mist=mix(mist,vec3(.51,.19,.12)+g*vec3(.6,.22,.04),dusk);
  mist=mix(mist,haze,gray);
  c*=mix(vec3(1.),vec3(.83,.925,1.)*(1.-.45*storm),gray);
  c*=mix(vec3(1.),vec3(1.,.75,.62),dusk*.62*(1.-night));
  float woodland=(1.-altitude)*gray;
  float shower=woodland*min(1.,storm*2.);
  float relief=woodland*(1.-smoothstep(.5,.86,atmosphere.y));
  float keepWarm=smoothstep(.085,.38,c.r-c.b)*smoothstep(.26,.81,c.r);
  c*=mix(vec3(1.),vec3(.67,.89,1.09),shower*(1.-keepWarm));
  c+=shower*vec3(.0013,.004,.008)*(1.-keepWarm);
  haze=mix(haze,vec3(.083,.15,.206),shower*.88);
  mist=mix(mist,haze,woodland);
  mist=mix(mist,vec3(.018,.035,.081)*(1.-.45*storm),1.-pow(1.-night,2.8));
  // Cool the residual daylight from the static environment map. The lamps
  // are projected in car space so turning, banking and walking all agree.
  if(headlights>0.){
    vec3 surface=c;
    c*=mix(vec3(1.),vec3(.19,.32,.59),night);
    vec3 p=(carFromEye*vec4(v,1.)).xyz;
    float ahead=-p.z-1.85;
    if(ahead>0. && ahead<28.){
      vec2 cone=vec2(abs(p.x)-.64-.045*ahead,p.y-.64+.102*ahead);
      vec2 radius=vec2(.24,.17)+vec2(.29,.128)*ahead;
      float beam=pool(cone,radius)*smoothstep(0.,.9,ahead)*(1.-smoothstep(6.,28.,ahead));
      c+=headlights*beam*vec3(1.,.72,.39)*(.075+min(surface*3.6,vec3(.65)));
    }
  }
  c=mix(c,mist,density*(1.-.23*relief));
  if((gray+dusk+packDepth.w)>0. && abs(eyePosition.z-postZ)<55. && -v.z<55.){
    c=doorstep(c,worldFromEye*v+eyePosition,worldFromEye*N,
      max(max(gray,dusk),.32*packDepth.w));
  }
  c+=atmosphere.w*(c+.043)*vec3(.73,.88,1.);
  // Volumetric forest god-rays fade gently into clean alpine sunlight on the open ridge.
  float sunlit=altitude < .999 && directSun>0. ? beam(v,jitter)*directSun : 0.;
  float beamStrength=(1.-altitude)*(1.-gray);
  c+=vec3(1.,.68,.30)*(.006+g*.226)*sunlit*min(1.65,-v.z/11.)*beamStrength;
  c+=vec3(1.,.876,.55)*(.029+g*.095)*sunlit*min(1.8,-v.z/10.)*grove*(1.-gray);
  bool background=texture2D(depth,uv0).x >= .99999994;
  // The far plane crosses narrow openings between tree crowns. Match
  // both sides to the same mist below the horizon and sky above it.
  float clearing=grove*smoothstep(51.,82.,-v.z);
  if(background || clearing>0.){
    float sky=mix(smoothstep(-.14,.04,ray.y),smoothstep(.015,.34,ray.y),grove);
    c=mix(c,skyRadiance(ray),sky*(background?1.:clearing));
    if(clear>0.) {
      float glow=pow(max(0.,dot(ray,normalize(vec3(-.56,.29,-1.)))),15.);
      float cloud=smoothstep(.28,.87,c.r);
      vec3 colour=mix(vec3(.49,1.017,1.09),vec3(1.13,.984,.886),cloud);
      vec3 skylight=c*colour+glow*vec3(.87,.365,.06)*(.16+.84*cloud);
      c=mix(c,skylight,clear*(background?1.:clearing));
    }
  }
  // Apply fog once, after the sky, lightning, shafts and lamps. The camera
  // trails the player, so ease in the first few metres around the car.
  float arm=min(focus,10.)*.86*(1.-lookingUp);
  float range=max(0.,length(v)-arm);
  c=throughFog(c,ray,background?180.:range*range/(range+3.4));
  gl_FragColor=vec4(c,1.);
 }
`;
const lensPass = (lensSamples: number) =>
  common +
  `
 uniform vec3 lensPosition;
 uniform bool insideCar;
 uniform float focusAhead;
 float coc(float z){
   // Keep nearby instruments legible while focusing down the road.
   if(insideCar) return .00135*(1.-smoothstep(.17,.43,z));
   // Keep the near focus falloff. Past the open road the lens is focused at infinity.
   if(z>far-4.) return 0.;
   // Extend only the far side of the sharp band. Foreground falloff and
   // atmospheric depth still use the actual distance to the subject.
   float defocus = abs(1.-clamp(z,focus,focus+focusAhead)/z);
   float blur = max(0.,defocus-.15*proximity)/proximity;
   float wide = max(altitude,.81*smoothstep(1360.,1410.,-lensPosition.z))*smoothstep(focus,focus*1.6,z);
   float radius = min(.019,blur*.022);
   float alpine = min(.0016,blur*.006)*(1.-smoothstep(16.,55.,z));
   float woodland=smoothstep(1360.,1410.,-lensPosition.z);
   float edge=mix(.0037,.00105,smoothstep(.25,.81,z/focus));
   float forestLens=min(edge,max(0.,defocus-.23)*.0047);
   return (1.-.89*lookingUp)*min(1.,px.y/px.x*.8+.2)*mix(mix(radius,alpine,wide),forestLens,woodland);
 }
 void main(){
  float j=mix(rng(gl_FragCoord.xy),.5,.8*altitude),z=zAt(uv0),radius=coc(z);
  float a=6.28318*j;
  vec2 dir=vec2(cos(a),sin(a));
  vec3 center=texture2D(frame,uv0).rgb;
  vec3 sum=center;float weight=1.;
  if(radius>px.y*.36){
   for(int i=0;i<${lensSamples};i++){
    dir=spin(dir);
    vec2 p=uv0+vec2(px.x/px.y,1.)*radius*sqrt((float(i)+j)/${lensSamples}.)*dir;
    float z1=zAt(p);
    float w=1.-smoothstep(.21,.9,z-z1)*.97;
    vec3 c=texture2D(frame,p).rgb;
    sum+=c*w;weight+=w;
   }
  }
  vec3 color=sum/weight;
  gl_FragColor=vec4(color,1.);
 }
`;
const finishPass =
  common +
  `
 uniform vec3 lensPosition;
 uniform vec4 passage;
 void main(){
  vec3 color=texture2D(frame,uv0).rgb;
  vec3 low=textureLod(frame,uv0,3.4).rgb;
  vec3 broad=textureLod(frame,uv0,5.75).rgb;
  vec3 glow=textureLod(frame,uv0,4.7).rgb;
  color+=max(low-.46,vec3(0.))*.105+max(glow-.26,vec3(0.))*.175+broad*.052;
  color=max(color,vec3(0.));
  float clarity=smoothstep(1360.,1410.,-lensPosition.z);
  color=max(vec3(0.),color+.22*clarity*clamp(color-low, -color*.65, color*.84));
  float Y=dot(color,vec3(.24,.67,.09));
  color=mix(vec3(Y),color,mix(.923,1.02,altitude));
  vec2 screen=uv0*2.-1.;
  color*=1.-mix(.45,.28,altitude)*smoothstep(.38,2.,dot(screen,screen));
  color+=vec3(.006,.005,.005);
  if(passage.z>0.){
    // Film the crossing on the same canvas as the car and the road.
    vec2 p=(uv0-passage.xy)*vec2(px.y/px.x,1.);
    float k=passage.z;
    float d=length(p),a=atan(p.y,p.x);
    float rays=pow(.5+.5*sin(29.*a+2.*sin(13.*a+passage.w*2.)),6.);
    float edge=exp(-22.*abs(d-k*.89));
    // Draw the light into the direction of travel as the gate opens.
    vec3 streak=vec3(0.);
    for(int j=1;j<=6;j++)streak+=texture2D(frame,mix(uv0,passage.xy,float(j)*.032*k)).rgb;
    color=mix(color,streak/6.,k*.75);
    float corona=smoothstep(.07,1.04,d)*(.89-.28*rays);
    vec3 mist=mix(vec3(2.68,2.22,1.47),vec3(.82,.39,.11),corona);
    float fade=smoothstep(.12,.998,k*k*k*(1.025-.025*smoothstep(.0,.94,d)));
    color=mix(color,mist,fade)+vec3(1.5,.88,.32)*k*(edge+.39*rays)*(1.-fade);
  }
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>

 }
`;

export function cinema(
  renderer: T.WebGLRenderer,
  camera: T.PerspectiveCamera,
  scene: T.Scene,
  drops: ReturnType<typeof import('./precipitation.ts').precipitation>,
  car: T.Group,
  passage = new T.Vector4(),
) {
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  const sun = scene.children.find((o): o is T.DirectionalLight => 'isDirectionalLight' in o);
  const hdr = renderer.extensions.has('EXT_color_buffer_float');
  const type = hdr ? T.HalfFloatType : T.UnsignedByteType;
  const raw = new T.WebGLRenderTarget(1, 1, {
    type,
    samples: Math.min(
      location.search.includes('capture') && !matchMedia('(pointer:coarse)').matches ? 4 : 2,
      renderer.capabilities.maxSamples,
    ),
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  });
  const first = new T.WebGLRenderTarget(1, 1, { type, depthBuffer: false });
  const lens = new T.WebGLRenderTarget(1, 1, {
    type,
    depthBuffer: false,
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
  });
  const office = scene.getObjectByName('林间邮局');
  office.updateWorldMatrix(true, false);
  const u: Record<string, T.IUniform> = {
    ...skyUniforms,
    passage: { value: passage },
    lensPosition: { value: camera.position },
    eyePosition: { value: camera.position },
    postZ: { value: office.matrixWorld.elements[14] },
    postFromWorld: { value: office.matrixWorld.clone().invert() },
    carFromEye: { value: new T.Matrix4() },
  };
  for (const key of [
    'depth',
    'frame',
    'near',
    'far',
    'frustum',
    'px',
    'focus',
    'focusAhead',
    'viewToLight',
    'sun',
    'sunShadow',
    'worldFromEye',
    'lookingUp',
    'proximity',
    'insideCar',
    'altitude',
  ])
    u[key] = { value: null };
  u.near.value = camera.near;
  u.far.value = camera.far;
  u.depth.value = raw.depthTexture;
  u.px.value = new T.Vector2();
  u.frustum.value = new T.Vector2();
  u.viewToLight.value = new T.Matrix4();
  u.sun.value = new T.Vector3();
  u.worldFromEye.value = new T.Matrix3();
  u.altitude.value = 0;
  const materials = (sources: string[]) =>
    sources.map(
      (fragmentShader) =>
        new T.ShaderMaterial({
          uniforms: u,
          vertexShader,
          fragmentShader,
          depthTest: false,
          depthWrite: false,
        }),
    );
  const passes = materials([lightPass(24, 36), lensPass(44), finishPass]);
  // Keep the full post stack for captures. Compile both sets before the
  // first drive so a change of sampling rate never compiles in traffic.
  const fastPasses =
    !location.search.includes('capture') && scene.getObjectByName('奇幻森林')
      ? materials([lightPass(12, 16), lensPass(10)])
      : null;
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), passes[0]);
  quad.frustumCulled = false;
  const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 10);
  if (fastPasses) {
    const target = new T.WebGLRenderTarget(1, 1, { type });
    const prior = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    for (const material of [...passes.slice(0, 2), ...fastPasses]) {
      quad.material = material;
      renderer.compile(quad, flat);
    }
    renderer.setRenderTarget(prior);
    target.dispose();
  }
  const size = new T.Vector2();
  return (focus: number, altitude = 0, scale = 1) => {
    const reduced = fastPasses && (camera.position.z < -1365 || scale < 1);
    renderer.getDrawingBufferSize(size);
    if (scale < 1 && Math.max(size.x, size.y) > 900) {
      size.multiplyScalar(Math.max(scale, 900 / Math.max(size.x, size.y))).round();
    }
    for (const rt of [raw, first, lens]) rt.setSize(size.x, size.y);
    renderer.setRenderTarget(raw);
    renderer.render(scene, camera);
    u.far.value = camera.far;
    u.focus.value = focus * 0.991;
    u.focusAhead.value = camera.userData.focusAhead ?? 0;
    u.altitude.value = altitude;
    u.lookingUp.value = camera.userData.lookingUp;
    u.proximity.value = camera.userData.proximity;
    u.insideCar.value = !!camera.userData.inside;
    u.worldFromEye.value.setFromMatrix4(camera.matrixWorld);
    if (skyUniforms.headlights.value) u.carFromEye.value.copy(car.matrixWorld).invert().multiply(camera.matrixWorld);
    u.sunShadow.value = sun.shadow.map.texture;
    u.viewToLight.value.multiplyMatrices(sun.shadow.matrix, camera.matrixWorld);
    u.frustum.value.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5]);
    u.px.value.set(1 / size.x, 1 / size.y);
    u.sun.value.copy(sun.position).sub(sun.target.position).transformDirection(camera.matrixWorldInverse);
    for (let i = 0; i < 3; i++) {
      quad.material = (reduced && fastPasses[i]) || passes[i];
      u.frame.value = [raw, first, lens][i].texture;
      renderer.setRenderTarget([first, lens, null][i]);
      renderer.render(quad, flat);
      if (i === 0) drops.draw(renderer, camera, raw.depthTexture, u.px.value);
    }
  };
}
