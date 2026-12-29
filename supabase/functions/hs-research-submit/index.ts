import {makePacket,routedPacket,routeOK} from './packet.mjs';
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
 let claimed:string|null=null;let patch:((id:string,p:any)=>Promise<void>)|null=null;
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
 const body=await req.json(),config=await rpc('hs_research_gas_config',{});
 if(body?.probe===true){if(profile.role!=='admin')return reply({error:'forbidden'},403);const r=await gas(config,'hs_research_readonly_probe',{});return reply({connected:r?.ok===false&&typeof r.error==='string'&&r.error.includes("unknown action 'hs_research_readonly_probe'")&&r.error.includes('batch_new_product_submit')})}
 if(!/^[a-f0-9-]{36}$/.test(body?.id||'')||typeof body.updated_at!=='string')return reply({message:'候補を保存してから提出してください。'},400);
 const c=(await rest('hs_research_candidates?'+new URLSearchParams({select:'*',id:'eq.'+body.id,owner_id:'eq.'+u.id,status:'eq.draft',limit:'1'})))[0];
 if(!c||new Date(c.updated_at).getTime()!==new Date(body.updated_at).getTime())return reply({message:'変更を保存してから提出してください。'},409);
 const ck=JSON.stringify([String(c.store).toUpperCase(),'fees',c.asin,Number(c.price)]);
 const quote=(await rest('hs_research_amazon_cache?'+new URLSearchParams({select:'payload',cache_key:'eq.'+ck,expires_at:'gt.'+new Date().toISOString(),limit:'1'})))[0]?.payload;
 let packet;try{packet=makePacket(c,profile.display_name,quote)}catch(e){return reply({message:(e as Error).message},400)}
 if(!config?.url||!config?.token)return reply({message:'旧GASの接続設定がありません。'},503);
 const lock=await rpc('hs_research_dispatch_claim',{p_id:c.id,p_owner:u.id,p_updated:c.updated_at});if(!lock)return reply({message:'提出済み、処理中、または内容が変更されました。重複送信はしません。'},409);
 claimed=c.id as string;
 // At most one master write. Any ambiguous error remains locked for manual reconciliation.
 const first=await gas(config,'new_product_submit',packet);
 const rawSku=String(first?.ourSku||first?.sku||first?.setSku||'');const rawJan=String(first?.jan||first?.setJan||'');
 if(first?.ok&&rawSku)await patch(claimed!,{status:'master_registered',our_sku:rawSku,jan:rawJan,message:'マスター応答取得・画像外注連携中'});
 const route=routedPacket(packet,first);
 const result=await gas(config,'batch_new_product_submit',{packets:[route.packet]});
 if(!routeOK(result,route.sku))throw Error('route response incomplete');
 await patch(claimed!,{status:'complete',our_sku:route.sku,jan:route.jan,sheet_components:route.packet.items.map(x=>({sku:x.sku,qty:x.qty})),message:'商品マスター・画像外注連携完了'});
 return reply({status:'complete',our_sku:route.sku,jan:route.jan});
 }catch(e){if(claimed&&patch)try{await patch(claimed,{status:'needs_check',message:'送信結果確認が必要です。二重発番防止のため再送を停止しました。'})}catch{};return reply({message:claimed?'送信結果を確認できません。再送せず管理者へ確認してください。':'接続に失敗しました。'},502)}
});
