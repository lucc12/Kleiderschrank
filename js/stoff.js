// Lädt die simulierten Kleidungsstücke und baut das Stoffmaterial.
// Jedes Teil liegt in drei Zuständen vor (hängend, liegend, getragen); zwischen ihnen wird im Vertex-Shader überblendet.
import * as THREE from '../vendor/three.js';
import { hexRgb } from './farbe.js';

const roh = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
const formen = new Map();
let rauschen;

function rauschTextur() {
  const n = 256, d = new Uint8Array(n * n * 4), z = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const g = [0, 1, 2].map(k => { const m = [16, 64, 256][k], r = Float32Array.from({ length: m * m }, z); return (x, y) => { const u = x * m / n, v = y * m / n, i = u | 0, j = v | 0, a = u - i, b = v - j, q = (p, w) => r[((w + m) % m) * m + (p + m) % m]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; }; });
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4; for (let k = 0; k < 3; k++) d[o + k] = g[k](x, y) * 255; d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export async function ladeForm(art, basis) {
  if (formen.has(art)) return formen.get(art);
  const p = (async () => {
    const r = await fetch(`${basis}models/${art}.json`); if (!r.ok) throw new Error(`Modell ${art} fehlt (${r.status})`);
    const j = await r.json(), n = j.n, g = new THREE.BufferGeometry(), k = j.pos.length;
    const i16 = s => new Int16Array(roh(s)), i8 = s => new Int8Array(roh(s)), u8 = s => new Uint8Array(roh(s));
    const P = j.pos.map(i16), N = j.nrm.map(i8), A = j.ao.map(u8), mat = u8(j.mat);
    const pos = (q, name) => { const a = new Int16Array(n * 4); for (let i = 0; i < n; i++) { a[i * 4] = q[i * 3]; a[i * 4 + 1] = q[i * 3 + 1]; a[i * 4 + 2] = q[i * 3 + 2]; } g.setAttribute(name, new THREE.BufferAttribute(a, 4, true)); };
    pos(P[0], 'position'); pos(P[1 % k], 'pF'); pos(P[2 % k], 'pW');
    const nr = new Int8Array(n * 8), ao = new Uint8Array(n * 4), ai = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      for (let s = 0; s < 3; s++) { const q = N[s % k]; if (s < 2) { nr[i * 4 + s * 2] = q[i * 2]; nr[i * 4 + s * 2 + 1] = q[i * 2 + 1]; } else { nr[n * 4 + i * 4] = q[i * 2]; nr[n * 4 + i * 4 + 1] = q[i * 2 + 1]; } ao[i * 4 + s] = A[s % k][i * 2]; ai[i * 4 + s] = A[s % k][i * 2 + 1]; }
      ao[i * 4 + 3] = mat[i] * 16;
    }
    g.setAttribute('nA', new THREE.BufferAttribute(nr.subarray(0, n * 4).slice(), 4, true)); g.setAttribute('nB', new THREE.BufferAttribute(nr.subarray(n * 4).slice(), 4, true));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(n * 4), 4, true));
    g.setAttribute('aoO', new THREE.BufferAttribute(ao, 4, true)); g.setAttribute('aoI', new THREE.BufferAttribute(ai, 4, true));
    g.setAttribute('uvM', new THREE.BufferAttribute(new Int16Array(roh(j.uv)), 2, true)); g.setAttribute('uvA', new THREE.BufferAttribute(new Uint16Array(roh(j.at)), 2, true));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(roh(j.idx)), 1));
    let naht = null;
    if (j.top || art === 'pants' || art === 'shorts') { naht = await new THREE.TextureLoader().loadAsync(`${basis}models/${art}.png`); naht.colorSpace = THREE.NoColorSpace; naht.flipY = false; naht.anisotropy = 4; }
    return { art, g, c: new THREE.Vector3(...j.c), s: j.s, naht, meta: j };
  })();
  formen.set(art, p); return p;
}

const MU = { uni: 0, streifen: 1, karo: 2, melange: 3, denim: 4 }, ST = { jersey: 0, fleece: 1, strick: 2, oxford: 3, denim: 4, canvas: 5, leder: 6, rippe: 7, flanell: 8, twill: 9 };
const VKOPF = `
attribute vec4 pF,pW,nA,nB,aoO,aoI;attribute vec2 uvM,uvA;
uniform vec3 uC,uW,uSw1,uSw2;uniform float uS,uFlat,uT,uBias;varying vec2 vM,vA;varying vec2 vAo;varying float vMat;varying float vY;
vec3 okt(vec2 e){vec3 v=vec3(e,1.-abs(e.x)-abs(e.y));if(v.z<0.)v.xy=(1.-abs(v.yx))*vec2(v.x>=0.?1.:-1.,v.y>=0.?1.:-1.);return normalize(v);}
vec3 lage(){vec3 p=(position.xyz*uW.x+pF.xyz*uW.y+pW.xyz*uW.z)*uS+uC*(uW.x+uW.y+uW.z);
 float d=max(0.,-p.y);vec3 o=(uSw1*d+uSw2*d*d)*uW.x;p+=o;p.y+=dot(o,o)/(2.*d+.05);
 if(uFlat>0.){float a=sin(uT*7.+p.y*9.+p.x*5.),b=sin(uT*5.3+p.y*6.-p.x*11.);p.z+=(a*.6+b*.5)*uFlat*(.25+d);p.x+=b*uFlat*.35*d;}
 return p;}`;
const FKOPF = `
varying vec2 vM,vA;varying vec2 vAo;varying float vMat;varying float vY;
uniform vec3 uF1,uF2,uNaht,uTrim,uTinte;uniform int uMu,uSt;uniform float uPap,uTop,uHell;uniform vec4 uAr;uniform vec2 uPh;uniform sampler2D tNaht,tR;uniform vec2 uLos;
float zeile(float x,float w){float f=fwidth(x)+1e-6;return 1.-smoothstep(w-f*.5,w+f*.5+f*.2,abs(x));}
float fd(float freq,vec2 w){return 1.-smoothstep(.22,.55,max(w.x,w.y)*freq);}
vec2 fadenlauf(vec2 m){ if(uTop<.5)return m; vec2 a=vec2(abs(m.x),m.y),t=uAr.xy,p=uAr.zw,e=p-t;float s=(a.x-t.x)*(-e.y)+(a.y-t.y)*e.x; if(s>0.&&(a.x>p.x+.004||a.y>p.y-.01)){vec2 d=vec2(uPh.x,-uPh.y),q=vec2(-uPh.y,-uPh.x);a-=t;return vec2(dot(a,q)*sign(m.x)+.3,-dot(a,d)-.06);} return m;}`;
const FARBE = `
int mt=int(vMat*15.9375+.5);vec2 fm=fadenlauf(vM),fw=fwidth(vM);if(max(fw.x,fw.y)>.05)fw=vec2(.004);fw=vec2(max(fw.x,fw.y));
vec3 nt=texture2D(tNaht,vA).rgb;bool innen=!gl_FrontFacing;if(mt==5)innen=!innen&&false;
float dN=nt.r*.015,dG=(nt.g-.5)*.03,dP=(nt.b-.5)*.03;vec3 kol=uF1;float hoehe=0.;float glanz=.0;
vec4 r1=texture2D(tR,fm*2.1),r2=texture2D(tR,fm*vec2(9.,2.3)+.37),r3=texture2D(tR,fm*vec2(1.7,31.)*.6);
bool stoffTeil=mt==0||mt==5||mt==6||mt==11;
if(stoffTeil){
 if(uMu==1){float p=fract(fm.y/.0275),f=fw.x/.0275;float b=smoothstep(0.,f+.01,p)*(1.-smoothstep(.40,.40+f+.01,p));if(mt==0&&vM.y<-.075&&dG<0.)kol=mix(uF1,uF2,b);}
 if(uMu==2){vec2 q=fm/.092;vec2 a=abs(fract(q)-.5),f=vec2(fw.x/.092)+.004;vec2 br=1.-smoothstep(vec2(.17)-f,vec2(.17)+f,a);vec2 l=1.-smoothstep(vec2(.018)-f*.5,vec2(.018)+f,abs(a-.36));
  float tw=mix(.5,step(.5,fract((fm.x+fm.y)/.0032)),fd(312.,fw));kol=mix(uF1,uF2,.5*(br.x*tw*2.+br.y*(1.-tw)*2.)*.5+.32*br.x*br.y);kol=mix(kol,vec3(.88,.84,.76),(l.x+l.y)*.33);}
 if(uMu==3){float n=texture2D(tR,fm*vec2(23.,7.)).b*.6+texture2D(tR,fm*vec2(11.,29.)+.2).b*.4;kol=mix(uF1*.72,mix(uF1,uF2,.55),smoothstep(.28,.74,n));}
 if(uMu==4){float faser=texture2D(tR,fm*vec2(34.,1.6)).b*.55+texture2D(tR,fm*vec2(17.,.7)+.4).b*.45;float bein=smoothstep(.30,.0,abs(abs(vM.x)-.155)/ .22)*smoothstep(-.16,-.32,vM.y)*smoothstep(-.86,-.46,vM.y);
  float knie=.35*r1.r+.65;float weiss=(faser-.42)*.42+bein*.13*knie*uHell;weiss+=exp(-dN*dN/6e-6)*.22*r2.b*2.*uHell;kol=mix(uF1*.86,vec3(.50,.58,.68)*(.55+.45*uHell),clamp(weiss,0.,.72));if(innen)kol=mix(kol,vec3(.62,.66,.72),.55);}
 float g=1.;
 if(uSt==0){float x=fract(fm.x/.0016),v=fd(620.,fw);g=1.+(abs(x-.5)-.25)*.22*v;}
 if(uSt==1||uSt==8){g=.95+.10*texture2D(tR,fm*19.).b+.05*r1.g-.02;}
 if(uSt==2){vec2 q=fm/vec2(.0088,.0068);float x=fract(q.x)-.5;float y=q.y+abs(x)*1.25;float z=fract(y);float v=fd(150.,fw);float h=sin(3.1416*z)*cos(x*2.6);hoehe+=h*.0011*v;g=mix(.90,.66+.42*h,v)*(.94+.12*r1.g);}
 if(uSt==3){float v=fd(420.,fw);g=1.+v*.10*(step(.5,fract(fm.x/.0024))*step(.5,fract(fm.y/.0024))+(1.-step(.5,fract(fm.x/.0024)))*(1.-step(.5,fract(fm.y/.0024)))-.5)+.05*(r2.b-.5);}
 if(uSt==4||uSt==9){float v=fd(uSt==4?380.:460.,fw);float t=fract((fm.x*.62+fm.y)/(uSt==4?.0026:.0021));g=1.+v*(abs(t-.5)*2.-.5)*(uSt==4?.34:.16);}
 if(uSt==5){float v=fd(480.,fw);g=1.+v*.13*(sin(fm.x*2900.)*sin(fm.y*2900.))+.10*(r2.b-.5)+.06*(r1.g-.5);}
 if(uSt==7||mt==11){float x=vM.x/.0052;hoehe+=cos(x*6.2832)*.0010*fd(200.,fw);g=.80+.22*cos(x*6.2832)*fd(200.,fw)*.9;float y=fract(vM.y/.0045);g*=1.-.10*abs(y-.5)*fd(230.,fw);}
 kol*=g;
 if(mt==0||mt==5){
  float rp=smoothstep(-.0004,.0004,dG);if(rp>0.&&uTop>.5){float x=fm.x/.0046;if(vM.y>-.11&&abs(vM.x)<.12)x=atan(vM.x,vM.y+.02)*24.;float c=cos(x*6.2832)*fd(230.,fw);kol*=mix(1.,.87+.15*c,rp);hoehe+=c*.0007*rp;}
  float ga=exp(-dG*dG/9e-7)*step(-.014,dG);kol*=1.-.30*ga;
  float fu=exp(-dN*dN/1.6e-6);kol*=1.-.34*fu;hoehe-=fu*.0011;
  float ka=smoothstep(-.0034,0.,dP)*(1.-smoothstep(0.,.0006,dP));kol*=1.-.42*ka;hoehe+=smoothstep(-.0004,.0010,dP)*.0016;kol*=1.+.035*smoothstep(0.,.001,dP);
  float na=max(zeile(dN-.0040,.00042),uSt==4||uSt==5||uSt==9?zeile(dN-.0090,.00042):0.)*step(.0008,dN)*step(dN,.0138);na=max(na,max(zeile(dP-.0030,.00042),uSt==4||uSt==5?zeile(dP-.0080,.00042):0.)*step(.001,dP));
  if(uSt==4||uSt==5||uSt==9||uSt==3||uSt==8||uSt==0){float s=smoothstep(.18,.30,abs(fract((vM.x+vM.y)/.0036)-.5));s=mix(.62,s,fd(280.,fw));kol=mix(kol,uNaht,na*s*(uSt==0?.35:.85));kol*=1.-.0*na;}
  else if(uSt==1)kol*=1.-.16*na;
 }
 if(innen){kol*=.90;}
}
if(mt==1){kol=uTrim;glanz=.35;} if(mt==2){kol=vec3(.62,.60,.56);glanz=.6;} if(mt==3){kol=uSt==6?uTrim:uF2;} if(mt==4){kol=vec3(.93,.92,.88);float x=vM.x*1.6,y=vM.y*1.6;kol*=1.-.72*step(.16,x)*step(x,.84)*step(.42,y)*step(y,.60)*step(.35,fract(x*8.));} if(mt==10){kol=vec3(.46,.27,.15)*(.9+.2*r1.g);glanz=.1;}
if(mt==7){kol=uTrim;glanz=.06;} if(mt==8){kol=uF2;} if(mt==9){kol=uF2*(.75+.35*step(.5,fract(vM.y/.0028)));}
if(uSt==6&&mt==0){kol*=.95+.10*texture2D(tR,vM*14.).g;glanz=.16;}
float pap=uPap*(1.-smoothstep(-.0012,.0012,vM.x+.22*(vM.y+.36)));if(uPap>0.&&mt!=0&&mt!=5&&mt!=6)pap=uPap*step(vM.x,0.);if(pap<.5&&uPap>0.&&stoffTeil){float kr=abs(vM.x+.22*(vM.y+.36));kol=mix(kol,vec3(.95),exp(-kr*kr/1.4e-6)*.8);}
if(uPap>0.){float hz=exp(-dN*dN/9e-7)*step(.32,fract((vM.x+vM.y)/.017));float r=max(hz,exp(-dG*dG/6e-7)*.8*uTop);r=max(r,exp(-dP*dP/6e-7)*.8);vec3 pa=vec3(.90,.885,.84)*(.965+.05*r1.g+.03*r2.b);if(mt==7||mt==9||mt==8)pa*=.93;pa=mix(pa,uTinte,r*.85*(stoffTeil?1.:0.));if(mt==1||mt==2||mt==3)pa=mix(pa,uTinte,.55);kol=mix(kol,pa,pap);glanz*=1.-pap;}
diffuseColor.rgb=kol;`;
const HOECKER = `
{vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),R1=cross(sy,normal),R2=cross(normal,sx);float de=dot(sx,R1)*(gl_FrontFacing?1.:-1.);vec2 dh=vec2(dFdx(hoehe),dFdy(hoehe));dh*=1.-smoothstep(.0008,.003,length(dh));vec3 gr=sign(de)*(dh.x*R1+dh.y*R2);normal=normalize(abs(de)*normal-gr);}`;

const leer = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; })();
const srgb = h => new THREE.Color().setRGB(...hexRgb(h), THREE.SRGBColorSpace);

export function stoffMaterial(form, u) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + VKOPF)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(okt(nA.xy)*uW.x+okt(nA.zw)*uW.y+okt(nB.xy)*uW.z);')
      .replace('#include <begin_vertex>', 'vec3 transformed=lage();vM=uvM*1.6;vA=uvA;vAo=vec2(dot(aoO.xyz,uW),dot(aoI.xyz,uW))/max(.001,uW.x+uW.y+uW.z);vMat=aoO.w;vY=transformed.y;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nif(uBias>0.){vec4 q=projectionMatrix*vec4(mvPosition.xy,mvPosition.z+uBias,1.);gl_Position.z=q.z/q.w*gl_Position.w;}');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + FKOPF)
      .replace('#include <color_fragment>', FARBE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(1.,.42,glanz);')
      .replace('#include <normal_fragment_maps>', HOECKER)
      .replace('#include <aomap_fragment>', 'float ao=gl_FrontFacing?vAo.x:vAo.y;ao=mix(1.,ao,.92);reflectedLight.indirectDiffuse*=ao;reflectedLight.directDiffuse*=mix(1.,ao,.45);reflectedLight.directSpecular*=glanz*1.4*ao;reflectedLight.indirectSpecular*=0.;')
      .replace('#include <opaque_fragment>', 'float rd=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);outgoingLight+=diffuseColor.rgb*rd*(uSt==1||uSt==2||uSt==8||uSt==7?.42:.16)*ao*(1.-glanz);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'stoff';
  return m;
}
export function schattenMaterial(u) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + VKOPF).replace('#include <begin_vertex>', 'vec3 transformed=lage();vM=uvM;vA=uvA;vAo=vec2(0.);vMat=0.;vY=0.;'); };
  m.customProgramCacheKey = () => 'schatten'; return m;
}
export function stoffUniformen(form) {
  rauschen ||= rauschTextur();
  const j = form.meta, ph = (j.phi || 0) * Math.PI / 180, v = x => ({ value: x });
  return {
    uC: v(form.c), uS: v(form.s), uW: v(new THREE.Vector3(1, 0, 0)), uSw1: v(new THREE.Vector3()), uSw2: v(new THREE.Vector3()), uFlat: v(0), uT: v(0), uBias: v(0),
    uF1: v(new THREE.Color()), uF2: v(new THREE.Color()), uNaht: v(new THREE.Color()), uTrim: v(new THREE.Color()), uTinte: v(srgb('#3d4a55')), uMu: v(0), uSt: v(0), uPap: v(0), uTop: v(j.top ? 1 : 0), uHell: v(1),
    uAr: v(j.top ? new THREE.Vector4(...j.tip, ...j.pit) : new THREE.Vector4()), uPh: v(new THREE.Vector2(Math.sin(ph), Math.cos(ph))),
    tNaht: v(form.naht || leer), tR: v(rauschen), uLos: v(new THREE.Vector2()),
  };
}
export function faerbe(u, t) {
  const a = srgb(t.farbe), hell = a.r * .3 + a.g * .6 + a.b * .1; u.uF1.value.copy(a); u.uF2.value.copy(srgb(t.farbe2 || '#ffffff'));
  u.uMu.value = MU[t.muster] ?? 0; u.uSt.value = ST[t.stoff] ?? 0; u.uPap.value = t.luecke ? 1 : 0; u.uHell.value = hell > .022 ? 1 : .16;
  // Nahtgarn: Kontrast bei Denim, sonst Ton in Ton
  if (t.muster === 'denim') u.uNaht.value.copy(srgb(t.farbe2)); else u.uNaht.value.copy(a).multiplyScalar(hell > .25 ? .72 : 1).lerp(new THREE.Color(1, 1, 1), hell > .25 ? 0 : .10);
  if (['sneaker', 'boot'].includes(t.art)) u.uTrim.value.copy(srgb(t.art === 'boot' ? '#17130f' : hell > .4 ? '#efeee8' : '#e6e3da')); else u.uTrim.value.copy(hell > .3 ? srgb('#efece2') : a.clone().multiplyScalar(.55).lerp(srgb('#2a211b'), .5));
}
