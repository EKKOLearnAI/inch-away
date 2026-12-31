import { DataTexture, LinearFilter, MathUtils, RepeatWrapping, Vector2 } from 'three';
const { smoothstep } = MathUtils;

// A rolling patch of world-space roots. Only roots touched by the car or
// still oscillating are simulated. Each texel spans 12.5 cm, independent of
// the number of blades in a clump or the order of the visible instances.
const size = 128, density = 8, span = size / density;
const data = new Uint8Array(size * size * 4);
const field = new DataTexture(data, size, size);
field.wrapS = field.wrapT = RepeatWrapping;
field.minFilter = field.magFilter = LinearFilter;
const center = new Vector2();
const cells = new Map();
let lastYaw = 0, settling = 0;

// A unilateral contact can push a stem farther over, never pull it back
// through the chassis. Wheels leave a slowly relaxing set in the stem.
function step(x, z, yaw, wheels, dt, parked) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const carX = parked?.x ?? x, carZ = parked?.z ?? z;
  const cx = Math.floor(carX * density), cz = Math.floor(carZ * density);
  const release = Math.exp(-dt * 2.7);
  for (const cell of cells.values()) cell.load = 0;
  for (let j = cz - 18; j <= cz + 18; j++) {
    const dz = (j + 0.5) / density - carZ;
    if (Math.abs(carZ + dz - z) > 7.75) continue;
    for (let i = cx - 18; i <= cx + 18; i++) {
      const dx = (i + 0.5) / density - carX;
      if (Math.abs(carX + dx - x) > 7.75) continue;
      const u = dx * c - dz * s, v = -dx * s - dz * c;
      const a = Math.max(0, Math.abs(u) - 0.30);
      const b = Math.max(0, Math.abs(v) - 1.16);
      if (a * a + b * b >= 0.74 ** 2) continue;
      const edge = Math.sqrt(a * a + b * b);
      const tyre = (1 - smoothstep(Math.abs(Math.abs(u) - wheels.x), 0.06, 0.16)) *
        (1 - smoothstep(Math.abs(Math.abs(v) - wheels.y), 0.09, 0.24));
      const load = Math.max(tyre, 0.96 * (1 - smoothstep(edge, 0.24, 0.74)));
      const k = ((j & (size - 1)) * size + (i & (size - 1))) * 4;
      let cell = cells.get(k);
      if (!cell) {
        cell = { tilt: 0, velocity: 0, set: 0, x: carX + dx, z: carZ + dz };
        cells.set(k, cell);
      }
      // Use the incoming face normal. A front corner parts the grass
      // diagonally. A stem under a parked wheel stays pinned when reversing.
      if (cell.tilt < 0.03 && load > cell.tilt) {
        const side = Math.sign(u) * (a + 0.22 * Math.abs(u));
        const end = Math.sign(v) * b;
        const length = Math.hypot(side, end) || 1;
        cell.xDir = (side * c - end * s) / length;
        cell.zDir = (-side * s - end * c) / length;
      }
      cell.load = load;
      cell.set = Math.max(cell.set, tyre);
    }
  }
  // The traveler parts a much narrower strip than the car. A boot leaves
  // a light set, while taller flowers brushed by the coat spring back.
  if (parked) {
    const ix = Math.floor(x * density), iz = Math.floor(z * density);
    for (let j = iz - 4; j <= iz + 4; j++) {
      for (let i = ix - 4; i <= ix + 4; i++) {
        const dx = (i + 0.5) / density - x, dz = (j + 0.5) / density - z;
        const d = Math.hypot(dx, dz);
        if (d >= 0.51) continue;
        const k = ((j & (size - 1)) * size + (i & (size - 1))) * 4;
        let cell = cells.get(k);
        if (!cell) {
          cell = { tilt: 0, velocity: 0, set: 0, load: 0, x: x + dx, z: z + dz };
          cells.set(k, cell);
        }
        if (cell.tilt < 0.03) {
          cell.xDir = dx / (d || 1);
          cell.zDir = dz / (d || 1);
        }
        cell.load = Math.max(cell.load, 0.86 * (1 - smoothstep(d, 0.1, 0.51)));
        cell.set = Math.max(cell.set, 0.43 * (1 - smoothstep(d, 0.05, 0.18)));
      }
    }
  }
  for (const [k, cell] of cells) {
    // Don't let the trailing edge release the root while the bent part
    // of the stalk is still pinned underneath the car.
    if (cell.tilt > 0.2 && cell.load < cell.tilt) {
      const dx = cell.x + cell.xDir * 0.54 * cell.tilt - carX;
      const dz = cell.z + cell.zDir * 0.54 * cell.tilt - carZ;
      const side = Math.max(0, Math.abs(dx * c - dz * s) - 0.30);
      const end = Math.max(0, Math.abs(dx * s + dz * c) - 1.16);
      const hold = 0.96 * (1 - smoothstep(Math.sqrt(side * side + end * end), 0.24, 0.49));
      cell.load = Math.max(cell.load, Math.min(cell.tilt, hold));
    }
    // Damped angular spring, integrated in short semi-implicit steps.
    // Crushed blades start out less stiff and retain a temporary lean.
    cell.set *= release;
    const omega = 10.8 - 4.9 * cell.set;
    const damping = 0.61 + 0.23 * cell.set;
    const rest = 0.68 * cell.set;
    cell.velocity += dt * (omega * omega * (rest - cell.tilt) - 2 * damping * omega * cell.velocity);
    cell.tilt += dt * cell.velocity;
    if (cell.load > 0 && cell.tilt < cell.load) {
      cell.tilt = cell.load;
      cell.velocity = 0;
    }
    if ((!cell.load && Math.abs(cell.tilt) < 0.003 && Math.abs(cell.velocity) < 0.04 && cell.set < 0.004) ||
        Math.abs(cell.x - x) > 7.75 || Math.abs(cell.z - z) > 7.75) {
      cells.delete(k);
      data.fill(0, k, k + 4);
    }
  }
}

function writeField() {
  for (const [k, cell] of cells) {
    // Premultiply by deflection before bilinear filtering. Opposite lean
    // directions can meet between plants without a jump at the texture seam.
    data[k] = Math.round(128 + 127 * cell.xDir * cell.tilt);
    data[k + 1] = Math.round(128 + 127 * cell.zDir * cell.tilt);
    data[k + 2] = Math.round(255 * Math.abs(cell.tilt));
    data[k + 3] = 255;
  }
}

export function brushPlants(car, dt, walker = null) {
  const { x, z } = walker ?? car.position;
  const parked = walker ? car.position : null;
  const yaw = car.rotation.y;
  const dx = x - center.x, dz = z - center.y;
  const turn = Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw));
  const moved = Math.abs(dx) + Math.abs(dz) + Math.abs(turn);
  const cut = !cells.size || moved > 1 || (!dt && moved > 0.001);
  if (cut) {
    cells.clear();
    data.fill(0);
    step(x, z, yaw, car.wheelOffset, 0, parked);
    settling = 0;
  } else {
    if (moved < 1e-6 && (!dt || settling <= 0)) return settling > 0;
    settling = moved > 1e-6 ? 2.1 : Math.max(0, settling - dt);
    // Sweep both axles through the intervening positions on a slow frame.
    const n = Math.max(1, Math.ceil(dt * 120));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      step(center.x + dx * t, center.y + dz * t, lastYaw + turn * t, car.wheelOffset, dt / n, parked);
    }
  }
  writeField();
  center.set(x, z);
  lastYaw = yaw;
  field.needsUpdate = true;
  return settling > 0;
}

// Integrate a curved lower stalk, then carry the tip on its tangent.
// Flowers use a separate axis per stalk. All vertices of the same flower
// head rotate about its attachment so the petals keep their spacing.
const bend = `
#ifdef USE_INSTANCING
{
  vec2 root = instanceMatrix[3].xz;
  if (max(abs(root.x-brushCenter.x), abs(root.y-brushCenter.y)) < 7.6) {
    #ifdef FLOWER_STEMS
      vec3 tip = stemTip.xyz;
      float alongStem = stemTip.w;
      vec2 sampleXZ = root + (mat3(instanceMatrix) * tip).xz * .46;
    #else
      vec3 tip = vec3(0.,max(.24,position.y),0.);
      float alongStem = clamp(position.y / tip.y,0.,1.);
      vec2 sampleXZ = root + (mat3(instanceMatrix) * position).xz * .54;
    #endif
    vec4 state = texture2D(brushField, sampleXZ / ${span.toFixed(1)});
    vec2 push = (255.*state.rg - 128.*state.a) / 127.;
    float amount = state.b;
    if (length(push) < .003) push = vec2(0.,1.);
    if (amount > .004 && alongStem > 0.) {
      vec2 localDir = normalize(vec2(dot(instanceMatrix[0].xz,push), dot(instanceMatrix[2].xz,push)));
      vec3 axis = normalize(tip);
      vec3 pressedAxis = vec3(localDir.x,0.,localDir.y);
      float projection = dot(pressedAxis,axis);
      vec3 normalToStem = normalize(pressedAxis - axis * projection);
      float angle = acos(clamp(projection,-.999,.999)) * min(1.,amount);
      float arc = mix(.66,.12,amount);
      float turn = angle * min(alongStem / arc,1.);
      float sn = sin(turn), cs = cos(turn);
      vec3 tangent = axis * cs + normalToStem * sn;
      vec3 spine = length(tip) * ((arc / angle)*(sn*axis + (1.-cs)*normalToStem)
                         + max(0.,alongStem-arc)*tangent);
      vec3 offset = mix(transformed,position,amount) - tip*alongStem;
      #ifdef FLOWER_STEMS
        offset += dot(offset,axis)*(tangent-axis)
                + dot(offset,normalToStem)*((cs-1.)*normalToStem-sn*axis);
      #endif
      transformed = spine + offset;
    }
  }
}
#endif
`;
export function flexible(material, flowers = false) {
  if (material.userData.flexible) return material;
  material.userData.flexible = true;
  const original = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => 'flexible-' + flowers + '-' + key;
  material.onBeforeCompile = function (shader, renderer) {
    original.call(this, shader, renderer);
    shader.uniforms.brushField = { value: field };
    shader.uniforms.brushCenter = { value: center };
    shader.vertexShader =
      (flowers ? '#define FLOWER_STEMS\nattribute vec4 stemTip;\n' : '') +
      'uniform sampler2D brushField; uniform vec2 brushCenter;\n' +
      shader.vertexShader.replace('#include <project_vertex>', bend + '#include <project_vertex>');
  };
  return material;
}
