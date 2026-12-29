import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
const db=createClient('https://osldblrpjmcpmxmucqwo.supabase.co','sb_publishable_1UN1XO7BwV7hjCBqGldGLA_JE7VC4Sb');
const $=id=>document.getElementById(id);
const el=(tag,value,cls)=>{const node=document.createElement(tag);if(value!=null)node.textContent=String(value);if(cls)node.className=cls;return node};
const money=v=>new Intl.NumberFormat('ja-JP',{style:'currency',currency:'JPY'}).format(v);
let tab='画像作成',page=0,busy=false,authId='',generation=0;
$('month').value=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit'}).format(new Date());
const link=(name,url)=>{try{const u=new URL(url,location.href);if(u.protocol!=='https:'&&u.origin!==location.origin)return el('span',name);const a=el('a',name);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a}catch{return el('span',name)}};
const pair=(p,label,val)=>{if(!val)return;p.append(el('dt',label),el('dd',val))};
function choices(select,list){const old=select.value;select.replaceChildren(new Option('すべて',''),...list.map(v=>new Option(v,v)));if([...select.options].some(o=>o.value===old))select.value=old}
function table(parent,headers,body){const container=el('div',null,'table-scroll'),t=el('table'),r=el('tr'),thead=el('thead'),tbody=el('tbody');headers.forEach(h=>r.append(el('th',h)));thead.append(r);t.append(thead);for(const row of body){const tr=el('tr');row.forEach(v=>tr.append(el('td',v)));tbody.append(tr)}t.append(tbody);container.append(t);parent.append(container)}
function jobsResult(r){
 const root=$('result');root.replaceChildren();
 choices($('worker'),r.people.filter(p=>p.type===tab).map(p=>p.name));choices($('status'),r.statuses);
 const chips=el('div',null,'live-chips');for(const [k,v] of Object.entries(r.counts))chips.append(el('span',k+' '+v+'SKU行'));root.append(el('h2',r.count+' SKU行（'+r.sourceCount+'ブック参照）'),chips);
 if(r.incomplete.length||r.conflictCount){const warn=el('details',null,'live-warning');warn.append(el('summary','要確認：不一致 '+r.conflictCount+'件・未取得 '+r.incomplete.length+'件（集計対象外あり）'));for(const x of r.incomplete)warn.append(el('p',x));for(const x of r.conflicts)warn.append(el('p',[x.store,x.sku,x.reason].filter(Boolean).join(' / '),'small'));root.append(warn)}
 for(const j of r.jobs){const d=el('details',null,'live-card'),sum=el('summary'),row=el('div',null,'line');row.append(el('strong',j.title),el('span',j.status,'tag'));sum.append(row,el('div',j.store+'｜'+j.sku+'｜'+(j.worker||'未配布')+'｜納期 '+(j.due||'未設定'),'small'));d.append(sum);
  const dl=el('dl');for(const [k,v] of [['JAN',j.jan],['バリエーション親SKU',j.group],['セットキー',j.setKey],['構成役割',j.role],['バリエーション',j.variation],['数量',j.quantity],['リサーチ連携',j.researchStatus],['登録アプリ',j.registration],['ASIN（商品マスター）',j.asin],['画像送信',j.imageSent],['確認結果',j.review],['NG事項',j.notes],['修正内容',j.repair]])pair(dl,k,v);d.append(dl);
  const links=el('div',null,'actions');links.append(link('既存作業一覧を開く','https://docs.google.com/spreadsheets/d/'+encodeURIComponent(j.sourceBook)+'/edit'),link('登録アプリで確認','../'));if(j.researchId)links.append(link('リサーチアプリ','../research/'));if(j.folder)links.append(link('完成画像フォルダ',j.folder));d.append(links);
  if(j.supplier||j.supplier2||j.additionalSuppliers.length){d.append(el('h3','仕入れ先・画像参考情報'));const ld=el('dl');pair(ld,'仕入れ先①（既存作業一覧）', [j.supplier,j.supplierColor,j.supplierSize].filter(Boolean).join(' / '));pair(ld,'仕入れ先②（既存作業一覧）',j.supplier2);for(const s of j.additionalSuppliers)pair(ld,(s.purpose||'用途未分類')+'・構成 '+(s.component||'—'),[s.url,s.color,s.size].filter(Boolean).join(' / '));d.append(ld)}
  root.append(d);
 }
 if(!r.jobs.length)root.append(el('p','条件に一致する作業がありません。'));
 $('paging').hidden=r.count<=50;$('prev').disabled=page===0;$('next').disabled=(page+1)*50>=r.count;$('page').textContent=(page*50+1)+'〜'+Math.min(r.count,(page+1)*50)+' / '+r.count;
}
function feeResult(r){const root=$('result');root.replaceChildren();$('paging').hidden=true;const cards=el('div',null,'live-fee-totals');for(const [k,v] of [['対象月外注費',r.total],['支払済',r.paid],['未払い',r.unpaid],['その他・保留',r.other]]){const card=el('div',null,'stat');card.append(el('span',k),el('strong',money(v)));cards.append(card)}root.append(cards,el('p','新外注管理「案件管理」の対象月・支払対象・合計報酬を参照。画像作成／画像編集／画像修正のみ。','small'));
 if(r.unset||r.warnings.length)root.append(el('p','対象月未設定 '+r.unset+'件、選択月の重複・金額確認 '+r.warnings.length+'件は集計に含めていません。','live-warning'));
 for(const [label,key] of [['外注別','worker'],['店舗別','store'],['業務別','type']]){const group=new Map();for(const x of r.rows){const a=group.get(x[key])||[0,0];a[0]++;a[1]+=x.amount;group.set(x[key],a)}root.append(el('h3',label));table(root,['区分','対象件数','報酬'],[...group].map(([k,v])=>[k,v[0],money(v[1])]))}
 const filter=el('input');filter.placeholder='担当者・店舗・SKUで明細検索';filter.type='search';const details=el('div');const draw=()=>{const q=filter.value.trim().toLowerCase();details.replaceChildren();const rows=r.rows.filter(x=>[x.worker,x.store,x.sku,x.type].some(s=>String(s).toLowerCase().includes(q)));table(details,['担当','店舗','OurSKU','業務','金額','支払状況'],rows.slice(0,100).map(x=>[x.worker,x.store,x.sku,x.type,money(x.amount),x.pay]));if(rows.length>100)details.append(el('p','先頭100件を表示。検索で絞り込めます。','small'))};filter.oninput=draw;root.append(el('h3','支払明細'),filter,details);draw();
}
async function load(reset=true){if(busy||!authId)return;if(reset)page=0;busy=true;const gen=++generation;$('refresh').disabled=true;$('prev').disabled=true;$('next').disabled=true;$('messageLive').textContent='元データを読み込んでいます…';try{
 const body=tab==='fees'?{mode:'fees',month:$('month').value}:{mode:'jobs',work:tab,store:$('store').value,worker:$('worker').value,status:$('status').value,search:$('search').value,page};
 const {data,error}=await db.functions.invoke('hs-outsourcing-read',{body});if(gen!==generation)return;if(error||!data||data.message)throw Error('読込できませんでした。ログインと元データへのアクセスを確認してください。');$('messageLive').textContent='';$('time').textContent='取得：'+new Date(data.createdAt).toLocaleString('ja-JP')+'（最大5分のキャッシュ）';tab==='fees'?feeResult(data):jobsResult(data);
 }catch(e){if(gen===generation){$('messageLive').textContent=e.message;$('result').replaceChildren();$('paging').hidden=true}}finally{busy=false;$('refresh').disabled=false}
}
for(const b of $('tabs').querySelectorAll('button'))b.onclick=()=>{if(busy)return;tab=b.dataset.tab;page=0;for(const x of $('tabs').querySelectorAll('button'))x.setAttribute('aria-selected',String(x===b));$('jobFilters').hidden=tab==='fees';$('feeFilters').hidden=tab!=='fees';$('result').replaceChildren();$('paging').hidden=true;$('worker').value='';$('status').value='';$('time').textContent='';$('messageLive').textContent='実データを読み込むボタンを押してください。'};
$('refresh').onclick=()=>load();$('prev').onclick=()=>{if(!busy&&page>0){page--;load(false)}};$('next').onclick=()=>{if(!busy){page++;load(false)}};
async function auth(){try{const {data:{user},error}=await db.auth.getUser();if(error||!user)throw Error('ログインが必要です。業務アプリからログインしてください。');const {data:p,error:pe}=await db.from('staff_profiles').select('role,active,display_name').eq('user_id',user.id).maybeSingle();if(pe||!p?.active||p.role!=='admin'||p.display_name==='スタッフテスト')throw Error('現時点では既存管理者のみ実データを参照できます。');authId=user.id;$('authMessage').hidden=true;$('app').hidden=false}catch(e){$('authMessage').replaceChildren(el('span',e.message+' '),link('業務アプリへ','../portal.html'));$('app').hidden=true}}
db.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||(authId&&session?.user?.id!==authId)){generation++;authId='';$('result').replaceChildren();$('app').hidden=true;$('authMessage').hidden=false;$('authMessage').textContent='ログインが必要です。業務アプリへ戻ってください。'}});
auth();
