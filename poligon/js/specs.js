// Характеристики машин. Колёса: x — влево, z — вперёд. drive/brake/hand — доли.
const axle=(z,x,y,R,w,o)=>[{x,y,z,R,w,...o,pair:0},{x:-x,y,z,R,w,...o,pair:0}];
const wheels=(...ax)=>{const r=[];for(const a of ax){const i=r.length;a[0].pair=i+1;a[1].pair=i;r.push(...a)}return r};
import {FIT} from './real.js';import {FSPECS} from './garage.js';import {DKS} from './collect.js';
export const SPECS={...DKS,...FSPECS,
 concept:{cls:'Особые',name:'Concept GT',kind:'Суперкар',info:'Концепт Khronos, не серийная машина',mass:1420,com:[0,.44,-.08],inertia:[1900,2250,560],boxes:[{c:[0,.50,.0],h:[.93,.27,2.12]},{c:[0,.86,-.25],h:[.66,.22,1.05]}],
  wheels:wheels(axle(1.32,.80,.345,.345,.26,{steer:1,brake:1.25,drive:.35}),axle(-1.30,.80,.355,.355,.31,{drive:.65,brake:.75,hand:1})),travel:.10,freq:2.3,damp:.62,arb:.55,
  torque:[[900,360],[2500,560],[4500,680],[6500,690],[7800,610],[8400,520]],idle:950,red:8300,launch:3400,gears:[3.1,2.18,1.63,1.29,1.03,.84,.68],rev:2.9,final:3.7,shiftT:.10,brakeE:120,grip:1.18,cda:.66,lift:1.5,steerMax:.60,steerV:17,brakeT:3300,handT:3600,lsd:45,sound:{cyl:8,base:.9,rough:.35}},
 classic:{cls:'Классика',name:'Классика 1.6',kind:'Седан',info:'Своя модель, собирательный образ',mass:1060,com:[0,.55,.04],inertia:[1450,1650,420],boxes:[{c:[0,.62,0],h:[.80,.32,2.02]},{c:[0,1.14,-.22],h:[.66,.26,.98]}],
  wheels:wheels(axle(1.26,.675,.30,.30,.175,{steer:1,brake:1.3}),axle(-1.20,.66,.30,.30,.175,{drive:1,brake:.7,hand:1})),travel:.15,freq:1.45,damp:.42,arb:.30,
  torque:[[800,85],[1800,108],[3200,122],[4500,116],[5600,96],[6400,70]],idle:850,red:6200,launch:2400,gears:[3.67,2.10,1.36,1,.82],rev:3.53,final:3.9,shiftT:.28,brakeE:45,grip:.86,cda:.92,lift:-.05,steerMax:.64,steerV:15,brakeT:1500,handT:1900,lsd:0,sound:{cyl:4,base:1,rough:.6}},
 ranger:{cls:'Внедорожники',name:'Кордон 4×4',kind:'Внедорожник',info:'Своя модель, собирательный образ',mass:1880,com:[0,.66,.05],inertia:[2500,2700,900],boxes:[{c:[0,.95,0],h:[.88,.38,1.98]},{c:[0,1.58,-.32],h:[.80,.34,1.45]}],
  wheels:wheels(axle(1.22,.73,.40,.40,.26,{steer:1,brake:1.2,drive:.5,grip:1.05}),axle(-1.18,.73,.40,.40,.26,{drive:.5,brake:.8,hand:1,grip:1.05})),travel:.24,freq:1.5,damp:.45,arb:.22,
  torque:[[700,190],[1500,265],[2600,290],[3800,270],[4800,220],[5200,170]],idle:750,red:4900,launch:2000,gears:[4.2,2.6,1.65,1.12,.83],rev:4.1,final:4.6,shiftT:.30,brakeE:90,grip:.80,cda:1.55,lift:0,steerMax:.62,steerV:12,brakeT:2600,handT:3200,lsd:160,sound:{cyl:4,base:.8,rough:.8}},
 titan:{cls:'Особые',name:'Титан 6×6',kind:'Самосвал',info:'Своя модель, собирательный образ',mass:11800,com:[0,1.18,-.1],inertia:[52000,55000,13000],boxes:[{c:[0,1.75,2.55],h:[1.22,1.10,.98]},{c:[0,1.02,-.6],h:[1.02,.36,3.1]},{c:[0,1.98,-1.35],h:[1.24,.62,2.35]}],
  wheels:wheels(axle(2.35,1.02,.60,.60,.38,{steer:1,brake:1.1,drive:.34}),axle(-1.25,1.02,.60,.60,.40,{drive:.33,brake:.95,hand:1}),axle(-2.60,1.02,.60,.60,.40,{drive:.33,brake:.95,hand:1})),travel:.22,freq:1.35,damp:.45,arb:.35,
  torque:[[600,1000],[1100,1450],[1500,1500],[1900,1350],[2300,1050],[2600,700]],idle:650,red:2450,launch:1300,gears:[7.8,5.2,3.6,2.5,1.75,1.27,1],rev:7.4,final:5.4,shiftT:.42,brakeE:520,grip:.80,cda:5.6,lift:0,steerMax:.66,steerV:10,brakeT:13500,handT:16000,lsd:900,sound:{cyl:6,base:.55,rough:1}}
};
for(const k in SPECS)if(FIT[k])SPECS[k].fit=FIT[k];
