import { slopeShader } from '../../shared/landforms.ts';
import * as T from 'three';

// Top-down contact shade for the valley outside the moving car's shadow map.
// One small single-channel texture covers both the banks and the road flanks.
export const shadeMap = { value: null };
export function valleyShade() {
  const w = 1024,
    h = 2048,
    pixels = new Uint8Array(w * h);
  pixels.fill(255);
  const tex = new T.DataTexture(pixels, w, h, T.RedFormat);
  tex.generateMipmaps = true;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  shadeMap.value = tex;
  return (x, z, width, length, strength) => {
    const cx = ((x + 192) * w) / 384,
      cy = ((z + 960) * h) / 768,
      rx = (width * w) / 384,
      ry = (length * h) / 768;
    for (let j = Math.max(0, Math.floor(cy - ry)); j < Math.min(h, cy + ry); j++) {
      const v = (j - cy) / ry;
      const center = cx + 0.1 * v * ry;
      for (let i = Math.max(0, Math.floor(center - rx)); i < Math.min(w, center + rx); i++) {
        const u = (i - center) / rx;
        const opacity = strength * Math.max(0, 1 - u * u - v * v);
        const k = j * w + i;
        pixels[k] = Math.max(44, pixels[k] * (1 - opacity));
      }
    }
  };
}

export const reliefShader = `
  uniform sampler2D shadeMap;
  uniform vec3 solarDir;
  uniform float directSun;
  uniform vec4 atmosphere;
  uniform float rain;
  float mountainLight(vec3 normal){
    return mix(dot(normal,solarDir)*directSun,.36+.22*normal.y,atmosphere.x*.8);
  }
  vec3 relief(vec2 p,float y,vec3 n,float shore,sampler2D stone,sampler2D moss) {
    float face=1.-smoothstep(.48,.89,n.y);
    // Project stone across the steep faces, keeping the scree on the horizontal plane.
    vec2 vertical=vec2(p.y+.51*p.x,y+.142*p.y-.13*p.x);
    float fine=texture2D(moss,p*.137).r;
    float stain=texture2D(stone,p*.019).g;
    float mossy=texture2D(moss,p*.036).r;
    float variety=clamp((stain+.5*mossy+.36*fine-.12)*4.6,0.,1.);
    float dry=smoothstep(.13,.87,variety+.33*n.z);
    vec3 grass=mix(vec3(.061,.079,.037),vec3(.33,.216,.087),dry);
    float rock=texture2D(stone,vertical*vec2(.088,.21)+p.x*.015).r;
    float grit=texture2D(stone,p*.165).r;
    float seam=texture2D(moss,vertical*vec2(.046,.32)).r;
    vec3 shale=mix(vec3(.036,.033,.031),vec3(.30,.27,.238),clamp(2.55*rock+1.28*seam,0.,1.));
    vec3 gravel=vec3(.39,.314,.212)*(.51+grit*2.9+fine);
    vec3 ground=mix(grass*(.58+1.9*fine+.84*grit),shale,smoothstep(.14,.74,face+stain-.12));
    float beach=1.-smoothstep(.31,1.44,shore+face*.61+grit-.3*variety);
    ground=mix(ground,gravel*mix(.26,1.,smoothstep(.0,.34,shore)),beach);
    ${slopeShader}
    float light=mountainLight(n);
    float shadow=texture2D(shadeMap,(p+vec2(192.,960.))/vec2(384.,768.)).r;
    vec3 irradiance=vec3(.32,.37,.425)+vec3(1.12,1.02,.84)*smoothstep(-.43,.99,light);
    return ground*irradiance*shadow;
  }
`;
