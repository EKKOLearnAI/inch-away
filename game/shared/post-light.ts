import { weatherNoise } from './outdoor.ts';

// Reuse the cinematic pass's reconstructed position. Warm pools are anchored
// to their lamps. The broken specular streaks move with the viewing direction.
export const postLight = `
 uniform mat4 postFromWorld;
 uniform vec3 eyePosition;
 uniform float postZ;
 uniform vec4 packDepth;
 uniform float rain, rainTime;
 ${weatherNoise}
 float pool(vec2 offset,vec2 radius){
   vec2 d=offset/radius;
   return exp(-dot(d,d));
 }
 float shimmer(vec2 p){
   vec2 cell=floor(p);
   float age=fract(2.4*rainTime+dropHash(cell));
   float r=length(fract(p)-.25-.5*vec2(dropHash(cell-31.),dropHash(cell)));
   return (1.-smoothstep(.01,.058,abs(r-age*.34)))*(1.-age)*smoothstep(.5,.77,dropHash(cell+11.));
 }
 float gleam(vec2 delta,float height,vec3 toEye){
   vec2 axis=normalize(toEye.xz+vec2(.0001));
   float along=dot(delta,axis);
   float width=length(delta-axis*along);
   float reach=min(4.,height*length(toEye.xz)/max(1.,toEye.y));
   return pool(vec2(width,along-.66*reach),vec2(.42,1.+reach*.36));
 }
 vec3 doorstep(vec3 c,vec3 world,vec3 normal,float night){
   vec3 local=(postFromWorld*vec4(world,1.)).xyz;
   float region=1.-smoothstep(10.,16.,length(local.xz));
   if(region==0.||local.y>1.72) return c;
   vec2 p=local.xz;
   float up=smoothstep(.21,.96,normal.y);
   float low=1.-smoothstep(.32,1.62,local.y);
   // Two lanterns mounted on the existing door frame and the arched windows.
   vec2 doors=vec2(abs(p.x)-.913,p.y-2.336);
   float light=pool(doors,vec2(1.08,1.36))+
     .43*pool(vec2(abs(p.x)-1.82,p.y-2.16),vec2(.75,1.06));
   float damp=max(rain,packDepth.w)*(1.-smoothstep(.06,.62,packDepth.z));
   c+=vec3(1.,.435,.129)*(.028+.245*up)*light*low*night;
   if(damp>0. && up>0. && local.y<.43){
     vec2 q=world.xz;
     float grain=.56*patchNoise(q*2.37)+.3*patchNoise(q.yx*7.65)+.14*patchNoise(q*18.);
     float reflective=smoothstep(.466,.69,grain);
     float glint=.74*patchNoise(q*vec2(5.,9.1))+.26*patchNoise(q*22.);
     float splash=rain*shimmer(q*3.2);
     vec3 view=eyePosition-world;
     vec3 dir=mat3(postFromWorld)*view;
     float spec=gleam(p-vec2(-.913,2.336),1.84,dir)+gleam(p-vec2(.913,2.336),1.84,dir)+
       .48*(gleam(p-vec2(1.82,2.16),1.51,dir)+gleam(p-vec2(-1.82,2.16),1.51,dir));
     float strength=up*damp*region*(1.-smoothstep(.14,.43,local.y));
     c+=strength*reflective*vec3(.027,.049,.073)*(.58+glint+3.2*splash);
     c+=strength*(.095+.905*reflective)*night*vec3(1.68,.686,.204)*spec*
         (.12+glint*glint*1.64+1.75*splash+.24*rain*patchNoise(q*vec2(9.,37.)+rainTime));
   }
   return c;
 }
`;
