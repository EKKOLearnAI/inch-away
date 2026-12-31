import * as T from 'three';
import { surface } from './accumulation.ts';

// One weather state for the main view, reflected rays, terrain and car windows.
// atmosphere = overcast, haze, dusk, flash. Rain and snow are independent of haze.
export const skyUniforms = {
  packDepth: surface,
  fogExtinction: { value: 0 },
  cloudMap: { value: null },
  solarDir: { value: new T.Vector3(-0.94, 8.08, -11).normalize() },
  directSun: { value: 1 },
  night: { value: 0 },
  headlights: { value: 0 },
  atmosphere: { value: new T.Vector4() },
  storm: { value: 0 },
  cloudShift: { value: 0 },
  windSpeed: { value: 0 },
  skyOpen: { value: 0 },
  rain: { value: 0 },
  rainTime: { value: 0 },
  strike: { value: new T.Vector2() },
  discharge: { value: null },
};

export const skyShader = `
uniform sampler2D cloudMap;
uniform vec3 solarDir;
uniform float directSun,night;
uniform vec2 strike;
uniform sampler2D discharge;
uniform vec4 atmosphere;
uniform float cloudShift,skyOpen,storm,fogExtinction;

// One extinction law for terrain, empty depth and reflected sky. Thin mist
// is shallower above the horizon. In dense fog both paths become opaque.
vec3 throughFog(vec3 sceneColor,vec3 ray,float distanceInAir){
  if(fogExtinction<=0.) return sceneColor;
  float lift=smoothstep(.01,.48,ray.y);
  float path=min(distanceInAir,mix(180.,56.,lift));
  float transmission=exp(-path*fogExtinction);
  vec3 air=mix(vec3(.404,.475,.554),vec3(.134,.164,.201),storm);
  air=mix(air,vec3(.57,.384,.268),atmosphere.z*.74);
  air=mix(air,vec3(.028,.049,.099)*(1.-.43*storm),night);
  air+=atmosphere.w*vec3(.36,.46,.62);
  air*=1.+.105*clamp(ray.y,-.6,1.);
  return mix(air,sceneColor,transmission);
}

vec3 skyCloud(vec3 ray){
  float cw=cos(cloudShift),sw=sin(cloudShift);
  vec2 flow=mat2(cw,sw,-sw,cw)*ray.xz;
  return texture2D(cloudMap,vec2(atan(flow.x,-flow.y)*.15915494+.5,asin(clamp(ray.y,0.,1.))*.63661977)).rgb;
}

// Keep a sharp solar disk inside the bloom. The narrow rays project from
// the sun in world space, including on the water and reflected glass.
float sunburst(vec3 ray,float alpha){
  float r=length(ray-solarDir);
  if(r>.37 || alpha>.997 || atmosphere.x>=1. || solarDir.y<-.016 || ray.y<0.)return 0.;
  float clear=1.-skyCloud(solarDir).r;
  float disk=1.-smoothstep(.014,.0155,r);
  float glow=disk*7.+clear*.53*exp(-r*36.);
  float transmission=(1.-atmosphere.x)*(1.-alpha);
  // Follow the same dusk curve as the sky, including manual sun angles.
  // Fade the spokes from 26° to 15° and keep the disk and soft halo.
  float daylight=1.-smoothstep(0.,.5,atmosphere.z);
  if(daylight<=0.)return transmission*glow;
  vec3 side=abs(solarDir.y)>.999999 ? vec3(1.,0.,0.) : normalize(vec3(-solarDir.z,0.,solarDir.x));
  float a=atan(dot(ray,cross(side,solarDir)),dot(ray,side)+1e-7);
  float major=exp(-r*(11.+abs(sin(a*4.+.37))*119.));
  float minor=exp(-r*(19.+abs(cos(a*4.+.37))*183.));
  float fine=pow(abs(sin(a*13.+sin(a*7.))),18.)*exp(-r*27.);
  float glint=(major*2.12+minor*1.28+fine*.49)*(1.-smoothstep(.24,.37,r));
  return transmission*(glow+clear*daylight*glint);
}
// Sample the unit sphere directly so the stars stay fixed across the sky
// seam, the zenith and reflections. Only clear gaps transmit starlight.
float starlight(vec3 ray){
  vec3 p=ray*104.;
  vec3 seed=fract(floor(p)*vec3(.1031,.1030,.0973));
  seed+=dot(seed,seed.yzx+33.33);
  vec3 star=fract((seed.xxy+seed.yzz)*seed.zyx);
  vec3 d=fract(p)-(.23+.54*star);
  return smoothstep(.79,.99,star.z)*exp(-dot(d,d)*83.);
}
vec3 skyRadiance(vec3 ray){
  float sunward=clamp(dot(ray,solarDir),0.,1.);
  float h=max(0.,ray.y), dusk=atmosphere.z, gray=atmosphere.x;
  vec3 horizon=mix(vec3(1.09,.9,.62),vec3(.195,.54,.99),skyOpen);
  vec3 zenith=mix(vec3(.061,.248,.76),vec3(.011,.135,.51),skyOpen);
  float halo=pow(sunward,8.);
  horizon=mix(horizon,vec3(.95,.31,.12)+vec3(1.2,.62,.16)*halo,dusk);
  zenith=mix(zenith,vec3(.044,.075,.215),dusk);
  vec3 air=mix(horizon,zenith,1.-exp(-h*4.4));
  vec3 sunlight=mix(vec3(1.12,1.,.81),vec3(1.63,.69,.24),dusk);
  air+=sunlight*(halo*.044+pow(sunward,95.)*.126);
  vec3 cloud=skyCloud(ray);
  float alpha=cloud.r, light=cloud.g/max(.001,alpha);
  float visibility=smoothstep(.006,.055,h);
  vec3 shade=mix(vec3(.169,.352,.616),vec3(.122,.084,.15),dusk);
  vec3 white=mix(vec3(1.84,1.67,1.69),vec3(1.82,.634,.195),dusk);
  float glow=light+.11*cloud.b/max(.001,alpha);
  vec3 cumulus=mix(shade,white,smoothstep(.139,.94,glow));
  cumulus+=vec3(.088,.078,.103)*smoothstep(.09,.28,h)*(1.-dusk);
  cumulus+=sunlight*halo*(.25+1.25*(1.-alpha));
  vec3 ceiling=mix(vec3(.135,.171,.235),vec3(.87,.92,1.),light);
  ceiling*=1.-.71*storm;
  vec3 haze=mix(vec3(.516,.625,.764),vec3(.177,.221,.294),storm);
  air=mix(air,haze,gray);
  air=mix(air,mix(cumulus,ceiling,gray),alpha*visibility);
  if(night>0.){
    float clear=(1.-gray)*(1.-alpha*visibility);
    vec3 dark=mix(vec3(.026,.052,.115),vec3(.002,.006,.026),1.-exp(-h*5.));
    vec3 layer=mix(vec3(.009,.016,.037),vec3(.062,.092,.15),light);
    dark=mix(dark,layer,alpha*visibility);
    dark=mix(dark,vec3(.021,.034,.064)*(1.-.53*storm),gray);
    // As the disk dips, the upper sky cools first. Leave a narrow amber
    // strip over the horizon on the solar side through civil twilight.
    float afterglow=exp(-h*7.)*(.14+.86*halo)*(1.-gray);
    float fade=1.-pow(1.-night,2.8+1.5*h);
    air=mix(air,dark,fade);
    air+=vec3(.95,.275,.084)*afterglow*(4.*night*(1.-night));
    if(night>.35 && clear>.02 && h>.02)
      air+=vec3(.76,.86,1.)*starlight(ray)*clear*smoothstep(.02,.26,h)*smoothstep(.35,1.,night);
  }
  air+=sunlight*sunburst(ray,alpha);
  if(atmosphere.w>.001){
    float face=dot(ray.xz,strike.xy);
    float side=dot(ray.xz,vec2(-strike.y,strike.x));
    vec2 uv=vec2(.5+side/.57,h/.52);
    float channel=0.;
    if(face>.55&&abs(side)<.285&&h<.52)
      channel=texture2D(discharge,uv).r*(1.-smoothstep(.30,.51,h));
    float glow=exp(-9.*abs(side))*max(face,0.)*(.31+light*.91);
    air+=vec3(.55,.72,1.)*atmosphere.w*(.11+glow+channel*6.5);
  }
  return air;
}
vec3 skyLight(vec3 ray){
  return throughFog(skyRadiance(ray),ray,180.);
}`;
