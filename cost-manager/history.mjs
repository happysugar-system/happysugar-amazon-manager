const $=id=>document.getElementById(id);
const key=r=>JSON.stringify([r.account_code,r.sku,r.asin]);
const label={HAPPYSUGAR:'HAPPYSUGAR',AKAAKA:'Akaaka',SUNNYGLOW:'SunnyGlow'};
const price=v=>v==null?'—':new Intl.NumberFormat('ja-JP',{style:'currency',currency:'JPY',minimumFractionDigits:2,maximumFractionDigits:2}).format(v);
const valid=r=>r&&typeof r.account_code==='string'&&typeof r.sku==='string'&&r.sku!==''&&typeof r.asin==='string'&&r.landed_cost!==null&&Number.isFinite(Number(r.landed_cost))&&Number(r.landed_cost)>0;
export function mergeHistory(direct,reference,approved=[]){
 const map=new Map();for(const [source,items] of [['direct',direct],['reference',reference],['approved',approved.map(r=>({...r,account_code:String(r.account_code).toUpperCase()}))]])for(const r of items){if(!valid(r))continue;const k=key(r),entry=map.get(k)||{account:r.account_code,sku:r.sku,asin:r.asin,direct:null,reference:null,approved:null};if(entry[source])throw Error('既存原価に重複があり、確認が必要です');entry[source]=r;map.set(k,entry)}
 return Array.from(map.values(),r=>({...r,diff:!!(r.direct&&r.reference&&Number(r.direct.landed_cost)!==Number(r.reference.landed_cost))})).sort((a,b)=>a.account.localeCompare(b.account)||a.sku.localeCompare(b.sku)||a.asin.localeCompare(b.asin))
}
export function attachProductNames(rows,listings){
 const names=new Map();
 for(const l of listings){const title=String(l.title||'').trim();if(!title||!l.asin)continue;
  for(const sku of new Set([l.amazon_sku,l.our_sku])){if(!sku)continue;const k=key({account_code:String(l.account_code).toUpperCase(),sku,asin:l.asin});if(!names.has(k))names.set(k,new Set());names.get(k).add(title)}
 }
 return rows.map(r=>{const titles=names.get(key({account_code:r.account,sku:r.sku,asin:r.asin}));return {...r,title:titles?.size===1?[...titles][0]:''}})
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
 function calculation(parent,rs,expected){
  const sales=rs.reduce((a,r)=>a+Number(r.sales),0),total=rs.reduce((a,r)=>a+Number(r.totalCents),0);
  if(!Number.isSafeInteger(sales)||sales<=0||!Number.isSafeInteger(total)||total<=0||Math.abs(total/100/sales-Number(expected))>0.005)return;
  const box=el('div',undefined,'cost-breakdown');
  box.append(el('h3','原価の計算式'),el('p',price(total/100)+' ÷ '+sales.toLocaleString('ja-JP')+' 個・セット = '+price(expected),'cost-equation'));
  const summary=summarizeBreakdown(rs);
  if(summary){
   box.append(el('h3','販売1個・1セットあたりの費用'));
   for(const [k,v] of Object.entries(summary.cents))detailRow(box,labels[k]||k,price(v/100/sales));
   detailRow(box,'合計（現在の原価）',price(expected));
   box.append(el('small','表示は小数第2位に丸めています。'));
  }else box.append(el('p','費目別の合計を確認できません。下の出荷ごとの保存済み内訳をご確認ください。','warn'));
  parent.append(box);
 }
 function shipment(parent,r){const box=el('div',undefined,'item');box.append(el('h3',r.date+' / '+r.tracking),el('p','販売1単位 '+price(r.saleCost)+' ／ 入荷販売単位 '+r.sales+'個・セット'));
  if(r.sales>0&&r.costs)for(const [k,v] of Object.entries(r.costs))if(Number.isFinite(Number(v)))detailRow(box,labels[k]||k,price(Number(v)/r.sales));
  for(const c of r.components||[])box.append(el('p',c.sku+'：1個 '+price(c.unitCost)+' × '+c.packQty+'個 = '+price(c.packCost)));
  parent.append(box)}
 async function showDetail(r){const token=epoch,b=$('history-detailbody'),d=$('history-detail');const c=currentCost(r);b.replaceChildren(el('h3',r.title||'商品名未照合'),el('p',r.account+' / '+r.sku+' / '+r.asin,'muted'),el('h3','現在の原価 '+price(c.row?.landed_cost)),el('p',describe(r)+'｜'+c.source+(c.row?.source_date?'｜基準日 '+c.row.source_date:'')),el('h3','この原価を表示する理由'),el('p',adoptionReason(r)));
  if(!c.verified)b.append(el('p','原本で検証済みの確定原価ではありません。保存されていない内訳は推測しません。','warn'));
  const evidence=el('div');b.append(evidence);
  const history=el('details',undefined,'cost-past');history.append(el('summary','過去の参照値を確認'));detailRow(history,'引継ぎ原価',price(r.direct?.landed_cost)+(r.direct?.source_date?' / '+r.direct.source_date:''));detailRow(history,'旧売上アプリ原価',price(r.reference?.landed_cost)+(r.reference?.source_date?' / '+r.reference.source_date:''));b.append(history);
  if(!d.open)d.showModal();
  if(c.verified){evidence.append(el('p','承認済み原価の内訳を読み込み中…'));try{
    const {data:p,error:pe}=await db.from('hs_cost_product_approval_current').select('account_code,sku,asin,our_sku,coverage_start,coverage_end,source_date,landed_cost,sales,details,evidence,approved_at').eq('account_code',r.account).eq('sku',r.sku).eq('asin',r.asin).maybeSingle();if(pe)throw Error('商品別の確定履歴を取得できません');
    if(p){const rs=validateProductApproval(p,{...c.row,account_code:r.account});
     if(token!==epoch||!d.open||!b.contains(evidence))return;
     evidence.replaceChildren(el('h3','原本照合済み・確定原価の内訳'),el('p',p.coverage_start+' ～ '+p.coverage_end+'（対象入荷販売単位 '+p.sales+'個・セット）','muted'));calculation(evidence,rs,c.row.landed_cost);const shipments=el('details');shipments.append(el('summary','出荷別内訳 '+rs.length+'件'));rs.forEach(x=>shipment(shipments,x));evidence.append(shipments);
     const docs=p.evidence?.shipment_documents||[];if(docs.length){const checks=el('details');checks.append(el('summary','照合内容・輸入許可書・請求書'));for(const doc of docs){if(!rs.some(x=>x.tracking===doc.tracking))continue;const box=el('div',undefined,'item');box.append(el('h3',doc.tracking));if(doc.permitDate)detailRow(box,'輸入許可日',doc.permitDate);if(doc.permitNumber)detailRow(box,'輸入許可番号',doc.permitNumber);if(doc.invoiceNumber)detailRow(box,'請求書番号',doc.invoiceNumber);for(const note of doc.notes||[])box.append(el('p',note,'muted'));checks.append(box)}evidence.append(checks)}
     const pending=p.evidence?.pending_deliveries||[];if(pending.length)evidence.append(el('p','発行待ち '+pending.length+'配送は今回の原価に含めていません。','warn'));
     const sources=p.evidence?.originals||[];if(sources.length){const files=el('details');files.append(el('summary','照合原本 '+sources.length+'ファイル'));for(const f of sources){if(!/^[A-Za-z0-9_-]+$/.test(String(f.drive_id)))continue;const line=el('p'),link=el('a',f.name||f.drive_id);link.href='https://drive.google.com/open?id='+encodeURIComponent(f.drive_id);link.target='_blank';link.rel='noopener noreferrer';line.append(link);files.append(line)}evidence.append(files)}
     return;
    }
    if(namePending)throw Error('商品との対応情報を取得中です。少し待ってから開き直してください。');
    const {data:s,error:e}=await db.from('hs_cost_approved_snapshot').select('account_code,batch_id,coverage_start,coverage_end').eq('account_code',label[r.account]||r.account).maybeSingle();if(e||!s)throw Error('承認履歴なし');
    const {data:v,error:f}=await db.from('hs_cost_import_batches').select('results,is_test').eq('id',s.batch_id).single();if(f||v.is_test)throw Error('承認済み明細なし');
    if(token!==epoch||!d.open||!b.contains(evidence))return;const start=new Date(s.coverage_end+'T00:00:00Z');start.setUTCDate(start.getUTCDate()-89);const rs=(mapDrafts(listings,v.results).get(getKey(r))||[]).filter(x=>x.date>=start.toISOString().slice(0,10)&&x.date<=s.coverage_end);
    const sales=rs.reduce((a,x)=>a+Number(x.sales),0),total=rs.reduce((a,x)=>a+Number(x.totalCents),0);if(!sales||Math.abs(total/100/sales-Number(c.row.landed_cost))>0.005)throw Error('計算内訳と採用値の照合待ち');
    evidence.replaceChildren(el('h3','承認済み出荷内訳'));calculation(evidence,rs,c.row.landed_cost);rs.forEach(x=>shipment(evidence,x));
  }catch(e){if(b.contains(evidence))evidence.replaceChildren(el('p','承認済み内訳を確認できません：'+e.message,'warn'))}}
  else{const rs=drafts.get(getKey(r))||[];evidence.append(el('h3','未承認の再計算履歴（現在の原価とは別）'));if(rs.length){evidence.append(el('p','保存済み計算の出荷単位内訳です。対象期間の原本が全て揃うまで現在の原価には採用しません。','warn'));rs.forEach(x=>shipment(evidence,x))}else evidence.append(el('p',draftPending?'再計算履歴を取得中です。少し待ってから内訳を開き直してください。':draftError?'再計算履歴を取得できませんでした':'対応する保存済み再計算結果なし。発注明細・配送依頼書・輸入許可書・請求書を照合してください。','muted'))}
 }
 function render(){if(!ready)return;const account=$('history-account').value,q=$('history-search').value.trim().toLowerCase(),only=$('history-diff').checked;
 const unresolved=r=>r.diff&&!currentCost(r).verified;const matches=rows.filter(r=>(!account||r.account===account)&&(!only||unresolved(r))&&(!q||[r.sku,r.asin,r.title||''].some(v=>v.toLowerCase().includes(q))));
 page=Math.max(0,Math.min(page,Math.ceil(matches.length/limit)-1));const fragment=document.createDocumentFragment();
 for(const r of matches.slice(page*limit,(page+1)*limit)){const tr=el('tr',undefined,'cost-row');const p=cell(tr,'');const title=el('button',r.title||(namePending?'商品名取得中…':'商品名未照合'),'product-title cost-title');title.type='button';title.setAttribute('aria-haspopup','dialog');title.onclick=ev=>{ev.stopPropagation();showDetail(r)};p.append(title,el('small',label[r.account]||r.account),el('br'),el('small',r.sku+' / '+r.asin));const c=currentCost(r);cell(tr,price(c.row?.landed_cost),'num cost-value');cell(tr,describe(r),'cost-status '+(c.verified?'ok':r.diff?'warn':'muted'));const button=el('button','内訳を見る ›','cost-open');button.type='button';button.setAttribute('aria-haspopup','dialog');button.onclick=ev=>{ev.stopPropagation();showDetail(r)};cell(tr,'','cost-action').append(button);tr.onclick=()=>showDetail(r);fragment.append(tr)}
 if(!matches.length){const tr=el('tr'),td=cell(tr,'条件に合う原価がありません');td.colSpan=4;fragment.append(tr)}
 $('history-rows').replaceChildren(fragment);$('history-summary').textContent='商品 '+rows.length.toLocaleString('ja-JP')+'件 ／ 原価差の照合待ち '+rows.filter(unresolved).length.toLocaleString('ja-JP')+'件'+(namePending?' ／ 商品名取得中…':nameError?' ／ 商品名取得失敗':'')+(draftPending?' ／ 再計算履歴取得中…':draftError?' ／ 再計算履歴取得失敗':'');$('history-page').textContent=matches.length?((page*limit+1)+'–'+Math.min((page+1)*limit,matches.length)+' / '+matches.length+'件'):'0件';$('history-prev').disabled=page===0;$('history-next').disabled=(page+1)*limit>=matches.length;
 }
 async function read(table,signal){let rs=[];const cols='account_code,sku,asin,landed_cost,source_date'+(table==='hs_sales_direct_cost_reference'?',imported_at':'');for(let i=0;i<50;i++){const {data,error}=await db.from(table).select(cols).order('account_code').order('sku').order('asin').range(i*500,(i+1)*500-1).abortSignal(signal);if(error)throw error;rs.push(...data);if(data.length<500)return rs}throw Error('取得上限に達しました。管理者にご連絡ください')}
 async function readNames(signal){let rs=[];for(let i=0;i<50;i++){const {data,error}=await db.from('oem_amazon_listings').select('account_code,amazon_sku,our_sku,asin,title,active,parentage').order('account_code').order('amazon_sku').range(i*500,(i+1)*500-1).abortSignal(signal);if(error)throw error;rs.push(...data);if(data.length<500)return rs}throw Error('商品名の取得上限に達しました')}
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

