import { ball, batch, box, cyl, group, mat, ring, shade, tube } from '../../shared/lib.ts';
import { modelRoot } from '../parts.ts';
import * as T from 'three';
import { surface } from '../../shared/accumulation.ts';

// Let the same weather that coats the luggage settle on the top of the
// hat and blanket. Sample the fabric locally so the snow follows the head.
function outdoorFabric(material: T.MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.packDepth = surface;
    shader.vertexShader = 'varying vec3 cloth; varying float upward;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        cloth=position;
        upward=normalize(mat3(modelMatrix)*normal).y;
      `);
    shader.fragmentShader = 'uniform vec4 packDepth; varying vec3 cloth; varying float upward;\n' +
      shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        float fleck=.068*sin(109.*cloth.x+2.3*cos(84.*cloth.z))+.053*sin(135.*cloth.z+1.7*sin(91.*cloth.x))
                    +.04*sin(271.*cloth.x+319.*cloth.z+cloth.y*163.);
        float snow=smoothstep(1.07,1.26,upward+fleck+.74*packDepth.x)*smoothstep(.02,.25,packDepth.x);
        diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.14*packDepth.w),vec3(.74,.84,.95)*(1.+fleck),snow);
        roughnessFactor=mix(roughnessFactor*(1.-.37*packDepth.w),.94,snow);
      `);
  };
}

// Local -Z is forward, just like the Beetle. Keep the joints outside the
// rigid batches so the library and the animated figure share the same meshes.
export function traveler(seated = false) {
  const root = modelRoot('traveler', seated ? '车内坐姿' : '麦黄帽与旧皮包');
  if (seated) root.name = '背包小旅人（车内）';
  const model = travelerBody(root, seated);
  const { head, colors: { hair, felt, band, white } } = model;
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.405;
    ball(head, hair, 0.193 * Math.sin(a), -0.05, 0.175 * Math.cos(a) + 0.023, 0.069, 0.092, 0.058);
    ball(head, hair, 0.19 * Math.sin(a), 0.069 + i * 0.004, -0.18 * Math.cos(a) - 0.026,
      0.071, 0.038, 0.051).rotation.z = 0.16;
  }
  const hat = group(head, 0, 0.112, 0.014);
  hat.rotation.set(0.065, 0, -0.055);
  ball(hat, felt, 0, 0, 0, 0.326, 0.037, 0.312, 36);
  ball(hat, felt, 0, 0.045, 0, 0.251, 0.175, 0.246, 36);
  cyl(hat, band, 0, 0.061, 0, 0.254, 0.056, 0.247, 48);
  ball(hat, band, 0, 0.22, 0, 0.029, 0.013, 0.029);
  // A daisy tucked into the hatband.
  const flower = group(hat, -0.215, 0.091, -0.126);
  flower.rotation.y = 1.04;
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    ball(flower, white, 0.032 * Math.sin(a), 0.032 * Math.cos(a), 0, 0.018, 0.027, 0.012, 12).rotation.z = -a;
  }
  ball(flower, felt, 0, 0, -0.012, 0.024);
  batch(head);

  return model;
}

// Both travelers share their proportions, articulated joints and backpack.
export function travelerBody(root: T.Group, seated: boolean, palette = {
  hat: 0xffba30, band: 0xa35624, scarf: 0xc63720, coat: 0x22726e, trim: 0x12494b,
  blanket: 0x93b4a1, hair: 0x432117,
}) {
  const felt = mat(palette.hat, 0.92), band = mat(palette.band);
  const wool = mat(palette.scarf, 0.95), stripe = mat(0xffdf96);
  const jacket = mat(palette.coat, 0.83), hem = mat(palette.trim), pants = mat(0x344153);
  const leather = mat(0x9d4524, 0.54), dark = mat(0x52291e, 0.54), flap = mat(0xc26732);
  const brass = mat(0xf6bd59, 0.32, 0.58), canvas = mat(palette.blanket);
  const hair = mat(palette.hair, 0.83), skin = mat(0xffbd85), cheeks = mat(0xf68b65);
  const eyes = mat(0x221417, 0.27), white = mat(0xfff4d3);
  if (seated) {
    for (const fabric of [felt, band, skin, wool, hair, jacket, white, cheeks]) {
      fabric.emissive.copy(fabric.color).multiplyScalar(0.32);
    }
  } else for (const fabric of [felt, canvas, jacket]) outdoorFabric(fabric);
  const body = group(root, 0, 0.375);
  const coat = group(body);
  box(coat, jacket, 0, 0.146, 0, 0.346, 0.397, 0.258, 0.108);
  box(coat, hem, 0, 0.004, 0, 0.354, 0.075, 0.266, 0.037);
  for (const y of [0.08, 0.158, 0.236]) ball(coat, brass, 0, y, -0.13, 0.014);
  for (const side of [-1, 1]) {
    const x = side * 0.119;
    tube(coat, dark, [[x, 0.06, 0.113], [x, 0.3, 0.114], [x, 0.34, -0.02],
      [x, 0.236, -0.118], [x * 1.3, 0.087, -0.077]], 0.022);
  }
  // A small version of the roof luggage, with brass clasps and a rolled blanket.
  box(coat, dark, 0, 0.13, 0.178, 0.309, 0.301, 0.145, 0.055);
  box(coat, leather, 0, 0.13, 0.197, 0.295, 0.286, 0.147, 0.051);
  box(coat, flap, 0, 0.208, 0.245, 0.314, 0.134, 0.082, 0.04);
  box(coat, flap, 0, 0.072, 0.27, 0.13, 0.096, 0.034, 0.015);
  box(coat, stripe, 0, 0.093, 0.29, 0.095, 0.011, 0.005);
  cyl(coat, canvas, 0, 0.308, 0.21, 0.056, 0.386).rotation.z = Math.PI / 2;
  for (const side of [-1, 1]) {
    const x = side * 0.096;
    box(coat, dark, x, 0.15, 0.282, 0.039, 0.226, 0.018, 0.009);
    box(coat, brass, x, 0.134, 0.296, 0.053, 0.047, 0.016, 0.006);
    box(coat, dark, x, 0.134, 0.305, 0.032, 0.024, 0.006);
    cyl(coat, dark, x, 0.308, 0.21, 0.059, 0.035).rotation.z = Math.PI / 2;
    ring(coat, hem, side * 0.193, 0.308, 0.21, 0.032, 0.005).rotation.y = Math.PI / 2;
  }
  ball(coat, wool, 0, 0.325, -0.014, 0.212, 0.07, 0.184);
  ball(coat, wool, 0, 0.354, -0.006, 0.199, 0.059, 0.179).rotation.z = 0.12;
  const scarf = group(body, -0.149, 0.33, 0.108);
  scarf.rotation.z = -0.52;
  box(scarf, wool, 0, -0.112, 0, 0.092, 0.256, 0.048, 0.023);
  for (const y of [-0.182, -0.21]) box(scarf, stripe, 0, y, 0, 0.093, 0.012, 0.049);
  batch(coat);

  const head = group(body, 0, 0.54, -0.013);
  ball(head, hair, 0, 0.045, 0.028, 0.25, 0.233, 0.233, 32);
  ball(head, skin, 0, -0.01, -0.041, 0.231, 0.207, 0.211, 32);
  for (const side of [-1, 1]) {
    ball(head, skin, side * 0.222, -0.043, -0.07, 0.046, 0.058, 0.038);
    ball(head, hair, side * 0.205, 0.046, -0.101, 0.044, 0.089, 0.064);
    ball(head, eyes, side * 0.087, -0.034, -0.235, 0.019, 0.032, 0.014);
    ball(head, white, side * 0.087 - 0.004, -0.023, -0.248, 0.006);
    ball(head, cheeks, side * 0.134, -0.082, -0.198, 0.033, 0.016, 0.009).rotation.y = -side * 0.58;
  }
  tube(head, hair, [[-0.034, -0.089, -0.234], [0, -0.101, -0.231], [0.034, -0.089, -0.234]], 0.006, 10);
  const limbs = [-1, 1].map((side) => {
    const arm = group(body, side * 0.184, 0.251);
    arm.rotation.z = side * 0.15;
    // Keep the seated sleeve straight so the driver can reach both grips.
    const elbow = group(arm, 0, -0.115);
    if (seated) {
      ball(arm, jacket, 0, -0.081, 0, 0.071, 0.151, 0.077);
    } else {
      ball(arm, jacket, 0, -0.056, 0, 0.073, 0.118, 0.077);
      ball(elbow, jacket, 0, -0.038, 0, 0.068, 0.096, 0.069);
    }
    cyl(elbow, hem, 0, -0.071, 0, 0.061, 0.041);
    ball(elbow, skin, 0, -0.107, -0.009, 0.052, 0.066, 0.056);
    const leg = group(root, side * 0.092, 0.369);
    cyl(leg, pants, 0, -0.099, 0, 0.067, 0.214, 0.081);
    const shin = group(leg, 0, -0.172);
    ball(shin, pants, 0, -0.021, 0, 0.067, 0.082, 0.069);
    cyl(shin, leather, 0, -0.095, 0, 0.069, 0.105, 0.076);
    cyl(shin, dark, 0, -0.051, 0, 0.081, 0.035);
    const boot = group(shin, 0, -0.128);
    box(boot, dark, 0, -0.05, -0.029, 0.159, 0.038, 0.229, 0.018);
    box(boot, leather, 0, 0.003, -0.029, 0.15, 0.105, 0.219, 0.051);
    for (const z of [-0.066, -0.096]) box(boot, stripe, 0, 0.052, z, 0.076, 0.011, 0.011);
    batch(boot);
    const contact = seated ? null : shade(root, side * 0.092, 0.012, 0, 0.31, 0.41, 0.63);
    if (seated) {
      leg.rotation.x = 1.38;
      shin.rotation.x = -1.13;
      boot.rotation.x = -0.25;
    }
    return { side, arm, elbow, leg, shin, boot, contact };
  });
  root.visible = seated;
  const colors = { hair, felt, band, white, brass, jacket, wool, eyes };
  const braids: { side: number; top: T.Group; tip: T.Group }[] = [];
  return { root, body, coat, head, scarf, limbs, colors, braids };
}

// A brief spiral of sunlit flecks around the traveler. These are particles,
// independent of the traveler's scale so the last few can drift away.
export function scarfWind() {
  const geometry = new T.BufferGeometry();
  const seeds = new Float32Array(36 * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = (i * 0.618034 + 0.13 * i * i) % 1;
  geometry.setAttribute('position', new T.BufferAttribute(seeds, 3));
  const time = { value: 0 };
  const material = new T.ShaderMaterial({
    uniforms: { time }, transparent: true, depthWrite: false,
    vertexShader: `
      uniform float time;
      varying float alpha;
      void main() {
        float t = clamp((time - .25*position.x)/.75, 0., 1.);
        float angle = position.y*6.283 + 5.9*t;
        float radius = (.15+.43*t)*(.75+.51*position.z);
        vec3 p=vec3(cos(angle)*radius, .1+.67*position.x+.58*t, sin(angle)*radius+.18*t);
        vec4 view=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*view;
        alpha=sin(3.14159*t);
        gl_PointSize=clamp((23.+81.*pow(position.z,3.))*alpha/-view.z,1.,26.);
      }`,
    fragmentShader: `
      varying float alpha;
      void main(){
        vec2 p=abs(gl_PointCoord-.5)*2.;
        float glint=1.-smoothstep(.0,.98,p.x+p.y+5.*p.x*p.y);
        float light=.31*(1.-smoothstep(.0,1.,length(p)));
        gl_FragColor=vec4(2.6,1.55,.42,alpha*(glint+light));
      }`,
  });
  const motes = new T.Points(geometry, material);
  motes.frustumCulled = false;
  motes.visible = false;
  return { motes, time };
}

// A single bounded draw for transient sole marks, like the tire ribbons.
// Subdivide each patch so it can follow gravel ruts and curved sandbanks.
export function bootMarks(capacity: number) {
  const geo = new T.BufferGeometry();
  const count = capacity * 5 * 7;
  const position = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage);
  const stamp = new T.BufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position', position);
  geo.setAttribute('stamp', stamp);
  const indices = [];
  for (let k = 0; k < capacity; k++) {
    for (let j = 0; j < 6; j++) {
      for (let i = 0; i < 4; i++) {
        const a = k * 35 + j * 5 + i;
        indices.push(a, a + 5, a + 1, a + 1, a + 5, a + 6);
      }
    }
  }
  geo.setIndex(indices);
  geo.setDrawRange(0, 0);
  const time = { value: 0 };
  const material = new T.ShaderMaterial({
    uniforms: { time, pack: surface },
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: `
      attribute vec4 stamp;
      varying vec4 mark;
      varying float level;
      void main(){
        mark=stamp;
        level=position.y;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec4 mark;
      varying float level;
      uniform float time;
      uniform vec4 pack;
      void main(){
        float x=abs(mark.x), y=mark.y;
        float arch=.013*(1.-smoothstep(.0,.04,abs(y-.032)));
        float edge=length(max(vec2(x-.034+arch,abs(y)-.071),vec2(0.)));
        float sole=1.-smoothstep(.036,.053,edge);
        float tread=smoothstep(.1,.7,cos(142.*y-x*39.));
        float heel=smoothstep(.006,.017,abs(y-.037));
        float rim=1.-smoothstep(.002,.012,abs(edge-.05));
        float age=time-mark.z;
        float opacity=sole*(.36+.19*tread)*(.44+.56*heel);
        vec3 ink=vec3(.16,.071,.043);
        if(mark.w<0.){
          opacity*=-mark.w*(1.-smoothstep(1.,8.,age));
          ink=vec3(.028,.015,.009);
        }else if(mark.w<1.5){
          float dry=smoothstep(-.005,.067,level);
          opacity=(opacity+rim*.14)*(.19+.81*dry)*(1.-smoothstep(1.,5.,age)*(1.-dry));
          ink=mix(ink,vec3(1.11,.94,.74),rim*smoothstep(-.07,.04,y));
        }else{
          ink=vec3(.09,.15,.24);
          opacity*=smoothstep(.18,.53,pack.z);
        }
        gl_FragColor=vec4(ink,opacity);
      }`,
  });
  const mesh = new T.Mesh(geo, material);
  mesh.name = '旅人足迹';
  mesh.frustumCulled = false;
  return { mesh, position, stamp, time };
}
