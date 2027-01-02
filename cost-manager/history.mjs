const $=id=>document.getElementById(id);
const key=r=>JSON.stringify([r.account_code,r.sku,r.asin]);
const label={HAPPYSUGAR:'HAPPYSUGAR',AKAAKA:'Akaaka',SUNNYGLOW:'SunnyGlow'};
const price=v=>v==null?'—':new Intl.NumberFormat('ja-JP',{style:'currency',currency:'JPY',minimumFractionDigits:2,maximumFractionDigits:2}).format(v);
const valid=r=>r&&typeof r.account_code==='string'&&typeof r.sku==='string'&&r.sku!==''&&typeof r.asin==='string'&&r.landed_cost!==null&&Number.isFinite(Number(r.landed_cost))&&Number(r.landed_cost)>0;
export function mergeHistory(direct,reference,approved=[]){
 const map=new Map();for(const [source,items] of [['direct',direct],['reference',reference],['approved',approved.map(r=>({...r,account_code:String(r.account_code).toUpperCase()}))]])for(const r of items){if(!valid(r))continue;const k=key(r),entry=map.get(k)||{account:r.account_code,sku:r.sku,asin:r.asin,direct:null,reference:null,approved:null};if(entry[source])throw Error('既存原価に重複があり、確認が必要です');entry[source]=r;map.set(k,entry)}
 return Array.from(map.values(),r=>({...r,diff:!!(r.direct&&r.reference&&Number(r.direct.landed_cost)!==Number(r.reference.landed_cost))})).sort((a,b)=>a.account.localeCompare(b.account)||a.sku.localeCompare(b.sku)||a.asin.localeCompare(b.asin))
}
export function safeImage(value){try{const u=new URL(value);return u.protocol==='https:'&&(/(^|\.)media-amazon\.com$|(^|\.)ssl-images-amazon\.com$|(^|\.)images-amazon\.com$/.test(u.hostname))?u.href:''}catch{return ''}}
export function attachProductNames(rows,listings){
 const names=new Map(),images=new Map();
 for(const l of listings){const title=String(l.title||'').trim();if(!title||!l.asin)continue;
  for(const sku of new Set([l.amazon_sku,l.our_sku])){if(!sku)continue;const k=key({account_code:String(l.account_code).toUpperCase(),sku,asin:l.asin});if(!names.has(k))names.set(k,new Set());names.get(k).add(title);const src=safeImage(l.main_image_url);if(src){if(!images.has(k))images.set(k,new Set());images.get(k).add(src)}}
 }
 return rows.map(r=>{const titles=names.get(key({account_code:r.account,sku:r.sku,asin:r.asin}));const pics=images.get(key({account_code:r.account,sku:r.sku,asin:r.asin}));return {...r,title:titles?.size===1?[...titles][0]:'',image:pics?.size===1?[...pics][0]:''}})
}

// The sales dashboard prioritizes the approved 90-day cost, then the direct
// source imported within 3 days, then the older reference. Never activate drafts.
export function currentCost(r,now=Date.now()){
 if(r.approved&&valid(r.approved))return {row:r.approved,source:'承認済み原価',verified:true};
 if(r.direct&&now-Date.parse(r.direct.imported_at)<3*86400000)return {row:r.direct,source:'輸入原価の参照値',verified:false};
 if(r.reference)return {row:r.reference,source:'旧売上原価の参照値',verified:false};
 return {row:null,source:'有効な参照値なし',verified:false}
}
const norm=x=>String(x||'').toUpperCase();
const nameKey=(a,s)=>JSON.stringify([norm(a),s]);
export function mapDrafts(listings,results){
 const listing=new Map(),out=new Map();
 for(const l of listings){if(!l.active||l.parentage==='parent'||!l.our_sku||!l.amazon_sku||!l.asin)continue;
  const k=nameKey(l.account_code,l.our_sku);if(!listing.has(k))listing.set(k,[]);listing.get(k).push(l)}
 for(const r of results||[]){const ls=listing.get(nameKey(r.account,r.sku));if(ls?.length!==1)continue;const l=ls[0],k=key({account_code:norm(l.account_code),sku:l.amazon_sku,asin:l.asin});if(!out.has(k))out.set(k,[]);out.get(k).push(r)}return out
}
export function validateProductApproval(product,reference){
 if(!product||!reference||product.account_code!==reference.account_code||product.sku!==reference.sku||product.asin!==reference.asin||product.source_date!==reference.source_date||!Array.isArray(product.details)||!product.details.length)throw Error('採用値と商品別確定履歴が一致しません');
 const rows=product.details, sales=rows.reduce((a,x)=>a+Number(x.sales),0),total=rows.reduce((a,x)=>a+Number(x.totalCents),0);
 if(rows.some(x=>norm(x.account)!==product.account_code||x.sku!==product.our_sku||x.date<product.coverage_start||x.date>product.coverage_end||!Number.isSafeInteger(x.sales)||x.sales<=0||!Number.isSafeInteger(x.totalCents)||x.totalCents<=0)||!Number.isSafeInteger(sales)||!Number.isSafeInteger(total)||sales!==Number(product.sales)||Math.abs(total/100/sales-Number(reference.landed_cost))>0.000001||Math.abs(Number(product.landed_cost)-Number(reference.landed_cost))>0.000001)throw Error('計算内訳と採用値の照合待ち');
 return rows;
}
const labels={goods:'商品代金',domestic:'中国国内送料',option:'オプション費',orderAgency:'購入代行手数料',international:'国際送料',duty:'関税',vat:'輸入消費税',localVat:'地方消費税',agency:'通関・立替手数料',other:'その他'};
// Display-only summary: shipment totals are already allocated to this product.
export function summarizeBreakdown(rs){
 if(!Array.isArray(rs)||!rs.length)return null;
 let sales=0,totalCents=0;const cents={};
 for(const r of rs){
  if(!Number.isSafeInteger(r.sales)||r.sales<=0||!Number.isSafeInteger(r.totalCents)||r.totalCents<=0)return null;
  sales+=r.sales;totalCents+=r.totalCents;
  if(!Number.isSafeInteger(sales)||!Number.isSafeInteger(totalCents)||!r.costs||typeof r.costs!=='object')return null;
  let sub=0;
  for(const [k,v] of Object.entries(r.costs)){
   if(v==null||v===''||!Number.isFinite(Number(v)))return null;
   const n=Math.round(Number(v)*100);
   if(!Number.isSafeInteger(n)||Math.abs(n-Number(v)*100)>0.00001)return null;
   sub+=n;cents[k]=(cents[k]||0)+n;
   if(!Number.isSafeInteger(cents[k]))return null;
  }
  if(sub!==r.totalCents)return null;
 }
 return {sales,totalCents,cents};
}
export function summarizeComponents(rs){
 if(!Array.isArray(rs)||!rs.length)return null;
 const parts=new Map();let shape=null,sales=0;
 for(const row of rs){
  if(!Number.isSafeInteger(row.sales)||row.sales<=0||!Array.isArray(row.components)||!row.components.length)return null;
  const ids=new Set();let sum=0;sales+=row.sales;
  for(const c of row.components){
   if(!c.sku||ids.has(c.sku)||!Number.isSafeInteger(c.packQty)||c.packQty<=0||c.quantity!==row.sales*c.packQty||c.total==null||!Number.isFinite(Number(c.total)))return null;
   ids.add(c.sku);const total=Math.round(Number(c.total)*100);if(!Number.isSafeInteger(total)||total<0||Math.abs(Number(c.total)*100-total)>0.00001)return null;sum+=total;
   const p=parts.get(c.sku)||{sku:c.sku,packQty:c.packQty,quantity:0,totalCents:0,cents:{}};if(p.packQty!==c.packQty)return null;
   p.quantity+=c.quantity;p.totalCents+=total;
   if(!c.costs||typeof c.costs!=='object')p.cents=null;
   if(p.cents){let subtotal=0;for(const [k,v] of Object.entries(c.costs)){const n=Math.round(Number(v)*100);if(v==null||v===''||!Number.isSafeInteger(n)||Math.abs(n-Number(v)*100)>0.00001){p.cents=null;break}subtotal+=n;p.cents[k]=(p.cents[k]||0)+n}if(subtotal!==total)p.cents=null}
   parts.set(c.sku,p);
  }
  if(sum!==row.totalCents)return null;
  const signature=JSON.stringify([...ids].sort());if(shape!==null&&shape!==signature)return null;shape=signature;
 }
 return [...parts.values()].every(p=>Number.isSafeInteger(p.quantity)&&Number.isSafeInteger(p.totalCents)&&p.quantity===sales*p.packQty)?[...parts.values()]:null;
}
export function adoptionReason(r,now=Date.now()){
 const c=currentCost(r,now);
 if(c.verified)return '原本照合・承認済みの原価を優先して採用しています。';
 if(c.row===r.direct&&c.row)return '直近3日以内に取り込まれた輸入原価の参照値を暫定採用しています。';
 if(c.row===r.reference&&c.row)return '承認済み原価と有効な直近の輸入原価がないため、旧売上アプリの参照値を暫定採用しています。';
 return '承認済み原価や有効な参照値がないため、現在の原価は未確認です。';
}
export function installHistory({db,authorize}){
 let rows=[],listings=[],drafts=new Map(),page=0,epoch=0,ready=false,nameError=false,draftError=false,namePending=false,draftPending=false;const limit=100;let controllers=[];
 function cancelReads(){for(const c of controllers)c.abort();controllers=[]}
 async function bounded(fn,ms){const c=new AbortController();controllers.push(c);let timer;try{return await Promise.race([fn(c.signal),new Promise((_,reject)=>{timer=setTimeout(()=>{c.abort();reject(Error('通信に時間がかかっています。更新を押してください。'))},ms)})])}finally{clearTimeout(timer);c.abort();controllers=controllers.filter(x=>x!==c)}}
 const el=(tag,s,cls)=>{const e=document.createElement(tag);if(s!==undefined)e.textContent=s;if(cls)e.className=cls;return e};
 function cell(tr,s,cls){const td=el('td',s,cls);tr.append(td);return td}
 function getKey(r){return key({account_code:r.account,sku:r.sku,asin:r.asin})}
 function describe(r){const c=currentCost(r);return c.verified?'承認済み':r.diff?(drafts.has(getKey(r))?'一部再計算・照合待ち':'原本照合待ち'):c.row?'引継ぎ・未検証':'原価未確認'}
 function detailRow(parent,title,amount){const row=el('div',undefined,'detailgrid');row.append(el('span',title),el('span',amount));parent.append(row)}
 function productImage(r){const frame=el('div',undefined,'product-photo');const src=safeImage(r.image);if(src){const img=el('img');img.src=src;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>frame.replaceChildren(el('small','画像なし'));frame.append(img)}else frame.append(el('small',namePending?'読込中':'画像なし'));return frame}
 function feeRows(parent,cents,qty){
   for(const k of ['goods','option','domestic','orderAgency'])detailRow(parent,k==='goods'?'仕入価格':labels[k],cents[k]!=null?price(cents[k]/100/qty):'未保存');
   const shipping=el('div',undefined,'cost-fees');shipping.append(el('h4','按分費用'));for(const k of ['international','duty','vat','localVat','agency','other'])detailRow(shipping,k==='agency'?'通関・立替手数料':labels[k],cents[k]!=null?price(cents[k]/100/qty):'未保存');parent.append(shipping)
 }
 function calculation(parent,rs,expected){
  const sales=rs.reduce((a,r)=>a+Number(r.sales),0),total=rs.reduce((a,r)=>a+Number(r.totalCents),0);
  if(!Number.isSafeInteger(sales)||sales<=0||!Number.isSafeInteger(total)||total<=0||Math.abs(total/100/sales-Number(expected))>0.005)return;
  const box=el('div',undefined,'cost-breakdown'),summary=summarizeBreakdown(rs),parts=summarizeComponents(rs);
  if(parts){
   for(const part of parts){const section=el('div',undefined,'cost-component');if(parts.length>1)section.append(el('h3','構成品 '+part.sku));else section.append(el('h3','単品1個あたりの内訳'));
    if(part.cents)feeRows(section,part.cents,part.quantity);else if(parts.length===1&&summary)feeRows(section,summary.cents,part.quantity);else section.append(el('p','構成品ごとの費目内訳は未保存です。','muted'));
    detailRow(section,'単品原価',price(part.totalCents/100/part.quantity));detailRow(section,'構成数量',part.packQty+'個');
    if(parts.length>1||part.packQty>1)detailRow(section,'構成品原価（1個 × '+part.packQty+'）',price(part.totalCents/100/sales));box.append(section)
   }
   if(parts.length>1&&summary){const group=el('details');group.open=true;group.append(el('summary','販売1セット全体の費目別内訳'));feeRows(group,summary.cents,sales);box.append(group)}
   const formula=parts.map(x=>price(x.totalCents/100/x.quantity)+' × '+x.packQty).join(' ＋ ');
   box.append(el('h3',parts.length>1?'セット原価':parts[0].packQty>1?'セット原価':'単品原価'),el('p',formula+' ＝ '+price(expected),'cost-equation'));
  }else{
   box.append(el('h3','販売1個・1セットあたりの内訳'));
   if(summary)feeRows(box,summary.cents,sales);else box.append(el('p','費目内訳未保存','warn'));
   box.append(el('p','構成数量または単品内訳の確定情報が揃っていません。出荷別の内訳をご確認ください。','warn'),el('p','販売単位原価 '+price(expected),'cost-equation'));
  }
  const calc=el('details');calc.append(el('summary','集計の計算根拠'),el('p',price(total/100)+' ÷ '+sales.toLocaleString('ja-JP')+'個・セット = '+price(expected)));box.append(calc,el('small','表示は小数第2位に丸めています。確定額は丸め前の原価で計算。'));
  parent.append(box);
 }
 function shipment(parent,r){const box=el('div',undefined,'item');box.append(el('h3',r.date+' / '+r.tracking),el('p','販売1単位 '+price(r.saleCost)+' ／ 入荷販売単位 '+r.sales+'個・セット'));
  if(r.sales>0&&r.costs)for(const [k,v] of Object.entries(r.costs))if(Number.isFinite(Number(v)))detailRow(box,labels[k]||k,price(Number(v)/r.sales));
  for(const c of r.components||[])box.append(el('p',c.sku+'：1個 '+price(c.unitCost)+' × '+c.packQty+'個 = '+price(c.packCost)));
  parent.append(box)}
 function detailTabs(parent){
  const product=el('section'),deep=el('details',undefined,'cost-deep');deep.append(el('summary','出荷明細・按分の根拠を見る ›'));const shipment=el('section'),original=el('section');deep.append(shipment,original);parent.append(product,deep);return {product,shipment,original};
 }
 const allocationCats=['international','duty','vat','localVat','agency','other'];
 const sourceLabels={order:'発注明細',delivery:'出荷・配送依頼書',permit:'輸入許可書',invoice:'請求書・代行手数料',pdf:'輸入関連PDF（許可書・請求書等）'};
 function fileLink(parent,f,title){
  if(!/^[A-Za-z0-9_-]+$/.test(String(f?.drive_id||'')))return;
  const line=el('p'),a=el('a',title||f.name||f.drive_id);
  a.href='https://drive.google.com/open?id='+encodeURIComponent(f.drive_id);a.target='_blank';a.rel='noopener noreferrer';line.append(a);parent.append(line)
 }
 function originalFiles(parent,p){
  const originals=p.evidence?.originals||[],docs=p.evidence?.shipment_documents||[];
  checkedSheetLinks(parent,p);
  parent.append(el('h3','原本書類を開く'),el('p','原本の保存形式（Excel・PDF）のまま開きます。Driveの閲覧権限が必要です。','muted'));
  if(!originals.length){parent.append(el('p','原本リンクが保存されていません。','warn'));return}
  const selected=new Set();
  for(const doc of docs){if(!p.details.some(r=>r.tracking===doc.tracking))continue;
   const panel=el('div',undefined,'item');panel.append(el('h3',doc.tracking));
   for(const [field,title] of [['permitHash','輸入許可書'],['invoiceHash','請求書・代行手数料']]){
    const files=doc[field]?originals.filter(f=>f.sha256===doc[field]&&/^[A-Za-z0-9_-]+$/.test(String(f.drive_id||''))):[];
    if(files.length)for(const f of files){fileLink(panel,f,title+'：'+(f.name||f.drive_id));selected.add(f.drive_id)}
    else panel.append(el('p',title+'：対応リンク未保存','muted'));
   }
   parent.append(panel);
  }
  for(const [kind,title] of Object.entries(sourceLabels)){
   const files=originals.filter(f=>f.kind===kind&&!selected.has(f.drive_id));if(!files.length)continue;
   const box=el('details');box.open=kind==='order'||kind==='delivery';box.append(el('summary',title+' '+files.length+'件（照合に使用）'));
   files.forEach(f=>{fileLink(box,f);selected.add(f.drive_id)});parent.append(box);
  }
  const rest=originals.filter(f=>!selected.has(f.drive_id));if(rest.length){const box=el('details');box.append(el('summary','その他の照合原本'));rest.forEach(f=>fileLink(box,f));parent.append(box)}
  parent.append(el('small','発注・出荷原本一覧には、同梱商品や過去分の照合に使用した原本も含む場合があります。対象明細の対応が未保存の場合は推測しません。'))
 }
 function purchaseDetail(parent,r){
  if(!Array.isArray(r.purchaseLines)||!r.purchaseLines.length){parent.append(el('p','元建て単価・為替・発注行内訳はこの確定履歴には未保存です。下の原本書類から確認できます。','muted'));return}
  for(const x of r.purchaseLines){const box=el('div',undefined,'item');box.append(el('h3',x.componentSku),el('small','明細ID '+x.orderId));
   detailRow(box,'仕入単価',x.unitCny+'元／個');detailRow(box,'取込明細数量 / 出荷数量',x.orderQty+' / '+x.quantity+'個');detailRow(box,'セット構成数量',x.packQty+'個');detailRow(box,'為替（'+x.rateSource+'）',x.rate+'円／元');
   detailRow(box,'元建て中国国内送料（取込明細）',x.domesticCny+'元');detailRow(box,'元建てオプション費（取込明細）',x.optionCny+'元');
   for(const [k,v] of Object.entries(x.costs||{}))detailRow(box,labels[k]+'（出荷分）',price(v));parent.append(box)
  }
 }
 function shipmentAudit(parent,rs,docs=[],co=[]){
  parent.append(el('h3','配送単位の按分明細'),el('p','配送番号ごとに、配送全体の費用と対象商品の負担額を比較します。複数配送を含む船全体の費用とは区別します。','muted'));
  for(const r of rs){const box=el('div',undefined,'item');box.append(el('h3',r.tracking+' / '+r.date),el('p','対象商品 '+r.sales+'個・セット'));
   const doc=docs.find(x=>x.tracking===r.tracking&&String(x.account||r.account).toUpperCase()===String(r.account).toUpperCase());
   const a=r.allocation,totals=a?.shipmentTotal||doc;
   if(a?.basis==='sales_units'&&Number.isSafeInteger(a.shipmentSales)&&a.shipmentSales>0&&a.productSales===r.sales){
    detailRow(box,'配送全体の販売単位数',String(a.shipmentSales));detailRow(box,'按分比率',r.sales+' ÷ '+a.shipmentSales+' = '+(100*r.sales/a.shipmentSales).toFixed(4)+'%');
    box.append(el('p','販売単位数で按分（端数調整後の保存額）。構成品へは実出荷個数で配賦。','muted'))
   }else box.append(el('p','配送全体の販売単位数・按分比率はこの履歴には未保存。保存済み費用を表示します。','muted'));
   const table=el('div',undefined,'cost-allocation-grid');for(const x of ['費目','配送全体','対象商品','1個・セット'])table.append(el('strong',x));
   for(const k of allocationCats){const v=r.costs?.[k],t=totals?.[k];for(const x of [labels[k],t===undefined||t===null?'未確認':price(t),v===undefined||v===null?'未確認':price(v),v===undefined||v===null||!r.sales?'未確認':price(Number(v)/r.sales)])table.append(el('span',x))}
   const orderAgency=a?.rakumartAgencyYen;if(totals?.rakumartAgency!=null){for(const x of ['購入代行手数料（配送分）',price(totals.rakumartAgency),orderAgency==null?'内訳未保存':price(orderAgency),orderAgency==null||!r.sales?'未確認':price(orderAgency/r.sales)])table.append(el('span',x))}
   const all=allocationCats.map(k=>totals?.[k]),own=allocationCats.map(k=>r.costs?.[k]);
   const moneySum=xs=>xs.every(v=>v!=null&&v!==''&&Number.isFinite(Number(v)))?xs.reduce((t,v)=>t+Number(v),0):null;
   const st=moneySum(all),ot=moneySum(own);
   for(const x of ['輸入費用合計（購入代行別）',price(st),price(ot),price(ot==null||!r.sales?null:ot/r.sales)])table.append(el('strong',x));box.append(table);
   if(doc){if(doc.permitNumber)detailRow(box,'輸入許可番号',doc.permitNumber);if(doc.invoiceNumber)detailRow(box,'請求書番号',doc.invoiceNumber);for(const note of doc.notes||[])box.append(el('p',note,'muted'))}
   const other=co.filter(x=>x.tracking===r.tracking);
   if(other.length){const list=el('details');list.append(el('summary','保存済み同梱明細 '+other.length+'行'));list.append(el('small','確認済みの同梱情報の一部。配送全体の全商品一覧・按分母数とは限りません。'));for(const x of other)detailRow(list,(x.components?.length?x.components.map(c=>c.sku).join(' + '):x.our_sku||x.asin||'商品'),String(x.quantity??'不明')+'個 / 構成 '+String(x.pack_qty??'不明'));box.append(list)}
   parent.append(box)
  }
 }
 function shipmentDetails(parent,rs,p){
  const docs=p?.evidence?.shipment_documents||[],co=p?.evidence?.co_shipment_allocation_evidence||[],originals=p?.evidence?.originals||[];
  for(const r of rs){const box=el('details',undefined,'shipment-card');box.append(el('summary',r.date+' ／ '+r.tracking+' ／ '+price(r.saleCost)));shipment(box,r);purchaseDetail(box,r);shipmentAudit(box,[r],docs,co);
   const doc=docs.find(d=>d.tracking===r.tracking&&String(d.account||r.account).toUpperCase()===String(r.account).toUpperCase());
   if(doc){for(const [k,title] of [['permitHash','輸入許可書'],['invoiceHash','請求書・代行手数料']]){const matches=doc[k]?originals.filter(f=>f.sha256===doc[k]):[];for(const f of matches)fileLink(box,f,title+'：'+(f.name||f.drive_id))}
   }parent.append(box)
  }
 }
 // Historical spreadsheet evidence is display-only. It must never feed currentCost or approvals.
 function legacyLink(parent,sourceId,gid,row,title){
   if(!/^[A-Za-z0-9_-]{20,100}$/.test(String(sourceId||''))||!Number.isSafeInteger(row)||row<2)return;
   const a=el('a',title);a.href='https://docs.google.com/spreadsheets/d/'+sourceId+'/edit#gid='+gid+'&range=A'+row;a.target='_blank';a.rel='noopener noreferrer';const p=el('p');p.append(a);parent.append(p);
 }
 const legacyFees=['仕入価格','中国国内送料','オプション費','購入代行手数料','その他','関税','消費税','地方消費税','通関・立替手数料','国際送料'];
 function legacyRow(parent,x,sourceId){
   const u=x.u||[],s=x.ship?.[1],o=x.order?.[1];
   const box=el('details',undefined,'shipment-card');box.append(el('summary',String(u[21]||'')+' / '+String(u[1]||'')+' / 旧 '+price(u[17])));
   box.append(el('p',x.recent?'旧3か月集計対象期間':'旧3か月集計期間外','muted'));
   for(const f of x.flags||[])box.append(el('p',f,'warn'));
   detailRow(box,'発注番号',String(u[2]??'不明'));detailRow(box,'出荷数',String(u[5]??'不明'));detailRow(box,'旧構成数量',String(u[22]??'不明'));detailRow(box,'旧販売単位数',String(u[18]??'不明'));
   detailRow(box,'箱詰め備考',String(s?.[13]||'記載なし・未照合'));detailRow(box,'発注備考',String(o?.[10]||'記載なし・未照合'));detailRow(box,'発注時の為替',x.rate==null?'未確認':String(x.rate)+'円／元');
   if(s)detailRow(box,'出荷明細の仕入単価',String(s[8]??'未確認')+'元／個');
   if(o){detailRow(box,'発注明細の仕入単価',String(o[6]??'未確認')+'元／個');detailRow(box,'発注明細のオプション',String(o[9]??'未確認'))}
   detailRow(box,'仕入単価（旧計算）',price(u[6]));box.append(el('h4','旧明細に記録された費目（出荷行合計）'));
   const totals=[u[5]!=null&&u[6]!=null?Number(u[5])*Number(u[6]):null,...u.slice(7,16)];legacyFees.forEach((f,i)=>detailRow(box,f,price(totals[i])));
   detailRow(box,'旧着地原価（合計）',price(u[16]));detailRow(box,'旧着地原価（1セット）',price(u[17]));
   box.append(el('h4','配送単位の按分根拠（旧記録）'));detailRow(box,'旧配送全体の販売単位数',String(u[19]??'未確認'));detailRow(box,'旧按分方式',String(u[20]??'未確認'));detailRow(box,'許可配賦ステータス',String(u[24]??'未確認'));
   if(s){detailRow(box,'配送全体の国際送料（出荷明細記録）',price(s[18]));detailRow(box,'配送全体の代行手数料（出荷明細記録）',price(s[16]));detailRow(box,'配送全体のその他（出荷明細記録）',price(s[17]));}
   box.append(el('small','輸入許可書・請求書の実額と按分母数は原本照合が必要です。'));
   legacyLink(box,sourceId,1235439158,x.row,'単品原価（数量按分）の該当行');if(x.ship)legacyLink(box,sourceId,1827347986,x.ship[0],'出荷明細の該当行');if(x.order)legacyLink(box,sourceId,349711044,x.order[0],'発注明細の該当行');else for(const n of x.order_candidates||[])legacyLink(box,sourceId,349711044,n,'発注明細の候補行（未照合）');
   parent.append(box);
 }
 function checkedSheetLinks(parent,p){
  const e=p.evidence?.sheet_evidence;if(!e?.source_sheet_id)return;
  const box=el('details');box.open=true;box.append(el('summary','取込済み発注・出荷明細（照合に使用）'));
  if(e.period_start&&e.period_end)box.append(el('p','配送依頼日での集計期間：'+e.period_start+' ～ '+e.period_end,'muted'));
  for(const x of e.rows||[]){box.append(el('h4',String(x.tracking||'')));for(const i of x.ship_rows||[])legacyLink(box,e.source_sheet_id,1827347986,i,'出荷明細 '+i+'行');for(const i of x.order_rows||[])legacyLink(box,e.source_sheet_id,349711044,i,'発注明細 '+i+'行')}
  if(e.master_sheet_id&&e.master_row)legacyLink(box,e.master_sheet_id,1300157631,e.master_row,'商品マスターの構成数量');
  if(e.note)box.append(el('p',e.note,'muted'));parent.append(box);
 }
 const recalcFees=['仕入価格','中国国内送料','オプション費','国際送料','関税','消費税','地方消費税','通関・立替手数料','その他','購入代行手数料'];
 function recheckEvidence(parent,ship,p,sourceId){
  const r=p.recalculation;if(!r)return;
  const box=el('div',undefined,'cost-breakdown');box.append(el('h3','再計算・照合状況'));
  if(r.period_start&&r.period_end)box.append(el('small','配送依頼日 '+r.period_start+' ～ '+r.period_end));
  detailRow(box,'再計算済み配送',String(r.calculated_count??0)+' / '+String(r.shipment_count??0));
  if(r.pending_count)detailRow(box,'輸入許可書 発行待ち',String(r.pending_count)+'配送');
  if(r.blocked_count)detailRow(box,'構成数量・費用等の照合待ち',String(r.blocked_count)+'配送');
  if(r.candidate!=null&&r.sales>0){detailRow(box,'再計算候補（未承認）',price(r.candidate));for(let i=0;i<recalcFees.length;i++)detailRow(box,recalcFees[i],r.fees_cents?.[i]==null?'未確認':price(r.fees_cents[i]/100/r.sales))}
  box.append(el('p','確定されるまでは売上アプリへ反映しません。','warn'));parent.prepend(box);
  const section=el('div');section.append(el('h3','配送別の再計算・確認結果'));
  for(const v of r.shipments||[]){
   const item=el('details',undefined,'shipment-card');item.append(el('summary',String(v.tracking||'追跡番号未確認')+' ／ '+(v.shipment_status==='発行待ち'?'発行待ち':v.total_cents!=null?'再計算済み・未承認':'照合待ち')));
   detailRow(item,'配送依頼日',String(v.request_date||'未確認'));
   if(v.permit_date)detailRow(item,'輸入許可日',v.permit_date);
   if(v.quantity!=null)detailRow(item,'対象商品の確認済み販売単位数',String(v.quantity));
   if(v.shipment_sales!=null)detailRow(item,'配送全体の按分母数',String(v.shipment_sales));
   if(v.shipment_total_cents){item.append(el('h4','配送全体の費用'));for(let i=0;i<7;i++)detailRow(item,recalcFees[i+3],price(v.shipment_total_cents[i]/100));item.append(el('small',String(v.fee_kind||'未確認')))}
   if(v.total_cents!=null&&v.quantity>0){item.append(el('h4','対象商品への按分額（未承認）'));for(let i=0;i<10;i++)detailRow(item,recalcFees[i],price(v.cost_cents[i]/100));detailRow(item,'1販売単位の再計算候補',price(v.unit_cost))}
   for(const f of new Set([...(v.reasons||[]),...(v.shipment_flags||[])]))item.append(el('p',f,'warn'));
   for(const i of v.ship_rows||v.row_ids||[])legacyLink(item,sourceId,1827347986,i,'出荷明細 '+i+'行');
   for(const i of v.order_row_ids||[])legacyLink(item,sourceId,349711044,i,'発注明細 '+i+'行');
   for(const f of v.originals||[])fileLink(item,f,(f.kind==='permit'?'輸入許可書':'請求書・代行手数料')+'：'+(f.name||'原本PDF'));
   section.append(item)
  }
  ship.prepend(section);
 }
 async function legacyEvidence(r,b,evidence,tabs,d,token){
   const block=el('div',undefined,'cost-breakdown');block.append(el('p','サブマスターの内訳を読み込み中…','muted'));evidence.prepend(block);
   try{
     const res=await bounded(signal=>db.from('hs_cost_legacy_sheet_detail').select('detail,source_modified_at').eq('account_code',r.account).eq('asin',r.asin).abortSignal(signal).maybeSingle(),12000);
     if(token!==epoch||!d.open||!b.contains(block))return;
     if(res.error)throw Error('取得できません');
     const p=res.data?.detail;if(!p){block.replaceChildren(el('p','サブマスターに対応する履歴がありません。','muted'));return}
     const sourceId=p.source_sheet_id;block.replaceChildren(el('h3','サブマスターの原価内訳（未確定）'),el('small','店舗・ASIN単位の旧履歴。SKU別の確定原価ではありません。'));
     if(p.start&&p.end)block.append(el('small','旧計算期間 '+p.start+' ～ '+p.end));
     for(const v of p.view||[]){const a=v[1];detailRow(block,'旧スプシ掲載原価',price(a[6]??a[5]));legacyLink(block,sourceId,1199694709,v[0],'旧3か月平均の該当行')}
     if(p.old_rebuilt!=null)detailRow(block,'旧明細から再現した平均',price(p.old_rebuilt));
     const flags=p.flags||[];
     block.append(el('p',flags.length?'要確認： '+flags.join('、'):'機械照合で差異なし。原本・構成数量の最終確認前です。','warn'));
     for(const m of p.master||[])if(m[0]===r.sku||m[1]===r.sku)detailRow(block,'商品マスターの構成数量',String(m[3]??'未確認'));
     for(const [i,part] of p.components||[]){detailRow(block,'セット構成（旧記録）',String(part[1]??'不明')+' × '+String(part[2]??'不明'));legacyLink(block,sourceId,1985109909,i,'セット情報の該当行')}
     if(p.old_quantity>0){
       const box=el('details');box.open=true;box.append(el('summary','旧計算上の1販売単位あたりの費目'));
       legacyFees.forEach((f,i)=>detailRow(box,f,price(p.old_fee_totals[i]/p.old_quantity)));
       detailRow(box,'旧計算上の合計',price(p.old_rebuilt));
       box.append(el('p','上記は旧明細の構成数量・按分による平均の再現です。正しい単品原価やセット原価を保証するものではなく、自動反映されません。','warn'));block.append(box);
     }
     const ship=el('div');ship.append(el('h3','サブマスターの出荷明細（未確定）'));
     const lines=p.lines||[];for(const x of lines.filter(x=>x.recent))legacyRow(ship,x,sourceId);
     const old=lines.filter(x=>!x.recent);if(old.length){const past=el('details');past.append(el('summary','過去の出荷明細 '+old.length+'行'));old.forEach(x=>legacyRow(past,x,sourceId));ship.append(past)}
     if(p.unmatched_ship?.length){const mismatch=el('details');mismatch.append(el('summary','旧単品原価に未対応の出荷 '+p.unmatched_ship.length+'行'));for(const [i,s] of p.unmatched_ship){detailRow(mismatch,String(s[1])+' / '+String(s[3]),String(s[7])+'個');legacyLink(mismatch,sourceId,1827347986,i,'出荷明細の該当行')}ship.append(mismatch)}
     recheckEvidence(block,ship,p,sourceId);tabs.shipment.prepend(ship);
     const source=el('div');source.append(el('h3','スプシの取込済み明細'),el('p','過去の原本Excel・PDFとは区別しています。','muted'));
     for(const x of lines.filter(x=>x.recent)){legacyLink(source,sourceId,1235439158,x.row,'単品原価 / '+x.u[21]);if(x.ship)legacyLink(source,sourceId,1827347986,x.ship[0],'出荷明細 / '+x.u[21]);if(x.order)legacyLink(source,sourceId,349711044,x.order[0],'発注明細 / '+x.u[2])}
     tabs.original.prepend(source);
   }catch(e){if(b.contains(block))block.replaceChildren(el('p','サブマスターの内訳を取得できません。時間をおいて詳細を開き直してください。','warn'))}
 }
 async function showDetail(r){const token=epoch,b=$('history-detailbody'),d=$('history-detail');const c=currentCost(r);const header=el('div',undefined,'product-info');const meta=el('div',undefined,'product-meta');meta.append(el('h3',r.title||'商品名未照合'),el('small',label[r.account]||r.account),el('small','ASIN '+r.asin),el('small','SKU '+r.sku));header.append(productImage(r),meta);b.replaceChildren(header,el('div','販売原価 '+price(c.row?.landed_cost),'cost-hero'),el('p',c.verified?'原本照合済み':'暫定原価・'+describe(r),c.verified?'ok':'warn'));
  if(!c.verified)b.append(el('p','原本照合中のため、確定原価の内訳はまだありません。','warn'));
  const root=el('div');b.append(root);const tabs=detailTabs(root),evidence=tabs.product;tabs.shipment.append(el('p','配送内訳の確認待ち','muted'));tabs.original.append(el('p','原本リンクの確認待ち','muted'));
  const history=el('details',undefined,'cost-past');history.append(el('summary','参照値・採用理由'),el('p',adoptionReason(r)));detailRow(history,'引継ぎ原価',price(r.direct?.landed_cost)+(r.direct?.source_date?' / '+r.direct.source_date:''));detailRow(history,'旧売上アプリ原価',price(r.reference?.landed_cost)+(r.reference?.source_date?' / '+r.reference.source_date:''));b.append(history);
  if(!d.open)d.showModal();
  if(c.verified){evidence.append(el('p','承認済み原価の内訳を読み込み中…'));try{
    const {data:p,error:pe}=await db.from('hs_cost_product_approval_current').select('account_code,sku,asin,our_sku,coverage_start,coverage_end,source_date,landed_cost,sales,details,evidence,approved_at').eq('account_code',r.account).eq('sku',r.sku).eq('asin',r.asin).maybeSingle();if(pe)throw Error('商品別の確定履歴を取得できません');
    if(p){const rs=validateProductApproval(p,{...c.row,account_code:r.account});
     if(token!==epoch||!d.open||!b.contains(evidence))return;
     evidence.replaceChildren(el('h3','原本照合済み・確定原価の内訳'),el('p',(p.evidence?.sheet_evidence?'配送依頼日 '+p.evidence.sheet_evidence.period_start+' ～ '+p.evidence.sheet_evidence.period_end:p.coverage_start+' ～ '+p.coverage_end)+'（対象入荷販売単位 '+p.sales+'個・セット）','muted'));calculation(evidence,rs,c.row.landed_cost);tabs.shipment.replaceChildren();shipmentDetails(tabs.shipment,rs,p);tabs.original.replaceChildren();originalFiles(tabs.original,p);
     const pending=p.evidence?.pending_deliveries||[];if(pending.length)evidence.append(el('p','発行待ち '+pending.length+'配送は今回の原価に含めていません。','warn'));
     return;
    }
    if(namePending)throw Error('商品との対応情報を取得中です。少し待ってから開き直してください。');
    const {data:s,error:e}=await db.from('hs_cost_approved_snapshot').select('account_code,batch_id,coverage_start,coverage_end').eq('account_code',label[r.account]||r.account).maybeSingle();if(e||!s)throw Error('承認履歴なし');
    const {data:v,error:f}=await db.from('hs_cost_import_batches').select('results,is_test').eq('id',s.batch_id).single();if(f||v.is_test)throw Error('承認済み明細なし');
    if(token!==epoch||!d.open||!b.contains(evidence))return;const start=new Date(s.coverage_end+'T00:00:00Z');start.setUTCDate(start.getUTCDate()-89);const rs=(mapDrafts(listings,v.results).get(getKey(r))||[]).filter(x=>x.date>=start.toISOString().slice(0,10)&&x.date<=s.coverage_end);
    const sales=rs.reduce((a,x)=>a+Number(x.sales),0),total=rs.reduce((a,x)=>a+Number(x.totalCents),0);if(!sales||Math.abs(total/100/sales-Number(c.row.landed_cost))>0.005)throw Error('計算内訳と採用値の照合待ち');
    evidence.replaceChildren(el('h3','承認済み出荷内訳'));calculation(evidence,rs,c.row.landed_cost);tabs.shipment.replaceChildren();shipmentDetails(tabs.shipment,rs);tabs.original.replaceChildren(el('p','この承認履歴には個別原本リンクが保存されていません。','warn'));
  }catch(e){if(b.contains(evidence)){evidence.replaceChildren(el('p','承認済み内訳を確認できません：'+e.message,'warn'));tabs.shipment.replaceChildren(el('p','照合済み配送内訳を確認できません。','warn'));tabs.original.replaceChildren(el('p','照合済み原本リンクを確認できません。','warn'))}}}
  else{const rs=drafts.get(getKey(r))||[];evidence.append(el('h3','原価内訳'));if(rs.length){evidence.append(el('p','再計算途中の出荷明細は詳細から確認できます。','warn'));tabs.shipment.replaceChildren(el('p','未承認の再計算結果です。現在の原価とは別です。','warn'));shipmentDetails(tabs.shipment,rs)}else evidence.append(el('p',draftPending?'再計算履歴を取得中です。少し待ってから内訳を開き直してください。':draftError?'再計算履歴を取得できませんでした':'まだ原本照合済みの内訳がありません。','muted'));if(!rs.length)tabs.shipment.replaceChildren(el('p','対応する再計算履歴なし。配送明細・輸入許可書・請求書の照合待ちです。','warn'));tabs.original.replaceChildren(el('p','確認済み原本リンクは未保存です。原本照合後に表示します。','muted'));await legacyEvidence(r,b,evidence,tabs,d,token)}
 }
 function render(){if(!ready)return;const account=$('history-account').value,q=$('history-search').value.trim().toLowerCase(),only=$('history-diff').checked;
 const unresolved=r=>r.diff&&!currentCost(r).verified;const matches=rows.filter(r=>(!account||r.account===account)&&(!only||unresolved(r))&&(!q||[r.sku,r.asin,r.title||''].some(v=>v.toLowerCase().includes(q))));
 page=Math.max(0,Math.min(page,Math.ceil(matches.length/limit)-1));const fragment=document.createDocumentFragment();
 for(const r of matches.slice(page*limit,(page+1)*limit)){const tr=el('tr',undefined,'cost-row');const p=cell(tr,'');const card=el('div',undefined,'product-info');const image=productImage(r);const meta=el('div',undefined,'product-meta');const title=el('button',r.title||(namePending?'商品名取得中…':'商品名未照合'),'product-title cost-title');title.type='button';title.setAttribute('aria-haspopup','dialog');title.onclick=ev=>{ev.stopPropagation();showDetail(r)};meta.append(title,el('small',label[r.account]||r.account),el('small','ASIN '+r.asin),el('small','SKU '+r.sku));card.append(image,meta);p.append(card);const c=currentCost(r);cell(tr,price(c.row?.landed_cost),'num cost-value');cell(tr,describe(r),'cost-status '+(c.verified?'ok':r.diff?'warn':'muted'));const button=el('button','詳細 ›','cost-open');button.type='button';button.setAttribute('aria-haspopup','dialog');button.onclick=ev=>{ev.stopPropagation();showDetail(r)};cell(tr,'','cost-action').append(button);tr.onclick=()=>showDetail(r);fragment.append(tr)}
 if(!matches.length){const tr=el('tr'),td=cell(tr,'条件に合う原価がありません');td.colSpan=4;fragment.append(tr)}
 $('history-rows').replaceChildren(fragment);$('history-summary').textContent='商品 '+rows.length.toLocaleString('ja-JP')+'件 ／ 原価差の照合待ち '+rows.filter(unresolved).length.toLocaleString('ja-JP')+'件'+(namePending?' ／ 商品名取得中…':nameError?' ／ 商品名取得失敗':'')+(draftPending?' ／ 再計算履歴取得中…':draftError?' ／ 再計算履歴取得失敗':'');$('history-page').textContent=matches.length?((page*limit+1)+'–'+Math.min((page+1)*limit,matches.length)+' / '+matches.length+'件'):'0件';$('history-prev').disabled=page===0;$('history-next').disabled=(page+1)*limit>=matches.length;
 }
 async function read(table,signal){let rs=[];const cols='account_code,sku,asin,landed_cost,source_date'+(table==='hs_sales_direct_cost_reference'?',imported_at':'');for(let i=0;i<50;i++){const {data,error}=await db.from(table).select(cols).order('account_code').order('sku').order('asin').range(i*500,(i+1)*500-1).abortSignal(signal);if(error)throw error;rs.push(...data);if(data.length<500)return rs}throw Error('取得上限に達しました。管理者にご連絡ください')}
 async function readNames(signal){let rs=[];for(let i=0;i<50;i++){const {data,error}=await db.from('oem_amazon_listings').select('account_code,amazon_sku,our_sku,asin,title,main_image_url,active,parentage').order('account_code').order('amazon_sku').range(i*500,(i+1)*500-1).abortSignal(signal);if(error)throw error;rs.push(...data);if(data.length<500)return rs}throw Error('商品名の取得上限に達しました')}
 async function readDraft(signal){const {data,error}=await db.from('hs_cost_import_batches').select('results').eq('is_test',false).order('created_at',{ascending:false}).limit(1).abortSignal(signal);if(error)throw error;return data[0]?.results||[]}
 async function refresh(){cancelReads();const id=++epoch;ready=false;rows=[];listings=[];drafts=new Map();nameError=false;draftError=false;namePending=false;draftPending=false;$('history-rows').replaceChildren();$('history-summary').textContent='現在の原価を確認中…';$('history-page').textContent='';$('history-prev').disabled=true;$('history-next').disabled=true;$('history-refresh').disabled=true;
 try{
  if(!await authorize()||id!==epoch)return;
  const [a,b,c]=await bounded(signal=>Promise.all([read('hs_sales_direct_cost_reference',signal),read('hs_sales_cost_reference',signal),read('hs_cost_sales_reference',signal)]),25000);
  if(id!==epoch)return;
  rows=mergeHistory(a,b,c);ready=true;page=0;namePending=true;draftPending=true;render();
  // The current prices are complete. Optional names and draft evidence must not delay them.
  const names=bounded(readNames,45000).then(l=>{if(id===epoch){listings=l;rows=attachProductNames(rows,l)}return l},()=>{if(id===epoch)nameError=true;return null}).finally(()=>{if(id===epoch){namePending=false;render()}});
  Promise.all([names,bounded(readDraft,45000).catch(()=>null)]).then(([l,dr])=>{if(id!==epoch)return;draftError=l===null||dr===null;drafts=mapDrafts(l||[],dr||[])}).catch(()=>{if(id===epoch)draftError=true}).finally(()=>{if(id===epoch){draftPending=false;render()}});
 }catch(e){if(id===epoch)$('history-summary').textContent='原価を取得できませんでした：'+e.message}finally{if(id===epoch)$('history-refresh').disabled=false}
 }
 function clear(){epoch++;cancelReads();rows=[];listings=[];drafts=new Map();ready=false;page=0;if($('history-detail').open)$('history-detail').close();$('history-detailbody').replaceChildren();$('history-rows').replaceChildren();$('history-summary').textContent='';$('history-page').textContent='';$('history-refresh').disabled=false}
 for(const id of ['history-account','history-diff','history-search'])$(id).addEventListener(id==='history-search'?'input':'change',()=>{page=0;render()});$('history-refresh').onclick=refresh;$('history-prev').onclick=()=>{page--;render()};$('history-next').onclick=()=>{page++;render()};$('history-close').onclick=()=>$('history-detail').close();return {refresh,clear}
}
