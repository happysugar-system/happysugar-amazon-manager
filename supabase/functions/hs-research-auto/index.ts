import {keepaUrl,keepaProjection} from './keepa.mjs';
import {amazonUrl,project} from './catalog.mjs';
import {autoItem,parseSettings,chooseTerms,prefilter,qualify,score,uniqueRows} from './rules.mjs';
const cors={'Access-Control-Allow-Origin':'https://happysugar-system.github.io','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:cors});
const env=(k:string)=>{const v=Deno.env.get(k);if(!v)throw Error('configuration');return v.trim()};
async function json(url:string,init:RequestInit){
 const r=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!r.ok){const e:any=new Error('HTTP '+r.status);e.status=r.status;throw e}
 return await r.json();
}
function dominantBrandShare(items:any[]){
 const counts=new Map<string,number>();let n=0;
 for(const i of items){const brand=i.brand?.trim().toLowerCase();if(!brand)continue;n++;counts.set(brand,(counts.get(brand)||0)+1);}
 return n>=5?Math.max(...counts.values())/n:null;
}
const delay=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
let tokenCache:{value:string,until:number}|null=null;
async function amazonToken(){
 if(tokenCache&&tokenCache.until>Date.now())return tokenCache.value;
 const p='HAPPYSUGAR_SPAPI_';
 const t=await json('https://api.amazon.com/auth/o2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',client_id:env(p+'CLIENT_ID'),client_secret:env(p+'CLIENT_SECRET'),refresh_token:env(p+'REFRESH_TOKEN')})});
 if(!t.access_token||typeof t.access_token!=='string')throw Error('token');
 tokenCache={value:t.access_token,until:Date.now()+Math.max(0,Math.min(3500,Number(t.expires_in||0)-60))*1000};return t.access_token;
}
function service(){
 const base=env('SUPABASE_URL'),key=env('SUPABASE_SERVICE_ROLE_KEY'),headers={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'};
 return {base,headers,rest:(path:string,init:RequestInit={})=>json(base+'/rest/v1/'+path,{...init,headers:{...headers,...init.headers}})};
}
async function patch(s:ReturnType<typeof service>,id:string,data:unknown){
 const r=await fetch(s.base+'/rest/v1/hs_research_auto_runs?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{...s.headers,Prefer:'return=minimal'},body:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('run write');
}
async function authorize(req:Request,s:ReturnType<typeof service>){
 const cron=req.headers.get('x-research-cron');
 if(cron){if(!/^[a-f0-9]{64}$/.test(cron))return null;
  const data=await s.rest('hs_research_auto_secret?select=sha256&id=eq.1');const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(cron)))).map(b=>b.toString(16).padStart(2,'0')).join('');
  const expected=data?.[0]?.sha256;if(typeof expected!=='string'||expected.length!==digest.length)return null;
  let mismatch=0;for(let i=0;i<digest.length;i++)mismatch|=digest.charCodeAt(i)^expected.charCodeAt(i);
  return mismatch===0?{kind:'daily',store:null}:null;
 }
 const auth=req.headers.get('Authorization')||'';if(!auth.startsWith('Bearer '))return null;
 const headers={apikey:env('SUPABASE_ANON_KEY'),Authorization:auth};
 let u;try{u=await json(s.base+'/auth/v1/user',{headers})}catch{return null}
 if(typeof u.id!=='string')return null;
 const p=await json(s.base+'/rest/v1/staff_profiles?select=active,display_name&user_id=eq.'+encodeURIComponent(u.id),{headers});
 if(p.length!==1||!p[0].active||p[0].display_name==='スタッフテスト')return null;
 const mapping=await s.rest('hs_research_hint_staff?select=store,all_stores&user_id=eq.'+encodeURIComponent(u.id));
 if(mapping.length!==1)return null;
 const body=await req.json().catch(()=>({}));const requested=body?.store;
 const store=mapping[0].all_stores?(requested||'HAPPYSUGAR'):mapping[0].store;
 if(!['HAPPYSUGAR','Akaaka','SunnyGlow'].includes(store)||(!mapping[0].all_stores&&requested&&requested!==store))return null;
 return {kind:'manual',store};
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST')return reply({error:'method'},405);
 let id:string|null=null;let s:ReturnType<typeof service>|null=null;
 try{
  s=service();const access=await authorize(req,s);if(!access)return reply({error:'unauthorized'},401);
  const {kind}=access;
  const claimed=await s.rest('rpc/hs_research_hint_claim',{method:'POST',body:JSON.stringify({p_kind:kind,p_store:access.store})});
  if(!claimed?.id)return reply({error:'limit',message:'自動検索が実行中、停止中、または本日の担当店舗・全体の上限に達しました。'},429);
  id=claimed.id;const store=claimed.store;
  const cfg=parseSettings((await s.rest('hs_research_hint_settings?'+new URLSearchParams({select:'*',store:'eq.'+store})))[0]);
  const history=await s.rest('hs_research_auto_runs?'+new URLSearchParams({select:'terms',store:'eq.'+store,id:'neq.'+id,terms:'neq.{}',order:'started_at.desc,id.desc',limit:'1'}));
  const terms=chooseTerms(cfg,kind,new Date(),history?.[0]?.terms||[]);const {keywords,enabled,id:settingsId,store:settingsStore,...criteria}=cfg;
  await patch(s,id,{terms,criteria});
  let last=0;let upstream=0;let cacheHits=0;let errors=0;let stop=false;
  const summary:any={catalogItems:0,duplicate:0,rank:0,size:0,unknownSize:0,price:0,offers:0,unknownPrice:0,priceChecked:0};
  async function lookup(kind:'search'|'offers',query:string){
   if(stop)return null;
   const k=JSON.stringify(['HAPPYSUGAR',kind==='search'?'auto-search-v2':'offers',query]);
   const cached=await s!.rest('hs_research_amazon_cache?'+new URLSearchParams({select:'payload,fetched_at',cache_key:'eq.'+k,expires_at:'gt.'+new Date().toISOString(),limit:'1'}));
   if(cached.length===1){cacheHits++;return {...cached[0].payload,fetchedAt:cached[0].fetched_at};}
   if(last)await delay(Math.max(0,3200-(Date.now()-last)));
   const allowed=await s!.rest('rpc/hs_research_take_amazon_slot',{method:'POST',body:'{}'});
   if(allowed!==true){stop=true;errors++;return null;}
   last=Date.now();upstream++;
   try{
    const token=await amazonToken();let url=amazonUrl({kind,query});
    if(kind==='search'){const u=new URL(url);u.searchParams.set('includedData','summaries,images,salesRanks,productTypes,dimensions');url=u.href;}
    const raw=await json(url,{headers:{'x-amz-access-token':token,Accept:'application/json'}});
    const payload=kind==='search'?{items:(Array.isArray(raw.items)?raw.items:[]).slice(0,10).map(autoItem).filter(Boolean),resultCount:Number.isSafeInteger(raw.numberOfResults)&&raw.numberOfResults>=0?raw.numberOfResults:null}:project('offers',raw,query);
    const now=new Date(),ttl=kind==='search'?21600:3600;
    const r=await fetch(s!.base+'/rest/v1/hs_research_amazon_cache?on_conflict=cache_key',{method:'POST',headers:{...s!.headers,Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({cache_key:k,payload,fetched_at:now.toISOString(),expires_at:new Date(now.getTime()+ttl*1000).toISOString()}),redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!r.ok)throw Error('cache write');return {...payload,fetchedAt:now.toISOString()};
   }catch(e){errors++;if([401,403,429].includes((e as any).status)){stop=true;if((e as any).status===401)tokenCache=null;}return null;}
  }
  const rows:any[]=[];
  for(const term of terms){const r=await lookup('search',term);if(r)rows.push(...r.items.map((x:any)=>({...x,keyword:term,catalogFetchedAt:r.fetchedAt,market:{resultCount:r.resultCount??null,sampleSize:r.items.length,brandCount:new Set(r.items.map((i:any)=>i.brand?.trim().toLowerCase()).filter(Boolean)).size,knownBrandItems:r.items.filter((i:any)=>i.brand?.trim()).length,maxBrandShare:dominantBrandShare(r.items)}})));if(stop)break;}
  summary.catalogItems=rows.length;
  const asins=[...new Set(rows.map(x=>x.asin))];
  let excluded:string[]=[];
  if(asins.length){const filter='in.('+asins.join(',')+')';
   const existing=await s.rest('oem_amazon_listings?'+new URLSearchParams({select:'asin',asin:filter}));
   const candidates=await s.rest('hs_research_candidates?'+new URLSearchParams({select:'asin',asin:filter}));
   const assigned=await s.rest('hs_research_hint_archive?'+new URLSearchParams({select:'asin',asin:filter}));
   excluded=[...existing,...candidates,...assigned].map(x=>x.asin);}
  const unique=uniqueRows(rows,excluded);summary.duplicate=rows.length-unique.length;
  const qualifying=unique.filter(row=>{const reason=prefilter(row,cfg);if(reason){summary[reason]++;return false}return true;});
  // Avoid interpreting cross-category rank as a sales forecast. Prioritize known sizing, then rank evidence.
  qualifying.sort((a,b)=>Number(b.packageWeightG!==null&&b.maxSideCm!==null)-Number(a.packageWeightG!==null&&a.maxSideCm!==null)||a.ranks.find((x:any)=>x.kind==='displayGroup'&&x.category).rank-b.ranks.find((x:any)=>x.kind==='displayGroup'&&x.category).rank||a.asin.localeCompare(b.asin));
  const proposals:any[]=[];
  for(const row of qualifying.slice(0,6)){
   if(stop)break;const p=await lookup('offers',row.asin);if(!p)continue;summary.priceChecked++;
   const reason=qualify(row,p,cfg);if(reason){summary[reason]++;continue;}
   proposals.push({...row,price:p.lowestNewLanded,offerCount:p.offerCount,priceFetchedAt:p.fetchedAt,priority:score(row,p,cfg)});
  }
  // Keepa is supplemental: any missing configuration, limit or failure preserves Amazon results.
  summary.keepaStatus=cfg.keepa_enabled?'not_configured':'disabled';
  summary.keepaTokens=0;summary.keepaCacheHits=0;
  const keepaKey=Deno.env.get('HS_RESEARCH_KEEPA_API_KEY')?.trim();
  if(cfg.keepa_enabled&&keepaKey&&proposals.length){
   try{
    const missing=[];
    for(const p of proposals){
     const key=JSON.stringify(['KEEPA-JP','screen-v1',p.asin]);
     const cached=await s.rest('hs_research_amazon_cache?'+new URLSearchParams({select:'payload,fetched_at',cache_key:'eq.'+key,expires_at:'gt.'+new Date().toISOString(),limit:'1'}));
     if(cached.length===1){p.keepa=cached[0].payload.data;summary.keepaCacheHits++;}else missing.push(p);
    }
    if(missing.length){
     const asins=missing.map(p=>p.asin);
     const raw=await json(keepaUrl(keepaKey,asins),{headers:{Accept:'application/json','Accept-Encoding':'gzip'}});
     if(!Array.isArray(raw.products))throw Error('Keepa invalid response');
     summary.keepaTokens=Number.isSafeInteger(raw.tokensConsumed)&&raw.tokensConsumed>=0?raw.tokensConsumed:null;
     const now=new Date(),mapped=new Map(raw.products.map((x:any)=>keepaProjection(x,asins,now.getTime())).filter(Boolean).map((x:any)=>[x.asin,x]));
     for(const p of missing){
      p.keepa=mapped.get(p.asin)||null;
      const r=await fetch(s.base+'/rest/v1/hs_research_amazon_cache?on_conflict=cache_key',{method:'POST',headers:{...s.headers,Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({cache_key:JSON.stringify(['KEEPA-JP','screen-v1',p.asin]),payload:{data:p.keepa},fetched_at:now.toISOString(),expires_at:new Date(now.getTime()+86400000).toISOString()}),redirect:'error',signal:AbortSignal.timeout(10000)});
      if(!r.ok)throw Error('Keepa cache');
     }
    }
    summary.keepaStatus=proposals.every(p=>p.keepa?.lastUpdate)?'complete':'partial';
   }catch{summary.keepaStatus='unavailable';}
  }else if(cfg.keepa_enabled&&keepaKey){summary.keepaStatus='no_candidates';}
  proposals.sort((a,b)=>b.priority-a.priority||a.asin.localeCompare(b.asin));
  Object.assign(summary,{eligibleBeforePrice:qualifying.length,notPriceChecked:qualifying.length-summary.priceChecked,apiCalls:upstream,cacheHits,errors});
  const status=errors?(summary.catalogItems?'partial':'failed'):'complete';
  const accepted=await s.rest('rpc/hs_research_hint_publish',{method:'POST',body:JSON.stringify({p_id:id,p_status:status,p_summary:summary,p_proposals:proposals})});
  return reply({id,status,count:accepted.length,store});
 }catch(e){console.warn('auto research failed',(e as any)?.status||'internal');if(s&&id)try{await patch(s,id,{status:'failed',finished_at:new Date().toISOString(),summary:{error:'自動検索を完了できませんでした'}})}catch{};return reply({error:'unavailable'},502);}
});
