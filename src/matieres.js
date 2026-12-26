// Matières : déformation sur la carte graphique (rotation autour de centres optimisés), fibres musculaires, os, organes. Aucune image à charger.
import * as THREE from 'three';
import { etatTex, TEX } from './donnees.js';

const bruit3D = (() => {
  const d = new Uint8Array(64 ** 3); let x = 1234567; for (let i = 0; i < d.length; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; d[i] = x & 255; }
  const t = new THREE.Data3DTexture(d, 64, 64, 64); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
})();
// ------------------------------------------------------------------ chirurgie : 12 opérations (incisions, tractions, fragments déplacés) lues par la carte graphique
const OPS = new Float32Array(68 * 12 * 4); export const opsTex = new THREE.DataTexture(OPS, 68, 12, THREE.RGBAFormat, THREE.FloatType); opsTex.needsUpdate = true;
export function ecrisOp(k, o) {
  const b = k * 272, R = o?.relief; if (!o) OPS.fill(0, b, b + 272); else { const t = o.type; OPS.set([...o.O.toArray(), o.H || 1, ...o.T.toArray(), o.w || 0, ...o.B.toArray(), o.R, ...o.N.toArray(), o.leve || 0, ...(t === 2 ? o.quat : o.c), o.q[0], o.q[1], o.q[2], t, o.d0, o.d1, o.mini ?? .6, o.plat || 0, R?.F || 1, R?.S || 1, R ? 1 : 0, o.enfonce || 0], b); OPS.set(o.profil, b + 32); if (R) { OPS.set(R.h, b + 96); OPS.set([...R.O.toArray(), 0, ...R.T.toArray(), 0, ...R.N.toArray(), 0], b + 256); } } opsTex.needsUpdate = true;
}
export const commun = { uChir: { value: 0 }, uOps: { value: opsTex }, uOs: { value: null }, uEtat: { value: etatTex }, uBruit: { value: bruit3D }, uSport: { value: 0 }, uGonfle: { value: 1 }, uTemps: { value: 0 }, uChoc: { value: 0 }, uChamp: { value: null }, uChT: { value: new THREE.Vector3(1, 1, 1) }, uChA: { value: [] }, uChB: { value: [] }, uChN: { value: [] }, uChO: { value: [] } };
let NC = 12;
/** Champs de distance aux os (champs.py) : muscles et ligaments sont repoussés à la surface de l'os quand un mouvement les ferait entrer dedans. */
export function champs(d, noms) {
  const s = atob(d.data), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); const [x, y, z] = d.taille, t = new THREE.Data3DTexture(u, x, y, z); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  commun.uChamp.value = t; commun.uChT.value.set(x, y, z); const G = Object.entries(d.champs); NC = G.length;
  commun.uChA.value = G.map(([, c]) => new THREE.Vector4(...c.lo, c.h)); commun.uChB.value = G.map(([, c]) => new THREE.Vector4(...c.o, c.sym ? 1 : 0)); commun.uChN.value = G.map(([k, c]) => new THREE.Vector4(...c.n, c.sat));
  commun.uChO.value = G.map(([k, c]) => c.sym ? new THREE.Vector2(noms.indexOf(k), noms.indexOf(k)) : new THREE.Vector2(noms.indexOf(k + '.l'), noms.indexOf(k + '.r')));
}

/** Chaque sommet tourne autour d'un centre calculé d'avance (Le et Hodgins, 2016) : ni pincement comme un mélange de matrices, ni gonflement comme des quaternions duaux. */
export const VERTEX = n => /* glsl */`
uniform vec4 uOs[${n * 2}];uniform sampler2D uEtat;uniform float uGonfle;
attribute vec4 aOs;attribute vec4 aPoids;attribute vec4 aAux;attribute float aId;attribute vec3 aCentre;
varying vec3 vR;varying vec2 vAux;varying vec4 vE;
vec3 gP,gN;
vec3 tourne(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
attribute vec4 aChoc;uniform float uChoc;uniform highp sampler3D uChamp;uniform vec3 uChT;uniform vec4 uChA[${NC}],uChB[${NC}],uChN[${NC}];uniform vec2 uChO[${NC}];
float champ(int g,vec3 l){vec3 u=(l-uChA[g].xyz)/uChA[g].w;if(any(lessThan(u,vec3(0.)))||any(greaterThan(u,uChN[g].xyz-1.)))return uChN[g].w;return (textureLod(uChamp,(u+uChB[g].xyz+.5)/uChT,0.).r*2.-1.)*uChN[g].w;}
void repousse(int g,vec3 repos){
 bool sy=uChB[g].w>.5;float sg=repos.x<0.?-1.:1.;int o=int((sg<0.?uChO[g].y:uChO[g].x)+.5);vec4 q=uOs[o*2];vec3 t=uOs[o*2+1].xyz,l=tourne(vec4(-q.xyz,q.w),gP-t);
 float s=sy?(l.x<0.?-1.:1.):sg;l.x*=s;float m=min(champ(g,vec3(abs(repos.x),repos.yz)),g>0?.0012:aChoc.z>.5?.028:.003),d=champ(g,l);if(d>=m)return;
 float h=uChA[g].w;vec3 e=vec3(h,0.,0.),r=vec3(champ(g,l+e)-champ(g,l-e),champ(g,l+e.yxz)-champ(g,l-e.yxz),champ(g,l+e.yzx)-champ(g,l-e.yzx));float k=length(r);if(k<1e-6)return;
 l+=r/k*(m-d);l.x*=s;gP=tourne(q,l)+t;}
attribute vec2 aBord;uniform float uChir;uniform highp sampler2D uOps;varying vec2 vSoin;
#define OP(i) texelFetch(uOps,ivec2(i,k),0)
float profil(int k,float u){float x=clamp(u*.5+.5,0.,1.)*63.;int i=min(62,int(x)),j=i+1;return mix(OP(8+i/4)[i%4],OP(8+j/4)[j%4],x-float(i));}
/** Hauteur de la peau autour de la plaie (9 × 17 relevés) : les berges glissent le long du corps au lieu de partir tout droit. */
float releve(int k,int n){return OP(24+n/4)[n%4];}
float relief0(int k,vec2 G,float s,float f){float x=clamp(s/G.y*.5+.5,0.,1.)*8.,y=clamp(f/G.x*.5+.5,0.,1.)*16.;int i=min(7,int(x)),j=min(15,int(y)),a=i*17+j;x-=float(i);y-=float(j);return mix(mix(releve(k,a),releve(k,a+1),y),mix(releve(k,a+17),releve(k,a+18),y),x);}
bool est(float a,int k){return abs(abs(a)-float(k))<.5;}
/** Même calcul que deplace() dans coupe.js : berges écartées, organe tiré, fragment déplacé. */
void opere(inout vec3 p,inout vec3 n,int m){vec3 d=vec3(0.);int m2=0;
 for(int k=0;k<12;k++){if(((m>>k)&1)==0)continue;vec4 O=OP(0),A=OP(1),B=OP(2),N=OP(3),C=OP(4),Q=OP(5),D=OP(6);vec3 r=p-O.xyz;int ty=int(Q.w+.5);
  if(ty==1){float x=B.w>0.?max(0.,1.-dot(r,r)/(B.w*B.w)):1.;d+=A.xyz*x*x;continue;}
  if(ty==2){m2|=1<<k;continue;}
  float s=dot(r,A.xyz),u=s/O.w,c=clamp(s,-O.w,O.w),f=dot(r,B.xyz)-(C.x+c*(C.y+c*(C.z+c*C.w))),h=Q.x+c*(Q.y+c*Q.z)-dot(r,N.xyz),pr=profil(k,u)*max(0.,1.-max(0.,abs(u)-1.)*1.5);
  float g=est(aBord.x,k+17)?0.:est(aBord.x,k+1)?sign(aBord.x):est(aBord.y,k+1)?sign(aBord.y):f<0.?-1.:1.,q=max(0.,1.-max(0.,abs(f)-D.w)/(B.w-D.w)),z=clamp((h-D.x)/(D.y-D.x),0.,1.),pf=mix(1.,D.z,z*z*(3.-2.*z)),l=N.w*A.w*pr*exp(-abs(f)*180.)*pf;
  float e=g*A.w*pr*q*q*pf;d+=B.xyz*e+N.xyz*l*abs(g);vec4 G=OP(7);d-=N.xyz*(G.w*abs(e));if(G.z>.5&&abs(e)>1e-5){vec3 rt=OP(65).xyz,rn=OP(66).xyz,rb=cross(rn,rt),r0=p-OP(64).xyz,r1=r0+B.xyz*e;d+=rn*(relief0(k,G.xy,dot(r1,rt),dot(r1,rb))-relief0(k,G.xy,dot(r0,rt),dot(r0,rb)));}n+=B.xyz*(g*l*180.);}
 p+=d;n=normalize(n);
 if(m2>0)for(int k=0;k<12;k++){if(((m2>>k)&1)==0)continue;vec4 O=OP(0),N=OP(3),C=OP(4),D=OP(6);vec3 r=p-O.xyz;float s=dot(r,N.xyz),w=D.w>.5&&D.w<1.5?1.-smoothstep(D.x,D.y,s):1.;vec3 q=O.xyz+tourne(C,r)*(1.+N.w)+OP(1).xyz;if(D.w>1.5)q-=OP(2).xyz*D.y*max(0.,s-D.x);p=mix(p,q,w);n=normalize(mix(n,tourne(C,n),w));}}   // les morceaux déplacés d'un bloc emportent leurs coupes
void deforme(vec3 p,vec3 n){
 int id=int(aId+.5);vE=texelFetch(uEtat,ivec2(id%${TEX},id/${TEX}),0);vR=p;vAux=aAux.xy;vSoin=aAux.zw;
 if(uChir>.5){int m=int(vE.r*255.+.5)+256*int(vE.a*255.+.5);if(m>0)opere(p,n,m);}
 p+=n*aAux.y*.03*uGonfle*vE.r*(1.-aAux.x)*.16;                       // le ventre du muscle actif gonfle
 ivec4 o=ivec4(aOs+.5);vec4 r=uOs[o.x*2];
 if(aPoids.x>.995){gP=tourne(r,p)+uOs[o.x*2+1].xyz;gN=tourne(r,n);return;}
 vec3 c=(tourne(r,aCentre)+uOs[o.x*2+1].xyz)*aPoids.x;r*=aPoids.x;
 for(int k=1;k<4;k++){float w=aPoids[k];if(w>0.){vec4 q=uOs[o[k]*2];r+=q*w;c+=(tourne(q,aCentre)+uOs[o[k]*2+1].xyz)*w;}}
 r=normalize(r);gP=tourne(r,p-aCentre)+c;gN=tourne(r,n);
 if(uChoc>.5&&aChoc.x>.5){int a=int(aChoc.x+.5)-1,b=int(aChoc.y+.5)-1;for(int i=0;i<2;i++){repousse(a,vR);if(b>=0)repousse(b,vR);}}
}
`;
/** aChoc.w - 1 : rang de la couche. Une nappe superficielle est rapprochée de la caméra de quelques millimètres (profondeur seulement), pour que deux muscles qui glissent l'un sur l'autre ne se mélangent pas. */
/** En chirurgie, tout sauf la peau (vE.g = .8) recule de 2,5 mm en profondeur : une berge qui glisse sur un relief garde le dessus. */
const RANG = '{float rk=aChoc.w>8.5?1.:uChoc>.5?max(0.,aChoc.w-1.):0.;if(uChir>.5&&vE.g>.9)rk-=1.7;if(rk!=0.){vec4 b=projectionMatrix*vec4(mvPosition.xyz*(1.-rk*.0015/length(mvPosition.xyz)),1.);gl_Position.z=b.z/b.w*gl_Position.w;}}';
const BRUIT = /* glsl */`
uniform highp sampler3D uBruit;uniform float uSport,uOpac;uniform vec3 uCoupe;
varying vec3 vR;varying vec2 vAux,vSoin;varying vec4 vE;uniform float uChir;
float bruit(vec3 x){vec3 i=floor(x),f=x-i;f=f*f*(3.-2.*f);return texture(uBruit,(i+f+.5)/64.).r;}
float net(vec3 p){return 1.-smoothstep(.25,.9,length(fwidth(p)));}
vec3 relief(vec3 n,float h,float a){vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition);vec3 r1=cross(dy,n),r2=cross(n,dx);
 float det=dot(dx,r1);vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);
 a*=smoothstep(.05,.45,abs(dot(n,normalize(vViewPosition))));vec3 r=abs(det)*n+a*g;float l=dot(r,r);return l>1e-24?r/sqrt(l):n;}
/** Graisse sous-cutanée : lobules arrondis, sans arête vive. Le quatrième canal donne le relief. */
vec4 graisse(vec3 x){vec3 p=x*360.+1.1*vec3(bruit(x*210.),bruit(x*210.+9.),bruit(x*210.+21.)),i=floor(p),f=p-i;float s=0.,w=0.,id=0.;for(int a=0;a<27;a++){vec3 o=vec3(a%3,(a/3)%3,a/9)-1.,q=(i+o+.5)/64.;vec3 h=vec3(texture(uBruit,q).r,texture(uBruit,q+vec3(.27,.05,.14)).r,texture(uBruit,q+vec3(.09,.46,.64)).r);vec3 d=o+h*.8+.1-f;float e=exp(-9.*dot(d,d));s+=e;w+=e*e;id+=e*h.x;}
 float b=smoothstep(.35,1.,sqrt(w)/s),l=clamp(s*1.1,0.,1.);id/=s;return vec4(mix(vec3(.66,.36,.11),mix(vec3(.83,.56,.18),vec3(.94,.75,.36),id),.35+.65*b*l),b*l);}
/** Antiseptique (x) et sang (y) déposés sur les tissus. */
vec3 soin(vec3 c){float a=vSoin.x*(.75+.5*bruit(vR*60.)),s=smoothstep(.16,.62,vSoin.y*(.35+.8*bruit(vR*230.)+.55*bruit(vR*620.)));c=mix(c,c*vec3(1.05,.50,.16),clamp(a,0.,1.)*.85);return mix(c,vec3(.20,.004,.003),s*.92);}
vec3 sel(vec3 c){return mix(c,c*.25+vec3(.95,.42,.0),vE.b*.92);}
`;
let NOS = 71; export const nbOs = n => { NOS = n; };
function habille(m, coul, { fibre = false, emis = '' } = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, commun, m.userData.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERTEX(NOS) + (fibre ? 'attribute vec3 aFibre;varying vec3 vF;' : ''))
      .replace('#include <beginnormal_vertex>', 'deforme(position,normal);vec3 objectNormal=gN;' + (fibre ? 'vF=aFibre;' : ''))
      .replace('#include <begin_vertex>', 'vec3 transformed=gP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n' + RANG + '\nif(vE.g<.5)gl_Position=vec4(2.,2.,2.,1.);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + BRUIT + (fibre ? 'varying vec3 vF;' : ''))
      .replace('#include <color_fragment>', 'float hau=0.,rgh=.5,amp=0.;vec3 lueur=vec3(0.);\n' + coul + '\nif(uChir>.5){diffuseColor.rgb=soin(diffuseColor.rgb);rgh=mix(rgh,.16,smoothstep(.2,.7,vSoin.y));}diffuseColor.rgb=sel(diffuseColor.rgb);if(uChir<.5)diffuseColor.rgb*=1.-.55*vE.a;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rgh;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=relief(normal,hau,amp);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=lueur+vec3(.04,.015,.0)*vE.b;' + emis);
  };
  m.customProgramCacheKey = () => coul + fibre;
  return m;
}
const phys = (o = {}) => { const m = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, envMapIntensity: .8, ...o }); m.userData.u = { uOpac: { value: 1 } }; return m; };

export const muscle = () => habille(phys({ clearcoat: .22, clearcoatRoughness: .42, envMapIntensity: .72 }), /* glsl */`
 vec3 q=vF*100.;q.z=vF.z;
 vec3 p1=vec3(q.xy*5.,q.z*20.),p2=vec3(q.xy*17.,q.z*26.),p3=vec3(q.xy*46.,q.z*50.);
 float n2=net(p2),n3=net(p3),a=bruit(p1),b=mix(.5,bruit(p2),n2),c=mix(.5,bruit(p3),n3);
 float t=smoothstep(.32,.68,vAux.x+(b-.5)*.5+(a-.5)*.2),f=.45*b+.35*c+.2*a;
 vec3 chair=mix(vec3(.13,.020,.016),vec3(.42,.095,.068),f);
 chair=mix(chair,vec3(.66,.42,.33),.2*smoothstep(.62,.9,b));
 vec3 pale=mix(vec3(.30,.295,.30),vec3(.52,.505,.50),f);
 vec3 chaud=vE.r<.5?mix(vec3(.80,.50,.10),vec3(.95,.24,.02),vE.r*2.):mix(vec3(.95,.24,.02),vec3(.86,.012,.012),vE.r*2.-1.);
 vec3 actif=chaud*mix(.62,1.12,f);
 vec3 sport=mix(pale,actif,smoothstep(.03,.14,vE.r));
 chair=mix(chair,sport,uSport);
 vec3 tendon=mix(vec3(.58,.50,.40),vec3(.86,.81,.72),.5*b+.5*c);tendon=mix(tendon,vec3(.60,.59,.575)*mix(.85,1.1,f),uSport);
 diffuseColor.rgb=mix(chair,tendon,t);
 lueur=chaud*uSport*smoothstep(.05,.3,vE.r)*(1.-t)*(.10+.16*vE.r);
 hau=(b*.6+c*.4)*.0009;amp=mix(.72,.4,t);rgh=mix(.50,.34,t)+.12*(c-.5)+.12*uSport*(1.-vE.r);`, { fibre: true });

export const os = () => habille(phys({ clearcoat: .05, clearcoatRoughness: .6 }), /* glsl */`
 vec3 p1=vR*70.,p2=vR*420.,p3=vR*vec3(1500.,500.,1500.);
 float a=bruit(p1),b=mix(.5,bruit(p2),net(p2)),c=mix(.5,bruit(p3),net(p3));
 float dent=step(.75,vAux.x),t=(1.-dent)*smoothstep(.15,.35,vAux.x);
 vec3 o=mix(vec3(.60,.50,.36),vec3(.86,.79,.66),.5*a+.3*b+.2*c);
 diffuseColor.rgb=mix(mix(o,vec3(.62,.72,.76),t),vec3(.90,.87,.79),dent);
 hau=(b*.7+c*.3)*.0008*(1.-t)*(1.-dent);amp=.5;rgh=mix(mix(.62,.24,t),.18,dent);`);

export const ligament = () => habille(phys({ clearcoat: .2, clearcoatRoughness: .4 }), /* glsl */`
 vec3 p=vR*380.;float b=mix(.5,bruit(p),net(p)),k=smoothstep(.2,.4,vAux.x);
 diffuseColor.rgb=mix(mix(vec3(.62,.56,.44),vec3(.84,.80,.70),b),mix(vec3(.52,.64,.70),vec3(.66,.76,.80),b),k);hau=b*.0004;amp=.4;rgh=.42;`);
export const fascia = () => habille(phys({ clearcoat: .4, clearcoatRoughness: .3 }), /* glsl */`
 vec3 p=vR*vec3(260.,90.,260.);float b=mix(.5,bruit(p),net(p));if(vAux.x>.5){vec4 g=graisse(vR*.8);float v=smoothstep(.62,.80,bruit(vR*vec3(70.,38.,70.)+bruit(vR*150.)*1.6));diffuseColor.rgb=mix(g.rgb*vec3(1.,.96,.80),vec3(.52,.06,.045),v*.34);hau=g.a*.0010;amp=.45;rgh=.30;}   // épiploon : tablier de graisse
 else if(vAux.x>.2){float v=1.-smoothstep(.0,.035,abs(bruit(vR*75.+bruit(vR*160.))-.5));diffuseColor.rgb=mix(mix(vec3(.60,.57,.55),vec3(.74,.72,.70),b),vec3(.55,.12,.10),v*.5);hau=b*.0003;amp=.4;rgh=.3;}   // dure-mère : blanc nacré, petits vaisseaux
 else{diffuseColor.rgb=mix(vec3(.66,.61,.55),vec3(.88,.85,.80),b);hau=b*.0003;amp=.35;rgh=.36;
  if(uChir>.5){float k=mix(.5,bruit(vR*vec3(900.,130.,900.)),net(vR*vec3(900.,130.,900.))),r=bruit(vR*55.);diffuseColor.rgb=mix(vec3(.40,.25,.21),vec3(.62,.49,.44),.45*b+.35*k+.3*r-.05);hau=(b*.4+k*.6)*.0004;amp=.5;rgh=.27;}}`);
export const insertion = () => habille(phys({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), `diffuseColor.rgb=mix(vec3(.78,.06,.04),vec3(.03,.20,.62),step(.5,vAux.x));rgh=.6;`);
export const uni = (c1, c2, r = .35, ech = 300) => habille(phys({ clearcoat: .35, clearcoatRoughness: .35 }), `
 vec3 p=vR*${ech.toFixed(1)};float b=mix(.5,bruit(p),net(p));diffuseColor.rgb=mix(vec3(${c1}),vec3(${c2}),b);hau=b*.0003;amp=.35;rgh=${r.toFixed(2)};`);
/** Organes : la couleur vient de la structure (stockée dans l'attribut aAux.z, voir organes()). */
export const organe = (cerveau = false) => {
  const m = habille(phys({ clearcoat: .45, clearcoatRoughness: .3 }), /* glsl */`
 vec3 p=vR*90.,p2=vR*420.;float a=bruit(p),b=mix(.5,bruit(p2),net(p2));vec3 base=vCoul;
 diffuseColor.rgb=base*mix(.72,1.18,.55*a+.45*b);hau=(a*1.6+b*.5)*.0005;amp=.45;rgh=.38;${cerveau ? 'if(uChir>.5){vec3 z=vR*62.+.8*vec3(bruit(vR*190.),bruit(vR*190.+7.),bruit(vR*190.+15.));float v1=1.-smoothstep(.0,.030,abs(bruit(z)-.5)),v2=1.-smoothstep(.0,.045,abs(bruit(z*2.7+3.)-.5));diffuseColor.rgb=mix(diffuseColor.rgb*vec3(1.02,.92,.88),vec3(.42,.035,.03),clamp(v1*.85+v2*.4,0.,.9));rgh=.22;hau+=v1*.0004;lueur=diffuseColor.rgb*vec3(.20,.09,.07);}' : ''}`);
  const av = m.onBeforeCompile; m.onBeforeCompile = s => { av(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aCoul;varying vec3 vCoul;').replace('#include <begin_vertex>', 'vCoul=aCoul;\n#include <begin_vertex>').replace('vec3 transformed=gP;', 'vCoul=aCoul;vec3 transformed=gP;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCoul;'); };
  m.customProgramCacheKey = () => 'organe' + cerveau; return m;
};
export const peau = () => habille(phys({ clearcoat: .08, clearcoatRoughness: .55, sheen: .35, sheenRoughness: .5, sheenColor: new THREE.Color(.9, .45, .35) }), /* glsl */`
 vec3 p1=vR*14.,p2=vR*160.,p3=vR*900.;float a=bruit(p1),b=mix(.5,bruit(p2),net(p2)),c=mix(.5,bruit(p3),net(p3)),o=step(.5,vAux.x);
 diffuseColor.rgb=mix(mix(vec3(.60,.355,.265),vec3(.76,.50,.39),.5*a+.3*b+.2*c),vec3(.82,.62,.56),o);hau=(b*.35+c*.65)*.00035*(1.-o);amp=.6;rgh=mix(.56,.25,o);
 if(uChir>.5&&!gl_FrontFacing){vec4 g=graisse(vR);diffuseColor.rgb=g.rgb;hau=g.a*.0009;rgh=.36;}`);

/** Parois d'une plaie : aCoul donne la teinte, aAux.x le tissu (0 graisse et derme, 1 muscle, 2 os, 3 organe ou fascia). */
export const paroi = () => { const m = habille(phys({ clearcoat: .22, clearcoatRoughness: .4, envMapIntensity: .55 }), /* glsl */`
 int ty=int(vAux.x*255.+.5);vec3 c=vCoul;float a=bruit(vR*140.),b=bruit(vR*520.),d=mix(.5,bruit(vR*1500.),net(vR*1500.));
 if(ty==0){vec4 q=graisse(vR);float g=smoothstep(.0,1.,vAux.y);c=mix(c*(.85+.3*b),q.rgb,g);hau=mix(b*.0002,q.a*.0009,g);rgh=.36;}
 else if(ty==1){vec3 v=vR*vec3(700.,700.,700.);float f=bruit(v)*.6+bruit(v*2.1)*.4;c*=.62+.75*f;hau=f*.0006;rgh=.36;}
 else if(ty==2){float t=vAux.y,s=bruit(vR*1100.)*.6+bruit(vR*2300.)*.4;c=mix(vec3(.90,.84,.70),mix(vec3(.40,.07,.05),vec3(.86,.62,.46),smoothstep(.42,.60,s)),t);hau=s*.0009*t;rgh=.42;}
 else {c*=.8+.4*b;hau=b*.0003;rgh=.32;}
 diffuseColor.rgb=c;lueur=c*vec3(.16,.075,.05)*(1.-smoothstep(.2,.7,vSoin.y));amp=ty==0?.38:.6;`); const av = m.onBeforeCompile; m.onBeforeCompile = s => { av(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aCoul;varying vec3 vCoul;').replace('vec3 transformed=gP;', 'vCoul=aCoul;vec3 transformed=gP;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCoul;'); }; m.customProgramCacheKey = () => 'paroi'; return m; };

/** Ombres portées et passe de profondeur : même déformation, aucune couleur. */
export function profondeur(ombre) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  if (!ombre) { m.colorWrite = false; }
  m.onBeforeCompile = s => { Object.assign(s.uniforms, commun);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERTEX(NOS)).replace('#include <begin_vertex>', 'deforme(position,normal);vec3 transformed=gP;').replace('#include <project_vertex>', '#include <project_vertex>\n' + (ombre ? '' : RANG) + '\nif(vE.g<.5)gl_Position=vec4(2.,2.,2.,1.);');
  };
  m.customProgramCacheKey = () => 'profondeur' + ombre; return m;
}
/** Sélection : écrit la position au repos, le numéro de structure et la position affichée dans deux images d'un pixel. */
export function pointeur() {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...commun }, vertexShader: '#include <common>\n' + VERTEX(NOS) + 'flat varying float vId;varying vec3 vM;void main(){deforme(position,normal);vId=aId;vM=gP;vec4 mvPosition=modelViewMatrix*vec4(gP,1.);gl_Position=projectionMatrix*mvPosition;' + RANG + 'if(vE.g<.5)gl_Position=vec4(2.,2.,2.,1.);}',
    fragmentShader: 'varying vec3 vR,vM;flat varying float vId;layout(location=0) out vec4 oRepos;layout(location=1) out vec4 oMonde;void main(){oRepos=vec4(vR,vId+1.);oMonde=vec4(vM,1.);}' });
}
