import {validSellerId,projectSeller} from './project.mjs';
const cors={'Access-Control-Allow-Origin':'https://happysugar-system.github.io','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:cors});
const env=(key:string)=>{const v=Deno.env.get(key);if(!v)throw Error('configuration');return v.trim()};
async function json(url:string,init:RequestInit){const res=await fetch(url,{...init,signal:AbortSignal.timeout(12000),redirect:'error'});if(!res.ok)throw Error('upstream');return await res.json()}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST')return reply({status:'method'},405);
 const auth=req.headers.get('Authorization')||'';if(!auth.startsWith('Bearer '))return reply({status:'unauthorized'},401);
 try{
  const base=env('SUPABASE_URL'),anon=env('SUPABASE_ANON_KEY'),headers={apikey:anon,Authorization:auth,'Content-Type':'application/json'};
  let user;try{user=await json(base+'/auth/v1/user',{headers})}catch{return reply({status:'unauthorized'},401)}
  if(!user?.id)return reply({status:'unauthorized'},401);
  const access=await json(base+'/rest/v1/rpc/hs_research_access',{method:'POST',headers,body:'{}'});
  if(!access||(!access.all_stores&&!access.store))return reply({status:'forbidden'},403);
  const id=(await req.json().catch(()=>null))?.sellerId;if(!validSellerId(id))return reply({status:'invalid'},400);
  const svc=env('SUPABASE_SERVICE_ROLE_KEY'),server={apikey:svc,Authorization:'Bearer '+svc,'Content-Type':'application/json'};
  const cacheUrl=base+'/rest/v1/hs_research_seller_cache',cache=await json(cacheUrl+'?'+new URLSearchParams({select:'payload,fetched_at',seller_id:'eq.'+id,expires_at:'gt.'+new Date().toISOString(),limit:'1'}),{headers:server});
  if(cache.length===1)return reply({status:cache[0].payload?'ok':'missing',seller:cache[0].payload,cached:true,fetchedAt:cache[0].fetched_at});
  const key=env('HS_RESEARCH_KEEPA_API_KEY');
  // Share existing 20/day / 3 second research budget. No storefront (+9 token) request.
  const allowed=await json(base+'/rest/v1/rpc/hs_research_take_keepa_slot',{method:'POST',headers:server,body:'{}'});
  if(allowed!==true)return reply({status:'limit'});
  const raw=await json('https://api.keepa.com/seller?'+new URLSearchParams({key,domain:'5',seller:id}),{headers:{Accept:'application/json','Accept-Encoding':'gzip'}});
  const seller=projectSeller(raw,id),now=new Date();
  const saved=await fetch(cacheUrl+'?on_conflict=seller_id',{method:'POST',headers:{...server,Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({seller_id:id,payload:seller,fetched_at:now.toISOString(),expires_at:new Date(now.getTime()+(seller?7:1)*86400000).toISOString()}),signal:AbortSignal.timeout(10000),redirect:'error'});
  if(!saved.ok)throw Error('cache write');
  return reply({status:seller?'ok':'missing',seller,cached:false,fetchedAt:now.toISOString()});
 }catch{return reply({status:'unavailable'})}
});
