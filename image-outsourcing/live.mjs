import {assignment,portalButton,renderNative} from './native-ui.mjs?v=1';
import {composeRevision,renderRequests,invokeRevision} from './revision-ui.mjs?v=1';
import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
const db=createClient('https://osldblrpjmcpmxmucqwo.supabase.co','sb_publishable_1UN1XO7BwV7hjCBqGldGLA_JE7VC4Sb');
const $=id=>document.getElementById(id);
const el=(tag,value,cls)=>{const node=document.createElement(tag);if(value!=null)node.textContent=String(value);if(cls)node.className=cls;return node};
const money=v=>new Intl.NumberFormat('ja-JP',{style:'currency',currency:'JPY'}).format(v);
let tab='today',page=0,busy=false,authId='',generation=0;
$('month').value=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());
const link=(name,url)=>{try{const u=new URL(url,location.href);if(u.protocol!=='https:'&&u.origin!==location.origin)return el('span',name);const a=el('a',name);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a}catch{return el('span',name)}};
const pair=(p,label,val)=>{if(!val)return;p.append(el('dt',label),el('dd',val))};
function choices(select,list){const old=select.value;select.replaceChildren(new Option('すべて',''),...list.map(v=>new Option(v,v)));if([...select.options].some(o=>o.value===old))select.value=old}
function table(parent,headers,body){const container=el('div',null,'table-scroll'),t=el('table'),r=el('tr'),thead=el('thead'),tbody=el('tbody');headers.forEach(h=>r.append(el('th',h)));thead.append(r);t.append(thead);for(const row of body){const tr=el('tr');row.forEach(v=>tr.append(el('td',v)));tbody.append(tr)}t.append(tbody);container.append(t);parent.append(container)}
const labels={today:'今日対応する案件',unassigned:'未配布の案件',review:'納品確認',revision:'修正対応',send:'確認済み・送信確認',working:'制作・編集作業中',attention:'照合・担当確認',handoff:'送信済み・登録待ち',history:'完了・送信済み履歴',workers:'外注別の進捗と次の配布'};
const queueLabels={unassigned:'未配布',review:'納品確認',revision:'修正対応',send:'送信確認',working:'作業中',attention:'要確認',handoff:'送信済み',history:'登録済み'};
const buttonLink=(name,url)=>{const a=link(name,url);a.className='action-link';return a};
const roomLink=(p)=>p?.room&&/^\d+$/.test(p.room)?'https://www.chatwork.com/#!rid'+p.room:'';
const distribution=(r,type)=>type==='画像編集'?r.distribution?.edit:r.distribution?.image;
function workerPanel(root,r,onlyReady=false){
 const people=r.people.filter(p=>p.state==='稼働中'&&(!$('work').value||p.type===$('work').value)&&(!$('worker').value||p.name===$('worker').value));
 const candidates=people.filter(p=>p.loaded&&p.total>0&&p.remaining===0);
 root.append(el('h2',onlyReady?'次の案件を配布する候補':'外注別の進捗（3店舗合計）'));
 if(onlyReady&&!candidates.length)root.append(el('p','現在、作業一覧で全件完了を確認できた外注さんはいません。','small'));
 const grid=el('div',null,'worker-grid');
 for(const p of onlyReady?candidates:people){
  const card=el('div',null,'stat');card.append(el('div',p.type,'small'),el('strong',p.name),el('p',!p.loaded?'参照不可':p.ready?'全案件終了・次の配布候補':p.remaining===0&&p.total>0?'全件作業完了'+(!p.verified?'・配布前に照合':p.review?'・スタッフ確認待ち':''):p.remaining+' SKU行 作業中 / '+p.review+' SKU行 要スタッフ対応'+(!p.verified?'（照合あり）':'')));
  if(p.loaded){const progress=el('progress');progress.max=Math.max(p.total,1);progress.value=p.total-p.remaining;card.append(progress,el('p','完了 '+(p.total-p.remaining)+' / '+p.total+' SKU行','small'))}
  const actions=el('div',null,'actions');if(p.loaded&&p.total>0&&p.remaining===0&&distribution(r,p.type))actions.append(buttonLink(p.ready?'配布操作を開く':'確認して配布操作へ',distribution(r,p.type)));if(p.loaded)actions.append(portalButton(db,p));if(roomLink(p))actions.append(buttonLink('Chatwork',roomLink(p)));if(p.book)actions.append(buttonLink('作業一覧','https://docs.google.com/spreadsheets/d/'+encodeURIComponent(p.book)+'/edit'));card.append(actions);grid.append(card);
 }
 root.append(grid);
 if(onlyReady){root.append(el('p','外注別の作業数は3店舗合計です。照合が必要な場合は、担当者の作業一覧と現行の配布画面で確認してから配布してください。','small'));const b=el('button','外注別の進捗を見る','secondary');b.onclick=()=>switchTab('workers');root.append(b)}
}

const imageMemo=new Map();
let imageBusy=false;
function safeAmazonImage(v){try{const u=new URL(v);return u.protocol==='https:'&&['m.media-amazon.com','images-na.ssl-images-amazon.com','images-fe.ssl-images-amazon.com','images.amazon.com','images.amazon.co.jp'].includes(u.hostname)?u.href:''}catch{return ''}}
function competitorCard(j){
 const panel=el('div',null,'competitor-card'),visual=el('div',null,'competitor-visual'),body=el('div',null,'competitor-body');const a=link('競合の商品ページを開く',j.competitorUrl);body.append(el('strong','競合商品'),el('div',j.competitorTitle||j.competitorAsin||'競合参考','small'),a);panel.append(visual,body);
 function draw(url){const src=safeAmazonImage(url);if(!src)return false;const im=el('img');im.alt='競合商品のメイン画像';im.loading='lazy';im.referrerPolicy='no-referrer';im.src=src;im.onerror=()=>{visual.replaceChildren(el('span','画像未取得','small'));if(!body.contains(get))body.append(get)};visual.replaceChildren(im);return true}
 const get=el('button','競合画像を取得','secondary');get.type='button';get.onclick=async()=>{if(imageBusy)return;imageBusy=true;get.disabled=true;get.textContent='画像取得中…';try{const {data,error}=await db.functions.invoke('hs-research-amazon',{body:{kind:'item',query:j.competitorAsin,store:j.store}});const row=data?.items?.find(x=>x.asin===j.competitorAsin);if(error||!row||!draw(row.image))throw Error();imageMemo.set(j.competitorAsin,row.image);get.remove()}catch{get.textContent='画像未取得・再試行';get.disabled=false}finally{imageBusy=false}};
 if(!draw(imageMemo.get(j.competitorAsin)||j.competitorImage)){visual.append(el('span','画像未取得','small'));if(j.competitorAsin)body.append(get)}
 return panel;
}

function jobsResult(r){
 const root=$('result');root.replaceChildren();
 choices($('worker'),[...new Set(r.people.filter(p=>!$('work').value||p.type===$('work').value).map(p=>p.name))]);
 if(!r.queueCounts){root.append(el('p','更新版の読み込み準備中です。再読み込みしてください。'));return}
 if(tab==='today'){
  const grid=el('div',null,'daily-stats');
  for(const k of ['review','revision','send','unassigned','working','attention']){
   const b=el('button',null,'task-stat');b.append(el('span',queueLabels[k]),el('strong',r.queueCounts[k]||0),el('span','SKU行','small'));b.onclick=()=>switchTab(k);grid.append(b)
  }
  root.append(grid);workerPanel(root,r,true);root.append(el('h2','今日の対応一覧'));
 }else if(tab==='workers'){workerPanel(root,r);$('paging').hidden=true;}
 else root.append(el('h2',(labels[tab]||queueLabels[tab])+' '+r.count+' SKU行'));
 if(r.incomplete.length||r.conflictCount){const warn=el('details',null,'live-warning');warn.append(el('summary','参照できない・照合が必要な元データあり（'+r.incomplete.length+'件・'+r.conflictCount+'件）'));for(const x of r.incomplete)warn.append(el('p',x));for(const x of r.conflicts)warn.append(el('p',[x.store,x.sku,x.reason].filter(Boolean).join(' / '),'small'));root.append(warn)}
 if(tab==='workers')return;
 if(tab==='unassigned'){const box=el('div',null,'actions');if(r.distribution?.image)box.append(buttonLink('画像制作の配布操作',r.distribution.image));if(r.distribution?.edit)box.append(buttonLink('編集の配布操作',r.distribution.edit));root.append(box,el('p','配布候補の確認後、現行の配布操作画面で担当者・件数を確定してください。','small'))}
 for(const j of r.jobs){
  const card=el('article',null,'live-card'),head=el('div',null,'line');head.append(el('strong',j.title),el('span',queueLabels[j.queue]||j.status,'tag'));card.append(head,el('div',j.store+'｜'+j.sku+'｜'+j.work+'｜'+(j.worker||(j.queue==='unassigned'?'未配布':'担当要確認'))+'｜納期 '+(j.due||'未設定'),'small'));
  if(j.competitorUrl)card.append(competitorCard(j));
  const p=r.people.find(p=>p.name===j.worker&&p.type===j.work&&p.book===j.sourceBook);
  const actions=el('div',null,'actions');if(j.folder)actions.append(buttonLink('納品画像を見る',j.folder));
  if(j.queue==='unassigned'&&distribution(r,j.work))actions.append(buttonLink('配布操作を開く',distribution(r,j.work)));
  if(!['history','handoff'].includes(j.queue)){
   actions.append(buttonLink(j.queue==='review'||j.queue==='send'?'確認・送信を行うシート':'既存作業一覧','https://docs.google.com/spreadsheets/d/'+encodeURIComponent(j.sourceBook)+'/edit'));
   if(roomLink(p))actions.append(buttonLink('Chatworkでやりとり',roomLink(p)));
  }
  card.append(actions);
  if(j.nativeState)card.append(el('p','アプリ案件として保存済み','notice'));else if(['unassigned','working','revision'].includes(j.queue))card.append(assignment(db,j,r.people,()=>load()));
  if(!['history','handoff','unassigned'].includes(j.queue)){
   const fix=el('button','画像修正・編集を依頼');fix.type='button';fix.onclick=()=>composeRevision(db,j,r.people,()=>{fix.textContent='依頼登録済み（管理タブで確認）'});card.append(fix);
  }
  const d=el('details'),sum=el('summary','商品・連携情報');d.append(sum);
  const dl=el('dl');for(const [k,v] of [['JAN',j.jan],['バリエーション親SKU',j.group],['セットキー',j.setKey],['構成役割',j.role],['バリエーション',j.variation],['数量',j.quantity],['元シートの状況',j.status],['リサーチ連携',j.researchStatus],['登録アプリ',j.registration],['ASIN（商品マスター）',j.asin],['画像送信',j.imageSent],['編集送信',j.editSent],['確認結果',j.review],['NG事項',j.notes],['修正内容',j.repair]])pair(dl,k,v);d.append(dl);
  const links=el('div',null,'actions');links.append(link('既存作業一覧','https://docs.google.com/spreadsheets/d/'+encodeURIComponent(j.sourceBook)+'/edit'),link('登録アプリで確認','../'));if(j.researchId)links.append(link('リサーチアプリ','../research/'));d.append(links);
  if(j.supplier||j.supplier2||j.additionalSuppliers.length){d.append(el('h3','仕入れ先・画像参考情報'));const ld=el('dl');pair(ld,'仕入れ先①', [j.supplier,j.supplierColor,j.supplierSize].filter(Boolean).join(' / '));pair(ld,'仕入れ先②',j.supplier2);for(const s of j.additionalSuppliers)pair(ld,(s.purpose||'用途未分類')+'・構成 '+(s.component||'—'),[s.url,s.color,s.size].filter(Boolean).join(' / '));d.append(ld)}
  card.append(d);root.append(card);
 }
 if(!r.jobs.length)root.append(el('p','この条件の案件はありません。'));
 $('paging').hidden=r.count<=50;$('prev').disabled=page===0;$('next').disabled=(page+1)*50>=r.count;$('page').textContent=(page*50+1)+'〜'+Math.min(r.count,(page+1)*50)+' / '+r.count;
}
function feeResult(r){const root=$('result');root.replaceChildren();$('paging').hidden=true;const cards=el('div',null,'live-fee-totals');for(const [k,v] of [['対象月外注費',r.total],['支払済',r.paid],['未払い',r.unpaid],['その他・保留',r.other]]){const card=el('div',null,'stat');card.append(el('span',k),el('strong',money(v)));cards.append(card)}root.append(cards,el('p','新外注管理「案件管理」の対象月・支払対象・合計報酬を参照。画像作成／画像編集／画像修正のみ。','small'));
 if(r.unset||r.warnings.length)root.append(el('p','対象月未設定 '+r.unset+'件、選択月の重複・金額確認 '+r.warnings.length+'件は集計に含めていません。','live-warning'));
 for(const [label,key] of [['外注別','worker'],['店舗別','store'],['業務別','type']]){const group=new Map();for(const x of r.rows){const a=group.get(x[key])||[0,0];a[0]++;a[1]+=x.amount;group.set(x[key],a)}root.append(el('h3',label));table(root,['区分','対象件数','報酬'],[...group].map(([k,v])=>[k,v[0],money(v[1])]))}
 const filter=el('input');filter.placeholder='担当者・店舗・SKUで明細検索';filter.type='search';const details=el('div');const draw=()=>{const q=filter.value.trim().toLowerCase();details.replaceChildren();const rows=r.rows.filter(x=>[x.worker,x.store,x.sku,x.type].some(s=>String(s).toLowerCase().includes(q)));table(details,['担当','店舗','OurSKU','業務','金額','支払状況'],rows.slice(0,100).map(x=>[x.worker,x.store,x.sku,x.type,money(x.amount),x.pay]));if(rows.length>100)details.append(el('p','先頭100件を表示。検索で絞り込めます。','small'))};filter.oninput=draw;root.append(el('h3','支払明細'),filter,details);draw();
}
async function load(reset=true){if(busy||!authId)return;if(reset)page=0;busy=true;const gen=++generation;$('refresh').disabled=true;$('prev').disabled=true;$('next').disabled=true;$('messageLive').textContent='元データを読み込んでいます…';try{
 if(tab==='native'){await renderNative($('result'),db,()=>load());$('paging').hidden=true;$('messageLive').textContent='';return}
 if(tab==='requests'){const data=await invokeRevision(db,{mode:'revision_list'});if(gen!==generation)return;$('messageLive').textContent='';$('paging').hidden=true;renderRequests($('result'),data.requests,db,()=>load());return}
 const body=tab==='fees'?{mode:'fees',month:$('month').value}:{mode:'jobs',queue:tab==='workers'?'today':tab,work:$('work').value,store:$('store').value,worker:$('worker').value,search:$('search').value,page};
 const {data,error}=await db.functions.invoke('hs-outsourcing-read',{body});if(gen!==generation)return;if(error||!data||data.message)throw Error('読込できませんでした。ログインと元データへのアクセスを確認してください。');$('messageLive').textContent='';$('time').textContent='取得：'+new Date(data.createdAt).toLocaleString('ja-JP')+'（元データの保存時刻）';tab==='fees'?feeResult(data):jobsResult(data);
 }catch(e){if(gen===generation){$('messageLive').textContent=e.message;$('result').replaceChildren();$('paging').hidden=true}}finally{busy=false;$('refresh').disabled=false}
}
function switchTab(next){if(busy)return;tab=next;page=0;for(const x of $('tabs').querySelectorAll('button'))x.setAttribute('aria-selected',String(x.dataset.tab===tab));$('jobFilters').hidden=tab==='fees'||tab==='requests'||tab==='native';$('feeFilters').hidden=tab!=='fees';$('result').replaceChildren();$('paging').hidden=true;$('time').textContent='';load()}
for(const b of $('tabs').querySelectorAll('button'))b.onclick=()=>switchTab(b.dataset.tab);
for(const id of ['store','worker','work','month'])$(id).onchange=()=>{if(id==='work')$('worker').value='';load()};
$('search').onkeydown=e=>{if(e.key==='Enter')load()};
$('refresh').onclick=()=>load();$('prev').onclick=()=>{if(!busy&&page>0){page--;load(false)}};$('next').onclick=()=>{if(!busy){page++;load(false)}};
async function auth(){try{const {data:{user},error}=await db.auth.getUser();if(error||!user)throw Error('ログインが必要です。業務アプリからログインしてください。');const {data:p,error:pe}=await db.from('staff_profiles').select('role,active,display_name').eq('user_id',user.id).maybeSingle();if(pe||!p?.active||p.role!=='admin'||p.display_name==='スタッフテスト')throw Error('現時点では既存管理者のみ実データを参照できます。');authId=user.id;$('authMessage').hidden=true;$('app').hidden=false;load()}catch(e){$('authMessage').replaceChildren(el('span',e.message+' '),link('業務アプリへ','../portal.html'));$('app').hidden=true}}
db.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||(authId&&session?.user?.id!==authId)){generation++;authId='';$('result').replaceChildren();$('app').hidden=true;$('authMessage').hidden=false;$('authMessage').textContent='ログインが必要です。業務アプリへ戻ってください。'}});
auth();
