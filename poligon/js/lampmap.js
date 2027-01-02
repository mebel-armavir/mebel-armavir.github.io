// Свет уличных фонарей одной картой вокруг камеры: 256x256, 320x320 м. Ложится на всё сразу: дорогу, стены, деревья, машины.
// Карта едет к материалам через гнездо текстуры прожектора (его three.js и так раздаёт всем освещаемым материалам)
import * as T from 'three';
import './env.js';
const N=256,S=320,TX=S/N,RK=26,H=T.DataUtils.toHalfFloat;
// прожектор в игре один — фары: вплотную к стене или столбу они не выжигают картинку
{const C=T.ShaderChunk;C.lights_pars_begin=C.lights_pars_begin.replace('	return distanceFalloff;','	return distanceFalloff*mix(.20,1.,smoothstep(1.5,13.,lightDistance));');let k=C.lights_fragment_begin;k=k.replace('#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )','#if 0');
k=k.replace('#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )',`#if ( NUM_SPOT_LIGHT_MAPS > 0 ) && defined( RE_Direct )
{vec4 m0_=texelFetch(spotLightMap[0],ivec2(0,0),0),m1_=texelFetch(spotLightMap[0],ivec2(1,0),0);if(m1_.w>0.){vec3 wp_=cameraPosition+geometryPosition*mat3(viewMatrix);vec2 c_=(m0_.xy*1024.+m0_.zw)*16.,u_=(wp_.xz-c_)/${S}.+.5,b_=abs(u_-.5);if(max(b_.x,b_.y)<.485){vec4 l_=texture2D(spotLightMap[0],u_);if(l_.x>.0015){vec3 q_=l_.yzw/l_.x;vec3 d_=vec3(q_.x*128.+c_.x-wp_.x,q_.z*64.+m1_.y-wp_.y,q_.y*128.+c_.y-wp_.z);float up_=smoothstep(-1.5,1.,d_.y),e_=l_.x*up_*m1_.w*(1.-smoothstep(.40,.485,max(b_.x,b_.y)));d_.y=max(d_.y,.5);directLight.direction=normalize((viewMatrix*vec4(d_,0.)).xyz);directLight.color=vec3(1.,.72,.42)*e_*8.2;directLight.visible=true;vec3 s0_=reflectedLight.directSpecular;
#ifdef USE_CLEARCOAT
vec3 k0_=clearcoatSpecularDirect;
#endif
RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);reflectedLight.directSpecular=s0_+min(reflectedLight.directSpecular-s0_,vec3(.34));
#ifdef USE_CLEARCOAT
clearcoatSpecularDirect=k0_+min(clearcoatSpecularDirect-k0_,vec3(.28));
#endif
reflectedLight.indirectDiffuse+=material.diffuseColor*vec3(1.,.74,.46)*e_*.50;}}}}
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )`);C.lights_fragment_begin=k}
export class LampMap{constructor(head){this.f=new Float32Array(N*N*4);this.h=new Uint16Array(N*N*4);const t=this.t=new T.DataTexture(this.h,N,N,T.RGBAFormat,T.HalfFloatType);t.minFilter=t.magFilter=T.LinearFilter;t.generateMipmaps=false;t.needsUpdate=true;head.map=t;this.c=[1e9,1e9];this.on=-1;this.K=[]}
 // lamps: [x,y,z,всегда горит,_,off]
 update(cam,map,nt,dt){const q=Math.round(nt*20)/20,any=q>.02||map?.neon;if(!any){if(this.on!==0){this.on=0;this.h[7]=0;this.t.needsUpdate=true}return}
  this.w=(this.w||0)+dt;const far=Math.max(Math.abs(cam.x-this.c[0]),Math.abs(cam.z-this.c[1]))>26,chg=this.m!==map||this.n!==map.lamps.length||this.on!==q;if(!(far||(chg||this.w>3)&&this.w>.4))return;this.w=0;this.on=q;this.m=map;this.n=map.lamps.length;
  const cx=Math.round(cam.x/16)*16,cz=Math.round(cam.z/16)*16,cy=Math.round(cam.y),F=this.f.fill(0);this.c=[cx,cz];const x0=cx-S/2,z0=cz-S/2,R=Math.ceil(RK/TX);
  for(const l of map.lamps){if(l.off)continue;const px=(l[0]-x0)/TX-.5,pz=(l[2]-z0)/TX-.5;if(px<-R||pz<-R||px>N+R||pz>N+R)continue;const s=(l[3]?Math.max(q,.45)*.55:q)*(l[6]||1);if(s<.02)continue;const a=(l[0]-cx)/128,b=(l[2]-cz)/128,c=(l[1]-cy)/64,i=Math.round(px),j=Math.round(pz);for(let v=Math.max(1,j-R);v<=Math.min(N-1,j+R);v++)for(let u=Math.max(0,i-R);u<=Math.min(N-1,i+R);u++){const d2=((u-px)**2+(v-pz)**2)*TX*TX;if(d2>RK*RK)continue;const e=1+d2/52,w=s/(e*e)*(1-d2/(RK*RK)),k=(v*N+u)*4;F[k]+=w;F[k+1]+=w*a;F[k+2]+=w*b;F[k+3]+=w*c}}
  const h=this.h;for(let i=8;i<F.length;i++)h[i]=F[i]?H(F[i]):0;const X=cx/16,Z=cz/16,fx=Math.floor(X/1024),fz=Math.floor(Z/1024);h[0]=H(fx);h[1]=H(fz);h[2]=H(X-fx*1024);h[3]=H(Z-fz*1024);h[4]=0;h[5]=H(cy);h[6]=0;h[7]=H(1);this.t.needsUpdate=true}}
