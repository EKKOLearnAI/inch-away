import { outdoorSurfaces } from '../../shared/outdoor.js';
import * as T from 'three';
import { PI, TAU, group, box, ball, cyl, ring, mesh, tube, mat, canvasMap } from './lib.js';
import {
  finishes,
  hall,
  windowBay,
  entrance,
  lantern,
  disc,
  star,
  panel,
  flowerBox,
  beam,
} from '../../shared/architecture.js';

// The deep blue dome houses the radar. Gilt meridians continue down into
// the bays of the weather gallery, with an open armillary at the crown.
function radar(root, f) {
  const t = group(root, 1.98, 0, -0.35);
  cyl(t, f.stone, 0, 0.69, 0, 1.49, 1.64, 1.32, 12);
  cyl(t, f.wall, 0, 2.75, 0, 1.327, 3.37, 1.26, 12);
  for (let i = 0; i < 12; i++) {
    const wall = group(t);
    wall.rotation.y = (TAU * i) / 12;
    box(wall, f.frame, 0.331, 2.61, 1.26, 0.099, 2.97, 0.126);
    if (i % 2 === 0) {
      const win = group(wall, 0, 1.79, 1.29);
      box(win, f.frame, 0, 0.66, 0, 0.481, 1.61, 0.114);
      box(win, f.paint, 0, 0.67, 0.062, 0.364, 1.42, 0.044);
      star(win, f.gold, 0, 0.67, 0.13, 0.244);
      box(win, f.gold, 0, 0.01, 0.089, 0.366, 0.043, 0.042);
    }
  }
  const steps = [
    [1.25, 1.364, 0.24, f.paint],
    [3.86, 1.38, 0.26, f.frame],
    [4.04, 1.54, 0.187, f.paint],
    [4.16, 1.59, 0.081, f.gold],
    [4.28, 1.44, 0.178, f.frame],
    [5.55, 1.66, 0.24, f.paint],
    [5.692, 1.696, 0.093, f.gold],
  ];
  for (const [h, r, d, m] of steps) cyl(t, m, 0, h, 0, r, d, r, 12);
  for (let i = 0; i < 12; i++) {
    const frame = group(t);
    const a = (TAU * i) / 12;
    frame.rotation.y = a;
    box(frame, f.glass, 0, 4.93, 1.254, 0.676, 1.206, 0.055);
    box(frame, f.frame, 0.348, 4.93, 1.269, 0.115, 1.237, 0.15);
    box(frame, f.gold, 0.349, 4.93, 1.352, 0.038, 1.13, 0.03);
    box(frame, f.frame, 0, 5.124, 1.299, 0.68, 0.067, 0.068);
    for (const s of [-1, 1]) beam(frame, f.frame, 0, 5.428, 0.313 * s, 5.118, 1.307, 0.053, 0.058);
    star(frame, f.gold, 0, 5.533, 1.627, 0.104);
  }
  const globe = mesh(t, new T.SphereGeometry(1, 36, 14, 0, TAU, 0, PI / 2), f.trim, 0, 5.73, 0);
  globe.scale.set(1.593, 1.49, 1.593);
  for (let i = 0; i < 12; i++) {
    const points = [];
    for (let j = 0; j <= 10; j++) {
      const a = (TAU * i) / 12,
        b = (PI * j) / 20;
      points.push([
        1.608 * Math.cos(b) * Math.sin(a),
        5.73 + 1.5 * Math.sin(b),
        1.608 * Math.cos(b) * Math.cos(a),
      ]);
    }
    tube(t, f.gold, points, 0.034, 14, 5);
  }
  cyl(t, f.paint, 0, 7.246, 0, 0.372, 0.203, 0.196, 12);
  cyl(t, f.gold, 0, 7.762, 0, 0.058, 1.16, 0.027, 9);
  const armillary = group(t, 0, 7.796, 0);
  ring(armillary, f.gold, 0, 0, 0, 0.389, 0.045, 28);
  ring(armillary, f.gold, 0, 0, 0, 0.396, 0.031, 28).rotation.set(1.214, 0.42, 0.35);
  ball(armillary, f.glass, 0, 0, 0, 0.155);
  star(t, f.gold, 0, 8.4, 0, 0.201);
}

function compass(p, f) {
  const face = group(p, 0, 3.682, 0.231);
  disc(face, f.frame, 0, 0, 0, 0.788, 0.153);
  disc(face, f.paint, 0, 0, 0.094, 0.73, 0.059);
  ring(face, f.gold, 0, 0, 0.126, 0.715, 0.037, 36);
  disc(face, f.glass, 0, 0, 0.13, 0.517, 0.057);
  ring(face, f.gold, 0, 0, 0.164, 0.528, 0.025, 32);
  for (let i = 0; i < 8; i++) {
    const point = group(face);
    point.rotation.z = (i * PI) / 4;
    panel(
      point,
      f.paint,
      [
        [-0.135, 0.127],
        [0, i % 2 ? 0.46 : 0.698],
        [0.135, 0.127],
      ],
      0.2,
    );
    panel(
      point,
      f.gold,
      [
        [0, 0.123],
        [0, i % 2 ? 0.433 : 0.64],
        [0.112, 0.134],
      ],
      0.216,
    );
  }
  disc(face, f.gold, 0, 0, 0.22, 0.178, 0.088);
  disc(face, f.trim, 0, 0, 0.279, 0.119, 0.084);
}

function nameplate(p, f) {
  const label = canvasMap(768, 152, (c, w, h) => {
    c.fillStyle = '#132945';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#f3cd76';
    c.lineWidth = 6;
    c.strokeRect(7, 7, w - 14, h - 14);
    c.fillStyle = '#fff0bb';
    c.font = 'bold 69px system-ui,sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('云脊气象小站 · 2840m', w / 2, h / 2, 692);
  });
  const m = mat(0xffffff, 0.8, 0, { map: label });
  box(p, f.gold, 0, 2.687, 0.208, 2.769, 0.551, 0.136);
  mesh(p, new T.PlaneGeometry(2.72, 0.519), m, 0, 2.687, 0.282);
}

export function observatory(station) {
  station.name = '云脊气象小站';
  const f = finishes(true);
  const lodge = group(station, -0.807, 0.894, -0.238);
  hall(lodge, f, 2.14, 1.82, 2.68, 5.383);
  const front = group(lodge, 0, 0, 1.82);
  entrance(front, f, f.paint);
  for (const sign of [-1, 1]) {
    windowBay(front, f, sign * 1.464, 1.046, 0, 0.774, false);
    lantern(front, f, 0.932 * sign, 1.84, 0.515);
    const side = group(lodge, 2.14 * sign, 0, 0);
    side.rotation.y = (sign * PI) / 2;
    for (const x of [-0.84, 0.84]) windowBay(side, f, x, 0.86, 0, 0.93, false);
  }
  const back = group(lodge, 0, 0, -1.82);
  back.rotation.y = PI;
  for (const x of [-1.46, 0, 1.46]) windowBay(back, f, x, 1.048, 0, 0.78, false);
  compass(front, f);
  nameplate(front, f);
  radar(station, f);
  // The entrance is off-centre, leaving room for the observation gallery.
  box(station, f.frame, 0, 0.844, 0.55, 7.01, 0.178, 5.42);
  for (let i = 0; i < 19; i++) box(station, f.oak, 0, 0.942, -2.034 + i * 0.289, 6.961, 0.065, 0.281);
  for (let j = 0; j < 4; j++) {
    const y = 0.837 - j * 0.233,
      z = 3.298 + j * 0.298;
    box(station, f.stone, -0.8, (y - 0.36) / 2, z, 2.15, y + 0.36, 0.322);
    box(station, f.oak, -0.8, y, z, 2.263, 0.077, 0.37);
  }
  // Freestanding planters rest directly on the porch boards.
  for (const x of [-2.64, 1.26, 2.68]) flowerBox(station, f, x, 0.991, 2.87);
  outdoorSurfaces(station, f.tile);
}
