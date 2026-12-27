import { marketplace, competitorForJob, packageReference, itemReference } from './package-reference.mjs';
const cors={"Access-Control-Allow-Origin":"https://happysugar-system.github.io","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{...cors,"Cache-Control":"no-store"}});
async function fetchJson(url:string,init:RequestInit){
 const r=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw new Error('HTTP '+r.status);
 return await r.json();
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST')return reply({error:'method'},405);
 const auth=req.headers.get('Authorization')||'';
 if(!auth.startsWith('Bearer '))return reply({error:'unauthorized'},401);
 const base=Deno.env.get('SUPABASE_URL')||'',anon=Deno.env.get('SUPABASE_ANON_KEY')||'';
 const headers={apikey:anon,Authorization:auth};
 try{
  const user=await fetch(base+'/auth/v1/user',{headers,signal:AbortSignal.timeout(10000),redirect:'error'});
  if(!user.ok)return reply({error:'unauthorized'},401);
  const body=await req.json().catch(()=>null);
  if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(body?.job_id||'')||typeof body?.sku!=='string'||body.sku.length>120)return reply({error:'invalid request'},400);
  if(body.scope!=null&&!['package','item'].includes(body.scope))return reply({error:'invalid scope'},400);
  // Use the caller JWT, not a service role; staff_jobs RLS verifies the assigned staff/admin.
  const jobs=await fetchJson(base+'/rest/v1/listing_jobs?select=account_code,our_sku,source_data,checkpoint,status,stage,asin&id=eq.'+encodeURIComponent(body.job_id),{headers});
  const job=jobs.length===1?jobs[0]:null;
  if(!job)return reply({error:'access denied'},403);
  const store=String(job.account_code).toUpperCase();
  if(!['HAPPYSUGAR','AKAAKA','SUNNYGLOW'].includes(store))return reply({error:'store'},400);
  const asin=competitorForJob(job,body.sku);
  if(!asin)return reply({status:'no_reference',values:{},readOnly:true});
  const env=(n:string)=>{const v=Deno.env.get(store+'_SPAPI_'+n);if(!v)throw Error('configuration');return v.trim()};
  const token=await fetchJson('https://api.amazon.com/auth/o2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:new URLSearchParams({grant_type:'refresh_token',client_id:env('CLIENT_ID'),client_secret:env('CLIENT_SECRET'),refresh_token:env('REFRESH_TOKEN')})});
  if(typeof token.access_token!=='string'||!token.access_token)throw Error('authorization');
  const catalog=await fetchJson('https://sellingpartnerapi-fe.amazon.com/catalog/2022-04-01/items/'+asin+'?'+new URLSearchParams({marketplaceIds:marketplace,includedData:'dimensions,attributes,relationships'}),{headers:{'x-amz-access-token':token.access_token,Accept:'application/json'}});
  // Only the exact Japan ASIN and explicitly declared package measurements.
  const evidence=body.scope==='item'?itemReference(catalog,asin):packageReference(catalog,asin);
  return reply({asin,...evidence,readOnly:true});
 }catch(e){console.warn('competitor package lookup failed',e instanceof Error?e.message:'unknown');return reply({error:'reference unavailable'},502);}
});
