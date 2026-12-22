// Nightshift: a rain-soaked city after midnight, seen from above. Each session is a tower, each helper a smaller
// building at the end of an elevated road, and a light runs home along it for every real step. Finished ones have their lights off.
// Nothing in the city moves by itself except the rain, so any moving light is one of your agents.
import { TAU, seedOf, context, program, target, quadVS, downFS, upFS } from './gl.js';
import { models } from './nightshift-models.js';

// The camera looks down at a fixed angle with no perspective, so flat ground lines up exactly with page pixels.
const S = Math.sin(0.98), C = Math.cos(0.98);
// By tool: 0 Claude Code, 1 OpenCode, 2 spare. 3 is the rest of the city, 4 means "needs you".
const NEON = [[1, 0.23, 0.025], [0.02, 0.56, 0.78], [0.55, 0.11, 1], [0.8, 0.6, 0.4], [1, 0.64, 0.04]], AMBER = NEON[4];
const ACT = { run: 1, edit: 1, write: 1, read: 2, search: 2, web: 2, think: 3, delegate: 3 };
const BASE = { hold: 150, post: 92, keep: 62, tent: 34 };
// How far each kind reaches above, below and beside its centre on screen, at natural size.
const REACH = { hold: [84, 44, 46], post: [38, 24, 26], keep: [24, 13, 17], tent: [10, 7, 9] };
const TURN = 0.62, TC = Math.cos(TURN), TS = Math.sin(TURN); // the whole street grid sits at an angle, so every building shows two sides
const DECK = 8; // height of the elevated roads

const HEAD = `#version 300 es
precision highp float;
const float S=${S.toFixed(6)},C=${C.toFixed(6)},TC=${TC.toFixed(6)},TS=${TS.toFixed(6)};
uniform vec4 uCam; uniform vec2 uView; uniform vec2 uDep; uniform float uTime; uniform float uFlip;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+11.3;a*=.5;}return s;}
vec4 project(vec3 w){vec2 p=(vec2(w.x,w.z*S-w.y*C)-uCam.xy)*uCam.z/uView*2.-1.;return vec4(p.x,-p.y,-(w.z*C+w.y*S-uDep.x)/uDep.y,1);}
vec2 mapUv(vec2 xz){return ((vec2(xz.x,xz.y*S)-uCam.xy)*uCam.z/uView+.1)/1.2;}
`;
const LIGHT = `
uniform sampler2D uLit;
vec3 lightAt(vec3 w,vec3 n){
  vec3 c=mix(vec3(.020,.024,.040),vec3(.060,.074,.118),n.y*.5+.5)+vec3(.17,.21,.32)*max(0.,dot(n,normalize(vec3(-.80,.34,.42))));
  return c+texture(uLit,clamp(mapUv(w.xz+n.xz*7.),0.,1.)).rgb*(.55+.45*n.y)*exp(-max(0.,w.y-6.)/30.);
}`;

/* ---------- the wet ground ---------- */
const groundVS = HEAD + `out vec3 vW; void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vec2 p=q*uView/uCam.z+uCam.xy;vW=vec3(p.x,0,p.y/S);gl_Position=project(vW);}`;
const groundFS = HEAD + LIGHT + `in vec3 vW; out vec4 o; uniform sampler2D uMirror; uniform vec2 uPx; uniform float uBlock;
void main(){vec2 p=vW.xz;float clear=texture(uLit,clamp(mapUv(p),0.,1.)).a,px=1./uCam.z;
  vec2 gp=vec2(p.x*TC-p.y*TS,p.x*TS+p.y*TC),g=abs(fract(gp/uBlock+.5)-.5)*uBlock;float kerbAt=uBlock*.095,d=min(g.x,g.y);
  float road=1.-smoothstep(kerbAt-px,kerbAt+px,d),kerb=smoothstep(px*1.5+.6,0.,abs(d-kerbAt));
  float grain=noise(p*.8)*.6+noise(p*2.7)*.4,wet=smoothstep(.36,.62,fbm(p*.017+4.)+road*.10);
  vec3 a=mix(vec3(.052,.056,.068),vec3(.034,.036,.044),max(road,clear))*(.75+.5*grain);a+=kerb*.045*(1.-clear);
  vec2 across=g.x<g.y?vec2(g.x,gp.y):vec2(g.y,gp.x);
  float dash=(1.-smoothstep(.5,.5+px,across.x))*step(.55,fract(across.y/13.))*step(kerbAt*1.6,max(g.x,g.y))*(1.-clear);
  a+=dash*vec3(.085,.085,.080);
  vec2 rp=p*.14,ri=floor(rp);float h=hash(ri),life=fract(uTime*(.55+h*.4)+h*17.),rr=length(fract(rp)-.5-(vec2(hash(ri+3.),hash(ri+7.))-.5)*.4);
  float ring=smoothstep(.05,0.,abs(rr-life*.34))*(1.-life)*step(.72,hash(ri+floor(uTime*(.55+h*.4)+h*17.)*.37))*wet;
  vec3 c=a*lightAt(vW,vec3(0,1,0));
  // The mirror image of the city, smeared downwards the way wet tarmac does it.
  vec2 uv=gl_FragCoord.xy*uPx,j=(vec2(noise(p*vec2(.10,.05)),noise(p*.09+40.))-.5)*vec2(4.,3.)*uPx*uCam.z*(1.3-wet)+ring*uPx*5.;vec3 r=vec3(0);float n=0.;
  for(int i=-3;i<=3;i++){float w=1.-abs(float(i))*.22;r+=texture(uMirror,uv+j+vec2(0.,(float(i)+hash(gl_FragCoord.xy)-.5)*3.6*uCam.z*(1.5-wet*.8))*uPx).rgb*w;n+=w;}
  c+=r/n*mix(.12,.60,wet)+ring*vec3(.05,.06,.09)*.6;
  o=vec4(c,1);}`;

/* ---------- buildings ---------- */
const objVS = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aM;
layout(location=3) in vec4 iA; layout(location=4) in vec4 iB; layout(location=5) in vec4 iC;
out vec3 vW,vN,vL; out vec2 vUv; flat out vec4 vI; flat out vec4 vJ;
void main(){vec3 p=aP;float co=cos(iA.w),si=sin(iA.w);vL=vec3(aP.x,aP.y*iB.z,aP.z);p*=iA.z*vec3(1,iB.z,1);
  vW=vec3(p.x*co+p.z*si,p.y,-p.x*si+p.z*co)+vec3(iA.x,0,iA.y);vN=vec3(aN.x*co+aN.z*si,aN.y,-aN.x*si+aN.z*co);
  vUv=aM.xy;vI=vec4(aM.z,iB.xy,iC.x);vJ=vec4(iB.w,iC.y,iA.z,0);
  vec3 q=vW;q.y*=uFlip;gl_Position=project(q);}`;
const objFS = HEAD + LIGHT + `
in vec3 vW,vN,vL; in vec2 vUv; flat in vec4 vI; flat in vec4 vJ; out vec4 o; uniform vec3 uNeon[5];
void main(){vec3 n=normalize(vN);int m=int(vI.x+.5),k=int(vI.y+.5);float seed=vI.z,heat=vI.w,act=vJ.x,city=k==3?1.:0.;
  vec3 hue=uNeon[k],a=vec3(.075,.080,.100),e=vec3(0);
  if(m==3)e=hue*(.08+.62*heat*heat);
  else if(m==4)a=vec3(.10,.11,.14);
  else if(n.y>.7){a=mix(vec3(.105,.115,.145),vec3(.17,.185,.225),hash(vec2(seed*9.,.3)))*(.75+.5*noise(vL.xz*.5+seed*40.));}
  else if(m==2)a=vec3(.080,.086,.108)*(.8+.4*noise(vUv*.4));
  else{ // walls full of windows
    vec2 cell=m==0?vec2(3.3,4.4):vec2(5.2,3.4),u=vUv/cell,id=floor(u),f=fract(u),w=max(fwidth(u),.001);
    vec2 edge=m==0?vec2(.20,.24):vec2(.07,.20),q=smoothstep(edge-w,edge+w,f)*smoothstep(edge-w,edge+w,1.-f);float far=clamp(max(w.x,w.y)*1.3-.25,0.,1.);
    float pane=mix(q.x*q.y,(1.-2.*edge.x)*(1.-2.*edge.y),far),h=hash(id*.71+seed*91.+n.xz*3.),fill=mix(mix(.05,.60,heat),.13,city),bright=1.;
    if(act>.5&&act<1.5){float s=fract(vL.y*.016-uTime*.55);bright=.55+1.5*pow(s,6.);fill+=.3*pow(s,6.);} // busy: light climbs the walls
    else if(act>1.5&&act<2.5)h=hash(id*.71+seed*91.+floor(uTime*.9+h*9.)*.13); // reading: windows switch on and off
    else if(act>2.5)bright=.68+.24*sin(uTime*1.5+seed*20.); // thinking: slow breathing
    float on=mix(step(h,fill),fill,far*.8);vec3 warm=mix(vec3(1.,.62,.30),vec3(.62,.78,1.),step(.66,hash(id+seed*7.)));
    vec3 lit=mix(mix(hue,vec3(dot(hue,vec3(.4)))+.35,.16),warm,city);
    e=lit*pane*on*mix((.16+.92*heat)*bright,.24,city)*(.55+.75*hash(id*1.3+seed*5.));a=mix(vec3(.095,.102,.130),vec3(.040,.048,.070),pane);}
  a*=mix(.45,1.,smoothstep(0.,12.,vW.y))*mix(1.,.52,city);
  vec3 c=a*lightAt(vW,n)+pow(1.-max(0.,dot(n,vec3(0,S,C))),4.)*vec3(.020,.026,.050)+e;
  float dim=vJ.y;c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(.6,.7,1.)*.35,dim);
  if(uFlip<0.)c*=exp(-vW.y/70.);
  o=vec4(c,1);}`;

/* ---------- lights, glows and roads ---------- */
const lampVS = HEAD + `layout(location=0) in vec4 iA; layout(location=1) in vec4 iB; out vec2 vQ; flat out vec4 vC;
void main(){vQ=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vC=iB;gl_Position=vec4(mapUv(iA.xy+vQ*iA.w)*2.-1.,0,1);}`;
const lampFS = `#version 300 es
precision highp float; in vec2 vQ; flat in vec4 vC; out vec4 o;
void main(){float r=dot(vQ,vQ);if(r>1.)discard;if(vC.a>0.){o=vec4(0,0,0,(1.-smoothstep(.72,1.,sqrt(r)))*vC.a);return;}o=vec4(vC.rgb*(1.-r)*(1.-r)/(1.+r*7.),0);}`;
// kind 0 plaza ring, 1 shockwave, 2 searchlight, 3 glow
const spriteVS = HEAD + `layout(location=0) in vec4 iA; layout(location=1) in vec4 iB; layout(location=2) in vec4 iC; out vec2 vQ; flat out vec4 vC; flat out vec4 vK;
void main(){vQ=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vC=iB;vK=iC;vec4 q;
  if(iC.x<1.5)q=project(iA.xyz+vec3(vQ.x*iA.w,.4,vQ.y*iA.w));
  else if(iC.x<2.5){q=project(iA.xyz);q.xy+=vec2(vQ.x*iA.w,(vQ.y*.5+.5)*iC.z)*uCam.z/uView*2.;}
  else{q=project(iA.xyz);q.xy+=vQ*iA.w*uCam.z/uView*2.;q.z-=8./uDep.y;}
  gl_Position=q;}`;
const spriteFS = HEAD + `in vec2 vQ; flat in vec4 vC; flat in vec4 vK; out vec4 o;
float band(float r,float at,float w){return smoothstep(w,0.,abs(r-at));}
void main(){float ty=vK.x,r=length(vQ),aa=fwidth(r)*1.3;vec3 c=vC.rgb*vC.a;
  if(ty<.5){if(r>1.)discard;float th=atan(vQ.y,vQ.x),arc=fract((th-vK.z)/6.2832*2.);
    float g=band(r,.95,.014+aa)*.55+band(r,.95,.03+aa)*pow(arc,4.)*2.2+band(r,.84,.02+aa)*step(.5,fract(th/6.2832*36.))*.30+exp(-abs(r-.95)*16.)*.14;o=vec4(c*g,0);}
  else if(ty<1.5){if(r>1.)discard;o=vec4(c*(band(r,.92,.07)+smoothstep(.3,.92,r)*step(r,.92)*.16),0);}
  else if(ty<2.5){float y=vQ.y*.5+.5,x=abs(vQ.x)/(.25+.75*y);o=vec4(c*pow(max(0.,1.-x),2.)*pow(1.-y,1.5),0);}
  else{float f=max(0.,1.-r);o=vec4((vC.rgb*f*f+pow(f,8.)*.9)*vC.a,0);}
}`;
const roadVS = HEAD + `layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; uniform float uMap; out vec2 vQ; out vec4 vC;
void main(){vQ=aP.zw;vC=aC;gl_Position=uMap>.5?vec4(mapUv(aP.xy)*2.-1.,0,1):project(vec3(aP.x,vC.a>.5?${DECK.toFixed(1)}*uFlip:.3,aP.y));}`;
const roadFS = HEAD + `in vec2 vQ; in vec4 vC; uniform float uMap; out vec4 o;
void main(){float x=vQ.y,w=fwidth(x);
  if(uMap>.5){o=vec4(0,0,0,vC.a>.5?smoothstep(1.,.7,abs(x)):0.);return;}
  if(vC.a<.5){o=vec4(vC.rgb*exp(-x*x*30.)*vC.a*2.,0);return;}
  if(abs(x)>.8){o=vec4(0,0,0,smoothstep(1.,.8,abs(x))*.55);return;} // the shadow it throws on the street
  float g=length(vC.rgb)+.001;vec3 hue=vC.rgb,c=vec3(.0075,.0085,.012)+hue*.012;
  c+=hue*smoothstep(.06+w,0.,abs(abs(x)-.72))*.34;
  o=vec4(c*(uFlip<0.?.55:1.),.97);}`;

/* ---------- post ---------- */
const finalFS = HEAD + `in vec2 vUv; out vec4 o; uniform sampler2D uTex,uBloom;
void main(){vec2 s=vec2(vUv.x,1.-vUv.y)*uView;vec3 b=texture(uBloom,vUv).rgb,c=texture(uTex,vUv).rgb+b*.24;
  vec2 w=s/uCam.z+uCam.xy;float mist=fbm(w*.0034+vec2(uTime*.010,uTime*.004));c+=vec3(.011,.012,.026)*smoothstep(.35,.8,mist);
  for(int i=0;i<3;i++){float f=float(i);vec2 p=s+uCam.xy*uCam.z*(.2+f*.2);p.x+=p.y*.10;vec2 q=p/vec2(11.+f*8.,170.+f*60.);float col=floor(q.x);q.y-=uTime*(3.6+f*.8)+hash(vec2(col,f))*9.;
    float drop=step(.80,hash(vec2(col,floor(q.y))+f*3.)),y=fract(q.y);c+=drop*smoothstep(.10,.0,abs(fract(q.x)-.5))*smoothstep(.72,.98,y)*step(y,.985)*(vec3(.020,.024,.036)+b*.35);}
  vec2 v=vUv-.5;c*=1.-dot(v,v)*.8;c*=1.15;
  c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));
  o=vec4(c+(hash(s+fract(uTime))-.5)*.014,1);}`;

const ease = (dt, r) => 1 - Math.exp(-dt * r);
const kindOf = s => s.up ? (s.parent ? 'post' : 'hold') : s.parent ? 'tent' : 'keep';

export class Nightshift {
  constructor(canvas) {
    const gl = this.gl = context(canvas);
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('This graphics card cannot draw Nightshift');
    gl.getExtension('OES_texture_float_linear');
    Object.assign(this, { canvas, time: 20, cam: { x: 0, y: 0, z: 1 }, fish: new Map(), bolts: [], waves: [], k: 1, unit: 1, city: {}, street: [], flat: S, fps: 30 });
    const P = (v, f) => program(gl, v, f);
    this.pr = { ground: P(groundVS, groundFS), obj: P(objVS, objFS), lamp: P(lampVS, lampFS), sprite: P(spriteVS, spriteFS), road: P(roadVS, roadFS), down: P(quadVS, downFS), up: P(quadVS, upFS), final: P(quadVS, finalFS) };
    const attr = (i, n, stride, off, div) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(i, div); };
    const buf = data => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; };
    const vao = fn => { const a = gl.createVertexArray(); gl.bindVertexArray(a); const b = fn(); gl.bindVertexArray(null); return { a, b }; };
    this.mesh = {};
    for (const [k, v] of Object.entries(models)) this.mesh[k] = { n: v.length / 10, ...vao(() => { buf(v); attr(0, 3, 10, 0, 0); attr(1, 3, 10, 3, 0); attr(2, 4, 10, 6, 0); const b = buf(); attr(3, 4, 12, 0, 1); attr(4, 4, 12, 4, 1); attr(5, 4, 12, 8, 1); return b; }) };
    this.lampV = vao(() => { const b = buf(); attr(0, 4, 8, 0, 1); attr(1, 4, 8, 4, 1); return b; });
    this.spriteV = vao(() => { const b = buf(); attr(0, 4, 12, 0, 1); attr(1, 4, 12, 4, 1); attr(2, 4, 12, 8, 1); return b; });
    this.roadV = vao(() => { const b = buf(); attr(0, 4, 8, 0, 0); attr(1, 4, 8, 4, 0); return b; });
    this.empty = gl.createVertexArray();
  }

  resize(W, H, dpr) {
    const gl = this.gl, w = Math.round(W * dpr), h = Math.round(H * dpr), make = (...a) => target(gl, ...a);
    const depth = (f, w, h, n) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); return (n ? [[gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]] : [[gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]).map(([fmt, at]) => { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, b); return b; }); };
    Object.assign(this, { W, H, dpr }); this.canvas.width = w; this.canvas.height = h;
    this.lit = make(this.lit, W * 0.42, H * 0.42); this.scene = make(this.scene, w, h);
    this.bloom = [2, 4, 8, 16, 32].map((d, i) => make(this.bloom?.[i], w / d, h / d));
    this.spare?.forEach(r => gl.deleteRenderbuffer(r)); if (this.ms) gl.deleteFramebuffer(this.ms);
    this.mirror = make(this.mirror, w / 2, h / 2); this.ms = gl.createFramebuffer();
    this.spare = [...depth(this.mirror.f, this.mirror.w, this.mirror.h, 0), ...depth(this.ms, w, h, Math.min(4, gl.getParameter(gl.MAX_SAMPLES)))];
    this.built = '';
  }

  // list: [{ id, parent, kind, up, wait, act, x, y, length, dim, hot, fresh }]
  set(list) {
    const seen = new Set();
    for (const s of list) {
      seen.add(s.id); const type = kindOf(s);
      let f = this.fish.get(s.id);
      if (!f) this.fish.set(s.id, f = { id: s.id, seed: seedOf(s.id), x: s.x, y: s.y, alpha: 0, grow: 0, heat: 0, dim: 0, type, flash: 0 });
      // Waking up or finishing swaps the building: the new one rises out of the ground.
      if (f.type !== type) { f.type = type; f.grow = 0.05; }
      f.s = s; f.leaving = false; f.size = s.length / BASE[type]; f.len ??= s.length;
    }
    for (const [id, f] of this.fish) if (!seen.has(id)) f.leaving = true;
    const up = list.filter(s => s.up); this.k = Math.max(0.42, Math.min(1.1, up.length ? up.reduce((t, s) => t + s.length / BASE[kindOf(s)], 0) / up.length : 0.8));
    // City blocks come in three sizes only, so small changes never rebuild the streets.
    if (Math.abs(this.k - this.unit) > 0.17) this.unit = this.k > 0.8 ? 1 : this.k > 0.58 ? 0.75 : 0.55;
    this.done = new Map(); for (const s of list) if (!s.up && s.parent) this.done.set(s.parent, (this.done.get(s.parent) || 0) + 1);
    const sig = list.map(s => `${s.id}${s.x | 0},${s.y | 0},${s.length | 0}${s.up}`).join();
    if (sig !== this.sig) { this.sig = sig; this.built = ''; }
    if (!this.started && list.length) { this.started = true; for (let i = 0; i < 40; i++) this.step(0.05); }
  }

  curve(p, f) {
    const bow = (f.seed - 0.5) * 0.24, mx = (p.x + f.x) / 2 - (f.y - p.y) * bow, my = (p.y + f.y) / 2 + (f.x - p.x) * bow;
    return u => { const v = 1 - u; return [v * v * p.x + 2 * v * u * mx + u * u * f.x, (v * v * p.y + 2 * v * u * my + u * u * f.y) / S]; };
  }

  // One road from a session to its helper. Kept until either end moves or its look changes.
  road(p, f) {
    const s = f.s, faint = !s.up && !s.hot && !p.s.hot && (this.done?.get(s.parent) || 0) > 10; if (faint) return null; // big groups stay quiet until picked
    const g = Math.round(f.alpha * (1 - f.dim * 0.85) * 50) / 50, k = this.k, tone = s.wait ? 4 : s.kind;
    const key = `${f.x.toFixed(1)},${f.y.toFixed(1)},${p.x.toFixed(1)},${p.y.toFixed(1)},${g},${s.up},${s.hot || p.s.hot},${tone},${k.toFixed(2)}`;
    if (f.road?.key === key) return f.road;
    const c = this.curve(p, f), n = s.up ? 24 : 9, w = (s.up ? 9.5 : 4) * Math.max(0.6, k), col = NEON[tone].map(v => v * g), a = s.up ? 1 : s.hot ? 0.4 : 0.13, v = [], lamps = [];
    let len = 0, last = c(0), prev = null;
    for (let i = 0; i <= n; i++) {
      const q = c(i / n), e = c(Math.min(1, i / n + 0.02)), d = c(Math.max(0, i / n - 0.02)), tx = e[0] - d[0], tz = e[1] - d[1], m = Math.hypot(tx, tz) || 1, nx = -tz / m * w, nz = tx / m * w;
      len += Math.hypot(q[0] - last[0], q[1] - last[1]); last = q;
      const L = [q[0] - nx, q[1] - nz, len / k, -1, ...col, a], R = [q[0] + nx, q[1] + nz, len / k, 1, ...col, a];
      if (prev) v.push(...prev[0], ...prev[1], ...R, ...prev[0], ...R, ...L); prev = [L, R];
      if (s.up && i > 1 && i < n - 1 && i % 3 === 0) lamps.push(q[0], q[1], 0, 52 * k, col[0] * 0.5, col[1] * 0.5, col[2] * 0.5, 0);
    }
    return f.road = { key, verts: new Float32Array(v), lamps };
  }

  // Called for every real step an agent takes: a fast car races home, or the tower itself sends out a wave.
  pulse(id, delay = 0) { const f = this.fish.get(id); if (!f) return; f.flash = 0.7; if (this.fish.get(f.s.parent)) this.bolts.push({ f, u: -delay }); else this.wave(f, NEON[f.s.kind], 105 * f.size, delay); }
  wave(f, color, r, delay = 0) { this.waves.push({ x: f.x, z: f.y / S, color, r, u: -delay }); if (this.waves.length > 60) this.waves.shift(); }
  ripple(x, y, power = 1) { this.waves.push({ x, z: y / S, color: [0.4, 0.55, 0.9], r: 42 * power, u: 0 }); }

  step(dt) {
    this.time += dt;
    for (const [id, f] of this.fish) {
      const s = f.s;
      f.alpha += ((f.leaving ? 0 : 1) - f.alpha) * ease(dt, 3); f.grow += ((f.leaving ? 0 : 1) - f.grow) * ease(dt, 2.6);
      if (f.leaving && f.grow < 0.03) { this.fish.delete(id); continue; }
      f.x += (s.x - f.x) * ease(dt, 4); f.y += (s.y - f.y) * ease(dt, 4); f.len += (s.length - f.len) * ease(dt, 4); f.size = f.len / BASE[f.type];
      f.heat += ((s.up ? 1 : s.hot ? 0.7 : s.fresh ? 0.42 : 0.30) - f.heat) * ease(dt, 2); f.dim += ((s.dim ? 1 : 0) - f.dim) * ease(dt, 5); f.flash *= Math.exp(-dt * 2.2);
    }
    for (const b of this.bolts) { const was = b.u; b.u += dt / 1.8; if (was < 1 && b.u >= 1) { const p = this.fish.get(b.f.s.parent); if (p) { p.flash = 0.35; } } }
    this.bolts = this.bolts.filter(b => b.u < 1); for (const w of this.waves) w.u += dt / 1.3; this.waves = this.waves.filter(w => w.u < 1);
  }

  // The rest of the city: low, dark blocks along a street grid, wherever no agent is. The same spot always gets the same building.
  build() {
    const { cam, W, H } = this, cell = 42 * this.unit, N = 5, w = W / cam.z, h = H / cam.z / S, vx = cam.x, vz = cam.y / S, b0 = this.built;
    if (b0 && b0[0] <= vx - 50 && b0[1] >= vx + w + 50 && b0[2] <= vz - 50 && b0[3] >= vz + h + 90 && b0[1] - b0[0] < w * 3 + 500) return;
    const [X0, X1, Z0, Z1] = this.built = [vx - w * 0.2 - 60, vx + w * 1.2 + 60, vz - h * 0.2 - 60, vz + h * 1.2 + 100];
    const B = 130, bins = new Map(), block = (x, z, r) => { for (let i = Math.floor((x - r) / B); i <= Math.floor((x + r) / B); i++) for (let j = Math.floor((z - r) / B); j <= Math.floor((z + r) / B); j++) { const b = i + ',' + j; bins.has(b) ? bins.get(b).push(x, z, r * r) : bins.set(b, [x, z, r * r]); } };
    for (const f of this.fish.values()) {
      const s = f.s, t = kindOf(s), n = s.length / BASE[t]; block(s.x, s.y / S + 7 * n, { hold: 92, post: 52, keep: 38, tent: 15 }[t] * n + 21 * this.unit);
      const p = this.fish.get(s.parent); if (p && s.up) { const c = this.curve({ x: p.s.x, y: p.s.y }, { x: s.x, y: s.y, seed: f.seed }); for (let i = 1; i < 18; i++) block(...c(i / 18), 13 * this.k + 23 * this.unit); }
    }
    const rnd = (i, j, n) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(n, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const free = (x, z) => { const near = bins.get(Math.floor(x / B) + ',' + Math.floor(z / B)); if (near) for (let q = 0; q < near.length; q += 3) if ((near[q] - x) ** 2 + (near[q + 1] - z) ** 2 < near[q + 2]) return false; return true; };
    const out = this.city = { fill0: [], fill1: [], fill2: [], fill3: [], fill4: [] }, street = this.street = [], mod = n => ((n % N) + N) % N;
    const gx = [X0 * TC - Z1 * TS, X1 * TC - Z0 * TS], gz = [X0 * TS + Z0 * TC, X1 * TS + Z1 * TC].map(v => Math.round(v / cell));
    for (let j = gz[0]; j <= gz[1]; j++) for (let i = Math.round(gx[0] / cell); i <= gx[1] / cell; i++) {
      const u = i * cell, v = j * cell, x = u * TC + v * TS, z = v * TC - u * TS, sx = !mod(i), sz = !mod(j);
      if (x < X0 || x > X1 || z < Z0 || z > Z1) continue;
      if (sx || sz) { if (sx && (mod(j) === 1 || mod(j) === 4) && free(x, z)) street.push(x, z, 0, 62 * this.unit, 0.34, 0.20, 0.09, 0); continue; }
      if (rnd(i, j, 1) < 0.10 || !free(x, z)) continue;
      out['fill' + (rnd(i, j, 2) * 5 | 0)].push(x, z, this.unit * (1.08 + rnd(i, j, 3) * 0.12), TURN + (rnd(i, j, 4) * 4 | 0) * TAU / 4, 3, rnd(i, j, 5), 0.5 + rnd(i, j, 6) ** 2 * 1.3, 0, 0.2, 0, 0, 0);
    }
    for (const k in out) { this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.mesh[k].b); this.gl.bufferData(this.gl.ARRAY_BUFFER, new Float32Array(out[k]), this.gl.STATIC_DRAW); }
  }

  draw() {
    const { gl, pr, W, H, cam } = this, t = this.time, z = cam.z;
    this.build();
    const inst = {}, lamps = [...this.street], sprites = [], roads = [], soft = Math.min(1, 1.5 / z);
    const lamp = (x, zz, r, c, i) => lamps.push(x, zz, 0, r, c[0] * i, c[1] * i, c[2] * i, 0);
    const sprite = (x, y, zz, size, c, a, type, spin = 0) => sprites.push(x, y, zz, size, c[0], c[1], c[2], a, type, 0, spin, 0);
    const vx0 = cam.x - 150, vx1 = cam.x + W / z + 150, vy0 = cam.y - 130, vy1 = cam.y + H / z + 200;

    let count = 0, changed = false;
    for (const f of this.fish.values()) {
      const s = f.s, p = this.fish.get(s.parent), r = p && this.road(p, f);
      if (r !== f.drawn) { f.drawn = r; changed = true; } if (r) { roads.push(r.verts); count += r.verts.length; for (const l of r.lamps) lamps.push(l); }
      if (f.x < vx0 || f.x > vx1 || f.y < vy0 || f.y > vy1) continue;
      const k = f.size, x = f.x, gz = f.y / S, tone = s.wait ? 4 : s.kind, hue = NEON[tone], on = (1 - f.dim * 0.85) * f.grow, act = s.wait ? 3 : ACT[s.act] || 2;
      (inst[f.type + s.kind] ??= []).push(x, gz, k, TURN, tone, f.seed, f.grow, s.up ? act : 0, Math.min(1.3, f.heat + f.flash * 0.3), f.dim, 0, 0);
      const hold = f.type === 'hold';
      lamps.push(x, gz + 2 * k, 0, REACH[f.type][2] * (s.up ? 1.55 : 1.2) * k, 0, 0, 0, 0.95);
      if (s.up) {
        const R = (hold ? 62 : 34) * k;
        lamp(x, gz + 6 * k, R * 2.3, hue, (0.6 + f.flash * 0.3 * soft) * on);
        sprite(x, 0, gz, R, hue, on * (s.wait ? 1.0 : 0.42), 0, t * (act === 3 ? 0.5 : 1.6) + f.seed * TAU);
        if (s.wait) { sprite(x, 70 * k, gz, 62 * k, AMBER, 0.6 * on, 2, 250 * k); lamp(x, gz, 190 * k, AMBER, (0.9 + 0.3 * Math.sin(t * 3.4)) * on); const u = (t / 1.7 + f.seed) % 1; sprite(x, 0, gz, R * (1 + 0.9 * u), AMBER, (1 - u) * on, 1); }
      } else if (f.heat > 0.25) lamp(x, gz + 8 * k, (f.type === 'keep' ? 60 : 34) * k, hue, f.heat * 0.7 * on);
    }
    for (const b of this.bolts) {
      const p = this.fish.get(b.f.s.parent); if (!p || b.u < 0) continue;
      const c = this.curve(p, b.f), hue = NEON[b.f.s.kind], on = 1 - b.f.dim * 0.85, e = u => u * u * (3 - 2 * u), q = c(1 - e(b.u));
      lamp(q[0], q[1], 60 * this.k, hue, 1.0 * on * soft);
      for (let j = 0; j < 10; j++) { const u = b.u - j * 0.009; if (u > 0) { const [x, zz] = c(1 - e(u)); sprite(x, DECK + 2, zz, (9 - j * 0.6) * this.k * soft, hue, (1 - j / 10) * 1.3 * on, 3); } }
    }
    for (const w of this.waves) if (w.u >= 0) { const e = 1 - (1 - w.u) ** 2; sprite(w.x, 0, w.z, w.r * (0.3 + 0.7 * e), w.color, (1 - w.u) ** 1.5 * 0.35, 1); }

    /* ---- draw ---- */
    const dep = [((cam.y + H / 2 / z) / S) * C, H / z / S * C * 0.6 + 420];
    const use = (k, flip = 1) => { const { p, u } = pr[k]; gl.useProgram(p); if (u.uCam) gl.uniform4f(u.uCam, cam.x, cam.y, z, 0); if (u.uView) gl.uniform2f(u.uView, W, H); if (u.uDep) gl.uniform2f(u.uDep, ...dep); if (u.uTime) gl.uniform1f(u.uTime, t % 3600); if (u.uFlip) gl.uniform1f(u.uFlip, flip); if (u.uLit) gl.uniform1i(u.uLit, 0); if (u.uNeon) gl.uniform3fv(u.uNeon, NEON.flat()); return u; };
    const bind = (i, tex) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex); };
    const full = (dst, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, dst); gl.viewport(0, 0, w, h); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    const load = (v, arr) => { gl.bindVertexArray(v.a); gl.bindBuffer(gl.ARRAY_BUFFER, v.b); gl.bufferData(gl.ARRAY_BUFFER, arr instanceof Float32Array ? arr : new Float32Array(arr), gl.DYNAMIC_DRAW); };
    const drive = () => { gl.bindVertexArray(this.roadV.a); gl.drawArrays(gl.TRIANGLES, 0, count / 8); };
    for (let i = 0; i < 3; i++) bind(i, null);

    // What every light puts on the ground
    gl.disable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearColor(0, 0, 0, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.lit.f); gl.viewport(0, 0, this.lit.w, this.lit.h); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    use('lamp'); load(this.lampV, lamps); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lamps.length / 8);
    let u = use('road'); gl.uniform1f(u.uMap, 1);
    if (changed || count !== this.roadCount) { const all = new Float32Array(count); let o = 0; for (const r of roads) { all.set(r, o); o += r.length; } this.roadCount = count; load(this.roadV, all); }
    drive(); gl.disable(gl.BLEND);

    for (const k in inst) { gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh[k].b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(inst[k]), gl.DYNAMIC_DRAW); }
    const solids = () => { for (const [k, a] of [...Object.entries(inst), ...Object.entries(this.city)]) if (a.length) { gl.bindVertexArray(this.mesh[k].a); gl.drawArraysInstanced(gl.TRIANGLES, 0, this.mesh[k].n, a.length / 12); } };
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); bind(0, this.lit.t[0]);
    const layer = flip => { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.BLEND); gl.depthMask(false); const v = use('road', flip); gl.uniform1f(v.uMap, 0); drive(); };

    // The upside-down city that shows in the puddles
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mirror.f); gl.viewport(0, 0, this.mirror.w, this.mirror.h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    use('obj', -1); solids(); layer(-1); gl.depthMask(true); gl.disable(gl.BLEND);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.viewport(0, 0, this.scene.w, this.scene.h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    bind(1, this.mirror.t[0]); u = use('ground'); gl.uniform1i(u.uMirror, 1); gl.uniform2f(u.uPx, 1 / this.scene.w, 1 / this.scene.h); gl.uniform1f(u.uBlock, 42 * this.unit * 5); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    use('obj'); solids(); layer(1);
    use('sprite'); load(this.spriteV, sprites); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, sprites.length / 12);
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.scene.f); gl.blitFramebuffer(0, 0, this.scene.w, this.scene.h, 0, 0, this.scene.w, this.scene.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);

    let from = this.scene; u = use('down'); bind(1, null);
    this.bloom.forEach((b, i) => { bind(0, from.t[0]); gl.uniform1i(u.uTex, 0); gl.uniform2f(u.uPx, 1 / from.w, 1 / from.h); gl.uniform1f(u.uCut, i ? 0 : 0.7); full(b.f, b.w, b.h); from = b; });
    u = use('up'); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.bloom.length - 1; i > 0; i--) { const a = this.bloom[i], b = this.bloom[i - 1]; bind(0, a.t[0]); gl.uniform1i(u.uTex, 0); gl.uniform2f(u.uPx, 1 / a.w, 1 / a.h); full(b.f, b.w, b.h); }
    gl.disable(gl.BLEND); u = use('final'); bind(0, this.scene.t[0]); bind(1, this.bloom[0].t[0]); gl.uniform1i(u.uTex, 0); gl.uniform1i(u.uBloom, 1); full(null, this.scene.w, this.scene.h);
  }

  toScreen(x, y) { const c = this.cam; return [(x - c.x) * c.z, (y - c.y) * c.z]; }
  at(f) { return [f.x, f.y]; }
  reach(f) { const r = REACH[f.type]; return [r[0] * f.size, r[1] * f.size]; }
  ring(f) { return REACH[f.type][2] * f.size * 1.5; }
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
