import {STORES,monthBounds,previousMonth,dayShift,windowsFor,normalizeReport,scoreReport,summarizeOrders} from './model.mjs';
const labels={HAPPYSUGAR:'HAPPYSUGAR',AKAAKA:'Akaaka',SUNNYGLOW:'SunnyGlow'};
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const yen=n=>Number.isFinite(n)?'¥'+Math.round(n).toLocaleString('ja-JP'):'—';
const num=n=>Number.isFinite(n)?n.toLocaleString('ja-JP'):'—';
const pct=n=>Number.isFinite(n)?(100*n).toFixed(2)+'%':'—';
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
const endpoint='/rest/v1/hs_sales_business_review_cache';
export function mount({authorized,identity,catalog=()=>[],openExisting,readOrders}){
  const dialog=document.createElement('dialog');
  dialog.id='staffAnalysisDialog';dialog.setAttribute('aria-labelledby','staffAnalysisTitle');
  dialog.style.cssText='width:min(1080px,96vw);max-height:90vh;overflow:auto;border:1px solid #ebdfe4;border-radius:16px;padding:18px;background:white;color:#302831';
  dialog.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between;gap:10px"><h2 id="staffAnalysisTitle">価格・販売・改善優先度</h2><button type="button" class="iconbtn" data-close>閉じる</button></div><p class="hint">Amazon取得済みレポートを利用。分析・表示のみでAmazonへの変更は行いません。</p><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><label>店舗 <select data-store><option value="all">3店舗</option>'+STORES.map(x=>'<option value="'+x+'">'+labels[x]+'</option>').join('')+'</select></label><label>集計期間 <select data-period></select></label><button type="button" class="iconbtn" data-reload>更新</button><input type="search" data-search placeholder="商品名・ASIN・SKU" aria-label="商品検索"><label>表示 <select data-filter><option value="all">全商品</option><option value="target">改善候補</option><option value="A">ABC A</option><option value="B">ABC B</option><option value="C">ABC C</option></select></label></div><p role="status" class="hint" data-status></p><div data-result></div>';
  document.body.append(dialog);
  const $=q=>dialog.querySelector(q),store=$('[data-store]'),period=$('[data-period]'),status=$('[data-status]'),result=$('[data-result]'),search=$('[data-search]'),filter=$('[data-filter]');
  let epoch=0,user=null,meta=[],reports=new Map(),current=[],visible=50,busy=false;
  function valid(e,u){return e===epoch&&u===identity()&&dialog.open}
  const selected=()=>store.value==='all'?STORES:[store.value];
  function reset(){epoch++;user=null;meta=[];reports.clear();current=[];busy=false;result.replaceChildren();status.textContent='';period.replaceChildren();search.value='';filter.value='all';if(dialog.open)dialog.close()}
  dialog.addEventListener('close',()=>{if(dialog.open)return;epoch++;busy=false;status.textContent='';current=[];result.replaceChildren()});
  $('[data-close]').onclick=()=>dialog.close();
  const key=(a,f,t)=>[a,f,t].join('|');
  async function load(a,w,e,u){
    const k=key(a,w.from,w.to), existing=reports.get(k);
    const m=meta.find(r=>r.account_code===a&&r.data_from===w.from&&r.data_to===w.to);
    if(!m)throw Error('取得待ち');
    if(existing?.success_at===m.success_at)return existing;
    const q=new URLSearchParams({select:'account_code,data_from,data_to,status,success_at,payload',account_code:'eq.'+a,data_from:'eq.'+w.from,data_to:'eq.'+w.to,status:'eq.ready',limit:'1'});
    const data=await authorized(endpoint+'?'+q);
    if(!valid(e,u))throw Error('stale');
    const r=data?.[0];if(!r||r.account_code!==a||r.data_from!==w.from||r.data_to!==w.to)throw Error('期間不一致');
    const n=normalizeReport(r);const v={...n,success_at:r.success_at,from:w.from,to:w.to};reports.set(k,v);return v;
  }
  function scopeOptions(){
    const w=windowsFor(meta,selected(),today()),old=period.value;
    period.replaceChildren();
    if(w.rolling)period.add(new Option('直近30日（'+dayShift(w.rolling,-29)+'〜'+w.rolling+'）','rolling:'+w.rolling));
    for(const k of w.exact)period.add(new Option(k+'（暦月）','month:'+k));
    if([...period.options].some(o=>o.value===old))period.value=old;
  }
  async function refresh(){
    const e=++epoch,u=identity();if(!u)return;
    busy=true;result.replaceChildren();current=[];status.textContent='3店舗の取得済みレポートを確認中…';
    try{
      const q=new URLSearchParams({select:'account_code,data_from,data_to,status,success_at',status:'eq.ready',data_to:'gte.'+dayShift(today(),-220),order:'data_to.desc,account_code.asc,data_from.desc',limit:'1000'});
      const d=await authorized(endpoint+'?'+q);
      if(!valid(e,u))return;
      if(!Array.isArray(d)||d.length>=1000)throw Error('取得範囲を確認できません');
      meta=d;scopeOptions();await selectPeriod();
    }catch{if(valid(e,u))status.textContent='レポートを取得できませんでした。更新して再試行してください。'}finally{if(valid(e,u))busy=false}
  }
  async function selectPeriod(){
    const e=++epoch,u=identity(),scope=selected(),value=period.value;current=[];result.replaceChildren();
    if(!u||!value){status.textContent='選択した店舗で共通する確定済みレポートがありません。';return}
    busy=true;status.textContent='集計データを読み込み中…';
    try{
      const [mode,date]=value.split(':');let windows=[];
      if(mode==='rolling'){windows=[{key:date.slice(0,7),from:dayShift(date,-29),to:date},{key:previousMonth(date.slice(0,7)),from:dayShift(date,-59),to:dayShift(date,-30)}]}
      else{let m=date;for(let i=0;i<6;i++,m=previousMonth(m)){const w=monthBounds(m);if(!scope.every(a=>meta.some(r=>r.account_code===a&&r.data_from===w.from&&r.data_to===w.to)))break;windows.push({key:m,...w})}}
      const output=[];
      // Sequential per-store requests keep peak traffic low; metadata cached and unchanged payloads reused.
      for(const a of scope){
        const input={};for(const w of windows){input[w.key]=await load(a,w,e,u);if(!valid(e,u))return}
        const d=scoreReport(input,windows[0].key),now=input[windows[0].key],titles=new Map(catalog().filter(p=>p.store===a).map(p=>[p.asin,p.catalog?.title||p.sku]));
        output.push({a,d,now,windows,titles});
      }
      if(!valid(e,u))return;current=output;visible=50;render();
    }catch{if(valid(e,u)){current=[];result.replaceChildren();status.textContent='一部の期間・店舗の取得を確認できませんでした。誤集計を防ぐため表示を保留しています。'}}finally{if(valid(e,u))busy=false}
  }
  function render(){
    if(!dialog.open||!current.length)return;
    const q=search.value.trim().toLowerCase(),f=filter.value;
    const all=current.flatMap(g=>g.d.l.map(r=>({g,r,sku:g.now.skus.get(r.p),title:g.titles.get(r.p)||g.now.skus.get(r.p)||r.p})));
    const target=r=>['最優先改善','重点改善','改善検討','部分改善'].includes(r.kbn);
    const filtered=all.filter(x=>(!q||[x.title,x.sku,x.r.p].some(v=>String(v||'').toLowerCase().includes(q)))&&(f==='all'||(f==='target'?target(x.r):x.r.abc===f))).sort((a,b)=>b.r.score-a.r.score||b.r.r-a.r.r);
    status.textContent=current.length+'店舗 ／ '+all.length+'商品 ／ '+current[0].windows[0].from+'〜'+current[0].windows[0].to+' ／ '+current[0].windows.length+'期間。更新 '+new Date(Math.min(...current.map(g=>Date.parse(g.now.success_at)))).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'});
    const skipped=current.reduce((n,g)=>n+g.now.rejected.length,0);
    result.innerHTML='<p class="hint">スタッフの配点を使用した参考スコア（店舗ごとに計算）。親ASIN・返金は月次キャッシュに未収録：現在はASIN単位、子ASIN弱点は未評価。売上÷販売数は平均単価です。実績不足（6期間未満）・大型セール月未設定の場合は判定に注意してください。'+(skipped?' 不明・重複・競合データ '+skipped+'行は除外。':'')+'</p><div class="br-kpis"><div class="br-kpi"><small>最優先・重点改善候補</small><strong>'+num(all.filter(x=>['最優先改善','重点改善'].includes(x.r.kbn)).length)+'</strong></div><div class="br-kpi"><small>改善候補</small><strong>'+num(all.filter(x=>target(x.r)).length)+'</strong></div><div class="br-kpi"><small>対象商品の売上</small><strong>'+yen(all.reduce((n,x)=>n+x.r.r,0))+'</strong></div></div><div style="overflow:auto"><table style="border-collapse:collapse;width:100%;font-size:13px;text-align:right"><thead><tr>'+['店舗・商品','参考点','優先度','ABC','売上','販売数','セッション','購入率目安','平均単価','詳細'].map(t=>'<th style="padding:8px;white-space:nowrap;border-bottom:1px solid #ddd">'+t+'</th>').join('')+'</tr></thead><tbody>'+filtered.slice(0,visible).map((x,i)=>{const r=x.r;return '<tr>'+[esc(labels[x.g.a])+'<br><strong>'+esc(x.title)+'</strong><br>'+esc(r.p)+' / '+esc(x.sku),num(r.score),esc(r.kbn),esc(r.abc),yen(r.r),num(r.q),num(r.s),pct(r.cvr),yen(r.price),'<button class="iconbtn" data-detail="'+i+'">詳細</button>'].map((v,j)=>'<td style="padding:8px;border-bottom:1px solid #eee;'+(j===0?'text-align:left;min-width:175px':'white-space:nowrap')+'">'+v+'</td>').join('')+'</tr>'}).join('')+'</tbody></table></div><p class="hint">'+filtered.length+'件中 '+Math.min(visible,filtered.length)+'件</p>'+(filtered.length>visible?'<button class="iconbtn" data-more>さらに表示</button>':'')+'<section data-detail-body></section>';
    result.querySelector('[data-more]')?.addEventListener('click',()=>{visible+=50;render()});
    for(const b of result.querySelectorAll('[data-detail]'))b.onclick=()=>{const x=filtered[Number(b.dataset.detail)],r=x.r,body=result.querySelector('[data-detail-body]');body.innerHTML='<h3>'+esc(x.title)+' の分析</h3><p>'+esc(r.state)+' ／ '+esc(r.judge)+'</p><p>購入率目安 '+pct(r.cvr)+' ／ 店舗基準 '+pct(r.base)+' ／ 改善予測売上 '+yen(r.fc)+'（試算）</p><ul>'+Object.entries(r.parts).map(([k,v])=>'<li>'+esc(k)+' '+(k==='子ASINの弱点'?'未評価':v.toFixed(1)+'点')+'</li>').join('')+'</ul><div style="overflow:auto"><table><thead><tr><th>期間</th><th>ABC</th><th>売上</th><th>販売数</th><th>平均単価</th><th>購入率目安</th></tr></thead><tbody>'+x.g.windows.map(w=>{const h=r.hist[r.win.indexOf(w.key)];return '<tr><td>'+esc(w.from+'〜'+w.to)+'</td><td>'+esc(h?.abc||'—')+'</td><td>'+yen(h?.r)+'</td><td>'+num(h?.q)+'</td><td>'+yen(h?.q?h.r/h.q:NaN)+'</td><td>'+pct(h?.cvr)+'</td></tr>'}).join('')+'</tbody></table></div><p class="hint">購入率が低いときは商品画像・価格・説明を、アクセス減少時は広告・検索キーワード・在庫を確認してください。原因は断定しません。</p><button class="iconbtn" data-existing>既存の売上分析で詳細確認</button> '+(readOrders?'<button class="iconbtn" data-orders>直近7日間の日別価格・販売</button><div data-order-body></div>':'');body.querySelector('[data-existing]').onclick=()=>{dialog.close();openExisting?.(x.g.a,x.sku)};if(readOrders)body.querySelector('[data-orders]').onclick=async()=>{const e=epoch,u=identity(),box=body.querySelector('[data-order-body]'),btn=body.querySelector('[data-orders]');btn.disabled=true;box.textContent="注文履歴を取得中…";try{const a=await readOrders(x.g.a);if(!valid(e,u)||!box.isConnected)return;if(!Array.isArray(a?.items))throw Error("missing orders");const o=summarizeOrders(a.items,r.p,x.sku),peak=Math.max(1,...o.days.map(d=>d.units));box.innerHTML='<p class="hint">直近7日の取得済み注文明細。保留・未出荷を含み、キャンセル・価格不明等 '+o.excluded+'明細を除外。保留・未出荷等 '+o.pending+'明細。確定売上ではありません。'+(a.partial||a.error||!a.statusKnown||!a.successAt?' 一部未取得・状態未確定。':'')+' 取得時刻 '+esc(a.successAt?new Date(a.successAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):'不明')+'</p>'+ (o.days.length?'<div style="overflow:auto"><table><thead><tr><th>日付（JST）</th><th>販売個数</th><th>価格別個数</th><th>注文金額</th></tr></thead><tbody>'+o.days.map(d=>'<tr><td>'+esc(d.date)+'</td><td>'+num(d.units)+'<div style="height:6px;background:#a9456d;width:'+Math.round(100*d.units/peak)+'%"></div></td><td>'+[...d.prices].sort((a,b)=>b[0]-a[0]).map(([p,n])=>yen(p)+' × '+num(n)).join(' / ')+'</td><td>'+yen(d.sales)+'</td></tr>').join('')+'</tbody></table></div><p class="hint">明細のない日は未取得または販売なしのため、ゼロとは断定しません。</p>':'<p>該当する価格付き注文明細はありません。</p>')}catch{if(valid(e,u)&&box.isConnected)box.textContent="注文履歴を取得できませんでした。"}finally{btn.disabled=false}};body.scrollIntoView({block:'nearest'})};
  }
  store.onchange=()=>{if(meta.length){scopeOptions();void selectPeriod()}else void refresh()};
  period.onchange=()=>void selectPeriod();search.oninput=()=>{visible=50;render()};filter.onchange=()=>{visible=50;render()};$('[data-reload]').onclick=()=>{if(!busy)void refresh()};
  return {open(scope='all'){const u=identity();if(!u)return;if(user!==u){reset();user=u}store.value=STORES.includes(scope)?scope:'all';if(!dialog.open)dialog.showModal();void refresh()},reset};
}
