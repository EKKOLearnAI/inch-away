import * as T from 'three';
import type { Door } from './segments.ts';
import type { Ride } from '../shared/motion.ts';
import type { Walker } from './walking.ts';

import { smooth, vec } from '../shared/lib.ts';
import { skyShader, skyUniforms } from '../shared/sky.ts';
import { localPoint, radius, centre, rise, fits } from './passage.ts';
import { arch, fire } from './arch.ts';

type PaintBank = (door: Door, camera: T.PerspectiveCamera, paint: () => void) => void;

const panel = `
  varying vec2 at;
  varying vec3 wp;
  void main(){
    at=uv*2.-1.;
    vec4 world=modelMatrix*vec4(position,1.);
    wp=world.xyz;
    gl_Position=projectionMatrix*viewMatrix*world;
  }`;
const windowShader =
  skyShader +
  `
  varying vec2 at;
  varying vec3 wp;
  uniform sampler2D beyond,rangeMap;
  uniform vec3 tint;
  uniform float time,nearby,woods;
  void main(){
    float r=length(at);
    if(r>1.)discard;
    float a=atan(at.y,at.x);
    float edge=smoothstep(.48,.998,r);
    float wave=sin(31.*r-2.3*time+3.*sin(4.*a+time));
    vec2 uv=at*.5+.5-at*(.002+.022*edge)*wave*edge;
    vec3 land=texture2D(beyond,uv).rgb;
    float z=texture2D(rangeMap,uv).x;
    vec3 ray=normalize(wp-cameraPosition);
    vec3 sky=skyLight(ray);
    vec3 haze=mix(sky,vec3(.103,.21,.148),woods);
    vec3 view=mix(land,haze,min(.83,z*z*(.23+woods*.76)));
    view=mix(view,sky,smoothstep(.9998,1.,z));
    view=mix(view,tint,.009+.04*edge);
    float caustic=.56+.44*sin(27.*a+time*2.9+sin(a*9.-time*2.)*3.);
    float stream=pow(edge,3.)*(.08+.11*wave+.35*caustic)+.011*exp(-3.*r*r);
    view+=tint*(stream+nearby*.14);
    view+=vec3(1.,.55,.16)*(4.3*exp(-47.*(1.-r))+.34*pow(edge,5.));
    gl_FragColor=vec4(view,1.);
  }`;
const glowShader = `
  varying vec2 at;
  uniform float time,nearby,fade;
  uniform vec3 tint;
  void main(){
    vec2 p=at*1.48;
    float r=length(p),d=abs(r-.99),a=atan(p.y,p.x);
    float ray=.5+.5*sin(18.*a-time+1.89*sin(7.*a+time));
    float flame=(.08+.22*ray)*exp(-8.*d);
    float lace=abs(r-1.16+.043*sin(5.*a-time)+.026*cos(9.*a+1.3*time));
    float band=pow(.5+.5*cos(5.*a-1.8*time),3.)*.83*exp(-169.*lace);
    vec3 aura=vec3(1.,.53,.13)*(1.16*exp(-106.*d)+.38*exp(-13.*d)+band);
    vec2 s=(p-vec2(0.,1.049))*vec2(1.,.94);
    float spark=exp(-8.*length(s))+.38*exp(-44.*min(abs(s.x),abs(s.y))-6.*length(s));
    aura+=vec3(1.,.69,.26)*spark*1.6;
    gl_FragColor=vec4((aura+flame*tint)*fade*(.88+.9*nearby),1.);
  }`;

// One off-axis camera sees only the rectangle at the far door. The door
// itself is the near clip plane, so nobody sees the road behind it.
export function portals(
  scene: T.Scene, renderer: T.WebGLRenderer, camera: T.PerspectiveCamera,
  road: typeof import('./road.ts'), handheld: boolean, capture: boolean,
) {
  const root = new T.Group();
  root.name = '星芒传送门';
  scene.add(root);
  const size = capture ? 544 : handheld ? 224 : 320;
  const target = new T.WebGLRenderTarget(size, size, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    depthTexture: new T.DepthTexture(size, size, T.UnsignedIntType),
  });
  const remote = new T.PerspectiveCamera();
  remote.layers.enable(2);
  const clip = new T.Matrix4(),
    frustum = new T.Frustum(),
    bounds = new T.Sphere(vec(), 4.36);
  const colours = { '01': 0xf8a44e, '02': 0x8adff8, '03': 0x80c7ff, '04': 0x82ffc2, '05': 0x87e5ff };
  const u = {
    ...skyUniforms,
    beyond: { value: target.texture },
    rangeMap: { value: target.depthTexture },
    time: { value: 0 },
    extent: { value: 720 },
    nearby: { value: 0 },
    fade: { value: 1 },
    woods: { value: 0 },
    tint: { value: new T.Color() },
  };
  const trim = arch(root);
  const face = new T.Mesh(
    new T.PlaneGeometry(2 * radius, 2 * rise),
    new T.ShaderMaterial({
      uniforms: u,
      vertexShader: panel,
      fragmentShader: windowShader,
    }),
  );
  face.name = '门中远景';
  root.add(face);
  const glow = new T.Mesh(
    new T.PlaneGeometry(2.96 * radius, 2.96 * rise),
    new T.ShaderMaterial({
      uniforms: u,
      vertexShader: panel,
      fragmentShader: glowShader,
      side: T.DoubleSide,
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
    }),
  );
  glow.position.z = 0.22;
  glow.renderOrder = 8;
  root.add(glow);
  fire(root, u);
  root.traverse((o) => {
    o.layers.set(5);
    if (!(o instanceof T.Mesh) || o.material.transparent) return;
    const mat = o.material;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.appear = u.fade;
      shader.fragmentShader =
        'uniform float appear;\n' +
        shader.fragmentShader.replace(
          /void main\s*\(\s*\)\s*\{/,
          'void main(){if(appear<1. && appear<=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837)))))discard;',
        );
    };
  });
  camera.layers.enable(5);

  // The first glimpse of a bank can upload dozens of buffers at once.
  // Use the actual portal frustum and target before the rim fades in,
  // drawing a few distinct geometries each frame. Layer 30 is temporary:
  // keep the lights and restore all masks before drawing the main camera.
  const uploaded = new WeakSet<T.BufferGeometry>();
  const prepared = new Set<string>();
  function warmBank(key: string) {
    const layer = 30;
    const changed: T.Object3D[] = [];
    const mask = remote.layers.mask;
    let count = 0;
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(remote.projectionMatrix, remote.matrixWorldInverse));
    try {
      scene.traverseVisible((obj: T.Object3D) => {
        if (!obj.layers.test(remote.layers) || obj.layers.isEnabled(layer)) return;
        if (!(obj instanceof T.Light)) {
          if (count >= 4 || !(obj instanceof T.Mesh || obj instanceof T.Points || obj instanceof T.Line)) return;
          if (uploaded.has(obj.geometry) || (obj.frustumCulled && !frustum.intersectsObject(obj))) return;
          uploaded.add(obj.geometry);
          count++;
        }
        obj.layers.enable(layer);
        changed.push(obj);
      });
      if (!count) {
        prepared.add(key);
        return;
      }
      previous = '';
      remote.layers.set(layer);
      renderer.render(scene, remote);
    } finally {
      remote.layers.mask = mask;
      for (const obj of changed) obj.layers.disable(layer);
    }
  }

  function look(door: Door, eye: ReturnType<typeof localPoint>, prepare: PaintBank, warm = false) {
    const { source, target: out, sign } = door;
    const y = camera.position.y - road.height(source.x, source.z) - centre;
    const x = sign * eye.x,
      d = sign * eye.z;
    remote.rotation.y = out.yaw + (sign < 0 ? Math.PI : 0);
    remote.position.set(x, y, d).applyQuaternion(remote.quaternion);
    remote.position.x += out.x;
    remote.position.z += out.z;
    remote.position.y += road.height(out.x, out.z) + centre;
    remote.near = d;
    remote.far = d + (door.to === '01' || door.to === '04' ? 84 : 1100);
    remote.projectionMatrix.makePerspective(-radius - x, radius - x, rise - y, -rise - y, d, remote.far);
    remote.projectionMatrixInverse.copy(remote.projectionMatrix).invert();
    remote.updateMatrixWorld(true);
    const old = renderer.getRenderTarget(),
      dirty = renderer.shadowMap.needsUpdate;
    try {
      renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(target);
      prepare(door, remote, () => warm ? warmBank(door.key) : renderer.render(scene, remote));
    } finally {
      renderer.setRenderTarget(old);
      renderer.shadowMap.needsUpdate = dirty;
    }
  }

  const viewport = new T.Vector2();
  const pulse = new T.Vector4();
  let elapsed = 0,
    previous = '',
    after = 0;
  function update(ride: Ride | Walker, dt: number, prepare: PaintBank) {
    u.time.value += dt;
    elapsed += dt;
    if (!dt) after = 0;
    if ('transfer' in ride && ride.transfer) {
      after = 0.32;
      ride.transfer = null;
    } else after = Math.max(0, after - dt);
    pulse.set(0.5, 0.5, smooth(0.0, 0.32, after), u.time.value);
    root.visible = false;
    const door = road.itinerary.at(ride.z).doors.find((d) => Math.abs(d.source.z - ride.z) < 92);
    if (!door) return false;
    const { source, sign } = door;
    const car = localPoint(source, ride.x, ride.z);
    const gap = sign * car.z;
    if (gap < -0.01) return false;
    const eye = localPoint(source, camera.position.x, camera.position.z);
    const facing = sign * eye.z;
    const approach = 'stride' in ride ? 0 : ride.speed * sign * Math.cos(ride.yaw - source.yaw);
    if (gap >= 65) {
      if (dt && !capture && approach > 0 && facing > 0 && !prepared.has(door.key)) look(door, eye, prepare, true);
      return false;
    }
    const near = 1 - smooth(0, 3.65, gap);
    u.nearby.value = near;
    root.position.set(source.x, road.height(source.x, source.z) + centre, source.z);
    root.rotation.y = source.yaw + (sign < 0 ? Math.PI : 0);
    // Only an actual approach should fill the screen. A driver who parks
    // at the threshold can still see, steer and back away.
    if (fits(car.x, ride.yaw - source.yaw)) {
      const amount = (1 - smooth(0.02, 1.4, gap)) * smooth(0.06, 1.05, approach);
      pulse.z = Math.max(pulse.z, amount);
    }
    const point = vec(ride.x, ride.elevation + 0.96, ride.z).project(camera);
    pulse.x = camera.userData.inside ? 0.5 : 0.5 + 0.5 * point.x;
    pulse.y = camera.userData.inside ? 0.5 : 0.5 + 0.5 * point.y;
    const fade = (1 - smooth(46, 65, gap)) * smooth(0.12, 1.48, Math.abs(facing));
    if (!fade) return !!pulse.z;
    bounds.center.copy(root.position);
    frustum.setFromProjectionMatrix(
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    if (!frustum.intersectsSphere(bounds)) return !!pulse.z;
    u.fade.value = fade;
    u.extent.value = renderer.getDrawingBufferSize(viewport).y;
    u.woods.value = Number(door.to === '04' || door.to === '01');
    u.tint.value.setHex(colours[door.to]);
    trim.material.color
      .setRGB(4, 2.13, 0.63)
      .multiplyScalar(0.88 + near * 0.8 + 0.11 * Math.sin(u.time.value * 2.6));
    root.visible = true;
    face.visible = facing > 0.12;
    // The rear of a gate is open so the chase camera can follow the car
    // through without a second view of its own roof.
    if (
      face.visible &&
      (previous !== door.key || !dt || capture || elapsed > (gap > 25 ? 0.16 : handheld ? 0.094 : 0.058))
    ) {
      look(door, eye, prepare);
      elapsed = 0;
      previous = door.key;
    }
    return true;
  }
  return { update, pulse, root };
}
