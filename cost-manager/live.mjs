import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
import {receive,currentPacket,currentResults} from './ui.mjs?v=20261231-history1';
import {demo} from './demo.mjs';
import {installOriginals} from './originals-ui.mjs?v=20261231-dedup1';
import {installHistory} from './history.mjs?v=20270102-loading1';
const db=createClient('https://osldblrpjmcpmxmucqwo.supabase.co','sb_publishable_1UN1XO7BwV7hjCBqGldGLA_JE7VC4Sb');
const $=id=>document.getElementById(id);
let user=null, busy=false;
const status=s=>$('db-status').textContent=s;
let history;
const safe=()=>{history?.clear();user=null;$('auth').hidden=false;$('app').hidden=true};
async function authorize(){
 const {data:{session},error}=await db.auth.getSession();
 if(error||!session){safe();$('auth-status').textContent='業務アプリでログインしてください。';return false}
 const {data:p,error:e}=await db.from('staff_profiles').select('role,active').eq('user_id',session.user.id).maybeSingle();
 if(e||!p?.active||p.role!=='admin'){safe();$('auth-status').textContent='管理者のみ利用できます。';return false}
 user=session.user.id;$('auth').hidden=true;$('app').hidden=false;return true
}
async function list(){
 const {data,error}=await db.from('hs_cost_saved_list').select('id,label,created_at,is_test').order('created_at',{ascending:false}).limit(100);
 if(error)throw error;
 $('saved').replaceChildren(new Option('保存済み原価を開く',''),...data.map(r=>new Option((r.is_test?'【テスト】':'')+r.label+' / '+new Date(r.created_at).toLocaleString('ja-JP'),r.id)));
 $('db-load').disabled=true;
}
function sync(){ $('db-save').disabled=busy||!user||!currentPacket() }
document.addEventListener('click',()=>queueMicrotask(sync));$('file').addEventListener('change',()=>setTimeout(sync,500));
new MutationObserver(sync).observe($('source'),{childList:true,subtree:true,characterData:true});
$('saved').onchange=()=>$('db-load').disabled=!$('saved').value||busy;
function canonical(p){return Array.isArray(p)?'['+p.map(canonical).join(',')+']':p&&typeof p==='object'?'{'+Object.keys(p).sort().map(k=>JSON.stringify(k)+':'+canonical(p[k])).join(',')+'}':JSON.stringify(p)}
async function hash(p){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(p))))).map(n=>n.toString(16).padStart(2,'0')).join('')}
$('db-save').onclick=async()=>{
 if(busy||!currentPacket())return;
 busy=true;sync();status('保存中…');
 try{
  if(!await authorize())return;
  const packet=currentPacket(),digest=await hash(packet),isTest=packet===demo||packet.shipments?.every(s=>String(s.tracking).startsWith('TEST-'));
  const {data:existing,error:readError}=await db.from('hs_cost_import_batches').select('id').eq('digest',digest).maybeSingle();if(readError)throw readError;
  if(!existing){const {error}=await db.from('hs_cost_import_batches').insert({digest,packet,results:currentResults(),label:isTest?'操作テスト':(packet.asOf||'原価計算')+' 原価データ',is_test:!!isTest});if(error&&error.code!=='23505')throw error}
  await list();history.refresh();status('保存済み（重複なし）。売上反映前の確認用です。');
 }catch(e){status('保存できませんでした：'+e.message)}finally{busy=false;sync()}
};
$('db-load').onclick=async()=>{
 if(busy||!$('saved').value)return;
 busy=true;sync();$('db-load').disabled=true;status('読み込み中…');
 try{if(!await authorize())return;const {data,error}=await db.from('hs_cost_import_batches').select('packet,label,is_test').eq('id',$('saved').value).single();if(error)throw error;receive(data.packet,data.label);status('保存済み原価を読み込みました。');}
 catch(e){status('読み込みできませんでした：'+e.message)}finally{busy=false;sync();$('db-load').disabled=!$('saved').value}
};
db.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT')safe()});
history=installHistory({db,authorize});
authorize().then(ok=>{if(ok){sync();history.refresh();list().catch(e=>status('保存済み原価一覧を取得できませんでした：'+e.message))}}).catch(e=>{safe();$('auth-status').textContent='ログイン確認に失敗しました。'});

installOriginals({db,receive,authorize});
