import { mat } from './lib.ts';
import { skyShader, skyUniforms } from './sky.ts';
import type { Walker } from '../journey/walking.ts';
import { smooth, rand } from './lib.ts';

export const wheelRings = 32,
  ringCount = wheelRings + 8,
  shoulder = 0.068,
  waveSpeed = 1.06;

// Reuse the local puddle's spray pool and wave clock. A boot displaces
// water once at landing rather than pushing a bow wave during the swing.
export function puddleStep(walker: Walker, height, waterHeight, lane, width, ring, direction, drop) {
  const depth = (x, z) => Math.abs(x - lane(z)) > width ? 0 : Math.max(0, waterHeight(x, z) - height(x, z));
  walker.immersion = smooth(0.003, 0.13, depth(walker.x, walker.z));
  const step = walker.step;
  if (!step) return 0;
  const { x, z } = step;
  step.depth = depth(x, z);
  if (step.depth < 0.002) return 0;
  const force = (0.32 + 0.68 * smooth(0, 0.06, step.depth)) * Math.min(1, 0.49 + step.speed * 0.52);
  ring.set(x, z, 0, force);
  direction.set(0, 0, -1);
  for (let i = 0; i < Math.round(force * 17); i++) {
    const a = step.yaw + rand(-2.6, 2.6);
    const dx = -Math.sin(a), dz = -Math.cos(a);
    const speed = rand(0.4, 1.31) * force;
    Object.assign(drop(), {
      live: true, age: -rand(0, 0.052), r: rand(0.004, 0.011),
      x: x + dx * 0.077, z: z + dz * 0.077, y: waterHeight(x, z) + 0.015,
      vx: dx * speed, vz: dz * speed, vy: rand(0.55, 1.56) * force,
    });
  }
  return force;
}

// film.x is the depth above the road. film.y distinguishes snowmelt from mud. film.z is downhill speed.
export function puddleSurface(rings, wakeDirs, tyres, maps, mirror) {
  const surface = mat(0x75573b, 0.235, 0, { transparent: true });
  const varyings = 'varying float contact, crest, current; varying vec3 wash; varying vec4 pool, carUV;\n';
  surface.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, mirror, skyUniforms);
    shader.uniforms.streamBed = { value: maps.brown_mud_02_diff };
    shader.uniforms.tyres = { value: tyres };
    shader.uniforms.wakes = { value: rings };
    shader.uniforms.wakeDirs = { value: wakeDirs };
    shader.vertexShader =
      varyings +
      `uniform vec2 tyres[4]; uniform mat4 carProjector; attribute vec3 film;
       uniform vec3 wakeDirs[${wheelRings}]; uniform vec4 wakes[${ringCount}];\n` +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
      #include <beginnormal_vertex>
      pool=vec4(position.xz,film.xy);
      current=film.z;
      carUV=carProjector*vec4(position,1.);
      float depthMask=smoothstep(.001,.023,film.x);
      float displacement=0.;
      vec2 slope=vec2(0.);
      // Match the contact shadow as the tyre crosses from earth onto water.
      float nearest=1.;
      for(int k=0;k<4;k++){
        vec2 delta=position.xz-tyres[k];
        nearest=min(nearest,dot(delta,delta));
      }
      contact=1.-smoothstep(.002,.068,nearest);
      crest=0.;
      wash=vec3(0.);
      if(depthMask>0.) for(int i=0;i<${ringCount};i++){
        vec4 pulse=wakes[i];
        if(pulse.w<=0.)continue;
        vec2 d=position.xz-pulse.xy;
        float age=pulse.z;
        float radius=.036+age*.71;
        if(dot(d,d)>(radius+.24)*(radius+.24))continue;
        if(i>=${wheelRings}){
          // Landing drops leave small, short-lived rings.
          float len=length(d);
          float q=len-.018-age*.49;
          float ripple=exp(-q*q*580.)*pulse.w;
          displacement+=.003*ripple;
          slope-=3.48*q*ripple*d/max(.01,len);
          crest+=ripple*.29;
          continue;
        }
        // Water displaced by the tread spreads sideways along the existing
        // surface. The ridge then subsides into weaker concentric ripples.
        vec2 outward=wakeDirs[i].xy;
        float surge=wakeDirs[i].z;
        if(surge<0.){
          float len=length(d);
          float q=len-.079-age*.68;
          float pulseHeight=exp(-q*q*155.)*pulse.w;
          displacement+=.016*pulseHeight*cos(q*44.);
          slope-=.56*pulseHeight*sin(q*44.)*d/max(.01,len);
          crest+=pulseHeight*.73;
          continue;
        }
        vec2 tangent=vec2(-outward.y,outward.x);
        float span=dot(d,tangent);
        float side=dot(d,outward);
        vec2 advected=position.xz-outward*age*${waveSpeed};
        float chop=sin(dot(advected,vec2(37.,45.)))*cos(dot(advected,vec2(11.,-19.)));
        float q=side-(${shoulder}+age*${waveSpeed})+span*span*.87
          +.009*sin(position.x*23.+position.z*27.+age*9.)+.016*chop*surge;
        // A broad base supports the narrower crest pushed up in deeper water.
        float swell=exp(-span*span*65.)*pulse.w
          *(1.-smoothstep(.062,.39,age))*smoothstep(0.,.051,age);
        float lip=exp(-q*q*238.)*swell;
        float breaker=exp(-q*q*640.)*swell*surge*(.8+.39*chop);
        wash+=vec3(-outward*age*${waveSpeed},1.)*breaker;
        float trough=exp(-dot(d,d)*111.)*pulse.w*exp(-age*10.);
        float len=length(d);
        float r=len-radius+.009*sin(position.x*30.+position.z*16.+age*3.2);
        float envelope=exp(-r*r*128.)*pulse.w;
        float phase=r*49.+.41*sin(position.x*29.+position.z*17.);
        float wave=sin(phase);
        float ridge=.034*lip+.037*breaker;
        displacement+=ridge-.013*trough+.0036*envelope*wave;
        slope-=q*(16.18*lip+47.36*breaker)*(outward+1.74*span*tangent);
        slope+=2.89*trough*d-130.*span*ridge*tangent;
        slope+=.147*envelope*cos(phase)*d/max(.01,len);
        crest+=lip+breaker*.94+envelope*smoothstep(.35,1.,wave)*.34;
      }
      objectNormal.xz-=depthMask*slope;
      objectNormal=normalize(objectNormal);
     `,
        )
        .replace(
          '#include <begin_vertex>',
          `
      #include <begin_vertex>
      transformed.y+=depthMask*clamp(displacement,-.018,.102);
      crest*=depthMask;
      wash.xy=position.xz+wash.xy/max(.04,wash.z);
      wash.z*=depthMask;
     `,
        );
    shader.fragmentShader =
      varyings +
      `
      ${skyShader}
      uniform float rain,rainTime;
      uniform sampler2D streamBed, carImage;
      uniform samplerCube localScene;
      uniform float carAmount;
      // Stagger overlapping wave trains. A new impact gets a new location
      // within the cell. Both the crest and trough fall off with age.
      vec3 dropRing(vec2 p,float rate){
        vec2 cell=floor(p);
        float key=dot(cell,vec2(43.7,163.9));
        float cycle=rainTime*rate+fract(sin(key)*1564.);
        vec3 pick=fract(sin(key+floor(cycle)*57.+vec3(.18,9.76,27.3))*2478.);
        float age=fract(cycle);
        vec2 delta=fract(p)-.5-.4*(pick.xy-.5);
        float radius=length(delta);
        float d=(radius-.29*sqrt(age))*32.;
        float gain=(1.-age)*smoothstep(0.,.08,age)*smoothstep(pick.z-.14,pick.z+.06,rain);
        float ring=(exp(-d*d)-.66*exp(-(d+1.9)*(d+1.9)))*gain;
        return vec3(delta/max(.01,radius)*ring,abs(ring)+exp(-700.*radius*radius-18.*age)*gain*6.);
      }
      float flecks(vec2 p){
        vec2 i=floor(p), f=fract(p);
        vec4 k=vec4(0.,1.,61.,62.)+dot(i,vec2(1.,61.));
        vec4 v=fract(sin(k)*13758.5453);
        f=f*f*(3.-2.*f);
        return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
      }
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      // Let the actual lit road show through the last few millimetres.
      if(pool.z<.0008) discard;
      diffuseColor.a=smoothstep(.0008,.038,pool.z);
      // Keep the bed registered to the road even as the bow wave passes.
      float clearWater=pool.w;
      float deep=smoothstep(.002,.10,pool.z);
      vec3 gravel=texture2D(streamBed,pool.xy/vec2(4.75,-4.75)).rgb;
      vec3 sediment=mix(diffuseColor.rgb,vec3(.060,.095,.102),clearWater);
      vec3 bed=gravel*mix(vec3(1.14,.93,.72),vec3(.72,.78,.73),clearWater);
      diffuseColor.rgb=mix(bed,sediment,mix(.16,.62,deep)*(1.-.5*clearWater));
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      // Break up the sun reflection with fine irregular wavelets. Keep the
      // shallow margins rougher and the tyre wakes prominent in deeper water.
      vec2 wind=mat2(.96,-.28,.28,.96)*pool.xy;
      // Advect the small ripples with the runoff. Wakes stay anchored to the wheel contacts.
      wind.y+=rainTime*current;
      float patchiness=flecks(wind*2.6);
      wind+=.094*patchiness;
      vec2 crossWind=mat2(.8,.6,-.6,.8)*wind;
      vec2 waves=vec2(flecks(crossWind*vec2(17.,9.)),flecks(wind*vec2(8.,29.)))-.5;
      float beads=0.;
      if(rain>0.) {
        vec3 impacts=dropRing(pool.xy*2.22,1.21)+dropRing(crossWind*3.5+1.13,1.68)
                   +.6*dropRing(wind*5.1+.49,2.1);
        waves+=impacts.xy*1.82;
        beads=impacts.z*smoothstep(.001,.022,pool.z);
      }
      float strength=(.086+.063*patchiness)*smoothstep(0.,.022,pool.z);
      normal=normalize(normal+mat3(viewMatrix)*vec3(waves.x,0.,waves.y)*strength);
      roughnessFactor+=.065*(1.-deep)+.10*(patchiness-.5)-.035*clearWater;
      float foam=0.;
      if(wash.z>.04){
        vec2 p=wash.xy;
        float churn=smoothstep(.04,1.15,wash.z);
        float clusters=flecks(p*26.);
        float grain=flecks(p*104.);
        vec2 ripple=vec2(clusters,grain)-.5;
        normal=normalize(normal+mat3(viewMatrix)*vec3(ripple.x,0.,ripple.y)*churn*.84);
        foam=churn*smoothstep(.47,.82,mix(clusters,grain,.5));
      }
    `,
        )
        .replace(
          '#include <lights_fragment_end>',
          `
      #include <lights_fragment_end>
      // Soften direct sun while retaining a cool sky reflection in the shade.
      vec3 sunGlint=reflectedLight.directSpecular;
      float peak=max(max(sunGlint.r,sunGlint.g),sunGlint.b);
      reflectedLight.directSpecular*=.26/(1.+.86*peak);
      reflectedLight.indirectSpecular*=.48;
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      vec3 eye=normalize(vViewPosition);
      vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
      vec4 sceneColor=textureCube(localScene,ray);
      vec3 sky=min(vec3(1.08),skyLight(ray))*.83;
      vec3 surroundings=sceneColor.rgb+(1.-sceneColor.a)*sky;
      vec4 car=vec4(0.);
      if(carAmount>0. && carUV.w>0.){
        vec2 uv=.5+.5*carUV.xy/carUV.w;
        vec2 distortion=(normal.xy-nonPerturbedNormal.xy)*.067;
        uv+=distortion+vec2(.003,.014)*wash.z*waves;
        if(all(lessThan(abs(uv-.5),vec2(.498)))) car=texture2D(carImage,uv)*carAmount;
      }
      float grazing=1.-clamp(dot(eye,normal),0.,1.);
      float reflectivity=(.13+.34*grazing*grazing)*mix(.67,1.,deep);
      vec3 reflected=car.rgb+(1.-car.a)*surroundings;
      float amount=mix(reflectivity,.56,car.a)*smoothstep(.002,.045,pool.z);
      outgoingLight=mix(outgoingLight,reflected,amount);
      outgoingLight+=vec3(.101,.128,.17)*beads;
      outgoingLight*=1.-.60*contact;
      vec3 crestCol=mix(vec3(.54,.51,.39),vec3(.78,.91,1.),clearWater);
      vec3 foamCol=mix(vec3(.78,.64,.5),vec3(.95,.98,1.),clearWater);
      outgoingLight+=crestCol*min(mix(.28,.32,clearWater),crest*mix(.116,.13,clearWater))+foamCol*foam;
      #include <opaque_fragment>
    `,
        );
  };
  return surface;
}
