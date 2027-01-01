import {STORES,desiredMonths,normalize,selectJob} from './model.mjs';
const base=Deno.env.get('SUPABASE_URL')!,key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,sp='https://sellingpartnerapi-fe.amazon.com',mp='A1VC38T7YXB528',table='hs_sales_staff_monthly_cache';
const auth={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'};
const now=()=>new Date().toISOString(), later=(m:number)=>new Date(Date.now()+m*60000).toISOString();
const today=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
function safe(e:unknown){const s=e instanceof Error?e.message:'UNKNOWN';return /^[A-Z0-9_]{1,65}$/.test(s)?s:'SYNC_FAILED'}
async function request(url:string,init:RequestInit={}){const r=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error('HTTP_'+r.status);return r}
async function json(url:string,init:RequestInit={}){return (await request(url,init)).json()}
async function db(path:string,method='GET',body?:unknown){return json(base+'/rest/v1/'+path,{method,headers:{...auth,Prefer:'return=representation'},...(body===undefined?{}:{body:JSON.stringify(body)})})}
async function access(account:string){const env=(s:string)=>{const v=Deno.env.get(account+'_SPAPI_'+s);if(!v)throw Error('MISSING_'+s);return v.trim()};const x=await json('https://api.amazon.com/auth/o2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',client_id:env('CLIENT_ID'),client_secret:env('CLIENT_SECRET'),refresh_token:env('REFRESH_TOKEN')})});if(!x.access_token)throw Error('NO_TOKEN');return {'x-amz-access-token':x.access_token,Accept:'application/json'}}
async function download(url:string,gzip:boolean){const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password||!u.hostname.endsWith('.amazonaws.com'))throw Error('INVALID_DOWNLOAD_URL');const r=await request(u.href);return new Response(gzip?r.body!.pipeThrough(new DecompressionStream('gzip')):r.body).json()}
const reply=(x:unknown,status=200)=>Response.json(x,{status});
Deno.serve(async req=>{
 if(req.method!=='POST')return reply({error:'method'},405);
 const token=req.headers.get('x-sales-sync-token')??'';
 if(!/^[a-f0-9]{64}$/.test(token))return reply({error:'unauthorized'},401);
 try{if(await db('rpc/hs_sales_sync_authorized','POST',{p_token:token})!==true)return reply({error:'unauthorized'},401)}catch{return reply({error:'auth_unavailable'},503)}
 const body=await req.json().catch(()=>({})),account=body.account;
 if(!STORES.includes(account))return reply({error:'input'},400);
 let path='',claimed='',reportId:string|null=null,diagnostic:unknown=null;
 try{
  const wanted=desiredMonths(today());if(!wanted.length)return reply({status:'cached'});
  // Existing rolling sync has priority; do not add traffic while it is in progress or recently rate-limited.
  const legacy=await db('hs_sales_business_review_cache?account_code=eq.'+account+'&select=status,error_code,checked_at&checked_at=gte.'+encodeURIComponent(new Date(Date.now()-10*60000).toISOString()));
  if(legacy.some((x:any)=>['creating','reading'].includes(x.status)||x.error_code==='HTTP_429'))return reply({status:'legacy_busy'});
  const jobs=await db(table+'?account_code=eq.'+account+'&data_from=gte.'+wanted.at(-1)!.from+'&select=data_from,data_to,status,report_id,attempts,checked_at,next_attempt_at,error_code');
  // Crash/retry safety: a create with unknown outcome is held for manual review; a reading lease can only be resumed by an operator.
  const pick=selectJob(wanted,jobs,Date.now());if(!pick)return reply({status:'cached_or_waiting'});
  const {w,j}=pick;
  path=table+'?account_code=eq.'+account+'&data_from=eq.'+w.from+'&data_to=eq.'+w.to;
  const patch=(x:unknown,filter:string)=>db(path+filter,'PATCH',{...(x as object),checked_at:now()});
  if(!j||j.status==='error'){
   // INSERT uniqueness is the claim; no overwrite of completed rows.
   try{const rows=j?await patch({status:'creating',attempts:j.attempts+1,error_code:null,next_attempt_at:null},'&status=eq.error&error_code=eq.HTTP_429&attempts=eq.'+j.attempts):await db(table,'POST',{account_code:account,data_from:w.from,data_to:w.to,status:'creating',checked_at:now(),attempts:1});if(rows.length!==1)return reply({status:'busy'})}catch(e){if(safe(e)==='HTTP_409')return reply({status:'busy'});throw e}
   claimed='creating';
   const h=await access(account),r=await json(sp+'/reports/2021-06-30/reports',{method:'POST',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({reportType:'GET_SALES_AND_TRAFFIC_REPORT',marketplaceIds:[mp],dataStartTime:w.from+'T00:00:00Z',dataEndTime:w.to+'T23:59:59Z',reportOptions:{dateGranularity:'DAY',asinGranularity:'CHILD'}})});
   if(!r.reportId)throw Error('NO_REPORT_ID');
   reportId=String(r.reportId);
   await patch({status:'pending',report_id:reportId,attempts:0,next_attempt_at:later(10),error_code:null},'&status=eq.creating');claimed='';
   return reply({status:'requested',...w});
  }
  if(j.attempts>=12){await patch({status:'error',error_code:'POLL_LIMIT',next_attempt_at:null},'&status=eq.pending');return reply({status:'poll_limit',...w})}
  const lock=await patch({status:'reading',attempts:j.attempts+1},'&status=eq.pending&attempts=eq.'+j.attempts);if(lock.length!==1)return reply({status:'busy'});
  claimed='reading';reportId=j.report_id;
  const h=await access(account),r=await json(sp+'/reports/2021-06-30/reports/'+encodeURIComponent(reportId!),{headers:h});
  if(r.reportType!=='GET_SALES_AND_TRAFFIC_REPORT'||String(r.reportId)!==reportId)throw Error('REPORT_IDENTITY');
  if(['IN_QUEUE','IN_PROGRESS'].includes(r.processingStatus)){await patch({status:'pending',next_attempt_at:later(15)},'&status=eq.reading');claimed='';return reply({status:'pending',...w})}
  if(r.processingStatus!=='DONE'||!r.reportDocumentId)throw Error('REPORT_NOT_DONE');
  const d=await json(sp+'/reports/2021-06-30/documents/'+encodeURIComponent(r.reportDocumentId),{headers:h}),raw=await download(d.url,d.compressionAlgorithm==='GZIP');
  let payload; try {payload=normalize(raw,w.from,w.to)} catch(e) {if(safe(e)==='REPORT_ASIN_AMBIGUOUS') {const rows=raw.salesAndTrafficByAsin,valid=(v:unknown)=>typeof v==='string'&&/^[A-Z0-9]{10}$/.test(v),groups=new Map<string,any[]>(); for(const x of rows){if(valid(x.childAsin)){const a=groups.get(x.childAsin)||[];a.push(x);groups.set(x.childAsin,a)}} const repeats=[...groups.values()].filter(a=>a.length>1); diagnostic={rows:rows.length,missingChild:rows.filter((x:any)=>!valid(x.childAsin)).length,missingParent:rows.filter((x:any)=>!valid(x.parentAsin)).length,missingChildValidParent:rows.filter((x:any)=>!valid(x.childAsin)&&valid(x.parentAsin)).length,duplicateGroups:repeats.length,duplicateSameParent:repeats.filter(a=>new Set(a.map(x=>x.parentAsin)).size===1).length,duplicateIdentical:repeats.filter(a=>new Set(a.map(x=>JSON.stringify(x))).size===1).length,examples:repeats.slice(0,5).map(a=>a.map(x=>({parent:x.parentAsin,child:x.childAsin,sales:x.salesByAsin?.orderedProductSales?.amount,units:x.salesByAsin?.unitsOrdered,sessions:x.trafficByAsin?.sessions}))),invalidExamples:rows.filter((x:any)=>!valid(x.childAsin)||!valid(x.parentAsin)).slice(0,5).map((x:any)=>({parent:x.parentAsin,child:x.childAsin,sales:x.salesByAsin?.orderedProductSales?.amount,units:x.salesByAsin?.unitsOrdered,sessions:x.trafficByAsin?.sessions}))};}throw e}
  const saved=await patch({status:'ready',payload,success_at:now(),error_code:null,next_attempt_at:null},'&status=eq.reading');if(saved.length!==1)throw Error('SAVE_NOT_VERIFIED');claimed='';
  return reply({status:'ready',...w,items:payload.items.length});
 }catch(e){
  const code=safe(e);
  if(claimed&&path)try{
    const retry=claimed==='reading'&&reportId&&['HTTP_429','HTTP_500','HTTP_502','HTTP_503','HTTP_504'].includes(code);
    await db(path+'&status=eq.'+claimed,'PATCH',{status:retry?'pending':'error',report_id:reportId,error_code:code,...(diagnostic?{payload:{diagnostic}}:{}),checked_at:now(),next_attempt_at:retry||claimed==='creating'&&code==='HTTP_429'?later(60):null})
  }catch{}
  return reply({status:'error',code},502);
 }
});
