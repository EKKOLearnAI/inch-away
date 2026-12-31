import { ball, batch, cyl, group, mat, tube } from '../../shared/lib.ts';
import { modelRoot } from '../parts.ts';
import { travelerBody } from './traveler.ts';

export function braidedTraveler(seated = false) {
  const root = modelRoot('braided-traveler', seated ? '车内坐姿' : '红贝雷帽与双麻花辫');
  if (seated) root.name = '麻花辫女孩（车内）';
  const model = travelerBody(root, seated, {
    hat: 0xd63836, band: 0x882335, scarf: 0x168e92, coat: 0xffb933, trim: 0xbd591f,
    blanket: 0x7bc3bc, hair: 0x482124,
  });
  const { head, braids, colors: { hair, felt, band, white, jacket, wool, eyes } } = model;
  const chestnut = mat(0x6b3227, 0.74);
  if (seated) chestnut.emissive.copy(chestnut.color).multiplyScalar(0.32);

  // Sweep the fringe to one side and gather the hair behind each ear.
  for (const side of [-1, 1]) {
    ball(head, hair, side * 0.094, -0.006, 0.111, 0.151, 0.158, 0.147).rotation.z = side * 0.23;
    ball(head, hair, side * 0.207, 0.008, 0.073, 0.072, 0.113, 0.095);
    ball(head, hair, side * 0.196, 0.023, -0.137, 0.038, 0.106, 0.052).rotation.z = side * 0.31;
    tube(head, eyes, [[side * 0.094, -0.024, -0.242], [side * 0.106, -0.018, -0.236],
      [side * 0.115, -0.009, -0.23]], 0.005, 6);
  }
  for (let i = -2; i <= 2; i++) {
    const a = 0.34 * i;
    const fringe = ball(head, hair, 0.205 * Math.sin(a), 0.088 + 0.012 * i,
      -0.186 * Math.cos(a) - 0.032, 0.067, 0.069, 0.046);
    fringe.rotation.set(0, -a, i < 1 ? -0.5 : 0.49);
  }
  const hat = group(head, 0, 0.118, 0.012);
  hat.rotation.set(0.12, 0, -0.13);
  cyl(hat, band, 0, 0.01, 0, 0.253, 0.058, 0.255, 48);
  ball(hat, felt, 0.016, 0.067, 0.013, 0.293, 0.128, 0.286, 36);
  ball(hat, felt, 0, 0.115, 0.011, 0.25, 0.099, 0.245, 36);
  cyl(hat, band, 0, 0.222, 0.012, 0.014, 0.035).rotation.z = 0.26;
  ball(hat, felt, -0.004, 0.238, 0.012, 0.021, 0.011, 0.021);
  const pin = group(hat, 0.194, 0.046, -0.201);
  pin.rotation.y = -0.72;
  for (const side of [-1, 1])
    ball(pin, wool, side * 0.039, 0.022, 0, 0.02, 0.043, 0.011, 12).rotation.z = -side * 0.96;
  for (let i = 0; i < 5; i++) {
    const a = 2 * Math.PI * i / 5;
    ball(pin, white, 0.026 * Math.sin(a), 0.026 * Math.cos(a), -0.012,
      0.02, 0.026, 0.012, 12).rotation.z = -a;
  }
  ball(pin, jacket, 0, 0, -0.026, 0.019);
  batch(head);

  // The three locks cross alternately over and under each other. Each half
  // ends on a complete repeat so the plait stays continuous at the joint.
  const length = 0.168;
  for (const side of [-1, 1]) {
    const top = group(head, side * 0.222, -0.017, 0.108);
    top.name = side < 0 ? '左麻花辫' : '右麻花辫';
    top.rotation.set(seated ? 0.13 : -0.42, 0, side * (seated ? 0.29 : 0.48));
    const tip = group(top, 0, -length);
    tip.rotation.set(seated ? 0.2 : 0.26, 0, -side * 0.25);
    for (const section of [top, tip]) {
      const taper = section === top ? 1 : 0.84;
      for (let strand = 0; strand < 3; strand++) {
        const points = [];
        for (let i = 0; i <= 24; i++) {
          const t = i / 24, angle = (t + strand / 3) * Math.PI * 2;
          const size = taper * (1 - 0.16 * t);
          points.push([side * 0.038 * Math.sin(angle) * size, -length * t, 0.022 * Math.sin(2 * angle) * size]);
        }
        tube(section, strand === 1 ? chestnut : hair, points, 0.027 * taper, 32);
      }
      // Batch each section before its moving child is populated.
      batch(section);
    }
    const bow = group(tip, 0, -length);
    ball(bow, hair, 0, -0.032, 0, 0.033, 0.059, 0.031);
    ball(bow, chestnut, side * 0.018, -0.041, 0.005, 0.02, 0.043, 0.021).rotation.z = side * 0.39;
    for (const wing of [-1, 1]) {
      ball(bow, felt, wing * 0.039, 0.008, 0, 0.037, 0.029, 0.02, 14).rotation.z = wing * 0.37;
      ball(bow, felt, wing * 0.031, -0.027, 0, 0.014, 0.045, 0.013, 12).rotation.z = wing * 0.69;
    }
    ball(bow, jacket, 0, 0, 0, 0.024, 0.024, 0.034);
    batch(bow);
    braids.push({ side, top, tip });
  }
  return model;
}
