import {checkRelease} from './app-update.mjs?v=20261229-r5';
import {portalButton,renderNative} from './native-ui.mjs?v=20261229-portal1';
import {composeRevision,renderRequests,invokeRevision} from './revision-ui.mjs?v=20261229-editmaster';
import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
const db=createClient('https://osldblrpjmcpmxmucqwo.supabase.co','sb_publishable_1UN1XO7BwV7hjCBqGldGLA_JE7VC4Sb');
const $=id=>document.getElementById(id);
const el=(tag,value,cls)=>{const node=document.createElement(tag);if(value!=null)node.textContent=String(value);if(cls)node.className=cls;return node};
const money=v=>new Intl.NumberFormat('ja-JP',{style:'currency',currency:'JPY'}).format(v);
let tab='review',batch='',batchTitle='',batchOrigin='working',page=0,busy=false,authId='',generation=0,ownStore='',allStores=false;
$('month').value=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());
const link=(name,url)=>{try{const u=new URL(url,location.href);if(u.protocol!=='https:'&&u.origin!==location.origin)return el('span',name);const a=el('a',name);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a}catch{return el('span',name)}};
const pair=(p,label,val)=>{if(!val)return;p.append(el('dt',label),el('dd',val))};
function choices(select,list){const old=select.value;select.replaceChildren(new Option('すべて',''),...list.map(v=>new Option(v,v)));if([...select.options].some(o=>o.value===old))select.value=old}
function table(parent,headers,body){const container=el('div',null,'table-scroll'),t=el('table'),r=el('tr'),thead=el('thead'),tbody=el('tbody');headers.forEach(h=>r.append(el('th',h)));thead.append(r);t.append(thead);for(const row of body){const tr=el('tr');row.forEach(v=>tr.append(el('td',v)));tbody.append(tr)}t.append(tbody);container.append(t);parent.append(container)}
const labels={today:'今日対応する案件',unassigned:'未配布（画像制作）',editUnassigned:'編集依頼待ち',review:'納品確認',revision:'修正対応',send:'確認済み・送信確認',working:'外注作業中',attention:'照合・担当確認',handoff:'送信済み・登録待ち',history:'完了・送信済み履歴',workers:'外注別の進捗と次の配布'};
const queueLabels={unassigned:'未配布',editUnassigned:'編集依頼待ち',review:'納品確認',revision:'修正対応',send:'送信確認',working:'作業中',attention:'要確認',handoff:'送信済み',history:'完了'};
const buttonLink=(name,url)=>{const a=link(name,url);a.className='action-link';return a};
const roomLink=(p)=>p?.room&&/^\d+$/.test(p.room)?'https://www.chatwork.com/#!rid'+p.room:'';
const distribution=(r,type)=>type==='画像編集'?r.distribution?.edit:r.distribution?.image;
function workerPanel(root,r){
 const available=el('div',null,'live-fee-totals');
 for(const [label,count] of [['画像外注に配布できる案件',r.dispatchAvailable?.image],['編集外注に配布できる案件',r.dispatchAvailable?.edit]]){const c=el('div',null,'stat');c.append(el('span',label),el('strong',Number.isInteger(count)?count+'件':'確認中'));available.append(c)}root.append(available);
 const source=r.dispatchAudit?.image;
 if(source){const audit=el('details',null,'live-warning');audit.append(el('summary','画像制作マスター 未配布 '+source.masterRows+'行 ／ 配布可能 '+source.available+'案件'+(source.held.length?' ／ 要確認 '+source.held.length+'行':'')));if(source.held.length)table(audit,['マスター行','SKU','確認理由'],source.held.map(x=>[x.row,x.sku,x.reason]));root.append(audit)}
 const people=r.people.filter(p=>p.state==='稼働中');
 const ready=p=>p.loaded&&p.verified&&p.ready===true;
 const filter=el('select');filter.hidden=true;filter.append(new Option('すべて','all'));const n=people.filter(p=>ready(p)&&p.available>0).length;root.append(el('h2','配布できる外注さん '+n+'人'));const grid=el('div',null,'worker-grid');root.append(grid);
 function draw(){grid.replaceChildren();const shown=people.filter(p=>filter.value==='all'||ready(p)).sort((a,b)=>Number(ready(b))-Number(ready(a))||a.name.localeCompare(b.name,'ja'));
 for(const p of shown){const card=el('article',null,'stat batch-card');card.append(el('span',p.type),el('strong',p.name));const rows=(r.batches||[]).filter(b=>b.worker===p.name&&b.work===p.type);const state=p.retiring?'新規配布停止（過去の報酬は保持）':!p.loaded?'参照できません':!p.verified?'照合が必要':ready(p)?p.available>0?'次の配布候補':'配布できる案件なし':p.remaining===0&&p.review>0?'納品確認待ち':rows.length?'依頼中':p.remaining?'状態確認が必要':'現在の依頼なし';card.append(el('p',state,'worker-state'+(!p.loaded?' unavailable':!p.verified||p.review?' wait':'')));if(ready(p)&&p.available>0)card.classList.add('ready-card');
 if(p.loaded){if(!rows.length)card.append(el('p',p.remaining||p.review?'未完了・確認待ちあり':'残り 0件　｜　納品・修正確認 0件','worker-count'));for(const b of rows)card.append(batchLine(b));}
 const actions=el('div',null,'actions');if(ready(p)&&p.available>0&&distribution(r,p.type)){const a=buttonLink('次の案件を配布',distribution(r,p.type));a.classList.add('dispatch-action');actions.append(a)}if(roomLink(p))actions.append(buttonLink('Chatwork',roomLink(p)));if(p.loaded&&!p.retiring)actions.append(portalButton(db,p));card.append(actions);
 const d=el('details',null,'worker-card-details');d.append(el('summary','外注アプリ・その他'));const a=el('div',null,'actions');if(p.book)a.append(buttonLink('既存作業一覧','https://docs.google.com/spreadsheets/d/'+encodeURIComponent(p.book)+'/edit'));d.append(a);card.append(d);grid.append(card)}
 if(!shown.length)grid.append(el('p','該当する外注さんはいません。','empty-state'))}
 filter.onchange=draw;draw();
}

const imageMemo=new Map();
let imageBusy=false;
function safeAmazonImage(v){try{const u=new URL(v);return u.protocol==='https:'&&['m.media-amazon.com','images-na.ssl-images-amazon.com','images-fe.ssl-images-amazon.com','images.amazon.com','images.amazon.co.jp'].includes(u.hostname)?u.href:''}catch{return ''}}
function photo(j){
 const a=j.competitorUrl?link('競合画像',j.competitorUrl):el('div','画像なし');a.className='product-photo';if(a.tagName==='A')a.setAttribute('aria-label','競合商品ページを開く');const show=url=>{const src=safeAmazonImage(url);if(!src)return false;const im=el('img');im.alt='競合商品のメイン画像';im.loading='lazy';im.referrerPolicy='no-referrer';im.src=src;im.onerror=()=>a.replaceChildren(el('span','画像未取得'));a.replaceChildren(im);return true};if(!show(imageMemo.get(j.competitorAsin)||j.competitorImage))a.textContent=j.competitorUrl?'競合画像なし':'画像なし';return {node:a,show};
}
function imageFetch(j,p){const b=el('button','競合画像を取得','secondary');b.type='button';b.onclick=async()=>{if(imageBusy)return;imageBusy=true;b.disabled=true;b.textContent='画像取得中…';try{const {data,error}=await db.functions.invoke('hs-research-amazon',{body:{kind:'item',query:j.competitorAsin,store:j.store}});const row=data?.items?.find(x=>x.asin===j.competitorAsin);if(error||!row||!p.show(row.image))throw Error();imageMemo.set(j.competitorAsin,row.image);b.remove()}catch{b.textContent='画像未取得・再試行';b.disabled=false}finally{imageBusy=false}};return b}
const taskTabs=['today','review','unassigned','editUnassigned','working','revision','send','attention'];
const topTab=()=>taskTabs.includes(tab)?'review':tab;
const tabTitles={review:'納品画像の確認',today:'その他の対応',workers:'次の案件配布',requests:'修正依頼の状況',fees:'外注費',history:'完了履歴',native:'新アプリの移行準備'};
let lastCounts={};
function drawQueues(counts=lastCounts){
 lastCounts=counts;const root=$('queueNav');const wasOpen=root.querySelector('details')?.open;root.replaceChildren();if(!taskTabs.includes(tab))return;
 // Daily view has a single queue: only goods awaiting staff verification.
 if(tab==='review')return;
 const b=el('button','← 納品画像の確認に戻る','secondary');b.onclick=()=>switchTab('review');root.append(b);
}
function batchLine(b){
   const section=el('div',null,'batch-line'),dates=el('div',null,'batch-dates');dates.append(el('span','納期','batch-label'),el('strong',b.due||'未設定','batch-due'),el('span',b.submitted?'配布 '+b.submitted:'配布日未設定','batch-assigned'));section.append(dates);
   const metrics=el('div',null,'batch-metrics');for(const [caption,value,cls] of [['依頼件数',b.total,''],['残り',b.remaining,'batch-remaining'],['納品確認待ち',b.review,'']]){const m=el('div',null,cls);m.append(el('span',caption),el('strong',value+'件'));metrics.append(m)}section.append(metrics);if(b.imageBudget?.known||b.imageBudget?.unknown)section.append(el('p','画像制作費（予定） '+money(b.imageBudget.total)+(b.imageBudget.unknown?' ｜ 単価確認 '+b.imageBudget.unknown+'件':''),'batch-fee'));
   const progress=el('progress');progress.max=Math.max(1,b.total);progress.value=Math.max(0,b.total-b.remaining-b.attention);progress.setAttribute('aria-label','納品済みの進捗');section.append(progress);
   if(b.revision||b.attention||b.partialReview) section.append(el('p',[b.revision?'修正中 '+b.revision+'件':'',b.attention?'状態確認 '+b.attention+'件':'',b.partialReview?'一部納品 '+b.partialReview+'件':''].filter(Boolean).join(' ｜ '),'batch-extras'));
   const show=el('button','商品一覧を見る（'+b.total+'件）','secondary batch-open');show.onclick=()=>{if(busy)return;batchOrigin=tab;tab='working';batch=b.key;batchTitle=b.worker+' ｜ 納期 '+(b.due||'未設定');page=0;for(const x of $('tabs').querySelectorAll('button'))x.setAttribute('aria-selected',String(x.dataset.tab===topTab()));$('pageTitle').textContent='外注作業中';$('transitionNote').hidden=true;$('jobFilters').hidden=false;updateScope();drawQueues();load()};section.append(show);return section;
}
function workingPanel(root,r){
 const groups=new Map();for(const b of r.batches||[]){const key=JSON.stringify([b.worker,b.work]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(b)}
 root.append(el('h2','外注作業中　'+r.count+'件'));
 const grid=el('div',null,'batch-grid');root.append(grid);
 for(const list of groups.values()){
  const first=list[0],person=r.people.find(p=>p.name===first.worker&&p.type===first.work),card=el('article',null,'batch-card');
  const head=el('div',null,'batch-head'),name=el('div');name.append(el('h3',first.worker),el('span',first.work,'batch-type'));head.append(name);if(roomLink(person))head.append(buttonLink('Chatwork',roomLink(person)));card.append(head);
  for(const b of list){
   card.append(batchLine(b));
  }grid.append(card);
 }
 if(!groups.size)root.append(el('p','現在、作業中の案件はありません。','empty-state'));
 $('paging').hidden=true;
}
function jobsResult(r){
 const root=$('result');root.replaceChildren();choices($('worker'),[...new Set(r.people.filter(p=>!$('work').value||p.type===$('work').value).map(p=>p.name))]);if(!r.queueCounts){root.append(el('p','再読み込みしてください。'));return}
 drawQueues({...r.queueCounts,_conflicts:r.conflictCount+r.incomplete.length});
 if((tab==='attention'||tab==='today')&&(r.incomplete.length||r.conflictCount)){const warn=el('details',null,'live-warning');warn.append(el('summary','確認が必要なデータ '+(r.incomplete.length+r.conflictCount)+'件'));for(const x of r.incomplete)warn.append(el('p',x));for(const x of r.conflicts)warn.append(el('p',[x.store,x.sku,x.reason].filter(Boolean).join(' / '),'small'));root.append(warn)}
 if(tab==='workers'){workerPanel(root,r);$('paging').hidden=true;return}
 if(tab==='working'&&!batch&&Array.isArray(r.batches)){workingPanel(root,r);return}
 if(tab==='working'&&batch){const back=el('button','← 外注さん別の一覧に戻る','secondary');back.onclick=()=>{if(busy)return;if(batchOrigin==='workers'){switchTab('workers');return}batch='';batchTitle='';load()};root.append(back)}
 root.append(el('h2',(tab==='review'?'確認待ち':tab==='working'&&batch?batchTitle:tab==='today'?'今日の対応':labels[tab]||queueLabels[tab])+'　'+r.count+'件'));
 if(tab==='unassigned'&&r.imageBudget?.known)root.append(el('p','未配布の画像制作費（目安） '+money(r.imageBudget.total)+(r.imageBudget.unknown?' ｜ 単価確認 '+r.imageBudget.unknown+'件':''),'batch-fee'));
 const groups=Array.isArray(r.groups)?r.groups:r.jobs.map(j=>({items:[j],kind:'',label:''}));
 for(const g of groups){
  const multi=g.items.length>1,container=multi?el('section',null,'product-group'):root;
  if(multi){const header=el('div',null,'product-group-head');header.append(el('strong',g.kind||'同一商品'),el('span',g.label+' ・ '+g.items.length+' SKU'));if(tab!=='review'&&g.imageFee)header.append(el('span','画像制作費 '+money(g.imageFee.amount)+'（'+g.imageFee.detail+'）','group-fee'));container.append(header);root.append(container)}
  const shownApprovals=new Set();
  for(const j of g.items){
  const card=el('article',null,'job-row'),p=photo(j);card.append(p.node);const info=el('div'),title=el('h3',j.title||j.sku);info.append(title,el('div',j.store+' ｜ '+j.sku+' ｜ '+j.work,'job-meta'));if(tab!=='review'&&!multi&&g.imageFee)info.append(el('div','画像制作費 '+money(g.imageFee.amount)+'（'+g.imageFee.detail+'）','group-member-meta'));if(j.role||j.variation||j.quantity)info.append(el('div',[j.role,j.variation,j.quantity?'数量 '+j.quantity:''].filter(Boolean).join(' ｜ '),'group-member-meta'));
  const who=el('div',null,'job-person');who.append(el('span',j.worker||(['unassigned','editUnassigned'].includes(j.queue)?'担当未定':'担当要確認')),el('span',(j.queue==='history'?(j.legacyArchive|| (j.staffDecision==='handed_off'?'編集へ引継済み':j.staffDecision==='approved'||j.groupApproval||j.revisionId?'確認完了':j.catalogState==='終売済み'?'終売済み':j.catalogRegistered||j.registration==='completed'||/^B[A-Z0-9]{9}$/.test(j.asin||'')?'登録済み':j.outsourceCompletedAt?'外注完了':'完了')):(j.editMasterPending?'編集マスター同期待ち':queueLabels[j.queue])||j.status),'tag '+j.queue));info.append(who);if(j.existingDelivery)info.append(el('p','完成画像らしいファイルあり・再配布せず確認','live-warning'));if(j.queue==='editUnassigned')info.append(el('p',j.repair,'detail-text'));if(j.due)info.append(el('div','納期 '+j.due,'job-meta'));
  const quick=el('div',null,'job-links');if(j.competitorUrl)quick.append(link('競合商品',j.competitorUrl));if(j.nativeState){const b=el('button','アプリ案件を見る','secondary');b.onclick=()=>switchTab('native');quick.append(b)}info.append(quick);card.append(info);
  const person=r.people.find(p=>p.name===j.worker&&p.type===j.work&&(j.revisionId||p.book===j.sourceBook)),actions=el('div',null,'job-actions');const existing='https://docs.google.com/spreadsheets/d/'+encodeURIComponent(j.sourceBook)+'/edit';
  const add=(name,url,primary=false)=>{if(!url)return;const b=buttonLink(name,url);if(primary)b.classList.add('primary-action');actions.append(b)};
  const done=async b=>{if(!confirm(j.approvalGroup?'親・子／セット全体の納品画像を確認しましたか？\n同じ配布案件をまとめて完了にします。':'納品画像を確認しましたか？\nこの商品の確認を完了にして履歴へ移動します。'))return;b.disabled=true;b.textContent='完了処理中…';try{await invokeRevision(db,j.revisionId?{mode:'revision_close',id:j.revisionId}:{mode:'staff_complete',store:j.store,sku:j.sku,jan:j.jan,sourceWork:j.work,sourceBook:j.sourceBook,jobKey:j.jobKey});alert('確認完了しました。外注費は裏側で同期します。');await afterCompletion(j)}catch(e){alert(e.message);b.disabled=false;b.textContent='確認OK（完了）'}};
  if(tab==='review'&&j.queue!=='review'){if(j.folder)add('画像を見る',j.folder)}
  else if(['unassigned','editUnassigned'].includes(j.queue)){if(!j.groupedUnassigned&&!j.editMasterPending)add(j.queue==='editUnassigned'?'編集外注へ配布':'外注へ配布',distribution(r,j.work),true);if(j.folder)add('商品フォルダ',j.folder)}
  else if(['history','handoff'].includes(j.queue)){if(j.folder)add('画像を見る',j.folder);add('登録アプリ','../')}
  else{
   if(j.folder)add('納品画像を確認',j.folder,true);
   if((j.canResolve||j.revisionId&&j.revisionStatus==='submitted')&&(!j.approvalGroup||!shownApprovals.has(j.approvalGroup))){if(j.approvalGroup)shownApprovals.add(j.approvalGroup);const b=el('button',j.approvalGroup?'まとめて確認OK（完了）':'確認OK（完了）','approve-action');b.type='button';b.onclick=()=>done(b);actions.append(b)}
   if(!j.revisionId){
    const fix=el('button','修正依頼','secondary');fix.type='button';fix.onclick=()=>composeRevision(db,j,r.people,()=>{fix.textContent='依頼済み';load()},false,g.items);actions.append(fix);
    if(j.canResolve&&j.work==='画像作成'){const b=el('button','編集外注へ渡す','secondary');b.type='button';b.onclick=()=>composeRevision(db,j,r.people,()=>afterCompletion(j),true,g.items);actions.append(b)}
   }
   if(roomLink(person)&&tab!=='review')add('Chatwork',roomLink(person));
   if(j.revisionId&&j.notification!=='sent'&&j.notification!=='none'){const b=el('button','通知を確認','secondary');b.onclick=()=>switchTab('requests');actions.append(b)}
  }
  card.append(actions);
  const d=el('details');d.append(el('summary','商品詳細・その他'));const dl=el('dl');for(const [k,v] of [['JAN',j.jan],['バリエーション親SKU',j.group],['セットキー',j.setKey],['構成役割',j.role],['バリエーション',j.variation],['数量',j.quantity],['履歴区分',j.legacyArchive],['元の作業状況',j.status],['リサーチ連携',j.researchStatus],['登録アプリ',j.registration],['Amazon照合',j.catalogConflict?'SKU・JAN・ASINの照合が必要':j.catalogState],['要確認理由',j.queue==='attention'?(j.existingDelivery?'完成画像らしいファイルあり：スタッフ確認が必要':j.legacyUnknown?'作業日の確認が必要':j.catalogConflict?'商品情報の一致を確認':j.work==='画像編集'&&j.review==='OK'?'確認OKと編集未完了の記録が矛盾':j.status==='完了'&&j.review==='OK'?'送信記録・完成画像が未確認':'担当者・作業状況を確認'):''],['ASIN',j.asin],['画像送信',j.imageSent],['編集送信',j.editSent],['スタッフ確認日',j.staffCompletedAt],['外注完了日',j.outsourceCompletedAt],['確認結果',j.review],['NG事項',j.notes],['修正内容',j.repair]])pair(dl,k,v);d.append(dl);
  const links=el('div',null,'actions');if(roomLink(person))links.append(link('Chatwork',roomLink(person)));if(j.sourceBook)links.append(link('既存作業一覧',existing));links.append(link('登録アプリで確認','../'));if(j.researchId)links.append(link('リサーチアプリ','../research/'));if(j.competitorAsin&&!safeAmazonImage(j.competitorImage)&&!imageMemo.has(j.competitorAsin))links.append(imageFetch(j,p));d.append(links);
  if(j.supplier||j.supplier2||j.additionalSuppliers?.length){const ld=el('dl');pair(ld,'仕入れ先①',[j.supplier,j.supplierColor,j.supplierSize].filter(Boolean).join(' / '));pair(ld,'仕入れ先②',j.supplier2);for(const s of j.additionalSuppliers||[])pair(ld,(s.purpose||'用途未分類')+'・構成 '+(s.component||'—'),[s.url,s.color,s.size].filter(Boolean).join(' / '));d.append(ld)}
  if(j.setComponents?.length){const part=el('div');part.append(el('h3','セット構成'));table(part,['構成','SKU','数量'],j.setComponents.map(x=>[x.role,x.sku,x.quantity]));d.append(part)}
  card.append(d);container.append(card);
 }
 }
 if(!groups.length)root.append(el('p','対応する案件はありません。','empty-state'));
 $('paging').hidden=r.count<=50;$('prev').disabled=page===0;$('next').disabled=(page+1)*50>=r.count;$('page').textContent=(page*50+1)+'〜'+Math.min(r.count,(page+1)*50)+' / '+r.count;
}
function feeResult(r){const root=$('result');root.replaceChildren();$('paging').hidden=true;const cards=el('div',null,'live-fee-totals');for(const [k,v] of [['対象月の外注費',r.total],['支払済',r.paid],['支払前・保留',r.total-r.paid]]){const card=el('div',null,'stat');card.append(el('span',k),el('strong',money(v)));cards.append(card)}root.append(cards);const detailBox=el('details',null,'fee-details');detailBox.append(el('summary','精算・照合の詳細'),el('p','未払い '+money(r.unpaid)+' ／ 保留 '+money(r.other)+' ／ 台帳未反映 '+money(r.unposted||0),'small'));if(r.feeSync?.error)root.append(el('p','精算台帳への反映確認：'+r.feeSync.error,'live-warning'));
 const reconciliation=(r.workLogAudit||[]).filter(x=>!x.matched||x.duplicates||x.details?.length);
 if(reconciliation.length){const box=el('section',null,'rate-audit');box.append(el('h3','作業ログ・精算台帳の照合'));table(box,['外注','作業ログ（重複除外）','精算台帳','状況'],reconciliation.map(x=>[x.worker,money(x.logAmount),money(x.ledgerAmount),x.invalid?'要確認':x.matched?(x.duplicates?'重複 '+x.duplicates+'件除外':'内訳照合済み'):'金額・明細の差を確認']));const diffs=reconciliation.flatMap(x=>(x.details||[]).map(d=>({worker:x.worker,...d})));if(diffs.length){const d=el('details',null,'live-warning');d.append(el('summary','明細の原因 '+diffs.length+'件'));table(d,['外注','SKU','作業ログ','台帳','原因'],diffs.map(x=>[x.worker,x.sku,money(x.logAmount),x.ledgerAmount===null?'要確認':money(x.ledgerAmount),x.reason]));box.append(d)}box.append(el('p','精算済みの金額は自動修正しません。','small'));root.append(box)}
 const audit=r.rateAudit;if(audit){
  const box=el('section',null,'rate-audit');box.append(el('h3','画像制作の報酬ルール'),el('p','単品・親 100円 ／ バリエーション子 10円 ／ セット全体 100円','small'));
  box.append(el('p','照合済み '+money(audit.expected)+'（'+audit.verified+'件）'+(audit.unverified?' ｜ 照合できない明細 '+audit.unverified+'件':''),'small'));
  if(audit.mismatches.length){const d=el('details',null,'live-warning');d.append(el('summary','台帳との金額差 '+audit.mismatches.length+'件'));table(d,['店舗','商品','外注','台帳','ルール金額'],audit.mismatches.map(x=>[x.store,x.sku,x.worker,money(x.actual),money(x.expected)]));box.append(d)}
  else box.append(el('p','照合できた明細はルールと一致しています。','small'));
  detailBox.append(box);
 }
 if(r.sourceWarnings?.length){const w=el('details',null,'live-warning');w.append(el('summary','重複・台帳照合の確認 '+r.sourceWarnings.length+'件（追加計上していません）'));for(const x of r.sourceWarnings)w.append(el('p',x.reason+'：'+x.id,'small'));detailBox.append(w)}
 if(r.unset||r.warnings.length)root.append(el('p','対象月未設定 '+r.unset+'件、選択月の重複・金額確認 '+r.warnings.length+'件は集計に含めていません。','live-warning'));
 for(const [label,key] of [['外注別','worker'],['店舗別','store'],['業務別','type']]){const target=key==='worker'?root:detailBox;if(r.groupedSummary){target.append(el('h3',label));table(target,['区分','対象案件数','報酬'],r.groupedSummary.groups[key].map(x=>[x.label,x.count,money(x.amount)]));continue}const group=new Map();for(const x of r.rows){const a=group.get(x[key])||[0,0];a[0]++;a[1]+=x.amount;group.set(x[key],a)}target.append(el('h3',label));table(target,['区分','明細数','報酬'],[...group].map(([k,v])=>[k,v[0],money(v[1])]))}
 if(r.groupedSummary?.unverified)root.append(el('p','案件の紐付けを確認できない明細 '+r.groupedSummary.unverified+'件は個別に数えています。','small'));
 const filter=el('input');filter.placeholder='担当者・店舗・SKUで明細検索';filter.type='search';const details=el('div');const draw=()=>{const q=filter.value.trim().toLowerCase();details.replaceChildren();const rows=r.rows.filter(x=>[x.worker,x.store,x.sku,x.type].some(s=>String(s).toLowerCase().includes(q)));table(details,['担当','店舗','OurSKU','業務','金額','支払状況'],rows.slice(0,100).map(x=>[x.worker,x.store,x.sku,x.type,money(x.amount),x.pay]));if(rows.length>100)details.append(el('p','先頭100件を表示。検索で絞り込めます。','small'))};filter.oninput=draw;detailBox.append(el('h3','支払明細'),filter,details);root.append(detailBox);draw();
}
async function load(reset=true){if(busy||!authId)return;$('nextReady').hidden=true;if(reset)page=0;busy=true;const gen=++generation;$('refresh').disabled=true;$('prev').disabled=true;$('next').disabled=true;$('messageLive').textContent='読み込み中…';try{
 if(tab==='native'){await renderNative($('result'),db,()=>load());$('paging').hidden=true;$('messageLive').textContent='';return}
 if(tab==='requests'){const data=await invokeRevision(db,{mode:'revision_list'});if(gen!==generation)return;$('messageLive').textContent='';$('paging').hidden=true;renderRequests($('result'),data.requests,db,()=>load());return}
 const globalWorkers=tab==='workers'||tab==='working'&&batch&&batchOrigin==='workers';
 const body=tab==='fees'?{mode:'fees',month:$('month').value}:{mode:'jobs',queue:tab==='workers'?'today':tab,work:globalWorkers?'':$('work').value,store:globalWorkers?'':$('store').value,worker:globalWorkers?'':$('worker').value,search:globalWorkers?'':$('search').value,page,grouped:true,...(tab==='workers'?{workerOverview:true}: {}),...(tab==='working'?{overview:!batch,batch}: {})};
 const {data,error}=await db.functions.invoke('hs-outsourcing-read',{body});if(gen!==generation)return;if(error||!data||data.message)throw Error('読込できませんでした。ログインと元データへのアクセスを確認してください。');$('messageLive').textContent='';$('time').textContent='最終同期：'+new Date(data.createdAt).toLocaleString('ja-JP')+(Date.now()-Date.parse(data.createdAt)>90*60000?'（同期遅延）':'');tab==='fees'?feeResult(data):jobsResult(data);
 }catch(e){if(gen===generation){$('messageLive').textContent=e.message;$('result').replaceChildren();$('paging').hidden=true}}finally{busy=false;$('refresh').disabled=false}
}
function switchTab(next){if(busy)return;$('nextReady').hidden=true;tab=next;$('moreMenu').open=false;batch='';batchTitle='';page=0;for(const x of $('tabs').querySelectorAll('button'))x.setAttribute('aria-selected',String(x.dataset.tab===topTab()));$('pageTitle').textContent=tabTitles[tab]||labels[tab]||'画像確認';$('jobFilters').hidden=['fees','requests','native','workers'].includes(tab);$('feeFilters').hidden=tab!=='fees';$('transitionNote').hidden=tab!=='workers';updateScope();drawQueues();$('result').replaceChildren();$('paging').hidden=true;$('time').textContent='';load()}
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>switchTab(b.dataset.tab);
async function afterCompletion(j){
 await load();if(tab!=='review'||!authId)return;
 // Check every store after the durable staff decision; never rely on the currently visible store.
 const currentGeneration=generation;
 try{const {data,error}=await db.functions.invoke('hs-outsourcing-read',{body:{mode:'jobs',queue:'today',store:'',workerOverview:true,grouped:true}});
 if(error||!data||generation!==currentGeneration||tab!=='review')return;
 const p=data.people.find(p=>p.name===j.worker&&p.type===j.work&&p.loaded&&p.verified&&p.ready===true&&p.available>0);
 const box=$('nextReady');box.replaceChildren();box.hidden=!p||!distribution(data,p?.type);
 if(p&&distribution(data,p.type)){box.append(el('strong',p.name+'さんの今の案件がすべて完了！'));const a=buttonLink('次の案件を配布',distribution(data,p.type));a.classList.add('dispatch-action');box.append(a)}
 }catch{/* Existing worker tab will recheck independently. */}
}
function updateScope(){
 const scoped=!['workers','fees','requests','native'].includes(tab)&&!(tab==='working'&&batch&&batchOrigin==='workers');
 $('scopeBar').hidden=!scoped;
 $('scopeName').textContent=$('store').value||'全店舗';
 $('scopeHint').textContent=ownStore&&!allStores?'自分の担当商品':'全体表示';
 $('scopeToggle').hidden=!ownStore;
 $('scopeToggle').textContent=allStores?'自分の担当に戻る':'全体を見る';
 $('storeFilter').hidden=!allStores&&!!ownStore;
 $('extraFilters').hidden=tab==='review';
}
$('scopeToggle').onclick=()=>{if(busy)return;allStores=!allStores;$('store').value=allStores?'':ownStore;$('search').value='';$('worker').value='';$('work').value='';batch='';updateScope();load()};
for(const id of ['store','worker','work','month'])$(id).onchange=()=>{if(id==='work')$('worker').value='';batch='';batchTitle='';updateScope();load()};
$('search').onkeydown=e=>{if(e.key==='Enter'){batch='';batchTitle='';load()}};$('search').addEventListener('search',()=>{batch='';batchTitle='';load()});
$('refresh').onclick=async()=>{if(!busy&&!await checkRelease({force:true}))load()};
const refreshVersion=()=>{if(!busy&&!document.hidden&&!document.querySelector('dialog[open]'))void checkRelease()};
document.addEventListener('visibilitychange',refreshVersion);window.addEventListener('pageshow',refreshVersion);$('prev').onclick=()=>{if(!busy&&page>0){page--;load(false)}};$('next').onclick=()=>{if(!busy){page++;load(false)}};
async function auth(){try{const {data:{user},error}=await db.auth.getUser();if(error||!user)throw Error('ログインが必要です。業務アプリからログインしてください。');const {data:p,error:pe}=await db.from('staff_profiles').select('role,active,display_name').eq('user_id',user.id).maybeSingle();if(pe||!p?.active||p.role!=='admin'||p.display_name==='スタッフテスト')throw Error('現時点では既存管理者のみ実データを参照できます。');const scope=await db.functions.invoke('hs-outsourcing-read',{body:{mode:'staff_scope'}});if(scope.error||!scope.data||scope.data.message)throw Error('担当店舗を取得できませんでした。再読み込みしてください。');ownStore=['HAPPYSUGAR','Akaaka','SunnyGlow'].includes(scope.data.defaultStore)?scope.data.defaultStore:'';allStores=!ownStore;$('store').value=ownStore;authId=user.id;$('authMessage').hidden=true;$('app').hidden=false;updateScope();load()}catch(e){$('authMessage').replaceChildren(el('span',e.message+' '),link('業務アプリへ','../portal.html'));$('app').hidden=true}}
db.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||(authId&&session?.user?.id!==authId)){generation++;authId='';$('result').replaceChildren();$('app').hidden=true;$('authMessage').hidden=false;$('authMessage').textContent='ログインが必要です。業務アプリへ戻ってください。'}});
auth();

