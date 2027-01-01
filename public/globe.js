import { Clock } from './clock.js';
import { Under } from './under.js';
/* A globe of dots (WebGL) you can turn by dragging. Each update is pinned to a spot on its surface;
   as that spot comes round to the front, a line grows out of it and its label appears. */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), step = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, TAU = Math.PI * 2, wrap = a => a - TAU * Math.round(a / TAU);
const UNI = `uniform vec2 R,C;uniform float S,T,K,DP,F,YW,PT,LV,OP,PH,WV,BT,EN;uniform vec3 D;varying float a;
`, NOISE = `float n3(vec3 q){return sin(q.x*2.3+T*.31+1.7*sin(q.y*1.9-T*.21))*.5+sin(q.y*3.7-T*.27+1.3*sin(q.z*2.6+T*.17))*.3+sin(q.z*5.3+q.x*4.1+T*.23)*.2;}
`;
/* The other ways in. Each moves and lights a piece by the time since the start, and is done by 2.9, when the clock comes up. */
const ENTER = `void enter(inout vec3 q,inout float a,float s){float h=fract(s*57.31),j=fract(s*911.3);
 if(EN<1.5){float e=1.-pow(1.-clamp(BT/2.9,0.,1.),3.);a*=.2+.8*e+(1.-e)*3.*smoothstep(.1,-1.,q.y);q.y+=(1.-e)*2.7;}
 else if(EN<2.5){float w=fract(atan(q.x,-q.y)/6.28318+1.),b=BT/2.5*1.08-.02,on=smoothstep(-.004,.004,b-w);a=a*on+on*exp(-max(b-w,0.)*26.)*.8*smoothstep(.25,.9,length(q.xy));}
 else if(EN<3.5){float u=clamp((BT-h*.8)/2.05,0.,1.),e=1.-pow(1.-u,4.),t=(1.-e)*(.7+j);vec3 far=vec3(q.x*cos(t)-q.y*sin(t),q.x*sin(t)+q.y*cos(t),q.z);q=mix(far*(2.2+3.2*j),q,e);a*=smoothstep(0.,.5,BT-h*.5)*mix(.35,1.,e);}
 else if(EN<4.5){float land=.75+(1.-q.y)*.72+h*.5,u=clamp((BT-land+.62)/.62,0.,1.);a=a*smoothstep(0.,.15,u)+step(1.,u)*exp(-(BT-land)*5.)*.35*step(BT,4.9);q.y-=(1.-u*u)*(2.6+j);}
 else a*=smoothstep(2.4,3.6,BT);}
`;
const VERT = `attribute vec4 p;${UNI}${NOISE}${ENTER}float fold(vec3 q){return 1.-abs(n3(q*2.3+3.)*1.5);}
/* p.w = layer + random. 0 fine mesh, 1 second crumpled mesh, 2 clumps, 3 spray, 4 bright specks inside */
void main(){float k=floor(p.w),s=fract(p.w),L=length(p.xyz);vec3 o=p.xyz/L,q=o;float is1=step(.5,k)*step(k,1.5),is2=step(1.5,k)*step(k,2.5),is3=step(2.5,k)*step(k,3.5),is4=step(3.5,k);
 vec3 f=o*(1.+is1*.35)+is1*vec3(3.1,1.7,5.3);float n=n3(f),m=n3(f.zxy*3.1+4.),cr=pow(max(0.,fold(f)),3.),mask=smoothstep(-.25,.55,n3(o.yzx*2.6+vec3(1.,T*.05,2.))+m*.35);
 q=normalize(o+vec3(n3(f.yzx*2.6),n3(f.zxy*2.6+2.),n3(f*2.2+6.))*(.085+.05*is1)*(1.-is3*.5));
 float rad=1.+n*.05+m*.034+cr*.075*(1.-2.*is1*.5)-is1*.015+K*(.10+.10*n)+mix(LV,LV*.35,OP)*(.015+.03*abs(n3(o*4.5+vec3(0.,T*.9,0.))))+WV*.02*abs(n3(o*4.5))+(L-1.)*(is2+is3*(.35+1.1*mask));rad=mix(rad,1.+(rad-1.)*.34,OP);q*=mix(rad,L,is4);
 float cy=cos(YW),sy=sin(YW),cx=cos(PT),sx=sin(PT);q=vec3(q.x*cy+q.z*sy,q.y,q.z*cy-q.x*sy);q=vec3(q.x,q.y*cx-q.z*sx,q.z*cx+q.y*sx);
 float near=pow(max(0.,dot(normalize(q),normalize(vec3(D.xy,.0001)))),26.)*D.z*(1.-is4);q.xy+=D.xy*near*(.04+.20*s);
 float rim=1.-abs(q.z)/max(length(q),.001),big=pow(s,7.);float back=q.z<0.?.6:1.;
 a=(.19+.62*pow(rim,2.)+.34*cr*(1.-rim))*(.55+.6*s)*(.6+.6*mask);
 a=mix(a,(.09+.66*pow(rim,1.7))*(.4+.8*s)*(.4+.9*mask),is1);a=mix(a,(.035+.72*pow(rim,1.9))*(.2+.9*s)*(.3+.8*mask),is2);a=mix(a,(.05+.75*pow(rim,1.5))*(.3+.9*s)*(.3+.9*mask),is3);
 a=mix(a,(.45+.55*sin(T*(.5+s)+s*40.))*.9+.1,is4);a=a*back+near*.5;
 a*=F*mix(mix(.34,1.,is4),1.,smoothstep(.30,.78,length(q.xy)));float w=length(q.xy),wv=pow(.5+.5*sin(w*24.+PH),5.)*WV;a*=1.+wv*2.6*smoothstep(.5,.85,w)+(LV-WV)*.55;q.xy*=1.+wv*.05*smoothstep(.8,1.,w);a*=mix(1.,smoothstep(.80,1.,w)*(1.+1.5*smoothstep(.93,1.,w)),OP*.9);q*=mix(1.5,1.,F);
 /* The way in. Loose dots wind down into one point of light, which throws them out again as the globe; a band of light then runs down it. */
 if(BT<5.&&EN>.5)enter(q,a,s);else if(BT<5.){float h=fract(s*57.31),h2=fract(s*191.7),j=fract(s*911.3),dl=h2*.45,
  g1=clamp((BT-dl)/(1.72-dl),0.,1.),fall=pow(1.-g1*g1*g1,1.2),R0=.18-.98*log(1.-h*.975),rr=R0*fall,arm=floor(j*3.)/3.*6.2832,sp0=fract(j*3.)-.5,an=arm+sp0*(h2>.72?2.1:1.+2.2*abs(sp0))-R0*1.5+1.1/(rr+.16)+BT*.7,wob=(h2-.5)*.34*fall;
  vec3 disc=vec3(rr*cos(an),rr*sin(an)*.30+wob*(.5+rr*.3),rr*sin(an)*.8);disc.xy=mat2(.956,.292,-.292,.956)*disc.xy;
  float u=clamp((BT-1.78-h*.34)/(1.05+h2*.35),0.,1.),o=1.-pow(1.-u,4.),sp=pow(1.-u,2.)*(3.4+h*1.6),out1=o+.55*sin(u*3.14159)*pow(1.-u,1.3)*(.35+j);
  vec3 b=vec3(q.x*cos(sp)+q.z*sin(sp),q.y,q.z*cos(sp)-q.x*sin(sp))*out1;float two=step(1.78+h*.34,BT);
  q=mix(disc,b,two);float dA=(.17+.83*pow(h2,4.))*smoothstep(0.,.6,BT-h*.35)*mix(.12,1.,smoothstep(0.,.7,rr))*(1.-smoothstep(3.2,4.2,rr));
  float arrive=smoothstep(.0,.9,u),band=exp(-pow((q.y-(-1.25+(BT-2.75)*2.3))*9.,2.))*step(2.6,BT);
  a=mix(dA,mix(.46*(.3+h2)*smoothstep(0.,.35,o),a,arrive),two)+band*two*(.35+.5*s)*step(.35,length(q.xy));}
 vec2 v=C+q.xy*S*(1.+q.z*.06);gl_Position=vec4(v.x/R.x*2.-1.,1.-v.y/R.y*2.,0.,1.);
 float z=1.15+rim*.35+s*.35;z=mix(z,1.2+s*.9+big*1.2,is1);z=mix(z,1.1+s*.9+big*1.9,is2);z=mix(z,1.1+s*1.1+big*1.9,is3);z=mix(z,2.+s*1.6,is4);
 gl_PointSize=DP*(z+near*.8)*clamp(S/290.,.72,1.3+OP*.25);}`;
const FRAG = `precision mediump float;varying float a;uniform vec3 I;void main(){vec2 c=gl_PointCoord-.5;float e=min(1.,a*smoothstep(.52,.28,length(c)));gl_FragColor=vec4(I*e,e);}`;
export const OPENINGS = ['spark', 'dawn', 'trace', 'gather', 'rain', 'fade'];
/* The other globes. Each is a set of fine strokes, loose points, or both: `form` says where a piece sits and how bright it is, and everything they share
   (turning, reaching for a label, the rings of your voice, sinking into the chat's horizon, the way in) happens here once. m.w is the size of a point. */
const BODY = `${UNI}${NOISE}${ENTER}FORM
vec4 full(vec4 p,vec4 m){vec4 f=form(p,m);vec3 q=f.xyz;float s=p.w;a=f.w;
 q=mix(q,normalize(q)*(1.+(length(q)-1.)*.34),OP);float cy=cos(YW),sy=sin(YW),cx=cos(PT),sx=sin(PT);q=vec3(q.x*cy+q.z*sy,q.y,q.z*cy-q.x*sy);q=vec3(q.x,q.y*cx-q.z*sx,q.z*cx+q.y*sx);
 float near=pow(max(0.,dot(normalize(q),normalize(vec3(D.xy,.0001)))),26.)*D.z;q.xy+=D.xy*near*.1;float w=length(q.xy),wv=pow(.5+.5*sin(w*24.+PH),5.)*WV;
 a=(a*(q.z<0.?.5:1.)+near*.5)*F*MIDDLE;a*=1.+wv*2.2*smoothstep(.5,.85,w)+(LV-WV)*.55;q.xy*=1.+wv*.05*smoothstep(.8,1.,w);a*=mix(1.,smoothstep(.80,1.,w)*(1.+1.5*smoothstep(.93,1.,w)),OP*.9);q*=mix(1.5,1.,F);
 if(BT<5.){if(EN>.5)enter(q,a,s);else{float h=fract(s*57.31),j=fract(s*911.3),g=clamp(BT/1.72,0.,1.),fall=1.-g*g*g,R0=.2+3.2*h*h,rr=R0*fall,an=j*6.2832+1.1/(rr+.16)+BT*.7,u=clamp((BT-1.78-h*.3)/1.1,0.,1.),o=1.-pow(1.-u,4.),sp=pow(1.-u,2.)*3.;
  vec3 disc=vec3(rr*cos(an),rr*sin(an)*.34,0.)+q*.09*smoothstep(0.,.5,rr),b=vec3(q.x*cos(sp)+q.z*sin(sp),q.y,q.z*cos(sp)-q.x*sin(sp))*(o+.5*sin(u*3.1416)*pow(1.-u,1.3)*j);float two=step(1.78+h*.3,BT);q=mix(disc,b,two);a=mix(.5*smoothstep(0.,.6,BT-h*.35)*smoothstep(0.,.6,rr),a*smoothstep(0.,.5,u)+.5*pow(1.-u,3.),two);}}
 return vec4(C+q.xy*S*(1.+q.z*.06),a,q.z);}
vec4 spot(vec2 v){return vec4(v.x/R.x*2.-1.,1.-v.y/R.y*2.,0.,1.);}`;
const STROKE = `attribute vec4 p,m,o,n;attribute float side;varying float v;${BODY}
void main(){vec4 A=full(p,m),B=full(o,n);vec2 d=B.xy-A.xy;float l=length(d);d=l>.001?d/l:vec2(1.,0.);a=A.z;float w=DP*(.75+.35*max(0.,A.w))*clamp(S/DP/290.,.85,1.3);v=sign(side)*(abs(side)>1.5?-1.:1.);gl_Position=spot(A.xy+vec2(-d.y,d.x)*sign(side)*w*1.25);}`;
const POINT = `attribute vec4 p,m;${BODY}
void main(){vec4 A=full(p,m);a=A.z;gl_Position=spot(A.xy);gl_PointSize=DP*m.w*(1.+.18*A.w+LV*.35)*clamp(S/DP/290.,.72,1.3);}`;
const EDGE = `precision mediump float;varying float a,v;uniform vec3 I;void main(){float e=min(1.,a*smoothstep(1.,.25,abs(v)));gl_FragColor=vec4(I*e,e);}`;
const FORMS = {
  wire: `vec4 form(vec4 p,vec4 m){vec3 o=p.xyz;float n=n3(o*1.15),k=n3(o.zxy*2.4+3.);vec3 q=o*(1.+.055*n+K*(.1+.1*n)+LV*(.02+.16*max(0.,n3(o*3.1+vec3(0.,T*1.6,0.)))));return vec4(q,.30+.34*smoothstep(-.1,.7,k)+.5*exp(-pow((o.y-1.25*sin(T*.33))*5.,2.)));}`,
  stars: `vec4 form(vec4 p,vec4 m){vec3 o=p.xyz;float n=n3(o*1.3);vec3 q=o*(1.+.03*n+K*.16+LV*.11*(.4+n));float tw=.72+.28*sin(T*(.6+p.w*1.3)+p.w*50.);return vec4(q,m.x*mix(tw,.75+.6*max(0.,n3(o*2.+T*.2))+LV*.9,m.y)*(1.+OP*1.6));}`,
  swirl: `vec4 form(vec4 p,vec4 m){float u=fract(p.x+T*.010*(.6+p.w)),y=-cos(u*3.14159),r=sin(u*3.14159),sp=p.z*(.16+.34*m.y),an=p.y+y*2.6+T*.14+sp+K*1.2*r,up=m.y*m.y*m.y*m.y;vec3 q=vec3(r*cos(an),y,r*sin(an));float rad=1.+.045*n3(q*1.6)+up*(.16+.2*K+LV*.40)*r+LV*.04*n3(q*4.+T);return vec4(q*rad,m.x*(.42+1.9*exp(-sp*sp*42.))*(1.-.5*up)*smoothstep(0.,.05,r));}`,
  orbits: `vec3 about(vec3 q,float t){float c=cos(t),s=sin(t);return vec3(q.x*c+q.z*s,q.y,q.z*c-q.x*s);}
vec4 form(vec4 p,vec4 m){float i=m.y,go=i*.377-T*(.035+.03*fract(i*.618))*(mod(i,2.)<.5?1.:-1.),u=m.x>1.?-go:p.x,f=fract(u+go),an=u*6.28318,lean=.35+1.25*fract(i*.618+.1),rad=.90+.26*fract(i*.414)+K*.14*fract(i*.73)+LV*.07*sin(an*5.+PH+i);f=mod(i,2.)<.5?f:1.-f;
 vec3 q=vec3(cos(an),0.,sin(an))*rad;q=vec3(q.x,-q.z*sin(lean),q.z*cos(lean));q=about(q,i*2.39996+T*.05*(fract(i*.27)-.5));float tail=pow(f,9.);return vec4(q,m.x>1.?1.2:.26+1.1*tail+LV*.25+OP*.5);}`,
  ribbon: `vec4 form(vec4 p,vec4 m){float i=m.y,u=p.x*6.28318,v=m.x,t=T*.10;vec3 c=vec3(cos(u),.34*sin(u*2.+i*1.9+t*1.7)+.16*sin(u*3.-t*2.+i),sin(u));c=normalize(c);vec3 tg=normalize(vec3(-sin(u),.2*cos(u*2.+i),cos(u))),b=normalize(cross(c,tg));float tw=.85*sin(u+i*1.3+t*2.4)+.5*sin(u*2.-t*1.6),wide=(.17+.05*sin(u*2.+i*2.+t))*(1.+LV*.9+K*.8);
 vec3 q=c*(1.+.02*i)+(b*cos(tw)+c*sin(tw))*v*wide;float l=.35+1.25*i,cl=cos(l),sl=sin(l);q=vec3(q.x,q.y*cl-q.z*sl,q.z*cl+q.y*sl);l=i*1.7+t*(mod(i,2.)<.5?.5:-.5);cl=cos(l);sl=sin(l);q=vec3(q.x*cl+q.z*sl,q.y,q.z*cl-q.x*sl);return vec4(q,.20+.42*pow(abs(v),3.)+.30*pow(abs(sin(tw)),2.));}`
};
/* How far each is dimmed behind the clock. */
const MIDDLE = { swirl: 'mix(.45,1.,smoothstep(.36,.86,w))', ribbon: 'mix(.10,1.,smoothstep(.40,1.,w))', stars: 'mix(.34,1.,smoothstep(.34,.8,w))' };
/* Liquid is one surface rather than many pieces, so it is worked out for each spot on the screen. */
const POOL = `precision highp float;uniform vec2 R,C;uniform float S,T,K,F,YW,PT,LV,OP,PH,WV,BT,EN;uniform vec3 D,I;${NOISE}
void main(){vec2 p=(vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)-C)/S;float f=F,go=1.,up=0.;if(BT<5.){if(EN<.5){float u=clamp((BT-1.78)/1.2,0.,1.);go=mix(.05,1.,1.-pow(1.-u,4.)+.35*sin(u*3.1416)*(1.-u));f*=BT<1.78?.8*smoothstep(.3,1.7,BT):1.;}else if(EN<1.5){up=pow(1.-clamp(BT/2.9,0.,1.),3.)*2.7;}else if(EN<2.5){float w=fract(atan(p.x,-p.y)/6.28318+1.),b=BT/2.5*1.08-.02;f*=smoothstep(-.004,.004,b-w)*(1.+2.*exp(-max(b-w,0.)*26.));}else if(EN<3.5){float u=1.-pow(1.-clamp(BT/2.8,0.,1.),4.);go=mix(2.6,1.,u);f*=u*u;}else if(EN<4.5){float b=BT/2.6*2.5-1.25;f*=smoothstep(-.05,.05,b+p.y+.05*sin(p.x*9.+BT*7.));}else f*=smoothstep(2.4,3.6,BT);}
 p.y-=up;p/=go*mix(1.5,1.,F);float w=length(p);if(w>1.5)discard;vec2 e=w>.0001?p/w:vec2(0.);float calm=1.-.75*OP,wob=n3(vec3(e*1.25,T*.22))*.055+n3(vec3(e*2.6,T*.5+7.))*(.018+LV*.10)+K*.09,pull=pow(max(0.,dot(e,normalize(D.xy+vec2(.0001,0.)))),22.)*D.z*.13,rad=1.+wob*calm+pull,d=w/rad,px=1.5/(S*go);
 float z=sqrt(max(0.,1.-d*d));vec3 q=vec3(p/rad,z);float cx=cos(PT),sx=sin(PT),cy=cos(YW),sy=sin(YW);q=vec3(q.x,q.y*cx+q.z*sx,q.z*cx-q.y*sx);q=vec3(q.x*cy-q.z*sy,q.y,q.z*cy+q.x*sy);
 vec3 k=q*1.15+.35*vec3(n3(q.yzx*1.3+2.),n3(q.zxy*1.3+5.),n3(q*1.2));float h=n3(k),b=pow(.5+.5*sin(h*15.+LV*2.),7.),b2=pow(.5+.5*sin(h*15.+1.1),3.),rim=pow(1.-z,2.6),ring=pow(.5+.5*sin(w*24.+PH),5.)*WV;
 float a=(rim*.62+b*(.13+.62*(1.-z))+b2*.10*(1.-z)+.02)*mix(.34,1.,smoothstep(.30,.86,d))*(1.+LV*.5)+ring*.35*smoothstep(.5,.95,d);a*=mix(1.,smoothstep(.80,1.,d)*1.6,OP*.9);a*=smoothstep(1.+px,1.-px,d);a+=.16*exp(-max(d-1.,0.)*26.)*step(1.,d);a=min(1.,a*f);gl_FragColor=vec4(I*a,a);}`;
const FLAT = `attribute vec4 p;void main(){gl_Position=vec4(p.xy,0.,1.);}`;
/* What is behind it all. Kept faint enough to read over. */
const BEHIND = { stars: `vec2 c=floor(g/104.),f=g-c*104.;float r=h(c),s=h(c+7.3);vec2 at=12.+80.*vec2(h(c+1.7),h(c+3.1));float z=.55+1.1*pow(s,5.);a=step(.35,r)*smoothstep(z+.6,z-.3,length(f-at))*(.12+.42*s*s)*(.75+.25*sin(T*(.3+s)+r*40.));`, grid: `vec2 f=abs(mod(g-C/DP+32.,64.)-32.);a=.085*max(smoothstep(1.,.35,f.x),smoothstep(1.,.35,f.y))+.10*smoothstep(1.6,.6,length(f));a*=.35+.65*smoothstep(.9,1.3,length(g-C/DP)*DP/S);`, glow: `float d=length(g*DP-C)/S;a=.062*exp(-d*d*.55)+(h(g*DP)-.5)/255.;` };
const behind = k => `precision highp float;uniform vec2 R,C;uniform float S,T,DP,F;uniform vec3 I;float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}void main(){vec2 g=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/DP;float a=0.;${BEHIND[k]}a=max(0.,a*F);gl_FragColor=vec4(I*a,a);}`;

/* The pieces each globe is made of. Points are [x, y, z, chance, ...m]; a stroke is two of them. */
const SET = {
  wire() {
    const t = (1 + Math.sqrt(5)) / 2, V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(v => v.map(c => c / Math.hypot(1, t))), mid = new Map(); let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const half = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (!mid.has(k)) { const v = V[a].map((c, i) => c + V[b][i]), l = Math.hypot(...v); mid.set(k, V.push(v.map(c => c / l)) - 1); } return mid.get(k); }; for (let i = 0; i < 3; i++) F = F.flatMap(([a, b, c]) => { const x = half(a, b), y = half(b, c), z = half(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]]; });
    const E = new Set(); for (const [a, b, c] of F) for (const [x, y] of [[a, b], [b, c], [c, a]]) E.add(x < y ? x * 1e4 + y : y * 1e4 + x); const s = V.map(() => Math.random() * .999);
    return { lines: [...E].map(k => { const a = Math.floor(k / 1e4), b = k % 1e4, w = s[a]; return [[...V[a], w, 0, 0, 0, 0], [...V[b], w, 0, 0, 0, 0]]; }), points: V.map((v, i) => [...v, s[i], 0, 0, 0, i < 12 ? 5.5 : 2.6]) };
  },
  stars() {
    const pts = []; while (pts.length < 330) { let best, far = -1; for (let i = 0; i < 7; i++) { const c = any(), d = Math.min(9, ...pts.map(p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]))); if (d > far) { far = d; best = c; } } pts.push(best); } const size = pts.map(() => 2.4 + 6.5 * Math.random() ** 4.5), used = new Set(), lines = [], gap = (a, b) => Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1], pts[a][2] - pts[b][2]), order = pts.map((_, i) => i).sort((a, b) => size[b] - size[a]);
    const join = (a, b) => lines.push([[...pts[a], a / 331, .5, 1, 0, 0], [...pts[b], a / 331, .5, 1, 0, 0]]);
    for (const s of order) { if (used.has(s) || lines.length > 210) continue; used.add(s); const chain = [s]; for (let n = 3 + Math.floor(Math.random() * 4), at = s; n--;) { const next = order.filter(i => !used.has(i) && gap(i, at) < .36 && chain.every(c => gap(i, c) > .13)).sort((a, b) => gap(a, at) - size[a] * .02 - gap(b, at) + size[b] * .02)[0]; if (next == null) break; join(at, next); used.add(next); chain.push(next); at = Math.random() < .3 && chain.length > 2 ? chain[1] : next; } }
    return { lines, points: [...pts.map((p, i) => [...p, i / 331, Math.min(1.5, .5 + size[i] * .13), 0, 0, size[i]]), ...Array.from({ length: 2400 }, () => [...any(), Math.random() * .999, .16 + .3 * Math.random(), 0, 0, 1.1 + Math.random() * .7])] };
  },
  swirl() { const n = () => Math.random() + Math.random() + Math.random() - 1.5; return { points: Array.from({ length: 34000 }, (_, i) => [Math.random(), (i % 7) / 7 * TAU, n() * .95, Math.random() * .999, .16 + .7 * Math.random() ** 1.8, Math.random(), 0, 1.5 + 1.8 * Math.random() ** 4]) }; },
  orbits() { const lines = [], points = [], N = 170; for (let i = 0; i < 15; i++) { points.push([0, 0, 0, i * .066, 2, i, 0, 5.5]); for (let j = 0; j < N; j++) lines.push([[j / N, 0, 0, (i * 7 + j * .13) % .999, 0, i, 0, 0], [(j + 1) / N, 0, 0, (i * 7 + j * .13) % .999, 0, i, 0, 0]]); } return { lines, points }; },
  ribbon() { const lines = [], N = 150, W = 17; for (let i = 0; i < 4; i++) for (let k = 0; k < W; k++) for (let j = 0; j < N; j++) { const v = k / (W - 1) * 2 - 1, s = (i * .37 + j * .0213 + k * .003) % .999; lines.push([[j / N, 0, 0, s, v, i, 0, 0], [(j + 1) / N, 0, 0, s, v, i, 0, 0]]); } return { lines }; }
};
const any = () => { const y = Math.random() * 2 - 1, r = Math.sqrt(1 - y * y), a = Math.random() * TAU; return [r * Math.cos(a), y, r * Math.sin(a)]; };
/* Draws any of the globes into a WebGL canvas. The dashboard has one, and the Look panel has another for its small pictures. */
export class Brush {
  constructor(gl, data) { Object.assign(this, { gl, data, made: {}, sets: {} }); this.quad = this.store(new Float32Array([-1, -1, 0, 0, 3, -1, 0, 0, -1, 3, 0, 0])); this.main = this.store(data); gl.enable(gl.BLEND); }
  store(v, kind) { const gl = this.gl, b = gl.createBuffer(), t = kind || gl.ARRAY_BUFFER; gl.bindBuffer(t, b); gl.bufferData(t, v, gl.STATIC_DRAW); return b; }
  program(key, vert, frag) {
    if (key in this.made) return this.made[key]; const gl = this.gl, p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(key, gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    ['p', 'm', 'o', 'n', 'side'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return this.made[key] = null;
    const u = []; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const { name, type } = gl.getActiveUniform(p, i); u.push([name, gl.getUniformLocation(p, name), type === gl.FLOAT ? 'uniform1f' : type === gl.FLOAT_VEC2 ? 'uniform2fv' : 'uniform3fv']); } return this.made[key] = { p, u };
  }
  ready(style) { return style === 'dots' ? this.program('dots', VERT, FRAG) : null; }
  use(prog, values) { if (!prog) return false; this.gl.useProgram(prog.p); for (const [n, at, f] of prog.u) this.gl[f](at, values[n]); return true; }
  flat(prog, values) { const gl = this.gl; if (!this.use(prog, values)) return; gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  behind(kind, values) { const gl = this.gl; gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.flat(this.program('behind-' + kind, FLAT, behind(kind)), values); }
  pieces(style) {
    if (this.sets[style]) return this.sets[style]; const { lines = [], points = [] } = SET[style](), v = new Float32Array(lines.length * 4 * 17), idx = new Uint16Array(lines.length * 6); let k = 0;
    lines.forEach(([a, b], i) => { for (const [x, y, d] of [[a, b, -1], [a, b, 1], [b, a, 2], [b, a, -2]]) { v.set(x, k); v.set(y, k + 8); v[k + 16] = d; k += 17; } idx.set([0, 1, 2, 2, 1, 3].map(n => n + i * 4), i * 6); });
    return this.sets[style] = { lines: lines.length && this.store(v), idx: lines.length && this.store(idx, this.gl.ELEMENT_ARRAY_BUFFER), n: idx.length, points: points.length && this.store(new Float32Array(points.flat())), count: points.length };
  }
  globe(style, values) {
    const gl = this.gl; if (style === 'liquid') return this.flat(this.program('liquid', FLAT, POOL), values); if (style === 'dots') { if (!this.use(this.ready('dots'), values)) return; gl.bindBuffer(gl.ARRAY_BUFFER, this.main); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); return gl.drawArrays(gl.POINTS, 0, this.data.length / 4); }
    const s = this.pieces(style), fill = v => v.replace('FORM', FORMS[style]).replace('MIDDLE', MIDDLE[style] || 'mix(.28,1.,smoothstep(.36,.86,w))'), on = (list, size) => list.forEach(([at, n, off]) => { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, n, gl.FLOAT, false, size * 4, off * 4); });
    if (s.n && this.use(this.program(style, 'precision highp float;' + fill(STROKE), EDGE), values)) { gl.bindBuffer(gl.ARRAY_BUFFER, s.lines); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.idx); on([[0, 4, 0], [1, 4, 4], [2, 4, 8], [3, 4, 12], [4, 1, 16]], 17); gl.drawElements(gl.TRIANGLES, s.n, gl.UNSIGNED_SHORT, 0); }
    if (s.count && this.use(this.program(style + '.', 'precision highp float;' + fill(POINT), FRAG), values)) { gl.bindBuffer(gl.ARRAY_BUFFER, s.points); on([[0, 4, 0], [1, 4, 4]], 8); gl.drawArrays(gl.POINTS, 0, style === 'swirl' && this.part ? s.count * this.part | 0 : s.count); }
    for (let i = 1; i < 5; i++) gl.disableVertexAttribArray(i);
  }
}

const PLAIN = { look: { globe: 'dots', opening: 'spark', motion: 'full', speed: 'normal', lines: 'thin', backdrop: 'plain', glow: 'normal' }, paint: { mono: true, bg: [0, 0, 0], ink: [255, 255, 255], dim: [196, 196, 196], line: [255, 255, 255], dots: [255, 255, 255], accent: [255, 255, 255], hot: [255, 255, 255] } };
export class Globe {
  constructor(root, { onMove, onDrag, onSwing }) {
    Object.assign(this, PLAIN, { style: 'dots', swap: 1, tint: 0, gt: 20, dx: 0, dy: 0 });
    this.clock = new Clock(); this.under = new Under(root.querySelector('#main'), { getBoundingClientRect: () => { const b = root.getBoundingClientRect(); return { left: b.left, top: b.top, width: b.width - this.dx, height: b.height - this.dy }; } }); this.dye(); this.clockY = 0; this.spin = 0; this.onSwing = onSwing; Object.assign(this, { grow: 0, level: 0, phase: 0, drop: 0, sink: 0, sky: 0, ring: 0, heard: 0, mood: '', chat: false, lock: false, big: 0, r0: 0 });
    this.boot = 9; this.Brush = Brush; Object.assign(this, { root, onMove, onDrag, yaw: 0, pitch: 0, vy: 0, vp: 0, goal: null, slots: new Map(), size: 0, dots: root.querySelector('#dots'), ink: root.querySelector('#ink'), t: 20, k: 0, f: 0, nudge: 0, dir: [0, 0, 0], lines: new Map(), active: '' });
    this.g = this.ink.getContext('2d'); this.still = matchMedia('(prefers-reduced-motion: reduce)'); this.still.addEventListener('change', () => this.wake());
    const v = [], rnd = Math.random, gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * .87, add = (x, y, z, r, k) => { const m = r / Math.hypot(x, y, z); v.push(x * m, y * m, z * m, k + rnd() * .999); }, any = () => { const y = rnd() * 2 - 1, r = Math.sqrt(1 - y * y), a = rnd() * TAU; return [r * Math.cos(a), y, r * Math.sin(a)]; };
    const mesh = (rings, around, k) => { for (let i = 0; i < rings; i++) { const th = (i + .5) / rings * Math.PI, n = Math.round(around * Math.sin(th)) + 3; for (let j = 0; j < n; j++) { const a = (j + (i & 1) / 2) / n * TAU; add(Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a), 1, k); } } };
    mesh(116, 232, 0); mesh(84, 176, 1);
    // Clumps are drawn out into strands that follow the surface, thick in places and thin in others.
    for (let i = 0; i < 300; i++) { const c = any(), q = any(), t = [c[1] * q[2] - c[2] * q[1], c[2] * q[0] - c[0] * q[2], c[0] * q[1] - c[1] * q[0]], tl = Math.hypot(...t) || 1, len = .06 + rnd() * .30, fat = .008 + rnd() ** 2 * .035, h = rnd() ** 2 * .07, n = 14 + Math.round(len * (90 + rnd() * 190)), w = rnd() * 6; for (let j = 0; j < n; j++) { const u = gauss(), e = u * len, f = fat * (1 + .8 * Math.sin(u * 5 + w)), z = Math.sin(u * 3 + w) * .03; add(c[0] + t[0] / tl * e + gauss() * f + z * q[0], c[1] + t[1] / tl * e + gauss() * f + z * q[1], c[2] + t[2] / tl * e + gauss() * f + z * q[2], 1 + h * Math.cos(u * 2) + gauss() * .014, 2); } }
    for (let i = 0; i < 7500; i++) add(...any(), 1 + rnd() ** 2.6 * .26, 3);
    for (let i = 0; i < 70; i++) add(...any(), .35 + rnd() * .5, 4);
    this.data = new Float32Array(v); this.setup(); this.dots.addEventListener('webglcontextlost', e => { e.preventDefault(); this.gl = null; }); this.dots.addEventListener('webglcontextrestored', () => { this.setup(); this.wake(); });
    document.addEventListener('visibilitychange', () => this.wake()); this.dots.style.opacity = 0; this.handle(); // an undrawn canvas is black, which would flash on a light page
  }
  setup() {
    const gl = this.gl = this.dots.getContext('webgl', { antialias: false, alpha: false }); if (!gl) return; this.brush = new Brush(gl, this.data); if (!this.brush.ready('dots')) { this.gl = null; return; } this.clock.setup(gl); gl.enable(gl.BLEND);
  }
  /* Puts a look on. Colours arrive as [r, g, b]. A new kind of globe waits for the old one to clear. */
  wear(look, paint) { this.look = look; this.paint = paint; this.clock.wear(look.clock, paint.time || paint.ink); this.under.later(); this.wake(); }
  /* The line under the clock is lettered by its own file, in grays. This gives those letters the page's colours. */
  dye() { const u = this.under, read = u.read, put = u.put, main = l => /Michroma/.test(l.font); u.read = () => { read.call(u); if (!this.paint.mono || this.paint.own) for (const l of u.letters) l.lum = main(l) ? 1 : .77; }; u.put = (g, l, x, y, fill) => put.call(u, g, l, x, y, this.paint.mono && !this.paint.own || !fill.startsWith('rgba') ? fill : `rgba(${main(l) ? this.paint.ink : this.paint.dim},${fill.slice(fill.lastIndexOf(',') + 1)}`); }
  get quiet() { return this.still.matches || this.look.motion === 'still'; }
  handle() {
    let from = null, moved = false; const root = this.root;
    root.addEventListener('pointerdown', e => { root.dataset.dragged = ''; if (this.open || e.button || e.target.closest('#card,#chat')) return; from = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId }; moved = false; this.vy = this.vp = 0; });
    addEventListener('pointermove', e => {
      if (!from || e.pointerId !== from.id || this.lock) return; const dx = e.clientX - from.x, dy = e.clientY - from.y; if (!moved && Math.hypot(dx, dy) < 6) return;
      if (!moved) { moved = true; root.dataset.dragged = '1'; this.goal = null; root.classList.add('drag'); this.onDrag?.(); from.x = e.clientX; from.y = e.clientY; from.t = e.timeStamp; return; }
      const dt = Math.max(.008, (e.timeStamp - from.t) / 1000), y = dx / this.r * .95, p = -dy / this.r * .7; this.yaw += y; this.pitch = clamp(this.pitch + p, -.16, .16); this.vy += (y / dt - this.vy) * .4; this.vp += (p / dt - this.vp) * .4; Object.assign(from, { x: e.clientX, y: e.clientY, t: e.timeStamp }); this.wake();
    });
    const end = e => { if (!from || e.pointerId !== from.id) return; if (e.timeStamp - from.t > 90) this.vy = this.vp = 0; this.vy = clamp(this.vy, -9, 9); from = null; root.classList.remove('drag'); if (moved) setTimeout(() => { moved = false; }); }; addEventListener('pointerup', end); addEventListener('pointercancel', end);
    root.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); } }, true); // a drag that ends on a label is not a click
  }
  /* marks come most pressing first and take the spots nearest the front; nobody moves unless the number of spots changes. */
  layout({ w, h, r, narrow, marks, dx = 0, dy = 0 }) {
    const dp = Math.min(devicePixelRatio || 1, 2); if (w !== this.w || h !== this.h || dp !== this.dp) { Object.assign(this, { w, h, dp }); for (const c of [this.dots, this.ink]) { c.width = Math.round(w * dp); c.height = Math.round(h * dp); } this.gl?.viewport(0, 0, this.dots.width, this.dots.height); }
    Object.assign(this, { dx, dy, cx: (w - dx) / 2, cy: (h - dy) / 2, r0: r, r: r * Math.pow((this.big || r) / r, this.grow), narrow }); const size = Math.max(10, Math.ceil(marks.length / 2) * 2), ids = new Set(marks.map(m => m.id)); if (size !== this.size) { this.slots.clear(); this.size = size; } for (const id of this.slots.keys()) if (!ids.has(id)) this.slots.delete(id);
    const half = size / 2, used = new Set(this.slots.values()), free = Array.from({ length: size }, (_, i) => i).filter(i => !used.has(i)), spot = i => wrap(((i >> 1) + (i & 1 ? .5 : 0)) / half * TAU + .32); free.sort((a, b) => Math.abs(spot(a)) - Math.abs(spot(b)));
    for (const m of marks) if (!this.slots.has(m.id)) this.slots.set(m.id, free.shift());
    for (const [id, l] of this.lines) if (!ids.has(id)) l.out = true;
    for (const m of marks) { const i = this.slots.get(m.id), j = i >> 1, a = spot(i), lat = (i & 1 ? 1 : -1) * (narrow ? .92 : j % 2 ? .74 : .9), l = this.lines.get(m.id), set = { id: m.id, a, lat, tier: !narrow ? 0 : half % 2 && j === half - 1 ? 104 : j % 2 ? 52 : 0, hot: m.hot, out: false }; if (l) Object.assign(l, set); else this.lines.set(m.id, { ...set, p: 0, b: 0, ph: Math.random() }); }
    this.wake();
  }
  /* Where a line starts and ends for a given turn of the globe. */
  where(l, yaw = this.yaw, pitch = this.pitch, cx = this.cx) {
    const t = l.a + yaw, c = Math.cos(l.lat), x = c * Math.sin(t), y0 = Math.sin(l.lat), z0 = c * Math.cos(t), y = y0 * Math.cos(pitch) - z0 * Math.sin(pitch), m = Math.hypot(x, y) || 1, ux = x / m, uy = y / m, r = this.r, d = r * 1.36 + 10 + l.tier;
    return { sx: cx + x * r, sy: this.cy + this.drop + y * r, x: cx + ux * (d + (this.narrow ? 0 : 26)), y: this.cy + this.drop + uy * d, ux, uy, see: this.narrow ? step(.22, .62, Math.cos(t)) : step(.0, .34, Math.cos(t)) };
  }
  spinTo(id, beside) { const l = this.lines.get(id); if (!l) return; const t = wrap(l.a + this.yaw), side = this.narrow || !beside ? clamp(t, -.7, .7) * (this.narrow ? 0 : 1) : (t < 0 ? -1 : 1) * clamp(Math.abs(t), .75, 1.05); this.vy = this.vp = 0; this.goal = this.yaw + wrap(side - t); this.wake(); return this.where(l, this.goal); }
  turn(by) { this.goal = (this.goal ?? this.yaw) + by; this.wake(); }
  /* Plays the way in from the start. `seen` is called when the clock appears and `done` once everything is in place. */
  intro(seen) { this.told = false; this.onBoot = seen; this.boot = this.quiet ? 4.99 : this.look.opening === 'fade' ? 2.4 : 0; this.vy = this.vp = 0; this.goal = null; return new Promise(r => { this.booted = r; this.wake(); }); }
  /* The point of light everything falls into, and the two rings it leaves behind. */
  flare(g, cx, cy, r) {
    const A = this.paint.accent, b = this.boot, up = step(.5, 1.74, b) ** 2, down = 1 - step(1.76, 2.5, b), l = up * down, put = (R, o) => { const q = g.createRadialGradient(cx, cy, 0, cx, cy, R); q.addColorStop(0, `rgba(${A},${o})`); q.addColorStop(.25, `rgba(${A},${o * .32})`); q.addColorStop(1, `rgba(${A},0)`); g.fillStyle = q; g.fillRect(cx - R, cy - R, R * 2, R * 2); };
    if (l > .002) { const squeeze = 1 - .55 * step(1.45, 1.76, b), pop = b > 1.76 ? 1 + (b - 1.76) * 5 : 1; put(r * .62 * squeeze * pop + 2, Math.min(1, l)); put(r * .10 * pop + 2, Math.min(1, l * 1.3)); const w = r * 2.6 * l * squeeze * pop, h = g.createLinearGradient(cx - w, 0, cx + w, 0); h.addColorStop(0, `rgba(${A},0)`); h.addColorStop(.5, `rgba(${A},${.75 * l})`); h.addColorStop(1, `rgba(${A},0)`); g.fillStyle = h; g.fillRect(cx - w, cy - .75, w * 2, 1.5); }
    for (const [at, o, sq] of [[1.78, .8, 1], [1.96, .4, 1]]) { const u = (b - at) / 1.15; if (u <= 0 || u >= 1) continue; const e = 1 - (1 - u) ** 3; g.strokeStyle = `rgba(${A},${o * (1 - u) ** 1.6})`; g.lineWidth = 2.2 * (1 - u) + .4; g.beginPath(); g.ellipse(cx, cy, e * r * 3.1, e * r * 3.1 * sq, 0, 0, TAU); g.stroke(); }
  }
  /* A timer is a ring of fine marks round the globe, like the edge of a watch. They go out one by one as it runs down, and the whole ring beats for a minute when it is done. Only the next two get one (one on a phone); every timer has its label. */
  rings(g, cx, cy, r, go) {
    const arcs = this.arcs ||= new Map(), list = (this.timers || []).filter(t => !t.rung || Date.now() - t.at < 6e4).sort((a, b) => a.at - b.at).slice(0, this.narrow ? 1 : 2); list.forEach((t, i) => { const a = arcs.get(t.id) || { p: 0, left: 1, n: i }; Object.assign(a, { t, out: false }); arcs.set(t.id, a); a.n = go(a.n, i, 6); }); for (const [id, a] of arcs) if (!list.some(t => t.id === id)) a.out = true;
    const A = this.paint.accent, all = Math.max(0, 1 - this.grow * 4) * (this.boot < 5 ? step(3.7, 4.7, this.boot) : 1) * (this.mood || this.open ? .55 : 1), N = 120, tall = this.narrow ? 5 : 8;
    for (const [id, a] of arcs) {
      a.p = go(a.p, a.out ? 0 : 1, a.out ? 6 : 3); if (a.out && a.p < .02) { arcs.delete(id); continue; } const { t } = a, R = r * 1.17 + (tall + 9) * a.n, o = a.p * all; if (o < .01) continue;
      const left = t.rung ? 1 : clamp((t.at - Date.now()) / t.ms, 0, 1); a.left = go(a.left, left, 8); const beat = t.rung ? (this.quiet ? .8 : .35 + .65 * Math.abs(Math.sin(this.t * 2.6))) : 1, on = a.left * N * Math.min(1, a.p * 1.05);
      g.lineCap = 'butt'; for (let i = 0; i < N; i++) { const th = -Math.PI / 2 + (i + .5) / N * TAU, lit = clamp(on - i, 0, 1), c = Math.cos(th), d = Math.sin(th), h = tall * (.55 + .45 * lit) * (i % 10 ? 1 : 1.5); g.strokeStyle = `rgba(${A},${o * (.16 + .8 * beat * lit)})`; g.lineWidth = .9 + .7 * lit; g.beginPath(); g.moveTo(cx + R * c, cy + R * d); g.lineTo(cx + (R + h) * c, cy + (R + h) * d); g.stroke(); } g.lineCap = 'round';
      if (t.rung) continue; const th = -Math.PI / 2 + on / N * TAU, x = cx + (R + tall / 2) * Math.cos(th), y = cy + (R + tall / 2) * Math.sin(th), q = g.createRadialGradient(x, y, 0, x, y, 11); q.addColorStop(0, `rgba(${A},${.7 * o})`); q.addColorStop(.3, `rgba(${A},${.22 * o})`); q.addColorStop(1, `rgba(${A},0)`); g.fillStyle = q; g.fillRect(x - 11, y - 11, 22, 22); g.fillStyle = `rgba(${A},${o})`; g.beginPath(); g.arc(x, y, 2.6, 0, TAU); g.fill();
    }
  }
  idle() { return this.boot >= 5 && !this.mood && this.goal == null && this.k < .02 && this.swap === 1 && this.f === 1 && Math.abs(this.vy) < .02 && this.gp === (this.chat ? 1 : 0) && !this.active && !this.root.classList.contains('drag') && [...this.lines.values()].every(l => !l.out); }
  pulse() { this.k = 1; this.wake(); }
  wake() { if (this.raf || !this.w) return; this.last = 0; this.raf = requestAnimationFrame(t => this.frame(t)); }
  frame(now) {
    this.raf = 0; if (document.hidden) return;
    /* Left alone it only drifts, and half the frames look the same. The graphics chip is also what Jarvis thinks and speaks with. */
    if (this.last && now - this.last < 30 && this.idle()) { this.raf = requestAnimationFrame(t => this.frame(t)); return; }
    const still = this.quiet, { look, paint } = this, calm = look.motion === 'calm', dt = this.last ? clamp((now - this.last) / 1000, .001, .12) : .016; this.last = now; const go = (v, to, sp) => (still ? to : v + (to - v) * (1 - Math.exp(-dt * sp)));
    if (!still) { this.t += dt; this.gt += dt * ({ slow: .5, fast: 1.8 }[look.speed] || 1) * (calm ? .5 : 1); } if (this.boot < 5) { this.boot = still ? 5 : this.boot + Math.min(dt, .04); this.f = 1; if (this.boot > 2.95 && !this.told) { this.told = true; this.onBoot?.(); } if (this.boot >= 5) this.booted?.(); } this.f = still ? 1 : Math.min(1, this.f + dt * .75); this.k = still ? 0 : this.k * Math.exp(-dt * 2.2);
    const change = this.style !== look.globe; this.swap = still ? 1 : clamp(this.swap + (change ? -dt * 4.5 : dt * 1.7), 0, 1); if (change && (still || !this.swap)) this.style = look.globe; this.tint = go(this.tint, this.mood ? .75 : 0, 5);
    if (this.goal != null) { this.yaw = go(this.yaw, this.goal, 5); if (Math.abs(this.yaw - this.goal) < .0005) this.goal = null; }
    else if (!this.root.classList.contains('drag') && !still) { this.yaw += this.vy * dt; this.pitch = clamp(this.pitch + this.vp * dt, -.16, .16); const f = Math.exp(-dt * 2.1); this.vy *= f; this.vp *= f; }
    this.spin = still ? 0 : go(this.spin, (this.yaw - (this.was ?? this.yaw)) / dt, 16); this.was = this.yaw;
    /* Home to chat and back is one timed move, eased at both ends and free to turn round half way. The top edge of the globe travels in a straight line while its size changes by proportion, so it never lurches. */
    const aim = this.chat ? 1 : 0; this.gp = still ? aim : clamp((this.gp || 0) + Math.sign(aim - (this.gp || 0)) * Math.min(Math.abs(aim - (this.gp || 0)), dt / 1.05), 0, 1); const x = this.gp; this.grow = x * x * x * (x * (x * 6 - 15) + 10);
    const big = this.big || this.r0, top0 = this.cy - this.r0, top1 = this.cy + this.sink - big; this.r = this.r0 * Math.pow(big / this.r0, this.grow); this.drop = this.grow ? top0 + (top1 - top0) * this.grow + this.r - this.cy : 0;
    const want0 = this.mood === 'think' || this.mood === 'wait' ? .16 + .08 * Math.sin(this.t * 5) : this.mood ? this.heard : 0; this.level = go(this.level, want0, this.mood === 'speak' ? (want0 > this.level ? 11 : 4.5) : want0 > this.level ? 18 : 6); this.ring = go(this.ring, this.mood === 'listen' ? this.level : 0, 8); this.phase = (this.phase + dt * 9) % TAU;
    const A = this.lines.get(this.active), act = A && !A.out ? A : null; this.nudge = go(this.nudge, act && !this.narrow && this.open ? -Math.sign(this.where(act).ux) * Math.min(40, this.r * .14) : 0, 4); const cx = this.cx + this.nudge, cy = this.cy + this.drop, r = this.r, g = this.g, dp = this.dp;
    const want = act ? (({ ux, uy, see }) => [ux, uy, see])(this.where(act)) : [this.dir[0], this.dir[1], 0]; for (let i = 0; i < 3; i++) this.dir[i] = go(this.dir[i], want[i], 6);
    const gl = this.gl; if (gl) { const e = 1 - Math.pow(1 - this.f, 3), sw = 1 - (1 - this.swap) ** 3, soft = calm ? .6 : 1, I = paint.dots.map((v, i) => (v + (paint.accent[i] - v) * this.tint) / 255 * ({ soft: .6, bold: 1.45 }[look.glow] || 1)); gl.clearColor(paint.bg[0] / 255, paint.bg[1] / 255, paint.bg[2] / 255, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      if (look.backdrop !== 'plain') this.brush.behind(look.backdrop, { R: [this.dots.width, this.dots.height], C: [cx * dp, cy * dp], S: r * dp, T: this.gt, DP: dp, F: e * (1 - .6 * this.grow), I: (look.backdrop === 'glow' ? paint.accent : paint.ink).map(v => v / 255) });
      gl.blendFunc(gl.ONE, paint.mono ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA); this.brush.globe(this.style, { R: [this.dots.width, this.dots.height], C: [cx * dp, cy * dp], S: r * dp, T: this.gt, K: this.k * (1 - .8 * this.grow) * (calm ? .3 : 1), DP: dp, F: e * sw, YW: this.yaw, PT: this.pitch, LV: this.level * soft, OP: this.grow, PH: this.phase, WV: this.ring * soft, BT: this.boot, EN: OPENINGS.indexOf(look.opening), D: this.dir, I }); this.clock.accent = paint.accent; if (!this.drawn) { this.drawn = true; this.dots.style.opacity = ''; }
      this.clock.draw(gl, { w: this.dots.width, h: this.dots.height, dp, cx, cy: this.cy + this.clockY + (this.sky - this.cy - this.clockY) * this.grow, r: this.r0, size: 1 - (this.narrow ? .5 : .66) * this.grow, mood: this.chat ? '' : this.mood, level: this.level, spin: this.spin + (this.boot < 5 ? 7.5 * (1 - step(2.9, 3.15, this.boot)) : 0), held: this.root.classList.contains('drag'), dt, still, t: this.t, f: e * step(2.85, 3.35, this.boot) }); this.under.draw(gl, this.clock, { w: this.dots.width, h: this.dots.height, dp, cx, cy: this.cy, r: this.r0, dt, still, t: this.t, show: !this.mood && !this.chat && !this.grow && !this.clock.morph && e > .98 && this.boot > 3.35 }); this.onSwing?.(this.under.whole, cx - this.cx); }
    g.setTransform(dp, 0, 0, dp, 0, 0); g.clearRect(0, 0, this.w, this.h); if (gl) { this.clock.type(g); this.under.type(g); } g.lineCap = 'round'; if (this.boot < 5 && !still && look.opening === 'spark') this.flare(g, cx, cy, r);
    if (this.timers?.length || this.arcs?.size) this.rings(g, cx, cy, r, go);
    for (const [id, l] of this.lines) {
      const q = this.where(l, this.yaw, this.pitch, cx), on = act === l, dim = (this.open || this.mood) && !on, full = this.boot > 3.7 && this.f > .85 && !l.out && !this.chat && this.grow < .02 + l.ph * .2 ? q.see : 0; l.p = go(l.p, full, l.out ? 7 : 9); if (l.out && l.p < .02) { this.lines.delete(id); continue; }
      this.onMove(id, q, step(.55, 1, l.p)); if (l.p < .01) continue;
      l.b = go(l.b, on ? 1 : dim ? .13 : l.hot ? .8 : .45, 9); const bx = cx + q.ux * r * 1.12, by = cy + q.uy * r * 1.12, at = u => { const v = 1 - u; return [v * v * q.sx + 2 * v * u * bx + u * u * q.x, v * v * q.sy + 2 * v * u * by + u * u * q.y]; }, al = l.b * Math.min(1, l.p * 1.6);
      const ink = on ? paint.accent : l.hot ? paint.hot : paint.line, bare = look.lines === 'none'; if (!bare) { g.strokeStyle = `rgba(${ink},${al})`; g.lineWidth = on ? 1.5 : 1; if (look.lines === 'dashed') g.setLineDash([2.5, 6]); g.beginPath(); g.moveTo(q.sx, q.sy); for (let i = 1; i <= 18; i++) g.lineTo(...at(i / 18 * l.p)); g.stroke(); g.setLineDash([]); }
      const dot = (x, y, s, o) => { g.fillStyle = `rgba(${ink},${o})`; g.beginPath(); g.arc(x, y, s, 0, 6.3); g.fill(); }; dot(q.sx, q.sy, on ? 4 : 3, Math.min(1, al * 1.5)); dot(...at(l.p), on ? 3 : 2, Math.min(1, al * 1.4));
      if (!still && !bare && l.p > .97 && !dim) { const u = (this.t * (on ? .6 : l.hot ? .34 : .15) + l.ph) % 1; dot(...at(u), 1.7, Math.sin(u * Math.PI)); }
    }
    if (!still) this.raf = requestAnimationFrame(t => this.frame(t));
  }
}
