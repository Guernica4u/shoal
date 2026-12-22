// Voidwake: a fleet in orbit over a sleeping planet. Each session is a capital ship, each working helper a strike
// craft out at its own asteroid, tethered home. What a craft does there shows what its agent is doing.
import { TAU, seedOf, context, program, target, quadVS, downFS, upFS } from './gl.js';
import { models, ENGINES } from './voidwake-models.js';

// Like Emberhold, the camera looks down at a fixed angle with no perspective, so the fleet's plane lines up with page pixels.
const S = Math.sin(1.08), C = Math.cos(1.08);
const SUN = (v => { const m = Math.hypot(...v); return v.map(x => x / m); })([-0.66, 0.62, -0.30]);
// By tool: 0 Claude Code, 1 OpenCode, 2 spare. 3 is everyone else out here.
const FAC = [[1, 0.40, 0.09], [0.66, 0.86, 1], [0.50, 0.30, 1], [0.95, 0.70, 0.36]], AMBER = [1, 0.62, 0.05];
const ACT = { run: 1, edit: 1, write: 1, read: 2, search: 2, web: 2, think: 3, delegate: 3 };
const BASE = { hold: 150, post: 92, keep: 62, tent: 34 };
// How far each kind reaches above, below and beside its centre on screen, at natural size.
const REACH = { hold: [76, 70, 74], post: [46, 42, 46], keep: [25, 25, 26], tent: [9, 9, 10] };
const ORBIT = 32, COURSE = 2.3;
// Scenery sits this far below the fleet; it never casts shadows on anyone.
const DEEP = 230, SCENERY = new Set(['whale', 'barge', 'far0', 'far1', 'far2']);
// The freight lane: from x, y to x, y (in windows), bend, ships, speed.
const LANES = [[-0.25, 0.34, 1.25, 0.62, 0.10, 4, 13]], LAMP = [1, 0.74, 0.42];
const below = (x, y, deep) => [x, (y - deep * C) / S];

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
const float S=${S.toFixed(6)},C=${C.toFixed(6)};
const vec3 SUN=vec3(${SUN.map(x => x.toFixed(5))});
uniform vec4 uCam; uniform vec2 uView; uniform vec2 uDep; uniform float uTime;
float ih(ivec2 p,int s){uint h=(uint(p.x)*374761393u)^(uint(p.y)*668265263u)^(uint(s)*1274126177u);h=(h^(h>>13))*1274126177u;return float((h^(h>>16))&0xffffffu)/16777216.;}
float hash(vec2 p){return ih(ivec2(floor(p)),7);}
float noise(vec2 p){ivec2 i=ivec2(floor(p));vec2 f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ih(i,1),ih(i+ivec2(1,0),1),f.x),mix(ih(i+ivec2(0,1),1),ih(i+ivec2(1,1),1),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+11.3;a*=.5;}return s;}
vec4 project(vec3 w){vec2 p=(vec2(w.x,w.z*S-w.y*C)-uCam.xy)*uCam.z/uView*2.-1.;return vec4(p.x,-p.y,-(w.z*C+w.y*S-uDep.x)/uDep.y,1);}
`;

/* ---------- space and the planet: painted once, kept until the view moves ---------- */
const skyFS = HEAD + `in vec2 vUv; out vec4 o;
// The further away a layer is, the less it moves with the camera.
vec2 layer(float f,out float z){vec2 s=vec2(vUv.x,1.-vUv.y)*uView,mid=uCam.xy+uView*.5/uCam.z-uView*.5;z=mix(1.,uCam.z,f);return (s-uView*.5)/z+mid*f+uView*.5;}
vec3 stars(float f,float cell,float bright,int id){float z;vec2 p=layer(f,z);ivec2 i=ivec2(floor(p/cell));vec3 c=vec3(0);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 j=i+ivec2(x,y);float h=ih(j,id);vec2 at=(vec2(j)+vec2(ih(j,id+1),ih(j,id+2)))*cell;float d=length(p-at)*z,b=pow(h,14.)*bright;
    vec3 hue=mix(vec3(1.,.74,.52),vec3(.62,.78,1.),ih(j,id+3));c+=hue*b*(smoothstep(1.35,.2,d)+.045*exp(-d*.42)*smoothstep(.5,2.,b));}
  return c;}
void main(){float z;vec2 q=layer(.05,z)/uView.y;
  float a=fbm(q*1.5+3.),b=fbm(q*2.3+vec2(a*1.6,9.)),d=fbm(q*4.6+b*2.+20.);
  float band=exp(-pow((q.y-.30-(q.x-.8)*-.34+(a-.5)*.5)*2.3,2.));
  vec3 c=vec3(.0045,.0055,.012);
  c+=vec3(.060,.015,.034)*band*smoothstep(.40,.80,b);c+=vec3(.007,.030,.046)*smoothstep(.42,.80,fbm(q*1.8+40.))*(.35+band*.5);c+=vec3(.12,.048,.026)*band*pow(smoothstep(.45,.85,d),2.)*.55;
  c*=1.-.75*smoothstep(.50,.72,fbm(q*3.1+70.))*band;
  float dust=band*(.5+b);c+=stars(.05,11.,.16+.34*dust,11)+stars(.07,34.,1.3,21)+stars(.11,120.,3.4,31);
  // The planet
  vec2 p=layer(.16,z);float R=uView.y*1.32;vec2 e=(p-vec2(uView.x*.38,uView.y*1.80))/R;float r=length(e),px=1./(R*z);
  vec3 L=normalize(vec3(-.50,.60,-.78));
  float side=dot(normalize(vec2(e.x,-e.y)+1e-5),normalize(L.xy))*.5+.5;
  if(r<1.+px){vec3 n=vec3(e.x,-e.y,sqrt(max(0.,1.-r*r)));vec2 u=n.xy/(1.+n.z)*3.2+5.;
    float land=fbm(u*1.7),hi=fbm(u*6.+land*2.),cl=fbm(u*vec2(2.2,3.4)+vec2(fbm(u*1.6+8.)*2.4,0.)),day=smoothstep(-.10,.30,dot(n,L)),dry=smoothstep(.50,.56,land+(hi-.5)*.12);
    vec3 g=mix(vec3(.010,.030,.052),mix(vec3(.060,.052,.045),vec3(.13,.10,.075),hi),dry);float cloud=smoothstep(.50,.78,cl);
    vec3 s=mix(g,vec3(.36,.40,.44),cloud*.8)*(day*.62+.022);
    s+=vec3(1.,.42,.16)*exp(-pow((dot(n,L)-.04)/.07,2.))*.05*(.4+cloud);
    // Cities follow the coasts and thin out inland.
    float town=dry*smoothstep(.055,.0,abs(land-.575))+dry*smoothstep(.62,.74,fbm(u*4.+31.))*.8;vec2 cell=u*120.;float lit=pow(ih(ivec2(floor(cell)),41),5.)*smoothstep(.36,.62,fbm(u*22.))*1.5*smoothstep(.42,.05,length(fract(cell)-.3-.4*vec2(ih(ivec2(floor(cell)),42),ih(ivec2(floor(cell)),43))));
    float road=smoothstep(.030,.0,abs(fbm(u*9.+60.)-.5));
    s+=vec3(1.,.60,.26)*(1.-day)*(1.-cloud*.85)*town*(lit*2.4+road*.09+.022);
    float rim=pow(1.-n.z,3.);s+=vec3(.10,.40,.62)*rim*(.05+pow(side,2.6)*.95);
    c=mix(c,s,smoothstep(1.+px,1.-px,r));}
  float h=(r-1.)*R;if(h>-1.)c+=(vec3(.16,.52,.80)*exp(-h/9.)*.75+vec3(.05,.20,.42)*exp(-h/46.)*.40)*pow(side,3.2)*smoothstep(-1.,1.,h);
  // A small moon, half lit
  p=layer(.12,z);float m=uView.y*.044;e=(p-vec2(uView.x*.715,uView.y*.155))/m;r=length(e);if(r<1.05){vec3 n=vec3(e.x,-e.y,sqrt(max(0.,1.-r*r)));float k=max(0.,dot(n,normalize(vec3(-.74,.44,.26)))),f=fbm(e*3.+4.);vec3 s=vec3(.40,.38,.37)*(.45+f*.8)*(k*.62+.008);c=mix(c,s,smoothstep(1.+1.4/(m*z),1.-1.4/(m*z),r));}
  o=vec4(c,1);}`;
const skyVS = `#version 300 es
out vec2 vUv; void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1);vUv=p;gl_Position=vec4(p*2.-1.,.9999,1);}`;
const copyFS = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTex; void main(){o=texture(uTex,vUv);}`;

/* ---------- ships, rocks and the leviathan ---------- */
const objVS = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aM;
layout(location=3) in vec4 iA; layout(location=4) in vec4 iB; layout(location=5) in vec4 iC; // x z size heading | kind seed grow wait | heat dim height roll
uniform vec4 uSun[3]; uniform float uPass;
out vec3 vW,vN,vL,vO; flat out vec4 vI; flat out vec4 vJ;
void main(){vec3 p=aP,n=aN;float g=clamp(iB.z,0.,1.);
  if(aM.w>=20.){float u=aM.w-20.,w=sin(uTime*1.15-u*4.2);p.x+=w*u*u*62.;p.x+=sin(uTime*.31)*p.z*.02;p.y+=sin(uTime*.9-u*3.+1.)*7.*u;p.y+=sin(uTime*1.15)*pow(abs(aP.x)/138.,2.)*26.*step(aP.z,82.);}
  vL=aP;vO=aN;float a=iC.w,co=cos(a),si=sin(a);
  p.xy=mat2(co,si,-si,co)*p.xy;n.xy=mat2(co,si,-si,co)*n.xy;
  // Jumping in or out: drawn thin and long, like light smeared along the course.
  p*=iA.z*vec3(g,g,g+(1.-g)*(1.-g)*9.);co=cos(iA.w);si=sin(iA.w);
  vW=vec3(p.x*co+p.z*si,p.y+iC.z,-p.x*si+p.z*co)+vec3(iA.x,0,iA.y);vN=vec3(n.x*co+n.z*si,n.y,-n.x*si+n.z*co);
  vI=vec4(aM.z,iB.xy,iC.x);vJ=vec4(iC.y,iA.z,iB.w,g);
  if(uPass>.5){vec4 q=vec4(vW,1);gl_Position=vec4(dot(q,uSun[0]),dot(q,uSun[1]),dot(q,uSun[2]),1);}else gl_Position=project(vW);
}`;
const objFS = HEAD + `
uniform highp sampler2DShadow uShade; uniform vec4 uSun[3]; uniform vec3 uFac[4];
in vec3 vW,vN,vL,vO; flat in vec4 vI; flat in vec4 vJ; out vec4 o;
float shade(vec3 w,vec3 n){vec4 q=vec4(w+n*1.1,1);vec3 s=vec3(dot(q,uSun[0]),dot(q,uSun[1]),dot(q,uSun[2]))*.5+.5;if(any(greaterThan(abs(s-.5),vec3(.499))))return 1.;
  float o=0.;for(int i=0;i<4;i++){vec2 d=vec2(i&1,i>>1)*2.-1.;o+=texture(uShade,vec3(s.xy+d*.00036,s.z-.0010));}return o*.25;}
// Plating: returns seam, tint, blur-out
vec3 plates(vec2 u,vec2 s,int id){u/=s;float row=floor(u.y);u.x+=ih(ivec2(int(row),0),id)*.7;vec2 i=floor(u),f=fract(u);if(ih(ivec2(i),id+1)>.72){f.x=fract(u.x*2.);i.x=floor(u.x*2.)+400.;}
  vec2 w=max(fwidth(u),.0005),e=smoothstep(vec2(0),vec2(.018)+w,f)*smoothstep(vec2(0),vec2(.018)+w,1.-f);float far=clamp(max(w.x,w.y)*1.8,0.,1.);return vec3(mix(e.x*e.y,.94,far),mix(ih(ivec2(i),id+2),.5,far),far);}
void main(){vec3 n=normalize(vN),v=abs(vO);int m=int(vI.x+.5),k=int(vI.y+.5);float seed=vI.z,heat=vI.w,wait=vJ.z;
  vec2 uv=v.y>.55?vL.xz:v.x>v.z?vL.zy:vL.xy;vec3 fac=wait>.5?vec3(1.,.55,.05):uFac[k];
  vec3 a=vec3(.3),e=vec3(0);float gloss=.5,on=smoothstep(.25,.9,heat);
  if(m<3){vec3 p=plates(uv,vec2(11.,6.5),50),q=plates(uv+3.,vec2(3.1,2.1),60);
    vec3 base=k==0?vec3(.235,.205,.185):k==1?vec3(.40,.415,.43):k==3?vec3(.17,.19,.215):vec3(.070,.062,.105);
    if(m==1)base=k==1?vec3(.105,.115,.13):vec3(.055,.052,.060);
    if(m==2)base=k==0?vec3(.66,.125,.018):k==1?vec3(.10,.30,.50):k==3?vec3(.10,.27,.27):vec3(.27,.10,.62);
    float worn=noise(uv*.34+seed*30.)*.6+noise(uv*1.4)*.4;a=base*(.80+.36*p.y)*(.93+.14*q.y)*mix(.50,1.,p.x)*mix(.84,1.,q.x)*(.78+.42*worn);gloss=.35+.5*p.y;
    if(m==2&&worn>.60)a=mix(a,vec3(.12),smoothstep(.60,.72,worn)*.7);
    // Portholes, in rows along the flanks
    if(m==0&&v.y<.62){vec2 u=uv/vec2(1.25,1.9),i=floor(u),f=fract(u)-.5,w=fwidth(u);float far=clamp(max(w.x,w.y)*1.5,0.,1.),room=step(.55,ih(ivec2(i),70+int(seed*50.)))*step(.45,ih(ivec2(int(i.x/9.),int(i.y)),71));
      float box=smoothstep(.30,.24,abs(f.x))*smoothstep(.22,.16,abs(f.y));e+=mix(vec3(1.,.72,.42),fac,.25)*mix(room*box,.055,far)*on*1.7;}
  }
  else if(m==3){float p=.82+.18*sin(uTime*2.2+vL.z*.12+seed*40.);a=vec3(.03);e=fac*(.035+2.5*heat*p)+vec3(1)*heat*heat*.22*p;}
  else if(m==4){a=vec3(.02);e=(fac*1.6+.5)*on*2.4;}
  else if(m==5){a=vec3(.02,.03,.04);gloss=1.;e=mix(vec3(.55,.85,1.),fac,.35)*on*.85;}
  else if(m==6){float c=fbm(uv*.16+seed*20.),d=noise(uv*.9+seed*9.);a=mix(vec3(.075,.066,.062),vec3(.21,.185,.165),c)*(.65+.6*d);gloss=.05;
    float vein=smoothstep(.045,.0,abs(fbm(uv*.11+seed*70.)-.5));e+=fac*vein*heat*1.1;a+=fac*.05*vein;}
  else if(m==7){float b=fbm(vL.xz*.030+3.),l=smoothstep(.06,.0,abs(fbm(vL.xz*vec2(.045,.018)+20.)-.5));a=mix(vec3(.020,.034,.052),vec3(.070,.105,.135),b);a=mix(a,vec3(.15,.20,.23),smoothstep(.35,-.5,vO.y)*.6);gloss=.9;
    vec2 u=vL.xz*.16,i=floor(u);float h=ih(ivec2(i),90),d=length(fract(u)-.3-.4*vec2(ih(ivec2(i),91),ih(ivec2(i),92)));e=vec3(.05,.55,.80)*(smoothstep(.20,.02,d)*step(.80,h)*(.4+.6*sin(uTime*1.1+h*60.)*sin(uTime*1.1+h*60.))*1.5+l*.10);}
  else if(m==8){a=vec3(.02);e=vec3(.10,.75,.95)*(.55+.45*sin(uTime*1.3-vL.z*.035))*1.5;}
  else{float b=pow(.5+.5*sin(uTime*3.1+seed*60.+step(0.,vL.x)*3.14),14.);a=vec3(.05);e=mix(vec3(1.,.10,.06),wait>.5?vec3(1.,.6,.05):vec3(.5,1.,.7),step(0.,vL.x)*.9)*(b*4.+.12)*(.35+.65*on);}
  if(m!=6&&m!=8&&m!=7)a=mix(mix(a,vec3(dot(a,vec3(.33))),.35)*.34,a,on);
  vec3 V=vec3(0,S,C),H=normalize(SUN+V);float l=max(0.,dot(n,SUN));if(l>0.&&m!=7&&m!=8)l*=shade(vW,n);
  vec3 c=a*(vec3(1.,.91,.79)*l*2.15+mix(vec3(.030,.095,.150),vec3(.040,.042,.072),n.y*.5+.5)+vec3(.10,.24,.36)*max(0.,dot(n,normalize(vec3(.55,-.35,.75))))*.55);
  c+=l*gloss*pow(max(0.,dot(n,H)),34.)*vec3(1.,.93,.82)*.42;
  c+=pow(1.-max(0.,dot(n,V)),3.)*mix(vec3(.05,.13,.20),fac*.22,.35*on)*(m==6?.35:.85);
  if(m==7)c=c*.20+vec3(.004,.012,.020)+vec3(.05,.20,.30)*pow(1.-max(0.,dot(n,V)),2.2)*.26;
  c+=e*(m==7||m==8?.45:1.);float g=vJ.w;
  // What lies far below the fleet fades into the haze.
  if(m!=7&&m!=8)c=mix(c,c*.42+vec3(.008,.022,.036),smoothstep(60.,260.,-vW.y));c=mix(fac*3.2+1.2,c,smoothstep(.35,.98,g));
  c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(.6,.7,1.)*.30,vJ.x);o=vec4(c,1);}`;
const shadeFS = `#version 300 es
precision mediump float; void main(){}`;

/* ---------- light: tethers, beams and glows ---------- */
// One curved strip per tether, bent in the shader. Page coordinates: x0 y0 x1 y1 | colour, strength | bow, working, seed, width
const tetherVS = HEAD + `layout(location=0) in vec4 iA; layout(location=1) in vec4 iB; layout(location=2) in vec4 iC; out vec3 vQ; out float vD; flat out vec4 vC; flat out vec4 vK;
vec2 at(float u){vec2 m=(iA.xy+iA.zw)*.5+vec2(-(iA.w-iA.y),iA.z-iA.x)*iC.x;float v=1.-u;return v*v*iA.xy+2.*v*u*m+u*u*iA.zw;}
void main(){float u=float(gl_VertexID>>1)/28.,s=float(gl_VertexID&1)*2.-1.,len=distance(iA.xy,iA.zw);vec2 p=at(u),d=normalize(at(u+.01)-at(u-.01)+1e-5);
  p+=vec2(-d.y,d.x)*s*iC.w;vQ=vec3(u,s,len);vD=min(u,1.-u)*len;vC=iB;vK=iC;gl_Position=project(vec3(p.x,-1.,(p.y-C)/S));}`;
const tetherFS = HEAD + `in vec3 vQ; in float vD; flat in vec4 vC; flat in vec4 vK; out vec4 o;
void main(){float x=abs(vQ.y),d=vQ.x*vQ.z,px=1./(vK.w*uCam.z),a=smoothstep(4.,26.,vD);
  if(vK.y<.5){o=vec4(vC.rgb*vC.a*smoothstep(.22+px*1.4,.08,x)*(.35+.65*step(.45,fract(d*.11))),0)*a;return;}
  float line=smoothstep(.055+px*1.3,.02,x),halo=exp(-x*x*7.);
  o=vec4(vC.rgb*(line*.50+halo*.03)*vC.a*a,0);}`;
// A straight streak from one point to another. from xyz, width | to xyz, kind | colour, strength | end width, phase
// kind 0 engine flame, 1 laser, 2 trail, 3 scanner fan
const beamVS = HEAD + `layout(location=0) in vec4 iA; layout(location=1) in vec4 iB; layout(location=2) in vec4 iC; layout(location=3) in vec4 iD; out vec2 vQ; flat out vec4 vC; flat out vec4 vK;
void main(){float u=float(gl_VertexID>>1),s=float(gl_VertexID&1)*2.-1.;vec4 a=project(iA.xyz),b=project(iB.xyz);vec2 px=uView*.5,d=normalize((b.xy-a.xy)*px+1e-5);
  vec4 q=mix(a,b,u);q.xy+=vec2(-d.y,d.x)*s*max(iA.w*mix(1.,iD.x,u)*uCam.z,.8)/px;vQ=vec2(u,s);vC=iC;vK=vec4(iB.w,iD.yz,distance(a.xy*px,b.xy*px)/uCam.z);gl_Position=q;}`;
const beamFS = HEAD + `in vec2 vQ; flat in vec4 vC; flat in vec4 vK; out vec4 o;
void main(){float u=vQ.x,x=abs(vQ.y),t=vK.x;vec3 c=vC.rgb;float f;
  if(t<.5){float k=1.-u,w=max(0.,1.-x/(.25+.75*k));f=w*w*k*k;c=c*f*1.5+vec3(1)*pow(w,5.)*k*k*k*1.1;c*=.86+.14*sin(uTime*40.+vK.y*60.-u*9.);}
  else if(t<1.5){float d=fract(u*vK.w*.032-uTime*5.5+vK.y),on=smoothstep(0.,.12,d)*smoothstep(.72,.5,d);c=c*(exp(-x*x*5.)*.55+.0)*(.35+on)+vec3(1)*exp(-x*x*38.)*on*1.5;}
  else if(t<2.5){float w=1.-x;c*=w*w*mix(1.,vK.z,u);}
  else{float sweep=.5+.5*sin(uTime*2.6+vK.y*30.),line=exp(-pow((vQ.y*.5+.5-sweep)*9.,2.));c*=smoothstep(1.,.93,x)*(.10+.9*line+.10*step(.5,fract(u*vK.w*.12-uTime*1.2)))*(.35+.65*u)*smoothstep(1.,.80,u);}
  o=vec4(c*vC.a,0);}`;
// kind 0 glow, 1 widening ring, 2 orbit marker, 4 flare
const spriteVS = HEAD + `layout(location=0) in vec4 iA; layout(location=1) in vec4 iB; layout(location=2) in vec4 iC; out vec2 vQ; flat out vec4 vC; flat out vec4 vK; flat out float vR;
void main(){vQ=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vC=iB;vK=iC;vR=iA.w*uCam.z;vec4 q;if(iC.x>.5&&iC.x<2.5)q=project(iA.xyz+vec3(vQ.x,0,vQ.y)*iA.w);else{q=project(iA.xyz);q.xy+=vec2(vQ.x,-vQ.y)*iA.w*uCam.z/uView*2.;q.z-=30./uDep.y;}gl_Position=q;}`;
const spriteFS = HEAD + `in vec2 vQ; flat in vec4 vC; flat in vec4 vK; flat in float vR; out vec4 o;
float ring(float r,float at,float w){return smoothstep(w,0.,abs(r-at));}
void main(){float t=vK.x,r=length(vQ),aa=1.4/vR;if(r>1.)discard;vec3 c=vC.rgb;float f=1.-r;
  if(t<.5)c=c*f*f*.9+vec3(1)*pow(f,7.)*.9;
  else if(t<1.5)c*=ring(r,.93,.045+aa)+smoothstep(.35,.93,r)*step(r,.93)*.13;
  else if(t<2.5){float th=atan(vQ.y,vQ.x),n=vK.w;float tick=smoothstep(.5,.42,abs(fract(th/6.2832*n)-.5)*n*.16*vR*.012+.0);float arc=fract((th*vK.y-vK.z)/6.2832);
    float dash=step(.5,fract(th/6.2832*n+vK.z*.4));c*=ring(r,.96,.006+aa)*(.20+.25*dash)+ring(r,.96,.016+aa)*pow(arc,7.)*1.9+smoothstep(.45,.96,r)*step(r,.96)*pow(arc,9.)*.20;}
  else{float s=exp(-abs(vQ.y)*70.)*exp(-abs(vQ.x)*3.6)+exp(-abs(vQ.x)*70.)*exp(-abs(vQ.y)*5.);c=c*(s*1.5+pow(f,4.)*.7)+vec3(1)*(pow(f,16.)+s*s*.7);c*=smoothstep(1.,.7,r);}
  o=vec4(c*vC.a,0);}`;

const finalFS = HEAD + `in vec2 vUv; out vec4 o; uniform sampler2D uTex,uBloom;
void main(){vec3 c=texture(uTex,vUv).rgb+texture(uBloom,vUv).rgb*.28;vec2 s=vec2(vUv.x,1.-vUv.y)*uView;
  // Motes of dust catching the sun, close to the lens
  for(int i=0;i<2;i++){float f=float(i),cell=150.+f*90.;vec2 p=s+uCam.xy*uCam.z*(1.1+f*.35)+vec2(uTime*(5.+f*4.),uTime*(-3.-f*2.));ivec2 g=ivec2(floor(p/cell));vec2 at=vec2(ih(g,80+i),ih(g,82+i))*.8+.1;float d=length((fract(p/cell)-at)*cell);c+=smoothstep(1.2+f*.5,0.,d)*vec3(.30,.28,.26)*(.3+.7*ih(g,84))*step(.4,ih(g,85));}
  vec2 v=vUv-.5;c*=1.-dot(v,v)*.75;c*=1.08;
  c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));
  o=vec4(c+(ih(ivec2(gl_FragCoord.xy),int(uTime*60.)&1023)-.5)*.013,1);}`;

const ease = (dt, r) => 1 - Math.exp(-dt * r);
// OpenCode's carriers are wide slabs, so at equal length they would dwarf the others.
const trim = f => f.s.kind !== 1 ? 1 : f.type === 'hold' ? 0.62 : 0.78;
const kindOf = s => s.up ? (s.parent ? 'post' : 'hold') : s.parent ? 'tent' : 'keep';
const swing = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

export class Voidwake {
  constructor(canvas) {
    const gl = this.gl = context(canvas);
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('This graphics card cannot draw Voidwake');
    gl.getExtension('OES_texture_float_linear');
    Object.assign(this, { canvas, time: 20, cam: { x: 0, y: 0, z: 1 }, fish: new Map(), bolts: [], waves: [], k: 1, flat: S, fps: 30 });
    const P = (v, f) => program(gl, v, f);
    this.pr = { sky: P(quadVS, skyFS), copy: P(skyVS, copyFS), obj: P(objVS, objFS), shade: P(objVS, shadeFS), tether: P(tetherVS, tetherFS), beam: P(beamVS, beamFS), sprite: P(spriteVS, spriteFS), down: P(quadVS, downFS), up: P(quadVS, upFS), final: P(quadVS, finalFS) };
    const attr = (i, n, stride, off, div) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(i, div); };
    const buf = data => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; };
    const vao = fn => { const a = gl.createVertexArray(); gl.bindVertexArray(a); const b = fn(); gl.bindVertexArray(null); return { a, b }; };
    const quads = n => vao(() => { const b = buf(); for (let i = 0; i < n; i++) attr(i, 4, n * 4, i * 4, 1); return b; });
    this.mesh = {};
    for (const [k, v] of Object.entries({ ...models, far0: models.rock0, far1: models.rock1, far2: models.rock2 })) this.mesh[k] = { n: v.length / 10, ...vao(() => { buf(v); attr(0, 3, 10, 0, 0); attr(1, 3, 10, 3, 0); attr(2, 4, 10, 6, 0); const b = buf(); attr(3, 4, 12, 0, 1); attr(4, 4, 12, 4, 1); attr(5, 4, 12, 8, 1); return b; }) };
    this.tetherV = quads(3); this.spriteV = quads(3); this.beamV = quads(4); this.empty = gl.createVertexArray();
    // Shadows the ships throw on themselves and each other
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, 2048, 2048, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]);
    this.shade = { t, f };
  }

  resize(W, H, dpr) {
    const gl = this.gl, w = Math.round(W * dpr), h = Math.round(H * dpr);
    Object.assign(this, { W, H, dpr }); this.canvas.width = w; this.canvas.height = h;
    this.sky = target(gl, this.sky, w, h); this.scene = target(gl, this.scene, w, h);
    this.bloom = [2, 4, 8, 16, 32].map((d, i) => target(gl, this.bloom?.[i], w / d, h / d));
    if (this.ms) { gl.deleteFramebuffer(this.ms.f); this.ms.r.forEach(r => gl.deleteRenderbuffer(r)); }
    const f = gl.createFramebuffer(), n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    const r = [[gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([fmt, at]) => { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, b); return b; });
    this.ms = { f, r }; this.painted = ''; this.belt = null;
  }

  // The point furthest from every ship, with a slight taste for staying near (x, y). rim: distance kept from the window's edge.
  clearing(x, y, rim) {
    const w = this.room || this.W, busy = [...this.fish.values()].filter(f => !f.leaving).map(f => [f.s.x, f.s.y, f.s.up ? 60 : 12]);
    // The tethers count as busy too.
    for (const f of this.fish.values()) { const p = this.fish.get(f.s.parent); if (p && !f.leaving) for (const u of [0.3, 0.65]) busy.push([p.s.x + (f.s.x - p.s.x) * u, p.s.y + (f.s.y - p.s.y) * u, f.s.up ? 25 : 0]); }
    let best = [w / 2, this.H / 2], top = -1e9;
    for (let i = 0; i < 16; i++) for (let j = 0; j < 10; j++) {
      const px = rim + (w - rim * 2) * i / 15, py = rim + 50 + (this.H - rim * 2 - 50) * j / 9; if (this.W > 900 && px < 400 && py > this.H - 320) continue;
      let d = 260; for (const b of busy) d = Math.min(d, Math.hypot(px - b[0], py - b[1]) - b[2]);
      d -= Math.hypot(px - x, py - y) * 0.1; if (d > top) { top = d; best = [px, py]; }
    }
    return best;
  }

  // Places the scenery and moves it. Rocks shrink away from anyone who is near, so nothing gets cluttered.
  scenery(dt) {
    const { W, H } = this, t = this.time;
    if (!this.belt) {
      const r = (i, q) => seedOf('belt' + i + q);
      this.belt = Array.from({ length: 70 }, (_, i) => { const u = r(i, 'u') * 1.7 - 0.35, off = (r(i, 'a') + r(i, 'b') + r(i, 'c') - 1.5) * 0.44; return { x: W * u, y: H * (0.86 - u * 0.62 + Math.sin(u * 4) * 0.07 + off), size: 0.13 + r(i, 's') ** 5 * 0.7, m: i % 3, seed: r(i, 'e'), deep: 60 + r(i, 'd') * 200, g: 0, want: 1 }; });
      this.thin = true;
    }
    if (this.thin) { this.thin = false; const f = [...this.fish.values()]; for (const b of this.belt) { let d = 1; for (const q of f) d = Math.min(d, (Math.hypot(b.x - q.s.x, (b.y - q.s.y) * 1.2) - (q.s.up ? 62 : 20)) / 40); b.want = Math.max(0, Math.min(1, d)); } }
    for (const b of this.belt) b.g += (b.want - b.g) * ease(dt, 1.2);
    if (!this.fish.size) return;
    // Something very old swims far below, keeping to the empty places.
    const b = this.beast ??= (() => { const [x, y] = this.clearing(W * 0.2, H * 0.6, 80); return { x, y, a: 1.2, next: 0 }; })();
    if (t > b.next) { b.next = t + 34; b.to = this.clearing(b.x, b.y, 80); b.side = seedOf('w' + Math.floor(t)) * TAU; }
    const cx = b.to[0] + Math.cos(t * 0.09 + b.side) * 62, cy = b.to[1] + Math.sin(t * 0.09 + b.side) * 40, go = Math.atan2(cx - b.x, (cy - b.y) / S);
    b.a = swing(b.a, go, ease(dt, 0.35)); b.x += Math.sin(b.a) * 9 * dt; b.y += Math.cos(b.a) * S * 9 * dt;
  }

  // list: [{ id, parent, kind, up, wait, act, x, y, length, path, dim, hot, fresh }]
  set(list) {
    const seen = new Set();
    for (const s of list) {
      seen.add(s.id); const type = kindOf(s);
      let f = this.fish.get(s.id);
      if (!f) { const seed = seedOf(s.id); f = { id: s.id, seed, x: s.x, y: s.y, turn: COURSE + (seed - 0.5) * 0.6, spin: seed > 0.5 ? 1 : -1, o: seed * TAU * 7, roll: 0, alpha: 0, grow: 0.02, heat: 0, dim: 0, type, flash: 0 }; this.fish.set(s.id, f); }
      // Waking up or finishing swaps the ship: one jumps out, the other jumps in.
      if (f.type !== type) { f.type = type; f.grow = 0.02; }
      f.s = s; f.leaving = false; f.len ??= s.length; f.size = f.len / BASE[type] * trim(f);
    }
    for (const [id, f] of this.fish) if (!seen.has(id)) f.leaving = true;
    const sig = list.map(s => `${s.id}${s.x | 0},${s.y | 0}${s.up}`).join(); if (sig !== this.sig) { this.sig = sig; this.thin = true; }
    const up = list.filter(s => s.up); this.k = Math.max(0.42, Math.min(1.1, up.length ? up.reduce((t, s) => t + s.length / BASE[kindOf(s)], 0) / up.length : 0.8));
    if (!this.started && list.length) { this.started = true; for (let i = 0; i < 60; i++) this.step(0.05); }
  }

  curve(p, f) {
    const bow = (f.seed - 0.5) * 0.24, x0 = p.sx, y0 = p.sy, x1 = f.sx, y1 = f.sy, mx = (x0 + x1) / 2 - (y1 - y0) * bow, my = (y0 + y1) / 2 + (x1 - x0) * bow;
    return u => { const v = 1 - u; return [v * v * x0 + 2 * v * u * mx + u * u * x1, (v * v * y0 + 2 * v * u * my + u * u * y1) / S]; };
  }

  // Called for every real step an agent takes: helpers send a pulse home, sessions just brighten for a moment.
  pulse(id, delay = 0) { const f = this.fish.get(id); if (!f) return; if (this.fish.get(f.s.parent)) this.bolts.push({ f, u: -delay }); f.flash = 1; }
  wave(x, y, color, r, delay = 0) { this.waves.push({ x, z: y / S, color, r, u: -delay }); if (this.waves.length > 60) this.waves.shift(); }
  ripple(x, y, power = 1) { this.wave(x, y, [0.35, 0.6, 1], 42 * power); }

  step(dt) {
    this.time += dt; const t = this.time; this.scenery(dt);
    for (const [id, f] of this.fish) {
      const s = f.s;
      f.alpha += ((f.leaving ? 0 : 1) - f.alpha) * ease(dt, 3); f.grow += ((f.leaving ? 0 : 1) - f.grow) * ease(dt, 2.4);
      if (f.leaving && f.grow < 0.03) { this.fish.delete(id); continue; }
      f.len += (s.length - f.len) * ease(dt, 4); f.size = f.len / BASE[f.type] * trim(f);
      f.heat += ((s.up ? 1 : s.hot ? 0.7 : s.fresh ? 0.36 : 0.07) - f.heat) * ease(dt, 2); f.dim += ((s.dim ? 1 : 0) - f.dim) * ease(dt, 5); f.flash *= Math.exp(-dt * 2.2);
      let gx = s.x, gy = s.y, want = COURSE + (f.seed - 0.5) * 0.6 + Math.sin(t * 0.11 + f.seed * 40) * 0.05, roll = 0;
      if (f.type === 'tent' && s.path) { [gx, gy] = s.path(t); const [ax, ay] = s.path(t + 2); if (Math.hypot(ax - gx, ay - gy) > 0.2) want = Math.atan2(ax - gx, (ay - gy) / S); }
      f.x += (gx - f.x) * ease(dt, 4); f.y += (gy - f.y) * ease(dt, 4); f.sx = f.x; f.sy = f.y;
      if (f.type === 'post') {
        // Circles its asteroid: quick strafing runs when making changes, a steady sweep when reading, a lazy loop when thinking.
        const act = f.act = s.wait ? 4 : ACT[s.act] || 2, r = ORBIT * f.size;
        f.rate = (f.rate || 0) + ([0, 0.72, 0.42, 0.26, 0.05][act] - (f.rate || 0)) * ease(dt, 1.5); f.o += dt * f.rate * f.spin;
        const cx = Math.cos(f.o), cz = Math.sin(f.o); f.sx = f.x + cx * r; f.sy = f.y + cz * r * S;
        const lean = act === 1 ? 0.75 + 0.35 * Math.sin(t * 0.9 + f.seed * 20) : act === 2 ? 0.25 : 0, dx = -cz * f.spin * Math.cos(lean) - cx * Math.sin(lean), dz = cx * f.spin * Math.cos(lean) - cz * Math.sin(lean);
        want = Math.atan2(dx, dz); roll = -f.spin * (0.25 + f.rate * 0.55);
      } else if (f.type === 'hold') { f.act = s.wait ? 4 : ACT[s.act] || 2; f.sx += Math.sin(t * 0.23 + f.seed * 30) * 2.4 * f.size; f.sy += Math.sin(t * 0.31 + f.seed * 50) * 2 * f.size; roll = Math.sin(t * 0.27 + f.seed * 9) * 0.045; }
      else if (f.type === 'keep') { f.sy += Math.sin(t * 0.2 + f.seed * 50) * 1.4 * f.size; roll = Math.sin(t * 0.12 + f.seed * 30) * 0.22; }
      f.turn = swing(f.turn, want, ease(dt, 3)); f.roll += (roll - f.roll) * ease(dt, 2);
    }
    for (const b of this.bolts) { const was = b.u; b.u += dt / 1.8; if (was < 1 && b.u >= 1) { const p = this.fish.get(b.f.s.parent); if (p) p.flash = 0.35; } }
    this.bolts = this.bolts.filter(b => b.u < 1); for (const w of this.waves) w.u += dt / 1.2; this.waves = this.waves.filter(w => w.u < 1);
  }

  draw() {
    const { gl, pr, W, H, cam } = this, t = this.time, z = cam.z;
    const inst = {}, sprites = [], beams = [], tethers = [], near = Math.min(1, 1.7 / z);
    const add = (m, ...v) => (inst[m] ??= []).push(...v);
    const sprite = (x, y, zz, size, c, a, type, p = 0, q = 0, r = 0) => sprites.push(x, y, zz, size, c[0], c[1], c[2], a, type, p, q, r);
    const beam = (a, b, w, c, i, type, end = 1, phase = 0, fade = 0) => beams.push(a[0], a[1], a[2], w, b[0], b[1], b[2], type, c[0], c[1], c[2], i, end, phase, fade, 0);
    const vx0 = cam.x - 150, vx1 = cam.x + W / z + 150, vy0 = cam.y - 150, vy1 = cam.y + H / z + 150;

    const done = new Map(); for (const f of this.fish.values()) if (!f.s.up) done.set(f.s.parent, (done.get(f.s.parent) || 0) + 1);
    for (const f of this.fish.values()) {
      const s = f.s, p = this.fish.get(s.parent), kind = s.kind, on = (1 - f.dim * 0.85) * f.alpha, fac = s.wait ? AMBER : FAC[kind];
      // Lines to finished helpers only show for small groups, or once you pick the session.
      if (p?.sx != null && (s.up || s.hot || p.s.hot || done.get(s.parent) <= 10)) { const c = FAC[kind]; tethers.push(p.sx, p.sy, f.sx, f.sy, c[0], c[1], c[2], on * (s.up ? 1 : s.hot ? 0.4 : p.s.hot ? 0.09 : 0.05), (f.seed - 0.5) * 0.24, +s.up, f.seed, s.up ? 13 * Math.max(0.55, this.k) : 3); }
      if (f.sx < vx0 || f.sx > vx1 || f.sy < vy0 || f.sy > vy1) continue;
      const k = f.size, x = f.sx, gz = f.sy / S, co = Math.cos(f.turn), si = Math.sin(f.turn), hold = f.type === 'hold', post = f.type === 'post', scale = k * (post ? 1.42 : hold ? 0.95 : 1);
      // From the ship's own space into the scene
      const spot = ([a, b, c], q = scale) => { const cr = Math.cos(f.roll), sr = Math.sin(f.roll), X = (a * cr - b * sr) * q, Y = (a * sr + b * cr) * q, Z = c * q; return [x + X * co + Z * si, Y, gz - X * si + Z * co]; };
      add(f.type + kind, x, gz, scale, f.turn, kind, f.seed, f.grow, s.wait ? 1 : 0, Math.min(1.35, f.heat + f.flash * 0.3), f.dim, 0, f.roll);
      if (f.grow < 0.97) sprite(x, 4, gz, (hold ? 150 : post ? 80 : 40) * k * Math.sin(Math.min(1, f.grow * 1.03) * Math.PI), fac, on * 1.4, 4);
      if (!hold && !post) continue;

      const act = f.act, flick = 0.9 + 0.1 * Math.sin(t * 31 + f.seed * 80);
      for (const [a, b, c, r] of ENGINES[f.type][kind]) {
        const from = spot([a, b, c]), len = (hold ? 6.5 : 8 + f.rate * 9) * r * flick;
        beam(from, spot([a, b, c - len]), r * 1.25 * scale, FAC[kind], on * 0.95, 0, 0.7, f.seed + a); sprite(...from, r * 2.6 * scale, FAC[kind], on * 0.55, 0);
      }
      if (post) {
        const cx = f.x, cz = f.y / S, R = ORBIT * k, rock = 1 + (f.seed * 7 % 1) * 0.25;
        add('rock' + (f.seed * 91 % 3 | 0), cx, cz, k * rock * 0.98, t * 0.12 * f.spin + f.seed * 40, kind, f.seed, Math.min(1, f.grow * 1.05), 0, act === 1 ? 0.55 + f.flash * 0.6 : act === 2 ? 0.25 : 0.06, f.dim, 0, t * 0.07 + f.seed * 9);
        // The path it just flew
        const arc = 0.35 + f.rate * 2.4, N = 12, P = i => { const o = f.o - f.spin * (0.32 + arc * i / N); return [cx + Math.cos(o) * R, 0, cz + Math.sin(o) * R]; };
        for (let i = 0; i < N; i++) { const a = (1 - i / N) ** 1.6; beam(P(i), P(i + 1), 1.7 * k, fac, on * 0.62 * a, 2, 1, 0, ((1 - (i + 1) / N) / (1 - i / N)) ** 1.6); }
        const nose = spot([0, 0.5, 20]), dx = cx - nose[0], dz = cz - nose[2], far = Math.hypot(dx, dz) || 1, skin = 1 - 10.5 * k * rock / far;
        if (act === 1) { // working: guns on the rock
          const beat = (t * 1.35 + f.seed * 10) % 1, wob = Math.sin(t * 2.1 + f.seed * 60) * 4 * k, hit = [nose[0] + dx * skin + wob, 4 * k, nose[2] + dz * skin - wob * 0.4];
          if (beat < 0.66) { for (const g of [-1, 1]) beam(spot([g * 4.5, 0, 15]), hit, 1.5 * k, fac, on, 1, 0.8, f.seed + g * 0.2); sprite(...hit, (9 + 4 * Math.sin(t * 47)) * k, fac, on * 1.25 * near, 0); for (let j = 0; j < 5; j++) { const u = (t * 2.3 + j / 5) % 1, a = f.seed * 90 + j * 2.4 + Math.floor(t * 2.3 + j / 5) * 1.7; sprite(hit[0] + Math.cos(a) * u * 14 * k, hit[1] + u * 9 * k, hit[2] + Math.sin(a) * u * 14 * k, 1.9 * k * (1 - u), [1, 0.75, 0.45], on * 1.5, 0); } }
        } else if (act === 2) beam(nose, [cx + dx / far * 3 * k, 2, cz + dz / far * 3 * k], 0.8 * k, fac, on * 0.62, 3, 15, f.seed); // reading: a scanner fan
      } else {
        // Shuttles buzz round a capital ship, faster when it is doing the work itself.
        const n = 2, v = [0, 0.55, 0.38, 0.2, 0.1][act];
        for (let j = 0; j < n; j++) {
          const r = (54 + 17 * ((f.seed * 13 + j * 0.37) % 1)) * k, dir = j % 2 ? 1 : -1, o = f.seed * 20 + j * 2.4 + t * v * dir * (0.8 + j * 0.07), hgt = Math.sin(o * 1.7 + j) * 10 * k, Q = q => [x + Math.cos(q) * r, hgt, gz + Math.sin(q) * r], head = Q(o);
          beam(head, Q(o - dir * (0.10 + v * 0.5)), 1.1 * k, fac, on * 0.8, 2, 0.4, 0, 0); sprite(...head, 3.4 * k, fac, on, 0);
        }
        if (act === 1) for (let j = 0; j < 3; j++) { const q = Math.floor(t * 3 + j * 0.33), h = n => seedOf(f.id + q + n + j), u = (t * 3 + j * 0.33) % 1; sprite(...spot([(h('x') - 0.5) * 22, 11, h('z') * 90 - 50]), 9 * k * (1 - u), [0.7, 0.85, 1], on * 1.3 * near, 4); }
        sprite(x, 0, gz, 80 * k, fac, on * (s.wait ? 1.1 : 0.45), 2, f.spin, t * (act === 3 ? 0.35 : 1.1) + f.seed * TAU, 36);
      }
      if (s.wait) { // stopped, calling for you
        const r = hold ? 1 : 0.62; sprite(x, 12, gz, 95 * r * k * (0.8 + 0.2 * Math.sin(t * 3.4)), AMBER, on * 1.1 * near, 4);
        for (const o of [0, 0.5]) { const u = (t / 2 + f.seed + o) % 1; sprite(hold ? x : f.x, 0, hold ? gz : f.y / S, (30 + 95 * u) * r * k, AMBER, (1 - u) * on * 1.1, 1); }
      }
    }
    for (const b of this.bolts) {
      const p = this.fish.get(b.f.s.parent); if (!p || b.u < 0) continue;
      const c = this.curve(p, b.f), at = u => { const [x, zz] = c(1 - Math.max(0, u)); return [x, 1, zz]; }, on = 1 - b.f.dim * 0.85, col = FAC[b.f.s.kind], e = b.u * b.u * (3 - 2 * b.u);
      sprite(...at(e), 22 * this.k * near, col, 1.1 * on, 4); for (let j = 0; j < 8; j++) beam(at(e - j * 0.02), at(e - (j + 1) * 0.02), 4.2 * this.k * near * (1 - j / 9), col, on * 1.3 * (1 - j / 8), 2, 1 - 1 / (9 - j), 0, 1 - 1 / (8 - j));
    }
    for (const w of this.waves) if (w.u >= 0) sprite(w.x, 0, w.z, w.r * (0.2 + 0.8 * (1 - (1 - w.u) ** 2)), w.color, (1 - w.u) ** 1.5 * 0.9, 1);
    /* ---- everything else out here ---- */
    const b = this.beast; if (b) add('whale', ...below(b.x, b.y, DEEP + 30), 0.34, b.a, 0, 0.5, 1, 0, 0, 0, -DEEP - 30, Math.sin(t * 0.2) * 0.12);
    for (const r of this.belt || []) { if (r.g < 0.05) continue; const [x, zz] = below(r.x + Math.sin(t * 0.03 + r.seed * 50) * 9, r.y, r.deep); add('far' + r.m, x, zz, r.size * r.g, t * (r.seed - 0.5) * 0.16 + r.seed * 60, 3, r.seed, 1, 0, 0, 0, -r.deep, r.seed * 9 + t * 0.05); }
    // A few freighters passing far below.
    LANES.forEach(([x0, y0, x1, y1, bow, n, speed], l) => {
      const dx = (x1 - x0) * W, dy = (y1 - y0) * H, len = Math.hypot(dx, dy), at = u => { const v = Math.sin(u * Math.PI) * bow; return below(x0 * W + dx * u - dy * v, y0 * H + dy * u + dx * v, 215); };
      for (let i = 0; i < n; i++) {
        const u = ((i / n + (i % 3) * 0.028 - (i % 3) / n * 0.8 + seedOf('l' + l) + t * speed / len) % 1 + 1) % 1, p = at(u), q = at(u + 0.004), a = Math.atan2(q[0] - p[0], q[1] - p[1]), k = 0.50 + seedOf('b' + l + i) * 0.30, back = [p[0] - Math.sin(a) * 17 * k, -215, p[1] - Math.cos(a) * 17 * k];
        const off = Math.min(1, Math.min(u, 1 - u) * 14); add('barge', p[0], p[1], k * off, a, 3, seedOf('c' + i), 1, 0, 0.8, 0, -215, 0);
        beam(back, [back[0] - Math.sin(a) * 74 * k, -215, back[2] - Math.cos(a) * 74 * k], 1.7 * k, LAMP, 0.42 * off, 2, 0.5, 0, 0); sprite(...back, 5.5 * k, LAMP, 0.8 * off, 0);
      }
    });
    /* ---- draw ---- */
    const dep = [((cam.y + H / 2 / z) / S) * C, H / z / S * C * 0.6 + 560];
    const L = SUN, R = [L[2], 0, -L[0]].map(v => v / Math.hypot(L[0], L[2])), U = [L[1] * R[2] - L[2] * R[1], L[2] * R[0] - L[0] * R[2], L[0] * R[1] - L[1] * R[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const mid = [cam.x + W / 2 / z, 0, (cam.y + H / 2 / z) / S], hx = W / 2 / z + 70, hz = H / 2 / z / S + 70, span = a => Math.abs(a[0]) * hx + Math.abs(a[2]) * hz + 40, sr = span(R), su = span(U), sd = span(L) + 160, snap = (v, s) => Math.round(v / (s / 1024)) * (s / 1024);
    const sun = new Float32Array([...R.map(v => v / sr), -snap(dot(R, mid), sr) / sr, ...U.map(v => v / su), -snap(dot(U, mid), su) / su, ...L.map(v => -v / sd), dot(L, mid) / sd]);
    const use = k => { const { p, u } = pr[k]; gl.useProgram(p); if (u.uCam) gl.uniform4f(u.uCam, cam.x, cam.y, z, 0); if (u.uView) gl.uniform2f(u.uView, W, H); if (u.uDep) gl.uniform2f(u.uDep, ...dep); if (u.uTime) gl.uniform1f(u.uTime, t); if (u.uSun) gl.uniform4fv(u.uSun, sun); return u; };
    const bind = (i, tex) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex); };
    const full = (dst, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, dst); gl.viewport(0, 0, w, h); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    const strip = (v, arr, stride, verts) => { gl.bindVertexArray(v.a); gl.bindBuffer(gl.ARRAY_BUFFER, v.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, verts, arr.length / stride); };
    bind(0, null); bind(1, null);

    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearColor(0, 0, 0, 0);
    const view = [cam.x.toFixed(2), cam.y.toFixed(2), z.toFixed(4)].join(); if (view !== this.painted) { this.painted = view; use('sky'); full(this.sky.f, this.sky.w, this.sky.h); }

    for (const k in inst) { gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh[k].b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(inst[k]), gl.DYNAMIC_DRAW); }
    const solids = skip => { for (const k in inst) if (!skip?.has(k)) { gl.bindVertexArray(this.mesh[k].a); gl.drawArraysInstanced(gl.TRIANGLES, 0, this.mesh[k].n, inst[k].length / 12); } };
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shade.f); gl.viewport(0, 0, 2048, 2048); gl.clear(gl.DEPTH_BUFFER_BIT); let u = use('shade'); gl.uniform1f(u.uPass, 1); solids(SCENERY);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms.f); gl.viewport(0, 0, this.scene.w, this.scene.h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    bind(0, this.sky.t[0]); bind(1, this.shade.t);
    u = use('copy'); gl.uniform1i(u.uTex, 0); gl.depthMask(false); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true);
    u = use('obj'); gl.uniform1f(u.uPass, 0); gl.uniform1i(u.uShade, 1); gl.uniform3fv(u.uFac, FAC.flat()); solids();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    use('tether'); strip(this.tetherV, tethers, 12, 58); use('beam'); strip(this.beamV, beams, 16, 4); use('sprite'); strip(this.spriteV, sprites, 12, 4);
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.scene.f); gl.blitFramebuffer(0, 0, this.scene.w, this.scene.h, 0, 0, this.scene.w, this.scene.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);

    let from = this.scene; bind(1, null); u = use('down');
    this.bloom.forEach((b, i) => { bind(0, from.t[0]); gl.uniform1i(u.uTex, 0); gl.uniform2f(u.uPx, 1 / from.w, 1 / from.h); gl.uniform1f(u.uCut, i ? 0 : 0.75); full(b.f, b.w, b.h); from = b; });
    u = use('up'); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.bloom.length - 1; i > 0; i--) { const a = this.bloom[i], b = this.bloom[i - 1]; bind(0, a.t[0]); gl.uniform1i(u.uTex, 0); gl.uniform2f(u.uPx, 1 / a.w, 1 / a.h); full(b.f, b.w, b.h); }
    gl.disable(gl.BLEND); u = use('final'); bind(0, this.scene.t[0]); bind(1, this.bloom[0].t[0]); gl.uniform1i(u.uTex, 0); gl.uniform1i(u.uBloom, 1); full(null, this.scene.w, this.scene.h);
  }

  toScreen(x, y) { const c = this.cam; return [(x - c.x) * c.z, (y - c.y) * c.z]; }
  // Names stay by the asteroid while the craft flies round it.
  at(f) { return [f.x, f.y]; }
  reach(f) { const r = REACH[f.type]; return [r[0] * f.size, r[1] * f.size]; }
  ring(f) { return REACH[f.type][2] * f.size * 1.25; }
  hit(sx, sy) {
    const c = this.cam, x = sx / c.z + c.x, y = sy / c.z + c.y; let best = null, dist = 1;
    for (const [id, f] of this.fish) if (!f.leaving) { const d = Math.hypot(x - f.x, y - f.y) / Math.max(REACH[f.type][2] * f.size, 9 / c.z); if (d < dist) { dist = d; best = id; } }
    return best;
  }
}
