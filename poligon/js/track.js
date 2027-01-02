// Гоночные кольца Сочи: стыки полотна, точки отсчёта круга, секундомер
// стыки участков автодрома, которых нет в исходных данных: [x,z,направление] начала и конца
export const GAPS=[[-19377.6,-19589,-.9175,-.3976,-19478.3,-19616.2,-.995,.1],[-19643.2,-19760.8,.8954,-.4453,-19538.7,-19787.6,.9641,-.2655],[-18902.7,-19431.7,-.9982,-.0603,-18942.9,-19437.5,-.9865,-.1636],[-18600.4,-19512.9,.2,.977,-18600.1,-19508.5,-.178,.984]];
export const gapWays=(i,j,PK)=>GAPS.filter(g=>Math.floor(g[0]/PK)===i&&Math.floor(g[1]/PK)===j).map(([x0,z0,ax,az,x1,z1,bx,bz])=>{const L=Math.hypot(x1-x0,z1-z0),n=Math.max(2,Math.ceil(L/6)),X=[],Z=[];for(let k=0;k<=n;k++){const t=k/n,u=t*t,v=u*t,a=2*v-3*u+1,b=v-2*u+t,c=3*u-2*v,d=v-u;X.push(a*x0+b*ax*L+c*x1+d*bx*L);Z.push(a*z0+b*az*L+c*z1+d*bz*L)}return{X,Z}});
// кольца: линия старта (точка и направление), контрольные точки по порядку
export const LOOPS=[{id:'auto',n:'Сочи Автодром',L:5.85,x:-19130.8,z:-19482.7,tx:-.94,tz:-.342,cp:[[-20076,-19402.7],[-18750.8,-19810.7],[-18669,-19843.7]]},
 {id:'sirius',n:'Сириус Автодром',L:2.31,x:-19535.4,z:-19610.5,tx:-.994,tz:.106,cp:[[-19941,-19275.3],[-19989,-19517.9],[-19478,-19660]],r:60},
 {id:'kart',n:'Сочинский картодром',L:1.21,x:-3217.6,z:9400.6,tx:-.999,tz:.034,cp:[[-3233.8,9184.5],[-3192.6,9185.7]],r:26}];
const fmt=t=>{const m=Math.floor(t/60),s=t-m*60;return m+':'+(s<10?'0':'')+s.toFixed(2).replace('.',',')};
let BEST={};try{BEST=JSON.parse(localStorage.getItem('pol_laps')||'{}')}catch{}
// секундомер: круг засчитан, если пройдены все точки и пересечена линия старта по ходу
export class Laps{constructor(){this.s=LOOPS.map(()=>({on:0,t:0,k:0,d:0,last:0}));this.txt='';this.act=0}
 reset(){for(const s of this.s){s.on=0;s.k=0}this.txt=''}
 update(dt,p,car,say){let show=null;LOOPS.forEach((L,i)=>{const s=this.s[i],X=p.x-L.x,Z=p.z-L.z;if(Math.abs(X)>2600||Math.abs(Z)>2600){s.on=0;return}const f=X*L.tx+Z*L.tz,l=Math.abs(X*L.tz-Z*L.tx);if(s.on){s.t+=dt;const c=L.cp[s.k];if(c&&Math.hypot(p.x-c[0],p.z-c[1])<(L.r||46)+8)s.k++;s.idle=(s.idle||0)+dt}
   if(s.d<0&&f>=0&&f<30&&l<14){const key=L.id+'_'+car,b=BEST[key];if(s.on&&s.k>=L.cp.length){const t=s.t;s.last=t;if(!b||t<b){BEST[key]=+t.toFixed(3);try{localStorage.setItem('pol_laps',JSON.stringify(BEST))}catch{}say(b?'Лучший круг: '+fmt(t)+', быстрее на '+(b-t).toFixed(2).replace('.',','):'Круг: '+fmt(t))}else say('Круг: '+fmt(t)+', отставание '+(t-b).toFixed(2).replace('.',','));s.t=0;s.k=0}else if(!s.on||s.t>5){if(!s.on||s.k)say(L.n+': круг начался');s.on=1;s.t=0;s.k=0}s.on=1}
   s.d=Math.abs(f)<60&&l<14?f:s.d<0&&Math.abs(f)>60?0:s.d;if(Math.abs(f)>=60)s.d=0;if(s.on&&s.t>1500)s.on=0;if(s.on&&(!show||s.k>show.s.k||s.k===show.s.k&&L.L<show.L.L&&0))show={s,L}});
  // на общем участке показываем кольцо, где пройдено больше точек
  this.txt=show?{t:fmt(show.s.t),b:BEST[show.L.id+'_'+car]?fmt(BEST[show.L.id+'_'+car]):'',n:show.L.n,l:show.s.last?fmt(show.s.last):''}:'';return this.txt}}
