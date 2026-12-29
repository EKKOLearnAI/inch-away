import { box } from '../../shared/lib.ts';
import { modelRoot } from '../parts.ts';

export function overlookBench(oak, darkWood) {
  const bench = modelRoot('overlook-bench');
  box(bench, oak, 0, 0.44, 0, 1.65, 0.09, 0.46, 0.015);
  box(bench, oak, 0, 0.84, -0.2, 1.65, 0.28, 0.07, 0.012);
  for (const x of [-0.62, 0.62]) {
    box(bench, darkWood, x, 0.22, 0, 0.1, 0.44, 0.4, 0.01);
    box(bench, darkWood, x, 0.64, -0.2, 0.09, 0.48, 0.08, 0.01);
  }
  return bench;
}
