const el=(t,v,c)=>{const n=document.createElement(t);if(v!=null)n.textContent=v;if(c)n.className=c;return n};
const label=(title,node)=>{const l=el('label',title);l.append(node);return l};
const link=(t,u)=>{const a=el('a',t,'action-link');a.href=u;a.target='_blank';a.rel='noopener noreferrer';return a};
async function invoke(db,body){const {data,error}=await db.functions.invoke('hs-outsourcing-read',{body});if(error){try{const d=await error.context.json();throw Error(d.message||'操作できませんでした')}catch(e){throw e}}if(!data||data.message)throw Error(data?.message||'操作できませんでした');return data}
async function action(b,fn){b.disabled=true;const old=b.textContent;b.textContent='処理中…';try{await fn()}catch(e){alert(e.message)}finally{b.disabled=false;b.textContent=old}}
export function assignment(db,j,people,reload){
 const box=el('details',null,'live-card');box.append(el('summary',j.queue==='unassigned'?'アプリで配布（移行試験）':'この案件をアプリ管理へ移行（試験）'));
 const form=el('form'),target=el('select'),date=el('input');date.type='date';date.required=true;date.value=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date(Date.now()+5*86400000));
 const adopting=j.queue!=='unassigned';for(const p of people.filter(p=>p.state==='稼働中'&&p.loaded&&p.type===j.work&&(!adopting||p.name===j.worker)))target.append(new Option(p.name,p.name));
 const b=el('button','担当・納期を保存');b.disabled=true;b.title='Drive保存・登録連携の検証完了後に有効になります';form.append(label('担当外注',target),label('納期',date),el('p','配布の切替準備中です。Drive保存・既存の登録連携の確認後に有効になります。現在は既存の運用を継続してください。','small'),b);box.append(form);
 form.onsubmit=e=>{e.preventDefault();if(!confirm('この商品と関連SKUをアプリ案件に保存しますか？ 旧シートの配布フラグは変更されません。'))return;action(b,async()=>{const r=await invoke(db,{mode:'native_assign',id:crypto.randomUUID(),store:j.store,sku:j.sku,jan:j.jan,work:j.work,due:date.value,targetName:target.value,adopt:adopting});alert(r.count+'件を保存しました。アプリ案件で確認してください。');reload()})};return box;
}
export function portalButton(db,p){const b=el('button','専用アプリを送る','secondary');b.onclick=()=>{if(!confirm(p.name+' さんの個別Chatworkへ専用アプリのリンクを送りますか？ 再発行すると古いリンクは無効になります。'))return;action(b,async()=>{const r=await invoke(db,{mode:'portal_invite',targetName:p.name,work:p.type});const u=new URL(p.type==='画像編集'?'editor-portal.html':'image-portal.html',location.href);u.hash=new URLSearchParams({token:r.token,work:r.work});const dialog=el('dialog'),input=el('input');input.value=u.href;input.readOnly=true;const copy=el('button','リンクをコピー'),close=el('button','閉じる','secondary');copy.onclick=async()=>{await navigator.clipboard.writeText(input.value);copy.textContent='コピー済み'};close.onclick=()=>{dialog.close();dialog.remove()};dialog.append(el('h2',p.name+' さんの専用アプリ'),el('p',r.notification==='sent'?'Chatworkへ送信しました。':r.notification==='unknown'?'送信結果を確認できません。Chatworkを確認してから再送してください。':'自動通知できませんでした。個別ルームにリンクを共有してください。'),input,copy,close);if(/^\d+$/.test(r.room||''))dialog.append(link('Chatworkを開く','https://www.chatwork.com/#!rid'+r.room));document.body.append(dialog);dialog.showModal()})};return b}
export async function renderNative(root,db,reload){
 const {tasks}=await invoke(db,{mode:'native_list'});root.replaceChildren(el('h2','アプリ案件（移行試験）'),el('p','Supabaseに直接保存した配布・納品の管理画面です。Driveの保存権限と登録連携を確認するまで実案件の配布は停止中です。','notice'));
 const filter=el('select');for(const [name,val] of [['作業中・納品確認待ち','active'],['スタッフ確認済み・取消','history'],['すべて','all']])filter.append(new Option(name,val));root.append(filter);const view=el('section');root.append(view);
 const names={assigned:'作業中',submitted:'納品確認待ち',approved:'スタッフ確認済み',cancelled:'取消'};
 const draw=()=>{view.replaceChildren();for(const t of tasks.filter(t=>filter.value==='all'||(filter.value==='active'?['assigned','submitted'].includes(t.state):['approved','cancelled'].includes(t.state)))){
  const c=el('article',null,'live-card');c.append(el('h3',t.job?.title||t.sku),el('p',[t.store,t.sku,t.work,t.target_name,'納期 '+t.due].join(' ｜ '),'small'),el('span',names[t.state],'tag'),el('p',t.sync_pending?(t.sync_error?'スプシ同期再試行待ち':'スプシ同期待ち'):'同期済み','small'));
  const a=el('div',null,'actions');if(t.delivery_folder)a.append(link('納品画像を確認',t.delivery_folder));if(t.folder_url)a.append(link('既存商品フォルダ',t.folder_url));if(t.job?.competitorUrl)a.append(link('競合商品',t.job.competitorUrl));c.append(a);
  if(t.submission?.note)c.append(el('p',t.submission.note));if(t.submission?.writing){const d=el('details');d.append(el('summary','提出された文章'));for(const [k,v] of Object.entries(t.submission.writing))if(v)d.append(el('strong',k),el('p',v));c.append(d)}
  if(t.state==='submitted'){const approve=el('button','スタッフ確認OK');approve.onclick=()=>{if(confirm('納品内容を確認済みにしますか？ Amazon登録へは送信されません。'))action(approve,async()=>{await invoke(db,{mode:'native_approve',id:t.id});reload()})};a.append(approve)}
  if(['assigned','submitted'].includes(t.state)){const cancel=el('button','配布取消','secondary');cancel.onclick=()=>{if(confirm('アプリ案件だけを取り消しますか？ 保存画像は削除されません。'))action(cancel,async()=>{await invoke(db,{mode:'native_cancel',id:t.id});reload()})};a.append(cancel)}view.append(c)
 }if(!view.childNodes.length)view.append(el('p','該当する案件はありません。'))};filter.onchange=draw;draw()
}

