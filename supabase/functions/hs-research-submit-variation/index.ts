import {groupPackets,aligned,groupRoutes,adoptPayload,groupRouteOK} from './group.mjs';
const cors={'Access-Control-Allow-Origin':'https://happysugar-system.github.io','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:cors});
const env=(k:string)=>{const v=Deno.env.get(k);if(!v)throw Error('configuration');return v.trim()};
async function json(url:string,init:RequestInit){const r=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('request');return r.json()}
async function gas(config:any,action:string,data:unknown){
 if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(config.url)||typeof config.token!=='string'||!config.token)throw Error('GAS not configured');
 const r=await fetch(config.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:config.token,action,data}),redirect:'manual',signal:AbortSignal.timeout(50000)});
 let response=r;
 if([301,302,303].includes(r.status)){const location=new URL(r.headers.get('location')||'',config.url);if(location.protocol!=='https:'||location.hostname!=='script.googleusercontent.com')throw Error('GAS redirect blocked');response=await fetch(location.href,{redirect:'error',signal:AbortSignal.timeout(15000)})}
 if(!response.ok)throw Error('GAS response failed');return response.json();
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});if(req.method!=='POST')return reply({error:'method'},405);
 let claimed:string[]=[];let patch:((id:string,p:any)=>Promise<void>)|null=null;
 try{
 const base=env('SUPABASE_URL'),anon=env('SUPABASE_ANON_KEY'),auth=req.headers.get('Authorization')||'';
 if(!auth.startsWith('Bearer '))return reply({error:'unauthorized'},401);
 const h={apikey:anon,Authorization:auth};let u;try{u=await json(base+'/auth/v1/user',{headers:h})}catch{return reply({error:'unauthorized'},401)}
 const profile=(await json(base+'/rest/v1/staff_profiles?select=active,display_name,role&user_id=eq.'+encodeURIComponent(u.id),{headers:h}))[0];
 if(!profile?.active||profile.display_name==='スタッフテスト')return reply({error:'forbidden'},403);
 const key=env('SUPABASE_SERVICE_ROLE_KEY'),sh={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'};
 const rest=(path:string,init:RequestInit={})=>json(base+'/rest/v1/'+path,{...init,headers:{...sh,...init.headers}});
 const rpc=(name:string,data:unknown)=>rest('rpc/'+name,{method:'POST',body:JSON.stringify(data)});
 patch=async(id,p)=>{const r=await fetch(base+'/rest/v1/hs_research_dispatch?candidate_id=eq.'+id,{method:'PATCH',headers:{...sh,Prefer:'return=minimal'},body:JSON.stringify({...p,updated_at:new Date().toISOString()}),redirect:'error',signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('dispatch state write');};

 const body=await req.json();
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(body.group||'')||!['HAPPYSUGAR','Akaaka','SunnyGlow'].includes(body.store)||!Array.isArray(body.members)||body.members.length<2||body.members.length>4)return reply({message:'保存済みのバリエーションを2～4種類選んでください。'},400);
 const config=await rpc('hs_research_gas_config',{});
 if(!config?.url||!config?.token)return reply({message:'旧GASの接続設定がありません。'},503);
 const rows=await rest('hs_research_candidates?'+new URLSearchParams({select:'id,owner_id,store,title,asin,price,cost,fee_rate,fba,other,notes,differentiation,updated_at,research_details,status',owner_id:'eq.'+u.id,store:'eq.'+body.store,'research_details->>variation_group':'eq.'+body.group,'research_details->>type':'eq.variation',order:'created_at.asc,id.asc',limit:'5'}));
 if(rows.length!==body.members.length||rows.some((c:any,i:number)=>c.id!==body.members[i]?.id||c.updated_at!==body.members[i]?.updated_at||c.status!=='draft'))return reply({message:'グループが変更されました。再読み込みして確認してください。'},409);
 const quoteRequests=new Map<string,Promise<any>>();const quotes=await Promise.all(rows.map((c:any)=>{const ck=JSON.stringify([String(c.store).toUpperCase(),'fees',c.asin,Number(c.price)]);if(!quoteRequests.has(ck))quoteRequests.set(ck,rest('hs_research_amazon_cache?'+new URLSearchParams({select:'payload',cache_key:'eq.'+ck,expires_at:'gt.'+new Date().toISOString(),limit:'1'})).then((a:any)=>a[0]?.payload));return quoteRequests.get(ck)!}));
 let packets;try{packets=groupPackets(rows,profile.display_name,quotes)}catch(e){return reply({message:(e as Error).message},400)}
 const lock=await rpc('hs_research_variation_claim',{p_owner:u.id,p_store:body.store,p_group:body.group,p_expected:body.members});if(lock!==true)return reply({message:'提出済み、処理中、または内容が変更されました。重複送信はしません。'},409);
 claimed=rows.map((c:any)=>c.id);
 // No retry after the atomic claim. Save known allocations; any ambiguity remains locked.
 const first=await gas(config,'batch_new_product_submit',{packets});
 if(aligned(first,rows.length))for(let i=0;i<rows.length;i++){const x=first.results[i];if(x?.ok&&!x.duplicate&&(x.ourSku||x.sku||x.setSku))await patch!(rows[i].id,{status:'master_registered',our_sku:String(x.ourSku||x.sku||x.setSku),jan:String(x.jan||x.setJan||''),sheet_components:Array.isArray(x.setItems)?x.setItems.map((p:any)=>({sku:p.sku,qty:Number(p.qty)})):null,message:'子SKU採番・バリエーション連携中'})}
 const routes=groupRoutes(first,packets);
 const result=await gas(config,'var_adopt_sets',adoptPayload(routes));
 if(result?.varParent)for(const id of claimed)await patch!(id,{parent_sku:String(result.varParent)});
 if(!groupRouteOK(result,routes))throw Error('group route incomplete');
 // One bulk PATCH, ensuring the whole group gets completed together.
 const done=await fetch(base+'/rest/v1/hs_research_dispatch?candidate_id=in.('+claimed.join(',')+')',{method:'PATCH',headers:{...sh,Prefer:'return=minimal'},body:JSON.stringify({status:'complete',parent_sku:result.varParent,message:'バリエーション一括提出・画像外注連携完了',updated_at:new Date().toISOString()}),redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!done.ok)throw Error('dispatch completion');
 return reply({status:'complete',parent_sku:result.varParent,count:claimed.length});
 }catch(e){if(claimed.length&&patch)for(const id of claimed)try{await patch(id,{status:'needs_check',message:'一括提出の結果確認が必要です。二重発番防止のため再送を停止しました。'})}catch{};return reply({message:claimed.length?'一括提出の結果を確認できません。再送せず管理者へ確認してください。':'接続に失敗しました。'},502)}
});
