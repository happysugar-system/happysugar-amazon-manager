// Staff-supplied deterministic score; no embedded business records.
const clip=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const CFG={abcA:.7,abcB:.9,minP:200,minC:30,low:.6,top:50,mid:30,saleAdj:.7};
const median=a=>{a=[...a].sort((x,y)=>x-y);const n=a.length;return n?(n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2):null};
function agg(m){if(m._agg)return m._agg;const o=new Map();for(const r of m.rows){let e=o.get(r[0]);if(!e)o.set(r[0],e={p:r[0],s:0,v:0,q:0,r:0,x:0,ch:[]});e.s+=r[2];e.v+=r[3];e.q+=r[4];e.r+=r[5];e.x+=r[7];e.ch.push(r)}
 const l=[...o.values()].filter(e=>e.s>0||e.r>0).sort((a,b)=>b.r-a.r),T=l.reduce((t,e)=>t+e.r,0),TS=l.reduce((t,e)=>t+e.s,0);let c=0;
 l.forEach((e,i)=>{e.rank=i&&l[i-1].r===e.r?l[i-1].rank:i+1;const b=T?c/T:0;c+=e.r;e.sh=T?e.r/T:0;e.cum=T?c/T:0;e.abc=e.r>0&&b<CFG.abcA?'A':e.r>0&&b<CFG.abcB?'B':'C';e.cvr=e.s?e.q/e.s:null});
 let cv=l.filter(e=>e.s>=CFG.minP).map(e=>e.cvr);const base=(cv.length>=5?median(cv):.02)||.02;
 const R={l,by:new Map(l.map(e=>[e.p,e])),T,TS,Q:l.reduce((t,e)=>t+e.q,0),base};Object.defineProperty(m,'_agg',{value:R,configurable:true});return R}
function analyze(months,key){const ks=Object.keys(months).sort(),e=ks.indexOf(key),win=ks.slice(Math.max(0,e-5),e+1),A=win.map(k=>agg(months[k])),i=win.length-1,cur=A[i],base=cur.base,sale=!!months[key].sale;
 const g=(j,p,c)=>A[j].by.get(p)?.[c]||0,sum=(p,c,a,b)=>{let t=0;for(let j=Math.max(0,a);j<b;j++)t+=g(j,p,c);return t};
 const tr=(p,c)=>{const n=i-2;if(n<1)return null;const b=sum(p,c,0,n)/n;return b?sum(p,c,n,i+1)/3/b:null},T=v=>v===null?.4:clip((v-.8)/.5);
 const out=cur.l.map(o=>{const p=o.p,r={...o,base,win,hist:win.map((k,j)=>A[j].by.get(p)||null)};
  const first=r.hist.findIndex(h=>h&&h.s>0);r.age=first<0?1:i-first+1;r.isNew=first>0&&r.age<=2;const aN=r.hist.filter(h=>h&&h.abc=='A').length;r.aN=aN;r.aRun=0;for(let j=i;j>=0&&r.hist[j]?.abc=='A';j--)r.aRun++;
  const v=r.ch.filter(c=>c[2]>=CFG.minC),cv=v.map(c=>c[4]/c[2]);r.nv=v.length;r.n0=v.filter(c=>!c[4]).length;r.lo=cv.filter(c=>c<base*CFG.low).length;r.cd=cv.length?Math.max(...cv)-Math.min(...cv):null;
  r.tr=tr(p,'r');r.ts=tr(p,'s');r.small=r.s<CFG.minP;r.diff=r.cvr===null?null:r.cvr-base;r.good=r.cvr!==null&&r.cvr>=base;r.price=r.q?r.r/r.q:null;r.ret=r.q?r.x/r.q:null;
  const gap=r.good?0:base-(r.cvr||0);r.conf=r.s<200?.4:r.s<300?.6:r.s<500?.8:r.s<1000?.9:1;
  r.fc=!r.good&&!r.small?Math.round(Math.max(.005,gap*.5)*r.s*(r.price??(cur.Q?cur.T/cur.Q:0))):null;
  const prev=i?g(i-1,p,'r'):0,pa=i?r.hist[i-1]?.abc:null;r.prevAbc=pa||'';
  r.judge=r.isNew?'新商品につき判定保留':r.abc=='A'?(pa=='A'?(sale&&prev&&r.r>=prev*1.5?'一時的Aの可能性':'継続A'):sale&&i&&(!prev||r.r>=prev*1.5)?'一時的Aの可能性':'Aへ上昇'):pa=='A'?'B/Cへ低下':'－';
  // 配点: 売上規模20 / セッション15 / CVRギャップ25 / A実績・トレンド10 / 子ASIN10 / 予測増加額20
  const P=r.parts={売上規模:10*clip(r.sh/.05)+({A:6,B:3.6,C:1.5})[r.abc]+4*clip((11-r.rank)/10),セッション:9*clip(r.s/5000)+6*clip((cur.TS?r.s/cur.TS:0)/.05),トレンド:4*aN/r.age+3*T(r.tr)+3*T(r.ts),
   CVRの低さ:r.conf*25*clip(gap/base/.5),子ASINの弱点:r.ch.length>1&&r.nv?r.conf*10*(.4*clip(r.cd/.02)+.3*r.lo/r.nv+.3*r.n0/r.nv):0,予測増加額:r.conf*20*clip((cur.T?(r.fc||0)/cur.T:0)/.01)};
  r.raw=Object.values(P).reduce((a,b)=>a+b,0);r.part=r.good&&(r.n0>=2||r.lo>=2);
  let m=1;if(r.good)m=r.part?.5:.25;if(r.small)m=Math.min(m,.4);if(!r.q)m=Math.min(m,.4)*.5;if(r.isNew)m=Math.min(m,.3);if(r.judge=='一時的Aの可能性')m*=CFG.saleAdj;r.mult=m;r.score=Math.round(r.raw*m*10)/10;
  r.pr=r.score>=80?'S':r.score>=65?'A':r.score>=50?'B':r.score>=35?'C':'D';
  r.kbn=r.part?'部分改善':r.good?(r.small?'様子見（小標本・CVR良好）':r.s>=1000&&r.abc=='A'?'ベンチマーク':'成功商品'):r.isNew?'様子見（新商品）':r.judge=='一時的Aの可能性'?'様子見（セール影響）':r.small?'様子見（小標本）':r.score>=CFG.top?'最優先改善':r.score>=CFG.mid?'重点改善':'改善検討';
  const n=i-2,dc=n>=1&&sum(p,'s',n,i+1)&&sum(p,'s',0,n)?sum(p,'q',n,i+1)/sum(p,'s',n,i+1)-sum(p,'q',0,n)/sum(p,'s',0,n):0;
  r.state=r.isNew?'新商品':r.tr===null?'データ不足':r.tr>=1.3?'急成長':r.tr>=1.1?'成長中':r.tr<.7?'急下降':r.tr<.9?'下降傾向':dc>=.003?'CVR改善中':dc<=-.003?(r.ts>=1.1?'流入増加・CVR低下':'CVR悪化'):r.ts<=.9?'流入減少・CVR安定':'安定';
  return r});
 return{key,win,A,base,sale,T:cur.T,TS:cur.TS,Q:cur.Q,l:out}}

export { analyze, agg, CFG };
export const STORES = ['HAPPYSUGAR','AKAAKA','SUNNYGLOW'];
export const dayShift=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export function monthBounds(key){
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(key))throw Error('invalid month');
  const [y,m]=key.split('-').map(Number);
  return {from:key+'-01',to:new Date(Date.UTC(y,m,0)).toISOString().slice(0,10)};
}
export function previousMonth(key){return dayShift(monthBounds(key).from,-1).slice(0,7)}
export function windowsFor(meta, stores, today){
  const max=dayShift(today,-2), ready=meta.filter(r=>r.status==='ready'&&r.success_at&&r.data_to<=max&&stores.includes(r.account_code));
  const complete=(from,to)=>stores.every(a=>ready.some(r=>r.account_code===a&&r.data_from===from&&r.data_to===to));
  const exact=[...new Set(ready.map(r=>r.data_from.slice(0,7)))].filter(k=>{const w=monthBounds(k);return complete(w.from,w.to)}).sort().reverse();
  const rolling=[...new Set(ready.filter(r=>r.data_from===dayShift(r.data_to,-29)).map(r=>r.data_to))].sort().reverse().find(to=>complete(dayShift(to,-29),to)&&complete(dayShift(to,-59),dayShift(to,-30)));
  return {exact,rolling};
}
const validNum=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
export function normalizeReport(row){
  if(!row||row.status!=='ready'||!row.success_at||!Array.isArray(row.payload?.items))throw Error('report unavailable');
  const items=row.payload.items, counts=new Map(), names=new Map(), skus=new Map(), rejected=[];
  for(const x of items){if(x?.asin)counts.set(x.asin,(counts.get(x.asin)||0)+1)}
  const rows=[];
  for(const x of items){
    if(!x||x.conflict||!/^([A-Z0-9]{10})$/.test(x.asin||'')||!x.sku||counts.get(x.asin)!==1||![x.sales,x.units,x.sessions].every(validNum)){rejected.push(x?.asin||'?');continue}
    // Cache is SKU-granularity; parent ASIN and refund count are not yet stored.
    // Do not infer relationships or present unknown refunds as zero in the UI.
    rows.push([x.asin,x.asin,x.sessions,validNum(x.pageviews)?x.pageviews:0,x.units,x.sales,validNum(x.orders)?x.orders:0,0,validNum(x.buybox)?x.buybox:0]);
    skus.set(x.asin,x.sku);
  }
  return {rows,skus,names,rejected,sourceCount:items.length};
}
export function contiguousMonths(months,key){
  let k=key;const out={};
  for(let i=0;i<6&&months[k];i++,k=previousMonth(k))out[k]=months[k];
  return out;
}
export function scoreReport(reports,key){
  const result=analyze(contiguousMonths(reports,key),key);
  return {...result,l:result.l.filter(x=>Number.isFinite(x.score)).sort((a,b)=>b.score-a.score||b.r-a.r)};
}
export function summarizeOrders(items,asin,sku){
  const days=new Map(),prices=new Map();let excluded=0,pending=0;
  const accepted=new Set(['PENDING','PENDING_AVAILABILITY','UNSHIPPED','PARTIALLY_SHIPPED','SHIPPED','INVOICE_UNCONFIRMED']);
  for(const x of items||[]){
    if(x?.asin!==asin||x?.sku!==sku)continue;
    if(!accepted.has(x.status)||!Number.isInteger(x.quantity)||x.quantity<=0||!validNum(x.unitPrice)||!x.created||!Number.isFinite(Date.parse(x.created))){excluded++;continue}
    if(x.status!=='SHIPPED')pending++;
    const d=new Date(Date.parse(x.created)+9*3600000).toISOString().slice(0,10),v=days.get(d)||{date:d,units:0,sales:0,prices:new Map()};
    v.units+=x.quantity;v.sales+=x.quantity*x.unitPrice;v.prices.set(x.unitPrice,(v.prices.get(x.unitPrice)||0)+x.quantity);days.set(d,v);
    prices.set(x.unitPrice,(prices.get(x.unitPrice)||0)+x.quantity);
  }
  return {days:[...days.values()].sort((a,b)=>a.date.localeCompare(b.date)),prices:[...prices].sort((a,b)=>b[0]-a[0]),excluded,pending};
}
// Parent relations come only from the CHILD report itself; never guess from SKU or title.
export function normalizeParentReport(row){
 if(row?.status!=='ready'||!row.success_at||row.payload?.granularity!=='CHILD'||!Array.isArray(row.payload.items))throw Error('parent report unavailable');
 const ids=new Set(),rows=[],children=new Map(),skus=new Map(),rejected=[],counts=new Map();
 for(const x of row.payload.items){
   if(!x||!/^([A-Z0-9]{10})$/.test(x.asin||'')||!/^([A-Z0-9]{10})$/.test(x.parentAsin||'')||ids.has(x.parentAsin+'|'+x.asin)||![x.sales,x.units,x.sessions].every(validNum))throw Error('ambiguous parent report');
   ids.add(x.parentAsin+'|'+x.asin);counts.set(x.asin,(counts.get(x.asin)||0)+1);
   rows.push([x.parentAsin,x.asin,x.sessions,validNum(x.pageviews)?x.pageviews:0,x.units,x.sales,validNum(x.orders)?x.orders:0,validNum(x.refunds)?x.refunds:0,validNum(x.buybox)?x.buybox:0]);
   const list=children.get(x.parentAsin)||[];list.push(x);children.set(x.parentAsin,list);
 }
 const multiParent=new Set([...counts].filter(([,n])=>n>1).map(([a])=>a));
 if(multiParent.size&&row.payload.reconciled!==true)throw Error('unreconciled parent report');
 return {rows,children,skus,rejected,sourceCount:rows.length,parentMode:true,multiParent};
}
// Use existing exact store+SKU+ASIN associations; ambiguous child SKU is not automatically joined.
export function linkedChildren(group,asin,catalog){
 const raw=group.children?.get(asin)||[{asin,sku:group.skus.get(asin)}];
 return raw.map(child=>{
   const candidates=catalog.filter(p=>p?.asin===child.asin&&(child.sku?child.sku===p.sku:true)&&!p.ambiguous);
   const p=candidates.length===1?candidates[0]:null;
   const crossParent=group.multiParent?.has(child.asin)===true;const metrics=crossParent?null:p;
   const known=n=>typeof n==='number'&&Number.isFinite(n);
   return {...child,sku:p?.sku??child.sku??null,title:p?.catalog?.title??p?.sku??child.asin,ambiguous:candidates.length>1,crossParent,
     available:known(metrics?.available)?metrics.available:null,stockDays:known(metrics?.days)?metrics.days:null,
     acos:metrics?.adsValid&&known(metrics.acos)?metrics.acos:null,adCost:metrics?.adsValid&&known(metrics.ads?.cost)?metrics.ads.cost:null,
     profit:known(metrics?.profit)?metrics.profit:null,margin:known(metrics?.margin)?metrics.margin:null,period:metrics?.dates??null,
     cost:metrics?.ref?.cost_manager&&known(metrics.ref.landed_cost)?metrics.ref.landed_cost:null,costDate:metrics?.ref?.cost_manager?metrics.ref.source_date??null:null,
     linked:!!p,notes:p?.notes??[],refunds:validNum(child.refunds)?child.refunds:null};
 });
}
export function sixMonthKeys(today){let k=today.slice(0,7);const out=[];for(let n=0;n<6;n++){k=previousMonth(k);out.push(k)}return out}
