import assert from 'node:assert/strict';
import { MeshBasicMaterial } from 'three';
import { brushPlants, flexible } from './plant-contact.js';

export function checkPlantContact() {
  const shader = { uniforms: {}, vertexShader: '#include <project_vertex>' };
  flexible(new MeshBasicMaterial()).onBeforeCompile(shader);
  const { data, width } = shader.uniforms.brushField.value.image;
  const car = { position: { x: 0, z: 0 }, wheelOffset: { x: 0.498, y: 0.865 }, rotation: { y: 0 } };
  // Probe the same spot on the ground as the car crosses it in each direction.
  const read = (x) => {
    const k = Math.floor(x * width / 16) * 4;
    return { tilt: data[k + 2], along: data[k + 3] ? data[k + 1] - 128 : 0 };
  };
  function run(fps, direction) {
    car.position.z = direction * 3;
    brushPlants(car, 0);
    assert.equal(read(0).tilt, 0, 'a camera cut must clear the old track');
    const samples = [];
    for (let i = 1; i <= fps * 3; i++) {
      car.position.z = direction * (3 - Math.min(6, 4 * i / fps));
      brushPlants(car, 1 / fps);
      if (i % (fps / 5) === 0) samples.push([read(0.5), read(0.8), read(1.4)]);
    }
    const [wheel, edge] = samples[3];
    assert.ok(wheel.tilt > 230 && wheel.tilt > edge.tilt && edge.tilt > 0);
    assert.ok(direction * wheel.along < 0);
    assert.ok(samples.every(([, , untouched]) => !untouched.tilt));
    assert.ok(samples[6][0].tilt > samples[6][1].tilt + 30, 'tyre track should recover more slowly');
    assert.ok(samples.at(-1)[0].tilt < 4);
    return samples.map(([pressed]) => pressed.tilt);
  }
  const baseline = run(60, 1);
  for (const fps of [15, 30, 90]) {
    const sample = run(fps, 1);
    assert.ok(sample.every((t, i) => Math.abs(t - baseline[i]) <= 4), 'unstable recovery at ' + fps);
  }
  run(30, -1);
  // Reversing over an already flattened stem must not snap it upright.
  for (let i = 0; i <= 34; i++) {
    car.position.z = 3 - i * 0.1;
    brushPlants(car, i ? 0.025 : 0);
  }
  const pinned = read(0.5);
  car.position.z += 0.1;
  brushPlants(car, 0.025);
  assert.ok(pinned.along < 0 && read(0.5).along < 0 && read(0.5).tilt > 230);
  console.log('Plant contact, wheel compression, recovery, reverse and 15–90 fps stability passed');
}
