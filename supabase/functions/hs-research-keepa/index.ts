import {keepaUrl,keepaProjection} from './keepa.mjs';
const cors={'Access-Control-Allow-Origin':'https://happysugar-system.github.io','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:cors});
const env=(k:string)=>Deno.env.get(k)?.trim()||'';
async function json(url:string,init:RequestInit){const r=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('upstream');return r.json();}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST')return reply({status:'method'},405);
 try{
 const base=env('SUPABASE_URL'),anon=env('SUPABASE_ANON_KEY'),auth=req.headers.get('Authorization')||'';
 if(!auth.startsWith('Bearer '))return reply({status:'unauthorized'},401);
 const headers={apikey:anon,Authorization:auth};
 let user;try{user=await json(base+'/auth/v1/user',{headers})}catch{return reply({status:'unauthorized'},401)}
 const staff=await json(base+'/rest/v1/staff_profiles?select=active,display_name&user_id=eq.'+encodeURIComponent(user.id),{headers});
 if(staff.length!==1||!staff[0].active||staff[0].display_name==='スタッフテスト')return reply({status:'forbidden'},403);
 const {asin}=await req.json();if(typeof asin!=='string'||!(/^[A-Z0-9]{10}$/).test(asin))return reply({status:'invalid'},400);
 const svc=env('SUPABASE_SERVICE_ROLE_KEY'),server={apikey:svc,Authorization:'Bearer '+svc,'Content-Type':'application/json'};
 const key=JSON.stringify(['KEEPA-JP','screen-v1',asin]),cacheUrl=base+'/rest/v1/hs_research_amazon_cache';
 const cache=await json(cacheUrl+'?'+new URLSearchParams({select:'payload,fetched_at',cache_key:'eq.'+key,expires_at:'gt.'+new Date().toISOString(),limit:'1'}),{headers:server});
 if(cache.length===1)return reply({status:cache[0].payload.data?'ok':'unavailable',data:cache[0].payload.data,fetchedAt:cache[0].fetched_at,cached:true});
 const cfg=await json(base+'/rest/v1/hs_research_auto_settings?select=keepa_enabled&id=eq.1',{headers:server});
 const apiKey=env('HS_RESEARCH_KEEPA_API_KEY');
 if(!cfg[0]?.keepa_enabled||!apiKey)return reply({status:'disabled'});
 if(await json(base+'/rest/v1/rpc/hs_research_take_keepa_slot',{method:'POST',headers:server,body:'{}'})!==true)return reply({status:'limit'});
 const raw=await json(keepaUrl(apiKey,[asin]),{headers:{Accept:'application/json','Accept-Encoding':'gzip'}});
 if(!Array.isArray(raw.products))return reply({status:'unavailable'});
 const now=new Date(),data=raw.products.map((p:any)=>keepaProjection(p,[asin],now.getTime())).find(Boolean)||null;
 await jsonCache(cacheUrl,server,{cache_key:key,payload:{data},fetched_at:now.toISOString(),expires_at:new Date(now.getTime()+86400000).toISOString()});
 return reply({status:data?'ok':'unavailable',data,fetchedAt:now.toISOString(),cached:false});
 }catch{return reply({status:'unavailable'})}
});
async function jsonCache(url:string,headers:Record<string,string>,row:unknown){const r=await fetch(url+'?on_conflict=cache_key',{method:'POST',headers:{...headers,Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(row),redirect:'error',signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('cache');}
