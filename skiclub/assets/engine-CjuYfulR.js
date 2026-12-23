import{am as vt,an as pt,a1 as _,ao as M,a4 as z,ap as xt,aq as it,a0 as O,ar as q,as as st,at}from"./index-Cvv94NgM.js";function j(){const n=[],p=(v,c,r,A)=>{const x=[c[0]-v[0],c[1]-v[1],c[2]-v[2]],w=[r[0]-v[0],r[1]-v[1],r[2]-v[2]],R=[x[1]*w[2]-x[2]*w[1],x[2]*w[0]-x[0]*w[2],x[0]*w[1]-x[1]*w[0]],b=Math.hypot(...R)||1;for(const C of[v,c,r])n.push(...C,R[0]/b,R[1]/b,R[2]/b,A)},E=(v,c,r,A,x)=>{p(v,c,r,x),p(v,r,A,x)};return{tri:p,quad:E,box:(v,c,r,A,x,w,R,b=R)=>{E([v,c,w],[A,c,w],[A,x,w],[v,x,w],R),E([A,c,r],[v,c,r],[v,x,r],[A,x,r],R),E([A,c,w],[A,c,r],[A,x,r],[A,x,w],R),E([v,c,r],[v,c,w],[v,x,w],[v,x,r],R),E([v,x,w],[A,x,w],[A,x,r],[v,x,r],b)},cone:(v,c,r,A,x)=>{for(let w=0;w<A;w++){const R=w/A*Math.PI*2,b=(w+1)/A*Math.PI*2;p([Math.cos(b)*r,v,Math.sin(b)*r],[Math.cos(R)*r,v,Math.sin(R)*r],[0,c,0],x)}},done:()=>new Float32Array(n)}}function wt(){const n=j();return n.cone(.04,.6,.3,5,0),n.cone(.32,.86,.22,5,0),n.cone(.62,1.02,.135,5,1),n.done()}function At(){const n=j();n.box(-.5,0,-.38,.5,.5,.38,0);const[p,E,S]=[.58,.46,.95];n.quad([-p,E,.5],[p,E,.5],[p,S,0],[-p,S,0],1),n.quad([p,E,-.5],[-p,E,-.5],[-p,S,0],[p,S,0],1),n.tri([.5,.5,.38],[.5,.5,-.38],[.5,S-.05,0],0),n.tri([-.5,.5,-.38],[-.5,.5,.38],[-.5,S-.05,0],0);for(const T of[-.28,.18])n.quad([T,.16,.39],[T+.16,.16,.39],[T+.16,.36,.39],[T,.36,.39],2);return n.done()}function Et(){const n=j();n.box(-.2,0,-.32,1.1,.5,.32,0),n.quad([-.2,.46,.4],[1.16,.46,.4],[1.16,.95,0],[-.2,.95,0],1),n.quad([1.16,.46,-.4],[-.2,.46,-.4],[-.2,.95,0],[1.16,.95,0],1),n.tri([1.1,.5,.32],[1.1,.5,-.32],[1.1,.93,0],0),n.box(-.62,0,-.22,-.18,1.45,.22,0);const p=.29,[E,S,T]=[-.4,1.42,2.3],t=[[E-p,S,p],[E+p,S,p],[E+p,S,-p],[E-p,S,-p]];for(let v=0;v<4;v++)n.tri(t[v],t[(v+1)%4],[E,T,0],2);return n.done()}function Rt(){const n=j();return n.box(-.035,0,-.035,.035,1,.035,0),n.box(-.3,.93,-.03,.3,1,.03,0,1),n.done()}function bt(){const n=j();return n.box(-.5,-.5,0,.5,.5,1,0),n.done()}function yt(){const n=j();return n.box(-.24,0,-.75,-.1,.06,.75,2),n.box(.1,0,-.75,.24,.06,.75,2),n.box(-.2,.06,-.12,.2,.42,.14,2),n.box(-.27,.4,-.17,.27,.82,.17,0),n.box(-.14,.82,-.14,.14,1.06,.14,2),n.done()}const ut=`
uniform float uSun;
uniform vec2 uSunDir;   // horizontal direction towards the sun
uniform float uMap;     // 0 = landscape, 1 = drawn like a trail map

vec3 sunDirection() { return normalize(vec3(uSunDir.x * cos(uSun), sin(uSun), uSunDir.y * cos(uSun))); }
vec3 sunColour() {
  float day = smoothstep(0.05, 0.6, uSun);
  vec3 c = mix(vec3(1.55, 0.50, 0.26), vec3(1.22, 1.0, 0.82), smoothstep(0.02, 0.30, uSun));
  return mix(c, vec3(1.02, 0.99, 0.95), day);
}
vec3 skyColour() {
  float day = smoothstep(0.02, 0.55, uSun);
  return mix(vec3(0.115, 0.185, 0.42), vec3(0.50, 0.65, 0.90), day);
}
`,Mt=`#version 300 es
precision highp float;
layout(location = 0) in vec2 aGrid;
layout(location = 1) in float aHeight;
uniform mat4 uViewProj;
uniform vec3 uEye;
out vec3 vPos;
out float vDist;
void main() {
  vPos = vec3(aGrid.x, aHeight, aGrid.y);
  vDist = distance(vPos, uEye);
  gl_Position = uViewProj * vec4(vPos, 1.0);
}`,St=`#version 300 es
precision highp float;
precision highp int;
in vec3 vPos;
in float vDist;
uniform sampler2D uSurface;   // normal.xz, horizon, occlusion
uniform sampler2D uRunIds;    // run index, progress along the run
uniform sampler2D uRunMask;   // line, groomed snow
uniform vec3 uRunColours[8];
uniform float uDrawn;         // 0…1: how much of the runs is drawn
uniform float uSelected;      // −1 = none
uniform float uPulse;
uniform float uHeightScale;
uniform vec3 uFog;
uniform vec2 uFogRange;
uniform float uNight;
out vec4 fragColour;
${ut}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// Strokes that run downhill, like hachures. Turning the noise freely with the slope would swirl it
// like wood grain, so it only knows eight directions and blends between the two closest.
float hachures(vec2 p, vec2 down) {
  float a = atan(down.y, down.x) / 0.7853982;
  float k = floor(a);
  float result = 0.0;
  for (int i = 0; i < 2; i++) {
    float t = (k + float(i)) * 0.7853982;
    vec2 d = vec2(cos(t), sin(t));
    vec2 q = vec2(dot(p, vec2(-d.y, d.x)), dot(p, d)) + mod(k + float(i), 8.0) * 3.7;
    float strokes = noise(q * vec2(150.0, 26.0)) * 0.6 + noise(q * vec2(330.0, 60.0)) * 0.4;
    float weight = smoothstep(0.2, 0.8, a - k);
    result += strokes * (i == 0 ? 1.0 - weight : weight);
  }
  return result;
}
void main() {
  vec2 uv = vPos.xz * 0.5 + 0.5;
  vec4 s = texture(uSurface, uv);
  vec2 nxz = s.xy;
  vec3 n = normalize(vec3(nxz.x, sqrt(max(0.02, 1.0 - dot(nxz, nxz))), nxz.y));
  float h = vPos.y / uHeightScale;

  // fine structure the mesh is too coarse for
  float strokes = hachures(vPos.xz, nxz + 1e-4);
  float steep = 1.0 - n.y;

  float rock = smoothstep(0.27, 0.40, steep + (strokes - 0.5) * 0.34) * smoothstep(0.10, 0.30, h);
  vec3 snow = vec3(0.955, 0.975, 1.0);
  vec3 stone = mix(vec3(0.24, 0.29, 0.40), vec3(0.42, 0.46, 0.56), strokes);
  vec3 albedo = mix(snow, stone, rock * mix(0.92, 0.72, uMap));

  // groomed runs
  vec2 mask = texture(uRunMask, uv).rg;
  albedo = mix(albedo, snow, mask.g * 0.85);

  vec3 sun = sunDirection();
  float horizon = s.z * 1.5707963;
  float lit = smoothstep(horizon - 0.035, horizon + 0.05, uSun + 0.012);
  float facing = dot(n, sun);
  float lambert = max(facing, 0.0);
  float wrap = max(facing * 0.6 + 0.4, 0.0);
  float occ = mix(0.35, 1.0, s.w * s.w);

  // low sun: normalise the grazing light so the first rays glow instead of being grey
  float gain = mix(2.3, 1.05, smoothstep(0.05, 0.75, uSun));
  vec3 colour = albedo * (skyColour() * occ * (0.62 + 0.38 * n.y) + sunColour() * lambert * lit * gain * 0.80);
  colour += albedo * sunColour() * 0.07 * wrap * smoothstep(0.0, 0.3, uSun);

  // trail map look: relief shading in glacier blue with contour lines
  float relief = clamp(0.5 + 0.62 * dot(n - vec3(0.0, 1.0, 0.0), vec3(uSunDir.x, 0.25, uSunDir.y)) * 1.35, 0.0, 1.0);
  vec3 mapSnow = mix(vec3(0.46, 0.63, 0.84), vec3(0.985, 0.992, 1.0), smoothstep(0.10, 0.62, relief));
  mapSnow = mix(mapSnow, mix(vec3(0.25, 0.36, 0.55), vec3(0.62, 0.71, 0.84), relief + (strokes - 0.5) * 0.5), rock * (1.0 - mask.g) * 0.85);
  mapSnow *= mix(0.82, 1.0, s.w);
  float level = h * 36.0;
  float width = fwidth(level);
  float line = 1.0 - smoothstep(width * 0.6, width * 1.5, abs(fract(level - 0.5) - 0.5));
  float major = 1.0 - smoothstep(width * 0.9, width * 2.1, abs(fract(level / 6.0 - 0.5) - 0.5) * 6.0);
  float contour = max(line * 0.30, major * 0.60) * step(0.4, level) * (1.0 - smoothstep(0.28, 0.7, width));
  mapSnow = mix(mapSnow, vec3(0.20, 0.42, 0.70), contour * (1.0 - mask.g * 0.75));
  colour = mix(colour, mapSnow, uMap);

  // the runs themselves
  vec2 info = texture(uRunIds, uv).rg;
  int id = int(info.r * 255.0 / 28.0 + 0.5) - 1;
  if (id >= 0 && id < 8) {
    vec3 run = uRunColours[id];
    float visible = 1.0 - smoothstep(uDrawn - 0.015, uDrawn + 0.005, info.g * 0.985);
    float chosen = float(abs(uSelected - float(id)) < 0.5);
    float dim = uSelected < -0.5 ? 1.0 : mix(0.55, 1.0, chosen);
    float runner = chosen * exp(-pow((info.g - uPulse) * 16.0, 2.0));
    vec3 ink = mix(run, vec3(1.0), runner * 0.85);
    ink *= mix(0.75 + 0.35 * lambert * lit, 1.0, max(uMap, 0.4));
    float strength = smoothstep(0.30, 0.62, mask.r + chosen * 0.12) * visible * dim;
    colour = mix(colour, ink, strength);
  }

  colour = mix(colour, colour * vec3(0.16, 0.22, 0.42), uNight);

  float fog = smoothstep(uFogRange.x, uFogRange.y, vDist) * (1.0 - 0.55 * h);
  colour = mix(colour, uFog, fog);

  // melt into the page behind the canvas at the far rim of the map
  vec2 rim = smoothstep(vec2(1.0), vec2(0.86), abs(vPos.xz));
  float alpha = rim.x * mix(rim.y, 1.0, step(0.0, vPos.z) * (1.0 - uMap));
  fragColour = vec4(colour * alpha, alpha);
}`,Tt=`#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aPart;      // 0 = main colour, 1 = snow, 2 = accent
layout(location = 3) in vec4 iPlace;      // xyz, turn
layout(location = 4) in vec3 iScale;
layout(location = 5) in vec3 iColour;
layout(location = 6) in vec3 iAccent;
layout(location = 7) in vec2 iLight;      // horizon, occlusion at the foot of the prop
uniform mat4 uViewProj;
uniform vec3 uEye;
uniform vec3 uFog;
uniform vec2 uFogRange;
uniform float uNight;
uniform float uGrow;
out vec3 vColour;
${ut}
void main() {
  float c = cos(iPlace.w), s = sin(iPlace.w);
  vec3 local = aPos * iScale * uGrow;
  vec3 world = vec3(local.x * c + local.z * s, local.y, -local.x * s + local.z * c) + iPlace.xyz;
  vec3 n = normalize(aNormal / iScale);
  n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
  vec3 albedo = aPart < 0.5 ? iColour : (aPart < 1.5 ? vec3(0.955, 0.975, 1.0) : iAccent);
  float lit = smoothstep(iLight.x - 0.05, iLight.x + 0.06, uSun + 0.02);
  float lambert = max(dot(n, sunDirection()), 0.0);
  float gain = mix(2.0, 1.05, smoothstep(0.05, 0.75, uSun));
  vec3 colour = albedo * (skyColour() * (0.62 + 0.38 * n.y) * iLight.y + sunColour() * lambert * lit * gain * 0.8);
  colour = mix(colour, albedo * (0.70 + 0.30 * max(dot(n, normalize(vec3(uSunDir.x, 0.9, uSunDir.y))), 0.0)), uMap);
  vec3 dark = colour * vec3(0.16, 0.22, 0.42);
  // at night the accent parts (windows) glow
  if (aPart > 1.5) dark = iAccent * 1.05;
  colour = mix(colour, dark, uNight);
  float fog = smoothstep(uFogRange.x, uFogRange.y, distance(world, uEye)) * 0.9;
  vColour = mix(colour, uFog, fog);
  gl_Position = uViewProj * vec4(world, 1.0);
}`,Pt=`#version 300 es
precision mediump float;
in vec3 vColour;
out vec4 fragColour;
void main() { fragColour = vec4(vColour, 1.0); }`,_t=`#version 300 es
precision highp float;
uniform mat4 uViewProj;
uniform vec3 uEye;
uniform vec3 uCentre;
uniform float uTime;
uniform float uPixels;
out float vAlpha;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {
  float id = float(gl_VertexID);
  vec3 seed = vec3(hash(id), hash(id + 0.37), hash(id + 0.71));
  float fall = 0.035 + seed.x * 0.035;
  vec3 p = seed;
  p.y = fract(seed.y - uTime * fall);
  p.x = fract(seed.x + uTime * 0.012 + 0.010 * sin(uTime * (0.6 + seed.z) + id));
  vec3 world = uCentre + (p - vec3(0.5, 0.35, 0.5)) * vec3(2.2, 1.3, 2.2);
  gl_Position = uViewProj * vec4(world, 1.0);
  float d = distance(world, uEye);
  gl_PointSize = clamp((0.0022 + 0.0030 * seed.z) * uPixels / max(d, 0.35), 1.0, 9.0);
  vAlpha = smoothstep(0.25, 0.6, d) * smoothstep(0.0, 0.08, p.y) * smoothstep(1.0, 0.9, p.y) * (0.35 + 0.55 * seed.z);
}`,kt=`#version 300 es
precision mediump float;
in float vAlpha;
out vec4 fragColour;
void main() {
  float a = smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5)) * vAlpha;
  fragColour = vec4(vec3(a), a);
}`,W=15,Ft=[Math.cos(at),Math.sin(at)],L=1024;function ct(n){let p=n;return()=>(p=p*1664525+1013904223>>>0,p/4294967296)}let tt=null;const ot=new Map;function Dt({heights:n,horizon:p,occlusion:E}){const S=new Float32Array(M*M*4),T=2/(M-1),t=(c,r)=>n[O(r,0,M-1)*M+O(c,0,M-1)],v=(c,r,A)=>{const x=O((r-.5)/2,0,q-1.001),w=O((A-.5)/2,0,q-1.001),R=Math.floor(w)*q+Math.floor(x),[b,C]=[x%1,w%1];return(c[R]*(1-b)+c[R+1]*b)*(1-C)+(c[R+q]*(1-b)+c[R+q+1]*b)*C};for(let c=0;c<M;c++)for(let r=0;r<M;r++){const A=(c*M+r)*4,x=t(r-1,c-1)+2*t(r-1,c)+t(r-1,c+1),w=t(r+1,c-1)+2*t(r+1,c)+t(r+1,c+1),R=t(r-1,c-1)+2*t(r,c-1)+t(r+1,c-1),b=t(r-1,c+1)+2*t(r,c+1)+t(r+1,c+1),C=(x-w)/(8*T),X=(R-b)/(8*T),N=Math.hypot(C,1,X);S[A]=C/N,S[A+1]=X/N,S[A+2]=v(p,r,c)/255,S[A+3]=v(E,r,c)/255}return S}const Ct={camera:{target:[.1,.2,-.1],distance:2.2,azimuth:0,elevation:14,fov:32},sun:.9,map:0,night:0,fog:[.8,.88,.96],fogRange:[2.2,4.2],drawn:0,selected:-1,pulse:0,snow:0,grow:1,time:0,skiers:!0};async function Lt(n,p=[],{detail:E="high",skierRun:S=0}={}){const T=await vt(),t=n.getContext("webgl2",{alpha:!0,antialias:!0,premultipliedAlpha:!0,powerPreference:"low-power"});if(!t)return null;const v=E==="low",c=p.map(u=>pt(u.path));let r=null;function A(u,o){const s=t.createProgram();for(const[e,f]of[[t.VERTEX_SHADER,u],[t.FRAGMENT_SHADER,o]]){const h=t.createShader(e);if(t.shaderSource(h,f),t.compileShader(h),!t.getShaderParameter(h,t.COMPILE_STATUS)&&!t.isContextLost())throw new Error(t.getShaderInfoLog(h)||"Shader");t.attachShader(s,h),t.deleteShader(h)}if(t.linkProgram(s),!t.getProgramParameter(s,t.LINK_STATUS)&&!t.isContextLost())throw new Error(t.getProgramInfoLog(s)||"Program");const l={},a=t.getProgramParameter(s,t.ACTIVE_UNIFORMS);for(let e=0;e<a;e++){const f=t.getActiveUniform(s,e).name.replace("[0]","");l[f]=t.getUniformLocation(s,f)}return{p:s,u:l}}function x(u,o,{width:s,height:l,nearest:a=!1,mipmap:e=!1}={}){const f=t.createTexture();t.activeTexture(t.TEXTURE0+u),t.bindTexture(t.TEXTURE_2D,f),t.pixelStorei(t.UNPACK_COLORSPACE_CONVERSION_WEBGL,t.NONE),s?t.texImage2D(t.TEXTURE_2D,0,t.RGBA16F,s,l,0,t.RGBA,t.FLOAT,o):t.texImage2D(t.TEXTURE_2D,0,t.RGBA8,t.RGBA,t.UNSIGNED_BYTE,o);const h=a?t.NEAREST:t.LINEAR;return e&&t.generateMipmap(t.TEXTURE_2D),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,e?t.LINEAR_MIPMAP_LINEAR:h),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,h),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),f}tt??=Dt(T);const w=(u,o)=>{const s=O(Math.round((u+1)/2*(M-1)),0,M-1),a=(O(Math.round((o+1)/2*(M-1)),0,M-1)*M+s)*4,[e,f,h,i]=tt.subarray(a,a+4);return{up:Math.sqrt(Math.max(0,1-e*e-f*f)),light:[h*(Math.PI/2),.35+.65*i**2]}};function R(){const u=()=>{const i=document.createElement("canvas");i.width=i.height=L;const g=i.getContext("2d",{willReadFrequently:!0});return g.fillStyle="#000",g.fillRect(0,0,L,L),g.lineJoin="round",[i,g]},o=i=>(i+1)/2*L,[s,l]=u(),[a,e]=u();e.globalCompositeOperation="lighter",c.forEach((i,g)=>{l.lineWidth=15,l.lineCap="butt";for(let d=0;d<i.length-1;d++){const P=i[Math.min(i.length-1,d+2)];l.strokeStyle=`rgb(${(g+1)*28}, ${Math.round(d/(i.length-1)*255)}, 0)`,l.beginPath(),l.moveTo(o(i[d][0]),o(i[d][1])),l.lineTo(o(P[0]),o(P[1])),l.stroke()}const m=()=>{e.beginPath(),i.forEach(([d,P],D)=>e[D?"lineTo":"moveTo"](o(d),o(P))),e.stroke()};if(e.lineCap="round",e.setLineDash([]),!p[g].dashed)for(const[d,P]of[[26,70],[20,80],[14,105]])e.lineWidth=d,e.strokeStyle=`rgb(0, ${P}, 0)`,m();e.lineCap=p[g].dashed?"butt":"round",e.setLineDash(p[g].dashed?[11,8]:[]),e.lineWidth=5.5,e.strokeStyle="rgb(255, 0, 0)",m()});const f=e.getImageData(0,0,L,L).data;return{ids:s,mask:a,onRun:(i,g)=>{const m=Math.round((i+1)/2*(L-1)),P=(Math.round((g+1)/2*(L-1))*L+m)*4;return f[P]+f[P+1]>20}}}const b=(u,o,s,{turn:l=0,scale:a,colour:e,accent:f=[.1,.1,.12],y:h,lift:i=0})=>{const{light:g}=w(o,s);u.push(o,(h??T.heightAt(o,s))+i,s,l,...a,...e,...f,...g)};function C(u){const o=ct(77),s=[],l=v?1100:2600,a=(e,f)=>Math.sin(e*9.1+1.3)*Math.cos(f*8.3-.7)+.6*Math.sin(e*21+f*17)+.25;for(let e=0;e<l*14&&s.length<l*W;e++){const f=o()*1.84-.92,h=o()*1.75-.85,g=T.heightAt(f,h)/it,{up:m}=w(f,h),d=g<.03;if(g>.44||m<.74||u(f,h)||Math.hypot(f-z.x,(h-z.z)*1.3)<.2||Math.abs(f-(_.from[0]+(_.to[0]-_.from[0])*((h-_.from[1])/(_.to[1]-_.from[1]))))<.022&&h>_.to[1]-.03&&h<_.from[1]+.03||a(f,h)+(g>.36?-.7:0)-(d?1:0)<o()*.9-.15)continue;const D=(.026+o()*.022)*(g>.34?.72:1),y=o()*.05;b(s,f,h,{turn:o()*6.28,scale:[D,D*(1+o()*.35),D],colour:[.07+y,.19+y,.23+y],lift:-.002})}return s}function X(){const u=ct(4703),o=[],s=[1,.78,.36],l=[[.93,.89,.8],[.86,.78,.66],[.78,.55,.38],[.95,.94,.9],[.62,.42,.3]];for(let e=0;e<44;e++){const f=u()*Math.PI*2,h=Math.sqrt(u())*.19,i=z.x+Math.cos(f)*h*1.35,g=z.z+Math.sin(f)*h*.62;if(Math.hypot(i-z.church[0],g-z.church[1])<.045)continue;const m=.02+u()*.012;b(o,i,g,{turn:Math.round(u()*3)*.8+.2,scale:[m*1.25,m,m],colour:l[Math.floor(u()*l.length)],accent:s})}b(o,-.11,.6,{turn:.3,scale:[.04,.024,.026],colour:[.45,.3,.2],accent:s});const a=[];return b(a,...z.church,{turn:.25,scale:[.042,.042,.042],colour:[.95,.93,.88],accent:[.62,.2,.14]}),{houses:o,church:a}}const N=Array.from({length:_.pylons},(u,o)=>{const s=o/(_.pylons-1),l=_.from[0]+(_.to[0]-_.from[0])*s,a=_.from[1]+(_.to[1]-_.from[1])*s;return[l,T.heightAt(l,a)+.05,a]}),Y=Math.atan2(_.to[0]-_.from[0],_.to[1]-_.from[1]);function lt(){const u=[],o=[],s=[.16,.18,.22];for(const[a,,e]of N)b(u,a,e,{turn:Y,scale:[.05,.05,.05],colour:s});const l=[Math.cos(Y),-Math.sin(Y)];for(let a=0;a<N.length-1;a++){const[e,f]=[N[a],N[a+1]];for(const h of[-1,1])for(let g=0;g<14;g++){const m=g/14,d=Math.sin((m+.5/14)*Math.PI)*.006,P=e[0]+(f[0]-e[0])*m+l[0]*.0135*h,D=e[2]+(f[2]-e[2])*m+l[1]*.0135*h,y=e[1]+(f[1]-e[1])*(m+.5/14)-d,k=Math.hypot(f[0]-e[0],f[2]-e[2])/14*1.15;b(o,P,D,{turn:Y,scale:[.0016,.0026,k],colour:s,y})}}return{pylons:u,beams:o}}const $=JSON.stringify([E,p.map(({path:u,dashed:o})=>[u,o])]);if(!ot.has($)){const{ids:u,mask:o,onRun:s}=R();ot.set($,{ids:u,mask:o,trees:C(s),...X(),...lt()})}const V=ot.get($),K=new Float32Array(18*W);function ft(u,o){const s=c[o]??c[S];if(!s)return 0;const l=s.length-1;for(let a=0;a<18;a++){const e=(u*.021+a/18+Math.sin(a*7.3)*.012+1)%1,f=e*l,h=Math.min(l-1,Math.floor(f)),[i,g]=[s[h],s[h+1]],m=g[0]-i[0],d=g[1]-i[1],P=Math.hypot(m,d)||1,D=e*95+a*1.7,y=Math.sin(D)*.0135,k=i[0]+m*(f-h)+-d/P*y,F=i[1]+d*(f-h)+m/P*y,B=Math.atan2(m,d)+Math.cos(D)*-.75,I=.021*Math.min(1,e*30,(1-e)*30),{light:J}=w(k,F),U=st[a%st.length];K.set([k,T.heightAt(k,F),F,B,I,I,I,...U,.09,.1,.13,...J],a*W)}return 18}function et(){const u=v?2:1,o=Math.floor((M-1)/u)+1,s=new Float32Array(o*o*3);for(let y=0;y<o;y++)for(let k=0;k<o;k++){const F=(y*o+k)*3,[B,I]=[Math.min(M-1,k*u),Math.min(M-1,y*u)];s[F]=B/(M-1)*2-1,s[F+1]=I/(M-1)*2-1,s[F+2]=T.heights[I*M+B]}const l=new Uint32Array((o-1)*(o-1)*6);let a=0;for(let y=0;y<o-1;y++)for(let k=0;k<o-1;k++){const F=y*o+k;l.set([F,F+o,F+1,F+1,F+o,F+o+1],a),a+=6}const e=A(Mt,St),f=A(Tt,Pt),h=A(_t,kt),i=t.createVertexArray();t.bindVertexArray(i),t.bindBuffer(t.ARRAY_BUFFER,t.createBuffer()),t.bufferData(t.ARRAY_BUFFER,s,t.STATIC_DRAW),t.enableVertexAttribArray(0),t.vertexAttribPointer(0,2,t.FLOAT,!1,12,0),t.enableVertexAttribArray(1),t.vertexAttribPointer(1,1,t.FLOAT,!1,12,8),t.bindBuffer(t.ELEMENT_ARRAY_BUFFER,t.createBuffer()),t.bufferData(t.ELEMENT_ARRAY_BUFFER,l,t.STATIC_DRAW);const g=(y,k,F=t.STATIC_DRAW)=>{const B=t.createVertexArray();t.bindVertexArray(B),t.bindBuffer(t.ARRAY_BUFFER,t.createBuffer()),t.bufferData(t.ARRAY_BUFFER,y,t.STATIC_DRAW);for(const[U,Z,Q]of[[0,3,0],[1,3,12],[2,1,24]])t.enableVertexAttribArray(U),t.vertexAttribPointer(U,Z,t.FLOAT,!1,28,Q);const I=t.createBuffer();t.bindBuffer(t.ARRAY_BUFFER,I),t.bufferData(t.ARRAY_BUFFER,k,F);const J=W*4;for(const[U,Z,Q]of[[3,4,0],[4,3,16],[5,3,28],[6,3,40],[7,2,52]])t.enableVertexAttribArray(U),t.vertexAttribPointer(U,Z,t.FLOAT,!1,J,Q),t.vertexAttribDivisor(U,1);return{vao:B,buffer:I,vertices:y.length/7,count:k.length/W}},m=y=>new Float32Array(y),d=[g(wt(),m(V.trees)),g(At(),m(V.houses)),g(Et(),m(V.church)),g(Rt(),m(V.pylons)),g(bt(),m(V.beams))],P=g(yt(),K,t.DYNAMIC_DRAW),D=t.createVertexArray();t.bindVertexArray(null),x(0,tt,{width:M,height:M,mipmap:!1}),x(1,V.ids,{nearest:!0}),x(2,V.mask,{mipmap:!0}),r={terrain:e,prop:f,snow:h,terrainVao:i,indexCount:l.length,props:d,skiers:P,snowVao:D}}function nt(u){u.preventDefault(),r=null}function rt(){et()}n.addEventListener("webglcontextlost",nt),n.addEventListener("webglcontextrestored",rt),et();let H=null;const G={width:1,height:1};function ht(u=2){const o=Math.min(window.devicePixelRatio||1,u);G.width=n.clientWidth,G.height=n.clientHeight;const s=Math.max(1,Math.round(G.width*o)),l=Math.max(1,Math.round(G.height*o));(n.width!==s||n.height!==l)&&(n.width=s,n.height=l)}function mt(u){const o={...Ct,...u};if(H=xt(o.camera,n.width/Math.max(1,n.height)),!r||t.isContextLost())return;const{eye:s,viewProj:l}=H,{terrain:a,prop:e,snow:f}=r;t.viewport(0,0,n.width,n.height),t.clearColor(0,0,0,0),t.clear(t.COLOR_BUFFER_BIT|t.DEPTH_BUFFER_BIT),t.enable(t.DEPTH_TEST),t.enable(t.BLEND),t.blendFunc(t.ONE,t.ONE_MINUS_SRC_ALPHA);const h=({p:m,u:d})=>(t.useProgram(m),t.uniformMatrix4fv(d.uViewProj,!1,l),t.uniform3fv(d.uEye,s),d.uSun&&t.uniform1f(d.uSun,o.sun),d.uSunDir&&t.uniform2fv(d.uSunDir,Ft),d.uMap&&t.uniform1f(d.uMap,o.map),d.uFog&&t.uniform3fv(d.uFog,o.fog),d.uFogRange&&t.uniform2fv(d.uFogRange,o.fogRange),d.uNight&&t.uniform1f(d.uNight,o.night),d);let i=h(a);t.uniform1i(i.uSurface,0),t.uniform1i(i.uRunIds,1),t.uniform1i(i.uRunMask,2);const g=new Float32Array(24);if(p.slice(0,8).forEach((m,d)=>g.set(m.colour,d*3)),t.uniform3fv(i.uRunColours,g),t.uniform1f(i.uDrawn,o.drawn),t.uniform1f(i.uSelected,o.selected),t.uniform1f(i.uPulse,o.pulse),t.uniform1f(i.uHeightScale,it),t.bindVertexArray(r.terrainVao),t.drawElements(t.TRIANGLES,r.indexCount,t.UNSIGNED_INT,0),i=h(e),t.uniform1f(i.uGrow,o.grow),o.grow>.01)for(const m of r.props)t.bindVertexArray(m.vao),t.drawArraysInstanced(t.TRIANGLES,0,m.vertices,m.count);if(o.skiers){const m=ft(o.time,o.skierRun);m&&(t.uniform1f(i.uGrow,1),t.bindVertexArray(r.skiers.vao),t.bindBuffer(t.ARRAY_BUFFER,r.skiers.buffer),t.bufferSubData(t.ARRAY_BUFFER,0,K),t.drawArraysInstanced(t.TRIANGLES,0,r.skiers.vertices,m))}o.snow>0&&(i=h(f),t.uniform3fv(i.uCentre,o.camera.target),t.uniform1f(i.uTime,o.time),t.uniform1f(i.uPixels,n.height*(32/(o.camera.fov??32))),t.depthMask(!1),t.bindVertexArray(r.snowVao),t.drawArrays(t.POINTS,0,Math.round(o.snow*(v?500:1100))),t.depthMask(!0)),t.bindVertexArray(null)}function dt(u,o,s=0){if(!H)return null;const l=T.heightAt(u,o)+s,a=H.viewProj,e=a[3]*u+a[7]*l+a[11]*o+a[15],f=(a[0]*u+a[4]*l+a[8]*o+a[12])/e,h=(a[1]*u+a[5]*l+a[9]*o+a[13])/e,{eye:i}=H;let g=e<=0;for(let m=.03;m<.9&&!g;m+=.02){const d=u+(i[0]-u)*m,P=o+(i[2]-o)*m;if(Math.abs(d)>1||Math.abs(P)>1)break;g=T.heightAt(d,P)>l+(i[1]-l)*m+.004}return{x:(f*.5+.5)*G.width,y:(.5-h*.5)*G.height,hidden:g}}function gt(){n.removeEventListener("webglcontextlost",nt),n.removeEventListener("webglcontextrestored",rt),r=null,t.getExtension("WEBGL_lose_context")?.loseContext()}return{render:mt,resize:ht,project:dt,dispose:gt,paths:c,heightAt:T.heightAt,liftPoints:N}}export{Ct as DEFAULT_VIEW,Lt as createTerrain};
