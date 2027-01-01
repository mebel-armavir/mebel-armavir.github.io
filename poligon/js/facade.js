// Объёмные фасады. Ниша окна, рама, подоконник, лепнина и комната за стеклом считаются лучом в шейдере:
// при движении видны откосы, глубина и то, что внутри. Никаких нарисованных окон.
import * as T from 'three';
export const SUN={value:new T.Vector3(.4,.8,.3)},NIGHT={value:0};let signs={};
const f=x=>Number(x).toFixed(4),v2=(a,b)=>`vec2(${f(a)},${f(b)})`;
const SIGNS={ru:['ПРОДУКТЫ','АПТЕКА','КОФЕЙНЯ','ЦВЕТЫ','ПЕКАРНЯ','КНИГИ','ОПТИКА','БАРБЕРШОП','РЕСТОРАН','СПОРТТОВАРЫ','ОБУВЬ','МЕБЕЛЬ','ЗООМАГАЗИН','АВТОЗАПЧАСТИ','ПОДАРКИ','СУПЕРМАРКЕТ'],en:['MARKET','PHARMACY','COFFEE','FLOWERS','BAKERY','GOLD','OPTICS','BARBER','RESTAURANT','PERFUME','SHOES','FURNITURE','CARPETS','ELECTRONICS','GIFTS','SUPERMARKET']};
function signTex(l){if(signs[l])return signs[l];const c=document.createElement('canvas');c.width=2048;c.height=512;const g=c.getContext('2d'),C=[['#1f2a24','#f2eee2'],['#0f5a3c','#ffffff'],['#2b1d16','#f0d9b0'],['#efe7dc','#7a2f45'],['#5a3018','#ffe9c4'],['#20303e','#f4f1e8'],['#f1f1ee','#1b4a78'],['#131416','#e9e4d8'],['#3b1518','#f0cf96'],['#14324e','#ffffff'],['#e6e1d8','#22262a'],['#2e3a2c','#eee6cf'],['#dfe7dc','#2c5a3a'],['#8a1c16','#ffffff'],['#f2ead9','#8a4a1c'],['#b3241b','#ffffff']];SIGNS[l].forEach((t,i)=>{const x=i%4*512,y=(i>>2)*128;g.fillStyle=C[i][0];g.fillRect(x,y,512,128);g.fillStyle=C[i][1];g.textAlign='center';g.textBaseline='middle';let s=74;do{g.font=`${i%3===1?'600':'700'} ${s}px ${i%4===2?'Georgia,serif':'"Golos Text",Arial,sans-serif'}`;s-=4}while(g.measureText(t).width>440);g.fillText(t,x+256,y+67)});const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return signs[l]=t}
/* style: class — лепные наличники; plain — кирпич/панель с подоконником; ribbon — ленточные окна; glass — навесное стекло с рёбрами; shop — витрина */
export function facade(o,tex){const{style='plain',bw=3.3,fh=3,wall='stucco',col=0xffffff,win=[.27,.73,.24,.80],rec=.2,pr=.07,tile=3,lit=.45,depth=4.5,tint=[1,1,1],frame=[.93,.93,.9],refl=.10,lang='ru',mull=1,orn=[1.06,1.05,1.0]}=o;
 const m=new T.MeshStandardMaterial({map:tex('w_'+wall),normalMap:tex('w_'+wall+'_n',false),normalScale:new T.Vector2(.8,.8),color:col,roughness:.9,metalness:0});m.facade3=1;if(o.vc)m.vertexColors=true;const shop=style==='shop',glass=style==='glass',cls=style==='class',rib=style==='ribbon';
 const U={uNt:NIGHT,uSn:SUN,tSh:{value:shop?tex('shops'):null},tSg:{value:null}};if(shop)U.tSg.value=signTex(lang);
 m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;varying vec3 vWN;varying vec2 vC;').replace('#include <project_vertex>','#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;vWN=mat3(modelMatrix)*objectNormal;vC=uv*'+(shop?'vec2(4.,1.)':'4.')+';');
 s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vWP;varying vec3 vWN;varying vec2 vC;uniform float uNt;uniform vec3 uSn;${shop?'uniform sampler2D tSh,tSg;':''}
const vec2 CS=${v2(bw,fh)};const vec2 LO=${v2(win[0],win[2])};const vec2 HI=${v2(win[1],win[3])};
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(h1(i),h1(i+vec2(1,0)),u.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),u.x),u.y);}
float bxA(vec2 p,vec2 a,vec2 b,vec2 w){vec2 q=clamp((p-a)/w+.5,0.,1.)*clamp((b-p)/w+.5,0.,1.);return q.x*q.y;}
// лепнина и выступы поверх стены
float orn(vec2 c,vec2 w){vec2 p=fract(c),id=floor(c);${cls?`float k=mod(id.x+id.y,2.);float a=bxA(p,LO-vec2(.055,.03),HI+vec2(.055,.035),w)*(1.-bxA(p,LO,HI,w));a=max(a,bxA(p,vec2(LO.x-.085,LO.y-.065),vec2(HI.x+.085,LO.y-.028),w));float y=(p.y-HI.y-.035),t=.5-abs(p.x-.5)*2.2;a=max(a,k<.5?bxA(p,vec2(LO.x-.085,HI.y+.045),vec2(HI.x+.085,HI.y+.085),w):step(0.,y)*clamp((t*.20+.02-y)/w.y+.5,0.,1.)*step(LO.x-.085,p.x)*step(p.x,HI.x+.085));a=max(a,clamp((p.y-.955)/w.y+.5,0.,1.));return a;`:glass?`float q=abs(fract(c.x*2.)-.5);float a=clamp((q-.478)*.5/w.x+.5,0.,1.);return max(a,clamp((.012-abs(p.y-.24))/w.y+.5,0.,1.));`:shop?`return max(bxA(p,vec2(.035,.765),vec2(.965,.955),w),max(bxA(p,vec2(-.02,0.),vec2(.022,1.),w),bxA(p,vec2(.978,0.),vec2(1.02,1.),w)));`:rib?`return max(clamp((.018-abs(p.x-.5)+.0)/w.x+.5,0.,1.)*0.,bxA(p,vec2(0.,LO.y-.03),vec2(1.,LO.y),w));`:`return bxA(p,vec2(LO.x-.035,LO.y-.040),vec2(HI.x+.035,LO.y-.004),w);`}}
vec3 fN;float fR;float fG;vec3 fE;float fAO;`).replace('#include <color_fragment>','').replace('#include <map_fragment>',`
${o.vc?'diffuseColor.rgb*=pow(vColor.rgb,vec3(2.2));':''}
vec3 N_=normalize(vWN),T_=normalize(vec3(N_.z,0.,-N_.x)),V_=normalize(vWP-cameraPosition);float dz=max(-dot(V_,N_),.06);vec2 M_=clamp(vec2(dot(V_,T_),V_.y)/dz,-7.,7.);vec2 S_=M_/CS;
vec2 fw=max(fwidth(vC),vec2(1e-4)),w_=fw*1.1;float det=1.-smoothstep(.12,.42,max(fw.x,fw.y));
float pr_=${f(shop?.16:glass?.11:pr)}*det,re_=${f(rec)};vec2 c0=vC,c1=c0+S_*pr_,sd;{float cs_=dFdx(vC.x)*dFdx(dot(vWP,T_))+dFdy(vC.x)*dFdy(dot(vWP,T_));vec3 cc_=vWP-T_*(fract(vC.x)-.5)*CS.x*(cs_<0.?-1.:1.);sd=floor(cc_.xz/31.+.013);}
float o0=orn(c0,w_),o1=orn(c1,w_);vec2 p1=fract(c1),id=floor(c1);float rn=h1(id+sd*7.3),rn2=h1(id.yx*1.7+sd*3.1);
vec2 wm=c1*CS/${f(tile)};vec3 wc=texture2D(map,wm).rgb*diffuseColor.rgb;
float gr=vn(vec2(vWP.x+vWP.z,vWP.y*.22)*1.3)*.6+vn(vec2(vWP.x-vWP.z,vWP.y)*.16)*.4;wc*=.86+.26*gr;
${wall==='panel'?`{vec2 e=min(p1,1.-p1)*CS;float j=1.-smoothstep(.012,.012+.02+fw.x*CS.x,min(e.x,e.y));wc*=mix(1.,.42,j*(.4+.6*det));wc*=.92+.14*h1(id*1.3+2.);}`:''}
vec3 L_=uSn;float ln=dot(L_,N_);vec2 Ls=ln>.02?clamp(vec2(dot(L_,T_),L_.y)/max(ln,.14),-5.,5.)/CS:vec2(0.);
float shW=orn(c1+Ls*pr_,w_+vec2(.012));vec3 oc=vec3(${orn.map(f).join(',')})*mix(wc,diffuseColor.rgb*.9,.55);
vec3 col=mix(wc*mix(1.,.55,shW*det*step(.02,ln)),oc*.60,o1);
// проём
vec2 g1=c1+S_*re_;float w1=bxA(p1,LO,HI,w_),inr=bxA(g1-id,LO,HI,w_);w1*=1.-o1*${shop||glass?'1.':'0.'};
vec2 q_=g1-id;vec3 rv=oc*.74;rv*=q_.y<LO.y?1.10:q_.y>HI.y?.42:.66;rv=mix(rv,oc*.5,1.-det);
vec2 sq=q_+Ls*re_;float sl=step(.02,ln)*bxA(sq,LO,HI,w_+vec2(.02));
// рама и переплёт
vec2 ft=vec2(${shop?'.05,.05':glass?'.0,.0':rib?'.05,.06':'.062,.062'})/CS;float fr=1.-bxA(q_,LO+ft,HI-ft,w_);${glass||shop?shop?`fr=max(fr,clamp((.022/CS.x-abs(q_.x-.34))/w_.x+.5,0.,1.));fr=max(fr,clamp((.022/CS.x-abs(q_.x-.66))/w_.x+.5,0.,1.));fr=max(fr,clamp((.02/CS.y-abs(q_.y-.56))/w_.y+.5,0.,1.)*step(.34,q_.x)*step(q_.x,.66));`:'':mull?`{float mc=(LO.x+HI.x)*.5;fr=max(fr,clamp((.028/CS.x-abs(q_.x-mc))/w_.x+.5,0.,1.));${cls?`fr=max(fr,clamp((.024/CS.y-abs(q_.y-mix(LO.y,HI.y,.70)))/w_.y+.5,0.,1.));`:`if(rn>.45)fr=max(fr,clamp((.024/CS.y-abs(q_.y-mix(LO.y,HI.y,.72)))/w_.y+.5,0.,1.)*step(q_.x,mc));`}}`:''}
vec3 fc=vec3(${frame.map(f).join(',')})*(${cls||style==='plain'?'rn2>.86?.42:1.':'1.'});
// комната за стеклом
vec3 ro=vec3(q_*CS,0.),rd=vec3(M_,1.);float RD=${f(depth)}*(.8+.5*rn2);vec3 bx=vec3(rd.x>0.?CS.x:0.,rd.y>0.?CS.y:0.,RD);vec3 tt=(bx-ro)/vec3(abs(rd.x)<1e-3?1e-3:rd.x,abs(rd.y)<1e-3?1e-3:rd.y,1.);float th=max(0.,min(tt.x,min(tt.y,tt.z)));vec3 hp=ro+rd*th;
vec3 wl=mix(vec3(.80,.74,.64),mix(vec3(.62,.70,.72),vec3(.78,.62,.54),h1(id+9.)),rn2*.7);vec3 rc;${shop?`float sk_=${lang==='en'?'1.+floor(rn*2.999)':'floor(rn*3.999)'};`:''}
if(th==tt.z){rc=wl;${shop?`rc=textureGrad(tSh,vec2((clamp(hp.x/CS.x,.004,.996)+sk_)*.25,.5+.5*clamp(hp.y/CS.y,.01,.99)),dFdx(c0)*vec2(.25,.5),dFdy(c0)*vec2(.25,.5)).rgb;`:`vec2 a=hp.xy/CS;float pc=bxA(a,vec2(.30+.2*rn,.48),vec2(.55+.2*rn,.72),vec2(.01));rc=mix(rc,vec3(h1(id+1.),h1(id+2.),h1(id+3.))*.6,pc*step(.4,rn2));rc=mix(rc,vec3(.22,.17,.14),bxA(a,vec2(.08+.3*rn2,0.),vec2(.55+.3*rn2,.30),vec2(.01)));`}}
else if(th==tt.y)rc=rd.y>0.?vec3(.92)+${glass||rib||shop?`(${shop?'.10':'.5'}+1.2*uNt)*step(.72,fract(hp.z*.45))*step(abs(fract(hp.x/CS.x*2.)-.5),.34)`:`1.2*uNt*(1.-smoothstep(.1,.5,length(hp.xz-vec2(CS.x*.5,1.8))))`}:vec3(.36,.27,.20);else ${shop?`rc=textureGrad(tSh,vec2((clamp(hp.z/RD,.01,.99)+sk_)*.25,.5+.5*clamp(hp.y/CS.y,.01,.99)),dFdx(c0)*vec2(.25,.5),dFdy(c0)*vec2(.25,.5)).rgb*.85;`:`rc=wl*.80;`}
rc*=exp(-hp.z*.16);${shop?`{vec2 a=(ro.xy+rd.xy*.75)/CS;if(.75<th&&a.x>.0&&a.x<1.&&a.y>0.&&a.y<1.){vec4 fg_=textureGrad(tSh,vec2((clamp(a.x,.01,.99)+sk_)*.25,a.y*.49+.004),dFdx(c0)*vec2(.25,.5),dFdy(c0)*vec2(.25,.5));rc=mix(rc*(1.-.25*fg_.a),fg_.rgb/max(fg_.a,.3),smoothstep(.35,.65,fg_.a));}}`:''}
${glass||shop?'':`{float cz=.10;vec2 a=(ro.xy+rd.xy*cz)/CS;float op=mix(.04,.48,rn),cx=abs((a.x-LO.x)/(HI.x-LO.x)-.5)*2.;float cu=step(1.-op,cx)*step(.22,rn2);vec3 cc=mix(vec3(.86,.82,.74),mix(vec3(.55,.34,.28),vec3(.42,.50,.56),h1(id+5.)),step(.72,h1(id+6.)));rc=mix(rc,cc*(.72+.28*sin(a.x*CS.x*46.)*det),cu);if(rn2<.16){float b=fract(a.y*CS.y*16.);rc=mix(rc,vec3(.84)*(.6+.4*smoothstep(.0,.5,b)),step(mix(LO.y,HI.y,h1(id+8.)),a.y));}}`}
vec3 tn=vec3(${tint.map(f).join(',')});float on=step(1.-${f(lit)}*(.6+.8*h1(vec2(id.y,3.)+sd)),h1(id*1.13+sd*5.1));vec3 lc=mix(vec3(1.,.70,.40),mix(vec3(1.,.86,.66),vec3(.82,.90,1.),h1(id+12.)),${glass||rib||shop?'.78':'h1(id+11.)*.75'});
float gw=w1*inr*(1.-fr);vec3 day=rc*tn*(.10+.16*sl+${shop?'.16':'.0'});
vec3 win_=mix(rv*mix(.55,1.,sl),mix(day,fc*mix(.50,1.,sl),fr),inr);win_=clamp(win_,0.,2.);col=mix(col,win_,w1);
${glass?`{float sp=1.-clamp((p1.y-.24)/w_.y+.5,0.,1.);vec3 sc=tn*vec3(.055,.065,.075);col=mix(col,sc,sp*(1.-o1));gw=max(gw,sp*(1.-o1)*.8);}`:''}
// выступающие части: лицевая сторона
vec3 otop=oc;${glass?`otop=vec3(.42,.44,.46)*mix(vec3(1.),tn,.3);`:''}${shop?`{vec2 a=(fract(c0)-vec2(.035,.765))/vec2(.93,.19);float k=floor(h1(floor(c0)+sd*2.7)*16.);vec2 su=(vec2(mod(k,4.),3.-floor(k*.25))+clamp(vec2((a.x-.5)*1.25+.5,a.y),.01,.99))*.25;float inS=bxA(fract(c0),vec2(.035,.765),vec2(.965,.955),w_);vec3 sg=textureGrad(tSg,su,dFdx(c0)*vec2(.33,0.),dFdy(c0)*vec2(0.,1.3)).rgb;otop=mix(vec3(.16,.17,.18),sg*.85,inS);float mx_=max(sg.r,max(sg.g,sg.b)),mn_=min(sg.r,min(sg.g,sg.b));fE=sg*inS*o0*uNt*mix(.50,2.3,smoothstep(.15,.8,(mx_-mn_)/max(mx_,.05)));}`:''}
col=mix(col,otop*${glass?'1.':'(.94+.10*vn(c0*CS*3.))'},o0);gw*=1.-o0;
${shop?`col=mix(col,wc*.55,clamp((.10-vC.y)/w_.y+.5,0.,1.)*(1.-o0));gw*=clamp((vC.y-.10)/w_.y+.5,0.,1.);`:''}
fE+=rc*tn*lc*gw*on*uNt*${f(glass?.95:shop?.95:1.5)};${shop?'fE+=rc*lc*gw*uNt*.12;':''}
fAO=mix(.66,1.,smoothstep(0.,4.5,vWP.y))*mix(1.,.72,w1*(1.-inr));col*=fAO;
fG=gw;fR=mix(mix(.88,.60,o0),.035,gw);${glass?'fR=mix(fR,.38,o0);':''}
vec2 pn=floor(${glass?'vec2(c1.x*2.,c1.y)':'c1'});vec2 jt=(vec2(h1(pn+sd),h1(pn.yx+sd+4.))-.5)*${f(glass?.016:.010)};fN=normalize(N_+T_*jt.x+vec3(0.,jt.y,0.));
diffuseColor=vec4(col,1.);`).replace('#include <roughnessmap_fragment>','float roughnessFactor=fR;').replace('#include <normal_fragment_maps>',`vec3 tn_=texture2D(normalMap,wm).xyz*2.-1.;vec3 nw=normalize(N_+(T_*tn_.x+vec3(0.,1.,0.)*tn_.y)*.55*(1.-max(w1,o0))*det);nw=normalize(mix(nw,fN,fG));
{float rs=w1*(1.-inr)*det*(1.-o0);vec3 rn_=q_.y<LO.y?vec3(0.,1.,0.):q_.y>HI.y?vec3(0.,-1.,0.):q_.x<LO.x?T_:-T_;nw=normalize(mix(nw,rn_,rs*.8));}normal=normalize((viewMatrix*vec4(nw,0.)).xyz);`).replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
material.roughness=mix(material.roughness,.045,fG);material.specularColorBlended=mix(material.specularColorBlended,vec3(${f(refl)})*mix(vec3(1.),tn,.5),fG);`).replace('#include <lights_fragment_maps>',`#include <lights_fragment_maps>
{vec3 r_=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);float az=atan(r_.x,r_.z)*7.+floor(vWP.x/90.)+floor(vWP.z/70.);float bh=.04+.26*h1(vec2(floor(az),2.))*(.6+.4*h1(vec2(floor(az*2.7),5.)));float sk=(1.-smoothstep(bh-.012,bh+.012,r_.y))*fG;vec3 bc=mix(vec3(.20,.20,.21),vec3(.34,.31,.27),h1(vec2(floor(az),8.)))*mix(1.,.05,uNt);bc*=.75+.5*step(.5,fract(r_.y*60.))*step(.35,fract(az*6.));if(r_.y<.0)bc=vec3(.13,.13,.135)*mix(1.,.08,uNt);radiance=mix(radiance,bc*.9,sk*.82);}`).replace('#include <emissivemap_fragment>','totalEmissiveRadiance=fE;')};
 m.customProgramCacheKey=()=>'fac3'+JSON.stringify(o);return m}
