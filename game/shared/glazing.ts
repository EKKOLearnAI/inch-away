import * as T from 'three';
import { skyShader, skyUniforms } from './sky.ts';

// The lighting HDR belongs to the episode. The windows and mirrors need
// the actual view from the car instead, including the local horizon.
export interface GlazingOptions {
  cabin?: boolean;
  handheld?: boolean;
  landscapeLayer?: number;
  openness?: (s: number) => number;
}

export function glazing(scene: T.Scene, car: T.Group, { handheld, landscapeLayer, openness, cabin }: GlazingOptions) {
  const cube = new T.WebGLCubeRenderTarget(handheld ? 80 : 128, {
    minFilter: T.LinearFilter,
    generateMipmaps: false,
  });
  const probe = new T.CubeCamera(0.12, 800, cube);
  const material = new T.ShaderMaterial({
    name: 'Vehicle glazing',
    defines: cabin ? { OPEN_CABIN: 1 } : {},
    side: T.DoubleSide,
    uniforms: {
      surroundings: { value: cube.texture },
      altitude: { value: 0 },
      ...skyUniforms,
    },
    vertexShader: `
      varying vec3 eye, surfaceNormal, panel;
      varying float inside;
      void main() {
        inside = float(length(modelViewMatrix[3].xyz)<1.1);
        vec4 p=modelViewMatrix*vec4(position,1.);
        panel=position;
        eye=-p.xyz;
        surfaceNormal=normalMatrix*normal;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec3 eye, surfaceNormal, panel;
      varying float inside;
      uniform samplerCube surroundings;
      uniform float rain,rainTime;
      float bead(vec2 uv) {
        vec2 k=floor(uv);
        vec3 seed=fract(sin(dot(k,vec2(41.7,135.3))+vec3(1.,5.,7.))*8732.);
        float phase=fract(rainTime*(.25+seed.z*.16)+seed.y);
        vec2 q=fract(uv)-.5-(seed.xy-.5)*.42;
        q.y+=.135*phase*phase;
        float size=.048+seed.z*.161;
        float rim=1.-smoothstep(.6,1.,length(q*vec2(1.,.87))/size);
        return rim*(.24+smoothstep(-.18,.28,q.y/size))*(1.-phase);
      }
      uniform float altitude;
      ${skyShader}
      void main(){
        vec3 n=normalize(surfaceNormal);
        vec3 v=normalize(eye);
        vec3 ray=normalize((vec4(reflect(-v,n),0.)*viewMatrix).xyz);
        vec4 local=textureCube(surroundings,ray);
        vec3 outside=local.rgb;
        if(local.a<1.){
          vec3 skyTint=skyLight(ray);
          outside+=min(skyTint,vec3(1.15))*(1.-local.a);
        }
        float grazing=pow(1.-abs(dot(v,n)),4.);
        vec3 interior=mix(vec3(.009,.016,.013),vec3(.009,.015,.022),altitude);
        vec3 reflection=outside*vec3(.82,.94,1.)*(.115+.35*grazing);
        vec3 color=interior+reflection;
        if(rain>0.) {
          vec2 uv=vec2(panel.x+panel.z,panel.y);
          float wet=bead(uv*17.2)+.53*bead(uv*32.3);
          color+=rain*wet*vec3(.17,.209,.25);
        }
        float alpha=1.;
        #ifdef OPEN_CABIN
          // The chrome wing mirrors share this batch but have an opaque backing.
          if(abs(panel.x)<.78) {
            alpha=mix(.22,.59,grazing);
            if(inside>.5) alpha=.045+rain*.07;
            color*=1.65;
          }
        #endif
        gl_FragColor=vec4(color,alpha);
      }`,
  });
  let elapsed = 0,
    face = 0,
    previousLayer = -1,
    lastLight = -1;
  const last = new T.Vector3(Infinity, Infinity, Infinity);
  const order = [4, 0, 5, 1, 2, 3];
  // Refresh all faces only on scene changes or a cut. During driving spread
  // the work over multiple frames, keeping the probe aligned to world axes.
  function reflect(renderer, dt) {
    const open = openness?.(-car.position.z) ?? 0;
    material.uniforms.altitude.value = open;
    const layer = open >= 0.99 && landscapeLayer != null ? landscapeLayer : 0;
    elapsed += dt;
    const shift = last.distanceToSquared(car.position);
    const cut =
      lastLight !== scene.userData.lightVersion ||
      shift > 16 ||
      layer !== previousLayer ||
      (!dt && shift > 0.00001);
    if (!cut && elapsed < (handheld ? 0.065 : 0.035)) return;
    if (!cut && shift < 0.000001) return;
    elapsed = 0;
    last.copy(car.position);
    lastLight = scene.userData.lightVersion;
    previousLayer = layer;
    probe.layers.set(layer);
    if (layer === 0) probe.layers.enable(4); // Simplified forest reflections only.
    const range = 800 - 720 * T.MathUtils.smoothstep(-last.z, 1390, 1431);
    if ((probe.children[0] as T.PerspectiveCamera).far !== range)
      for (const face of probe.children as T.PerspectiveCamera[]) {
        face.far = range;
        face.updateProjectionMatrix();
      }
    probe.position.copy(last);
    probe.position.y += 1.02;
    const visible = car.visible,
      background = scene.background,
      pending = renderer.shadowMap.needsUpdate;
    const target = renderer.getRenderTarget(),
      alpha = renderer.getClearAlpha();
    try {
      car.visible = false;
      scene.background = null;
      renderer.setClearAlpha(0);
      renderer.shadowMap.needsUpdate = false;
      if (cut) probe.update(renderer, scene);
      else {
        const i = order[face];
        face = (face + 1) % 6;
        probe.updateMatrixWorld();
        renderer.setRenderTarget(cube, i);
        renderer.render(scene, probe.children[i]);
      }
    } finally {
      renderer.setRenderTarget(target);
      renderer.setClearAlpha(alpha);
      scene.background = background;
      renderer.shadowMap.needsUpdate = pending;
      car.visible = visible;
    }
  }
  return { material, reflect };
}
