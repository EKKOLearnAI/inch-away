import { box } from '../../shared/lib.ts';
import { modelRoot } from '../parts.ts';

export function ridgePost(wood, white, red) {
  const post = modelRoot('ridge-post');
  box(post, wood, 0, 0.38, 0, 0.14, 0.92, 0.14, 0.014);
  box(post, white, 0, 0.72, 0, 0.148, 0.16, 0.148, 0.01);
  box(post, red, 0, 0.6, 0, 0.146, 0.055, 0.146);
  return post;
}
