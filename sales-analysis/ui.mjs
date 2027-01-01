import {STORES,monthBounds,previousMonth,dayShift,windowsFor,normalizeReport,scoreReport,summarizeOrders,normalizeParentReport,linkedChildren,sixMonthKeys} from './model.mjs';
const labels={HAPPYSUGAR:'HAPPYSUGAR',AKAAKA:'Akaaka',SUNNYGLOW:'SunnyGlow'};
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const yen=n=>Number.isFinite(n)?'¥'+Math.round(n).toLocaleString('ja-JP'):'—';
const num=n=>Number.isFinite(n)?n.toLocaleString('ja-JP'):'—';
const pct=n=>Number.isFinite(n)?(100*n).toFixed(2)+'%':'—';
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
const endpoint='/rest/v1/hs_sales_business_review_cache', monthlyEndpoint='/rest/v1/hs_sales_staff_monthly_cache';
export function mount({authorized,identity,catalog=()=>[],openExisting,readOrders,tasks=()=>[],openTask,saveSale}){
  const dialog=document.createElement('dialog');
  dialog.id='staffAnalysisDialog';dialog.setAttribute('aria-labelledby','staffAnalysisTitle');
  dialog.style.cssText='width:min(1080px,96vw);max-height:90vh;overflow:auto;border:1px solid #ebdfe4;border-radius:16px;padding:18px;background:white;color:#302831';
  dialog.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between;gap:10px"><h2 id="staffAnalysisTitle">価格・販売・改善優先度</h2><button type="button" class="iconbtn" data-close>閉じる</button></div><p class="hint">Amazon取得済みレポートを利用。分析・表示のみでAmazonへの変更は行いません。</p><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><label>店舗 <select data-store><option value="all">3店舗</option>'+STORES.map(x=>'<option value="'+x+'">'+labels[x]+'</option>').join('')+'</select></label><label>集計期間 <select data-period></select></label><button type="button" class="iconbtn" data-reload>更新</button><input type="search" data-search placeholder="商品名・ASIN・SKU" aria-label="商品検索"><label>担当者 <select data-assignee><option value="all">全員</option><option value="unassigned">未割当</option><option>さち</option><option>今</option><option>山田</option><option>坂井</option></select></label><label>表示 <select data-filter><option value="all">全商品</option><option value="target">改善候補</option><option value="A">ABC A</option><option value="B">ABC B</option><option value="C">ABC C</option></select></label></div><p role="status" class="hint" data-status></p><div data-progress></div><div data-result></div>';
  document.body.append(dialog);
  const $=q=>dialog.querySelector(q),store=$('[data-store]'),period=$('[data-period]'),status=$('[data-status]'),result=$('[data-result]'),search=$('[data-search]'),filter=$('[data-filter]'),assignee=$('[data-assignee]');
  let epoch=0,user=null,meta=[],monthly=[],monthlyError=false,reports=new Map(),current=[],visible=50,busy=false;
  function valid(e,u){return e===epoch&&u===identity()&&dialog.open}
  const selected=()=>store.value==='all'?STORES:[store.value];
  function reset(){epoch++;user=null;meta=[];monthly=[];monthlyError=false;$('[data-progress]').replaceChildren();reports.clear();current=[];busy=false;result.replaceChildren();status.textContent='';period.replaceChildren();search.value='';filter.value='all';assignee.value='all';if(dialog.open)dialog.close()}
  dialog.addEventListener('close',()=>{if(dialog.open)return;epoch++;busy=false;status.textContent='';current=[];result.replaceChildren()});
  $('[data-close]').onclick=()=>dialog.close();
  const key=(a,f,t)=>[a,f,t].join('|');
  async function load(a,w,e,u,parentMode=false){
    const k=(parentMode?'parent|':'legacy|')+key(a,w.from,w.to), existing=reports.get(k);
    const m=(parentMode?monthly:meta).find(r=>r.account_code===a&&r.data_from===w.from&&r.data_to===w.to);
    if(!m)throw Error('取得待ち');
    if(existing?.success_at===m.success_at&&(!parentMode||existing.saleSetting===m.sale_month))return existing;
    const q=new URLSearchParams({select:'account_code,data_from,data_to,status,success_at,payload'+(parentMode?',sale_month':''),account_code:'eq.'+a,data_from:'eq.'+w.from,data_to:'eq.'+w.to,status:'eq.ready',limit:'1'});
    const data=await authorized((parentMode?monthlyEndpoint:endpoint)+'?'+q);
    if(!valid(e,u))throw Error('stale');
    const r=data?.[0];if(!r||r.account_code!==a||r.data_from!==w.from||r.data_to!==w.to)throw Error('期間不一致');
    const n=parentMode?normalizeParentReport(r):normalizeReport(r);const v={...n,success_at:r.success_at,from:w.from,to:w.to,sale:parentMode&&r.sale_month===true,saleSetting:parentMode?r.sale_month:null};reports.set(k,v);return v;
  }
  function scopeOptions(){
    const w=windowsFor(meta,selected(),today()),old=period.value;
    period.replaceChildren();
    for(const k of windowsFor(monthly,selected(),today()).exact)period.add(new Option(k+'（親子ASIN・確定月）','parent:'+k));
    if(w.rolling)period.add(new Option('直近30日（'+dayShift(w.rolling,-29)+'〜'+w.rolling+'）','rolling:'+w.rolling));
    for(const k of w.exact)period.add(new Option(k+'（旧ASIN単位・参考）','month:'+k));
    if([...period.options].some(o=>o.value===old))period.value=old;
    const keys=sixMonthKeys(today()),scope=selected(),count=scope.reduce((n,a)=>n+keys.filter(k=>monthly.some(r=>r.account_code===a&&r.data_from===monthBounds(k).from&&r.status==='ready'&&r.success_at)).length,0);
    const st=(a,k)=>{const w=monthBounds(k),r=monthly.find(x=>x.account_code===a&&x.data_from===w.from&&x.data_to===w.to);return w.to>dayShift(today(),-2)?'確定待ち':r?.status==='ready'&&r.success_at?'取得済':r?.status==='error'?'要確認 '+(r.error_code||''):r?'取得中':'未取得'};
    $('[data-progress]').innerHTML='<details><summary>親子ASIN・6か月取得状況 '+count+'/'+(scope.length*6)+'（'+(monthlyError?'取得状況確認失敗':'自動同期')+'）</summary><div style="overflow:auto"><table><thead><tr><th>店舗</th>'+keys.map(k=>'<th>'+esc(k)+'</th>').join('')+'</tr></thead><tbody>'+scope.map(a=>'<tr><th>'+esc(labels[a])+'</th>'+keys.map(k=>'<td style="white-space:nowrap;padding:5px">'+esc(st(a,k))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></details>';
  }
  async function refresh(){
    const e=++epoch,u=identity();if(!u)return;
    busy=true;result.replaceChildren();current=[];status.textContent='3店舗の取得済みレポートを確認中…';
    try{
      const q=new URLSearchParams({select:'account_code,data_from,data_to,status,success_at',status:'eq.ready',data_to:'gte.'+dayShift(today(),-220),order:'data_to.desc,account_code.asc,data_from.desc',limit:'1000'});
      const mq=new URLSearchParams({select:'account_code,data_from,data_to,status,success_at,error_code,sale_month',data_from:'gte.'+monthBounds(sixMonthKeys(today()).at(-1)).from,order:'data_from.desc,account_code.asc',limit:'100'});
      const [d,m]=await Promise.all([authorized(endpoint+'?'+q),authorized(monthlyEndpoint+'?'+mq).catch(()=>null)]);
      if(!valid(e,u))return;
      if(!Array.isArray(d)||d.length>=1000)throw Error('取得範囲を確認できません');
      meta=d;monthly=Array.isArray(m)?m:[];monthlyError=!Array.isArray(m);scopeOptions();await selectPeriod();
    }catch{if(valid(e,u))status.textContent='レポートを取得できませんでした。更新して再試行してください。'}finally{if(valid(e,u))busy=false}
  }
  async function selectPeriod(){
    const e=++epoch,u=identity(),scope=selected(),value=period.value;current=[];result.replaceChildren();
    if(!u||!value){status.textContent='選択した店舗で共通する確定済みレポートがありません。';return}
    busy=true;status.textContent='集計データを読み込み中…';
    try{
      const [mode,date]=value.split(':'),parentMode=mode==='parent',source=parentMode?monthly:meta;let windows=[];
      if(mode==='rolling'){windows=[{key:date.slice(0,7),from:dayShift(date,-29),to:date},{key:previousMonth(date.slice(0,7)),from:dayShift(date,-59),to:dayShift(date,-30)}]}
      else{let m=date;for(let i=0;i<6;i++,m=previousMonth(m)){const w=monthBounds(m);if(!scope.every(a=>source.some(r=>r.status==='ready'&&r.success_at&&r.account_code===a&&r.data_from===w.from&&r.data_to===w.to)))break;windows.push({key:m,...w})}}
      const output=[];
      // Sequential per-store requests keep peak traffic low; metadata cached and unchanged payloads reused.
      for(const a of scope){
        const input={};for(const w of windows){input[w.key]=await load(a,w,e,u,parentMode);if(!valid(e,u))return}
        const d=scoreReport(input,windows[0].key),now=input[windows[0].key],items=catalog().filter(p=>p.store===a),titles=new Map(items.map(p=>[p.asin,p.catalog?.title||p.sku]));
        output.push({a,d,now,windows,titles,items,parentMode});
      }
      if(!valid(e,u))return;current=output;visible=50;render();
    }catch{if(valid(e,u)){current=[];result.replaceChildren();status.textContent='一部の期間・店舗の取得を確認できませんでした。誤集計を防ぐため表示を保留しています。'}}finally{if(valid(e,u))busy=false}
  }
  function render(){
    if(!dialog.open||!current.length)return;
    const q=search.value.trim().toLowerCase(),f=filter.value,taskScope=assignee.value,taskRows=tasks();
    const all=current.flatMap(g=>g.d.l.map(r=>({g,r,sku:g.now.skus.get(r.p),title:g.titles.get(r.p)||g.titles.get(g.now.children?.get(r.p)?.[0]?.asin)||g.now.skus.get(r.p)||r.p,children:linkedChildren(g.now,r.p,g.items||[])})));
    const target=r=>['最優先改善','重点改善','改善検討','部分改善'].includes(r.kbn);
    const assigned=x=>taskRows.filter(t=>t.account_code===x.g.a&&x.children.some(c=>c.asin===t.asin&&c.sku===t.sku));
    const filtered=all.filter(x=>(taskScope==='all'||(taskScope==='unassigned'?!assigned(x).length:assigned(x).some(t=>t.assignee===taskScope)))&&(!q||[x.title,x.sku,x.r.p,...x.children.flatMap(c=>[c.asin,c.sku,c.title])].some(v=>String(v||'').toLowerCase().includes(q)))&&(f==='all'||(f==='target'?target(x.r):x.r.abc===f))).sort((a,b)=>b.r.score-a.r.score||b.r.r-a.r.r);
    status.textContent=current.length+'店舗 ／ '+all.length+'商品 ／ '+current[0].windows[0].from+'〜'+current[0].windows[0].to+' ／ '+current[0].windows.length+'期間。更新 '+new Date(Math.min(...current.map(g=>Date.parse(g.now.success_at)))).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'});
    const skipped=current.reduce((n,g)=>n+g.now.rejected.length,0),multi=current.reduce((n,g)=>n+(g.now.multiParent?.size||0),0);
    result.innerHTML='<p class="hint">スタッフの配点を使用した参考スコア（店舗ごとに計算）。'+(current[0].parentMode?'Amazonの正式な親子ASIN別レポートで集計。':'旧・ASIN単位の参考集計。親子弱点は未評価。')+'売上÷販売数は平均単価です。実績不足（6期間未満）・大型セール月未設定の場合は判定に注意してください。'+(multi?' 月内に複数の親ASINで報告された子ASIN '+multi+'件はAmazon報告の親別実績を保持。現在の在庫・広告・原価は二重計上防止のため該当子ASINの商品分析で確認。':'')+(skipped?' 不明・重複・競合データ '+skipped+'行は除外。':'')+'</p>'+(saveSale&&current.length===1&&current[0].parentMode?'<div><label>大型セール月 <select data-sale><option value="unknown">未設定</option><option value="yes">該当</option><option value="no">該当なし</option></select></label> <button class="iconbtn" data-save-sale>保存</button> <span class="hint" data-sale-status></span></div>':'')+'<div class="br-kpis"><div class="br-kpi"><small>最優先・重点改善候補</small><strong>'+num(all.filter(x=>['最優先改善','重点改善'].includes(x.r.kbn)).length)+'</strong></div><div class="br-kpi"><small>改善候補</small><strong>'+num(all.filter(x=>target(x.r)).length)+'</strong></div><div class="br-kpi"><small>対象商品の売上</small><strong>'+yen(all.reduce((n,x)=>n+x.r.r,0))+'</strong></div></div><div style="overflow:auto"><table style="border-collapse:collapse;width:100%;font-size:13px;text-align:right"><thead><tr>'+['店舗・商品','参考点','優先度','ABC','売上','販売数','セッション','購入率目安','平均単価','詳細'].map(t=>'<th style="padding:8px;white-space:nowrap;border-bottom:1px solid #ddd">'+t+'</th>').join('')+'</tr></thead><tbody>'+filtered.slice(0,visible).map((x,i)=>{const r=x.r;return '<tr>'+[esc(labels[x.g.a])+'<br><strong>'+esc(x.title)+'</strong><br>'+esc(r.p)+' / '+esc(x.sku||x.children.length+'子ASIN')+(assigned(x).length?'<br>'+esc([...new Set(assigned(x).map(t=>t.assignee+' '+({open:'未着手',doing:'対応中',done:'完了'}[t.status]||'')))].join(' / ')):'') ,num(r.score),esc(r.kbn),esc(r.abc),yen(r.r),num(r.q),num(r.s),pct(r.cvr),yen(r.price),'<button class="iconbtn" data-detail="'+i+'">詳細</button>'].map((v,j)=>'<td style="padding:8px;border-bottom:1px solid #eee;'+(j===0?'text-align:left;min-width:175px':'white-space:nowrap')+'">'+v+'</td>').join('')+'</tr>'}).join('')+'</tbody></table></div><p class="hint">'+filtered.length+'件中 '+Math.min(visible,filtered.length)+'件</p>'+(filtered.length>visible?'<button class="iconbtn" data-more>さらに表示</button>':'')+'<section data-detail-body></section>';
    const saleSelect=result.querySelector('[data-sale]');if(saleSelect){const g=current[0];saleSelect.value=g.now.saleSetting===true?'yes':g.now.saleSetting===false?'no':'unknown';result.querySelector('[data-save-sale]').onclick=async()=>{const e=epoch,u=identity(),btn=result.querySelector('[data-save-sale]'),msg=result.querySelector('[data-sale-status]');btn.disabled=true;msg.textContent='保存中…';try{const value=saleSelect.value==='unknown'?null:saleSelect.value==='yes';await saveSale(g.a,g.now.from,g.now.to,value);if(valid(e,u))await refresh()}catch{if(valid(e,u))msg.textContent='保存を確認できません。'}finally{btn.disabled=false}}}
    result.querySelector('[data-more]')?.addEventListener('click',()=>{visible+=50;render()});
    for(const b of result.querySelectorAll('[data-detail]'))b.onclick=()=>{const x=filtered[Number(b.dataset.detail)],r=x.r,body=result.querySelector('[data-detail-body]');body.innerHTML='<h3>'+esc(x.title)+' の分析</h3><p>'+esc(r.state)+' ／ '+esc(r.judge)+'</p><p>購入率目安 '+pct(r.cvr)+' ／ 店舗基準 '+pct(r.base)+' ／ 改善予測売上 '+yen(r.fc)+'（試算）</p><ul>'+Object.entries(r.parts).map(([k,v])=>'<li>'+esc(k)+' '+(k==='子ASINの弱点'&&!x.g.parentMode?'未評価':v.toFixed(1)+'点')+'</li>').join('')+'</ul><div style="overflow:auto"><table><thead><tr><th>期間</th><th>ABC</th><th>売上</th><th>販売数</th><th>平均単価</th><th>購入率目安</th></tr></thead><tbody>'+x.g.windows.map(w=>{const h=r.hist[r.win.indexOf(w.key)];return '<tr><td>'+esc(w.from+'〜'+w.to)+'</td><td>'+esc(h?.abc||'—')+'</td><td>'+yen(h?.r)+'</td><td>'+num(h?.q)+'</td><td>'+yen(h?.q?h.r/h.q:NaN)+'</td><td>'+pct(h?.cvr)+'</td></tr>'}).join('')+'</tbody></table></div><p class="hint">購入率が低いときは商品画像・価格・説明を、アクセス減少時は広告・検索キーワード・在庫を確認してください。原因は断定しません。</p><section data-linked></section><button class="iconbtn" data-existing>既存の売上分析で詳細確認</button> '+(readOrders?'<button class="iconbtn" data-orders>直近7日間の日別価格・販売</button><div data-order-body></div>':'');const children=x.children,linked=body.querySelector('[data-linked]');linked.innerHTML='<h4>子ASIN・既存データ連携</h4><p class="hint">月次売上と現在の在庫・直近7日広告／推定利益は別期間。原価は原価アプリ承認済みのみ表示。未取得は —、複数SKUは確認待ち。</p><div style="overflow:auto"><table><thead><tr><th>子ASIN／SKU</th><th>月次売上</th><th>個数</th><th>返金数</th><th>販売可能在庫</th><th>広告費・ACoS</th><th>推定利益（直近）</th><th>承認済原価/個</th></tr></thead><tbody>'+children.map((c,i)=>'<tr><td><strong>'+esc(c.title)+'</strong><br>'+esc(c.asin)+' / '+esc(c.sku||'SKU未確定')+(c.ambiguous?'（複数SKU）':'')+(c.crossParent?'（月内複数親・現在値は商品分析へ）':'')+(c.sku?'<br><button class="iconbtn" data-child="'+i+'">商品分析</button> '+(openTask?'<button class="iconbtn" data-task="'+i+'">担当・進捗</button>':''):'')+'</td><td>'+yen(c.sales)+'</td><td>'+num(c.units)+'</td><td>'+num(c.refunds)+'</td><td>'+num(c.available)+'</td><td>'+yen(c.adCost)+' / '+(Number.isFinite(c.acos)?c.acos.toFixed(1)+'%':'—')+'<br><small>'+esc(c.period||'期間未取得')+'</small></td><td>'+yen(c.profit)+'</td><td>'+yen(c.cost)+'<br><small>'+esc(c.costDate||'未確定')+'</small></td></tr>').join('')+'</tbody></table></div>';
    for(const b of linked.querySelectorAll('[data-child]'))b.onclick=()=>{const c=children[Number(b.dataset.child)];dialog.close();openExisting?.(x.g.a,c.sku)};
    for(const b of linked.querySelectorAll('[data-task]'))b.onclick=()=>{const c=children[Number(b.dataset.task)];dialog.close();openTask?.(x.g.a,c.sku,c.asin)};
    const primary=children.length===1?children[0]:null;
    const openBtn=body.querySelector('[data-existing]');openBtn.hidden=!primary?.sku;openBtn.onclick=()=>{dialog.close();openExisting?.(x.g.a,primary?.sku)};
    let dailyChild=primary;if(readOrders&&!primary?.sku){const choices=children.filter(c=>c.sku);const select=document.createElement('select');select.setAttribute('aria-label','日別価格の子ASIN');for(const c of choices)select.add(new Option(c.asin+' / '+c.sku,c.asin));dailyChild=choices[0];select.onchange=()=>{dailyChild=choices.find(c=>c.asin===select.value);body.querySelector('[data-order-body]').replaceChildren()};if(choices.length)body.querySelector('[data-orders]').before(select);else body.querySelector('[data-orders]').hidden=true;}if(readOrders)body.querySelector('[data-orders]').onclick=async()=>{const e=epoch,u=identity(),chosenChild=dailyChild,box=body.querySelector('[data-order-body]'),btn=body.querySelector('[data-orders]');btn.disabled=true;box.textContent="注文履歴を取得中…";try{const a=await readOrders(x.g.a);if(!valid(e,u)||!box.isConnected||dailyChild!==chosenChild)return;if(!Array.isArray(a?.items))throw Error("missing orders");const o=summarizeOrders(a.items,chosenChild?.asin,chosenChild?.sku),peak=Math.max(1,...o.days.map(d=>d.units));box.innerHTML='<p class="hint">直近7日の取得済み注文明細。保留・未出荷を含み、キャンセル・価格不明等 '+o.excluded+'明細を除外。保留・未出荷等 '+o.pending+'明細。確定売上ではありません。'+(a.partial||a.error||!a.statusKnown||!a.successAt?' 一部未取得・状態未確定。':'')+' 取得時刻 '+esc(a.successAt?new Date(a.successAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):'不明')+'</p>'+ (o.days.length?'<div style="overflow:auto"><table><thead><tr><th>日付（JST）</th><th>販売個数</th><th>価格別個数</th><th>注文金額</th></tr></thead><tbody>'+o.days.map(d=>'<tr><td>'+esc(d.date)+'</td><td>'+num(d.units)+'<div style="height:6px;background:#a9456d;width:'+Math.round(100*d.units/peak)+'%"></div></td><td>'+[...d.prices].sort((a,b)=>b[0]-a[0]).map(([p,n])=>yen(p)+' × '+num(n)).join(' / ')+'</td><td>'+yen(d.sales)+'</td></tr>').join('')+'</tbody></table></div><p class="hint">明細のない日は未取得または販売なしのため、ゼロとは断定しません。</p>':'<p>該当する価格付き注文明細はありません。</p>')}catch{if(valid(e,u)&&box.isConnected)box.textContent="注文履歴を取得できませんでした。"}finally{btn.disabled=false}};body.scrollIntoView({block:'nearest'})};
  }
  store.onchange=()=>{if(meta.length){scopeOptions();void selectPeriod()}else void refresh()};
  period.onchange=()=>void selectPeriod();search.oninput=()=>{visible=50;render()};filter.onchange=assignee.onchange=()=>{visible=50;render()};$('[data-reload]').onclick=()=>{if(!busy)void refresh()};
  return {open(scope='all'){const u=identity();if(!u)return;if(user!==u){reset();user=u}store.value=STORES.includes(scope)?scope:'all';if(!dialog.open)dialog.showModal();void refresh()},reset};
}
