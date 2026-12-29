import {makeTestData} from './model.mjs';
const cors={'Access-Control-Allow-Origin':'https://happysugar-system.github.io','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:cors});
const env=(k:string)=>{const v=Deno.env.get(k);if(!v)throw Error('configuration');return v.trim()};
async function request(url:string,init:RequestInit={}){const r=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('request '+r.status);const t=await r.text();return t?JSON.parse(t):null}
async function token(){const raw=JSON.parse(env('GOOGLE_CREDENTIALS_JSON')),stored=JSON.parse(env('GOOGLE_TOKEN_JSON')),c=raw.installed||raw.web;const t=await request('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:c.client_id,client_secret:c.client_secret,refresh_token:stored.refresh_token,grant_type:'refresh_token'})});if(!t.access_token)throw Error('oauth');return t.access_token}
const canonical=(x:any):string=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canonical).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
const check=(v:any,m:string)=>{if(!v)throw Error(m)};
const allowedTitle=(s:string)=>/^HAPPYSUGAR QA ONLY - [0-9a-f-]{36}$/.test(s);
const sheetRange=(name:string)=>"'"+name.replaceAll("'","''")+"'!A1:AZ100";
function normalize(rows:any[][]){const a=(rows||[]).map(r=>{const x=Array.from(r||[],v=>v??'');while(x.length&&x.at(-1)==='')x.pop();return x});while(a.length&&!a.at(-1)?.length)a.pop();return a}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST')return reply({status:'method'},405);
 let stage='認証確認';
 let sr:any=null,run:any=null,g:any=null,book:any=null;
 // Cleanup only the designated QA-only workbook, with exact title and verified range bounds.
 async function cleanup(){
  if(!run||!sr)return {db:false,sheets:false,reusable:false};
  let sheets=!run.book_id;
  if(run.book_id){
   if(!g){const tk=await token(),h={Authorization:'Bearer '+tk,'Content-Type':'application/json'};g=(p:string,i:RequestInit={})=>request('https://sheets.googleapis.com/v4/spreadsheets'+p,{...i,headers:{...h,...i.headers}})}
   check(book?.book_id===run.book_id&&book?.book_title===run.book_title&&allowedTitle(run.book_title)&&/^[a-zA-Z0-9_-]+$/.test(run.book_id),'QAファイル識別');
   const id=run.book_id,meta=await g('/'+id+'?fields=spreadsheetId,properties(title),sheets(properties(title,gridProperties))');
   check(meta.spreadsheetId===id&&meta.properties.title===run.book_title,'QAファイル識別不一致');
   const expected=Object.keys(makeTestData(run.run_id).tabs);
   check(meta.sheets.length===expected.length&&meta.sheets.every((s:any)=>expected.includes(s.properties.title)),'QAタブ不一致');
   const ranges=meta.sheets.map((s:any)=>{check(s.properties.gridProperties.rowCount===100&&s.properties.gridProperties.columnCount===52,'QAシート範囲不一致');return sheetRange(s.properties.title)});
   await g('/'+id+'/values:batchClear',{method:'POST',body:JSON.stringify({ranges})});
   const read=await g('/'+id+'/values:batchGet?'+new URLSearchParams(ranges.map((r:string)=>['ranges',r])));
   check(read.valueRanges.length===ranges.length&&read.valueRanges.every((r:any)=>normalize(r.values||[]).length===0),'QAシート削除確認失敗');
   sheets=true;

  }
  await sr('hs_research_qa_runs?run_id=eq.'+run.run_id,{method:'DELETE'});
  const left=await sr('hs_research_qa_runs?select=run_id&run_id=eq.'+run.run_id);
  return {db:Array.isArray(left)&&left.length===0,sheets,reusable:sheets};
 }
 try{
  const base=env('SUPABASE_URL'),anon=env('SUPABASE_ANON_KEY'),auth=req.headers.get('Authorization')||'';
  if(!auth.startsWith('Bearer '))return reply({status:'unauthorized'},401);
  const h={apikey:anon,Authorization:auth,'Content-Type':'application/json'};
  let user;try{user=await request(base+'/auth/v1/user',{headers:h})}catch{return reply({status:'unauthorized'},401)}
  const r=(p:string,i:RequestInit={})=>request(base+'/rest/v1/'+p,{...i,headers:{...h,...i.headers}});
  const profile=(await r('staff_profiles?select=active,display_name,role&user_id=eq.'+encodeURIComponent(user.id)))[0];
  const access=await r('rpc/hs_research_access',{method:'POST',body:'{}'});
  if(!profile?.active||profile.display_name!=='さち'||profile.role!=='admin'||access?.all_stores!==true)return reply({status:'forbidden'},403);
  const b=await req.json();if(!['run','cleanup'].includes(b.action)||Object.keys(b).length!==1)return reply({status:'invalid'},400);
  const key=env('SUPABASE_SERVICE_ROLE_KEY'),sh={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',Prefer:'return=representation'};
  sr=(p:string,i:RequestInit={})=>request(base+'/rest/v1/'+p,{...i,headers:{...sh,...i.headers}});
  book=(await sr('hs_research_qa_book?select=book_id,book_title&lock_key=eq.1'))[0];
  check(book?.book_id&&allowedTitle(book.book_title),'QA専用ブック設定');
  const existing=(await sr('hs_research_qa_runs?select=*&lock_key=eq.1'))[0];
  if(existing){
   if(b.action==='cleanup'&&Date.now()-Date.parse(existing.started_at)>300000){run=existing;stage='前回テストの削除';const clean=await cleanup();return reply({status:clean.db&&clean.sheets?'cleaned':'cleanup_required',cleanup:clean})}
   return reply({status:'busy',message:'前回のテストが残っています。5分以上経過してからテストデータ削除を実行してください。'});
  }
  if(b.action==='cleanup')return reply({status:'cleaned',cleanup:{db:true,sheets:true,reusable:true}});
  stage='QAロック取得';const id=crypto.randomUUID(),book_title=book.book_title;
  try{run=(await sr('hs_research_qa_runs',{method:'POST',body:JSON.stringify({lock_key:1,run_id:id,book_title})}))[0]}catch{return reply({status:'busy',message:'別のテストが実行中です。'})}
  check(run?.run_id===id,'QAロック確認');
  stage='単品・セット・バリエーション発番';const data=makeTestData(id),payload={records:data.records,results:data.results};
  stage='Supabase QA保存・読み戻し';
  await sr('hs_research_qa_runs?run_id=eq.'+id,{method:'PATCH',body:JSON.stringify({payload})});
  const dbrow=(await sr('hs_research_qa_runs?select=payload&run_id=eq.'+id))[0];
  check(canonical(dbrow?.payload)===canonical(JSON.parse(JSON.stringify(payload))),'DB読み戻し不一致');
  stage='Google QA専用ブックの空欄確認';
  const tk=await token(),gh={Authorization:'Bearer '+tk,'Content-Type':'application/json'};
  g=(p:string,i:RequestInit={})=>request('https://sheets.googleapis.com/v4/spreadsheets'+p,{...i,headers:{...gh,...i.headers}});
  const names=Object.keys(data.tabs),meta=await g('/'+book.book_id+'?fields=spreadsheetId,properties(title),sheets(properties(title,gridProperties))');
  check(meta.spreadsheetId===book.book_id&&meta.properties.title===book_title&&meta.sheets.length===names.length&&meta.sheets.every((s:any)=>names.includes(s.properties.title)&&s.properties.gridProperties.rowCount===100&&s.properties.gridProperties.columnCount===52),'QAブック設定不一致');
  const blank=await g('/'+book.book_id+'/values:batchGet?'+new URLSearchParams(names.map(name=>['ranges',sheetRange(name)])));
  check(blank.valueRanges.length===names.length&&blank.valueRanges.every((x:any)=>normalize(x.values||[]).length===0),'空欄でないQAブックを保護');
  run.book_id=book.book_id;
  await sr('hs_research_qa_runs?run_id=eq.'+id,{method:'PATCH',body:JSON.stringify({book_id:run.book_id})});
  stage='スタッフブック・商品マスター・画像外注・リンクアップ QA書込み';
  const batches=names.map(name=>({range:sheetRange(name),values:data.tabs[name].map(r=>Array.from(r,v=>{if(v instanceof Date)return v.toISOString();const x=v??'';check(['string','number','boolean'].includes(typeof x),'QAセル形式');return x}))}));
  await g('/'+run.book_id+'/values:batchUpdate',{method:'POST',body:JSON.stringify({valueInputOption:'RAW',data:batches})});
  stage='Google QAブック読み戻し';
  const checkRows=await g('/'+run.book_id+'/values:batchGet?'+new URLSearchParams([...names.map(name=>['ranges',sheetRange(name)]),['valueRenderOption','UNFORMATTED_VALUE']]));
  check(checkRows.valueRanges.length===batches.length,'Google読み戻し範囲数不一致');for(const [i,x] of batches.entries()){stage='Google QA読み戻し：'+names[i];check(canonical(normalize(x.values))===canonical(normalize(checkRows.valueRanges[i].values||[])),'Google読み戻し不一致')}
  stage='QAデータ削除';const clean=await cleanup();
  return reply({status:clean.db&&clean.sheets?'complete':'cleanup_required',results:data.results,source:data.source,verifiedTabs:names.length,cleanup:clean});
 }catch(e){
  // Never return internal exceptions or credentials. If a known QA book exists, clean it.
  let clean={db:false,sheets:false,reusable:false};if(run)try{clean=await cleanup()}catch{}
  return reply({status:'failed',stage,cleanup:clean,message:'テストが完了しませんでした。削除が未確認の場合は5分後にテストデータ削除を実行してください。'});
 }
});
