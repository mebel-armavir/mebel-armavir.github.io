// Фоновый поток: собирает плитки карты Сочи, чтобы игра не дёргалась
let G=null,S=null;
const walk=(o,T,seen)=>{if(!o||typeof o!=='object'||seen.has(o))return;seen.add(o);if(ArrayBuffer.isView(o)){if(!T.includes(o.buffer))T.push(o.buffer);return}for(const k in o)walk(o[k],T,seen)};
onmessage=async e=>{const d=e.data;try{if(d.init){const m=await import(d.mod);S=new m.Src(d.url,d.q);await S.init();G=new m.Gen(S);if(d.skip)G.skip=d.skip;postMessage({ok:1});return}const r=await G.node(d.l,d.i,d.j);S.drop(70);
 // сами дороги остаются в кеше потока, поэтому отдаём копии
 if(r.ways)for(const w of r.ways){w.x=w.x.slice();w.y=w.y.slice();w.z=w.z.slice();w.bk=w.bk.slice()}const T=[];walk(r,T,new Set);postMessage({id:d.id,r},T)}catch(x){postMessage({id:d.id,err:String(x&&x.stack||x)})}};
