import { ball, batch, box, cyl, group, mat, ring, shade, tube } from '../../shared/lib.ts';
import { modelRoot } from '../parts.ts';
import * as T from 'three';
// Local -Z is forward, just like the Beetle. Keep the joints outside the
// rigid batches so the library and the animated figure share the same meshes.
export function traveler() {
  const root = modelRoot('traveler', '麦黄帽与旧皮包');
  const felt = mat(0xffba30, 0.92), band = mat(0xa35624);
  const wool = mat(0xc63720, 0.95), stripe = mat(0xffdf96);
  const jacket = mat(0x22726e, 0.83), hem = mat(0x12494b), pants = mat(0x344153);
  const leather = mat(0x9d4524, 0.54), dark = mat(0x52291e, 0.54), flap = mat(0xc26732);
  const brass = mat(0xf6bd59, 0.32, 0.58), canvas = mat(0x93b4a1);
  const hair = mat(0x432117, 0.83), skin = mat(0xffbd85), cheeks = mat(0xf68b65);
  const eyes = mat(0x221417, 0.27), white = mat(0xfff4d3);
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

  const limbs = [-1, 1].map((side) => {
    const arm = group(body, side * 0.184, 0.251);
    arm.rotation.z = side * 0.15;
    ball(arm, jacket, 0, -0.081, 0, 0.071, 0.151, 0.077);
    cyl(arm, hem, 0, -0.186, 0, 0.061, 0.041);
    ball(arm, skin, 0, -0.222, -0.009, 0.052, 0.066, 0.056);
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
    const contact = shade(root, side * 0.092, 0.012, 0, 0.31, 0.41, 0.63);
    return { side, arm, leg, shin, boot, contact };
  });
  root.visible = false;
  return { root, body, head, scarf, limbs };
}
