// Машины потока: тот же кузов, что и у игрока, но собранный в десяток кусков. Колёса крутятся и поворачивают прямо в шейдере
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {BUILD,mkWheel} from './cars.js';
import {SPECS} from './specs.js';
import {Q,materials} from './carkit.js';
import {lacquer} from './gloss.js';
const PI=Math.PI;
// ночью чужой кузов не засвечивает экран под фарами
export const BNT={value:0};
// цвета как на настоящих улицах: в основном белые, чёрные, серые и серебристые
const RC=[0xe9e9e6,0xe4e5e3,0xdfe0dd,0xe9e9e6,0x0e0f11,0x121417,0x15181b,0x0e0f11,0x4a4f54,0x5d6267,0x3a3e43,0xa9afb3,0xb7bcbf,0x9aa0a5,0xa9afb3,0x1b2c4a,0x24406b,0x0f2f6b,0x7c1414,0x8d1a16,0x4f0f1a,0x8f8571,0x6f6555,0x1d3327,0x3d2f26];
const h=n=>{n=Math.sin(n*127.1+3.7)*43758.5453;return n-Math.floor(n)};
export const botColor=i=>RC[h(i)*RC.length|0];
// обычные машины города и редкие спортивные
const USUAL=['iskrag','knyaz','taiga','komets','karavan','voltx','zhuk','classic','sokol','burlak','iskra','ranger','barss'],SPORT=['dk1','orbita','komet','dk4'];
export const botId=i=>h(i*3.3+1)<.02?SPORT[i%SPORT.length]:USUAL[(i*5+(i/USUAL.length|0))%USUAL.length];
// номера: буквы, цифры и код Краснодарского края
const L='АВЕКМНОРСТУХ';let PL=[];
function plate(n){n%=28;if(PL[n])return PL[n];const c=document.createElement('canvas');c.width=512;c.height=112;const g=c.getContext('2d'),r=k=>h(n*17+k);g.fillStyle='#f4f4f0';g.fillRect(0,0,512,112);g.strokeStyle='#15171a';g.lineWidth=5;g.strokeRect(5,5,502,102);g.beginPath();g.moveTo(388,5);g.lineTo(388,107);g.stroke();g.fillStyle='#15171a';g.textAlign='center';g.textBaseline='middle';const l=k=>L[r(k)*12|0],d=k=>r(k)*10|0;g.font='700 66px "Arial Narrow",Arial,sans-serif';g.fillText(l(1),44,66);g.fillText(l(5)+l(6),326,66);g.font='700 92px "Arial Narrow",Arial,sans-serif';g.fillText(''+d(2)+d(3)+(1+d(4)%9),174,61);g.font='700 54px "Arial Narrow",Arial,sans-serif';g.fillText(['23','93','123','193','01'][r(7)*5|0],448,42);g.font='700 24px Arial,sans-serif';g.fillText('RUS',432,88);for(const[i,q]of['#f4f4f0','#2a4fa0','#c0281e'].entries()){g.fillStyle=q;g.fillRect(470,78+i*7,26,7)}const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return PL[n]=soft(new T.MeshStandardMaterial({map:t,roughness:.45}))}
// вращение колеса вокруг оси и поворот передних вокруг стойки
const VS='attribute vec4 wc;uniform vec2 uWh;void wh_(inout vec3 p,bool n){if(wc.w<.5)return;vec3 c=n?vec3(0.):wc.xyz;p-=c;if(wc.w<2.5){float s=sin(uWh.x),k=cos(uWh.x);p.yz=vec2(k*p.y-s*p.z,s*p.y+k*p.z);}if(wc.w>1.5){float s=sin(uWh.y),k=cos(uWh.y);p.xz=vec2(k*p.x+s*p.z,-s*p.x+k*p.z);}p+=c;}';
function wheels(m,U){const o=m.onBeforeCompile,k=m.customProgramCacheKey?.()||'';m.onBeforeCompile=s=>{o?.call(m,s);s.uniforms.uWh=U;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n'+VS).replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nwh_(objectNormal,true);').replace('#include <begin_vertex>','#include <begin_vertex>\nwh_(transformed,false);')};m.customProgramCacheKey=()=>'wh'+k;return m}
// мягкий предел яркости
function soft(m,lim=.55){const o=m.onBeforeCompile,k=m.customProgramCacheKey?.()||'';m.onBeforeCompile=s=>{o?.call(m,s);s.uniforms.uBn=BNT;s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform float uBn;').replace('#include <opaque_fragment>',`{float m_=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b)),l_=mix(30.,${lim.toFixed(2)},uBn);if(m_>l_)outgoingLight*=(l_+(m_-l_)/(1.+(m_-l_)*2.2))/m_;}\n#include <opaque_fragment>`)};m.customProgramCacheKey=()=>'sf'+lim+k;return m}
const SKIP=new Set(['thread','btn','grip','grip2','accent','piano','scr','gauge','belt','mirr','amb','clim','scr2','spk','pull','hose','copper','cap','refl','mat','leath','decor','decor2','inc','sins','accent2']);
const G={},M={};
// геометрия и общие материалы одной модели
function make(id,k){const key=id+k;if(G[key])return G[key];Q.k=k;Q.lc=.048;let d,mats;try{mats=materials(0xffffff);d=BUILD[id](mats)}finally{}
 const by={},tmp=new T.Matrix4,put=(m,wc)=>{const n=m.name,mt=m.material;if(!mt||SKIP.has(n))return;let g=m.geometry.clone();m.updateWorldMatrix(true,false);g.applyMatrix4(m.matrixWorld);if(m.matrixWorld.determinant()<0&&g.index){const a=g.index.array;for(let i=0;i<a.length;i+=3){const t=a[i];a[i]=a[i+1];a[i+1]=t}}const c=g.attributes.position.count;for(const q in g.attributes)if(!['position','normal','uv'].includes(q))g.deleteAttribute(q);if(!g.attributes.uv)g.setAttribute('uv',new T.BufferAttribute(new Float32Array(c*2),2));if(!g.index){const a=new Uint32Array(c);for(let i=0;i<c;i++)a[i]=i;g.setIndex(new T.BufferAttribute(a,1))}
  const b=n==='paint'||n==='glass'||n==='head'||n==='tail'?n:n==='drl'?'head':n==='lens'||n==='tlens'?'lens':n==='pnum'||n==='plate2'||n==='plate'&&mt.map?'plate':mt.map?'t_'+n:mt.metalness>.5?(mt.roughness<.3?'chr':'met'):mt.roughness<.35?'gls':'mat';
  const w=new Float32Array(c*4);if(wc)for(let i=0;i<c;i++)w.set(wc,i*4);g.setAttribute('wc',new T.BufferAttribute(w,4));if(!/^(paint|glass|head|tail|lens|plate|t_)/.test(b)){const a=new Float32Array(c*3),q=mt.color;for(let i=0;i<c;i++){a[i*3]=q.r;a[i*3+1]=q.g;a[i*3+2]=q.b}g.setAttribute('color',new T.BufferAttribute(a,3))}if(b.startsWith('t_'))M[key+b]=mt;(by[b]??=[]).push(g)};
 try{const root=new T.Group,parts=d.K.build(),sp=SPECS[id];for(const n in parts)root.add(parts[n]);if(d.K.spare)root.add(d.K.spare);if(d.sw)root.add(d.sw);root.updateMatrixWorld(true);root.traverse(o=>o.isMesh&&put(o,null));
  for(const w of sp.wheels){const g=mkWheel(mats,{R:w.R,w:w.w,...d.wheel}),o=new T.Group;if(w.x<0)g.rotation.y=PI;o.position.set(w.x,w.y,w.z);o.add(g);o.updateMatrixWorld(true);const spin=new Set;g.spin?.traverse(c=>spin.add(c));g.traverse(c=>{if(c.isMesh)put(c,[w.x,w.y,w.z,spin.has(c)?(w.steer?2:1):w.steer?3:0])})}
  // водитель: голова, волосы, плечи
  if(d.eye){const[x,y,z]=d.eye,P=(g,c,X,Y,Z,sx=1,sy=1,sz=1)=>{g.scale(sx,sy,sz);g.translate(X,Y,Z);const me=new T.Mesh(g,new T.MeshStandardMaterial({color:c,roughness:.8}));me.name='mat_';put(me,null)};const e=Object.keys(SPECS).indexOf(id);P(new T.SphereGeometry(.1,14,12),0xb98a6c,x,y+.0,z-.02,.86,1.12,.98);P(new T.SphereGeometry(.108,14,10,0,PI*2,0,PI*.55),[0x1c1512,0x3a2a1c,0x6b5a48][e%3],x,y+.022,z-.035,.90,1.1,1.0);P(new T.CylinderGeometry(.05,.055,.10,10),0xb98a6c,x,y-.13,z-.03);P(new T.SphereGeometry(.2,16,12),[0x3f4a57,0x7a2f2a,0x2b3a2e,0x8a8d90][e%4],x,y-.36,z-.05,1.1,1.05,.66);const B=(w,h_,d_,X,Y,Z,r=0)=>{const g=new T.BoxGeometry(w,h_,d_);g.rotateX(r);P(g,0x1b1c1f,X,Y,Z)};const ax=Math.max(.3,Math.abs(x));for(const s of[1,-1]){B(.48,.16,.50,s*ax,y-.72,z+.02);B(.46,.58,.13,s*ax,y-.36,z-.30,-.2);B(.24,.16,.09,s*ax,y-.01,z-.37,-.15)}if(!/^(burlak|burlakr|zhuk|dk|orbita|komet$)/.test(id)||id==='komets'){B(ax*2+.5,.16,.46,0,y-.72,z-.78);B(ax*2+.5,.55,.14,0,y-.38,z-1.08,-.25)}B(ax*2+.55,.26,.34,0,y-.40,z+.78)}
 }finally{Q.k=1;Q.lc=0}
 const out={size:d.size,spec:SPECS[id],geo:{}};for(const b in by){const g=out.geo[b]=mergeGeometries(by[b]);if(!b.startsWith('t_')&&b!=='plate')g.deleteAttribute('uv');g.computeBoundingSphere()}return G[key]=out}
const std=(o,p)=>new(p?T.MeshPhysicalMaterial:T.MeshStandardMaterial)(o);
// одна машина: группа с кусками, краска и лампы свои
export function botCar(id,i,k=.55){const S=make(id,k),g=new T.Group,U={value:new T.Vector2},c={g,U,size:S.size,spec:S.spec},A=(b,m,sh)=>{const me=new T.Mesh(S.geo[b],m);me.name=b;me.castShadow=!!sh;me.receiveShadow=true;g.add(me);return me};
 for(const b in S.geo){if(b==='paint'){const m=std({color:botColor(i),metalness:.42,roughness:.38,clearcoat:1,clearcoatRoughness:.03},1);lacquer(m,{flake:1,bot:1});m.side=T.DoubleSide;A(b,soft(m),1);c.paint=m}
  else if(b==='glass'){const m=std({color:0x0b1114,roughness:.04,transparent:true,opacity:.58,depthWrite:false});lacquer(m,{glass:1,bot:1});A(b,soft(m))}
  else if(b==='head')A(b,c.hd=soft(std({color:0xf2efe6,emissive:0xfff0d2,emissiveIntensity:.2,roughness:.3}),1.5));
  else if(b==='tail')A(b,c.tl=soft(std({color:0x8a100c,emissive:0xff2012,emissiveIntensity:0,roughness:.22}),.8));
  else if(b==='lens')A(b,M.lens??=soft(std({color:0xf4f8fa,roughness:.05,transparent:true,opacity:.28,depthWrite:false})));
  else if(b==='plate')A(b,plate(i*7+3));
  else if(b.startsWith('t_')){const q=M[id+k+b];A(b,q.userData.bt??=(()=>{const m=wheels(soft(std({map:q.map,normalMap:q.normalMap||null,color:q.color,roughness:q.roughness,metalness:q.metalness,alphaTest:q.alphaTest||0,side:q.side})),U);return m})())}
  else{const P={mat:{roughness:.78,metalness:0},gls:{roughness:.16,metalness:.15},met:{roughness:.36,metalness:.88},chr:{roughness:.12,metalness:1}}[b];const m=std({vertexColors:true,...P});if(b==='chr'||b==='gls')lacquer(m,{bot:1});A(b,wheels(soft(m),U),b==='mat'||b==='met')}}
 return c}
// заранее собрать модели, чтобы в дороге не было рывков
export async function warm(ids,step){let i=0;for(const id of ids){make(id,.55);step?.(++i/ids.length);await new Promise(r=>setTimeout(r,0))}}
export const usual=()=>USUAL.concat(SPORT);
