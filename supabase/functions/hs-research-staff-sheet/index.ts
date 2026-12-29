import {BOOKS,TAB,bookFor,headerMap,plan,IMAGE_HEADER,imageFormula} from './model.mjs';
const headers={'Access-Control-Allow-Origin':'https://happysugar-system.github.io','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers});
const env=(k:string)=>{const v=Deno.env.get(k);if(!v)throw Error('configuration');return v};
async function json(url:string,init:RequestInit={}){const r=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('upstream '+r.status);return r.json()}
async function token(){const raw=JSON.parse(env('GOOGLE_CREDENTIALS_JSON')),stored=JSON.parse(env('GOOGLE_TOKEN_JSON')),c=raw.installed||raw.web;const t=await json('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:c.client_id,client_secret:c.client_secret,refresh_token:stored.refresh_token,grant_type:'refresh_token'})});if(!t.access_token)throw Error('token');return t.access_token}
const range=(s:string)=>"'"+TAB+"'!"+s;
const col=(n:number)=>{let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s};
const safe=(v:any)=>typeof v==='number'?{numberValue:v}:typeof v==='boolean'?{boolValue:v}:{stringValue:String(v)};
async function grid(g:any,b:any){const meta=await g('/'+b.id+'?fields=sheets(properties(sheetId,title,gridProperties))');const tab=meta.sheets?.find((s:any)=>s.properties.title===TAB&&s.properties.sheetId===b.sheet);if(!tab)throw Error('tab');return tab.properties.gridProperties}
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
 const body=await req.json();
 if(body.probe===true){
  if(profile.display_name!=='さち'||!access.all_stores)return reply({status:'forbidden'},403);
  const tk=await token(),g=(path:string,init:RequestInit={})=>json('https://sheets.googleapis.com/v4/spreadsheets'+path,{...init,headers:{Authorization:'Bearer '+tk,'Content-Type':'application/json'}});
  const books=await Promise.all(Object.entries(BOOKS).map(async([store,b])=>{try{const gp=await grid(g,b);const r=await g('/'+b.id+'/values/'+encodeURIComponent(range('A1:'+col(gp.columnCount-1)+'1'))+'?valueRenderOption=FORMULA');headerMap(r.values?.[0]||[]);return {store,ok:true}}catch{return {store,ok:false}}}));
  return reply({status:'probe',books});
 }
 if(!/^[0-9a-f-]{36}$/i.test(body.id||''))return reply({status:'invalid'},400);
 const row=(await rest('hs_research_candidates?'+new URLSearchParams({select:'*',id:'eq.'+body.id,owner_id:'eq.'+u.id,limit:'1'})))[0];
 if(!row)return reply({status:'forbidden'},403);
 const b=bookFor(profile,access,row.store);if(!b)return reply({status:'no_book'});
 const rows=row.research_details?.type==='variation'?await rest('hs_research_candidates?'+new URLSearchParams({select:'*',owner_id:'eq.'+u.id,store:'eq.'+row.store,'research_details->>type':'eq.variation','research_details->>variation_group':'eq.'+row.research_details.variation_group,order:'created_at.asc,id.asc',limit:'5'})):[row];
 if(rows.length>4||!rows.length||(row.research_details?.type==='variation'&&(rows.length<2||!row.research_details.variation_group)))return reply({status:'check'});
 const ids=rows.map((r:any)=>r.id);
 const ds=await rest('hs_research_dispatch?'+new URLSearchParams({select:'candidate_id,status,our_sku,jan,parent_sku,sheet_components,staff_sheet_synced_at',candidate_id:'in.('+ids.join(',')+')'}));
 if(ds.length!==rows.length||ds.some((d:any)=>d.status!=='complete'))return reply({status:'not_submitted'});
 if(ds.every((d:any)=>d.staff_sheet_synced_at))return reply({status:'synced'});
 const records=rows.map((c:any)=>({c,d:ds.find((d:any)=>d.candidate_id===c.id),image:c.research_details?.competitor_image}));if(records.some((r:any)=>!Array.isArray(r.d.sheet_components)))return reply({status:'allocation_missing'});
 const key=env('SUPABASE_SERVICE_ROLE_KEY'),sh={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'};
 const rpc=(name:string,data:unknown)=>json(base+'/rest/v1/rpc/'+name,{method:'POST',headers:sh,body:JSON.stringify(data)});
 const claim=crypto.randomUUID(),store=row.store;
 if(!await rpc('hs_research_seller_sheet_claim',{p_store:store,p_claim:claim}))return reply({status:'busy'});
 unlock=()=>rpc('hs_research_seller_sheet_release',{p_store:store,p_claim:claim});
 const tk=await token(),g=(path:string,init:RequestInit={})=>json('https://sheets.googleapis.com/v4/spreadsheets'+path,{...init,headers:{Authorization:'Bearer '+tk,'Content-Type':'application/json'}});
 const gp=await grid(g,b);if(gp.rowCount>5000||gp.columnCount>100)return reply({status:'check'});
 const data=await g('/'+b.id+'/values/'+encodeURIComponent(range('A1:'+col(gp.columnCount-1)+gp.rowCount))+'?valueRenderOption=FORMULA');
 // Reuse the existing item cache only; no extra Amazon or Keepa calls.
 for(const rec of records)if(!imageFormula(rec.c,rec.image)){
  try{const ck=JSON.stringify([String(rec.c.store).toUpperCase(),'item',rec.c.asin]);const cached=(await json(base+'/rest/v1/hs_research_amazon_cache?'+new URLSearchParams({select:'payload',cache_key:'eq.'+ck,expires_at:'gt.'+new Date().toISOString(),limit:'1'}),{headers:sh}))[0]?.payload?.items?.[0];if(cached?.asin===rec.c.asin)rec.image={asin:cached.asin,url:cached.image}}catch{/* image is optional; do not fail submission */}
 }
 const values=data.values||[],header=values[0]||[];let imageColumn=header.indexOf(IMAGE_HEADER);
 const addImageColumn=imageColumn<0&&records.some(r=>imageFormula(r.c,r.image));
 if(addImageColumn){imageColumn=gp.columnCount;header[imageColumn]=IMAGE_HEADER;}
 
 let p;try{p=plan(values,records)}catch(e){return reply({status:'check',message:(e as Error).message})}
 const requests:any[]=[];
 if(addImageColumn){
  requests.push({appendDimension:{sheetId:b.sheet,dimension:'COLUMNS',length:1}});
  requests.push({updateCells:{start:{sheetId:b.sheet,rowIndex:0,columnIndex:imageColumn},rows:[{values:[{userEnteredValue:{stringValue:IMAGE_HEADER}}]}],fields:'userEnteredValue'}});
  requests.push({updateDimensionProperties:{range:{sheetId:b.sheet,dimension:'COLUMNS',startIndex:imageColumn,endIndex:imageColumn+1},properties:{pixelSize:110},fields:'pixelSize'}});
 }
 
 if(p.last>gp.rowCount)requests.push({appendDimension:{sheetId:b.sheet,dimension:'ROWS',length:p.last-gp.rowCount}});
 // Sparse literal writes: never touch existing formula columns, checkbox, or unrelated cells.
 for(const r of p.writes)for(const c of r.cells)requests.push({updateCells:{start:{sheetId:b.sheet,rowIndex:r.row-1,columnIndex:c.column},rows:[{values:[{userEnteredValue:c.formula?{formulaValue:c.value}:safe(c.value)}]}],fields:'userEnteredValue'}});
 for(const r of p.writes)if(r.cells.some(c=>c.formula))requests.push({updateDimensionProperties:{range:{sheetId:b.sheet,dimension:'ROWS',startIndex:r.row-1,endIndex:r.row},properties:{pixelSize:100},fields:'pixelSize'}});
 if(requests.length)await g('/'+b.id+':batchUpdate',{method:'POST',body:JSON.stringify({requests})});
 // Verify every submitted row using stable markers and SKU. A retry never triggers the master / image route.
 const check=await g('/'+b.id+'/values/'+encodeURIComponent(range('A1:'+col(gp.columnCount-1+(addImageColumn?1:0))+Math.max(gp.rowCount,p.last)))+'?valueRenderOption=FORMULA');
 const replay=plan(check.values||[],records);if(replay.writes.length||p.writes.some(r=>r.cells.some(c=>String(check.values?.[r.row-1]?.[c.column]??'')!==String(c.value))))return reply({status:'check',message:'readback'});
 const patch=await fetch(base+'/rest/v1/hs_research_dispatch?candidate_id=in.('+ids.join(',')+')',{method:'PATCH',headers:{...sh,Prefer:'return=minimal'},body:JSON.stringify({staff_sheet_synced_at:new Date().toISOString(),staff_sheet_message:'スタッフブック同期完了'}),redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!patch.ok)return reply({status:'retry'});
 return reply({status:'synced',count:ids.length});
 }catch{return reply({status:'retry'})}finally{if(unlock)try{await unlock()}catch{}}
});
