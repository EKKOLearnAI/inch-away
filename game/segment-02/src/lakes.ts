import { mirrorView } from '../../shared/mirror.ts';
import * as T from 'three';
import { geometry, mesh, rand, setSeed, smooth } from './lib.ts';
import { lakes, lakeDistance } from './highlands.ts';
import { surfaceHeight } from './foothills.ts';
import { skyShader, skyUniforms } from './sky.ts';
import { shadeMap } from './relief.ts';
import { bay } from '../../segment-03/src/route.ts';
import { springs } from '../../segment-03/src/springs.ts';

// Only large landscape features belong in the reflection. Use a different
// layer to avoid rendering the water into itself or duplicating roadside VFX.
export const reflectionLayer = 1;

// Mipped, repeatable slope samples keep distant ripples below the pixel scale.
export function windTexture() {
  const size = 256;
  const data = new Uint8Array(size * size * 2);
  for (let i = 0; i < data.length; i++) data[i] = rand(0, 256);
  const tex = new T.DataTexture(data, size, size, T.RGFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function lakeMesh(lake) {
  const p = [],
    depth = [],
    indices = [],
    tiles = new Map();
  const cols = Math.ceil(lake.rx * 3.6),
    rows = Math.ceil(lake.rz * 3.0);
  for (let j = 0; j <= rows; j++) {
    const z = lake.z + j - rows / 2;
    for (let i = 0; i <= cols; i++) {
      const x = lake.x + i - cols / 2;
      const k = p.length / 3;
      const d = lakeDistance(x, z, lake);
      p.push(x, lake.y, z);
      depth.push(d < 1.3 ? lake.y - surfaceHeight(x, z) : -4);
      if (d < 1.19 && depth[k] > -0.8) {
        const key = Math.floor(i / 12) + Math.floor(j / 12) * cols;
        if (!tiles.has(key)) tiles.set(key, new T.Box3());
        tiles.get(key).expandByPoint(new T.Vector3(x, lake.y, z));
      }
      if (i && j && d < 1.23) indices.push(k - cols - 2, k - 1, k, k - cols - 2, k, k - cols - 1);
    }
  }
  const g = geometry(p, indices);
  g.setAttribute('waterDepth', new T.Float32BufferAttribute(depth, 1));
  return { g, tiles: [...tiles.values()].map((box) => box.expandByScalar(1.7)) };
}

const vertexShader = `
  attribute float waterDepth;
  varying vec3 wp;
  varying float depthBelow;
  varying vec4 projected;
  uniform mat4 projector;
  void main(){
    wp=position;
    depthBelow=waterDepth;
    projected=projector*vec4(position,1.);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;

const fragmentShader = `
  uniform sampler2D wind, reflection, shadeMap, stones;
  uniform float time, mirrorAmount;
  const float altitude=1.;
  ${skyShader}
  varying vec3 wp;
  varying float depthBelow;
  varying vec4 projected;
  vec2 gust(vec2 p){
    return texture2D(wind,p/256.).rg-.5;
  }
  #ifdef SPRING_COUNT
    uniform vec3 outlets[SPRING_COUNT];
    // The outwash alters the reflected scene as well as the water colour.
    // Outward-moving foam breaks up in the cross wind near the margin.
    void plunge(vec2 p,vec3 outlet,inout vec2 wave,inout vec2 froth){
      vec2 delta=(p-outlet.xy)/outlet.z;
      float r=length(delta);
      if(r>13.)return;
      vec2 radial=delta/max(.08,r);
      vec2 drift=gust(delta*.91-vec2(.27,.12)*time);
      float reach=length(delta*vec2(.87,1.17)+.87*drift);
      float crest=reach*4.8-5.7*time+3.2*drift.x;
      float churn=1.-smoothstep(1.,10.,reach);
      wave+=churn*(.49*radial*sin(crest)+.61*drift+wave*.83);
      vec2 eddy=gust(4.1*delta+drift*2.-radial*sin(crest)-vec2(.48,.32)*time);
      float lip=1.-smoothstep(.56,2.68,reach+.77*eddy.x);
      float foam=smoothstep(.28,.7,eddy.y+.37*sin(crest)+drift.y*.56);
      froth.x+=churn;
      froth.y+=mix(foam*churn,.77+.39*eddy.y,lip);
    }
  #endif
  void main(){
    vec3 eye=normalize(cameraPosition-wp);
    float depth=max(0.,depthBelow);
    // Break up reflections with intersecting wave trains. The wind and wave
    // phase are anchored in world space so they do not follow camera motion.
    vec2 p=wp.xz;
    vec2 flow=gust(p*.085+time*vec2(.06,-.04));
    vec2 chord=mat2(.93,.37,-.37,.93)*p;
    vec2 wave=gust(chord*vec2(.54,2.1)+vec2(-.23,.75)*time);
    wave+=.62*gust(p*vec2(2.1,.76)+vec2(.96,-.27)*time);
    wave+=.49*gust(chord*vec2(1.58,6.4)+vec2(-.48,1.63)*time);
    wave*=(.85+.92*flow.x)*smoothstep(.0,.72,depth+.12);
    #ifdef SPRING_COUNT
      vec2 froth=vec2(0.);
      for(int i=0;i<SPRING_COUNT;i++)plunge(p,outlets[i],wave,froth);
    #endif
    vec3 N=normalize(vec3(.044*wave.x,1.,.061*wave.y));
    vec3 ray=reflect(-eye,N);
    vec2 uv=.5+.5*projected.xy/max(.001,projected.w);
    vec2 offset=vec2(.006,.020)*wave;
    vec2 samplePoint=clamp(uv+offset,.004,.996);
    vec2 blur=vec2(.0007,.003);
    vec4 image=.5*texture2D(reflection,samplePoint)
              +.25*(texture2D(reflection,samplePoint-blur)+texture2D(reflection,samplePoint+blur));
    vec3 sun=solarDir;
    float alignment=max(0.,dot(ray,sun));
    vec3 reflected=image.rgb;
    if(image.a<.99) reflected+=(1.-image.a)*min(vec3(.82),skyLight(ray))*.79;
    reflected=mix(vec3(.051,.112,.145),reflected,smoothstep(.15,1.55,depth));
    reflected=mix(vec3(.086,.177,.25),reflected,mirrorAmount);
    // A thin sunlit mineral shelf gives way to dark blue-green glacial water.
    float bed=texture2D(stones,p*.19).g;
    float shelf=exp(-depth*.64);
    float occlusion=texture2D(shadeMap,(p+vec2(192.,960.))/vec2(384.,768.)).r;
    vec3 deep=vec3(.005,.091,.104)+flow.y*vec3(.003,.014,.016);
    if(wp.z < -1080.) deep=vec3(.004,.157,.193)+flow.y*vec3(.001,.029,.038);
    vec3 shallow=vec3(.038,.261,.213)*(.72+1.7*bed);
    bool bay=wp.z < -1295.;
    if(bay){
      vec2 toIsland=(p-vec2(67.,-1404.))*vec2(.049,.064);
      float shade=exp(-dot(toIsland,toIsland));
      float pool=smoothstep(-1414.,-1358.,p.y+8.*flow.x);
      deep=mix(vec3(.001,.084,.118),vec3(.003,.239,.263),pool);
      deep*=1.+.29*flow.y-.68*shade;
      shallow=vec3(.031,.493,.349)*(.83+1.7*bed);
    }
    vec3 water=mix(deep,shallow,shelf);
    water=mix(vec3(.14,.116,.078)*(.52+2.6*bed),water,smoothstep(.0,.65,depth));
    float facing=clamp(dot(eye,N),0.,1.);
    float fresnel=.088+.83*pow(1.-facing,4.25);
    if(bay) fresnel*=.91;
    vec3 color=mix(water,reflected*vec3(.75,.94,.97),fresnel);
    color*=mix(.38,1.,occlusion)*(.75+.25*smoothstep(.0,.44,depth));
    color+=vec3(.94,.96,.98)*.32*directSun*(1.-atmosphere.x)*pow(alignment,490.);
    if(bay){
      float glitter=smoothstep(.26,.51,wave.y+.32*wave.x);
      float gap=pow(max(0.,dot(ray,normalize(vec3(-.64,.195,-1.)))),57.);
      vec3 glint=vec3(1.73,1.12,.43)*directSun*(1.-atmosphere.x);
      color+=glint*(.011+glitter*glitter*.96)*gap;
      color+=vec3(.02,.08,.09)*smoothstep(.49,.94,reflected.g);
    }
    #ifdef SPRING_COUNT
      color=mix(color,vec3(.07,.51,.49),froth.x*.44);
      color=mix(color,vec3(.89,1.27,1.31)*(1.-.48*atmosphere.x),froth.y);
    #endif
    gl_FragColor=vec4(color,1.);
  }`;

export { mirrorView };

export function glacialLakes(scene, renderer, handheld, maps) {
  setSeed(34124);
  const mirror = new T.PerspectiveCamera();
  mirror.layers.set(reflectionLayer);
  const wind = { value: windTexture() },
    clock = { value: 0 };
  const frustum = new T.Frustum(),
    view = new T.Matrix4();
  const basins = lakes.map((lake) => {
    const target = new T.WebGLRenderTarget(1, 1);
    const uniforms: Record<string, T.IUniform> = {
      ...skyUniforms,
      wind,
      shadeMap,
      time: clock,
      stones: { value: maps.mossy_rock_diff },
      mirrorAmount: { value: 0 },
      projector: { value: new T.Matrix4() },
      reflection: { value: target.texture },
    };
    const surface = new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader });
    if (lake === bay) {
      surface.defines.SPRING_COUNT = springs.length;
      uniforms.outlets = {
        value: springs.map(({ impact, width }) => new T.Vector3(impact.x, impact.z, Math.sqrt(width / 3))),
      };
    }
    const { g, tiles } = lakeMesh(lake);
    const item = mesh(scene, g, surface, 0, 0, 0, false);
    item.name = 'Glacial lake';
    item.userData.segment = lake === bay ? '03' : '02';
    return { lake, target, uniforms, tiles };
  });
  const reflectedView = new T.Matrix4();
  let lastTime = -Infinity,
    lastLight;
  return (camera, dt) => {
    clock.value += dt;
    camera.updateMatrixWorld();
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    // Keep ripples and impact foam on the main clock. At a stationary
    // viewpoint only the blurred reflection can reuse the preceding frame.
    if (
      dt > 0 &&
      clock.value - lastTime < 1 / 30 - 0.001 &&
      lastLight === scene.userData.lightVersion &&
      reflectedView.equals(view)
    )
      return;
    reflectedView.copy(view);
    lastTime = clock.value;
    lastLight = scene.userData.lightVersion;
    frustum.setFromProjectionMatrix(view);
    const prev = renderer.getRenderTarget(),
      bg = scene.background;
    const pending = renderer.shadowMap.needsUpdate,
      alpha = renderer.getClearAlpha();
    let rendering = false;
    try {
      for (const { lake, target, tiles, uniforms } of basins) {
        let distance = Infinity;
        for (const box of tiles) {
          if (frustum.intersectsBox(box))
            distance = Math.min(distance, box.distanceToPoint(camera.position));
        }
        uniforms.mirrorAmount.value = 1 - smooth(93, 143, distance);
        if (camera.position.y <= lake.y || distance >= 143) continue;
        if (!rendering) {
          rendering = true;
          scene.background = null;
          renderer.setClearAlpha(0);
          renderer.shadowMap.needsUpdate = false;
        }
        const length = handheld ? 384 : 672;
        target.setSize(
          Math.round(length * Math.min(1, camera.aspect)),
          Math.round(length / Math.max(1, camera.aspect)),
        );
        mirrorView(mirror, camera, lake.y, uniforms.projector.value);
        renderer.setRenderTarget(target);
        renderer.render(scene, mirror);
      }
    } finally {
      if (rendering) {
        renderer.setRenderTarget(prev);
        renderer.shadowMap.needsUpdate = pending;
        renderer.setClearAlpha(alpha);
        scene.background = bg;
      }
    }
  };
}
