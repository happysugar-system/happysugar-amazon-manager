import {feeRequest,feeProjection} from './fees.mjs';
import { requestInput,amazonUrl,project } from './catalog.mjs';
const cors={'Access-Control-Allow-Origin':'https://happysugar-system.github.io','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:cors});
const env=(key:string)=>{const v=Deno.env.get(key);if(!v)throw Error('configuration');return v.trim()};
async function json(url:string,init:RequestInit){
 const res=await fetch(url,{...init,signal:AbortSignal.timeout(14000),redirect:'error'});
 if(!res.ok){const e=new Error('upstream '+res.status);(e as any).status=res.status;throw e}
 return await res.json();
}
const tokens=new Map<string,{value:string,until:number}>();
async function token(store:string){
 const cached=tokens.get(store);if(cached&&Date.now()<cached.until)return cached.value;
 const p=store+'_SPAPI_';
 const t=await json('https://api.amazon.com/auth/o2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',client_id:env(p+'CLIENT_ID'),client_secret:env(p+'CLIENT_SECRET'),refresh_token:env(p+'REFRESH_TOKEN')})});
 if(typeof t.access_token!=='string'||!t.access_token)throw Error('token unavailable');
 tokens.set(store,{value:t.access_token,until:Date.now()+Math.max(0,Math.min(3500,Number(t.expires_in||0)-60))*1000});
 return t.access_token;
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST')return reply({error:'method'},405);
 const auth=req.headers.get('Authorization')||'';
 if(!auth.startsWith('Bearer '))return reply({error:'unauthorized'},401);
 try{
  const base=env('SUPABASE_URL'),anon=env('SUPABASE_ANON_KEY');
  const headers={apikey:anon,Authorization:auth};
  let user;
  try{user=await json(base+'/auth/v1/user',{headers})}catch{return reply({error:'unauthorized'},401)}
  if(typeof user.id!=='string')return reply({error:'unauthorized'},401);
  const staff=await json(base+'/rest/v1/staff_profiles?select=active,display_name&user_id=eq.'+encodeURIComponent(user.id),{headers});
  if(staff.length!==1||!staff[0].active||staff[0].display_name==='スタッフテスト')return reply({error:'forbidden'},403);
  const input=requestInput(await req.json().catch(()=>null));if(!input)return reply({error:'invalid request'},400);
  const key=JSON.stringify(input.kind==='fees'?[input.store,input.kind,input.query,input.price]:[input.store,input.kind,input.query]);
  const svc=env('SUPABASE_SERVICE_ROLE_KEY'),server={apikey:svc,Authorization:'Bearer '+svc,'Content-Type':'application/json'};
  const cacheUrl=base+'/rest/v1/hs_research_amazon_cache';
  const cache=await json(cacheUrl+'?'+new URLSearchParams({select:'payload,fetched_at',cache_key:'eq.'+key,expires_at:'gt.'+new Date().toISOString(),limit:'1'}),{headers:server});
  if(cache.length===1)return reply({...cache[0].payload,fetchedAt:cache[0].fetched_at,cached:true});
  // Atomic global research budget. Existing registration and sales jobs are untouched.
  const allowed=await json(base+'/rest/v1/rpc/hs_research_take_amazon_slot',{method:'POST',headers:server,body:'{}'});
  if(allowed!==true)return reply({error:'limit',message:'検索間隔または本日のリサーチ上限に達しました。時間をおいて再試行してください。'},429);
  const access=await token(input.store);
  let raw;
  try{raw=await json(amazonUrl(input),{headers:{'x-amz-access-token':access,Accept:'application/json',...(input.kind==='fees'?{'Content-Type':'application/json'}:{})},...(input.kind==='fees'?{method:'POST',body:JSON.stringify(feeRequest(input.query,input.price))}:{})})}catch(e){if((e as any).status===401)tokens.delete(input.store);throw e;}
  const payload=input.kind==='fees'?feeProjection(raw,input.query,input.price):project(input.kind,raw,input.query),now=new Date(),ttl=input.kind==='offers'?3600:21600;
  const saved=await fetch(cacheUrl+'?on_conflict=cache_key',{method:'POST',headers:{...server,Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({cache_key:key,payload,fetched_at:now.toISOString(),expires_at:new Date(now.getTime()+ttl*1000).toISOString()}),signal:AbortSignal.timeout(10000),redirect:'error'});
  if(!saved.ok)throw Error('cache write failed');
  return reply({...payload,fetchedAt:now.toISOString(),cached:false});
 }catch(e){const status=(e as any)?.status;console.warn('research read failed',status||'internal');return reply({error:status===429?'limit':status===403?'amazon permission':'unavailable'},status===429?429:502)}
});
