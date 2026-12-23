// Emberhold: a snowbound realm at night. Each session is a stronghold, each helper an outpost on a lit road,
// and each agent a figure standing in it. A real 3D scene with moon shadows, firelight and bloom.
import { TAU, seedOf, context, program, target, quadVS, downFS, upFS } from './gl.js';
import { models, HOLD_LIFT, POST_LIFT } from './emberhold-models.js';

// The camera looks down at a fixed angle with no perspective, so flat ground lines up exactly with page pixels.
export const S = Math.sin(0.98), C = Math.cos(0.98);
const MOON = (v => { const m = Math.hypot(...v); return v.map(x => x / m); })([-0.62, 0.72, -0.16]);
// By tool: 0 Claude Code (wizards), 1 OpenCode (orcs), 2 spare (knights).
export const FIRE = [[1, 0.40, 0.09], [0.62, 0.86, 0.16], [0.60, 0.34, 1]], RUNE = [[1, 0.42, 0.10], [0.27, 0.72, 0.07], [0.50, 0.34, 1]], AMBER = [1, 0.62, 0.05];
export const ACT = { run: 1, edit: 1, write: 1, read: 2, search: 2, web: 2, think: 3, delegate: 3 };
const BASE = { hold: 150, post: 92, keep: 62, tent: 34 };
// How far each kind reaches above, below and beside its centre on screen, at natural size.
const REACH = { hold: [92, 62, 74], post: [44, 28, 34], keep: [30, 18, 24], tent: [9, 9, 11] };

export const HEAD = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
const float S=${S.toFixed(6)},C=${C.toFixed(6)};
const vec3 MOON=vec3(${MOON.map(x => x.toFixed(5))});
uniform vec4 uCam; uniform vec2 uView; uniform vec2 uDep; uniform float uTime;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+11.3;a*=.5;}return s;}
vec4 project(vec3 w){vec2 p=(vec2(w.x,w.z*S-w.y*C)-uCam.xy)*uCam.z/uView*2.-1.;return vec4(p.x,-p.y,-(w.z*C+w.y*S-uDep.x)/uDep.y,1);}
vec2 mapUv(vec2 xz){return ((vec2(xz.x,xz.y*S)-uCam.xy)*uCam.z/uView+.1)/1.2;}
`;
const LIGHT = `
uniform sampler2D uLit,uDir; uniform highp sampler2DShadow uShade; uniform vec4 uSun[3];
float moonlight(vec3 w,vec3 n){vec4 q=vec4(w+n*1.6,1);vec3 s=vec3(dot(q,uSun[0]),dot(q,uSun[1]),dot(q,uSun[2]))*.5+.5;if(any(greaterThan(abs(s-.5),vec3(.499))))return 1.;
  float o=0.;for(int i=0;i<4;i++){vec2 d=vec2(i&1,i>>1)*2.-1.;o+=texture(uShade,vec3(s.xy+d*.00042,s.z-.0012));}return o*.25;}
vec3 lightAt(vec3 w,vec3 n){
  float m=max(0.,dot(n,MOON));if(m>0.)m*=moonlight(w,n);
  vec3 c=vec3(.52,.67,.95)*m*.140+mix(vec3(.007,.010,.018),vec3(.017,.026,.049),n.y*.5+.5);
  vec2 uv=clamp(mapUv(w.xz),0.,1.);vec4 L=texture(uLit,uv),D=texture(uDir,uv);
  vec3 ld=normalize(vec3(D.x,.55*D.z+.02,D.y)/(D.z+.02));
  return c+L.rgb*(.18+.95*max(0.,dot(n,ld)))*exp(-max(0.,w.y-16.)/38.);
}`;
/* ---------- ground ---------- */
// Slopes, rock and texture, painted once and kept until the view moves.
const landFS = HEAD + `in vec2 vUv; out vec4 o;
float h(vec2 p){float d=fbm(p*.0052),r=fbm(p*.021+7.);return d*46.+r*9.+noise(p*.16)*.9+noise(p*.42)*.35;}
void main(){vec2 p=(vec2(vUv.x,1.-vUv.y)*uView)/uCam.z+uCam.xy;p.y/=S;float e=1.4,a=h(p);vec2 g=vec2(h(p+vec2(e,0))-a,h(p+vec2(0,e))-a)/e;
  float bare=smoothstep(.60,.72,fbm(p*.0095+31.)+fbm(p*.06)*.16-.06);o=vec4(clamp(g*.9+.5,0.,1.),bare,fbm(p*.055+3.));}`;
const groundVS = HEAD + `out vec2 vUv; out vec3 vW; void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vUv=vec2(q.x,1.-q.y);vec2 p=q*uView/uCam.z+uCam.xy;vW=vec3(p.x,0,p.y/S);gl_Position=project(vW);}`;
const groundFS = HEAD + LIGHT + `in vec2 vUv; in vec3 vW; out vec4 o; uniform sampler2D uLand;
void main(){vec4 t=texture(uLand,vUv);vec2 g=(t.xy-.5)/.9;float mark=texture(uLit,clamp(mapUv(vW.xz),0.,1.)).a;
  float path=smoothstep(.30,.72,mark+(t.w-.5)*.75),bare=t.z*(1.-path);
  float rut=noise(vW.xz*.5)*.45+noise(vW.xz*1.3)*.33+noise(vW.xz*3.7)*.22;
  vec3 snow=mix(vec3(.60,.68,.82),vec3(.84,.89,.97),t.w),dirt=mix(vec3(.070,.052,.040),vec3(.19,.145,.115),rut),rock=mix(vec3(.10,.115,.14),vec3(.23,.25,.28),rut);
  snow*=.88+.24*rut;vec3 a=mix(mix(snow,rock,bare*.85),dirt,path*.88);
  vec3 n=normalize(vec3(-g.x*(1.+bare),1.,-g.y*(1.+bare))+vec3(rut-.5,0,noise(vW.zx*.7)-.5)*(path+bare)*.5);
  vec3 c=a*lightAt(vW,n);
  vec2 sc=vW.xz*.6,si=floor(sc);float sh=hash(si*.173+.31),spark=step(.988,sh)*(1.-path)*pow(.5+.5*sin(uTime*1.3+sh*9000.),6.)*max(0.,1.-length(fract(sc)-.5)*3.6);
  c+=spark*vec3(.5,.7,1.)*.5;
  float mist=fbm(vW.xz*.0042+vec2(uTime*.012,uTime*.007));c+=vec3(.010,.018,.034)*smoothstep(.42,.8,mist)*1.2;
  o=vec4(c,1);}`;

/* ---------- models ---------- */
const objVS = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aM;
layout(location=3) in vec4 iA; layout(location=4) in vec4 iB; layout(location=5) in vec4 iC;
uniform vec4 uSun[3]; uniform float uPass;
out vec3 vW,vN,vL; out vec2 vUv; flat out vec4 vI; flat out vec4 vJ;
mat2 rot(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
void main(){vec3 p=aP,n=aN;float aux=aM.w,sd=iB.y*60.,act=iB.w,t=uTime;
  if(aux>.5&&aux<2.5){ // arms: 1 holds the staff, sword or axe, 2 the book or shield
    float a=0.;bool r=aux<1.5;
    if(act>.5&&act<1.5)a=r?-1.25*pow(.5+.5*sin(t*4.6+sd),2.2)+.1:-.12+.1*sin(t*4.6+sd);
    else if(act<2.5&&act>1.5)a=r?-.05+.05*sin(t*1.1+sd):-.28+.09*sin(t*1.7+sd);
    else if(act<3.5&&act>2.5)a=.06*sin(t*1.4+sd)*(r?1.:-1.);
    else if(act>3.5)a=-1.9+.35*sin(t*5.+sd)*(r?1.:-1.);
    vec3 q=p-vec3(r?8.:-8.,23.,0.);mat2 m=rot(a);q.yz=m*q.yz;n.yz=m*n.yz;p=q+vec3(r?8.:-8.,23.,0.);
  }else if(aux>=30.){float w=aux-30.;p.z+=sin(t*3.2+sd-w*5.)*3.2*w;p.y-=w*w*1.6*(.7+.3*sin(t*1.7+sd));n=normalize(n+vec3(cos(t*3.2+sd-w*5.)*.6*w,0,0));}
  else if(aux>=20.){float w=aux-20.;p.y+=(sin(t*2.6-w*.9)*34.+6.)*w*w;p.x*=1.-.10*w*abs(sin(t*2.6-w*.9));}
  vL=aP;float co=cos(iA.w),si=sin(iA.w),g=iB.z;
  p.y+=iC.w;p*=iA.z*vec3(mix(.7,1.,g),g,mix(.7,1.,g));
  vW=vec3(p.x*co+p.z*si,p.y,-p.x*si+p.z*co)+vec3(iA.x,0,iA.y);if(aM.w>=20.&&aM.w<30.||iC.z>0.)vW.y+=iC.z;
  vN=vec3(n.x*co+n.z*si,n.y,-n.x*si+n.z*co);vUv=aM.xy;vI=vec4(aM.z,iB.xy,iC.x);vJ=vec4(iC.y,iA.z,iC.z,aux);
  if(uPass>.5){vec4 q=vec4(vW,1);gl_Position=vec4(dot(q,uSun[0]),dot(q,uSun[1]),dot(q,uSun[2]),1);}else gl_Position=project(vW);
}`;
export const objFS = HEAD + LIGHT + `
in vec3 vW,vN,vL; in vec2 vUv; flat in vec4 vI; flat in vec4 vJ; out vec4 o; uniform vec3 uRune[3];
vec3 bricks(vec2 u,float s){u/=s;float row=floor(u.y);u.x=u.x*.5+.5*mod(row,2.);vec2 i=vec2(floor(u.x),row),f=fract(u);
  vec2 w=max(fwidth(u),.001);vec2 e=smoothstep(vec2(0),vec2(.07,.13)+w,f)*smoothstep(vec2(0),vec2(.07,.13)+w,1.-f);float far=clamp(max(w.x,w.y)*1.4,0.,1.);
  return vec3(mix(e.x*e.y,.86,far),mix(hash(i+3.),.5,far),far);}
void main(){vec3 n=normalize(vN);int m=int(vI.x+.5),k=int(vI.y+.5);float heat=vJ.x,seed=vI.z,sc=uCam.z*vJ.y;
  vec3 a=vec3(.3),e=vec3(0);float snow=0.,gloss=0.,rough=noise(vL.xz*.9+vL.y*.7+seed*50.);vec3 fac=uRune[k];
  vec3 dye=k==0?vec3(.52,.13,.035):k==1?vec3(.30,.045,.030):vec3(.25,.12,.56);
  if(m==0){vec3 b=bricks(vUv,3.4);a=mix(vec3(.20,.215,.25),vec3(.36,.36,.375),b.y)*mix(.42,1.,b.x)*(.75+.4*rough);if(k==0)a*=vec3(.92,.90,1.05);snow=1.;}
  else if(m==1){a=mix(vec3(.10,.066,.043),vec3(.21,.145,.095),noise(vec2(vUv.x*1.6,vUv.y*.22)+seed));snow=.7;}
  else if(m==2){float r=fract(vUv.y/2.6),w=fwidth(vUv.y/2.6);a=(k==0?vec3(.13,.10,.17):vec3(.11,.14,.19))*mix(mix(.55,1.15,r),.85,clamp(w*1.5,0.,1.))*(.7+.6*hash(floor(vUv/vec2(2.2,2.6))));snow=1.25;}
  else if(m==3){a=dye*(.65+.5*noise(vUv*vec2(1.1,.25)));if(vJ.w>=30.)a*=1.25;}
  else if(m==4){a=vec3(.13,.14,.165)*(.65+.6*rough);gloss=1.;}
  else if(m==5){a=k==1?mix(vec3(.13,.21,.075),vec3(.20,.31,.11),rough):vec3(.34,.20,.14);gloss=.25;}
  else if(m==6)a=mix(vec3(.42,.38,.30),vec3(.62,.58,.48),rough);
  else if(m==7){float f=.8+.2*sin(uTime*(5.+hash(floor(vL.xz))*4.)+vL.x);a=vec3(.02);vec3 hue=k==1?vec3(.62,1.,.20):k==2?vec3(1.,.70,.36):vec3(1.,.50,.15);e=hue*(.03+2.3*heat*f);}
  else if(m==8){a=mix(vec3(.016,.040,.036),vec3(.050,.095,.070),rough*.6+vUv.x*.5);snow=1.02+.16*vUv.x;}
  else if(m==9){a=mix(vec3(.11,.125,.155),vec3(.24,.26,.30),noise(vL.xy*.35+vL.z*.2+seed*9.));snow=1.1;}
  else if(m==10)a=vec3(.060,.055,.060)*(.7+.6*rough);
  else if(m==11){float p=.75+.25*sin(uTime*2.4+vL.y*.4+seed*40.);a=vec3(.05);e=fac*(.12+3.2*heat*p);if(vJ.z>0.)e=vec3(1.,.35,.05)*5.;}
  else if(m==12){a=(k==0?vec3(.085,.060,.115):k==2?vec3(.10,.075,.22):vec3(.12,.10,.07))*(.6+.7*noise(vUv*vec2(1.2,.2)));}
  else if(m==13){a=mix(vec3(.13,.095,.070),vec3(.24,.175,.125),noise(vL.xy*.3+vL.z*.25+seed*7.));snow=.75;}
  else{a=mix(vec3(.050,.042,.050),vec3(.105,.070,.070),noise(vUv*.4));}
  if(snow>0.){float d=smoothstep(.50,.74,n.y*snow+(noise(vL.xz*.24+vL.y*.07+seed*31.)*.65+noise(vL.xz*.9)*.35-.5)*.42-(heat>.5?.12:0.));a=mix(a,vec3(.72,.79,.90),d);n=normalize(mix(n,vec3(0,1,0),d*.3));}
  if(vJ.z<=0.&&vJ.w<.5)a*=mix(.38,1.,smoothstep(0.,15.,vL.y));
  vec3 c=a*lightAt(vW,n);vec3 V=vec3(0,S,C);
  if(gloss>0.){vec3 H=normalize(MOON+V);c+=gloss*pow(max(0.,dot(n,H)),26.)*vec3(.55,.70,1.)*.42;vec3 L=texture(uLit,clamp(mapUv(vW.xz),0.,1.)).rgb;c+=gloss*L*pow(max(0.,dot(reflect(-V,n),normalize(vec3(.2,.5,.8)))),7.)*.5;}
  c+=pow(1.-max(0.,dot(n,V)),3.)*vec3(.06,.11,.21)*.55*(n.x<0.?1.:.35);
  c+=e;
  float dim=vI.w;c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(.6,.75,1.)*.32,dim);
  o=vec4(c,1);}`;
export const shadeFS = `#version 300 es
precision mediump float; void main(){}`;

/* ---------- flat and glowing things: one instanced quad each ---------- */
// kind 0 firelight, 1 trodden ground (both go to the light map)
const lampVS = HEAD + `layout(location=0) in vec4 iA; layout(location=1) in vec4 iB; out vec2 vQ; flat out vec4 vC; flat out float vY;
void main(){vQ=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vC=iB;vY=iA.z;vec2 p=mapUv(iA.xy+vQ*iA.w)*2.-1.;gl_Position=vec4(p,0,1);}`;
const lampFS = `#version 300 es
precision highp float; in vec2 vQ; flat in vec4 vC; layout(location=0) out vec4 o; layout(location=1) out vec4 d;
void main(){float r=dot(vQ,vQ);if(r>1.)discard;if(vC.a>0.){o=vec4(0,0,0,(1.-smoothstep(.45,1.,sqrt(r)))*vC.a);d=vec4(0);return;}
  float f=(1.-r)*(1.-r)/(1.+r*9.);o=vec4(vC.rgb*f,0);float i=dot(vC.rgb,vec3(.33))*f;d=vec4(-vQ/(sqrt(r)+.12)*i,i,0);}`;
const spriteVS = HEAD + `layout(location=0) in vec4 iA; layout(location=1) in vec4 iB; layout(location=2) in vec4 iC; out vec2 vQ; flat out vec4 vC; flat out vec4 vK;
void main(){vQ=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vC=iB;vK=iC;float ty=iC.x,sd=iC.y,sz=iA.w;vec3 p=iA.xyz;vec4 q;
  if(ty<1.5){q=project(p+vec3(vQ.x*sz,.5+ty*.3,vQ.y*sz));}
  else if(ty<2.5){float y=vQ.y*.5+.5;q=project(p);vec2 px=vec2(vQ.x*sz,y*iC.z)*uCam.z/uView*2.;q.xy+=px;q.z=q.z-(y*iC.z*C)/uDep.y*0.;}
  else{float life=fract(uTime*(ty<3.5?1.15:.16)+sd);vK.z=life;
    if(ty<3.5){p.y+=life*sz*4.2;p.x+=sin(uTime*6.+sd*40.)*sz*.34*life+(fract(sd*7.7)-.5)*sz*1.2*(1.-life);p.z+=(fract(sd*13.3)-.5)*sz*.7*(1.-life);sz*=(1.15-life);}
    else if(ty<4.5){p.y+=life*62.;p.x+=life*life*26.+sin(sd*50.+life*5.)*5.;sz*=(.5+1.7*life);}
    q=project(p);q.xy+=vQ*sz*uCam.z/uView*2.;q.z-=8./uDep.y;}
  gl_Position=q;}`;
const spriteFS = HEAD + `in vec2 vQ; flat in vec4 vC; flat in vec4 vK; out vec4 o;
float ring(float r,float at,float w){return smoothstep(w,0.,abs(r-at));}
void main(){float ty=vK.x,r=length(vQ),aa=fwidth(r)*1.3;vec3 c=vC.rgb;float a=vC.a;
  if(ty<.5){ // rune circle: two rings, turning marks and a sweeping arc
    if(r>1.)discard;float th=atan(vQ.y,vQ.x),sp=vK.z;float g=ring(r,.95,.012+aa)*.8+ring(r,.80,.008+aa)*.55;
    float n=24.,u=fract((th+sp*.35)/6.2832*n)-.5,id=floor((th+sp*.35)/6.2832*n);float h=hash(vec2(id*.37+.13,vK.y+.71));float y=(r-.875)/.055;
    vec2 q=vec2(u*2.1,y);float ln=.10+aa*7.,x0=(step(.5,h)-.5)*.5,sg=x0>0.?-1.:1.,tw=.55*sg;
    float gl=smoothstep(ln+.06,ln-.04,abs(q.x-x0));for(int i=0;i<2;i++){float y0=mix(.75,-.55,fract(h*(5.3+float(i)*8.1))),dx=(q.x-x0)*sg;gl=max(gl,smoothstep(ln+.08,ln-.04,abs(q.y-y0+dx*(fract(h*(3.1+float(i)*4.7))>.4?.95:-.95))*.75)*step(0.,dx)*step(dx,.62));}
    gl*=step(abs(q.y),.92);g+=gl*.6*(1.-clamp(aa*14.,0.,.75));
    float arc=fract((th-sp)/6.2832*2.);g+=ring(r,.95,.03+aa)*pow(arc,5.)*2.4;g+=exp(-abs(r-.9)*13.)*.13;o=vec4(c*g*a,0);
  }else if(ty<1.5){if(r>1.)discard;float g=ring(r,.92,.08)+smoothstep(.2,.92,r)*step(r,.92)*.22;o=vec4(c*g*a,0);}
  else if(ty<2.5){float y=vQ.y*.5+.5,x=abs(vQ.x);o=vec4(c*a*pow(max(0.,1.-x),2.4)*pow(max(0.,1.-y),1.4)*(.8+.2*sin(uTime*3.-y*14.)),0);}
  else if(ty<3.5){float l=vK.z,f=max(0.,1.-r);f*=f;vec3 hot=mix(mix(vec3(1.),c,.55),c*vec3(1.,.72,.8),smoothstep(0.,.5,l));o=vec4(hot*f*(1.-l)*smoothstep(0.,.08,l)*a*1.25,0);}
  else if(ty<4.5){float l=vK.z,f=smoothstep(1.,.0,r)*smoothstep(0.,.15,l)*(1.-l);float s=f*a*(.6+.6*noise(vQ*2.+vK.y*40.));o=vec4(c*s,s);}
  else{float f=max(0.,1.-r);o=vec4((c*f*f+pow(f,8.)*.8)*a,0);}
}`;
// Roads: worn into the snow through the light map, then lit by a steady line on top.
const roadVS = HEAD + `layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; uniform float uMap; out vec2 vQ; out vec4 vC; void main(){vQ=aP.zw;vC=aC;gl_Position=uMap>.5?vec4(mapUv(aP.xy)*2.-1.,0,1):project(vec3(aP.x,.7,aP.y));}`;
const roadFS = HEAD + `in vec2 vQ; in vec4 vC; uniform float uMap; layout(location=0) out vec4 o; layout(location=1) out vec4 d;
void main(){float x=abs(vQ.y);d=vec4(0);
  if(uMap>.5){o=vec4(0,0,0,smoothstep(1.,.35,x)*(vC.a>.5?.95:.42));return;}
  float up=step(.5,vC.a);
  float core=exp(-x*x*(up>.5?90.:60.)),halo=exp(-x*x*9.);
  o=vec4(vC.rgb*(up>.5?(core*.42+halo*.03):core*.16)*(up>.5?1.:vC.a*2.2),0);}`;

/* ---------- post ---------- */
const finalFS = HEAD + `in vec2 vUv; out vec4 o; uniform sampler2D uTex,uBloom;
void main(){vec3 c=texture(uTex,vUv).rgb+texture(uBloom,vUv).rgb*.28;vec2 s=vec2(vUv.x,1.-vUv.y)*uView;
  for(int i=0;i<3;i++){float f=float(i),cell=95.+f*55.;vec2 p=s+uCam.xy*uCam.z*(.5+f*.35)+vec2(sin(uTime*.3+f)*22.-uTime*(9.+f*7.),-uTime*(20.+f*15.));vec2 g=floor(p/cell),q=fract(p/cell);
    vec2 at=vec2(hash(g+f),hash(g+9.+f))*.8+.1+vec2(sin(uTime*.8+hash(g)*40.),0)*.05;float d=length((q-at)*cell);c+=smoothstep(1.3+f*.65,0.,d)*vec3(.34,.42,.55)*(.55+.2*f)*step(.35,hash(g+4.));}
  vec2 v=vUv-.5;c*=1.-dot(v,v)*.85;c*=1.12;
  c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));
  o=vec4(c+(hash(s+fract(uTime))-.5)*.014,1);}`;

export const ease = (dt, r) => 1 - Math.exp(-dt * r);
const kindOf = s => s.up ? (s.parent ? 'post' : 'hold') : s.parent ? 'tent' : 'keep';

export class Emberhold {
  constructor(canvas) {
    const gl = this.gl = context(canvas);
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('This graphics card cannot draw Emberhold');
    gl.getExtension('OES_texture_float_linear');
    this.canvas = canvas; this.time = 20; this.cam = { x: 0, y: 0, z: 1 }; this.fish = new Map(); this.bolts = []; this.waves = []; this.k = 1; this.trees = {}; this.flat = S; this.fps = 30;
    const P = (v, f) => program(gl, v, f);
    this.pr = { land: P(quadVS, landFS), ground: P(groundVS, groundFS), obj: P(objVS, objFS), shade: P(objVS, shadeFS), lamp: P(lampVS, lampFS), sprite: P(spriteVS, spriteFS), road: P(roadVS, roadFS), down: P(quadVS, downFS), up: P(quadVS, upFS), final: P(quadVS, finalFS) };
    const attr = (i, n, stride, off, div) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(i, div); };
    const buf = data => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; };
    const vao = fn => { const a = gl.createVertexArray(); gl.bindVertexArray(a); const b = fn(); gl.bindVertexArray(null); return { a, b }; };
    this.mesh = {};
    for (const [k, v] of Object.entries(models)) this.mesh[k] = { n: v.length / 10, ...vao(() => { buf(v); attr(0, 3, 10, 0, 0); attr(1, 3, 10, 3, 0); attr(2, 4, 10, 6, 0); const b = buf(); attr(3, 4, 12, 0, 1); attr(4, 4, 12, 4, 1); attr(5, 4, 12, 8, 1); return b; }) };
    this.lampV = vao(() => { const b = buf(); attr(0, 4, 8, 0, 1); attr(1, 4, 8, 4, 1); return b; });
    this.spriteV = vao(() => { const b = buf(); attr(0, 4, 12, 0, 1); attr(1, 4, 12, 4, 1); attr(2, 4, 12, 8, 1); return b; });
    this.roadV = vao(() => { const b = buf(); attr(0, 4, 8, 0, 0); attr(1, 4, 8, 4, 0); return b; });
    this.empty = gl.createVertexArray();
    // Moon shadow map
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, 2048, 2048, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]);
    this.shade = { t, f };
  }

  target(...a) { return target(this.gl, ...a); }

  resize(W, H, dpr) {
    const gl = this.gl, w = Math.round(W * dpr), h = Math.round(H * dpr);
    Object.assign(this, { W, H, dpr }); this.canvas.width = w; this.canvas.height = h;
    this.land = this.target(this.land, w, h, 1, false); this.lit = this.target(this.lit, W * 0.42, H * 0.42, 2); this.scene = this.target(this.scene, w, h);
    this.bloom = [2, 4, 8, 16, 32].map((d, i) => this.target(this.bloom?.[i], w / d, h / d));
    if (this.ms) { gl.deleteFramebuffer(this.ms.f); this.ms.r.forEach(r => gl.deleteRenderbuffer(r)); }
    const f = gl.createFramebuffer(), n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    const r = [[gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([fmt, at]) => { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, b); return b; });
    this.ms = { f, r }; this.painted = ''; this.planted = '';
  }

  // list: [{ id, parent, kind, up, wait, act, x, y, length, dim, hot, fresh }]
  set(list) {
    const seen = new Set();
    for (const s of list) {
      seen.add(s.id); const type = kindOf(s);
      let f = this.fish.get(s.id);
      if (!f) { f = { id: s.id, seed: seedOf(s.id), x: s.x, y: s.y, a: 0, turn: 0, alpha: 0, grow: this.started ? 0 : 0.6, heat: 0, dim: 0, type, flash: 0 }; this.fish.set(s.id, f); }
      // Waking up or finishing swaps the building: the old one sinks and the new one rises.
      if (f.type !== type) { f.type = type; f.grow = 0.05; }
      f.s = s; f.leaving = false; f.size = s.length / BASE[type]; f.len ??= s.length;
    }
    for (const [id, f] of this.fish) if (!seen.has(id)) f.leaving = true;
    const up = list.filter(s => s.up); this.k = Math.max(0.42, Math.min(1.1, (up.length ? up.reduce((t, s) => t + s.length / BASE[kindOf(s)], 0) / up.length : 0.8)));
    const sig = list.map(s => `${s.id}${s.x | 0},${s.y | 0},${s.length | 0}${s.up}`).join();
    if (sig !== this.sig) { this.sig = sig; this.planted = ''; }
    if (!this.started && list.length) { this.started = true; for (let i = 0; i < 40; i++) this.step(0.05); }
  }

  curve(p, f) {
    const bow = (f.seed - 0.5) * 0.24, mx = (p.x + f.x) / 2 - (f.y - p.y) * bow, my = (p.y + f.y) / 2 + (f.x - p.x) * bow;
    return u => { const v = 1 - u; return [v * v * p.x + 2 * v * u * mx + u * u * f.x, (v * v * p.y + 2 * v * u * my + u * u * f.y) / S]; };
  }

  // One road from a parent to its helper. Kept until either end moves or its look changes.
  road(p, f) {
    const s = f.s, g = Math.round(f.alpha * (1 - f.dim * 0.85) * (s.up ? 1 : 0.6 + f.heat) * 50) / 50, k = this.k;
    const key = `${f.x.toFixed(1)},${f.y.toFixed(1)},${p.x.toFixed(1)},${p.y.toFixed(1)},${g},${s.up},${s.hot},${s.kind},${k.toFixed(2)}`;
    if (f.road?.key === key) return f.road;
    const c = this.curve(p, f), n = s.up ? 22 : 9, w = (s.up ? 13 : 7) * Math.max(0.5, k), col = RUNE[s.kind].map(v => v * g), a = s.up ? 1 : 0.2 + (s.hot ? 0.2 : 0), v = [], lamps = [];
    let len = 0, last = c(0), prev = null;
    for (let i = 0; i <= n; i++) {
      const q = c(i / n), e = c(Math.min(1, i / n + 0.02)), d = c(Math.max(0, i / n - 0.02)), tx = e[0] - d[0], tz = e[1] - d[1], m = Math.hypot(tx, tz) || 1, nx = -tz / m * w, nz = tx / m * w;
      len += Math.hypot(q[0] - last[0], q[1] - last[1]); last = q;
      const L = [q[0] - nx, q[1] - nz, len, -1, ...col, a], R = [q[0] + nx, q[1] + nz, len, 1, ...col, a];
      if (prev) v.push(...prev[0], ...prev[1], ...R, ...prev[0], ...R, ...L); prev = [L, R];
      if (s.up && i > 1 && i < n - 1 && i % 3 === 0) lamps.push(q[0], q[1], 0, 46 * k, col[0] * 0.16, col[1] * 0.16, col[2] * 0.16, 0);
    }
    return f.road = { key, verts: new Float32Array(v), lamps };
  }

  // Called for every real step an agent takes: helpers send a spell home, sessions send out a wave.
  pulse(id, delay = 0) { const f = this.fish.get(id); if (!f) return; f.flash = 1; if (this.fish.get(f.s.parent)) this.bolts.push({ f, u: -delay }); else this.wave(f, RUNE[f.s.kind], 120 * f.size, delay); }
  wave(f, color, r, delay = 0) { this.waves.push({ x: f.x, z: f.y / S, color, r, u: -delay }); if (this.waves.length > 60) this.waves.shift(); }
  ripple(x, y, power = 1) { this.waves.push({ x, z: y / S, color: [0.5, 0.7, 1], r: 46 * power, u: 0 }); }

  step(dt) {
    this.time += dt;
    for (const [id, f] of this.fish) {
      const s = f.s;
      f.alpha += ((f.leaving ? 0 : 1) - f.alpha) * ease(dt, 3); f.grow += ((f.leaving ? 0 : 1) - f.grow) * ease(dt, 2.6);
      if (f.leaving && f.grow < 0.03) { this.fish.delete(id); continue; }
      f.x += (s.x - f.x) * ease(dt, 4); f.y += (s.y - f.y) * ease(dt, 4); f.len += (s.length - f.len) * ease(dt, 4); f.size = f.len / BASE[f.type];
      f.heat += ((s.up ? 1 : s.hot ? 0.75 : s.fresh ? 0.42 : 0.07) - f.heat) * ease(dt, 2); f.dim += ((s.dim ? 1 : 0) - f.dim) * ease(dt, 5); f.flash *= Math.exp(-dt * 2.2);
    }
    for (const b of this.bolts) { const was = b.u; b.u += dt / 1.8; if (was < 1 && b.u >= 1) { const p = this.fish.get(b.f.s.parent); if (p) { p.flash = 0.35; } } }
    this.bolts = this.bolts.filter(b => b.u < 1); for (const w of this.waves) w.u += dt / 1.3; this.waves = this.waves.filter(w => w.u < 1);
  }

  // Pines and boulders fill the land wherever nobody is standing. The same spot always grows the same tree.
  plant() {
    const { cam, W, H } = this, k = Math.max(0.66, this.k), cell = 40 * k, pad = 90, x0 = Math.floor((cam.x - pad) / cell), x1 = Math.ceil((cam.x + W / cam.z + pad) / cell), z0 = Math.floor((cam.y - pad) / S / cell), z1 = Math.ceil((cam.y + H / cam.z + pad + 60) / S / cell);
    const key = this.planted && this.planted.split(',').map(Number);
    if (key && key[0] <= x0 && key[1] >= x1 && key[2] <= z0 && key[3] >= z1 && (key[1] - key[0]) < (x1 - x0) * 2 + 24) return;
    const g = 4, X0 = x0 - g, X1 = x1 + g, Z0 = z0 - g, Z1 = z1 + g; this.planted = [X0, X1, Z0, Z1].join();
    const B = 130, bins = new Map(), block = (x, z, r) => { for (let i = Math.floor((x - r) / B); i <= Math.floor((x + r) / B); i++) for (let j = Math.floor((z - r) / B); j <= Math.floor((z + r) / B); j++) { const b = i + ',' + j; bins.has(b) ? bins.get(b).push(x, z, r * r) : bins.set(b, [x, z, r * r]); } };
    if (this.keepClear) this.keepClear(block);
    else for (const f of this.fish.values()) {
      const s = f.s, t = kindOf(s), n = s.length / BASE[t]; block(s.x, s.y / S + 8 * n, { hold: 100, post: 58, keep: 42, tent: 20 }[t] * n + 9 * k);
      const p = this.fish.get(s.parent); if (p) { const c = this.curve({ x: p.s.x, y: p.s.y }, { x: s.x, y: s.y, seed: f.seed }); for (let i = 1; i < 14; i++) block(...c(i / 14), (s.up ? 26 : 13) * k); }
    }
    const rnd = (i, j, n) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(n, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const smooth = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (rnd(i, j, 9) * (1 - u) + rnd(i + 1, j, 9) * u) * (1 - v) + (rnd(i, j + 1, 9) * (1 - u) + rnd(i + 1, j + 1, 9) * u) * v; };
    const out = this.trees = { pine0: [], pine1: [], pine2: [], rock0: [], rock1: [] };
    for (let j = Z0; j <= Z1; j++) for (let i = X0; i <= X1; i++) {
      const wood = smooth(i * 0.16 * k + 3, j * 0.16 * k) * 0.7 + smooth(i * 0.42 * k, j * 0.42 * k + 8) * 0.3, r = rnd(i, j, 1), thick = wood > 0.60 ? 0.96 : wood > 0.53 ? 0.5 : wood > 0.46 ? 0.09 : 0.012;
      if (r > thick + 0.022) continue;
      const x = (i + rnd(i, j, 2)) * cell, z = (j + rnd(i, j, 3)) * cell, near = bins.get(Math.floor(x / B) + ',' + Math.floor(z / B));
      if (near) { let hit = false; for (let q = 0; q < near.length && !hit; q += 3) hit = (near[q] - x) ** 2 + (near[q + 1] - z) ** 2 < near[q + 2]; if (hit) continue; }
      const stone = r > thick, size = k * (stone ? 0.5 + rnd(i, j, 4) * 1.1 : 0.62 + rnd(i, j, 4) * 0.55);
      out[stone ? 'rock' + (rnd(i, j, 5) * 2 | 0) : 'pine' + (rnd(i, j, 5) * 3 | 0)].push(x, z, size, rnd(i, j, 6) * TAU, 0, rnd(i, j, 7), 1, 0, 0, 0, 0, 0);
    }
    for (const k in out) { this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.mesh[k].b); this.gl.bufferData(this.gl.ARRAY_BUFFER, new Float32Array(out[k]), this.gl.STATIC_DRAW); }
  }

  // Everyone standing on the land. Another world can put its own people here.
  actors(q) {
    const { W, H, cam } = this, t = this.time, z = cam.z, { add, lamp, trod, sprite, lamps, roads } = q;
    const vx0 = cam.x - 170, vx1 = cam.x + W / z + 170, vy0 = cam.y - 130, vy1 = cam.y + H / z + 230;
    for (const f of this.fish.values()) {
      const s = f.s, p = this.fish.get(s.parent);
      if (p) { const r = this.road(p, f); if (r !== f.drawn) { f.drawn = r; q.changed = true; } roads.push(r.verts); for (const l of r.lamps) lamps.push(l); }
      if (f.x < vx0 || f.x > vx1 || f.y < vy0 || f.y > vy1) continue;
      const k = f.size, x = f.x, gz = f.y / S, kind = s.kind, on = (1 - f.dim * 0.85) * f.grow, flick = 0.88 + 0.08 * Math.sin(t * 9 + f.seed * 50) + 0.05 * Math.sin(t * 23 + f.seed * 90);
      add(f.type + kind, x, gz, k, 0, kind, f.seed, f.grow, 0, f.dim, Math.min(1.4, f.heat + f.flash * 0.5), 0, 0);
      const hold = f.type === 'hold', post = f.type === 'post';
      if (hold || post) {
        // The figure: paces while thinking, plants its feet and swings while working, waves when it needs you.
        const act = s.wait ? 4 : ACT[s.act] || 2, pace = act === 3 ? (hold ? 11 : 7) : 0, sp = t * 0.5 + f.seed * 20, want = pace ? Math.atan2(Math.cos(sp), -Math.sin(sp)) : 0.45 * Math.sin(t * 0.35 + f.seed * 30) * (act === 2 ? 1.6 : 0.7);
        f.turn += Math.atan2(Math.sin(want - f.turn), Math.cos(want - f.turn)) * 0.06; f.px = (f.px || 0) + (Math.cos(sp) * pace - (f.px || 0)) * 0.05; f.pz = (f.pz || 0) + (Math.sin(sp) * pace - (f.pz || 0)) * 0.05;
        const size = hold ? 1.5 : 1.22, lift = (hold ? HOLD_LIFT : POST_LIFT)[kind], bob = Math.abs(Math.sin(t * (pace ? 5 : 1.6) + f.seed * 9)) * (pace ? 0.8 : 0.3);
        add('fig' + kind, x + f.px * k, gz + f.pz * k, k * size, f.turn, kind, f.seed, f.grow, act, f.dim, 1 + f.flash * 0.35, 0, lift / size + bob);
        const fire = s.wait ? AMBER : FIRE[kind], rune = s.wait ? AMBER : RUNE[kind];
        for (const [bx, bz, i] of hold ? [[-31, 27, 1], [31, 27, 1], [-15, 72, 0.8], [15, 72, 0.8]] : [[-25, 23, 0.8], [25, 23, 0.8]]) {
          lamp(x + bx * k, gz + bz * k, 92 * k, fire, 0.6 * i * flick * on);
          for (let j = 0; j < 7; j++) sprite(x + bx * k, 7.4 * k, gz + bz * k, 4.2 * k * (s.wait ? 1.5 : 1), fire, on, 3, (f.seed * 31 + bx * 0.137 + j / 7) % 1 + 1);
        }
        if (hold && kind === 1) { lamp(x - 36 * k, gz + 2 * k, 120 * k, fire, 0.75 * flick * on); for (let j = 0; j < 12; j++) sprite(x - 36 * k, 4 * k, gz + 2 * k, 8 * k, fire, on, 3, f.seed + j / 12); }
        if (hold) { lamp(x, gz - 26 * k, 74 * k, fire, 0.5 * on); for (let j = 0; j < 5; j++) sprite(x + 9 * k, (kind === 1 ? 44 : 50) * k, gz - 44 * k, 8 * k, [0.055, 0.065, 0.09], 0.5 * on, 4, f.seed + j / 5); }
        lamp(x, gz + 4 * k, (hold ? 70 : 52) * k, rune, (0.15 + f.flash * 0.15 * Math.min(1, 1.4 / this.cam.z)) * on);
        const spin = t * (act === 3 ? 0.5 : 1.5) + f.seed * TAU; f.spin = spin;
        sprite(x, 0, gz, (hold ? 90 : 45) * k, rune, on * (s.wait ? 0.9 : 0.24), 0, f.seed, spin); trod(x, gz + 2 * k, (hold ? 96 : 48) * k, 0.95);
        if (s.wait) { sprite(x, 10, gz, 26 * k, AMBER, 0.75 * on, 2, 0, 240 * k); lamp(x, gz, 190 * k, AMBER, 0.9 * (0.75 + 0.25 * Math.sin(t * 3.4)) * on); const u = (t / 1.7 + f.seed) % 1; sprite(x, 0, gz, (90 + 70 * u) * k, AMBER, (1 - u) * on, 1); }
      } else {
        trod(x, gz + 2 * k, (f.type === 'keep' ? 34 : 15) * k, 0.5);
        if (f.heat > 0.1) lamp(x, gz + 14 * k, (f.type === 'keep' ? 52 : 30) * k, FIRE[kind], f.heat * 0.7 * flick * on);
      }
    }
    for (const b of this.bolts) {
      const p = this.fish.get(b.f.s.parent); if (!p || b.u < 0) continue;
      const c = this.curve(p, b.f), col = RUNE[b.f.s.kind], at = u => { const [x, zz] = c(1 - u); return [x, 22 * this.k + Math.sin(u * Math.PI) * 46 * this.k, zz]; }, now = at(b.u), on = 1 - b.f.dim * 0.85;
      lamp(now[0], now[2], 75 * this.k, col, 0.8 * on * Math.min(1, 1.6 / this.cam.z));
      for (let j = 0; j < 16; j++) { const u = b.u - j * 0.013; if (u > 0) sprite(...at(u), (11 - j * 0.6) * this.k * Math.min(1, 1.5 / this.cam.z), col, (1 - j / 16) * 1.1 * on, 5); }
    }
    for (const w of this.waves) if (w.u >= 0) { const e = 1 - (1 - w.u) ** 2; sprite(w.x, 0, w.z, w.r * (0.25 + 0.75 * e), w.color, (1 - w.u) ** 1.5 * 0.4, 1); lamp(w.x, w.z, w.r * 1.2, w.color, (1 - w.u) ** 2 * 0.25); }
  }
  // Where the dragon is, u radians into its round.
  flight(u) { return [this.W / 2 + Math.cos(u) * this.W * 0.62, (this.H * 0.55 + Math.sin(2 * u) * this.H * 0.42) / S]; }

  draw() {
    const { gl, pr, W, H, cam } = this, t = this.time, z = cam.z;
    this.plant();
    const inst = {}, lamps = [], sprites = [], roads = [], add = (m, ...v) => (inst[m] ??= []).push(...v);
    const lamp = (x, zz, r, c, i) => lamps.push(x, zz, 0, r, c[0] * i, c[1] * i, c[2] * i, 0), trod = (x, zz, r, a) => lamps.push(x, zz, 0, r, 0, 0, 0, a);
    const sprite = (x, y, zz, size, c, a, type, seed = 0, extra = 0) => sprites.push(x, y, zz, size, c[0], c[1], c[2], a, type, seed, extra, 0);
    const q = { add, lamp, trod, sprite, lamps, roads, changed: false }; this.actors(q); const count = roads.reduce((n, r) => n + r.length, 0), changed = q.changed;
    // A dragon circles the whole realm. Its shadow crosses the snow before it does.
    const du = t * 0.075 + 2.1, d0 = this.flight(du), d1 = this.flight(du + 0.01), head = Math.atan2(d1[0] - d0[0], d1[1] - d0[1]);
    add('dragon', d0[0], d0[1], 0.62, head, 0, 0.5, 1, 0, 0, 1, this.sky || 130, 0); this.beast = d0;

    /* ---- draw ---- */
    const dep = [((cam.y + H / 2 / z) / S) * C, H / z / S * C * 0.6 + 420];
    const L = MOON, R = [L[2], 0, -L[0]].map(v => v / Math.hypot(L[0], L[2])), U = [L[1] * R[2] - L[2] * R[1], L[2] * R[0] - L[0] * R[2], L[0] * R[1] - L[1] * R[0]];
    const mid = [cam.x + W / 2 / z, 0, (cam.y + H / 2 / z) / S], hx = W / 2 / z + 70, hz = H / 2 / z / S + 90, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const span = a => Math.abs(a[0]) * hx + Math.abs(a[2]) * hz + 90, sr = span(R), su = span(U), sd = span(L) + 200, snap = (v, s) => Math.round(v / (s / 1024)) * (s / 1024);
    const sun = new Float32Array([...R.map(v => v / sr), -snap(dot(R, mid), sr) / sr, ...U.map(v => v / su), -snap(dot(U, mid), su) / su, ...L.map(v => -v / sd), dot(L, mid) / sd]);
    const use = k => { const { p, u } = pr[k]; gl.useProgram(p); if (u.uCam) gl.uniform4f(u.uCam, cam.x, cam.y, z, 0); if (u.uView) gl.uniform2f(u.uView, W, H); if (u.uDep) gl.uniform2f(u.uDep, ...dep); if (u.uTime) gl.uniform1f(u.uTime, t); if (u.uSun) gl.uniform4fv(u.uSun, sun);
      if (u.uLit) { gl.uniform1i(u.uLit, 0); gl.uniform1i(u.uDir, 1); gl.uniform1i(u.uShade, 2); } return u; };
    const bind = (i, tex) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex); };
    const full = (dst, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, dst); gl.viewport(0, 0, w, h); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    const load = (v, arr) => { gl.bindVertexArray(v.a); gl.bindBuffer(gl.ARRAY_BUFFER, v.b); gl.bufferData(gl.ARRAY_BUFFER, arr instanceof Float32Array ? arr : new Float32Array(arr), gl.DYNAMIC_DRAW); };
    for (let i = 0; i < 3; i++) bind(i, null);

    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
    const view = [cam.x.toFixed(2), cam.y.toFixed(2), z.toFixed(4)].join(); if (view !== this.painted) { this.painted = view; use('land'); full(this.land.f, this.land.w, this.land.h); }

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.lit.f); gl.viewport(0, 0, this.lit.w, this.lit.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    use('lamp'); load(this.lampV, lamps); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lamps.length / 8);
    let u = use('road'); gl.uniform1f(u.uMap, 1); 
    if (changed || count !== this.roadCount) { const all = new Float32Array(count); let o = 0; for (const r of roads) { all.set(r, o); o += r.length; } this.roadCount = count; load(this.roadV, all); }
    gl.bindVertexArray(this.roadV.a); gl.drawArrays(gl.TRIANGLES, 0, count / 8);
    gl.disable(gl.BLEND);

    for (const k in inst) { gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh[k].b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(inst[k]), gl.DYNAMIC_DRAW); }
    const solids = () => { for (const [k, a] of [...Object.entries(inst), ...Object.entries(this.trees)]) if (a.length) { gl.bindVertexArray(this.mesh[k].a); gl.drawArraysInstanced(gl.TRIANGLES, 0, this.mesh[k].n, a.length / 12); } };
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shade.f); gl.viewport(0, 0, 2048, 2048); gl.clear(gl.DEPTH_BUFFER_BIT); u = use('shade'); gl.uniform1f(u.uPass, 1); solids(); this.more?.(use, true);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms.f); gl.viewport(0, 0, this.scene.w, this.scene.h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    bind(0, this.lit.t[0]); bind(1, this.lit.t[1]); bind(2, this.shade.t); bind(3, this.land.t[0]);
    u = use('ground'); gl.uniform1i(u.uLand, 3); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    u = use('obj'); gl.uniform1f(u.uPass, 0); gl.uniform3fv(u.uRune, RUNE.flat()); solids(); this.more?.(use, false);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    u = use('road'); gl.uniform1f(u.uMap, 0); gl.bindVertexArray(this.roadV.a); gl.drawArrays(gl.TRIANGLES, 0, count / 8);
    use('sprite'); load(this.spriteV, sprites); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, sprites.length / 12);
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.scene.f); gl.blitFramebuffer(0, 0, this.scene.w, this.scene.h, 0, 0, this.scene.w, this.scene.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);

    let from = this.scene; u = use('down');
    this.bloom.forEach((b, i) => { bind(0, from.t[0]); gl.uniform1i(u.uTex, 0); gl.uniform2f(u.uPx, 1 / from.w, 1 / from.h); gl.uniform1f(u.uCut, i ? 0 : 0.75); full(b.f, b.w, b.h); from = b; });
    u = use('up'); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.bloom.length - 1; i > 0; i--) { const a = this.bloom[i], b = this.bloom[i - 1]; bind(0, a.t[0]); gl.uniform1i(u.uTex, 0); gl.uniform2f(u.uPx, 1 / a.w, 1 / a.h); full(b.f, b.w, b.h); }
    gl.disable(gl.BLEND); u = use('final'); bind(0, this.scene.t[0]); bind(1, this.bloom[0].t[0]); gl.uniform1i(u.uTex, 0); gl.uniform1i(u.uBloom, 1); full(null, this.scene.w, this.scene.h);
  }

  toScreen(x, y) { const c = this.cam; return [(x - c.x) * c.z, (y - c.y) * c.z]; }
  at(f) { return [f.x, f.y]; }
  reach(f) { const r = REACH[f.type]; return [r[0] * f.size, r[1] * f.size]; }
  ring(f) { return REACH[f.type][2] * f.size * 1.3; }
  hit(sx, sy) {
    const c = this.cam, x = sx / c.z + c.x, y = sy / c.z + c.y; let best = null, dist = 1;
    for (const [id, f] of this.fish) {
      if (f.leaving) continue;
      const r = REACH[f.type], k = f.size, up = r[0] * k, down = r[1] * k, w = Math.max(r[2] * k, 9 / c.z), h = Math.max((up + down) / 2, 9 / c.z), d = Math.hypot((x - f.x) / w, (y - f.y + (up - down) / 2) / h);
      if (d < dist) { dist = d; best = id; }
    }
    return best;
  }
}
