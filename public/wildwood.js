// Wildwood: a forest floor at night where every agent is an animal. Foxes, owls and cats sit up while they work,
// look around, watch the mouse, and curl up asleep when they are done. A telling-off makes one flinch and sulk.
// Trails join helpers to whoever sent them, and a firefly runs home along a trail for every real step.
import { TAU, seedOf, context, program, quadVS } from './gl.js';

const HUE = [[1, 0.42, 0.12], [0.62, 0.95, 0.82], [0.62, 0.42, 1]], AMBER = [1, 0.72, 0.16];
const HALF = 0.54; // half an animal's box, as a share of its length
const HEAD = `#version 300 es
precision highp float;
uniform vec4 uCam; uniform vec2 uView; uniform float uTime;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+11.3;a*=.5;}return s;}
vec4 place(vec2 w){vec2 p=(w-uCam.xy)*uCam.z/uView*2.-1.;return vec4(p.x,-p.y,0,1);}
vec3 film(vec3 c){c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2));}
`;
// Fallen leaves in two layers over dark soil and moss, with moonlight coming through the branches.
const groundFS = HEAD + `in vec2 vUv; out vec4 o;
vec4 leaf(vec2 p,float size,float id){vec2 g=floor(p/size);vec4 best=vec4(0);float top=-1.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 c=g+vec2(i,j);float h=hash(c+id),k=hash(c+id+7.);if(k<.30||h<top)continue;
    vec2 q=p/size-c-vec2(hash(c+id+3.),hash(c+id+5.));float a=h*40.;q=mat2(cos(a),sin(a),-sin(a),cos(a))*q;
    float len=.62+.25*k,u=q.x/len;float w=.30*(1.-u*u)*(1.+.25*u)+.018*sin(u*30.+h*9.);float d=abs(q.y)-w;
    if(abs(u)<1.&&d<0.){top=h;float vein=smoothstep(.035,.0,abs(q.y))+.5*smoothstep(.10,.0,abs(fract((abs(q.y)*1.4+u*.8)*5.)-.5));best=vec4(h,vein,smoothstep(0.,-.07,d),q.y/w);}}
  return top<0.?vec4(0,0,0,9):best;}
void main(){vec2 s=vec2(vUv.x,1.-vUv.y)*uView,p=s/uCam.z+uCam.xy;
  float moss=smoothstep(.46,.68,fbm(p*.006+20.)),n=fbm(p*.045);
  vec3 c=mix(vec3(.012,.010,.010),vec3(.009,.016,.011),moss)*(.5+n);
  for(int k=0;k<2;k++){float f=float(k);vec4 l=leaf(p+f*137.,mix(12.,16.,f),f*31.);if(l.w>5.)continue;float t=fract(l.x*7.3);
    vec3 a=t<.4?vec3(.030,.021,.016):t<.7?vec3(.026,.023,.017):t<.92?vec3(.019,.016,.016):vec3(.042,.020,.012);
    float show=(1.-moss*.75)*mix(.55,1.,f);c=mix(c*.75,a*(.55+.35*l.z+.28*l.w*(k==0?.6:1.))*(1.+.35*l.y),show*smoothstep(0.,.5,l.z+.35));}
  float moon=smoothstep(.40,.72,fbm(p*.0032+4.)+.10*noise(p*.02));c*=mix(vec3(.50,.55,.72),vec3(1.35,1.6,2.1),moon);
  vec2 v=vUv-.5;c*=1.-dot(v,v)*.9;o=vec4(film(c)+(hash(s)-.5)*.010,1);}`;

const trailVS = HEAD + `layout(location=0) in vec4 iA; layout(location=1) in vec4 iB; layout(location=2) in vec4 iC; out vec3 vQ; flat out vec4 vC; flat out vec2 vK;
void main(){float u=float(gl_VertexID>>1)/28.,s=float(gl_VertexID&1)*2.-1.,v=1.-u;vec2 m=(iA.xy+iA.zw)*.5+vec2(-(iA.w-iA.y),iA.z-iA.x)*iC.x,p=v*v*iA.xy+2.*v*u*m+u*u*iA.zw,d=normalize(v*(m-iA.xy)+u*(iA.zw-m)+1e-5);
  vQ=vec3(u*distance(iA.xy,iA.zw),s,min(u,v)*distance(iA.xy,iA.zw));vC=iB;vK=iC.yz;gl_Position=place(p+vec2(-d.y,d.x)*s*iC.y);}`;
// A trodden path with a thread of the animal's own colour down the middle.
const trailFS = HEAD + `in vec3 vQ; flat in vec4 vC; flat in vec2 vK; out vec4 o;
void main(){float x=abs(vQ.y+(noise(vec2(vQ.x*.05,3.))-.5)*.5*vK.y),px=1./(vK.x*uCam.z),path=smoothstep(1.,.35,x)*.62*vK.y,line=smoothstep(.11+px,.04,x);
  float a=smoothstep(6.,30.,vQ.z);line*=mix(.35,.8,vK.y);o=vec4(vC.rgb*line*vC.a*a+vec3(.010,.008,.006)*path*a*vC.a,max(path*.85,line)*vC.a*a);}`;

const beastVS = HEAD + `layout(location=0) in vec4 iA; layout(location=1) in vec4 iB; layout(location=2) in vec4 iC; layout(location=3) in vec4 iD; out vec2 vP; flat out vec4 vA,vB,vC,vD;
void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vP=q*1.32;vA=iA;vB=iB;vC=iC;vD=iD;gl_Position=place(iA.xy+vec2(q.x,-q.y)*iA.z*1.32);}`;
// iA: x y half-size kind | iB: awake(0..1) blink sorry alpha | iC: gaze x y, phase of paws, how busy | iD: seed, dim, amber, breath
const beastFS = HEAD + `in vec2 vP; flat in vec4 vA,vB,vC,vD; out vec4 o;
vec4 col; float w; float seed;
mat2 rot(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
// Paints one rounded, furry part over what is there, with a soft shadow where it overlaps.
void part(vec2 c,vec2 r,float a,vec3 k,float fuzz){vec2 q=rot(-a)*(vP-c)/r;float l=length(q);if(l>1.5)return;float an=atan(q.y,q.x);
  float tuft=(noise(vec2(an*9.+seed*50.,l*2.))-.5)*fuzz+(noise(vec2(an*22.,seed*9.))-.5)*fuzz*.6;float e=l+tuft*smoothstep(.55,1.,l),aa=w/min(r.x,r.y)*1.2;
  col.rgb*=1.-.55*smoothstep(1.42,.95,l)*step(1.,e)*col.a;
  float cov=smoothstep(1.+aa,1.-aa,e);if(cov<=0.)return;
  vec3 n=normalize(vec3(rot(a)*(q/max(1.,l)),sqrt(max(.02,1.-min(1.,l*l)))));
  float hair=.72+.56*noise(vec2(an*17.+seed*30.,l*3.5));
  float d=max(0.,dot(n,normalize(vec3(-.55,.70,.55)))),rim=pow(1.-n.z,2.5)*smoothstep(-.2,.8,n.y-n.x*.5);
  vec3 s=k*hair*(vec3(.10,.11,.15)+vec3(.95,1.,1.15)*d)+vec3(.30,.38,.55)*rim*.42;
  col=vec4(mix(col.rgb,s,cov),max(col.a,cov));}
// A pointed ear, from the middle of its base to the tip, with a darker inside.
void ear(vec2 b,vec2 t,float r,vec3 k,vec3 in_){vec2 d=t-b,q=vP-b;float L=length(d);d/=L;float u=dot(q,d)/L,x=dot(q,vec2(-d.y,d.x));float hw=r*(1.-u)*(1.+.55*u);
  float e=max(abs(x)-hw,(-.25-u)*L)+(noise(vP*46.+seed*9.)-.5)*.022,cov=smoothstep(w,-w,e)*step(u,1.);if(cov<=0.)return;
  float inside=smoothstep(.0,.05,hw*.62-abs(x))*smoothstep(.95,.7,u);vec3 s=mix(k*(.35+.75*smoothstep(-r,r,-x*sign(d.x+.001)+q.y*.3)),in_,inside*.8);
  col=vec4(mix(col.rgb,s,cov),max(col.a,cov));}
void dabble(vec2 c,vec2 r,vec3 k,float a){float l=length((vP-c)/r);float cov=smoothstep(1.,.55,l+(noise(vP*30.+seed*7.)-.5)*.35)*a*col.a;col.rgb=mix(col.rgb,k*(.45+.6*clamp((vP.y-c.y)/r.y*.5+.7,0.,1.)),cov);}
void eye(vec2 c,float r,float tall,float open,vec3 k,vec2 g,float slit){vec2 q=(vP-c)/vec2(r,r*tall);float lid=mix(.10,1.,open),l=length(q/vec2(1.,max(.12,lid)));
  if(open<.12){float y=q.y+.30*(1.-q.x*q.x);col.rgb=mix(col.rgb,vec3(.012,.010,.012),smoothstep(.20+w/r,.06,abs(y))*step(abs(q.x),1.));return;}
  col.rgb=mix(col.rgb,vec3(.006),smoothstep(1.32,1.10,l));float cov=smoothstep(1.+w/r,1.-w/r,l);
  vec2 p=q-g*.42;float pu=smoothstep(1.,.75,length(p/vec2(slit,.72)));vec3 i=k*(.55+.55*smoothstep(-.9,.6,q.y))*(1.-.35*smoothstep(.5,1.,l));i=mix(i,vec3(.004),pu);
  i+=vec3(.9)*smoothstep(.24,.10,length(q-vec2(-.30,.36)-g*.2))*open;col.rgb=mix(col.rgb,i,cov);}
void main(){vec2 P=vP;seed=vD.x;w=1.1/(vA.z*uCam.z);col=vec4(0);int kind=int(vA.w+.5);float up=vB.x,sorry=vB.z,br=vD.w,ph=vC.z,busy=vC.w;vec2 g=vC.xy;
  float shade=.75*smoothstep(1.,.25,length((P-vec2(.03,-.74))/vec2(.86,.27)));
  vec3 fur,pale,dark,eyes;
  if(kind==0){fur=mix(vec3(.62,.20,.045),vec3(.48,.13,.03),seed);pale=vec3(.66,.56,.46);dark=vec3(.05,.026,.020);eyes=vec3(1.15,.62,.10);}
  else if(kind==1){fur=mix(vec3(.40,.38,.33),vec3(.27,.27,.27),seed);pale=vec3(.66,.66,.60);dark=vec3(.07,.065,.06);eyes=vec3(.30,1.05,.80);}
  else{fur=mix(vec3(.085,.070,.135),vec3(.050,.045,.085),seed);pale=vec3(.17,.14,.25);dark=vec3(.022,.018,.036);eyes=vec3(.72,.45,1.25);}
  eyes=mix(eyes,vec3(1.3,.85,.15),vD.z);
  float duck=sorry*.16*up,tapL=max(0.,sin(ph))*.07*busy,tapR=max(0.,-sin(ph))*.07*busy;
  vec2 h=mix(vec2(-.36,-.46),vec2(0.,.27-duck),up)+vec2(g.x*.055,g.y*.045)*up+vec2(0,br*.5);float open=vB.y*smoothstep(.35,.8,up);
  if(kind==1){ // owl
    h=mix(vec2(0.,-.18),vec2(0.,.30-duck),up)+vec2(g.x*.07,g.y*.03)*up+vec2(0,br*.5);float by=mix(-.42,-.22,up);
    part(vec2(0.,-.74),vec2(.16,.10),0.,dark*2.,.1);
    part(vec2(0.,by),vec2(.42+br*.4,mix(.36,.54,up)),0.,fur,.12);
    for(int r=0;r<4;r++)for(int i=-2;i<=2;i++){vec2 c=vec2((float(i)+.5*float(r&1))*.13,by+.20-float(r)*.13);dabble(c,vec2(.055,.05),r<1?pale:mix(pale,dark,.62),.75);}
    part(vec2(-.36,by-.02),vec2(.15,mix(.30,.46,up)),-.16-tapL,fur*.72,.16);part(vec2(.36,by-.02),vec2(.15,mix(.30,.46,up)),.16+tapR,fur*.72,.16);
    part(vec2(-.11,-.74+tapL),vec2(.085,.05),0.,vec3(.30,.20,.08),.0);part(vec2(.11,-.74+tapR),vec2(.085,.05),0.,vec3(.30,.20,.08),.0);
    float dn=sorry*.26;ear(h+vec2(-.24,.20),h+vec2(-.40-dn*.4,.50-dn),.10,fur*.8,dark);ear(h+vec2(.24,.20),h+vec2(.40+dn*.4,.50-dn),.10,fur*.8,dark);
    part(h,vec2(.42,.33),0.,fur,.10);part(h+vec2(-.16,-.01),vec2(.205,.225),.15,pale,.10);part(h+vec2(.16,-.01),vec2(.205,.225),-.15,pale,.10);
    dabble(h+vec2(0,.16),vec2(.07,.16),fur*.7,.9);
    eye(h+vec2(-.155,.01),.112,1.,open*(1.-.4*sorry),eyes,g,.52);eye(h+vec2(.155,.01),.112,1.,open*(1.-.4*sorry),eyes,g,.52);
    part(h+vec2(g.x*.02,-.10),vec2(.040,.075),0.,vec3(.42,.28,.08),0.);
  }else{ // fox or cat
    bool fox=kind==0;float tw=sin(uTime*(.9+seed*.5)+seed*40.)*.05*up*(1.+busy);
    // Tail: held out to the side when sitting, wrapped round the front when asleep
    if(up>.35){int N=fox?5:13;for(int i=0;i<N;i++){float t=float(i)/float(N-1);
      if(fox)part(mix(vec2(.26,-.62),vec2(.70+tw,-.28+.36*t),t)+vec2(sin(t*3.1)*.16,0.),vec2(.13+.075*sin(t*2.9),.15),-.4,t>.8?pale:fur*(.8+.2*t),.30);
      else part(vec2(.22+.44*sin(t*2.2)+tw*t*1.4,-.68+.10*t+.62*t*t),vec2(.070-.018*t),0.,fur*(.85+.25*t),.08);}}
    part(mix(vec2(.10,-.44),vec2(0.,-.30),up),mix(vec2(.60,.32),vec2(.33,.46),up)+br*vec2(.5,.7),0.,fur*.86,.12);
    part(mix(vec2(.42,-.50),vec2(-.24,-.60),up),mix(vec2(.30,.26),vec2(.19,.20),up),0.,fur*.92,.12);part(mix(vec2(.30,-.52),vec2(.24,-.60),up),mix(vec2(.24,.22),vec2(.19,.20),up),0.,fur*.92,.12);
    if(up>.35){part(vec2(0.,-.18),vec2(.20,.32),0.,mix(fur,pale,.75),.22);
      part(vec2(-.11,-.55),vec2(.085,.23),0.,fox?mix(fur,dark,.8):fur,.08);part(vec2(.11,-.55),vec2(.085,.23),0.,fox?mix(fur,dark,.8):fur,.08);
      part(vec2(-.12,-.74+tapL),vec2(.105,.070),0.,fox?dark*1.6:fur*1.1,.06);part(vec2(.12,-.74+tapR),vec2(.105,.070),0.,fox?dark*1.6:fur*1.1,.06);}
    else for(int i=0;i<6;i++){float t=float(i)/5.;vec2 c=vec2(.60-1.02*t,-.62-.10*sin(t*3.1));part(c,fox?vec2(.17,.115):vec2(.13,.055),0.,fox&&t>.75?pale:fur*(.85+.15*t),fox?.26:.10);}
    vec2 q=mix(vec2(.80,.80),vec2(1.),up);float dn=sorry*up,flick=pow(max(0.,sin(uTime*1.7+seed*70.)),40.)*.05*up;vec2 e1=vec2(-.20,.17)*q,e2=vec2(.20,.17)*q;
    vec2 t1=vec2(-.31-flick-dn*.24,(fox?.62:.52)-dn*.40)*q,t2=vec2(.31+dn*.24,(fox?.62:.52)-dn*.40)*q;
    ear(h+e1,h+t1,fox?.155:.165,fox?mix(fur,dark,.55):fur,fox?pale*.35:pale*.8);ear(h+e2,h+t2,fox?.155:.165,fox?mix(fur,dark,.55):fur,fox?pale*.35:pale*.8);
    part(h,vec2(.35,.285)*q,0.,fur,.10);
    if(fox){part(h+vec2(-.19,-.10)*q,vec2(.165,.125)*q,.5,pale,.20);part(h+vec2(.19,-.10)*q,vec2(.165,.125)*q,-.5,pale,.20);part(h+vec2(g.x*.03,-.15)*q,vec2(.115,.125)*q,0.,mix(fur,pale,.35),.05);part(h+vec2(g.x*.045,-.215)*q,vec2(.045,.034)*q,0.,vec3(.03),0.);}
    else{part(h+vec2(-.065+g.x*.02,-.135)*q,vec2(.10,.085)*q,0.,pale,.08);part(h+vec2(.065+g.x*.02,-.135)*q,vec2(.10,.085)*q,0.,pale,.08);part(h+vec2(g.x*.03,-.085)*q,vec2(.034,.024)*q,0.,vec3(.24,.11,.17),0.);}
    float o2=open*(1.-.45*sorry);eye(h+vec2(-.145,.035)*q,.080*q.x,fox?.86:1.08,o2,eyes,g,fox?.34:.24);eye(h+vec2(.145,.035)*q,.080*q.x,fox?.86:1.08,o2,eyes,g,fox?.34:.24);
  }
  // Asleep or not picked: further from the light
  vec3 c=col.rgb*mix(.62,1.,up);c=film(c*1.25);float a=vB.w*(1.-.82*vD.y);o=vec4(c*col.a,max(col.a,shade*(1.-col.a)))*a;}`;

const specVS = HEAD + `layout(location=0) in vec4 iA; layout(location=1) in vec4 iB; out vec2 vP; flat out vec4 vC; flat out float vT;
void main(){vP=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vC=vec4(iB.rgb,iA.w);vT=iB.a;gl_Position=place(iA.xy+vP*iA.z);}`;
const specFS = HEAD + `in vec2 vP; flat in vec4 vC; flat in float vT; out vec4 o;
void main(){float r=length(vP);if(r>1.)discard;if(vT<.5){float k=exp(-r*r*46.),h=pow(1.-r,3.)*.28;o=vec4((vC.rgb*(k*1.1+h)+vec3(k*k*.7))*vC.a,0);}
  else if(vT<1.5){float e=smoothstep(.0,.03,r-.90)*smoothstep(1.,.97,r);o=vec4(vC.rgb*e*vC.a,e*vC.a*.5);}
  else{float k=smoothstep(1.,.5,r);o=vec4(vC.rgb*k,k)*vC.a;}}`;

const ease = (dt, r) => 1 - Math.exp(-dt * r);
const mouse = { x: -1e4, y: -1e4, at: -1e9 };
addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.at = performance.now(); }, { passive: true });

export class Wildwood {
  constructor(canvas) {
    const gl = this.gl = context(canvas);
    Object.assign(this, { canvas, time: 20, cam: { x: 0, y: 0, z: 1 }, fish: new Map(), bolts: [], rings: [], bits: [], fps: 30, room: 0 });
    this.pr = { ground: program(gl, quadVS, groundFS), trail: program(gl, trailVS, trailFS), beast: program(gl, beastVS, beastFS), spec: program(gl, specVS, specFS) };
    const quads = n => { const a = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b); for (let i = 0; i < n; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, n * 16, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); return { a, b, n }; };
    this.trails = quads(3); this.beasts = quads(4); this.specs = quads(2); this.empty = gl.createVertexArray();
  }
  resize(W, H, dpr) {
    Object.assign(this, { W, H, dpr }); this.canvas.width = Math.round(W * dpr); this.canvas.height = Math.round(H * dpr);
  }

  set(list) {
    const seen = new Set();
    for (const s of list) {
      seen.add(s.id); let f = this.fish.get(s.id);
      if (!f) { const seed = seedOf(s.id); this.fish.set(s.id, f = { id: s.id, seed, x: s.x, y: s.y, len: s.length, alpha: 0, up: s.up ? 1 : 0, dim: 0, sorry: 0, gaze: [0, 0], aim: [0, 0], look: 0, blink: seed * 4, ph: seed * 9, busy: 0, amber: 0, jolt: 0 }); }
      f.s = s; f.leaving = false;
    }
    for (const [id, f] of this.fish) if (!seen.has(id)) f.leaving = true;
    this.kids = new Map(); this.done = new Map();
    for (const s of list) if (s.parent) { if (s.up) this.kids.set(s.parent, [...(this.kids.get(s.parent) || []), s.id]); else this.done.set(s.parent, (this.done.get(s.parent) || 0) + 1); }
    if (!this.started && list.length) { this.started = true; for (let i = 0; i < 40; i++) this.step(0.05); }
  }
  curve(p, f) {
    const bow = (f.seed - 0.5) * 0.24, a = this.foot(p), b = this.foot(f), mx = (a[0] + b[0]) / 2 - (b[1] - a[1]) * bow, my = (a[1] + b[1]) / 2 + (b[0] - a[0]) * bow;
    return u => { const v = 1 - u; return [v * v * a[0] + 2 * v * u * mx + u * u * b[0], v * v * a[1] + 2 * v * u * my + u * u * b[1]]; };
  }
  foot(f) { return [f.x, f.y + f.len * HALF * 0.62]; }

  // Every real step: a firefly goes home, or a session on its own gives a small hop.
  pulse(id, delay = 0) { const f = this.fish.get(id); if (!f) return; if (this.fish.get(f.s.parent)) this.bolts.push({ f, u: -delay }); else f.jolt = Math.max(f.jolt, 0.5); if (this.bolts.length > 90) this.bolts.shift(); }
  ripple(x, y, power = 1) { this.rings.push({ x, y, r: 34 * power, u: 0, c: [0.75, 0.68, 0.55] }); if (this.rings.length > 30) this.rings.shift(); }
  scold(id) { const f = this.fish.get(id); if (!f) return; f.jolt = 1.6; f.sorry = 1; for (let i = 0; i < 3; i++) this.rings.push({ x: f.x, y: f.y, r: f.len * (0.5 + i * 0.16), u: -i * 0.12, c: [1, 0.22, 0.12] }); }

  step(dt) {
    this.time += dt; const t = this.time, c = this.cam, awakeMouse = performance.now() - mouse.at < 4000;
    const mx = mouse.x / c.z + c.x, my = mouse.y / c.z + c.y;
    for (const [id, f] of this.fish) {
      const s = f.s;
      f.alpha += ((f.leaving ? 0 : 1) - f.alpha) * ease(dt, 3); if (f.leaving && f.alpha < 0.02) { this.fish.delete(id); continue; }
      const stir = s.up ? 1 : s.hot ? 0.62 : 0; // picking a sleeping one makes it lift its head
      f.up += (stir - f.up) * ease(dt, 2.4); f.dim += ((s.dim ? 1 : 0) - f.dim) * ease(dt, 5); f.len += (s.length - f.len) * ease(dt, 4);
      f.sorry += ((s.up && s.sorry ? 1 : 0) - f.sorry) * ease(dt, s.sorry ? 6 : 1); f.amber += ((s.wait ? 1 : 0) - f.amber) * ease(dt, 4); f.jolt *= Math.exp(-dt * 3.2);
      const hands = s.up && /^(run|edit|write)$/.test(s.act || '') ? 1 : 0; f.busy += (hands - f.busy) * ease(dt, 4); f.ph += dt * (s.act === 'run' ? 15 : 10) * f.busy;
      f.x += (s.x - f.x) * ease(dt, 4); f.y += (s.y - f.y) * ease(dt, 4);
      // Where it looks: at the mouse if that is close, else whatever its work calls for.
      const dx = mx - f.x, dy = my - f.y, far = Math.hypot(dx, dy), near = awakeMouse && far < 90 + f.len * 1.6;
      if (f.sorry > 0.4) f.aim = [0.35 * (f.seed > 0.5 ? 1 : -1), -0.95];
      else if (near) { const m = Math.min(1, far / (f.len * 0.3)); f.aim = [dx / (far + 1) * m, -dy / (far + 1) * m]; }
      else if (/^(read|search|web)$/.test(s.act || '')) f.aim = [Math.sin(t * 2.1 + f.seed * 20) * 0.8, -0.55]; // reading along a line
      else if (t > f.look) {
        f.look = t + 1.2 + Math.random() * 3; const kids = this.kids?.get(id), kid = kids && this.fish.get(kids[Math.random() * kids.length | 0]), p = this.fish.get(s.parent), who = s.act === 'delegate' ? kid : Math.random() < 0.25 ? p : null;
        if (who) { const d = Math.hypot(who.x - f.x, who.y - f.y) || 1; f.aim = [(who.x - f.x) / d, (f.y - who.y) / d]; }
        else f.aim = s.act === 'think' ? [Math.random() * 1.6 - 0.8, 0.5 + Math.random() * 0.45] : s.wait ? [0, 0] : [Math.random() * 1.4 - 0.7, Math.random() * 0.8 - 0.6];
      }
      const e = ease(dt, 9); f.gaze[0] += (f.aim[0] - f.gaze[0]) * e; f.gaze[1] += (f.aim[1] - f.gaze[1]) * e;
      f.blink -= dt; if (f.blink < -0.16) f.blink = 1.5 + Math.random() * 5;
      if (hands && f.busy > 0.6 && Math.random() < dt * 5 && this.bits.length < 160) { const [x, y] = this.foot(f), k = f.len / 150; this.bits.push({ x: x + (Math.random() - 0.5) * 34 * k, y: y + 6 * k, vx: (Math.random() - 0.5) * 60 * k, vy: -(40 + Math.random() * 50) * k, r: (1.6 + Math.random() * 2) * Math.max(0.5, k), u: 0, k, c: Math.random() < 0.5 ? [0.20, 0.10, 0.045] : [0.12, 0.09, 0.05] }); }
    }
    for (const b of this.bolts) b.u += dt / 1.8; this.bolts = this.bolts.filter(b => { if (b.u < 1) return true; const p = this.fish.get(b.f.s.parent); if (p) p.jolt = Math.max(p.jolt, 0.18); return false; });
    for (const r of this.rings) r.u += dt / 1.1; this.rings = this.rings.filter(r => r.u < 1);
    for (const b of this.bits) { b.u += dt / 0.7; b.vy += 190 * b.k * dt; b.x += b.vx * dt; b.y += b.vy * dt; } this.bits = this.bits.filter(b => b.u < 1);
  }

  draw() {
    const { gl, pr, W, H, cam } = this, t = this.time, z = cam.z, trails = [], beasts = [], specs = [];
    const x0 = cam.x - 120, x1 = cam.x + W / z + 120, y0 = cam.y - 120, y1 = cam.y + H / z + 120;
    for (const f of [...this.fish.values()].sort((a, b) => a.y - b.y)) {
      const s = f.s, p = this.fish.get(s.parent), show = f.alpha * (1 - f.dim * 0.82), hue = s.wait ? AMBER : HUE[s.kind];
      if (p && (s.up || s.hot || p.s.hot || (this.done.get(s.parent) || 0) <= 10)) { const a = this.foot(p), b = this.foot(f); trails.push(...a, ...b, hue[0] * 0.55, hue[1] * 0.55, hue[2] * 0.55, show * Math.min(1, p.alpha) * (s.up ? 0.85 : s.hot || p.s.hot ? 0.5 : 0.2), (f.seed - 0.5) * 0.24, (s.up ? 11 : 6) * Math.max(0.5, s.length / (s.up ? 92 : 34) * 0.9), s.up ? 1 : 0, 0); }
      if (f.x < x0 || f.x > x1 || f.y < y0 || f.y > y1) continue;
      const shake = f.jolt > 0.6 ? Math.sin(t * 70) * f.len * 0.022 * f.jolt : 0, hop = s.wait ? Math.abs(Math.sin(t * 3.2 + f.seed * 6)) * f.len * 0.05 : f.jolt * f.len * 0.03;
      const br = Math.sin(t * (s.up ? 2.1 : 1.1) + f.seed * 40) * (s.up ? 0.012 : 0.024), eye = f.blink < 0 ? Math.abs(f.blink + 0.08) / 0.08 : 1;
      beasts.push(f.x + shake, f.y - hop, f.len * HALF * (s.up ? 1 : 0.86), s.kind, f.up, eye, f.sorry, f.alpha, f.gaze[0], f.gaze[1], f.ph, f.busy, f.seed, f.dim, f.amber, br);
      if (s.wait) { const u = (t / 1.7 + f.seed) % 1; specs.push(...this.foot(f), f.len * (0.35 + 0.35 * u), (1 - u) * show * 0.8, ...AMBER, 1); }
    }
    const flies = [];
    for (const b of this.bolts) {
      const p = this.fish.get(b.f.s.parent); if (!p || b.u < 0) continue;
      const u = b.u * b.u * (3 - 2 * b.u), [x, y] = this.curve(p, b.f)(1 - u), k = Math.max(0.6, b.f.len / 92) * Math.min(1, 1.6 / z), on = (1 - b.f.dim * 0.85) * Math.min(1, b.u * 9, (1 - b.u) * 9);
      flies.push(x + Math.sin(t * 7 + b.f.seed * 50) * 3 * k, y - Math.sin(b.u * Math.PI) * 14 * k + Math.cos(t * 9 + b.f.seed * 30) * 2.5 * k, 17 * k, on, ...HUE[b.f.s.kind], 0);
    }
    for (const b of this.bits) flies.push(b.x, b.y, b.r, 1 - b.u, ...b.c, 2);
    for (const r of this.rings) if (r.u >= 0) flies.push(r.x, r.y, r.r * (0.3 + 0.7 * (1 - (1 - r.u) ** 2)), (1 - r.u) * 0.8, ...r.c, 1);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.disable(gl.DEPTH_TEST);
    const use = k => { const { p, u } = pr[k]; gl.useProgram(p); if (u.uCam) gl.uniform4f(u.uCam, cam.x, cam.y, z, 0); if (u.uView) gl.uniform2f(u.uView, W, H); if (u.uTime) gl.uniform1f(u.uTime, t % 3600); };
    const many = (v, data, verts) => { if (!data.length) return; gl.bindVertexArray(v.a); gl.bindBuffer(gl.ARRAY_BUFFER, v.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, verts, data.length / v.n / 4); };
    gl.disable(gl.BLEND); use('ground'); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    use('trail'); many(this.trails, trails, 58); use('spec'); many(this.specs, specs, 4);
    use('beast'); many(this.beasts, beasts, 4); use('spec'); many(this.specs, flies, 4);
  }

  // Where text goes and what counts as a click.
  tall(f) { const h = f.len * HALF; return f.s.up ? [h * (0.92 - 0.1 * f.sorry), h * 0.86] : [h * 0.2, h * 0.76]; }
  at(f) { return [f.x, f.y]; }
  reach(f) { return this.tall(f); }
  ring(f) { return f.len * HALF * (f.s.up ? 1.0 : 0.8); }
  toScreen(x, y) { const c = this.cam; return [(x - c.x) * c.z, (y - c.y) * c.z]; }
  hit(sx, sy) {
    const c = this.cam, x = sx / c.z + c.x, y = sy / c.z + c.y; let best = null, dist = 1;
    for (const [id, f] of this.fish) { if (f.leaving) continue; const [up, down] = this.tall(f), w = Math.max(f.len * HALF * 0.75, 10 / c.z), h = Math.max((up + down) / 2, 10 / c.z), d = Math.hypot((x - f.x) / w, (y - f.y + (up - down) / 2) / h); if (d < dist) { dist = d; best = id; } }
    return best;
  }
}
