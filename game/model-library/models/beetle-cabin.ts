import { ball, batch, box, cyl, group, mat, ring, rod, tube } from '../../shared/lib.ts';
import { modelRoot } from '../parts.ts';

// All dimensions here use the unscaled body coordinates of the Beetle.
export const driverX = -0.242;
export function beetleCabin() {
  const root = modelRoot('beetle-cabin', '蜂蜜黄仪表台与皮座椅');
  const fixed = group(root);
  const leather = mat(0x984929, 0.67), welt = mat(0xf0b566, 0.61);
  const rim = mat(0x512317, 0.41, 0, { emissive: 0x2d1006 });
  const rubber = mat(0x272121, 0.83), ivory = mat(0xffe7ac, 0.39, 0.09, { emissive: 0x362410 });
  const brass = mat(0xe5ae5d, 0.3, 0.65), chrome = mat(0xeae0cf, 0.27, 0.76);
  const paint = mat(0xf6b923, 0.37, 0.23, { emissive: 0x432300 });
  const dial = mat(0x13373b, 0.53, 0, { emissive: 0x031a1b });
  const red = mat(0xff501b, 0.45, 0, { emissive: 0xc71803 });

  box(fixed, rubber, 0, 0.4, 0, 1.16, 0.1, 2.05, 0.046);
  box(fixed, leather, 0, 0.78, 0.86, 1.09, 0.43, 0.236, 0.112);
  for (const side of [-1, 1]) {
    const x = Math.abs(driverX) * side;
    box(fixed, leather, x, 0.604, -0.044, 0.45, 0.17, 0.53, 0.068);
    box(fixed, leather, x, 0.79, 0.174, 0.457, 0.418, 0.142, 0.067).rotation.x = 0.13;
    for (let i = -2; i <= 2; i++) {
      box(fixed, leather, x + i * 0.066, 0.819, 0.116, 0.068, 0.267, 0.046, 0.023).rotation.x = 0.13;
    }
    tube(fixed, welt, [[x - 0.198, 0.72, 0.08], [x - 0.178, 0.961, 0.15],
      [x, 0.992, 0.157], [x + 0.178, 0.961, 0.15], [x + 0.198, 0.72, 0.08]], 0.006);
    box(fixed, leather, side * 0.604, 0.775, 0.03, 0.054, 0.4, 1.34, 0.025);
    box(fixed, rubber, side * 0.596, 0.975, 0.018, 0.073, 0.048, 1.35, 0.022);
    box(fixed, chrome, side * 0.563, 0.851, -0.15, 0.034, 0.024, 0.193, 0.011);
  }

  box(fixed, paint, 0, 0.863, -0.66, 1.19, 0.281, 0.204, 0.072);
  box(fixed, rim, 0, 0.994, -0.688, 1.213, 0.058, 0.244, 0.028);
  box(fixed, chrome, 0, 0.967, -0.572, 1.134, 0.009, 0.011, 0.004);
  box(fixed, chrome, 0, 0.79, -0.559, 1.123, 0.008, 0.01, 0.004);
  // A small bakelite radio with an inset tuning window and piano keys.
  box(fixed, ivory, 0.086, 0.881, -0.553, 0.266, 0.096, 0.039, 0.017);
  box(fixed, dial, 0.086, 0.893, -0.53, 0.15, 0.031, 0.011, 0.005);
  for (let i = -5; i <= 5; i++) {
    box(fixed, i === 2 ? red : ivory, 0.086 + 0.012 * i, 0.895, -0.524, 0.002, i % 2 ? 0.01 : 0.017, 0.002);
  }
  for (const x of [-0.016, 0.188]) ball(fixed, rim, x, 0.88, -0.532, 0.021);
  for (let i = -2; i <= 2; i++) box(fixed, rim, 0.086 + i * 0.025, 0.855, -0.523, 0.021, 0.016, 0.025, 0.004);
  for (let i = 0; i < 5; i++) box(fixed, rim, 0.396, 0.85 + i * 0.015, -0.558, 0.14, 0.006, 0.009, 0.003);

  const gauge = group(fixed, driverX, 0.946, -0.586);
  gauge.rotation.x = -0.22;
  cyl(gauge, rubber, 0, 0, 0, 0.122, 0.108, 0.119, 52).rotation.x = Math.PI / 2;
  cyl(gauge, dial, 0, 0, 0.055, 0.114, 0.007, 0.114, 52).rotation.x = Math.PI / 2;
  ring(gauge, chrome, 0, 0, 0.059, 0.114, 0.008, 56);
  ring(gauge, welt, 0, 0, 0.06, 0.104, 0.002, 56);
  for (let i = -12; i <= 12; i++) {
    const a = i * 0.194;
    const big = i % 3 === 0;
    box(gauge, i > 9 ? red : ivory, Math.sin(a) * 0.089, Math.cos(a) * 0.089, 0.061,
      big ? 0.005 : 0.003, big ? 0.02 : 0.009, 0.003).rotation.z = -a;
  }
  ball(gauge, brass, 0, 0, 0.072, 0.012);
  rod(fixed, rubber, [driverX, 0.788, -0.59], [driverX, 0.946, -0.397], 0.035);
  batch(fixed);

  const needle = group(root, driverX, 0.946, -0.586);
  needle.rotation.x = gauge.rotation.x;
  const pivot = group(needle, 0, 0, 0.067);
  rod(pivot, red, [0, -0.017, 0], [0, 0.083, 0], 0.005, 0.002);
  const mount = group(root, driverX, 0.946, -0.397);
  mount.rotation.x = -0.43;
  const wheel = group(mount);
  ring(wheel, rim, 0, 0, 0, 0.184, 0.018, 64);
  ring(wheel, brass, 0, 0, 0.016, 0.184, 0.003, 64);
  ring(wheel, chrome, 0, 0, 0.012, 0.118, 0.004, 52);
  for (const a of [Math.PI, -1.39, 1.39]) {
    rod(wheel, ivory, [0, 0, 0.029], [Math.sin(a) * 0.18, Math.cos(a) * 0.18, 0], 0.02, 0.011);
  }
  ball(wheel, ivory, 0, 0, 0.026, 0.052, 0.052, 0.024);
  ball(wheel, dial, 0, 0, 0.043, 0.035, 0.035, 0.012);
  ring(wheel, brass, 0, 0, 0.05, 0.033, 0.003);
  ball(wheel, brass, 0, 0, 0.054, 0.012, 0.016, 0.002);
  batch(wheel);
  return { root, wheel, needle: pivot };
}
