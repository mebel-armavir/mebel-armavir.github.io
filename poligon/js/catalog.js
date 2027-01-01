// Модуль каталога. Не зависит от страницы: его можно подключить прямо в игру.
//   import { Catalog } from './catalog.js';
//   const cat = await Catalog.load('./');
//   cat.search({ q: 'бмв е46', type: 's' })  -> [vehicle, ...]
//   cat.get('bmw-3-series-e46').v            -> версии
//   cat.asset(id)                            -> { status, ... } какая 3D-модель доступна
export const TYPE={s:'Седан',h:'Хэтчбек',w:'Универсал',c:'Купе',v:'Кабриолет, родстер',y:'Суперкар',x:'Кроссовер, SUV',o:'Внедорожник',p:'Пикап',m:'Минивэн',n:'Фургон',k:'Микрокар',l:'Представительский',u:'Довоенный',t:'Грузовик',r:'Седельный тягач',d:'Самосвал',D:'Карьерный самосвал',b:'Автобус',q:'Спецтехника',a:'Военная техника'};
export const CHECK=['Не сверено с источником','Модель есть в источнике, поколения и годы не сверены','Годы сверены с источником'];
export const REGION={eu:'Европа',as:'Азия',us:'США',su:'СССР и СНГ'};
const ALIAS={lamborghini:'ламборджини ламборгини ламба lambo',ferrari:'феррари',bmw:'бмв бумер беха',mercedes:'мерседес мерс бенц mb benz',audi:'ауди',porsche:'порше порш',volkswagen:'фольксваген фольц vw',mclaren:'макларен',bentley:'бентли',bugatti:'бугатти',renault:'рено',volvo:'вольво',toyota:'тойота тоета',nissan:'ниссан датсун datsun',hyundai:'хендай хундай хёндэ хендэ',ford:'форд',chevrolet:'шевроле шеви chevy',tesla:'тесла',lada:'ваз vaz жигули автоваз avtovaz zhiguli',moskvich:'moskvich moskvitch azlk азлк иж izh',uaz:'uaz',gaz:'gaz volga',paz:'paz',kamaz:'kamaz камаз',ural:'ural',zil:'zil zis amo зис амо',maz:'maz',belaz:'belaz',kraz:'kraz yaaz яаз'};
// частые русские названия, которые не угадываются по буквам
const WORDS={'скайлайн':'skyline','камаро':'camaro','корвет':'corvette','чарджер':'charger','каен':'cayenne','кайен':'cayenne','кайенн':'cayenne','каймен':'cayman','тайкан':'taycan','макан':'macan','джетта':'jetta','тигуан':'tiguan','туарег':'touareg','транспортер':'transporter','крузак':'land cruiser','крузер':'cruiser','ленд':'land','прадо':'prado','хайлюкс':'hilux','хайс':'hiace','альфард':'alphard','марк':'mark','чайзер':'chaser','целика':'celica','супра':'supra','приус':'prius','ярис':'yaris','раф4':'rav4','рав4':'rav4','силвия':'silvia','сильвия':'silvia','кашкай':'qashqai','жук':'juke','патрол':'patrol','икстрейл':'x-trail','экстрейл':'x-trail','теана':'teana','мурано':'murano','альмера':'almera','гетс':'getz','гетц':'getz','крета':'creta','туссан':'tucson','туксон':'tucson','сантафе':'santa fe','солярис':'solaris','акцент':'accent','элантра':'elantra','соната':'sonata','транзит':'transit','эксплорер':'explorer','рейнджер':'ranger','раптор':'raptor','круз':'cruze','авео':'aveo','лачетти':'lacetti','каптива':'captiva','тахо':'tahoe','дастер':'duster','сценик':'scenic','аркана':'arkana','меган':'megane','клио':'clio','логан':'logan','спринтер':'sprinter','вито':'vito','актрос':'actros','гелик':'g-class','гелендваген':'g-class','кубик':'g-class','урус':'urus','хуракан':'huracan','авентадор':'aventador','галлардо':'gallardo','диабло':'diablo','каунтач':'countach','мурселаго':'murcielago','вейрон':'veyron','широн':'chiron','чирон':'chiron','континенталь':'continental','бентайга':'bentayga','энцо':'enzo','жучок':'beetle','битл':'beetle','шишига':'газ-66','буханка':'буханка','шаха':'2106','пятёрка':'2105','девяносто':'','кибертрак':'cybertruck'};
const RU={а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'i',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'ts',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'i',ь:'',э:'e',ю:'u',я:'a'};
const base=s=>s.toLowerCase().replace(/ё/g,'е').normalize('NFD').replace(/[\u0300-\u0305\u0307-\u036f]/g,'').normalize('NFC');
const phon=s=>base(s).replace(/[а-я]/g,c=>RU[c]??c).replace(/ou/g,'u').replace(/ph/g,'f').replace(/c(?=[eiy])/g,'s').replace(/ch/g,'\u0001').replace(/[cq]/g,'k').replace(/\u0001/g,'ch').replace(/x/g,'ks').replace(/w/g,'v').replace(/y/g,'i').replace(/([a-z])\1/g,'$1');
const squash=s=>s.replace(/[^a-zа-я0-9]+/g,'');
export class Catalog{
 static async load(url='./',tick){const get=async f=>{const r=await fetch(url+f);if(!r.ok)throw Error(f+' '+r.status);if(f!=='vehicles.json'||!tick||!r.body)return r.json();const rd=r.body.getReader(),p=[];let n=0;for(;;){const{done,value}=await rd.read();if(done)break;p.push(value);tick(n+=value.length)}return JSON.parse(await new Blob(p).text())};
  const[v,b,a,s]=await Promise.all(['vehicles.json','brands.json','assets.json','starter.json'].map(get));return new Catalog(v,b,a,s)}
 constructor(vehicles,brands,assets,starter){this.all=vehicles;this.brands=brands;this.starter=starter;this.assets=assets;this.byBrand=Object.fromEntries(brands.map(b=>[b.id,{...b,items:[]}]));this.byId=new Map;this.byAsset=new Map(assets.map(a=>[a.vehicle,a]));
  for(const r of vehicles){this.byId.set(r.id,r);const B=this.byBrand[r.b];B.items.push(r);const bn=base(B.name+' '+(ALIAS[r.b]||'')),mn=base(r.m+' '+r.g),x=base((r.v||[]).join(' ')+' '+TYPE[r.t]+' '+(r.spec||'')),xq=(r.v||[]).map(k=>squash(base(k))).join(' ');const m=squash(mn),p=squash(phon(r.m+' '+r.g));r._s=bn+' '+mn+' '+m+' '+x+' '+xq+' '+phon(bn)+' '+phon(mn)+' '+p+' '+phon(x);r._m=mn+' '+m+' '+phon(mn);r._b=bn+' '+phon(bn);Object.defineProperties(r,{_s:{enumerable:false},_m:{enumerable:false},_b:{enumerable:false}})}}
 get(id){return this.byId.get(id)}
 brand(id){return this.byBrand[id]}
 name(r){return this.byBrand[r.b].name.replace(' (ВАЗ)','')+' '+r.m.replace(/^(ВАЗ|ГАЗ|УАЗ|ПАЗ|КамАЗ|Урал|ЗИЛ|МАЗ|БелАЗ|КрАЗ|Москвич)[- ]/,'$1-').replace(new RegExp('^'+this.byBrand[r.b].name+'[- ]'),'')}
 years(r){return r.y0==null?'годы неизвестны':r.y1===0?`${r.y0} — сейчас`:r.y1==null?`с ${r.y0}`:r.y1===r.y0?String(r.y0):`${r.y0}–${r.y1}`}
 // поколения той же модели
 generations(r){return this.byBrand[r.b].items.filter(x=>x.m===r.m)}
 models(brand){const m=new Map;for(const r of this.byBrand[brand].items)m.has(r.m)?m.get(r.m).push(r):m.set(r.m,[r]);return m}
 // status: ready — файл подключён, found — свободная модель найдена, но файла нет, placeholder — только заглушка
 asset(id){return this.byAsset.get(id)||{vehicle:id,status:'placeholder'}}
 search({q='',brand='',type='',region='',decade='',check='',model3d=''}={}){
  const tk=base(q).split(/[\s,]+/).filter(Boolean).map(t=>{const w=WORDS[t],s=squash(t)||t,p=squash(phon(t));return w?[base(w),squash(base(w))]:p.length>1||/\d/.test(p)?[t,s,p]:[t,s]});const out=[];
  for(const r of this.all){if(brand&&r.b!==brand||type&&r.t!==type||region&&this.byBrand[r.b].region!==region||check!==''&&r.s!==+check)continue;if(decade){const a=+decade,z=r.y1===0?2030:r.y1??r.y0;if(r.y0==null||r.y0>a+9||z<a)continue}if(model3d&&this.asset(r.id).status!==model3d)continue;
   let sc=0,ok=1;for(const t of tk){if(!t.some(x=>r._s.includes(x))){ok=0;break}if(t.some(x=>(' '+r._m).includes(' '+x+' ')||r._m.endsWith(' '+x)))sc+=5;else if(t.some(x=>(' '+r._m).includes(' '+x)))sc+=3;else if(t.some(x=>r._m.includes(x)||r._b.includes(x)))sc+=1}if(ok)out.push([sc,r])}
  if(tk.length)out.sort((a,b)=>b[0]-a[0]);return out.map(x=>x[1])}
}
