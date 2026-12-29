// Normalized pack depths. A storm is accelerated to fit a short drive.
// Snow stays on the car throughout a flurry, including at full throttle.
export const surface = { value: { x: 0, y: 0, z: 0, w: 0 } };
const clamp = (v) => Math.max(0, Math.min(1, v));

export function settle(dt, { preset, intensity, brightness }) {
  const layer = surface.value;
  const snow = preset === 'snow' ? intensity / 100 : 0;
  const rain = preset === 'rain' || preset === 'storm' ? intensity / 100 : 0;
  const sunny = preset === 'clear' || preset === 'fair' || preset === 'sunset';
  const melt = rain * 0.115 + (sunny ? (0.047 * brightness) / 100 : 0);
  const feed = snow ** 1.42 / 16;
  // Zero precipitation also stops a flurry. A full coat lasts half a
  // minute in dry weather. Rain washes it away faster than ambient thaw.
  const thawCar = snow > 0 ? 0 : 1 / 30 + rain * 0.057;
  const top = clamp(layer.x + dt * (feed - thawCar));
  const hood = clamp(layer.y + dt * (feed * 0.91 - thawCar));
  const road = clamp(layer.z + dt * (feed * 0.68 - melt * 0.71));
  const thaw = melt > 0 && (layer.z > 0 || layer.x > 0 || layer.y > 0);
  // Water stays on the surface after the last drops, then drains or evaporates.
  const wet = clamp(layer.w + dt * (thaw ? melt * 4 : rain > 0 ? rain * 0.48 : sunny ? -0.15 : -0.085));
  const active = top !== layer.x || hood !== layer.y || road !== layer.z || wet !== layer.w;
  Object.assign(layer, { x: top, y: hood, z: road, w: wet });
  return active;
}

// The same mud and litter textures already sampled by the road supply the
// granular edges. Keep wheel contact shadows and the puddle bed visible.
export const freshRoad = `
    float damp=max(rain,packDepth.w);
    diffuseColor.rgb *= 1.-.22*damp;
    float fresh=0.;
    if(packDepth.z>0.){
      float grain=clamp(2.8*mud.r+1.32*leaves.g,0.,1.);
      float drift=texture2D(litter,vMapUv*.31).r;
      float depth=packDepth.z+.53*grain+.57*drift+.16*vTerrain.y-.43*vTerrain.x;
      fresh=smoothstep(.52,.98,depth);
      vec3 ice=vec3(.59,.706,.835)*(.69+.38*grain+.18*drift);
      diffuseColor.rgb=mix(diffuseColor.rgb,ice,fresh);
    }
`;

// Attach to the original paint shader after mud is applied. Both the normal
// and the grain are in car space, so deposits stay on the same panel in turns.
export const carSnow = `
  if(packDepth.x+packDepth.y+packDepth.w+rain>0. && panel.y>.39){
    float roof=smoothstep(1.28,1.48,panel.y);
    float sheltered=1.-smoothstep(-1.43,.88,panel.z);
    float amount=mix(packDepth.x,packDepth.y,sheltered);
    vec2 coord=panel.xz+vec2(.19,.27)*panel.y;
    float fine=texture2D(clay,coord*3.4).r;
    float clumps=texture2D(clay,coord*.82).g;
    float grain=clamp(2.65*fine+2.15*clumps,0.,1.);
    float upward=clamp(coatUp,0.,1.);
    float catchment=upward+.31*grain+.095*roof;
    float coat=smoothstep(1.24,1.57,catchment+amount*.91)*smoothstep(0.,.16,amount);
    coat*=smoothstep(.32,.63,upward);
    float water=max(packDepth.w,rain);
    diffuseColor.rgb*=1.-water*.068;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.69,.79,.91)*(.84+.20*grain),coat);
    roughnessFactor=mix(roughnessFactor*(1.-.51*water),.91,coat);
    metalnessFactor*=1.-coat;
    totalEmissiveRadiance*=1.-coat;
  }
`;
