import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
const db=createClient('https://osldblrpjmcpmxmucqwo.supabase.co','sb_publishable_1UN1XO7BwV7hjCBqGldGLA_JE7VC4Sb');
const $=id=>document.getElementById(id),el=(tag,t,cls)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;if(cls)n.className=cls;return n};
const roleName=r=>r==='admin'?'管理者':'スタッフ';
let pending=null,epoch=0,working=false;
function notice(t,ok=false){$('message').textContent=t;$('message').className=ok?'notice':'error';$('message').hidden=!t}
function hide(t){epoch++;pending=null;if($('confirm').open)$('confirm').close();$('staff').replaceChildren();$('history').replaceChildren();$('app').hidden=true;$('gate').hidden=false;$('gate').textContent=t;$('busy').hidden=true}
function render(data){
 const staff=$('staff'),history=$('history');staff.replaceChildren();history.replaceChildren();
 for(const s of data.staff||[]){
  const row=el('div',undefined,'staff row'),info=el('div'),name=el('div',s.display_name,'name'),label=el('span',s.owner?'最高管理者':roleName(s.role),s.active?'tag':'tag inactive');
  info.append(name,label);if(!s.active)info.append(el('span','　利用停止中','muted'));if(s.store)info.append(el('p','リサーチ担当：'+s.store,'muted'));row.append(info);
  if(!s.protected){const controls=el('div',undefined,'controls'),select=el('select');select.setAttribute('aria-label',s.display_name+'の権限');
   for(const value of ['admin','staff']){const o=el('option',roleName(value));o.value=value;select.append(o)}select.value=s.role;const b=el('button','変更','primary');b.type='button';b.disabled=true;select.onchange=()=>{b.disabled=select.value===s.role};
   b.onclick=()=>{if(working||select.value===s.role)return;pending={user:s.user_id,name:s.display_name,old:s.role,next:select.value};$('confirmText').textContent=s.display_name+' さん：'+roleName(s.role)+' → '+roleName(select.value);$('confirmWarning').textContent=select.value==='staff'?'管理者向けの売上・広告や承認などの機能にアクセスできなくなります。':'管理者向けの売上・広告や承認などの権限が付与されます。権限管理アプリの利用権限は付与されません。';$('confirm').showModal()};controls.append(select,b);row.append(controls);
  }else row.append(el('span','変更不可','muted'));staff.append(row);
 }
 for(const h of data.history||[]){const row=el('div',undefined,'history'),time=el('time',new Date(h.changed_at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}));row.append(time,el('p',h.target_name+'：'+roleName(h.old_role)+' → '+roleName(h.new_role)),el('span','変更者：'+h.actor_name,'muted'));history.append(row)}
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
 try{const {data,error}=await db.rpc('hs_staff_permissions_set_role',{p_user_id:p.user,p_expected_role:p.old,p_role:p.next});
  const ok=await load();if(ok)notice(error?error.code==='40001'?'他の操作で権限が変更されました。最新の権限を確認してください。':'権限変更に失敗しました。現在の権限を確認してください。':data===true?'権限を変更しました。':'変更結果を確認してください。',!error&&data===true);
 }catch{if(await load().catch(()=>false))notice('通信が中断されました。再送せず現在の権限と変更履歴を確認してください。');else hide('通信が中断されました。再度開き、変更履歴を確認してください。')}
 finally{working=false;$('busy').hidden=true}
};
db.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT')hide('ログインが必要です。業務アプリからログインしてください。')});
try{const {data,error}=await db.auth.getSession();if(error||!data.session)hide('ログインが必要です。業務アプリからログインしてください。');else await load()}catch{hide('通信エラーが発生しました。業務アプリから再度開いてください。')}
