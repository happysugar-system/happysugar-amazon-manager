import {BOOKS,TAB,bookFor,plan,legacySellers} from './model.mjs';
const headers={'Access-Control-Allow-Origin':'https://happysugar-system.github.io','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers});
const env=(k:string)=>{const v=Deno.env.get(k);if(!v)throw Error('config');return v};
async function json(url:string,init:RequestInit={}){const r=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('upstream '+r.status);return r.json()}
async function token(){const raw=JSON.parse(env('GOOGLE_CREDENTIALS_JSON')),stored=JSON.parse(env('GOOGLE_TOKEN_JSON')),c=raw.installed||raw.web;const t=await json('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:c.client_id,client_secret:c.client_secret,refresh_token:stored.refresh_token,grant_type:'refresh_token'})});if(!t.access_token)throw Error('token');return t.access_token}
const range=(s:string)=>"'"+TAB+"'!"+s;
async function sheetRead(g:any,b:any){const meta=await g('/'+b.id+'?fields=sheets(properties(sheetId,title,gridProperties))');const tab=meta.sheets?.find((s:any)=>s.properties.title===TAB&&s.properties.sheetId===b.sheet);if(!tab)throw Error('tab');const max=tab.properties.gridProperties.rowCount;if(max>20000||max<1)throw Error('grid');const read=await g('/'+b.id+'/values/'+encodeURIComponent(range('A1:H'+max))+'?valueRenderOption=FORMULA');return {rows:read.values||[],max}}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers});if(req.method!=='POST')return reply({status:'method'},405);
 let unlock:null|(()=>Promise<unknown>)=null;
 try{
 const base=env('SUPABASE_URL'),anon=env('SUPABASE_ANON_KEY'),auth=req.headers.get('Authorization')||'';
 if(!auth.startsWith('Bearer '))return reply({status:'unauthorized'},401);
 const h={apikey:anon,Authorization:auth,'Content-Type':'application/json'};let u;
 try{u=await json(base+'/auth/v1/user',{headers:h})}catch{return reply({status:'unauthorized'},401)}
 const rest=(path:string,options:RequestInit={})=>json(base+'/rest/v1/'+path,{...options,headers:{...h,...options.headers}});
 const profile=(await rest('staff_profiles?select=active,display_name&user_id=eq.'+u.id))[0];
 const access=await rest('rpc/hs_research_access',{method:'POST',body:'{}'});
 if(!profile?.active||!access||(!access.store&&!access.all_stores))return reply({status:'forbidden'},403);
 const body=await req.json(),b=bookFor(profile,access);
 // A read-only administrator check; no seller data is returned.
 if(body.probe===true){
 if(profile.display_name!=='さち'||!access.all_stores)return reply({status:'forbidden'},403);
 const tk=await token(),g=(path:string,init:RequestInit={})=>json('https://sheets.googleapis.com/v4/spreadsheets'+path,{...init,headers:{Authorization:'Bearer '+tk,'Content-Type':'application/json'}});
 const result=await Promise.all(Object.entries(BOOKS).map(async ([store,book])=>{try{const {rows}=await sheetRead(g,book);const header=rows[0]||[];return {store,ok:header[1]==='ブランド名'&&header[2]==='レジリエンスストア'&&header[4]==='会社名'&&header[5]==='代表者名'}}catch{return {store,ok:false}}}));
 return reply({status:'probe',books:result});
 }
 if(body.action==='list_legacy'){
  const target=profile.display_name==='さち'&&access.all_stores&&Object.hasOwn(BOOKS,body.store)?BOOKS[body.store]:b;
  if(!target)return reply({status:'no_book'});
  const tk=await token(),g=(path:string,init:RequestInit={})=>json('https://sheets.googleapis.com/v4/spreadsheets'+path,{...init,headers:{Authorization:'Bearer '+tk,'Content-Type':'application/json'}});
  const {rows}=await sheetRead(g,target);
  return reply({status:'legacy',rows:legacySellers(rows)});
 }
 if(!b)return reply({status:'no_book'});
 if(!/^[0-9a-f-]{36}$/i.test(body.id||''))return reply({status:'invalid'},400);
 const row=(await rest('hs_research_sellers?'+new URLSearchParams({select:'*',id:'eq.'+body.id,owner_id:'eq.'+u.id,limit:'1'})))[0];
 if(!row)return reply({status:'forbidden'},403);
 const key=env('SUPABASE_SERVICE_ROLE_KEY'),sh={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'};
 const rpc=(name:string,data:unknown)=>json(base+'/rest/v1/rpc/'+name,{method:'POST',headers:sh,body:JSON.stringify(data)});
 const claim=crypto.randomUUID(),store=String(access.store);
 if(!await rpc('hs_research_seller_sheet_claim',{p_store:store,p_claim:claim}))return reply({status:'busy'});
 unlock=()=>rpc('hs_research_seller_sheet_release',{p_store:store,p_claim:claim});
 const fresh=(await rest('hs_research_sellers?'+new URLSearchParams({select:'*',id:'eq.'+body.id,owner_id:'eq.'+u.id,limit:'1'})))[0];if(!fresh)return reply({status:'forbidden'},403);
 const tk=await token(),g=(path:string,init:RequestInit={})=>json('https://sheets.googleapis.com/v4/spreadsheets'+path,{...init,headers:{Authorization:'Bearer '+tk,'Content-Type':'application/json'}});
 const {rows,max}=await sheetRead(g,b);
 let p;try{p=plan(rows,fresh)}catch(e){return reply({status:'check',reason:(e as Error).message})}
 if(p.row>max)return reply({status:'full'});
 const write=[...p.header,{range:'B'+p.row+':H'+p.row,values:[p.values]}].map(x=>({...x,range:range(x.range)}));
 await g('/'+b.id+'/values:batchUpdate',{method:'POST',body:JSON.stringify({valueInputOption:'RAW',data:write})});
 const verified=await g('/'+b.id+'/values/'+encodeURIComponent(range('B'+p.row+':H'+p.row))+'?valueRenderOption=UNFORMATTED_VALUE');
 if(JSON.stringify(verified.values?.[0])!==JSON.stringify(p.values))return reply({status:'check',reason:'readback'});
 return reply({status:'synced',store,row:p.row});
 }catch{return reply({status:'retry'})}finally{if(unlock)try{await unlock()}catch{}}
});
