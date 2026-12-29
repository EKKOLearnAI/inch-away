// The outer range and the detailed banks use the same snow line. The
// vertical projection breaks the strata up even on a near-vertical face.
export const glacierShader = `
  vec3 glacier(vec3 p, vec3 n, sampler2D stone, sampler2D soil) {
    vec2 ledge = vec2(p.x+.62*p.z,p.y-.27*p.x+.17*p.z);
    vec2 split = vec2(p.x-.35*p.z,p.y-.28*p.x+.37*p.z);
    vec2 vein=texture2D(stone,split*vec2(.14,.041)).rg;
    ledge+=2.*vein;
    float seam = texture2D(stone,ledge*vec2(.048,.225)).r;
    float band = texture2D(soil,ledge*vec2(.014,.069)).g;
    float grit = texture2D(stone,p.xz*.098+p.yy*.052).r;
    float streak = texture2D(stone,p.xz*.027+p.yy*.006).r;
    float grain = clamp(1.6*seam+1.13*band+grit+.55*streak,0.,1.);
    float altitude = p.y + 30.*(streak-.14) + 7.*(band-.11) + 4.*n.x;
    float coverage = smoothstep(51.,72.,altitude) * (1.-smoothstep(1210.,1325.,-p.z));
    // Vertical broken strata and blue ice in shaded clefts.
    float flake=texture2D(stone,vec2(.25*split.x,.64*split.y)+.66*vein).r;
    float fluting=texture2D(soil,vec2(.23*ledge.x,.023*p.y)+.34*vein).g;
    float flaw=smoothstep(.04,.29,flake+fluting*.85);
    float ribs=smoothstep(.22,.56,streak+.82*seam+.27*flake);
    float wind=clamp(.18*n.x-.14*n.z+.48*(fluting-.13),-.24,.19);
    float accumulation = n.y + .31*(grain-.54) + .08*n.z + .223*smoothstep(68.,108.,p.y)
          + (vein.g-.12)*.82 + .11*(streak-.14);
    float cleavage = texture2D(stone, vec2(dot(p.xz,vec2(.023,-.014))+.004*p.y,.054*split.y)+.14*vein).g;
    float facets = smoothstep(.074,.229,cleavage+.42*fluting-.32*vein.g);
    float runoff = texture2D(soil,vec2(ledge.x*.071,p.y*.011)+vec2(.006*split.y,.17*band)).r;
    float fan = smoothstep(.15,.33,runoff+.44*band+.21*grit)*smoothstep(.18,.6,n.y);
    float mantle=accumulation+.17*wind+.11*(ribs-.42)+.095*(flaw-.51)+.1*(facets-.52)+.195*fan;
    float ice = smoothstep(.52,.71,mantle+(coverage-1.)*.5)*coverage;
    float light = mountainLight(n) + .51*(vein.r-.15);
    float fissure=smoothstep(.072,.22,streak+.36*vein.r);
    float sun = smoothstep(-.26,.89,light+.14*(grain-.55)+.18*(facets-.5));
    vec3 gneiss = mix(vec3(.027,.044,.075),vec3(.29,.262,.223),sun)*(.29+grain)*(.57+.52*fissure)*(.55+.68*flaw+.23*ribs);
    gneiss*=.61+.73*facets;
    gneiss+=mix(vec3(.006,.017,.036),vec3(.073,.079,.093),fan)*(.43+.62*flaw);
    vec3 turf = mix(vec3(.070,.080,.044),vec3(.32,.23,.10),sun)*(.48+grain);
    vec3 ground = mix(turf,gneiss,max(smoothstep(49.,69.,altitude),1.-smoothstep(.46,.86,n.y)));
    vec3 snow = mix(vec3(.168,.30,.545),vec3(1.31,1.33,1.37),sun)*(.81+.17*grain+.155*fissure);
    snow *= .86+.13*smoothstep(.58,.97,mantle)+.09*flaw;
    return mix(ground,snow,ice);
  }
  float iceRegion(vec3 p){
    return smoothstep(880.,953.,-p.z) * (1.-smoothstep(1225.,1304.,-p.z))
      * smoothstep(-190.,-105.,p.x) * (1.-smoothstep(232.,347.,p.x));
  }
`;
