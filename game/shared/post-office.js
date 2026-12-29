import { outdoorSurfaces } from './outdoor.js';
import { PI, TAU, box, group, cyl, ball, ring, tube, mat, batch, vec } from './lib.js';
import {
  finishes,
  hall,
  entrance,
  windowBay,
  disc,
  panel,
  star,
  beam,
  pennant,
  lantern,
} from './architecture.js';

function seal(p, f) {
  const g = group(p, 0, 3.37, 2.043);
  disc(g, f.frame, 0, 0, 0, 0.754, 0.17);
  disc(g, f.paint, 0, 0, 0.089, 0.698, 0.055);
  ring(g, f.gold, 0, 0, 0.12, 0.672, 0.052);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const wing = group(g, s * 0.49, 0.13 - 0.17 * i, 0.16 - 0.044 * i);
      wing.scale.x = s;
      const end = 1.01 - i * 0.188;
      panel(
        wing,
        f.gold,
        [
          [0, -0.13],
          [end - 0.23, 0.03],
          [end + 0.026, 0.33],
          [0.08, 0.16],
        ],
        0.015,
        0.06,
      );
      panel(
        wing,
        f.pale,
        [
          [0, -0.077],
          [end - 0.2, 0.122],
          [end - 0.043, 0.284],
          [0.081, 0.13],
        ],
        0.034,
        0.05,
      );
    }
  }
  box(g, f.gold, 0, 0, 0.21, 0.953, 0.62, 0.11);
  box(g, f.pale, 0, 0, 0.28, 0.856, 0.54, 0.047);
  for (const s of [-1, 1]) {
    beam(g, f.oak, 0, -0.078, s * 0.429, 0.253, 0.315, 0.04, 0.029);
    beam(g, f.oak, 0, 0.047, s * 0.429, -0.253, 0.315, 0.03, 0.029);
  }
  disc(g, f.trim, 0, -0.054, 0.337, 0.105, 0.055);
  star(g, f.gold, 0, 0.474, 0.183, 0.123);
  star(g, f.gold, 0, -0.468, 0.183, 0.113);
}

// A round sorting loft tucked into the back corner of the roof.
function turret(p, f) {
  const t = group(p, 1.94, 0, -0.56);
  t.scale.y = 0.94;
  cyl(t, f.wall, 0, 2.57, 0, 0.815, 4.81, 0.815, 12);
  for (const h of [3.59, 4.8]) {
    cyl(t, f.frame, 0, h, 0, 0.905, 0.185, 0.905, 12);
    cyl(t, f.gold, 0, h + 0.085, 0, 0.927, 0.042, 0.927, 12);
  }
  for (let i = 0; i < 12; i++) {
    const pane = group(t);
    pane.rotation.y = (i * TAU) / 12;
    box(pane, f.frame, 0, 4.18, 0.788, 0.38, 1, 0.065);
    box(pane, f.glass, 0, 4.18, 0.824, 0.248, 0.806, 0.037);
    box(pane, f.oak, 0, 4.253, 0.853, 0.305, 0.06, 0.034);
  }
  for (let i = 0; i < 7; i++) {
    const radius = (k) => 0.074 + 1.016 * (1 - k / 7) ** 1.61;
    cyl(t, f.paint, 0, 5 + i * 0.226, 0, radius(i) + 0.05, 0.24, radius(i + 1), 16);
  }
  cyl(t, f.gold, 0, 4.88, 0, 1.13, 0.075, 1.13, 16);
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    tube(
      t,
      f.gold,
      [
        [1.13, 4.89],
        [0.53, 5.52],
        [0.24, 5.99],
        [0.1, 6.48],
      ].map(([r, h]) => [r * Math.sin(a), h, r * Math.cos(a)]),
      0.021,
      9,
      5,
    );
  }
  ball(t, f.gold, 0, 6.44, 0, 0.117);
  pennant(t, f, 0, 6.56, 0, f.trim);
}

export function forestPostOffice(scene, site, height, obstacles) {
  const cabin = group(scene, site.x, site.y, site.z);
  cabin.name = '林间邮局';
  cabin.rotation.y = site.yaw;
  const f = finishes();
  hall(cabin, f, 2.77, 1.8, 2.72, 5.4);
  turret(cabin, f);
  const flue = group(cabin, -1.98, 0, -0.64);
  box(flue, f.stone, 0, 4.1, 0, 0.618, 2.83, 0.622);
  for (const y of [4.11, 5.09, 5.48]) box(flue, f.frame, 0, y, 0, 0.712, 0.106, 0.71);
  for (const x of [-0.15, 0.15]) {
    cyl(flue, f.trim, x, 5.67, 0, 0.109, 0.32, 0.136, 10);
    cyl(flue, f.frame, x, 5.837, 0, 0.152, 0.065, 0.154, 10);
  }
  const front = group(cabin, 0, 0, 1.8);
  entrance(front, f, f.trim);
  box(front, f.gold, 0, 0.959, 0.29, 0.467, 0.119, 0.067);
  box(front, f.shade, 0, 0.969, 0.329, 0.39, 0.049, 0.025);
  for (const s of [-1, 1]) {
    const x = s * 1.82;
    windowBay(front, f, x, 0.975, 0, 0.94);
    for (const side of [-1, 1]) {
      const shutter = group(front, x + side * 0.703, 0.99, 0.136);
      shutter.rotation.y = -side * 0.235;
      box(shutter, f.paint, 0, 0.504, 0, 0.206, 1.002, 0.084);
      for (let i = 0; i < 7; i++) box(shutter, f.oak, 0, 0.115 + i * 0.127, 0.05, 0.187, 0.04, 0.048);
    }
    lantern(front, f, s * 0.913, 1.841, 0.536);
    const end = group(cabin, s * 2.77, 0, 0);
    end.rotation.y = (s * PI) / 2;
    for (const x of [-0.855, 0.855]) windowBay(end, f, x, 0.94, 0, 0.93);
    for (const x of [-2.5, -1.24, 1.24, 2.5]) box(front, f.stone, x, 0.193, 0.107, 0.595, 0.26, 0.082);
  }
  seal(cabin, f);
  const back = group(cabin, 0, 0, -1.8);
  back.rotation.y = PI;
  for (const x of [-1.82, 0, 1.82]) windowBay(back, f, x, 0.94, 0, 1, false);
  for (let i = 0; i < 3; i++) {
    box(front, f.frame, 0, 0.065 - i * 0.088, 0.5 + i * 0.32, 2.13 + i * 0.18, 0.196, 0.35);
    box(front, f.oak, 0, 0.16 - i * 0.088, 0.5 + i * 0.32, 2.18 + i * 0.18, 0.052, 0.369);
  }
  const paving = mat(0x857966, 0.9);
  for (let i = 0; i < 4; i++) {
    const d = 3.42 + i * 0.46;
    const point = cabin.localToWorld(vec(0.13, 0, d));
    const slab = box(
      cabin,
      paving,
      i % 2 ? 0.08 : -0.06,
      height(point.x, point.z) - site.y - 0.037,
      d,
      1.18 - 0.055 * i,
      0.144,
      0.434,
      0.058,
    );
    slab.rotation.y = Math.sin(i * 3.69) * 0.119;
  }
  batch(cabin);
  outdoorSurfaces(cabin, f.tile);
  for (const dx of [-1.17, 0, 1.17]) {
    const { x, z } = cabin.localToWorld(vec(dx, 0, 0));
    obstacles.push({ x, z, r: 2.02, top: Infinity, name: '林间邮局' });
  }
}

export function mailbox(g) {
  const red = mat(0xc33023, 0.49),
    trim = mat(0xffbe56, 0.45, 0.24),
    dark = mat(0x352631, 0.86);
  box(g, red, 0, 1.115, 0, 0.608, 0.627, 0.496);
  cyl(g, red, 0, 1.382, 0, 0.306, 0.51, 0.306, 24).rotation.x = PI / 2;
  for (const s of [0, 1]) {
    const face = group(g);
    face.rotation.y = s * PI;
    box(face, red, 0, 1.364, 0.253, 0.54, 0.25, 0.026);
    box(face, trim, 0, 1.338, 0.278, 0.466, 0.121, 0.029);
    box(face, dark, 0, 1.326, 0.292, 0.408, 0.069, 0.024);
    box(face, trim, 0, 1.404, 0.291, 0.48, 0.037, 0.098).rotation.x = 0.25;
    for (const d of [-1, 1]) box(face, trim, d * 0.27, 1.09, 0.251, 0.022, 0.424, 0.017);
    star(face, trim, 0, 1.54, 0.274, 0.094);
    box(face, trim, 0, 1.065, 0.256, 0.285, 0.175, 0.033);
    for (const d of [-1, 1]) beam(face, red, d * 0.139, 1.146, 0, 1.046, 0.277, 0.022, 0.014);
  }
  box(g, dark, 0, 0.81, 0, 0.69, 0.114, 0.53);
  box(g, trim, 0, 0.868, 0, 0.671, 0.045, 0.537);
  box(g, trim, 0, 0.683, 0, 0.195, 0.088, 0.202);
}
