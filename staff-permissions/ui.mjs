import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
const db=createClient('https://osldblrpjmcpmxmucqwo.supabase.co','sb_publishable_1UN1XO7BwV7hjCBqGldGLA_JE7VC4Sb');
const $=id=>document.getElementById(id),el=(tag,t,cls)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;if(cls)n.className=cls;return n};
const roleName=r=>r==='admin'?'管理者':'スタッフ';
const scopeName=s=>({all:'全店舗・全員（承認可）',none:'未設定',HAPPYSUGAR:'HAPPYSUGAR・本人のみ',Akaaka:'Akaaka・本人のみ',SunnyGlow:'SunnyGlow・本人のみ'}[s]||'未設定');
let pending=null,epoch=0,working=false;
function notice(t,ok=false){$('message').textContent=t;$('message').className=ok?'notice':'error';$('message').hidden=!t}
function hide(t){epoch++;pending=null;if($('confirm').open)$('confirm').close();$('staff').replaceChildren();$('history').replaceChildren();$('app').hidden=true;$('gate').hidden=false;$('gate').textContent=t;$('busy').hidden=true}
function render(data){
 const staff=$('staff'),history=$('history');staff.replaceChildren();history.replaceChildren();
 for(const s of data.staff||[]){
  const row=el('div',undefined,'staff row'),info=el('div'),name=el('div',s.display_name,'name'),label=el('span',s.owner?'最高管理者':roleName(s.role),s.active?'tag':'tag inactive');
  info.append(name,label);if(!s.active)info.append(el('span','　利用停止中','muted'));info.append(el('p','リサーチ：'+scopeName(s.research_scope),'muted'));row.append(info);
  if(!s.protected){const controls=el('div',undefined,'controls'),select=el('select');select.setAttribute('aria-label',s.display_name+'の権限');
   for(const value of ['admin','staff']){const o=el('option',roleName(value));o.value=value;select.append(o)}select.value=s.role;const b=el('button','変更','primary');b.type='button';b.disabled=true;select.onchange=()=>{b.disabled=select.value===s.role};
   b.onclick=()=>{if(working||select.value===s.role)return;pending={kind:'role',user:s.user_id,name:s.display_name,old:s.role,next:select.value};$('confirmText').textContent=s.display_name+' さん：'+roleName(s.role)+' → '+roleName(select.value);$('confirmWarning').textContent=select.value==='staff'?'管理者向けの売上・広告や承認などの機能にアクセスできなくなります。':'管理者向けの売上・広告や承認などの権限が付与されます。権限管理アプリの利用権限は付与されません。';$('confirm').showModal()};controls.append(select,b);row.append(controls);
   const research=el('div',undefined,'controls research-controls'),title=el('span','リサーチ権限','control-label'),scope=el('select'),save=el('button','変更','primary');scope.setAttribute('aria-label',s.display_name+'のリサーチ権限');const old=s.research_scope||'none';for(const value of [...(old==='none'?['none']:[]),'HAPPYSUGAR','Akaaka','SunnyGlow','all']){const o=el('option',scopeName(value));o.value=value;scope.append(o)}scope.value=old;save.type='button';save.disabled=true;scope.onchange=()=>{save.disabled=scope.value===old||scope.value==='none'};save.onclick=()=>{if(working||save.disabled)return;pending={kind:'research',user:s.user_id,name:s.display_name,old,next:scope.value};$('confirmText').textContent=s.display_name+' さん：'+scopeName(old)+' → '+scopeName(scope.value);$('confirmWarning').textContent='リサーチだけ変更します。登録・売上・在庫などの共通業務権限は変わりません。'+(scope.value==='all'?' 全員の候補・目標・承認・却下管理が利用可能になります。':' 過去の本人の候補はそのまま残ります。');$('confirm').showModal()};research.append(title,scope,save);row.append(research);
  }else row.append(el('span','変更不可','muted'));staff.append(row);
 }
 for(const h of [...(data.history||[]),...(data.research_history||[])].sort((a,b)=>new Date(b.changed_at)-new Date(a.changed_at)).slice(0,50)){const row=el('div',undefined,'history'),time=el('time',new Date(h.changed_at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}));row.append(time,el('p',h.target_name+'：'+(h.old_scope?'リサーチ '+scopeName(h.old_scope)+' → '+scopeName(h.new_scope):roleName(h.old_role)+' → '+roleName(h.new_role))),el('span','変更者：'+h.actor_name,'muted'));history.append(row)}
 if(!history.children.length)history.append(el('p','変更履歴はありません。','muted'));
}
async function load(){
 const key=++epoch;
 const {data,error}=await db.rpc('hs_staff_permissions_list');
 if(key!==epoch)return false;
 if(error||!data){hide(error?.code==='42501'?'権限管理アプリを利用できるのは最高管理者のみです。':'権限情報を取得できませんでした。業務アプリから再度開いてください。');return false}
 render(data);$('gate').hidden=true;$('app').hidden=false;return true;
}
$('refresh').onclick=async()=>{if(working)return;notice('');$('refresh').disabled=true;try{await load()}catch{hide('通信エラーが発生しました。再度開いてください。')}finally{$('refresh').disabled=false}};
$('cancel').onclick=()=>{$('confirm').close();pending=null};
$('confirm').addEventListener('cancel',()=>{pending=null});
$('save').onclick=async()=>{
 if(working||!pending)return;const p=pending;pending=null;$('confirm').close();working=true;$('busy').hidden=false;notice('');
 try{const {data,error}=await (p.kind==='research'?db.rpc('hs_staff_permissions_set_research',{p_user_id:p.user,p_expected_scope:p.old,p_scope:p.next}):db.rpc('hs_staff_permissions_set_role',{p_user_id:p.user,p_expected_role:p.old,p_role:p.next}));
  const ok=await load();if(ok)notice(error?error.code==='40001'?'他の操作で権限が変更されました。最新の権限を確認してください。':'権限変更に失敗しました。現在の権限を確認してください。':data===true?'権限を変更しました。':'変更結果を確認してください。',!error&&data===true);
 }catch{if(await load().catch(()=>false))notice('通信が中断されました。再送せず現在の権限と変更履歴を確認してください。');else hide('通信が中断されました。再度開き、変更履歴を確認してください。')}
 finally{working=false;$('busy').hidden=true}
};
db.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT')hide('ログインが必要です。業務アプリからログインしてください。')});
try{const {data,error}=await db.auth.getSession();if(error||!data.session)hide('ログインが必要です。業務アプリからログインしてください。');else await load()}catch{hide('通信エラーが発生しました。業務アプリから再度開いてください。')}
