import * as T from 'three';
import { TAU, mesh, smooth, mat } from '../../shared/lib.ts';
import { outdoorMaterial } from '../../shared/outdoor.ts';
import { growBoughs, trunkCenter } from '../../segment-01/src/boughs.ts';
import { modelRoot } from '../parts.ts';
import { rootFlare } from './cottage-roots.ts';

const { sin, cos } = Math;

// Cells of different sizes break the edges of the cushions into tiny tips.
// A wrapping mipmapped field keeps the fine grain stable on a moving screen.
function mossField() {
  const pixels = new Uint8Array(256 * 256 * 4);
  let seed = 35202;
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels[i] = seed >>> 24;
  }
  const field = new T.DataTexture(pixels, 256, 256);
  field.wrapT = field.wrapS = T.RepeatWrapping;
  field.magFilter = T.LinearFilter;
  field.minFilter = T.LinearMipmapLinearFilter;
  field.generateMipmaps = true;
  field.needsUpdate = true;
  return field;
}

function mossSurface(material, field) {
  material.customProgramCacheKey = () => 'oak-moss';
  material.onBeforeCompile = (s) => {
    s.uniforms.oakField = { value: field };
    s.vertexShader =
      'varying vec3 vOak; varying float vCover; attribute float moss;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vOak=position;
        vCover=moss;
      `,
      );
    s.fragmentShader =
      'varying vec3 vOak; varying float vCover; uniform sampler2D oakField;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 bed=vOak.xy+vOak.z*vec2(.685,-.73);
      vec3 lobes=texture2D(oakField,bed*.021).rgb;
      vec3 clumps=texture2D(oakField,(bed+lobes.xy*.038)*.107).rgb;
      vec3 tips=texture2D(oakField,bed*.69).rgb;
      float edge = vCover + dot(lobes+clumps*.63+tips*.44-1.035, vec3(.21,.18,.11));
      float matting = smoothstep(.44,.62,edge);
      float lightTip=clamp(.14*lobes.b+.49*clumps.g+.56*tips.x-.14,0.,1.);
      vec3 velvet=mix(vec3(.012,.036,.002),vec3(.159,.278,.027),lightTip*lightTip);
      velvet += vec3(.092,.121,.018) * smoothstep(.76,.95,tips.z)*clumps.b;
      float lichen=smoothstep(.755,.84,lobes.g*.57+clumps.r*.27+tips.b*.16);
      diffuseColor.rgb*=.91+.21*lobes.b;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.202,.122)*diffuse,lichen*.61);
      diffuseColor.rgb=mix(diffuseColor.rgb,velvet*diffuse*(.62+.53*vColor.g),matting);
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec3 originalOakNormal=normal;
        #include <normal_fragment_maps>
        normal=normalize(mix(normal, originalOakNormal+.32*(tips-.5),matting*.86));
      `,
        );
  };
}

// The model viewer clones materials and textures. Keep only this object-space
// surface treatment there; scene lighting and weather stay in the game.
export function oakBark(maps) {
  const bark = mat(0xf2e4cf, 0.98, 0, {
    map: maps.bark_brown_02_diff,
    normalMap: maps.bark_brown_02_nor_gl,
    normalScale: new T.Vector2(1.16, 1.16),
    vertexColors: true,
  });
  const field = mossField();
  mossSurface(bark, field);
  bark.userData.previewSurface = (copy, texture) => mossSurface(copy, texture(field));
  outdoorMaterial(bark);
  return bark;
}

// Both the stem and the surface roots are in the same local frame. Moss
// follows damp pockets and upward ledges, thinning to islands high on the bark.
export function mossCover(g, noise, depth = 0.048) {
  const { position, normal } = g.attributes;
  const cover = new Float32Array(position.count);
  for (let i = 0; i < cover.length; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const up = normal.getY(i);
    const damp = 1 - smooth(0.35, 2.6, y);
    const patch = noise(x * 0.89 + z * 0.43, y * 0.54 - z * 0.62);
    const rib = noise(x * 2.88 + z * 1.46, y * 1.63 - z * 2.75);
    const ledge = smooth(0.03, 0.8, up);
    const m =
      0.34 +
      0.17 * damp +
      0.29 * ledge +
      0.3 * patch +
      0.126 * rib +
      0.076 * sin(2.1 * z - y * 0.71) -
      0.17 * smooth(5, 14, y);
    cover[i] = m * smooth(-0.56, -0.015, y) * smooth(-0.56, 0.09, up);
    const bulge = depth * smooth(0.42, 0.74, m) * smooth(-0.56, 0.09, up);
    position.setXYZ(i, x + bulge * normal.getX(i), y + bulge * up, z + bulge * normal.getZ(i));
  }
  g.setAttribute('moss', new T.BufferAttribute(cover, 1));
}

export function cottageTrunk(tree, angle, bark, noise) {
  const root = modelRoot('cottage-trunk');
  root.position.set(tree.x, tree.y, tree.z);
  root.rotation.y = angle;
  root.updateMatrix();
  const N = 224,
    H = 78;
  const pts = [],
    ids = [],
    uv = [],
    colors = [];
  for (let j = 0; j <= H; j++) {
    const h = -1 + (tree.crown + 1) * (j / H) ** 1.56;
    const center = trunkCenter(tree, h);
    for (let i = 0; i <= N; i++) {
      const a = (TAU * i) / N,
        s = sin(a + angle),
        c = cos(a + angle);
      const broad = noise(s * 4 + tree.x + h * 0.09, c * 4 + tree.z + h * 0.13);
      const split = noise(s * 13 + h * 0.15, c * 13 + h * 0.05);
      const flow = a + 0.031 * sin(4 * a + h * 0.9) + 0.02 * sin(h * 1.6 - 6 * a);
      const furrow = (0.5 + 0.5 * cos(23 * flow + 1.5 * split)) ** 4;
      const relief = 0.17 * broad + 0.08 * split - 0.056 * furrow + 0.025 * sin(39 * flow);
      const frame = (1 - smooth(0.29, 0.54, Math.min(a, TAU - a))) * (1 - smooth(3.2, 5.7, h));
      const window =
        (1 - smooth(0.17, 0.32, Math.abs(a - 0.645))) * (1 - smooth(0.52, 1.12, Math.abs(h - 1.8)));
      const damp = Math.max(frame, window * 0.84);
      const seat = 3.023 + 0.035 * broad + 0.063 * Math.exp(-1.2 * Math.max(0, h));
      const r = tree.r * (1 - 0.012 * h) + relief + rootFlare(a, h);
      const radius = (r * (1 - damp) + seat * damp) * (1 - 0.07 * smooth(0.38, 1, h / tree.crown));
      pts.push(center.x + s * radius, center.y, center.z + c * radius);
      const tint = (0.57 + 0.31 * smooth(0.03, 2.6, h) + 0.097 * broad) * (1 - 0.3 * furrow);
      colors.push(tint, tint * 0.97, tint * 0.91);
      uv.push((i / N) * 4 + 0.014 * sin(a * 9 + 0.9 * h) + 0.004 * split, h / 4.62 + 0.023 * broad);
      const k = j * (N + 1) + i;
      if (i && j) ids.push(k - N - 2, k - N - 1, k, k - N - 2, k, k - 1);
    }
  }
  const g = growBoughs(tree, { pts, ids, colors, uv, N, angle });
  g.applyMatrix4(root.matrix.clone().invert());
  mossCover(g, noise);
  mesh(root, g, bark).name = '主干与分杈';
  return { root, trunk: g, sides: N };
}
