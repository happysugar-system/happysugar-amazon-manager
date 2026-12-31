const $=id=>document.getElementById(id);
const key=r=>JSON.stringify([r.account_code,r.sku,r.asin]);
const label={HAPPYSUGAR:'HAPPYSUGAR',AKAAKA:'Akaaka',SUNNYGLOW:'SunnyGlow'};
const price=v=>v==null?'—':new Intl.NumberFormat('ja-JP',{style:'currency',currency:'JPY',minimumFractionDigits:2,maximumFractionDigits:2}).format(v);
const valid=r=>r&&typeof r.account_code==='string'&&typeof r.sku==='string'&&r.sku!==''&&typeof r.asin==='string'&&r.landed_cost!==null&&Number.isFinite(Number(r.landed_cost))&&Number(r.landed_cost)>0;
export function mergeHistory(direct,reference){
 const map=new Map();for(const [source,items] of [['direct',direct],['reference',reference]])for(const r of items){if(!valid(r))continue;const k=key(r),entry=map.get(k)||{account:r.account_code,sku:r.sku,asin:r.asin,direct:null,reference:null};if(entry[source])throw Error('既存原価に重複があり、確認が必要です');entry[source]=r;map.set(k,entry)}
 return Array.from(map.values(),r=>({...r,diff:!!(r.direct&&r.reference&&Number(r.direct.landed_cost)!==Number(r.reference.landed_cost))})).sort((a,b)=>a.account.localeCompare(b.account)||a.sku.localeCompare(b.sku)||a.asin.localeCompare(b.asin))
}
export function attachProductNames(rows,listings){
 const names=new Map();
 for(const l of listings){const title=String(l.title||'').trim();if(!title||!l.asin)continue;
  for(const sku of new Set([l.amazon_sku,l.our_sku])){if(!sku)continue;const k=key({account_code:String(l.account_code).toUpperCase(),sku,asin:l.asin});if(!names.has(k))names.set(k,new Set());names.get(k).add(title)}
 }
 return rows.map(r=>{const titles=names.get(key({account_code:r.account,sku:r.sku,asin:r.asin}));return {...r,title:titles?.size===1?[...titles][0]:''}})
}
export function installHistory({db,authorize}){
 let rows=[],page=0,epoch=0,ready=false,nameError=false;const limit=100;
 function cell(tr,text,cls){const td=document.createElement('td');td.textContent=text;if(cls)td.className=cls;tr.append(td);return td}
 function render(){if(!ready)return;const account=$('history-account').value,q=$('history-search').value.trim().toLowerCase(),only=$('history-diff').checked;
 const matches=rows.filter(r=>(!account||r.account===account)&&(!only||r.diff)&&(!q||r.sku.toLowerCase().includes(q)||r.asin.toLowerCase().includes(q)||(r.title||'').toLowerCase().includes(q)));
 page=Math.max(0,Math.min(page,Math.ceil(matches.length/limit)-1));const fragment=document.createDocumentFragment();
 for(const r of matches.slice(page*limit,(page+1)*limit)){const tr=document.createElement('tr');let c=cell(tr,'');const small=document.createElement('small');small.textContent=label[r.account]||r.account;const title=document.createElement('div');title.textContent=r.title||'商品名未照合';title.style.fontWeight='600';const sku=document.createElement('small');sku.textContent=r.sku+' / ';const asin=document.createElement('small');asin.textContent=r.asin;c.append(title,small,document.createElement('br'),sku,asin);cell(tr,price(r.direct?.landed_cost),'num');cell(tr,price(r.reference?.landed_cost),'num');cell(tr,(r.direct?.source_date||'—')+' / '+(r.reference?.source_date||'—'));cell(tr,r.diff?'金額差あり':r.direct&&r.reference?'一致':r.direct?'過去原価のみ':'旧売上原価のみ',r.diff?'warn':'muted');fragment.append(tr)}
 if(!matches.length){const tr=document.createElement('tr');const td=cell(tr,'条件に合う原価がありません');td.colSpan=5;fragment.append(tr)}
 $('history-rows').replaceChildren(fragment);$('history-summary').textContent='引継ぎ '+rows.length.toLocaleString('ja-JP')+'件 ／ 金額差 '+rows.filter(r=>r.diff).length.toLocaleString('ja-JP')+'件'+(nameError?' ／ 商品名の取得に失敗しました':'');$('history-page').textContent=matches.length?((page*limit+1)+'–'+Math.min((page+1)*limit,matches.length)+' / '+matches.length+'件'):'0件';$('history-prev').disabled=page===0;$('history-next').disabled=(page+1)*limit>=matches.length;
 }
 async function read(table){let rows=[];for(let i=0;i<50;i++){const {data,error}=await db.from(table).select('account_code,sku,asin,landed_cost,source_date').order('account_code').order('sku').order('asin').range(i*500,(i+1)*500-1);if(error)throw error;rows.push(...data);if(data.length<500)return rows}throw Error('取得上限に達しました。管理者にご連絡ください')}
 async function readNames(){const rows=[];for(let i=0;i<50;i++){const {data,error}=await db.from('oem_amazon_listings').select('account_code,amazon_sku,our_sku,asin,title').order('account_code').order('amazon_sku').range(i*500,(i+1)*500-1);if(error)throw error;rows.push(...data);if(data.length<500)return rows}throw Error('商品名の取得上限に達しました')}
 async function refresh(){const id=++epoch;ready=false;rows=[];$('history-rows').replaceChildren();$('history-summary').textContent='既存原価を読み込み中…';$('history-page').textContent='';$('history-prev').disabled=true;$('history-next').disabled=true;$('history-refresh').disabled=true;
 try{if(!await authorize()||id!==epoch)return;const [a,b,listings]=await Promise.all([read('hs_sales_direct_cost_reference'),read('hs_sales_cost_reference'),readNames().catch(()=>null)]);if(id!==epoch)return;nameError=listings===null;rows=attachProductNames(mergeHistory(a,b),listings||[]);ready=true;page=0;render()}catch(e){if(id===epoch)$('history-summary').textContent='原価を取得できませんでした：'+e.message}finally{if(id===epoch)$('history-refresh').disabled=false}}
 function clear(){epoch++;rows=[];ready=false;page=0;$('history-rows').replaceChildren();$('history-summary').textContent='';$('history-page').textContent='';$('history-refresh').disabled=false}
 for(const id of ['history-account','history-diff','history-search'])$(id).addEventListener(id==='history-search'?'input':'change',()=>{page=0;render()});$('history-refresh').onclick=refresh;$('history-prev').onclick=()=>{page--;render()};$('history-next').onclick=()=>{page++;render()};return {refresh,clear}
}
