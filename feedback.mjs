import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
const db=createClient('https://osldblrpjmcpmxmucqwo.supabase.co','sb_publishable_1UN1XO7BwV7hjCBqGldGLA_JE7VC4Sb');
const $=id=>document.getElementById(id), BUCKET='team-feedback';
const KINDS={bug:'不具合',idea:'改善アイデア',question:'質問',good:'よかったこと'}, APPS={registration:'Amazon商品登録',sales:'売上・広告管理',inventory:'在庫管理',other:'その他'}, STATES={new:'受付',reviewing:'確認中',working:'修正中',verify:'スタッフ確認待ち',done:'改善完了',parked:'保留'};
const MIME={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
const launchParams=new URLSearchParams(location.search);
const productLaunch=launchParams.get('app')==='registration'&&launchParams.get('compose')==='1';
let productContextUsed=false;
let reworkTarget=null;
const state={user:null,profile:null,reports:[],reactions:[],view:'all',page:0,limit:50,count:0,loadSeq:0,detailSeq:0,detailId:null,files:[],uploads:[],draftId:null,previewUrls:[],detailUrls:[],busy:false};
const fmtDate=value=>new Date(value).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
const E=(tag,cls='',content)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(content!==undefined)el.textContent=content;return el};
function B(text,fn,cls='action'){const b=E('button',cls,text);b.type='button';b.addEventListener('click',fn);return b}
function message(id,text='',error=false){const el=$(id);el.textContent=text;el.classList.toggle('error',error)}
function showBusy(text){state.busy=true;$('busyText').textContent=text;if(!$('busy').open)$('busy').showModal();document.querySelectorAll('dialog[open]').forEach(d=>d.setAttribute('aria-busy','true'))}
function hideBusy(){state.busy=false;if($('busy').open)$('busy').close();document.querySelectorAll('dialog').forEach(d=>d.removeAttribute('aria-busy'))}
function showDialog(id){const d=$(id);if(!d.open)d.showModal()}
function closeDialog(id){if(state.busy)return;const d=$(id);if(d.open)d.close()}
function clearUrls(list){for(const u of list)URL.revokeObjectURL(u);list.length=0}
function check(result){if(result.error)throw result.error;return result.data}
function readableError(e){return e?.code==='42501'?'この操作の権限がありません。ログイン状態を確認してください。':e?.code==='23514'?'入力内容を確認してください。':'通信または保存に失敗しました。再度お試しください。'}
async function boot(){try{const session=check(await db.auth.getSession())?.session;if(!session){gate('業務アプリでログインしてから、改善ノートを開いてください。');return}const user=check(await db.auth.getUser())?.user;if(!user){gate('ログインが必要です。');return}const p=check(await db.from('staff_profiles').select('display_name,active,role').eq('user_id',user.id).maybeSingle());if(!p?.active||p.display_name==='スタッフテスト'){gate('有効なスタッフアカウントが必要です。');return}state.user=user;state.profile=p;$('hello').textContent=`${p.display_name} さん、おつかれさま！`;$('app').hidden=false;$('gate').hidden=true;syncTabs();if(productLaunch&&!productContextUsed)startCompose();await reload();}catch{gate('接続できませんでした。業務アプリでログイン状態を確認してください。')}}
function gate(text){state.user=null;state.profile=null;state.loadSeq++;state.detailSeq++;state.reports=[];state.reactions=[];clearUrls(state.detailUrls);clearUrls(state.previewUrls);for(const d of document.querySelectorAll('dialog[open]'))d.close();$('reportForm').reset();state.files=[];state.uploads=[];state.draftId=null;productContextUsed=false;$('previews').replaceChildren();$('feed').replaceChildren();$('detailBody').replaceChildren();$('photoBody').replaceChildren();$('app').hidden=true;$('gate').hidden=false;$('gateText').textContent=text;$('loginLink').hidden=false}
function pill(value,map){return E('span','pill '+value,map[value]||value)}
function meta(r){return `${APPS[r.app]||r.app} ・ ${r.store==='all'?'店舗共通・不明':r.store}${r.sku?' ・ '+r.sku:''} ・ ${r.author_name} ・ ${fmtDate(r.created_at)}`}
function filteredQuery(){let q=db.from('team_feedback').select('*',{count:'exact'}).order('created_at',{ascending:false}).order('id',{ascending:false});if(state.view==='mine')q=q.eq('author_id',state.user.id);if(state.view==='done')q=q.eq('status','done');else q=q.neq('status','done');if($('filterKind').value)q=q.eq('kind',$('filterKind').value);if($('filterStatus').value&&$('filterStatus').value!=='done'&&state.view!=='done')q=q.eq('status',$('filterStatus').value);const raw=$('search').value.trim();if(raw){const safe=raw.replace(/[,%_\\"()*]/g,' ').trim();if(safe){const pat='*'+safe+'*';q=q.or(`title.ilike.${pat},body.ilike.${pat},sku.ilike.${pat}`)}}return q}
async function counts(){const q=db.from('team_feedback');const results=await Promise.all([q.select('id',{count:'exact',head:true}),db.from('team_feedback').select('id',{count:'exact',head:true}).in('status',['reviewing','working','verify']),db.from('team_feedback').select('id',{count:'exact',head:true}).eq('status','done')]);if(results.some(r=>r.error))return;for(const [id,r] of [['total',results[0]],['working',results[1]],['done',results[2]]])$(id).textContent=String(r.count??0)}
async function reactions(ids){if(!ids.length)return [];return check(await db.from('team_feedback_reactions').select('report_id,user_id').in('report_id',ids))||[]}
async function reload(append=false){if(!state.user)return;const seq=++state.loadSeq;const from=append?state.reports.length:0;message('pageStatus','読み込み中…');$('refresh').disabled=true;$('more').disabled=true;try{const res=await filteredQuery().range(from,from+state.limit-1);if(res.error)throw res.error;const rows=res.data||[];const votes=await reactions(rows.map(r=>r.id));if(seq!==state.loadSeq)return;state.reports=append?[...state.reports,...rows.filter(r=>!state.reports.some(x=>x.id===r.id))]:rows;state.reactions=append?[...state.reactions,...votes]:votes;state.count=res.count??state.reports.length;render();message('pageStatus');await counts()}catch(e){if(seq===state.loadSeq)message('pageStatus',readableError(e),true)}finally{if(seq===state.loadSeq){$('refresh').disabled=false;$('more').disabled=false}}}
function voteState(id){const list=state.reactions.filter(v=>v.report_id===id);return {liked:list.some(v=>v.user_id===state.user.id),count:list.length}}
function voteLabel(r,n){return `${r.kind==='bug'?'同じ症状・共感':'いいね'} ${n}`}
function voteButton(r){const v=voteState(r.id);const b=B(voteLabel(r,v.count),async()=>{b.disabled=true;try{await vote(r);render();if(state.detailId===r.id&&$('detail').open)await openDetail(r.id); }catch(e){message('pageStatus',readableError(e),true);const s=$('detailStatus');if(s){s.textContent=readableError(e);s.classList.add('error')}}finally{b.disabled=false}});b.setAttribute('aria-pressed',String(v.liked));return b}
async function vote(r){const v=voteState(r.id);if(v.liked){check(await db.from('team_feedback_reactions').delete().eq('report_id',r.id).eq('user_id',state.user.id));state.reactions=state.reactions.filter(x=>!(x.report_id===r.id&&x.user_id===state.user.id))}else{const result=await db.from('team_feedback_reactions').insert({report_id:r.id,user_id:state.user.id});if(result.error&&result.error.code!=='23505')throw result.error;state.reactions=state.reactions.filter(x=>!(x.report_id===r.id&&x.user_id===state.user.id));state.reactions.push({report_id:r.id,user_id:state.user.id})}}
function canConfirm(r){return Boolean(state.user&&state.profile?.active&&r.status==='verify'&&r.resolution?.trim())}
function confirmButton(r){const b=B('確認OK',()=>confirmReview(r,b),'primary confirm-review');b.title='改善内容に問題がなければ、改善済みにします';return b}
async function confirmReview(r,button){
 if(state.busy||!canConfirm(r))return;
 button.disabled=true;showBusy('確認結果を保存しています…');message('pageStatus');
 const inDetail=$('detail').open&&state.detailId===r.id;
 let notice='',error=false;
 try{
  const ok=check(await db.rpc('team_feedback_confirm_review',{p_report_id:r.id,p_expected_updated_at:r.updated_at}));
  if(ok!==true){notice='対応状況が変更されました。最新の内容を確認してください。';error=true;}
  else notice='確認OK！ 改善履歴に移動しました。';
  await reload();
  if(inDetail&&$('detail').open&&state.detailId===r.id)await openDetail(r.id);
 }catch(e){notice=readableError(e);error=true}
 finally{
  hideBusy();button.disabled=false;message('pageStatus',notice,error);
  if(inDetail&&$('detail').open&&state.detailId===r.id&&$('detailStatus'))message('detailStatus',notice,error);
 }
}
function canRework(r){return Boolean(state.user&&state.profile?.active&&r.status==='verify')}
function reworkButton(r){return B('再修正依頼',()=>startRework(r),'secondary rework-review')}
function startRework(r){
 if(state.busy||!canRework(r))return;
 reworkTarget={id:r.id,updated_at:r.updated_at,title:r.title};
 $('reworkTitle').textContent=r.title;$('reworkReason').value='';message('reworkStatus');
 showDialog('rework');$('reworkReason').focus()
}
$('rework').addEventListener('close',()=>{reworkTarget=null;$('reworkReason').value='';message('reworkStatus')});
$('reworkForm').addEventListener('submit',async e=>{
 e.preventDefault();if(state.busy||!state.user||!reworkTarget)return;
 const reason=$('reworkReason').value.trim();
 if(!reason||reason.length>1900){message('reworkStatus','再修正が必要な理由を入力してください（1900文字以内）。',true);return}
 const target=reworkTarget,inDetail=$('detail').open&&state.detailId===target.id;let ok=false;
 $('reworkSend').disabled=true;showBusy('再修正依頼を保存しています…');message('reworkStatus');
 try{
  ok=check(await db.rpc('team_feedback_reopen_review',{p_report_id:target.id,p_expected_updated_at:target.updated_at,p_reason:reason}))===true;
  if(!ok){message('reworkStatus','別のスタッフが対応状況を変更しました。入力した理由は残っています。必要なら理由をコピーし、画面を閉じて最新の投稿を確認してください。',true);return}
 }catch(err){message('reworkStatus',readableError(err)+' 理由は残っています。',true)}
 finally{hideBusy();$('reworkSend').disabled=false}
 if(!ok)return;
 $('rework').close();await reload();
 if(inDetail&&$('detail').open&&state.detailId===target.id)await openDetail(target.id);
 const notice='再修正依頼を保存しました。確認中に戻りました。';
 message('pageStatus',notice);if(inDetail&&$('detail').open&&$('detailStatus'))message('detailStatus',notice);
});
function render(){const root=$('feed');root.replaceChildren();if(!state.reports.length){const empty=E('div','empty');const filtered=$('filterKind').value||$('search').value.trim()||(state.view!=='done'&&$('filterStatus').value);empty.append(E('strong','',filtered?'該当する投稿はありません':state.view==='done'?'改善履歴はまだありません':'未完了の投稿はありません'),E('div','',filtered?'検索や絞り込み条件を変えてみてください。':state.view==='done'?'対応が完了した投稿がここに並びます。':'完了した投稿は改善履歴から確認できます。'));if(state.view!=='done')empty.append(B('＋ 気づきを投稿',startCompose,'primary'));root.append(empty)}for(const r of state.reports){const card=E('article','report');const top=E('div','report-top');top.append(pill(r.kind,KINDS),pill(r.status,STATES));card.append(top,E('h2','',r.title),E('div','meta',meta(r)));if(r.body)card.append(E('p','desc',r.body.length>220?r.body.slice(0,220)+'…':r.body));if(r.resolution)card.append(E('div','resolution',r.resolution.length>160?r.resolution.slice(0,160)+'…':r.resolution));const actions=E('div','actions');actions.append(voteButton(r));if(r.images?.length)actions.append(E('span','muted',`画像 ${r.images.length}枚`));actions.append(B('詳細・コメント',()=>openDetail(r.id),'action detail-link'));if(canConfirm(r))actions.append(confirmButton(r));if(canRework(r))actions.append(reworkButton(r));card.append(actions);root.append(card)}$('more').hidden=state.reports.length>=state.count}
function startCompose(){
  if(!state.user)return;
  if(!state.draftId){
    state.draftId=crypto.randomUUID();
    const app=launchParams.get('app');
    if(Object.hasOwn(APPS,app))$('targetApp').value=app;
    if(productLaunch&&!productContextUsed){
      productContextUsed=true;
      const context=new URLSearchParams(location.hash.slice(1));
      const store=context.get('store'),sku=(context.get('sku')||'').trim().slice(0,100),asin=(context.get('asin')||'').trim(),product=(context.get('product')||'').trim().slice(0,300);
      if(['HAPPYSUGAR','Akaaka','SunnyGlow'].includes(store))$('store').value=store;
      if(sku)$('sku').value=sku;
      else if(/^[A-Z0-9]{10}$/.test(asin))$('sku').value=asin;
      const lines=[];
      if(product)lines.push('商品名：'+product);
      if(/^[A-Z0-9]{10}$/.test(asin))lines.push('ASIN：'+asin);
      if(lines.length)$('body').value=lines.join('\n')+'\n\n';
    }else if(!productLaunch){
      const sku=launchParams.get('sku');
      if(sku)$('sku').value=sku.slice(0,100);
    }
  }
  showDialog('compose');$('title').focus()
}
async function cleanUploads(paths){if(paths.length)await db.storage.from(BUCKET).remove(paths)}
$('files').addEventListener('change',async()=>{const files=Array.from($('files').files||[]);if(files.length>3||files.some(f=>!MIME[f.type]||f.size>6291456||!f.size)){$('files').value='';const old=state.uploads.filter(Boolean);state.files=[];state.uploads=[];clearUrls(state.previewUrls);$('previews').replaceChildren();if(old.length)void cleanUploads(old).catch(()=>{});message('composeStatus','画像はJPEG・PNG・WebPの3枚まで、1枚6MB以下を選んでください。',true);return}const old=state.uploads.filter(Boolean);state.files=files;state.uploads=[];clearUrls(state.previewUrls);$('previews').replaceChildren();for(const f of files){const url=URL.createObjectURL(f);state.previewUrls.push(url);const img=E('img');img.src=url;img.alt='添付予定の画像';$('previews').append(img)}message('composeStatus');if(old.length)await cleanUploads(old).catch(()=>{})});
async function submitReport(e){e.preventDefault();if(state.busy||!state.user)return;const title=$('title').value.trim();if(!title){message('composeStatus','ひとことで内容を入力してください。',true);return}if(!state.draftId)state.draftId=crypto.randomUUID();const id=state.draftId;showBusy('投稿を保存しています…');$('send').disabled=true;message('composeStatus');try{const already=check(await db.from('team_feedback').select('id').eq('id',id).maybeSingle());if(already){finishPost();return}for(let i=0;i<state.files.length;i++){if(state.uploads[i])continue;const f=state.files[i],path=`${state.user.id}/${id}/${crypto.randomUUID()}.${MIME[f.type]}`;check(await db.storage.from(BUCKET).upload(path,f,{contentType:f.type,upsert:false}));state.uploads[i]=path}const data={id,author_id:state.user.id,author_name:state.profile.display_name,kind:new FormData($('reportForm')).get('kind'),app:$('targetApp').value,store:$('store').value,sku:$('sku').value.trim(),title,body:$('body').value.trim(),images:state.uploads.filter(Boolean)};const res=await db.from('team_feedback').insert(data);if(res.error){const found=await db.from('team_feedback').select('id').eq('id',id).maybeSingle();if(!found.data)throw res.error}finishPost()}catch(e){message('composeStatus',readableError(e)+' 入力内容は残っています。',true)}finally{hideBusy();$('send').disabled=false}}
function finishPost(){state.draftId=null;state.files=[];state.uploads=[];clearUrls(state.previewUrls);$('previews').replaceChildren();$('reportForm').reset();$('compose').close();state.view='all';$('filterKind').value='';$('filterStatus').value='';$('search').value='';syncTabs();void reload().then(()=>message('pageStatus','投稿ありがとう！チームに共有しました。'))}
$('reportForm').addEventListener('submit',submitReport);
function syncTabs(){document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===state.view)));const filter=$('filterStatus');if(filter.value==='done')filter.value='';filter.querySelector('option[value="done"]')?.remove();filter.hidden=state.view==='done';filter.disabled=state.view==='done'}
async function openDetail(id){if(!state.user)return;state.detailId=id;const seq=++state.detailSeq;clearUrls(state.detailUrls);const root=$('detailBody');root.replaceChildren(E('p','muted','読み込み中…'));showDialog('detail');try{const [r,comments,votes]=await Promise.all([db.from('team_feedback').select('*').eq('id',id).single(),db.from('team_feedback_comments').select('*').eq('report_id',id).order('created_at',{ascending:true}),db.from('team_feedback_reactions').select('report_id,user_id').eq('report_id',id)]).then(rr=>rr.map(check));if(seq!==state.detailSeq||!$('detail').open)return;state.reactions=state.reactions.filter(v=>v.report_id!==id).concat(votes||[]);const ix=state.reports.findIndex(x=>x.id===id);if(ix>=0){if((r.status==='done')!==(state.view==='done')){state.reports.splice(ix,1);state.count=Math.max(0,state.count-1);void reload()}else state.reports[ix]=r;}root.replaceChildren();const top=E('div','report-top');top.append(pill(r.kind,KINDS),pill(r.status,STATES));root.append(top,E('h2','',r.title),E('p','meta',meta(r)),E('p','desc',r.body||'詳しい内容の入力なし'));if(r.resolution)root.append(E('h3','','対応内容'),E('div','resolution',r.resolution));const status=E('p','status');status.id='detailStatus';status.setAttribute('role','status');if(r.images?.length){const imageWrap=E('div','previews');root.append(E('h3','','添付画像'),imageWrap);for(const [i,path] of r.images.entries()){const b=B(`画像 ${i+1} を見る`,async()=>{b.disabled=true;try{const blob=check(await db.storage.from(BUCKET).download(path));if(seq!==state.detailSeq||!$('detail').open)return;const url=URL.createObjectURL(blob);state.detailUrls.push(url);const img=E('img','photo-full');img.src=url;img.alt=`添付画像 ${i+1}`;$('photoBody').replaceChildren(img);showDialog('photo')}catch(e){status.textContent=readableError(e);status.classList.add('error')}finally{b.disabled=false}},'secondary');imageWrap.append(b)}}if(canRework(r)){const box=E('div','confirm-box');box.append(E('p','hint','実際に操作して結果を確認してください。問題が残る場合は再修正依頼を押してください。'));const choices=E('div','review-choices');if(canConfirm(r))choices.append(confirmButton(r));choices.append(reworkButton(r));box.append(choices);root.append(box)}root.append(voteButton(r),E('h3','','コメント・追加情報'));const list=E('div','comments');for(const c of comments||[]){const item=E('div','comment');item.append(E('div','meta',`${c.author_name} ・ ${fmtDate(c.created_at)}`),E('p','',c.body));list.append(item)}if(!comments?.length)list.append(E('p','muted','まだコメントはありません。'));root.append(list);const form=E('form');const label=E('label','','コメントを書く');label.htmlFor='commentInput';const input=E('textarea');input.id='commentInput';input.required=true;input.maxLength=2000;input.placeholder='追加情報や改善案を共有しよう';const send=E('button','primary','コメントを送る');send.type='submit';send.style.marginTop='8px';form.append(label,input,send);form.addEventListener('submit',async e=>{e.preventDefault();if(state.busy||!input.value.trim())return;showBusy('コメントを保存しています…');send.disabled=true;try{check(await db.from('team_feedback_comments').insert({report_id:id,author_id:state.user.id,author_name:state.profile.display_name,body:input.value.trim()}));await openDetail(id)}catch(e){status.textContent=readableError(e);status.classList.add('error')}finally{send.disabled=false;hideBusy()}});root.append(form,status);if(state.profile.role==='admin')adminControls(root,r,status);render()}catch(e){if(seq===state.detailSeq)root.replaceChildren(E('p','error',readableError(e)))}}
function addHandoffControls(box,r){
 if(r.status!=='verify')return;
 const wrap=E('div','handoff-box'),delivery=E('p','status','Chatwork通知状況を確認しています…');
 delivery.setAttribute('role','status');
 const url=new URL('./feedback.html',location.href).href;
 const draft='【改善内容の確認をお願いします】\n'+r.title+'\n改善ノートに対応内容を記載しました。実際に操作して、問題がなければ「確認OK」、問題が残っていれば「再修正依頼」を押してください。\n'+url;
 const hint=E('p','muted','自動通知が未送信の場合にのみ、手動で確認文を送信してください。');
 const result=E('p','status');result.setAttribute('role','status');
 const fallback=E('textarea');fallback.readOnly=true;fallback.hidden=true;fallback.value=draft;fallback.setAttribute('aria-label','コピー用文章');
 const copy=B('Chatwork確認文をコピー',async()=>{
  try{await navigator.clipboard.writeText(draft);result.textContent='コピーしました。';fallback.hidden=true}
  catch{fallback.hidden=false;fallback.focus();fallback.select();result.textContent='文章を選択してコピーしてください。'}
 },'secondary handoff-copy');
 copy.hidden=true;hint.hidden=true;
 const room=E('a','chatwork-link','Chatworkグループを開く');room.href='https://www.chatwork.com/#!rid392831340';room.target='_blank';room.rel='noopener noreferrer';
 const labels={sent:'Chatworkへ確認依頼を送信済み',queued:'Chatwork通知の送信待ち（詳細を開き直すと更新されます）',sending:'Chatworkへ送信中（詳細を開き直すと更新されます）',needs_setup:'Chatwork通知未送信：API認証の設定が必要です。',failed:'Chatwork通知未送信：送信設定を確認してください。',dispatch_failed:'Chatwork通知未送信：通知処理に失敗しました。',skipped:'Chatwork通知は対象外になりました。',not_queued:'自動通知の対象外（設定前の投稿など）',uncertain:'送信結果が不明です。二重送信を防ぐため、先にChatworkグループを確認してください。'};
 wrap.append(delivery,copy,hint,result,fallback,room);box.append(wrap);
 void (async()=>{let state='uncertain';try{state=check(await db.rpc('team_feedback_chatwork_delivery',{p_report_id:r.id}))||'uncertain'}catch{}delivery.textContent=labels[state]||labels.uncertain;
 if(!['sent','queued','sending'].includes(state)){copy.hidden=false;hint.hidden=false}
 })();
}
function adminControls(root,r,status){const box=E('div','admin-box');box.append(E('h3','','管理者：対応状況を更新'));addHandoffControls(box,r);const form=E('form');const label=E('label','','ステータス');label.htmlFor='adminState';const select=E('select');select.id='adminState';for(const [k,v] of Object.entries(STATES)){const op=E('option','',v);op.value=k;op.selected=k===r.status;select.append(op)}const noteLabel=E('label','','対応内容・スタッフへの返信');noteLabel.htmlFor='adminNote';const note=E('textarea');note.id='adminNote';note.value=r.resolution||'';note.maxLength=2000;note.placeholder='完了時は何が変わったかを記載';const save=E('button','primary','対応状況を保存');save.type='submit';save.style.marginTop='8px';form.append(label,select,noteLabel,note,save);form.addEventListener('submit',async e=>{e.preventDefault();if(state.busy)return;if(select.value==='done'&&!note.value.trim()){status.textContent='完了時には対応内容を入力してください。';status.classList.add('error');return}if(!window.confirm('この投稿の対応状況を更新しますか？'))return;showBusy('対応状況を保存しています…');save.disabled=true;try{const row=check(await db.from('team_feedback').update({status:select.value,resolution:note.value.trim()}).eq('id',r.id).eq('updated_at',r.updated_at).select('id').maybeSingle());if(!row)throw new Error('stale');await reload();await openDetail(r.id)}catch(e){status.textContent=e.message==='stale'?'別のスタッフが更新しました。閉じて最新情報を確認してください。':readableError(e);status.classList.add('error')}finally{hideBusy();save.disabled=false}});box.append(form);root.append(box)}
$('newReport').addEventListener('click',startCompose);$('refresh').addEventListener('click',()=>reload());$('more').addEventListener('click',()=>reload(true));document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{if(state.view!==b.dataset.view){state.view=b.dataset.view;state.reports=[];state.reactions=[];state.count=0;$('feed').replaceChildren();$('more').hidden=true;syncTabs();void reload()}}));for(const id of ['filterKind','filterStatus'])$(id).addEventListener('change',()=>reload());let timer;$('search').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>reload(),250)});document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>closeDialog(b.dataset.close)));for(const d of document.querySelectorAll('dialog'))d.addEventListener('cancel',e=>{if(state.busy)e.preventDefault()});$('detail').addEventListener('close',()=>{state.detailSeq++;state.detailId=null;clearUrls(state.detailUrls);$('detailBody').replaceChildren()});$('photo').addEventListener('close',()=>$('photoBody').replaceChildren());db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')setTimeout(()=>gate('ログインが必要です。'),0)});void boot();
