// The pond is drawn on the GPU: a stone floor, fish and their shadows, then moving water over the top.
const HEAD = `#version 300 es
precision highp float;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 hash2(vec2 p){return vec2(hash(p),hash(p+17.7));}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*noise(p);p=p*2.03+11.3;a*=.5;}return s;}
`;
// World pixels -> clip space through the camera.
const CAM = `uniform vec2 uView; uniform vec3 uCam;
vec4 toClip(vec2 w){vec2 s=(w-uCam.xy)*uCam.z/uView*2.-1.;return vec4(s.x,-s.y,0,1);}
`;

export const quadVS = `#version 300 es
out vec2 vUv; void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1);vUv=p;gl_Position=vec4(p*2.-1.,0,1);}`;

// River stones in two sizes, silted over. Painted again only when the view moves.
export const floorFS = HEAD + `
in vec2 vUv; out vec4 o; uniform vec2 uView; uniform vec3 uCam;
vec4 stones(vec2 p){ // rgb-ish: shade, tone, gap
  vec2 i=floor(p),f=fract(p);float d1=9.,d2=9.;vec2 id=vec2(0),at=vec2(0);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=g+.15+.7*hash2(i+g)-f;
    float a=hash(i+g+3.)*3.14;mat2 r=mat2(cos(a),-sin(a),sin(a),cos(a));vec2 q=r*c*vec2(1.,1.35);float d=dot(q,q);
    if(d<d1){d2=d1;d1=d;id=i+g;at=c;}else if(d<d2)d2=d;}
  float edge=sqrt(d2)-sqrt(d1);
  float dome=smoothstep(0.,.42,edge);
  float lit=dot(normalize(vec3(at*1.5,.8)),normalize(vec3(.5,.62,.75)));
  return vec4(dome,lit,hash(id+7.),edge);
}
void main(){
  vec2 p=vec2(vUv.x,1.-vUv.y)*uView/uCam.z+uCam.xy;
  vec2 w=p+(vec2(fbm(p*.012),fbm(p*.012+40.))-.5)*46.;
  vec4 a=stones(w/58.),b=stones(w/21.+9.);
  float big=step(.44,a.z)*smoothstep(.06,.16,a.w);
  vec4 s=mix(b,a,big);
  vec3 tone=mix(vec3(.27,.29,.25),vec3(.47,.43,.35),s.z);
  tone=mix(tone,vec3(.25,.30,.29),step(.78,hash(vec2(s.z,2.))));
  tone*=.8+.35*fbm(p*.16+s.z*30.);
  vec3 c=tone*(.32+.8*max(s.y,0.))*mix(.3,1.,s.x);
  float silt=smoothstep(.42,.72,fbm(p*.0062+3.));
  vec3 mud=vec3(.17,.19,.13)*(.75+.5*fbm(p*.07));
  c=mix(c,mud,silt*.72);
  c=mix(c,vec3(.09,.17,.10),smoothstep(.55,.85,fbm(p*.018+70.))*.55);
  // Sunk under a few feet of dark water: flatter, greener, patchy light.
  float murk=smoothstep(.25,.8,fbm(p*.0031+12.));
  c=mix(vec3(dot(c,vec3(.3,.55,.15))),c,.72);
  c=mix(c,vec3(.035,.085,.070),.34+.36*murk)*.66;
  o=vec4(c,1);
}`;

export const copyVS = `#version 300 es
out vec2 vUv; void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1);vUv=p;gl_Position=vec4(p*2.-1.,0,1);}`;
export const copyFS = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTex;
void main(){o=vec4(texture(uTex,vUv).rgb,1);}`;

// Each fish is one bendy ribbon. u runs nose to tail, v across; the shape is cut out in the pixel shader.
export const fishVS = `#version 300 es
${CAM}
layout(location=0) in vec2 aPos; layout(location=1) in vec2 aUv; layout(location=2) in vec2 aTan;
layout(location=3) in vec4 aA; layout(location=4) in vec2 aB;
uniform float uShadow; out vec2 vUv; out vec2 vTan; out vec4 vA; out vec2 vB;
void main(){vUv=aUv;vTan=aTan;vA=aA;vB=aB;gl_Position=toClip(aPos+uShadow*(1.-aA.z)*vec2(20.,30.)*aB.y);}`;
export const fishFS = HEAD + `
in vec2 vUv; in vec2 vTan; in vec4 vA; in vec2 vB; out vec4 o; uniform float uShadow;
float fin(vec2 q,float ang,float len,float wide,float aa,out float rays){
  vec2 d=vec2(cos(ang),sin(ang));float t=dot(q,d)/len,c=q.x*d.y-q.y*d.x;
  float w=wide*2.*sqrt(max(t,0.))*sqrt(max(1.-t,0.));
  rays=.62+.38*sin(atan(c,t*len+.03)*30.);
  return smoothstep(aa,-aa,abs(c)-w)*step(0.,t)*step(t,1.);
}
void main(){
  float x=vUv.x,y=vUv.y*.26,ay=abs(y),aa=uShadow>0.?max(fwidth(y)*4.,.022):max(fwidth(y),.0012)*1.1;
  int kind=int(vA.x+.5);float seed=vA.y*97.,depth=vA.z;
  float s=x/.8;
  float hw=.086*(s<.34?pow(max(0.,1.-pow(1.-s/.34,2.)),.58):mix(1.,.16,smoothstep(.34,1.04,s)));
  float body=smoothstep(aa,-aa,ay-hw)*step(x,.82);
  float r1,r2;
  float pec=fin(vec2(x-.225,ay-.062),.78+vB.x*.28,.165,.044,aa,r1);
  float pel=fin(vec2(x-.47,ay-.052),.55+vB.x*.12,.085,.02,aa,r2);
  float q=clamp((x-.735)/.265,0.,1.),tw=.013+.088*pow(q,1.25);
  float end=.875+.125*min(1.,ay/.075);
  float tail=smoothstep(aa,-aa,ay-tw)*smoothstep(aa*1.5,-aa*1.5,x-end)*step(.735,x);
  float tr=.6+.4*sin(y/max(tw,.01)*17.);
  float fins=max(max(pec*(.5+.4*r1),pel*(.45+.35*r2)),tail*(.5+.4*tr)*(1.-q*.35));
  float shape=max(body,fins*.62);
  if(uShadow>0.){o=vec4(0,0,0,max(body,fins*.5)*.46*vA.w*(1.-depth*.6));return;}
  if(shape<.004)discard;

  // Markings: patches of warped noise, one palette per tool, a different layout per fish.
  vec2 m=vec2(x*5.2,y*11.)+seed;m+=(vec2(noise(m*1.6+5.),noise(m*1.6+31.))-.5)*1.1;
  float n1=noise(m*.95),n2=noise(m*1.25+51.),mix1=hash(vec2(seed,1.)),mix2=hash(vec2(seed,2.));
  vec3 base,fc;
  if(kind==0){
    vec3 orange=mix(vec3(.96,.33,.07),vec3(1.,.52,.12),mix1);
    base=mix(orange,vec3(.97,.90,.80),smoothstep(.53,.60,n1+(mix2-.5)*.28));
    base=mix(base,vec3(.72,.12,.04),smoothstep(.66,.72,n2)*.75);
    fc=mix(orange,vec3(1.,.85,.68),.55);
  }else if(kind==1){
    vec3 pearl=mix(vec3(.90,.92,.90),vec3(.96,.91,.78),mix1);
    base=mix(pearl,vec3(.035,.045,.06),smoothstep(.52,.58,n1+(mix2-.5)*.22));
    fc=mix(pearl,vec3(.5,.55,.58),.25);
  }else{
    vec3 violet=mix(vec3(.46,.34,.98),vec3(.32,.46,1.),mix1);
    base=mix(violet,vec3(.80,.76,1.),smoothstep(.56,.66,n1+(mix2-.5)*.2));
    base=mix(base,vec3(.07,.05,.24),smoothstep(.62,.70,n2)*.8);
    fc=mix(violet,vec3(.8,.78,1.),.45);
  }
  // Rounded, wet body lit from the upper left.
  float n=clamp(y/max(hw,.001),-1.,1.),nz=sqrt(max(0.,1.-n*n));
  vec2 side=vec2(-vTan.y,vTan.x);vec3 N=normalize(vec3(side*n,nz+.18));
  float light=.34+.78*max(0.,dot(N,normalize(vec3(-.45,-.6,.95))));
  vec2 g=vec2(x*62.,y*74.);g.x+=.5*mod(floor(g.y),2.);vec2 gf=fract(g)-vec2(.5,.5);
  float scale=smoothstep(.2,.56,length(gf*vec2(1.,.9)-vec2(.18,0)))*smoothstep(.2,.3,x)*smoothstep(.8,.66,x);
  vec3 c=base*(1.-scale*.24)*light;
  float spec=pow(max(0.,dot(N,normalize(vec3(-.3,-.42,1.)))),26.);
  c+=spec*vec3(.36,.40,.40)*(.7+.6*scale);
  c*=1.-.35*smoothstep(.016,.0,abs(ay-.045))*smoothstep(.03,.0,abs(x-.205)); // gill line
  float dors=smoothstep(.0085,.003,ay)*smoothstep(.27,.33,x)*smoothstep(.62,.52,x);
  c=mix(c,fc*.55,dors*.75);
  float eye=smoothstep(.0118,.0085,length(vec2(x-.078,(ay-.0455)*1.05)));
  c=mix(c,vec3(.01),eye);
  vec3 fcol=fc*(.62+.4*tr);
  vec3 col=mix(fcol,c,body);float al=max(body,fins*.62);
  // Deeper fish sink into the colour of the water.
  col=mix(col,vec3(.022,.068,.062),depth*(kind==2?.72:.93));
  al*=vA.w*(1.-depth*.22);
  o=vec4(col*al,al);
}`;

export const glowVS = `#version 300 es
${CAM} layout(location=0) in vec3 aP; layout(location=1) in vec4 aC; uniform float uDpr; out vec4 vC;
void main(){vC=aC;gl_Position=toClip(aP.xy);gl_PointSize=aP.z*uCam.z*uDpr;}`;
export const glowFS = `#version 300 es
precision highp float; in vec4 vC; out vec4 o;
void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-d),2.2)*vC.a;o=vec4(vC.rgb*a,0);}`;

// Lily pads: a disc with a notch and veins. uShadow draws the shade each one casts on the floor.
export const padVS = `#version 300 es
${CAM} layout(location=0) in vec4 aP; layout(location=1) in vec2 aS; uniform float uShadow; out vec2 vP; out float vSeed;
void main(){vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vP=k*1.12;vSeed=aS.x;float c=cos(aP.w),s=sin(aP.w);
gl_Position=toClip(aP.xy+uShadow*vec2(26.,40.)+mat2(c,s,-s,c)*k*1.12*aP.z);}`;
export const padFS = HEAD + `
in vec2 vP; in float vSeed; out vec4 o; uniform float uShadow;
void main(){
  float r=length(vP),a=atan(vP.y,vP.x);
  float rim=1.-.035*noise(vec2(a*3.+vSeed*20.,vSeed*9.))-.02*sin(a*7.+vSeed*30.);
  float soft=uShadow>0.?.14:fwidth(r)*1.3;
  float notch=smoothstep(-soft,soft,abs(a)-.05-.17*smoothstep(.1,1.,r));
  float m=smoothstep(soft,-soft,r-rim)*mix(1.,notch,smoothstep(.02,.1,r));
  if(uShadow>0.){o=vec4(0,0,0,m*.55);return;}
  if(m<.01)discard;
  float vein=pow(abs(cos(a*8.5+noise(vP*3.+vSeed*50.)*.5)),42.)*smoothstep(1.,.25,r)*smoothstep(.0,.12,r);
  vec3 c=mix(vec3(.055,.16,.075),vec3(.13,.25,.09),fbm(vP*2.2+vSeed*40.));
  c*=.72+.42*noise(vP*15.+vSeed*8.)*.6+.2*(1.-r);
  c+=vein*vec3(.09,.13,.05);
  c=mix(c,vec3(.23,.17,.08),smoothstep(.72,.9,fbm(vP*3.1+vSeed*90.))*.7);
  c+=smoothstep(.07,.0,abs(r-rim+.035))*vec3(.06,.08,.035);
  c+=pow(max(0.,1.-length(vP-vec2(-.32,-.36))*1.25),2.)*vec3(.07,.10,.085);
  o=vec4(c*m,m);
}`;

// The surface: bends what is below it, adds light patterns, glints and ripple rings.
export const waterFS = HEAD + `
in vec2 vUv; out vec4 o;
uniform sampler2D uScene; uniform vec2 uView; uniform vec3 uCam; uniform float uTime; uniform vec4 uRip[20];
float waves(vec2 p){return noise(p*.011+vec2(uTime*.10,uTime*.07))*1.+noise(p*.027-vec2(uTime*.16,-uTime*.12))*.42+noise(p*.066+vec2(-uTime*.3,uTime*.22))*.11;}
float caustic(vec2 p){
  vec2 q=mod(p*.0105,6.2832)-250.,i=q;float c=1.;
  for(int n=0;n<4;n++){float t=uTime*.32*(1.-3.5/float(n+1));
    i=q+vec2(cos(t-i.x)+sin(t+i.y),sin(t-i.y)+cos(t+i.x));
    c+=1./length(vec2(q.x/(sin(i.x+t)/.005),q.y/(cos(i.y+t)/.005)));}
  c/=4.;c=1.17-pow(c,1.4);return pow(abs(c),8.);
}
void main(){
  vec2 scr=vec2(vUv.x,1.-vUv.y)*uView,p=scr/uCam.z+uCam.xy;
  float e=3.,h=waves(p);vec2 g=vec2(waves(p+vec2(e,0))-h,waves(p+vec2(0,e))-h)/e;
  vec2 rg=vec2(0);
  for(int k=0;k<20;k++){vec4 r=uRip[k];float age=uTime-r.z;if(r.w<=0.||age>5.)continue;
    vec2 d=p-r.xy;float L=length(d)+.001,front=age*62.,x=L-front;
    float w=sin(x*.24)*exp(-x*x*.0021)*r.w*exp(-age*.95)*smoothstep(0.,14.,L);rg+=d/L*w;}
  vec2 bend=g*330.+rg*7.;
  vec2 uv=(scr+bend*uCam.z)/uView;uv.y=1.-uv.y;
  vec3 c=texture(uScene,clamp(uv,.001,.999)).rgb;
  float ca=caustic(p+bend*2.);
  c+=min(ca,1.6)*(c*1.3*(1.-.75*min(1.,dot(c,vec3(.45))))+vec3(.010,.026,.021));
  // Pond tint, and light falling in from the upper left.
  float pool=1.-smoothstep(.1,1.15,length((scr/uView-vec2(.44,.42))*vec2(1.,.9))*1.25);
  c=mix(vec3(.010,.030,.029),c*vec3(.80,1.0,.92),.42+.58*pool);
  vec3 N=normalize(vec3(-g*26.-rg*.55,1.));
  float sheen=pow(max(0.,dot(N,normalize(vec3(-.34,-.42,.86)))),20.);
  c+=sheen*vec3(.055,.085,.09);
  c+=pow(max(0.,dot(N,normalize(vec3(-.52,-.60,.62)))),70.)*vec3(.55,.66,.66);
  c+=max(0.,dot(rg,vec2(-.6,-.8)))*vec3(.10,.14,.14);
  c+=(hash(scr+fract(uTime))-.5)*.012;
  o=vec4(c,1);
}`;
