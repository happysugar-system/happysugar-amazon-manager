export function parseSellerUrl(raw){
 try{
  const u=new URL(String(raw).trim());
  if(u.protocol!=='https:'||!['www.amazon.co.jp','amazon.co.jp'].includes(u.hostname)||u.username||u.password||u.port)return null;
  const ids=['seller','me','merchant'].map(k=>u.searchParams.get(k)).filter(Boolean);
  if(ids.length){
   const id=ids[0].toUpperCase();
   if(!/^[A-Z0-9]{8,20}$/.test(id)||ids.some(x=>x.toUpperCase()!==id))return null;
   return {id,url:'https://www.amazon.co.jp/sp?seller='+id};
  }
  if(!/^\/stores(?:\/|$)/i.test(u.pathname)||u.pathname==='/stores'||u.pathname==='/stores/')return null;
  return {id:null,url:'https://www.amazon.co.jp'+u.pathname};
 }catch{return null}
}
const fields={seller_name:'sellerName',brand:'sellerBrand',resilience:'sellerResilience',company:'sellerCompany',representative:'sellerRepresentative'};
export function initSellers({db,demo,user,admin,run}){
 const $=id=>document.getElementById(id),el=(tag,t,cls)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;if(cls)n.className=cls;return n};
 let legacyRows=[],legacyPage=0,legacyLoaded=false;let page=0,next=false,loaded=false,selected=null,demoRows=[],lookupEpoch=0,autoValues={},previousUrl='',lookupBusy=false;
 const table='hs_research_sellers',columns='id,owner_id,seller_url,seller_id,seller_name,brand,resilience,company,representative,updated_at';
 const setStatus=t=>{$('sellerStatus').textContent=t}, lookupStatus=t=>{$('sellerLookupStatus').textContent=t};
 function showLink(p){const a=$('sellerOpen');a.hidden=!p;if(p)a.href=p.url}
 function clear(){lookupEpoch++;selected=null;autoValues={};previousUrl='';$('sellerUrl').disabled=false;$('sellerUrl').value='';for(const id of Object.values(fields))$(id).value='';$('sellerBrands').replaceChildren();showLink(null);lookupStatus('URLを入力するとセラー情報を取得できます。未取得項目は手入力してください。');setStatus('')}
 function edit(r){clear();selected=r;$('sellerUrl').value=r.seller_url;$('sellerUrl').disabled=true;previousUrl=r.seller_url;for(const [k,id] of Object.entries(fields))$(id).value=r[k]||'';showLink(parseSellerUrl(r.seller_url));lookupStatus('保存済みのセラー情報を編集できます。別のセラーは「＋ 新しいセラー」から追加してください。');$('sellerForm').scrollIntoView({behavior:'smooth',block:'start'})}
 async function lookup(force=false){
  const p=parseSellerUrl($('sellerUrl').value);showLink(p);
  if(!p){lookupStatus('Amazon.co.jpの販売元ページまたはブランドストアURLを入力してください。');return}
  if(!force&&p.url===previousUrl)return;
  if(p.url!==previousUrl){for(const [id,v] of Object.entries(autoValues))if($(id).value===v)$(id).value='';autoValues={};$('sellerBrands').replaceChildren()}
  previousUrl=p.url;const epoch=++lookupEpoch;
  if(!p.id){lookupStatus('セラーIDのないブランドストアURLです。販売元ページのURLなら自動取得できます。');return}
  if(lookupBusy){lookupStatus('前の取得処理中です。完了後に「URLから情報取得」を押してください。');return}
  if(demo){lookupStatus('体験モード：セラーID '+p.id+'（外部APIには接続しません）');return}
  lookupBusy=true;$('sellerLookup').disabled=true;lookupStatus('セラー情報を取得中…');
  try{
   const {data,error}=await db.functions.invoke('hs-research-seller',{body:{sellerId:p.id}});
   if(epoch!==lookupEpoch||parseSellerUrl($('sellerUrl').value)?.id!==p.id)return;
   if(error||!data?.seller){lookupStatus(data?.status==='limit'?'本日の取得上限または検索間隔に達しました。手入力できます。':'自動取得できませんでした。Amazonで確認して手入力できます。');return}
   const d=data.seller;
   for(const [id,v] of [['sellerName',d.sellerName],['sellerCompany',d.company],['sellerRepresentative',d.representative],['sellerBrand',d.brands?.length===1?d.brands[0]:'']])if(v&&!$(id).value.trim()){$(id).value=v;autoValues[id]=v}
   $('sellerBrands').replaceChildren();for(const brand of d.brands||[]){const o=el('option');o.value=brand;$('sellerBrands').append(o)}
   lookupStatus('Keepa '+(data.cached?'保存済み情報':'取得済み')+'。'+(d.brands?.length>1?'ブランド候補から選択できます。':'')+'空欄は手入力してください。Amazonの公開情報と照合してください。');
  }catch{if(epoch===lookupEpoch)lookupStatus('取得できませんでした。手入力できます。')}
  finally{lookupBusy=false;$('sellerLookup').disabled=false}
 }
 async function sync(id){
  try{const {data,error}=await db.functions.invoke('hs-research-seller-sheet',{body:{id}});
   if(!error&&data?.status==='synced')return 'Supabase・スタッフブックへの保存完了（'+data.store+'）';
   if(!error&&data?.status==='no_book')return 'Supabase保存済み。本人のスタッフブックは未設定です。';
   if(!error&&data?.status==='check')return 'Supabase保存済み。シートの重複・形式を確認してください（シート未確認）。';
   if(!error&&data?.status==='full')return 'Supabase保存済み。スタッフブックの空き行がありません。';
  }catch{}
  return 'Supabase保存済み。シートの同期未確認です。「シートに再同期」で再試行できます。';
 }
 if(admin&&!demo){$('sellerSheetProbe').hidden=false;$('sellerSheetProbe').onclick=()=>run(async()=>{
  const {data,error}=await db.functions.invoke('hs-research-seller-sheet',{body:{probe:true}});
  setStatus(!error&&data?.status==='probe'?data.books.map(b=>b.store+'：'+(b.ok?'接続OK':'未確認')).join(' ／ ')+'（読み取りのみ）':'スタッフブック接続確認に失敗しました。');
 })}
 function render(rows){
  const list=$('sellerList');list.replaceChildren();
  if(!rows.length)list.append(el('p','保存したセラーはありません。','muted'));
  for(const r of rows){const c=el('article',undefined,'candidate');c.append(el('h3',r.brand||r.seller_name||r.company||'セラー'),el('p',[r.seller_name,r.company,r.representative].filter(Boolean).join(' ／ ')||'会社情報未入力','muted'));
   if(r.resilience)c.append(el('p','レジリエンス：'+r.resilience));
   const p=parseSellerUrl(r.seller_url);if(p){const a=el('a','セラーページ');a.href=p.url;a.target='_blank';a.rel='noopener noreferrer';c.append(a);if(p.id){const a=el('a','　商品一覧');a.href='https://www.amazon.co.jp/s?me='+p.id;a.target='_blank';a.rel='noopener noreferrer';c.append(a)}}
   if(r.owner_id===user.id){const b=el('button','編集');b.type='button';b.onclick=()=>{if(Object.values(fields).some(id=>$(id).value.trim())&&!confirm('入力中のセラー情報を閉じますか？'))return;edit(r)};c.append(el('div',undefined,'row'));c.lastElementChild.append(b);if(!demo){const retry=el('button','シートに再同期');retry.type='button';retry.onclick=()=>run(async()=>{const result=await sync(r.id);setStatus(result);alert(result)});c.lastElementChild.append(retry)}}
   list.append(c);
  }
  $('sellerPage').textContent=(page+1)+'ページ';$('sellerPrev').disabled=page===0;$('sellerNext').disabled=!next;
 }
 async function load(){let rows;if(demo)rows=demoRows.slice(page*25,page*25+26);else{const {data,error}=await db.from(table).select(columns).order('updated_at',{ascending:false}).order('id').range(page*25,page*25+25);if(error)throw Error('セラーリストを取得できませんでした。');rows=data||[]}next=rows.length>25;render(rows.slice(0,25));loaded=true}
 $('sellerUrl').onchange=()=>void lookup();$('sellerLookup').onclick=()=>void lookup(true);
 $('sellerNew').onclick=()=>{if(($('sellerUrl').value||Object.values(fields).some(id=>$(id).value.trim()))&&!confirm('入力中の内容を閉じて新しいセラーを追加しますか？'))return;clear()};
 $('sellerRefresh').onclick=()=>run(async()=>{page=0;await load()});
 $('sellerPrev').onclick=()=>run(async()=>{page=Math.max(0,page-1);await load()});
 $('sellerNext').onclick=()=>run(async()=>{if(next){page++;await load()}});
 $('sellerForm').onsubmit=e=>{e.preventDefault();run(async()=>{
  const p=parseSellerUrl($('sellerUrl').value);if(!p)throw Error('セラーURLを確認してください。');
  if(lookupBusy)throw Error('情報取得が終わってから保存してください。');
  const data={seller_url:p.url,seller_id:p.id};for(const [k,id] of Object.entries(fields))data[k]=$(id).value.trim();
  if(!confirm('セラー情報を保存しますか？'))return;
  let savedId=null;if(demo){const id=selected?.id||crypto.randomUUID();if(demoRows.some(x=>x.id!==id&&x.seller_url===p.url))throw Error('このセラーは登録済みです。');demoRows=[{...data,id,owner_id:user.id,updated_at:new Date().toISOString()},...demoRows.filter(x=>x.id!==id)]}
  else{const q=selected?db.from(table).update(data).eq('id',selected.id).eq('updated_at',selected.updated_at):db.from(table).insert(data);const {data:result,error}=await q.select('id').maybeSingle();if(error?.code==='23505')throw Error('このセラーは登録済みです。履歴から編集してください。');if(error||!result)throw Error('保存できませんでした。最新の情報を確認してください。');savedId=result.id}
  const result=demo?'セラー情報を保存しました。':await sync(savedId);page=0;clear();setStatus(result);await load();
 })};
 function renderLegacy(){
  const list=$('legacyList');list.replaceChildren();
  const q=$('legacySearch').value.trim().toLowerCase(),matches=legacyRows.filter(r=>!q||[r.brand,r.resilience,r.company,r.representative,r.seller_name,r.seller_url].some(v=>String(v||'').toLowerCase().includes(q)));
  for(const r of matches.slice(legacyPage*25,legacyPage*25+25)){
   const c=el('article',undefined,'candidate');c.append(el('h3',r.brand||r.seller_name||r.company||'名称未入力'),el('p',[r.seller_name,r.company,r.representative].filter(Boolean).join(' ／ '),'muted'));
   if(r.resilience)c.append(el('p','レジリエンス：'+r.resilience));
   const p=parseSellerUrl(r.seller_url);if(p){const a=el('a','セラーページ');a.href=p.url;a.target='_blank';a.rel='noopener noreferrer';c.append(a);if(p.id){const a=el('a','　商品一覧');a.href='https://www.amazon.co.jp/s?me='+p.id;a.target='_blank';a.rel='noopener noreferrer';c.append(a)}}else if(r.seller_url)c.append(el('p',r.seller_url,'muted'));
   list.append(c);
  }
  $('legacyStatus').textContent=matches.length+'件（既存シート・閲覧用）';$('legacyPage').textContent=(legacyPage+1)+'ページ';$('legacyPrev').disabled=legacyPage===0;$('legacyNext').disabled=(legacyPage+1)*25>=matches.length;
 }
 async function loadLegacy(){
  if(demo)return;
  if(admin&&!$('legacyStore').value){$('legacyStatus').textContent='閲覧する店舗を選択してください。';return}
  legacyRows=[];legacyPage=0;legacyLoaded=false;$('legacyList').replaceChildren();$('legacyStatus').textContent='読み込み中…';
  try{const {data,error}=await db.functions.invoke('hs-research-seller-sheet',{body:{action:'list_legacy',store:admin?$('legacyStore').value:undefined}});if(error||data?.status!=='legacy')throw Error('read');legacyRows=data.rows||[];legacyLoaded=true;renderLegacy()}catch{$('legacyStatus').textContent='読み込みできませんでした。再度読み込んでください。'}
 }
 $('legacySellerPanel').hidden=demo;
 $('legacyStoreWrap').hidden=!admin;
 $('legacyRefresh').onclick=()=>run(loadLegacy);
 $('legacyStore').onchange=()=>{legacyRows=[];legacyPage=0;legacyLoaded=false;$('legacyList').replaceChildren();$('legacyStatus').textContent='';$('legacyNext').disabled=true;$('legacyPrev').disabled=true;if($('legacyStore').value)void run(loadLegacy)};
 $('legacySearch').oninput=()=>{legacyPage=0;renderLegacy()};
 $('legacyPrev').onclick=()=>{legacyPage=Math.max(0,legacyPage-1);renderLegacy()};
 $('legacyNext').onclick=()=>{legacyPage++;renderLegacy()};
 return {open(){if(!loaded||(!legacyLoaded&&!admin&&!demo))void run(async()=>{if(!loaded)await load();if(!legacyLoaded&&!admin&&!demo)await loadLegacy()})},load};
}
