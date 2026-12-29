// Local stone coordinates keep veins in place on the island and on the
// individual submerged slabs. Triplanar sampling also covers steep faces.
export const limestoneColor = `
    vec3 w=abs(normalize(cross(dFdx(site),dFdy(site))));
    w*=w; w*=w; w/=max(.0001,w.x+w.y+w.z);
    vec3 p=site*vec3(.37,.49,.37);
    vec4 mass=texture2D(grain,p.yz)*w.x+texture2D(grain,p.xz)*w.y+texture2D(grain,p.xy)*w.z;
    vec3 small=p*4.27+.21*mass.bab;
    vec4 grit=texture2D(grain,small.yz,-.63)*w.x+texture2D(grain,small.xz,-.63)*w.y+texture2D(grain,small.xy,-.63)*w.z;
    vec2 fineUV=vec2(p.x-.53*p.z,p.y+.79*p.z+.23*p.x);
    vec4 sand=texture2D(grain,fineUV*18.+grit.ba*.5,-.89);
    // Deposits in the limestone buckle, split and taper out along the slab.
    float bedding=site.y+.135*site.x-.17*site.z+.47*(mass.b-.5)+.11*(grit.a-.48);
    vec4 layer=texture2D(grain,vec2((site.x+site.z)*.24,bedding*1.6)+mass.ab*.08,-.6);
    float band=smoothstep(.35,.65,layer.b+.16*(grit.a-.5));
    float joint=abs(mass.a-.492+.134*(grit.b-.5)+.027*(sand.a-.5));
    float crack=(1.-smoothstep(.003,.024+.011*mass.b,joint))*smoothstep(.31,.61,grit.a+.23*mass.b);
    float flake=smoothstep(.029,.088,joint)*(1.-smoothstep(.09,.133,joint));
    float pore=1.-smoothstep(.24,.38,sand.b+.12*(grit.r-.5));
    float salt=smoothstep(.55,.82,sand.a+.41*(grit.b-.45));
    float detail=stoneMask*(1.-smoothstep(32.,105.,length(vViewPosition)));
    float relief=detail*(.52*mass.b+.23*grit.a+.14*sand.b+.11*band-.29*crack+.086*flake-.128*pore);
    vec3 pigment=mix(vec3(.6,.46,.37),vec3(.99,.945,.87),band*.58+.42*grit.b);
    pigment*=.67+.52*mass.b+.38*(grit.a-.4)+.36*(sand.b-.45)+.18*flake-.32*pore;
    pigment+=vec3(.24,.25,.26)*salt;
    pigment*=mix(vec3(1.),vec3(.26,.21,.196),crack);
    diffuseColor.rgb*=mix(vec3(.96),pigment,detail);
`;
export const limestoneRelief = `
    #include <normal_fragment_maps>
    vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
    vec3 gx=cross(sy,normal),gy=cross(normal,sx);
    float det=dot(sx,gx);
    vec3 variation=dFdx(relief)*gx+dFdy(relief)*gy;
    normal=normalize(normal-.037*sign(det)*variation/max(.0000001,abs(det)));
`;
