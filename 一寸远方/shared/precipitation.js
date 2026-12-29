import * as T from 'three';
import { skyUniforms } from './sky.js';

// One instanced draw, composited between atmospheric lighting and the lens.
// Sample the scene depth so a drop behind a tree, the car or a ridge stays hidden.
export function precipitation(handheld) {
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const u = {
    fogExtinction: skyUniforms.fogExtinction,
    seconds: { value: 0 },
    drift: { value: 0 },
    windTravel: { value: 0 },
    snow: { value: false },
    sceneDepth: { value: null },
    px: { value: null },
    power: { value: 0 },
  };
  const particles = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      vertexShader: `
      uniform vec2 px;
      uniform float seconds,drift,power,windTravel,fogExtinction;
      uniform bool snow;
      varying vec2 shape;
      varying float opacity;
      vec3 seed(float p){
        vec3 a=fract(p*vec3(.1031,.1030,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.xxy+a.yzz)*a.zyx);
      }
      void main(){
        float i=float(gl_InstanceID);
        vec3 start=seed(i+.7);
        vec3 r=seed(i+39.19);
        float fall=snow?1.13:16.;
        vec2 breeze=vec2(.46+.26*r.x,-.19-.14*r.z);
        float vertical=-fall*(.65+r.y*.62);
        vec3 velocity=vec3(breeze.x*drift,vertical,breeze.y*drift);
        vec3 pos=start*vec3(32.,23.,32.)+vec3(breeze.x*windTravel,vertical*seconds,breeze.y*windTravel);
        if(snow) {
          // Different sizes drift at different rates, with a slower shared gust.
          pos.xz+=(.16+.28*r.y)*sin((vec2(1.4,1.06)+r.xz*.89)*seconds+r.xz*26.);
          pos.x+=.22*sin(.84*seconds+start.y*3.3);
        }
        // Wrap around the camera in world coordinates, without sliding
        // across the frame when the player pans or moves forward.
        vec3 span=vec3(32.,23.,32.);
        pos=mod(pos-cameraPosition+span*.5,span)-span*.5;
        vec3 eye=mat3(viewMatrix)*pos;
        float z=-eye.z;
        vec3 flow=mat3(viewMatrix)*velocity;
        vec2 along=normalize(flow.xy+eye.xy*flow.z/max(.2,z)+vec2(.001));
        float nearFlake=snow?1.-smoothstep(1.2,4.8,z):0.;
        float width=snow?(.008+.023*r.x*r.x)*(1.+.49*nearFlake):(.0013+.0025*r.x);
        width=max(width,z*px.y*(snow?2.4:1.44)/projectionMatrix[1][1]);
        float halfLen=snow?width:(.045+.087*r.z)*(.67+r.y*.56);
        if(!snow)halfLen=min(halfLen,z*.051);
        eye.xy+=along*halfLen*position.y+vec2(along.y,-along.x)*position.x*width;
        shape=position.xy;
        opacity=smoothstep(.58,2.2,z)*(1.-smoothstep(8.,15.7,length(pos)));
        opacity*=(snow?.92-.48*nearFlake:.38)*(.29+.71*r.z)*(.53+.63*power);
        if(!snow)opacity*=mix(.48,1.,smoothstep(1.2,4.,z));
        opacity*=exp(-fogExtinction*max(0.,length(pos)-5.));
        gl_Position=projectionMatrix*vec4(eye,1.);
      }`,
      fragmentShader: `
      uniform sampler2D sceneDepth;
      uniform vec2 px;
      uniform bool snow;
      varying vec2 shape;
      varying float opacity;
      void main(){
        if(gl_FragCoord.z>=texture2D(sceneDepth,gl_FragCoord.xy*px).r) discard;
        float a=1.-smoothstep(snow?.04:.01,1.,dot(shape,shape));
        if(!snow) a*=.84-.44*shape.y;
        gl_FragColor=vec4(snow?vec3(1.28,1.42,1.63):vec3(.66,.81,1.),opacity*a);
      }`,
    }),
  );
  particles.frustumCulled = false;
  const count = handheld ? 16200 : 24000;
  return {
    update(dt, settings) {
      const { preset, intensity, wind } = settings;
      u.seconds.value += dt;
      u.snow.value = preset === 'snow';
      u.drift.value = wind * (u.snow.value ? 0.36 : 1);
      u.windTravel.value += dt * u.drift.value;
      u.power.value = ['rain', 'snow', 'storm'].includes(preset) ? intensity / 100 : 0;
      geometry.instanceCount = Math.round(count * u.power.value * (u.snow.value ? 0.49 : 1));
    },
    draw(renderer, camera, depth, px) {
      if (!geometry.instanceCount) return;
      u.sceneDepth.value = depth;
      u.px.value = px;
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(particles, camera);
      renderer.autoClear = clear;
    },
  };
}
