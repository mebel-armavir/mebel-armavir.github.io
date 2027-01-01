// Колёса коллекции: у каждой машины свой рисунок спиц, тормоза с перфорацией, суппорт по дуге диска
import * as T from 'three';
import {Q,Kit,geo,rbox,cyl,put,lathe,lerp,cl,ss} from './carkit.js';
import {sweep,rr,word} from './lofts.js';
const PI=Math.PI,C=Math.cos,S=Math.sin;
const dt=(()=>{let t={};return c=>{if(t[c])return t[c];const e=document.createElement('canvas');e.width=e.height=512;const g=e.getContext('2d');g.fillStyle=c?'#55585b':'#a4a8ab';g.fillRect(0,0,512,512);g.translate(256,256);for(let r=90;r<254;r+=3){g.strokeStyle=`rgba(${c?'20,22,24':'255,255,255'},${.05+(r*7%11)/90})`;g.lineWidth=1.5;g.beginPath();g.arc(0,0,r,0,7);g.stroke()}g.fillStyle='#0b0c0d';for(let i=0;i<36;i++)for(let j=0;j<4;j++){const a=(i+j*.27)/36*2*PI,r=150+j*27;g.beginPath();g.arc(C(a)*r,S(a)*r,4.6,0,7);g.fill()}const q=new T.CanvasTexture(e);q.colorSpace=T.SRGBColorSpace;q.anisotropy=8;return t[c]=q}})();
export function wheel3(mats,{R,w,rim=.76,k={},color}){const hi=Q.k===1,G=new T.Group,K=new Kit(mats),rr_=R*rim,h=w/2,N=k.n||5,cc=k.conc??.34,dish=r=>{const u=cl(r/rr_);return h*(.86-cc*(1-u*u*(k.flat?1:u)))};mats.rimf??=new T.MeshStandardMaterial({color:k.face||0xc8cdd1,metalness:.95,roughness:.20});mats.discf??=new T.MeshStandardMaterial({map:dt(k.ceram?1:0),metalness:.75,roughness:.38});
 // шина
 const sh=R*.05,gr=[[rr_-.012,-h*.6],[rr_,-h*.82],[rr_+.010,-h*.92],[R-(R-rr_)*.55,-h*1.05],[R-sh*1.1,-h],[R-sh*.22,-h*.90]];for(const c of[-.56,-.19,.19,.56]){const q=h*.05,d=k.slick?.002:.008;gr.push([R,c*h-q*2.2],[R,c*h-q],[R-d,c*h-q*.6],[R-d,c*h+q*.6],[R,c*h+q],[R,c*h+q*2.2])}gr.push([R-sh*.22,h*.90],[R-sh*1.1,h],[R-(R-rr_)*.45,h*1.055],[R-(R-rr_)*.62,h*1.05],[rr_+.016,h*.97],[rr_+.006,h*.90],[rr_-.012,h*.7]);K.add('w','rubber',lathe(gr,64));
 if(hi&&k.off)for(let i=0;i<34;i++){const a=i/34*2*PI;for(const s of[-1,1]){const g=new T.BoxGeometry(w*.27,.022,R*.10);g.translate(s*w*.35,R+.002,0);g.rotateX(a+(s>0?.09:0));K.add('w','rubber',g)}}
 // обод
 K.add('w',k.barrel||'rim',lathe([[rr_-.004,-h*.82],[rr_+.014,-h*.88],[rr_-.004,-h*.70],[rr_-.026,-h*.3],[rr_-.030,h*.35],[rr_-.020,h*.62],[rr_-.012,h*.80],[rr_+.004,h*.93],[rr_+.012,h*.96],[rr_+.014,h*.90],[rr_-.002,h*.80]],60));if(k.lip)K.add('w','rimf',lathe([[rr_-.016,h*.79],[rr_-.006,h*.90],[rr_+.006,h*.965],[rr_+.014,h*.965]],60));
 const rh=rr_*(k.hub??.20),arm=(o)=>{const{a=0,lean=0,cv=0,w0=.09,w1=.11,d0=.040,d1=.026,r0=rh*.75,r1=rr_-.008,m='rim',up=0,face=0,fw=.62,xo=0}=o,n=hi?(cv||lean?7:4):3,pts=[];for(let i=0;i<=n;i++){const t=i/n,r=lerp(r0,r1,t),q=a+lean*t+cv*t*t;pts.push([dish(r)+xo*(1-t),C(q)*r,S(q)*r])}const sc=t=>[lerp(w0,w1,t)*rr_,lerp(d0,d1,t)];const sec=rr(2,1,k.edge??.22,2).map(([x,y,u,v])=>[x,y-.5,u,v]);K.add('w',m,sweep(pts,sec,{up:[1,0,0],sc,caps:false}));if(face&&hi)K.add('w','rimf',sweep(pts.map(p=>[p[0]+.0012,p[1],p[2]]),[[-fw,.0,0,1],[fw,0,0,1],[fw,-.06,1,0],[-fw,-.06,-1,0]].reverse(),{up:[1,0,0],sc,caps:false}))};
 const f=k.face?1:0;for(let i=0;i<N;i++){const a=i/N*2*PI,A=o=>arm({a,face:f,...o});switch(k.t){
  case'Y':A({w0:.060,w1:.040,lean:.17,...k.o});A({w0:.060,w1:.040,lean:-.17,...k.o,...(k.o?.lean?{lean:-k.o.lean}:{})});break;
  case'V':A({a:a+.10,w0:.050,w1:.050,lean:.13,...k.o});A({a:a-.10,w0:.050,w1:.050,lean:-.13});break;
  case'twin':A({a:a+.085,w0:.040,w1:.044,...k.o});A({a:a-.085,w0:.040,w1:.044,...k.o});break;
  case'turb':A({w0:.065,w1:.15,lean:.30,cv:.14,d0:.03,d1:.014,...k.o});break;
  case'aero':A({w0:.10,w1:.27,lean:.0,d0:.03,d1:.012,...k.o});A({a:a+PI/N,w0:.05,w1:.03,d0:.03,d1:.03,xo:-.01,face:0});break;
  case'mesh':A({a,w0:.030,w1:.026,lean:.34});A({a,w0:.030,w1:.026,lean:-.34});break;
  case'star':A({w0:.13,w1:.085,d0:.05,...k.o});break;
  case'fork':A({w0:.085,w1:.060,r1:rr_*.58,...k.o});for(const s of[1,-1])A({w0:.045,w1:.036,r0:rr_*.52,a:a+s*.045,lean:s*.20});break;
  default:A({...k.o})}}
 if(k.ring)K.add('w','rim',lathe([[rr_*k.ring-.008,dish(rr_*k.ring)-.02],[rr_*k.ring-.008,dish(rr_*k.ring)],[rr_*k.ring+.008,dish(rr_*k.ring)],[rr_*k.ring+.008,dish(rr_*k.ring)-.02]],48));
 // ступица: центральная гайка или болты с колпачком
 const x0=dish(rh*.6);K.add('w','rim',lathe([[0,x0-.06],[rh,x0-.05],[rh*1.02,x0-.008],[rh*.92,x0+.004],[rh*.55,x0+.006],[0,x0+.006]].reverse(),hi?36:12));if(k.cl){K.add('w',k.nut||'lip',cyl(rh*.56,.034,x0+.018,0,0,'x',hi?30:8,rh*.50));if(hi){K.add('w','gloss',cyl(rh*.40,.004,x0+.036,0,0,'x',26));for(let i=0;i<6;i++){const a=i/6*2*PI;K.add('w',k.nut||'lip',rbox(.030,.010,.010,.002,x0+.020,C(a)*rh*.56,S(a)*rh*.56,a))}}}else{K.add('w','gloss',cyl(rh*.46,.010,x0+.010,0,0,'x',hi?28:8));if(hi){for(const y of[.006,-.004])K.add('w','chrome',rbox(.003,.0035,rh*.42,.001,x0+.0155,y,0));for(let i=0;i<5;i++){const a=(i+.5)/5*2*PI;K.add('w','steel',cyl(.0085,.018,x0+.004,C(a)*rh*.76,S(a)*rh*.76,'x',6))}}}
 const o=K.build().w;G.add(o);G.spin=o;
 // тормоза
 const B=new Kit(mats),rd=rr_*.90;if(hi){B.add('b','disc',lathe([[rd*.56,-.016],[rd,-.016],[rd,-.006],[rd-.008,-.005],[rd-.008,.005],[rd,.006],[rd,.016],[rd*.56,.016]],48));for(const s of[1]){const g=new T.RingGeometry(rd*.58,rd*.995,48,1);g.rotateY(PI/2);B.add('b','discf',put(g,.0172,0,0))}B.add('b','cell',lathe([[0,.046],[rd*.42,.044],[rd*.52,.030],[rd*.60,.018]].reverse(),36));
  const s=new T.Shape,a0=-.50,a1=.50,r1=rd*.60,r2=rd*1.02;s.absarc(0,0,r2,a0,a1,false);s.absarc(0,0,r1,a1,a0,true);const g=new T.ExtrudeGeometry(s,{depth:.075,bevelEnabled:true,bevelSize:.006,bevelThickness:.006,bevelSegments:3,curveSegments:16});g.translate(0,0,-.030);g.rotateY(PI/2);B.add('b','caliper',g);const xf=.052;for(const q of[-.26,0,.26]){const a=PI+q,r=rd*.74;B.add('b','caliper',put(cyl(.021,.012,0,0,0,'x',20),xf,S(a)*r,C(a)*r))}for(const q of[-.42,.42]){const a=PI+q;B.add('b','steel',put(cyl(.008,.016,0,0,0,'x',6),xf,S(a)*rd*.82,C(a)*rd*.82))}
  B.add('b','calt',...word('DELIKSAN',.013,.0045,x=>{const a=PI+x/(rd*.90);return{p:[xf+.0015,S(a)*rd*.90,C(a)*rd*.90],ry:PI/2,rz:-x/(rd*.90)-PI/2}},{d:.002,t:.2}))}
 else{B.add('b','disc',cyl(rd,.02,0,0,0,'x',12));B.add('b','caliper',rbox(.08,rr_*.5,rr_*.28,.01,0,0,-rr_*.74))}mats.calt??=new T.MeshStandardMaterial({color:k.calt||0xf2f3f4,roughness:.5});const b=B.build().b;b.position.x=-h*.05;G.add(b);return G}
