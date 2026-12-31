import type { Object3D } from 'three';
import { braidedTraveler } from '../model-library/models/braided-traveler.ts';
import { traveler } from '../model-library/models/traveler.ts';

// Each traveler has one seated and one articulated outdoor pose.
export function travelers(parent: Object3D, seated = false) {
  const original = traveler(seated);
  const girl = braidedTraveler(seated);
  parent.add(original.root, girl.root);
  return { original, girl };
}
