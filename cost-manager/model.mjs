// Cost calculation, independent of the live sales/registration system.
// All authoritative amounts are integer JPY cents; no AI/API calls.
const key=(...p)=>JSON.stringify(p);
export const ACCOUNTS=['HAPPYSUGAR','Akaaka','SunnyGlow'];
const CATS=['international','duty','vat','localVat','agency','other'];
export const LABELS={goods:'商品代金',domestic:'中国国内送料',option:'オプション費',orderAgency:'購入代行手数料',international:'国際送料',duty:'関税',vat:'輸入消費税',localVat:'地方消費税',agency:'通関・立替手数料',other:'その他'};
const required=(v,label)=>{if(v===undefined||v===null||String(v).trim()==='')throw Error(label+'がありません');return String(v).trim()};
const num=(v,label,{zero=true,integer=false}={})=>{if(v===null||v===undefined||String(v).trim()==='')throw Error(label+'が未入力');let n=Number(v);if(!Number.isFinite(n)||n<0||(!zero&&n===0)||(integer&&!Number.isSafeInteger(n)))throw Error(label+'の数値が不正');return n};
const cents=(v,label)=>{const n=Math.round(num(v,label)*100);if(!Number.isSafeInteger(n))throw Error(label+'が範囲外');return n};
const add=(a,b)=>{let n=a+b;if(!Number.isSafeInteger(n))throw Error('金額が範囲外');return n};
const sum=a=>a.reduce(add,0);
const buckets=(rows,fn)=>{const m=new Map();for(const r of rows){const k=fn(r);if(!m.has(k))m.set(k,[]);m.get(k).push(r)}return m};
const unique=(rows,fn,label)=>{const m=new Map();for(const r of rows){const k=fn(r);if(m.has(k))throw Error(label+'が重複しています');m.set(k,r)}return m};
const account=a=>{if(!ACCOUNTS.includes(a))throw Error('店舗名を確認してください');return a};
// Largest remainder, stable by ID, retains every cent (including partial purchase costs).
export function allocate(total,weights){
  if(!Number.isSafeInteger(total)||total<0||!Array.isArray(weights)||!weights.length)throw Error('配賦金額が不正');
  let w=weights.map(x=>BigInt(num(x,'配賦数量',{integer:true}))), den=w.reduce((a,b)=>a+b,0n);
  if(den===0n)throw Error('配賦数量が0');
  let a=w.map((n,i)=>({i,v:Number(BigInt(total)*n/den),rem:BigInt(total)*n%den}));
  let left=total-sum(a.map(x=>x.v));
  a.sort((x,y)=>x.rem===y.rem?x.i-y.i:x.rem>y.rem?-1:1);
  for(let i=0;i<left;i++)a[i].v++;
  return a.sort((x,y)=>x.i-y.i).map(x=>x.v);
}
const day=v=>{let s=required(v,'出荷日');if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)throw Error('出荷日が不正');return s};
export function calculate(input){
  const orders=(input.orders||[]).map(x=>({...x,account:account(x.account),id:required(x.id,'発注明細ID'),sku:required(x.sku,'構成SKU'),quantity:num(x.quantity,'発注数量',{integer:true,zero:false}),unitCny:num(x.unitCny,'商品単価'),domesticCny:num(x.domesticCny,'国内送料'),optionCny:num(x.optionCny,'オプション費'),agencyYen:num(x.agencyYen,'購入代行手数料')}));
  const om=unique(orders,x=>key(x.account,x.id),'発注明細');
  const shipments=(input.shipments||[]).map(x=>({...x,account:account(x.account),id:required(x.id,'出荷明細ID'),orderId:required(x.orderId,'発注明細ID'),tracking:required(x.tracking,'追跡番号'),date:day(x.date),productSku:required(x.productSku,'販売SKU'),saleGroup:required(x.saleGroup,'販売グループ'),quantity:num(x.quantity,'出荷数量',{integer:true,zero:false}),packQty:num(x.packQty,'構成数量',{integer:true,zero:false})}));
  unique(shipments,x=>key(x.account,x.id),'出荷明細');
  const docs=unique((input.documents||[]).map(x=>({...x,account:account(x.account),tracking:required(x.tracking,'追跡番号')})),x=>key(x.account,x.tracking),'輸入費用明細');
  const products=unique((input.products||[]).map(p=>({...p,account:account(p.account),sku:required(p.sku,'販売SKU'),parts:(p.parts||[]).map(q=>({sku:required(q.sku,'構成SKU'),quantity:num(q.quantity,'構成数量',{zero:false,integer:true})}))})),p=>key(p.account,p.sku),'商品マスター');
  for(const p of products.values()){if(!p.parts.length)throw Error('構成品が未登録');unique(p.parts,q=>q.sku,'構成品')}
  const byOrder=buckets(shipments,x=>key(x.account,x.orderId));
  const lines=[], issues=[];
  for(const [k,rows] of byOrder){
    const o=om.get(k);
    if(!o){for(const r of rows)issues.push({account:r.account,tracking:r.tracking,message:'発注明細が見つかりません'});continue}
    rows.sort((a,b)=>a.id.localeCompare(b.id));
    const shipped=sum(rows.map(x=>x.quantity));if(shipped>o.quantity)throw Error('発注数量を超過した出荷があります');
    // One order line may ship in several lots. Residual costs remain with unshipped inventory.
    const weights=[...rows.map(r=>r.quantity),o.quantity-shipped];
    let rate=Number(o.rate),usedFallback=false;
    if(!Number.isFinite(rate)||rate<=0){const rates=[...new Set(rows.map(x=>Number(x.shippingRate)))];if(rates.length!==1||!Number.isFinite(rates[0])||rates[0]<=0){for(const r of rows)issues.push({account:r.account,tracking:r.tracking,message:'発注時レート・発送時レートを確認してください'});continue}rate=rates[0];usedFallback=true}
    // Amounts calculated once on the whole order line, then allocated to shipped + remaining.
    let goods=allocate(cents(o.unitCny*o.quantity*rate,'商品代金'),weights);
    let domestic=allocate(cents(o.domesticCny*rate,'国内送料'),weights);
    let option=allocate(cents(o.optionCny*rate,'オプション費'),weights);
    let orderAgency=allocate(cents(o.agencyYen,'購入代行手数料'),weights);
    rows.forEach((r,i)=>lines.push({...r,componentSku:o.sku,rate,rateSource:usedFallback?'発送時':'発注時',purchase:{unitCny:o.unitCny,orderQty:o.quantity,domesticCny:o.domesticCny,optionCny:o.optionCny},costs:{goods:goods[i],domestic:domestic[i],option:option[i],orderAgency:orderAgency[i]}}));
  }
  const byShip=buckets(shipments,x=>key(x.account,x.tracking));
  const byLines=buckets(lines,x=>key(x.account,x.tracking));
  const results=[], details=[];
  for(const [k,all] of byShip){
    const first=all[0], ls=byLines.get(k)||[], doc=docs.get(k);
    let problems=issues.filter(i=>i.account===first.account&&i.tracking===first.tracking).map(i=>i.message);
    if(!doc||doc.verified!==true)problems.push('輸入費用の原本確認待ち');
    const totals={};for(const cat of CATS){try{totals[cat]=cents(doc?.[cat],LABELS[cat])}catch{problems.push(LABELS[cat]+'未確認')}}
    let settlementAgency=0;try{if(doc?.rakumartAgency!==undefined)settlementAgency=cents(doc.rakumartAgency,LABELS.orderAgency)}catch{problems.push('購入代行手数料未確認')}
    if(settlementAgency&&ls.some(r=>r.costs.orderAgency>0))problems.push('購入代行手数料の重複');
    if(Array.isArray(doc?.issues))problems.push(...doc.issues.map(String));
    const saleGroups=buckets(ls,x=>key(x.productSku,x.saleGroup));
    const groups=[];
    for(const [,rs] of saleGroups){
      const parts=buckets(rs,x=>x.componentSku);
      const product=products.get(key(first.account,rs[0].productSku));
      if(!product||product.parts.length!==parts.size||product.parts.some(p=>!parts.has(p.sku)||parts.get(p.sku).some(r=>r.packQty!==p.quantity))){problems.push('商品マスターのセット構成と不一致');continue}
      const partCounts=[];
      for(const [sku,child] of parts){let pack=[...new Set(child.map(x=>x.packQty))];let qty=sum(child.map(x=>x.quantity));if(pack.length!==1||qty%pack[0]){problems.push('構成数量と出荷数が不一致');continue}partCounts.push({sku,pack:pack[0],sales:qty/pack[0]})}
      let counts=[...new Set(partCounts.map(x=>x.sales))];if(counts.length!==1||partCounts.length!==parts.size){problems.push('セット構成品の出荷数が不一致');continue}
      groups.push({rows:rs,sku:rs[0].productSku,saleGroup:rs[0].saleGroup,sales:counts[0],parts:partCounts});
    }
    if(ls.length!==all.length||groups.flatMap(g=>g.rows).length!==all.length)problems.push('一部明細未照合');
    let ready=problems.length===0&&groups.length>0;
    if(ready){
      groups.sort((a,b)=>key(a.sku,a.saleGroup).localeCompare(key(b.sku,b.saleGroup)));
      for(const cat of CATS){
        const shares=allocate(totals[cat],groups.map(g=>g.sales));
        groups.forEach((g,i)=>{
          // Allocate a sale group's fee once. Split by actual component pieces, so components sum to the group.
          const ordered=g.rows.sort((a,b)=>a.id.localeCompare(b.id));
          const rowShares=allocate(shares[i],ordered.map(r=>r.quantity));
          ordered.forEach((r,j)=>r.costs[cat]=rowShares[j]);
        });
      }
      const shipmentSales=sum(groups.map(g=>g.sales)),settlementShares=allocate(settlementAgency,groups.map(g=>g.sales));if(settlementAgency){groups.forEach((g,i)=>{const rr=g.rows;const ss=allocate(settlementShares[i],rr.map(r=>r.quantity));rr.forEach((r,j)=>r.costs.orderAgency=add(r.costs.orderAgency,ss[j]));});}
      for(const g of groups){
        let costs={};for(const cat of Object.keys(LABELS))costs[cat]=sum(g.rows.map(r=>r.costs[cat]||0));
        const total=sum(Object.values(costs));
        let components=g.parts.map(p=>{const rr=g.rows.filter(r=>r.componentSku===p.sku);let n=sum(rr.map(r=>r.quantity)),c=sum(rr.map(r=>sum(Object.values(r.costs))));return {sku:p.sku,packQty:p.pack,quantity:n,total:c/100,unitCost:c/100/n,packCost:c/100/g.sales,costs:Object.fromEntries(Object.keys(LABELS).map(cat=>[cat,sum(rr.map(r=>r.costs[cat]||0))/100]))}});
        results.push({account:first.account,tracking:first.tracking,sku:g.sku,saleGroup:g.saleGroup,date:g.rows.map(r=>r.date).sort().at(-1),sales:g.sales,totalCents:total,total:total/100,saleCost:total/100/g.sales,costs:Object.fromEntries(Object.entries(costs).map(([c,v])=>[c,v/100])),components,purchaseLines:g.rows.map(r=>({lineId:r.id,orderId:r.orderId,componentSku:r.componentSku,quantity:r.quantity,packQty:r.packQty,rate:r.rate,rateSource:r.rateSource,...r.purchase,costs:Object.fromEntries(['goods','domestic','option','orderAgency'].map(k=>[k,r.costs[k]/100]))})),allocation:{basis:'sales_units',shipmentSales,productSales:g.sales,shipmentTotal:Object.fromEntries(Object.entries({...totals,rakumartAgency:settlementAgency}).map(([k,v])=>[k,v/100])),rakumartAgencyYen:settlementShares[groups.indexOf(g)]/100}});
      }
    }
    details.push({account:first.account,tracking:first.tracking,status:ready?'原価計算済み':'要確認',problems:[...new Set(problems)],lineCount:all.length,products:groups.length,notes:Array.isArray(doc?.notes)?doc.notes.map(String):[]});
  }
  // Documents not connected to a shipment must remain visible, not vanish.
  for(const [k,d] of docs)if(!byShip.has(k))details.push({account:d.account,tracking:d.tracking,status:'要確認',problems:[...new Set(['出荷明細が見つかりません',...(Array.isArray(d.issues)?d.issues.map(String):[])])],lineCount:0,products:0,notes:d.notes||[]});
  return {results,details};
}
// Weighted average over confirmed calculation results in the most recent 3 calendar months.
// Caller supplies the exact date interval and can cross-check the existing sheet's cutoff.
export function average(results,start,end){
  day(start);day(end);if(start>end)throw Error('期間が不正');
  const out=[];
  for(const [,rs] of buckets(results.filter(r=>r.date>=start&&r.date<=end),r=>key(r.account,r.sku))){
    const sales=sum(rs.map(r=>r.sales)),cost=sum(rs.map(r=>r.totalCents));
    const latest=rs.reduce((a,b)=>a.date>=b.date?a:b);
    out.push({account:latest.account,sku:latest.sku,sales,average:cost/100/sales,latest:latest.saleCost,lastDate:latest.date});
  }
  return out;
}
export function mixedSet(componentCosts,parts){
  if(!parts?.length)throw Error('セット構成品が未登録');
  const seen=new Set();
  return parts.reduce((total,p)=>{const sku=required(p.sku,'構成SKU');if(seen.has(sku))throw Error('セット構成品が重複');seen.add(sku);if(!Object.hasOwn(componentCosts,sku))throw Error('構成品原価未確認');return total+num(componentCosts[sku],'構成品原価')*num(p.quantity,'構成数量',{integer:true,zero:false})},0);
}
