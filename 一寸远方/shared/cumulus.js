import * as T from 'three';

// The horizon wraps in azimuth. A second field uses a disk projection so a
// single cloud can cross the zenith without stretching or splitting.
function cloudVolume(width, high = false) {
  const scale = width / (high ? 2.2 : 2 * Math.PI);
  const height = high ? width : Math.ceil(0.93 * scale),
    depth = Math.ceil(0.68 * scale);
  const data = new Uint8Array(width * height * depth);
  let seed = 66231;
  const next = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  function puff(az, el, z, r, order) {
    const x0 = (az + (high ? 1.1 : Math.PI)) * scale,
      y0 = (el + (high ? 1.1 : 0)) * scale,
      z0 = (z + 0.34) * scale;
    const radius = r * scale,
      reach = Math.ceil(radius + 1.4);
    for (let k = Math.max(0, Math.floor(z0 - reach)); k <= Math.min(depth - 1, z0 + reach); k++) {
      for (let j = Math.max(0, Math.floor(y0 - reach)); j <= Math.min(height - 1, y0 + reach); j++) {
        const d = (k - z0) ** 2 + (j - y0) ** 2;
        if (d > reach * reach) continue;
        const offset = (k * height + j) * width;
        for (let i = Math.floor(x0 - reach); i <= x0 + reach; i++) {
          const dist = radius - Math.sqrt(d + (i - x0) ** 2);
          if (dist < -1.5) continue;
          const index = offset + ((i + width) % width);
          data[index] = Math.max(data[index], Math.min(255, (dist + 1.34) * 48));
        }
      }
    }
    if (!order) return;
    const n = order === 2 ? 16 : 8;
    for (let i = 0; i < n; i++) {
      const a = i * 2.399 + next() * 0.54,
        b = 2 * next() - 1,
        flat = Math.sqrt(1 - b * b),
        d = r * (0.79 + 0.16 * next());
      puff(
        az + d * flat * Math.sin(a),
        el + b * d,
        z + d * flat * Math.cos(a),
        r * (0.227 + 0.25 * next()),
        order - 1,
      );
    }
  }
  if (high) {
    // Projected centres of overlapping cumulus towers. The gaps around
    // the sun and between the banks leave long uninterrupted views of blue.
    for (const [x, y, r] of [
      [-0.45, 0.006, 0.087],
      [-0.33, 0.061, 0.139],
      [-0.22, 0.045, 0.101],
      [-0.109, 0.078, 0.098],
      [-0.014, 0.096, 0.072],
      [0.076, 0.155, 0.054],
      [0.153, -0.072, 0.057],
      [0.228, -0.159, 0.101],
      [0.299, -0.3, 0.132],
      [0.196, -0.31, 0.079],
      [0.392, -0.407, 0.096],
      [0.491, -0.438, 0.057],
      [-0.635, -0.314, 0.073],
      [-0.604, -0.223, 0.118],
      [-0.621, -0.11, 0.066],
      [0.562, 0.02, 0.066],
      [0.555, 0.154, 0.123],
      [0.461, 0.223, 0.106],
      [0.369, 0.214, 0.045],
      [0.183, 0.513, 0.067],
      [0.088, 0.548, 0.135],
      [-0.029, 0.53, 0.106],
      [-0.127, 0.572, 0.077],
      [-0.207, 0.523, 0.04],
      [-0.497, 0.452, 0.087],
      [-0.402, 0.427, 0.078],
      [-0.36, 0.374, 0.04],
      [-0.34, -0.594, 0.072],
      [-0.23, -0.617, 0.108],
      [-0.129, -0.651, 0.065],
      [0.109, -0.636, 0.042],
    ]) {
      puff(x, y, (next() - 0.5) * 0.17, r, 2);
      for (let i = 0; i < 4; i++) {
        const a = next() * Math.PI * 2;
        puff(
          x + Math.cos(a) * r * 0.72,
          y + Math.sin(a) * r * 0.68,
          next() * 0.143,
          r * (0.34 + next() * 0.27),
          1,
        );
      }
    }
  } else {
    // Five short, detached banks instead of a continuous strip along the sea.
    for (const [az, span, peak, lean] of [
      [-0.18, 0.355, 0.232, 0.055],
      [1.18, 0.48, 0.31, -0.13],
      [2.56, 0.39, 0.192, 0.09],
      [-2.23, 0.52, 0.283, 0.1],
      [-1.23, 0.25, 0.133, 0.04],
    ]) {
      const count = Math.ceil(span * 13);
      for (let i = 0; i < count; i++) {
        const u = (i + 0.5) / count,
          a = az + (u - 0.5) * span,
          arc = Math.sin(Math.PI * u);
        const breadth = (0.028 + 0.034 * next()) * arc + 0.04;
        puff(a, 0.049 + 0.024 * next(), (next() - 0.5) * 0.16, breadth, 1);
        const tower = peak * arc ** 1.65 * (0.78 + 0.35 * next());
        for (let h = 0.109; h < tower; h += 0.085) {
          const r = 0.052 + 0.044 * next() + 0.022 * arc;
          puff(a + (lean * h) / peak, h, (next() - 0.5) * 0.16, r, 2);
        }
      }
    }
  }
  const shape = new T.Data3DTexture(data, width, height, depth);
  shape.format = T.RedFormat;
  if (!high) shape.wrapS = T.RepeatWrapping;
  shape.minFilter = shape.magFilter = T.LinearFilter;
  shape.needsUpdate = true;
  return shape;
}

// Integrate the volume when cover or sunlight changes. At runtime the sky,
// car windows and water all read the same rotating equirectangular texture.
export function cloudAtlas(renderer, handheld, sky) {
  const gl = renderer.getContext();
  const volume = cloudVolume(Math.min(gl.getParameter(gl.MAX_3D_TEXTURE_SIZE), handheld ? 576 : 896));
  const upper = cloudVolume(handheld ? 176 : 256, true);
  let seed = 9157;
  const bytes = Uint8Array.from(
    { length: 64 ** 3 },
    () => (seed = Math.imul(seed, 1664525) + 1013904223) >>> 24,
  );
  const noise = new T.Data3DTexture(bytes, 64, 64, 64);
  noise.format = T.RedFormat;
  noise.minFilter = noise.magFilter = T.LinearFilter;
  noise.wrapS = noise.wrapT = noise.wrapR = T.RepeatWrapping;
  noise.needsUpdate = true;
  const size = Math.min(renderer.capabilities.maxTextureSize, handheld ? 1792 : 3072);
  const target = new T.WebGLRenderTarget(size, size / 4, { depthBuffer: false, wrapS: T.RepeatWrapping });
  sky.cloudMap.value = target.texture;
  const material = new T.ShaderMaterial({
    uniforms: {
      volume: { value: volume },
      upper: { value: upper },
      field: { value: noise },
      sun: sky.solarDir,
      cover: { value: 0 },
    },
    depthWrite: false,
    depthTest: false,
    vertexShader: `
      varying vec2 coord;
      void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `
      varying vec2 coord;
      uniform highp sampler3D volume,upper,field;
      uniform vec3 sun;
      uniform float cover;
      float noise3(vec3 p){return texture(field,p/64.).r-.5;}
      float cloud(vec3 p,float density) {
        vec3 uv=vec3(p.x*.15915494+.5,p.y/.93,p.z/.68+.5);
        float body=texture(volume,uv).r;
        if(body<.009 || uv.y>=1.)return 0.;
        // Wrap the turbulence as well as the main field at the horizon seam.
        vec3 q=vec3(p.x*10.185916,p.yz*10.);
        float edge=noise3(q*4.)*.26+noise3(q*8.+body)*.12+noise3(q*16.)*.066;
        return clamp((body-.18-edge-density)*1.83,0.,1.)*smoothstep(.009,.044,p.y+edge*.071);
      }
      float highCloud(vec3 p,float density){
        float body=texture(upper,vec3(p.xy/2.2+.5,p.z/.68+.5)).r;
        if(body<.009)return 0.;
        float edge=noise3(p*42.)*.28+noise3(p*88.+body)*.155+noise3(p*167.)*.059;
        return clamp((body-.167-edge-density)*1.81,0.,1.);
      }
      void main(){
        if(cover<=0.){gl_FragColor=vec4(0.);return;}
        float az=(coord.x-.5)*6.2831853, el=coord.y*1.5707963;
        vec3 radial=vec3(sin(az),0.,-cos(az));
        vec3 ray=radial*cos(el)+vec3(0.,sin(el),0.);
        vec3 light=normalize(vec3(dot(sun,vec3(cos(az),0.,sin(az))),sun.y,-dot(sun,radial)));
        float growth=.24+.89*cover;
        float y=(el-.013)/growth;
        float density=.81*(1.-smoothstep(.04,.54,cover));
        float trans=1.,lit=0.,rim=0.;
        float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if(y>0.&&y<.62)for(int i=0;i<60;i++){
          vec3 p=vec3(az,y,.322-(float(i)+jitter)*.0107);
          float d=cloud(p,density);
          if(d<.014)continue;
          float opacity=1.-exp(-.87*d);
          float shade=cloud(p+light*.016,density)*.67+cloud(p+light*.043,density)*.66
                     +cloud(p+light*.093,density)*.5+cloud(p+light*.17,density)*.31;
          float top=smoothstep(.017,.31,y);
          float bounce=cloud(p+vec3(-.036,.04,.037),density)*.65+cloud(p+vec3(.059,.07,.031),density)*.46;
          float brightness=.084+.22*top+.414*exp(-1.38*shade)+.241*exp(-2.18*bounce);
          brightness+=.147*smoothstep(.071,.213,p.z);
          lit+=trans*opacity*brightness;
          rim+=trans*opacity*exp(-3.*cloud(p+light*.019,density));
          trans*=1.-opacity;
          if(trans<.006)break;
        }
        // Stereographic projection contracts smoothly to a point at zenith.
        // Integrate only where the upper banks can be seen.
        if(el>.14 && trans>.006){
          vec2 disk=ray.xz/(1.+ray.y);
          vec3 key=normalize(vec3(sun.xz,-sun.y*.63));
          float thin=.78*(1.-smoothstep(.03,.53,cover));
          for(int i=0;i<34;i++){
            vec3 p=vec3(disk,.324-(float(i)+.425+.15*jitter)*.0191);
            float d=highCloud(p,thin);
            if(d<.014)continue;
            float opacity=1.-exp(-1.28*d);
            float shade=highCloud(p+key*.022,thin)*.78+highCloud(p+key*.062,thin)*.72
                        +highCloud(p+key*.125,thin)*.43;
            float bounce=highCloud(p+vec3(.047,-.021,.058),thin);
            float brightness=.157+.511*exp(-1.42*shade)+.15*exp(-2.17*bounce)
                       +.112*smoothstep(.012,.233,p.z);
            lit+=trans*opacity*brightness;
            rim+=trans*opacity*exp(-3.*highCloud(p+key*.022,thin));
            trans*=1.-opacity;
            if(trans<.006)break;
          }
        }
        float visible=smoothstep(.0,.19,cover);
        float alpha=(1.-trans)*visible;
        lit*=visible;
        // A deepening cloud deck closes the gaps in overcast weather. Use
        // a direction vector so that every azimuth meets at the zenith.
        vec3 q=vec3(ray.x,ray.y*1.4,ray.z)*3.7+vec3(11.,.1,7.);
        float f=noise3(q)*.57+noise3(q*2.07)*.25+noise3(q*4.52)*.12+noise3(q*10.)*.06;
        float roof=smoothstep(.49,.87,cover)*smoothstep(.26,.51,f+cover-.165);
        lit+=(1.-alpha)*roof*clamp(.45+f*1.02+.25*ray.y,0.,1.);
        alpha+=(1.-alpha)*roof;
        gl_FragColor=vec4(alpha,lit,rim*visible,1.);
      }`,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return (cover) => {
    material.uniforms.cover.value = cover;
    const old = renderer.getRenderTarget(),
      dirty = renderer.shadowMap.needsUpdate;
    try {
      renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(target);
      renderer.render(quad, eye);
    } finally {
      renderer.setRenderTarget(old);
      renderer.shadowMap.needsUpdate = dirty;
    }
  };
}
