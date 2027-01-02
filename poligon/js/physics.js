// Физика игры: твёрдые тела из коробок, удары, подвеска, шины, трансмиссия.
// Оси: x — влево, y — вверх, z — вперёд (для машины). Единицы СИ.
import {Vector3 as V,Quaternion as Q,Matrix3} from 'three';
const G=9.81,cl=(v,a,b)=>v<a?a:v>b?b:v,sgn=Math.sign,H=Math.hypot;
// покрытия: сцепление, сопротивление качению, неровность (м), скольжение до пика
export const SURF={asphalt:{mu:1.02,roll:.012,rough:0,peak:1},concrete:{mu:.98,roll:.013,rough:.002,peak:1},grass:{mu:.56,roll:.055,rough:.018,peak:1.9,dust:1},dirt:{mu:.66,roll:.035,rough:.016,peak:1.8,dust:1},mud:{mu:.42,roll:.13,rough:.03,peak:2.4,dust:1},rock:{mu:.78,roll:.03,rough:.035,peak:1.4},sand:{mu:.5,roll:.1,rough:.02,peak:2.2,dust:1},metal:{mu:.7,roll:.012,rough:0,peak:1}};
const a1=new V,a2=new V,a3=new V,a4=new V,a5=new V,a6=new V,qt=new Q;
// ---------- коробка: центр, полуразмеры, матрица поворота (столбцы — оси) ----------
export class Box{constructor(c,h,q){this.c=c.clone?c.clone():new V(...c);this.h=h.clone?h.clone():new V(...h);this.ax=[new V(1,0,0),new V(0,1,0),new V(0,0,1)];if(q)this.setQ(q);this.r=this.h.length()}
 setQ(q){this.ax[0].set(1,0,0).applyQuaternion(q);this.ax[1].set(0,1,0).applyQuaternion(q);this.ax[2].set(0,0,1).applyQuaternion(q)}
 aabb(o){const[x,y,z]=this.ax,h=this.h;o[0]=Math.abs(x.x)*h.x+Math.abs(y.x)*h.y+Math.abs(z.x)*h.z;o[1]=Math.abs(x.y)*h.x+Math.abs(y.y)*h.y+Math.abs(z.y)*h.z;o[2]=Math.abs(x.z)*h.x+Math.abs(y.z)*h.y+Math.abs(z.z)*h.z;return o}
 ray(o,d,max,n){a1.copy(o).sub(this.c);let t0=0,t1=max,ai=-1,as=0;const h=[this.h.x,this.h.y,this.h.z];for(let i=0;i<3;i++){const e=a1.dot(this.ax[i]),f=d.dot(this.ax[i]);if(Math.abs(f)<1e-9){if(Math.abs(e)>h[i])return-1;continue}let p=(-h[i]-e)/f,q=(h[i]-e)/f,s=-1;if(p>q){const t=p;p=q;q=t;s=1}if(p>t0){t0=p;ai=i;as=s}if(q<t1)t1=q;if(t0>t1)return-1}if(ai<0)return-1;n.copy(this.ax[ai]).multiplyScalar(as);return t0}}
// ---------- пересечение двух коробок (SAT + отсечение грани) ----------
const D=new V,ax=new V,best=new V,poly=[],pol2=[];for(let i=0;i<16;i++){poly.push(new V);pol2.push(new V)}
const proj=(b,n)=>Math.abs(b.ax[0].dot(n))*b.h.x+Math.abs(b.ax[1].dot(n))*b.h.y+Math.abs(b.ax[2].dot(n))*b.h.z;
export function boxBox(A,B,out){ // нормаль направлена от B к A
 D.copy(A.c).sub(B.c);if(D.lengthSq()>(A.r+B.r)**2)return 0;let mo=1e9,kind=-1;
 const test=(k,bias)=>{const dd=D.dot(ax),o=proj(A,ax)+proj(B,ax)-Math.abs(dd);if(o<=0)return false;if(o*bias<mo){mo=o*bias;kind=k;best.copy(ax);if(dd<0)best.negate()}return true};
 for(let i=0;i<3;i++){ax.copy(A.ax[i]);if(!test(i,1))return 0}for(let i=0;i<3;i++){ax.copy(B.ax[i]);if(!test(3+i,.98))return 0}
 for(let i=0;i<3;i++)for(let j=0;j<3;j++){ax.crossVectors(A.ax[i],B.ax[j]);const l=ax.length();if(l<.05)continue;ax.divideScalar(l);if(!test(6+i*3+j,1.12))return 0}
 const n=best;if(kind>=6){const i=((kind-6)/3)|0,j=(kind-6)%3,pa=a1.copy(A.c),pb=a2.copy(B.c),ha=A.h.toArray(),hb=B.h.toArray();for(let k=0;k<3;k++){if(k!==i)pa.addScaledVector(A.ax[k],A.ax[k].dot(n)>0?-ha[k]:ha[k]);if(k!==j)pb.addScaledVector(B.ax[k],B.ax[k].dot(n)>0?hb[k]:-hb[k])}
  const u=A.ax[i],v=B.ax[j],w=a3.copy(pa).sub(pb),b=u.dot(v),d=u.dot(w),e=v.dot(w),den=1-b*b;const s=(b*e-d)/den,t=(e-b*d)/den;pa.addScaledVector(u,s);pb.addScaledVector(v,t);const c=out(0);c.p.copy(pa).add(pb).multiplyScalar(.5);c.n.copy(n);c.d=mo/1.12;return 1}
 const R=kind<3?A:B,I=kind<3?B:A,fl=kind<3?-1:1,ri=kind%3,rn=a4.copy(n).multiplyScalar(fl); // наружу из R к I
 let ii=0,mn=1e9,is=1;for(let k=0;k<3;k++){const d=I.ax[k].dot(rn);if(d<mn){mn=d;ii=k;is=1}if(-d<mn){mn=-d;ii=k;is=-1}}
 const hi=I.h.toArray(),hr=R.h.toArray(),u=(ii+1)%3,v=(ii+2)%3;a1.copy(I.c).addScaledVector(I.ax[ii],is*hi[ii]);let cnt=4,P=poly,T=pol2;[[1,1],[-1,1],[-1,-1],[1,-1]].forEach(([s,t],k)=>P[k].copy(a1).addScaledVector(I.ax[u],s*hi[u]).addScaledVector(I.ax[v],t*hi[v]));
 for(const k of[(ri+1)%3,(ri+2)%3])for(const s of[1,-1]){const m=R.ax[k],lim=hr[k]+s*R.c.dot(m);let c2=0;for(let i=0;i<cnt;i++){const p=P[i],q=P[(i+1)%cnt],dp=s*p.dot(m)-lim,dq=s*q.dot(m)-lim;if(dp<=0&&c2<15)T[c2++].copy(p);if(dp*dq<0&&c2<15)T[c2++].copy(p).lerp(q,dp/(dp-dq))}cnt=c2;const x=P;P=T;T=x;if(!cnt)return 0}
 const pl=R.c.dot(rn)+hr[ri];let m=0;for(let i=0;i<cnt&&m<8;i++){const d=pl-P[i].dot(rn);if(d>0){const c=out(m++);c.p.copy(P[i]);c.n.copy(n);c.d=d}}return m}
// ---------- тело ----------
let uid=0;
export class Body{constructor({mass,boxes,com=[0,0,0],inertia,pos=[0,0,0],yaw=0,mu=.45}){this.id=++uid;this.m=mass;this.im=1/mass;this.p=new V(...pos);this.q=new Q().setFromAxisAngle(new V(0,1,0),yaw);this.v=new V;this.w=new V;this.mu=mu;this.F=new V;this.T=new V;
  this.lb=boxes.map(b=>({c:new V(b.c[0]-com[0],b.c[1]-com[1],b.c[2]-com[2]),h:new V(...b.h)}));this.com=new V(...com);this.bx=this.lb.map(b=>new Box(b.c,b.h));this.r=Math.max(...this.lb.map(b=>b.c.length()+b.h.length()));
  let I=inertia;if(!I){const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(const b of this.lb)[b.c.x,b.c.y,b.c.z].forEach((c,i)=>{const h=b.h.getComponent(i);lo[i]=Math.min(lo[i],c-h);hi[i]=Math.max(hi[i],c+h)});const[x,y,z]=hi.map((h,i)=>h-lo[i]);I=[mass*(y*y+z*z)/12,mass*(x*x+z*z)/12,mass*(x*x+y*y)/12]}
  this.ii=I.map(x=>1/x);this.IW=new Matrix3;this.sleep=0;this.asleep=false;this.sync()}
 sync(){for(let i=0;i<this.lb.length;i++){const b=this.bx[i],l=this.lb[i];b.c.copy(l.c).applyQuaternion(this.q).add(this.p);b.setQ(this.q)}
  const[x,y,z]=this.bx[0].ax,[a,b,c]=this.ii,e=this.IW.elements;e[0]=a*x.x*x.x+b*y.x*y.x+c*z.x*z.x;e[4]=a*x.y*x.y+b*y.y*y.y+c*z.y*z.y;e[8]=a*x.z*x.z+b*y.z*y.z+c*z.z*z.z;e[1]=e[3]=a*x.x*x.y+b*y.x*y.y+c*z.x*z.y;e[2]=e[6]=a*x.x*x.z+b*y.x*y.z+c*z.x*z.z;e[5]=e[7]=a*x.y*x.z+b*y.y*y.z+c*z.y*z.z}
 at(p,o){return o.copy(p).sub(this.p).cross(this.w).negate().add(this.v)} // скорость точки: w × r + v
 force(f,p){this.F.add(f);this.T.add(a6.copy(p).sub(this.p).cross(f))}
 impulse(j,p,s=1){this.v.addScaledVector(j,this.im*s);a6.copy(p).sub(this.p).cross(j).applyMatrix3(this.IW);this.w.addScaledVector(a6,s)}
 wake(){this.asleep=false;this.sleep=0}
 local(p,o){return o.copy(p).sub(this.p).applyQuaternion(qt.copy(this.q).invert()).add(this.com)}
 origin(o){return o.copy(this.com).applyQuaternion(this.q).negate().add(this.p)}}
// ---------- мир ----------
export class World{constructor(ground){this.ground=ground;this.grid=new Map;this.cell=14;this.bodies=[];this.contacts=[];this.pool=[];this.stamp=0;this.time=0;this.onImpact=null;this.onBreak=null}
 addStatic(box,opt={}){Object.assign(box,opt);const e=box.aabb([]),c=this.cell;box.cells=[];for(let i=Math.floor((box.c.x-e[0])/c);i<=Math.floor((box.c.x+e[0])/c);i++)for(let j=Math.floor((box.c.z-e[2])/c);j<=Math.floor((box.c.z+e[2])/c);j++){const k=i*8192+j;let a=this.grid.get(k);if(!a)this.grid.set(k,a=[]);a.push(box);box.cells.push(k)}box.ey=e[1];return box}
 removeStatic(b){for(const k of b.cells){const a=this.grid.get(k);if(!a)continue;const i=a.indexOf(b);if(i>=0)a.splice(i,1);if(!a.length)this.grid.delete(k)}}
 near(x,z,r,f){const c=this.cell,s=++this.stamp;for(let i=Math.floor((x-r)/c);i<=Math.floor((x+r)/c);i++)for(let j=Math.floor((z-r)/c);j<=Math.floor((z+r)/c);j++){const a=this.grid.get(i*8192+j);if(a)for(let k=a.length-1;k>=0;k--){const b=a[k];if(b&&b.st!==s){b.st=s;f(b)}}}}
 // луч по земле, статике и телам. Возвращает {t,n,s,b}
 ray(o,d,max,skip,res){res.t=max;res.hit=false;res.b=null;if(d.y<-.15){let t=cl((o.y-this.ground.h(o.x,o.z,o.y))/-d.y,0,max);for(let i=0;i<3;i++)t=cl((o.y-this.ground.h(o.x+d.x*t,o.z+d.z*t,o.y))/-d.y,0,max+1);if(t<max){res.t=t;res.hit=true;this.ground.n(o.x+d.x*t,o.z+d.z*t,res.n,o.y);res.s=this.ground.s(o.x+d.x*t,o.z+d.z*t,o.y)}}
  const mx=o.x+d.x*max/2,mz=o.z+d.z*max/2;this.near(mx,mz,Math.max(Math.abs(d.x),Math.abs(d.z))*max/2+.1,b=>{if(b.noRay)return;const t=b.ray(o,d,res.t,a5);if(t>=0&&t<res.t){res.t=t;res.hit=true;res.n.copy(a5);res.s=b.surf||'concrete';res.b=null}});
  for(const y of this.bodies)if(y!==skip&&!y.ghost&&a4.copy(y.p).sub(o).lengthSq()<(y.r+max)**2)for(const b of y.bx){const t=b.ray(o,d,res.t,a5);if(t>=0&&t<res.t){res.t=t;res.hit=true;res.n.copy(a5);res.s='metal';res.b=y}}return res}
 add(b){this.bodies.push(b);return b}remove(b){const i=this.bodies.indexOf(b);if(i>=0)this.bodies.splice(i,1)}
 con(A,B,st){const k=this.contacts.length,c=this.pool[k]||(this.pool[k]={p:new V,n:new V,ra:new V,rb:new V,t1:new V,t2:new V});c.A=A;c.B=B;c.st=st;c.jn=c.j1=c.j2=0;this.contacts.push(c);return c}
 step(dt){this.time+=dt;const B=this.bodies,C=this.contacts;C.length=0;for(const b of B){if(b.pre)b.pre(dt);if(b.asleep)continue;b.v.addScaledVector(b.F,b.im*dt);b.v.y-=G*dt;b.w.addScaledVector(b.T.applyMatrix3(b.IW),dt);b.F.set(0,0,0);b.T.set(0,0,0);b.w.multiplyScalar(1-.05*dt);const wl=b.w.length();if(wl>25)b.w.multiplyScalar(25/wl)}
  for(let i=0;i<B.length;i++){const b=B[i];if(b.ghost)continue;if(!b.asleep&&!(this.stream&&b.tr?.kin)){this.gnd(b);const brk=[];this.near(b.p.x,b.p.z,b.r,s=>{if(Math.abs(s.c.y-b.p.y)>s.ey+b.r)return;if(s.ghost)return;for(const x of b.bx){const k0=C.length,m=boxBox(x,s,()=>this.con(b,null,s));if(m&&s.brk){const c=C[k0],vn=-b.at(c.p,a1).dot(c.n);if(vn>1&&vn*b.m>s.brk){C.length=k0;brk.push([s,c.p.clone(),b]);return}}}});
    for(const[s,p,bb]of brk){this.removeStatic(s);b.impulse(a1.copy(b.v).normalize().multiplyScalar(-Math.min(s.brk*.35,b.m*b.v.length()*.3)),p);this.onBreak&&this.onBreak(s,p,bb)}}
   for(let j=i+1;j<B.length;j++){const o=B[j];if(o.ghost||b.asleep&&o.asleep||a1.copy(b.p).sub(o.p).lengthSq()>(b.r+o.r)**2)continue;let hit=0;for(const x of b.bx)for(const y of o.bx)hit+=boxBox(x,y,()=>this.con(b,o,null));if(hit){if(b.asleep&&o.v.lengthSq()>.05)b.wake();if(o.asleep&&b.v.lengthSq()>.05)o.wake()}}}
  this.solve(dt);
  for(const b of B){if(b.asleep)continue;const mv=b.v.lengthSq()+b.w.lengthSq()*.5;if(!b.veh){if(mv<.02)b.sleep+=dt;else b.sleep=0;if(b.sleep>.6){b.asleep=true;b.v.set(0,0,0);b.w.set(0,0,0)}}
   b.p.addScaledVector(b.v,dt);const w=b.w,l=w.length();if(l>1e-6){qt.setFromAxisAngle(a1.copy(w).divideScalar(l),l*dt);b.q.premultiply(qt).normalize()}b.sync()}}
 gnd(b){if(b.p.y-b.r>this.ground.h(b.p.x,b.p.z,b.p.y)+3)return;for(const x of b.bx)for(let k=0;k<10;k++){const m=k>7;a1.copy(x.c).addScaledVector(x.ax[0],m?0:(k&1?1:-1)*x.h.x).addScaledVector(x.ax[1],(m?-1:k&2?1:-1)*x.h.y).addScaledVector(x.ax[2],(m?(k===8?.5:-.5):(k&4?1:-1))*x.h.z);const h=this.ground.h(a1.x,a1.z,a1.y),d=h-a1.y;if(d>0){const c=this.con(b,null,null);c.p.copy(a1);this.ground.n(a1.x,a1.z,c.n,a1.y);c.d=Math.min(d*c.n.y,.6)}}}
 solve(dt){const C=this.contacts;for(const c of C){const{A,B,n}=c;c.ra.copy(c.p).sub(A.p);if(B)c.rb.copy(c.p).sub(B.p);if(Math.abs(n.y)<.7)c.t1.set(n.z,0,-n.x).normalize();else c.t1.set(0,-n.z,n.y).normalize();c.t2.crossVectors(n,c.t1);const k=t=>{a1.copy(c.ra).cross(t);a2.copy(a1).applyMatrix3(A.IW);let s=A.im+a1.dot(a2);if(B){a1.copy(c.rb).cross(t);a2.copy(a1).applyMatrix3(B.IW);s+=B.im+a1.dot(a2)}return 1/s};c.kn=k(n);c.k1=k(c.t1);c.k2=k(c.t2);this.rel(c,a3);const vn=a3.dot(n);c.vn=vn;c.bias=Math.min(3.5,Math.max(0,c.d-.012)*.14/dt)+(vn<-1.5?-vn*.12:0);c.mu=B?Math.min(A.mu,B.mu):A.mu}
  for(let it=0;it<10;it++)for(const c of C){this.rel(c,a3);let j=(c.bias-a3.dot(c.n))*c.kn;const o=c.jn;c.jn=Math.max(0,o+j);j=c.jn-o;if(j)this.app(c,c.n,j);const mx=c.mu*c.jn;for(const[t,k,f]of[[c.t1,c.k1,'j1'],[c.t2,c.k2,'j2']]){this.rel(c,a3);const p=c[f];c[f]=cl(p-a3.dot(t)*k,-mx,mx);const d=c[f]-p;if(d)this.app(c,t,d)}}
  if(this.onImpact){for(const c of C)if(c.vn<-1.6&&c.jn>0)this.onImpact(c)}}
 rel(c,o){const{A,B}=c;o.copy(A.w).cross(c.ra).add(A.v);if(B)o.sub(a1.copy(B.w).cross(c.rb)).sub(B.v)}
 app(c,t,j){const{A,B}=c;if(!A.asleep){A.v.addScaledVector(t,j*A.im);A.w.add(a1.copy(c.ra).cross(t).multiplyScalar(j).applyMatrix3(A.IW))}if(B&&!B.asleep){B.v.addScaledVector(t,-j*B.im);B.w.sub(a1.copy(c.rb).cross(t).multiplyScalar(j).applyMatrix3(B.IW))}}}
// ---------- машина ----------
const up=new V,fw=new V,sd=new V,hp=new V,dn=new V,ro=new V,vp=new V,fr=new V,tf=new V,n0=new V,rr={n:new V};
const lerp1=k=>1+(k-1)*.4,lerp2=(a,b,t)=>a+(b-a)*t,hvy=s=>s.mass>5e3,ss3=x=>{x=cl(x,0,1);return x*x*(3-2*x)};const curve=r=>r<1?r*(2-r)*(1)+.0:.80+.20*Math.exp(-(r-1)*.55);
// режимы: gas — кривая газа, rate — скорость отклика, up — когда переключаться, sh — время переключения, lim — запас руля, st — стабилизация,
// k — жёсткость подвески, rear — доля тяги назад, fg/rg — сцепление перед/зад, lsd — блокировка, tq — тяга, br — тормоза
export const MODE={comfort:{arb:.45,gas:1.7,rate:2.6,up:.80,sh:1.5,lim:.92,sw:.82,st:1.2,k:.86,d:1.12,fg:1,rg:1.02,lsd:.6,tq:.86,br:.92,yaw:1},
 sport:{arb:.68,gas:1.05,rate:6,up:1,sh:.9,lim:1,sw:1,st:1,k:1,d:1,fg:1,rg:1,lsd:1,tq:1,br:1,yaw:1},
 race:{arb:1.05,gas:.78,rate:12,up:1.10,sh:.55,lim:1.10,sw:1.18,st:.82,k:1.22,d:1.12,fg:1.05,rg:1.06,lsd:1.6,tq:1.06,br:1.14,yaw:1.1},
 drift:{arb:.75,gas:.92,rate:10,up:1.12,sh:.7,lim:1.5,sw:1.25,st:.16,k:1.10,d:1,fg:1.08,rg:.88,lsd:7,tq:1.10,br:1,yaw:1.5,drift:1}};
/* spec: mass, com, boxes, wheels:[{x,y,z,R,w,steer,drive,brake,hand}], travel, freq, damp, arb, torque:[[rpm,Nm]], idle, red, gears, rev, final, grip, cda, lift, steerMax, brakeT, handT, lsd */
export class Vehicle{constructor(world,spec,pos,yaw){this.world=world;this.spec=spec;const s=spec,b=this.body=new Body({mass:s.mass,boxes:s.boxes,com:s.com,inertia:s.inertia,pos,yaw,mu:.35});b.veh=this;b.pre=dt=>this.pre(dt);world.add(b);b.p.add(new V(...s.com).applyQuaternion(b.q));b.sync();
  const zs=s.wheels.reduce((a,w)=>a+w.z,0)/s.wheels.length;this.wheels=s.wheels.map(w=>{const n=s.wheels.length,k0=s.mass/n*(2*Math.PI*s.freq)**2,off=1+(s.com[2]-zs)*(w.z-zs)/(s.wheels.reduce((a,q)=>a+(q.z-zs)**2,0)/n),load=s.mass*G/n*off;return{...w,k:k0,load,rest:load/k0,c:2*s.damp*Math.sqrt(k0*s.mass/n),I:.5*((w.wp??w.w)*55+8)*w.R*w.R*2.2,om:0,rot:0,ang:0,Fz:0,slip:0,sx:0,sy:0,on:false,surf:'asphalt',off:false,bend:0,pt:new V,n:new V,lx:w.x,x:k0?load/k0:0,xp:load/k0}});
  this.nd=this.wheels.filter(w=>w.drive).length;this.dtot=this.wheels.reduce((a,w)=>a+(w.drive||0),0);this.gear=1;this.rpm=s.idle;this.shift=0;this.thr=0;this.brk=0;this.hand=0;this.steer=0;this.steerA=0;this.speed=0;this.vz=0;this.power=1;this.pull=0;this.abs=true;this.tc=true;this.auto=true;this.limp=0;this.engine=true;this.assist=1;this.sIn=0;const f=s.wheels.filter(w=>w.steer),r=s.wheels.filter(w=>!w.steer),av=a=>a.reduce((q,w)=>q+w.z,0)/(a.length||1);this.base=Math.max(1.8,av(f)-av(r));this.Iy=s.inertia?.[1]||s.mass*1.4;this.sV=0;this.fuel=1;this.temp=.2;this.absT=this.tcT=-9;for(const w of this.wheels){w.k0=w.k;w.c0=w.c;w.d0=w.drive||0;w.g0=w.grip||1}this.hand_();this.setMode('sport')}
 // характер управления считается из самой машины: масса, база, колея, центр тяжести, шины, подвеска, мощность, привод, максимальная скорость
 hand_(){const s=this.spec,W=this.wheels,m=s.mass,tr=Math.max(...W.map(w=>Math.abs(w.lx)))*2,cg=s.com[1],ssf=tr/2/cg,rw=W.reduce((a,w)=>a+w.w,0)/W.length,kw=Math.max(...s.torque.map(([r,t])=>r*t/9549)),hv=m>5e3,vm=s.red*.1047/(s.gears[s.gears.length-1]*s.final)*W[0].R;
  const tyre=cl((s.grip-.84)/.44,0,1),low=cl((ssf-1.0)/.9,0,1),lite=cl((2500-m)/1400,0,1),pw=cl(kw/m*3.2,0,1),wide=cl((rw-.17)/.15,0,1),susp=cl((s.freq-1.4)/.9,0,1),fast=cl((vm-45)/55,0,1),fwd=W.every(w=>!w.drive||w.steer);
  const q=tyre*.30+low*.18+lite*.14+pw*.12+wide*.10+susp*.10+fast*.06;this.hq=hv?0:q;
  this.H={boost:hv?.14:.34+q*1.05-(fwd?.06:0),resp:hv?.55:.80+q*.62-cl((this.base-2.5)*.22,-.1,.25),slip:hv?.085:.088+q*.045,yaw:hv?3.4:5.2+q*3.6,tap:hv?.5:.75+q*.45,v0:hv?16:13,v1:hv?30:46-q*6,ssf}}
 // нажатие клавиши или кнопки поворота: частые нажатия в одну сторону делают реакцию резче
 tap(d){const t=this.world.time,same=this.tpD===d&&t-this.tpT<.55;this.tpI=same?Math.min(1,(this.tpI||0)+.34*this.H.tap):Math.min(this.tpD===d?.25:0,this.tpI||0);this.tpD=d;this.tpT=t}
 // режим меняет подвеску, раздачу тяги, сцепление, коробку и отклик. Привод остаётся таким, какой есть у машины
 setMode(n){const P=this.M=MODE[n]||MODE.sport;this.mode=MODE[n]?n:'sport';const W=this.wheels,hv=this.spec.mass>5e3,rear=w=>!w.steer,hasR=W.some(w=>rear(w)&&w.d0),hasF=W.some(w=>!rear(w)&&w.d0),bal=P.drift&&hasR&&hasF;const sum=W.reduce((a,w)=>a+w.d0,0)||1,rs=W.filter(rear).reduce((a,w)=>a+w.d0,0)||1,fs=sum-rs||1;for(const w of W){const kk=hv?lerp1(P.k):P.k;w.k=w.k0*kk;w.c=w.c0*Math.sqrt(kk)*P.d;w.rest=w.load/w.k;w.grip=w.g0*(rear(w)?(P.drift&&!hasR?.74:P.rg):P.fg);if(bal)w.drive=rear(w)?w.d0/rs*.92:w.d0/fs*.08;else w.drive=w.d0||undefined}this.dtot=W.reduce((a,w)=>a+(w.drive||0),0);this.nd=W.filter(w=>w.drive).length}
 // ручная коробка: false — передача сейчас не подходит
 shiftGear(d){const s=this.spec,g=this.gear;if(this.shift>0)return false;if(d>0){if(g<0){if(this.vz<-2)return false;this.gear=1}else if(g<s.gears.length)this.gear++;else return false}else if(g===1){if(this.vz>1.5)return false;this.gear=-1}else if(g>1){if(Math.abs(this.vz)/this.wheels[0].R*s.gears[g-2]*s.final*9.549>s.red*1.12)return false;this.gear--}else return false;this.shift=Math.max(.05,s.shiftT*this.M.sh)*(1+2.6*(this.gb||0));return true}
 input(i){this.in=i}
 pre(dt){const s=this.spec,b=this.body,i=this.in||{g:0,b:0,s:0,h:1};up.set(0,1,0).applyQuaternion(b.q);fw.set(0,0,1).applyQuaternion(b.q);sd.set(1,0,0).applyQuaternion(b.q);const vz=this.vz=b.v.dot(fw);this.speed=b.v.length();const av=Math.abs(vz);
  // педали: S тормозит, а на месте включает задний ход
  const P=this.M;let g=i.g,br=i.b;if(!this.auto&&!s.sound.el){}else if(this.gear>0&&br>0&&vz<.7&&g<.05){this.gear=-1;this.shift=.12}else if(this.gear<0&&g>0&&vz>-.7){this.gear=1;this.shift=.12}if(this.gear<0&&(this.auto||s.sound.el)){const t=g;g=br;br=t}
  if(!this.engine)g=0;const g1=Math.pow(cl(g,0,1),P.gas)*(s.sound.el&&P.gas>1.2?.9:1),rt=i.analog?Math.max(14,P.rate):P.rate;this.thr+=cl(g1-this.thr,-dt*9,dt*rt);this.brk+=cl(br-this.brk,-dt*9,dt*(i.analog?14:5.5+P.rate*.5));if(this.engine)this.fuel=Math.max(0,this.fuel-dt*(.00003+.00034*this.thr*this.rpm/s.red));this.hand=i.h;
  // автоудержание: без педалей машина сама стоит на склоне
  this.hold=g<.03&&br<.03&&(this.hold?this.speed<1.4:this.speed<.5);
  // руль: на скорости угол меньше, плюс лёгкая помощь в заносе
  const lat=b.v.dot(sd),beta=av>4?Math.atan2(lat,av):0,Hn=this.H,ice=this.world.ice||0,wetK=1-.30*(this.world.wet||0)-.38*ice;
  // запас бокового сцепления растёт со скоростью: машина остаётся послушной там, где обычная дуга стала бы огромной
  const ramp=ss3((av-Hn.v0)/(Hn.v1-Hn.v0)),B=this.B=1+Hn.boost*ramp*(P.drift?.30:this.mode==='comfort'?.85:this.mode==='race'?1.12:1)*(1-.35*(this.world.wet||0))*(1-.8*ice),aTy=s.grip*9.81*B*wetK,aLat=Math.min(aTy,9.81*Hn.ssf*(hvy(s)?.80:.96)+(B-1)*s.grip*9.81*.9);
  {// команда руля: касание — малый угол, удержание наращивает, частые нажатия ускоряют и усиливают
   const now=this.world.time,I=this.tpI=Math.max(0,(this.tpI||0)*Math.exp(-dt*(i.s?.9:1.9)));let cmd=i.s;if(!i.as&&i.s){const dir=Math.sign(i.s);if(this.hdD!==dir){this.hdD=dir;this.hdT=0}this.hdT+=dt*(1+1.6*I);const f=cl(av/45,0,1),b0=lerp2(.62,.40,f)+.30*I,tr=lerp2(.30,.62,f);cmd=dir*Math.min(1,b0+(1-b0)*ss3(this.hdT/tr))}else if(!i.as){this.hdD=0;this.hdT=0}
   const to0=Math.abs(cmd)<Math.abs(this.sIn)||cmd*this.sIn<0,om=i.as?26:(to0?12.5:lerp2(9.2,7.0,cl(av/50,0,1))*(1+.75*I)*(this.sens||1))*P.sw*Hn.resp;this.sV+=(om*om*(cmd-this.sIn)-2*om*this.sV)*dt;this.sIn=cl(this.sIn+this.sV*dt,-1,1)}
  // предел угла: сколько нужно для дуги на границе сцепления плюс рабочий увод шин. Сверх этого руль только срывает передок
  const I=this.tpI,sm=s.steerMax*(P.drift?1.22:1),need=Math.atan(this.base*aLat/(av*av+2))+Hn.slip*(1+.25*I),free=s.steerMax/(1+Math.pow(av/(s.steerV*1.6),1.35))+.05,l0=Math.min(s.steerMax,(this.assist?need*(P.drift?1+.5*cl((38-av)/18,0,1):P.lim):Math.max(need,free))),lim=P.drift&&av>4?Math.min(sm,l0+Math.abs(beta)*.9*cl((52-av)/22,.3,1)):l0;
  let tgt=this.sIn*lim;if(vz>4)tgt+=cl(beta*(P.drift?.80:.55),-sm*.75,sm*.75)*(this.sIn*beta<-.02?.5:1)*(this.assist?1:.35);tgt=cl(tgt,-sm,sm);const sp=(Math.abs(tgt)<Math.abs(this.steerA)||tgt*this.steerA<0?5.6:i.as?4.8:3.6)*s.steerMax*P.sw*Hn.resp*(1+.5*I);this.steerA+=cl(tgt-this.steerA,-sp*dt,sp*dt);
  // подвеска
  // x — сжатие подвески: 0 — колесо висит, rest — стоит на месте. Три луча на колесо: ровнее бордюры и ямы
  const W=this.wheels;dn.copy(up).negate();for(const w of W){w.on=false;w.Fz=0;w.hitB=null;if(w.off){w.x=0;continue}const lx=w.lx-s.com[0],ly=w.y-s.com[1]+.35,lz=w.z-s.com[2],mxr=w.rest+.35+w.R,cs=Math.cos(w.ang),sn=Math.sin(w.ang);let x=0;
   for(let k=0;k<3;k++){const o=(k-1)*w.R*.6,lift=w.R-Math.sqrt(w.R*w.R-o*o);ro.set(lx+sn*o,ly,lz+cs*o).applyQuaternion(b.q).add(b.p);this.world.ray(ro,dn,mxr,b,rr);if(!rr.hit||rr.n.dot(up)<.12)continue;const S=SURF[rr.s]||SURF.asphalt;let c=mxr-rr.t-lift;if(S.rough){const X=ro.x+dn.x*rr.t,Z=ro.z+dn.z*rr.t;c+=S.rough*(Math.sin(X*3.1+Z*1.7)*Math.sin(Z*2.3-X*.8)+.5*Math.sin(X*7.3)*Math.sin(Z*6.1))}
    if(c>x){x=c;w.n.copy(rr.n);w.surf=rr.s;w.pt.copy(ro).addScaledVector(dn,rr.t);w.hitB=rr.b;w.on=true}}
   w.x=Math.min(x,w.rest+s.travel+.12);if(!w.on)w.xp=0}
  // стабилизаторы и вертикальная сила
  for(const w of W){if(!w.on)continue;const o=w.pair!=null?W[w.pair]:null,dx=(w.x-w.xp)/dt;w.xp=w.x;const c=w.c*(dx>0?.8:1.25);let F=w.k*(w.sus??1)*w.x+c*(w.cs??1)*cl(dx,-6,6);const bump=w.x-(w.rest+s.travel*.86);if(bump>0)F+=w.k*9*bump;if(o&&!o.off)F+=s.arb*P.arb*w.k*(w.x-o.x);w.Fz=cl(F,0,w.load*9)}
  // двигатель и коробка
  const rat=this.gear<0?-s.rev:s.gears[this.gear-1],tot=rat*s.final;let om=0;for(const w of W)if(w.drive&&!w.off)om+=w.om*w.drive;om/=this.dtot;const wr=Math.abs(om*tot)*9.549;let clutch=1;const lr=s.idle+(s.launch-s.idle)*this.thr;if(wr<lr)clutch=.75;const rt2=Math.max(wr,lr);this.rpm+=(rt2-this.rpm)*Math.min(1,dt*14);let Te=0;
  if(this.shift>0)this.shift-=dt;else{if(this.rpm<s.red*1.01)Te=this.tq(Math.max(this.rpm,s.idle))*this.thr*this.power*(1-.65*(this.hot||0))*P.tq*(this.fuel>0?1:.2);const eb=this.thr<.05&&wr>s.idle*1.1?-s.brakeE*(this.rpm/s.red):0;Te=(Te+eb)*clutch*(eb&&!Te?sgn(om*tot)||1:1)}
  if(this.shift<=0&&this.gear>0&&this.auto){const up2=s.red*Math.min(.985,(.62+.33*this.thr)*P.up);if(this.rpm>up2&&this.gear<s.gears.length&&wr>up2*.96&&this.slipD<1.6){this.gear++;this.shift=s.shiftT*P.sh*(1+2.6*(this.gb||0))}else if(this.gear>1){const lo=wr*s.gears[this.gear-2]/s.gears[this.gear-1];if(lo<s.red*(.42+.36*this.thr)*P.up&&wr<s.red*(.30+.28*this.thr)*P.up){this.gear--;this.shift=s.shiftT*.7*P.sh*(1+2.6*(this.gb||0))}}}
  // стабилизация: мягко возвращает машину к той дуге, которую просит руль
  if(this.assist&&av>3&&W.filter(w=>w.on).length>2){const r=b.w.dot(up),mxr=aLat*1.06/av,ds=cl(vz/this.base*Math.tan(this.steerA),-mxr,mxr),k=(this.hand?.25:1)*(P.drift?P.st+.55*cl((av-30)/18,0,1):P.st),M=cl((ds-r)*Hn.yaw*(1+.35*I),-7,7)*this.Iy*this.assist*k*cl((av-3)/6,0,1);b.T.addScaledVector(up,M);
   // дрифт: машина охотно идёт боком, но не разворачивается вокруг оси
   if(P.drift){const ex=Math.abs(beta)-.60;if(ex>0&&r*beta<0)b.T.addScaledVector(up,cl(-r*(2.2+ex*14),-7,7)*this.Iy*this.assist);else if(this.thr>.5&&Math.abs(this.sIn)>.3&&Math.abs(beta)<.35&&av>6)b.T.addScaledVector(up,Math.sign(this.sIn)*.9*this.Iy)}}
  // помощь от опрокидывания: работает, пока хотя бы часть колёс на дороге, сильный удар всё равно перевернёт
  if(this.assist&&av>5){let g=0;n0.set(0,0,0);for(const w of W)if(w.on){g++;n0.add(w.n);}if(g&&g<=W.length){n0.normalize();const ti=sd.dot(n0),wr=b.w.dot(fw),ex=Math.abs(ti)-(hvy(s)?.095:.085);if(ex>0&&Math.abs(ti)<.8)b.T.addScaledVector(fw,cl(-Math.sign(ti)*ex*26-wr*3.2,-9,9)/b.ii[2]*this.assist*(Math.sign(ti)*wr>0||ex>.05?1:.4))}}
  if(this.mis>0){this.mT=(this.mT||0)-dt;if(this.mT<0){this.mT=.03+Math.random()*.22;this.mC=Math.random()<this.mis?.05+.3*Math.random():1;if(this.mC<1)this.pop=1}if(Te>0)Te*=this.mC}const Tw=Te*tot*.9,cgH=s.com[1];this.load=this.thr;let sl=0;
  // шины
  for(const w of W){if(w.off)continue;const ang=(w.steer||0)*this.steerA+w.bend+this.pull*(w.steer?1:0);w.ang=ang;let Fx=0,k=0,Tr=0,S=SURF[w.surf]||SURF.asphalt;if(w.on){const n=w.n;fr.copy(fw).multiplyScalar(Math.cos(ang)).addScaledVector(sd,Math.sin(ang));fr.addScaledVector(n,-fr.dot(n)).normalize();tf.crossVectors(n,fr);b.at(w.pt,vp);if(w.hitB)vp.sub(w.hitB.at(w.pt,n0));const vx=vp.dot(fr),vy=vp.dot(tf),wet=(this.world.wet&&S.mu>.8?1-.3*this.world.wet:this.world.wet?1-.15*this.world.wet:1)*(1-.55*(this.world.ice||0)),den=Math.max(Math.abs(vx),Math.abs(w.om*w.R)*.6,2.6),px=.095*S.peak,py=.135*S.peak,a=(w.om*w.R-vx)/den/px,c=-vy/den/py,r=H(a,c)||1e-6,ls=1-.10*cl(w.Fz/w.load-1,-.6,2.5),mu=S.mu*s.grip*(w.grip||1)*wet*ls*(w.flat?.56:1),Fm=mu*w.Fz*curve(r);Fx=Fm*a/r;let Fy=Fm*c/r;if(P.drift&&!w.steer&&a>1&&this.thr>.3){Fx*=1.12;Fy*=.94}w.slip=r;w.sx=a;w.sy=c;w.vx=vx;w.force=Fm;sl=Math.max(sl,w.drive?Math.abs(a):0);
     k=w.R*w.R*mu*w.Fz/(px*den)*(r<1?1.7:1/r);n0.copy(n).multiplyScalar(w.Fz).addScaledVector(fr,Fx).addScaledVector(tf,Fy);b.force(n0,w.pt);{const hb=this.hand>.1&&!w.steer?0:1,kB=(B-1)*hb*(S.dust?.45:1)*cl(1.5-Math.abs(c)*.22,0,1);if(kB>.001){const X=Fy*kB;n0.copy(tf).multiplyScalar(X);hp.copy(w.pt).addScaledVector(up,cgH*.94);b.force(n0,hp);n0.copy(n).multiplyScalar(w.Fz).addScaledVector(fr,Fx).addScaledVector(tf,Fy)}}if(w.hitB&&w.hitB.im<.02){w.hitB.wake();w.hitB.force(n0.negate(),w.pt)}Tr=(S.roll+(w.flat?.055:0))*w.Fz*w.R*(1+Math.abs(vx)*.012)}else{w.slip=0;w.sx=0}
   let T=w.drive?Tw*w.drive/this.dtot:0;if(w.drive&&s.lsd){const o=W[w.pair];if(o&&!o.off)T+=cl((o.om-w.om)*s.lsd*P.lsd,-900*P.lsd,900*P.lsd)}if(this.tc&&!P.drift&&w.drive&&w.sx>1.25&&this.gear>0&&!this.hand){T*=.35;this.tcT=this.world.time}
   w.om+=dt*(T-Fx*w.R)/(w.I+dt*k);let bt=this.brk*s.brakeT*(w.brake||0)*P.br;if(this.abs&&!this.absF&&w.on&&w.sx<-.92&&Math.abs(w.vx)>2.2){bt*=1-.90*cl((-w.sx-.92)/.42,0,1);if(w.sx<-1.02)this.absT=this.world.time}bt*=w.bk??1;if(this.hold)bt+=s.brakeT*.45*(w.brake||0);bt+=this.hand*s.handT*(w.hand||0)+Tr+(w.jam||0);const db=bt*dt/(w.I+dt*k*(w.on?1:0));w.om=Math.abs(w.om)<db?0:w.om-sgn(w.om)*db;w.rot+=w.om*dt}
  this.slipD=sl;const v2=b.v.lengthSq();if(v2>1){n0.copy(b.v).multiplyScalar(-.6*s.cda*Math.sqrt(v2));b.F.add(n0);b.F.addScaledVector(up,-.6*s.lift*vz*vz)}if(this.world.water){const d=this.world.water(b.p.x,b.p.z)-b.p.y;if(d>-.2){const f=cl(d+.2,0,1.6);b.F.y+=b.m*G*f*.35;b.F.addScaledVector(b.v,-b.m*f*1.1);this.inWater=d}else this.inWater=-1}
 }
 tq(r){const t=this.spec.torque;if(r<=t[0][0])return t[0][1];for(let i=1;i<t.length;i++)if(r<=t[i][0]){const f=(r-t[i-1][0])/(t[i][0]-t[i-1][0]);return t[i-1][1]+(t[i][1]-t[i-1][1])*f}return 0}
 // положение колеса относительно начала координат модели
 wheelY(w){return w.y+(w.on?w.x-w.rest:w.off?0:-this.spec.travel*.6)+(w.flat?-.022:0)}
 place(x,y,z,yaw){const b=this.body;b.q.setFromAxisAngle(a1.set(0,1,0),yaw);b.p.set(x,y,z).add(a1.set(...this.spec.com).applyQuaternion(b.q));b.v.set(0,0,0);b.w.set(0,0,0);for(const w of this.wheels){w.om=0;w.xp=w.x=w.rest}this.gear=1;this.rpm=this.spec.idle;this.steerA=0;this.sIn=0;this.sV=0;this.tpI=0;this.hdT=0;this.thr=0;b.sync()}}
