const ROOM='392831340';
const NOTE='https://happysugar-system.github.io/happysugar-amazon-manager/feedback.html';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const reply=(status)=>new Response(null,{status});
export function formatMessage(title){
 const safe=String(title||'改善ノート').replace(/\[/g,'［').replace(/\]/g,'］').replace(/[\r\n\t]+/g,' ').slice(0,160);
 return '【改善内容の確認をお願いします】\n'+safe+'\n修正が完了しました。改善ノートで対応内容をご確認ください。\n問題なければ「確認OK」、問題が残る場合は「再修正依頼」をお願いします。\n'+NOTE;
}
export function createHandler(env,fetcher=fetch){
 return async req=>{
  if(req.method!=='POST')return reply(405);
  const raw=await req.text().catch(()=>null);if(!raw||raw.length>400)return reply(400);
  let input;try{input=JSON.parse(raw)}catch{return reply(400)}
  if(!UUID.test(input?.id||'')||!UUID.test(input?.capability||''))return reply(400);
  const base=env('SUPABASE_URL'),key=env('SUPABASE_SERVICE_ROLE_KEY'),token=env('TEAM_FEEDBACK_CHATWORK_TOKEN')?.trim();
  if(!base||!key)return reply(503);
  const rpc=async(name,data)=>{
   const r=await fetcher(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(8000)});
   if(!r.ok)throw Error('rpc');return r.json();
  };
  const params={p_id:input.id,p_capability:input.capability};
  let job;try{job=await rpc('team_feedback_chatwork_claim',{...params,p_ready:!!token})}catch{return reply(503)}
  if(!job)return reply(204);
  let result={p_status:'uncertain',p_message_id:null,p_code:'network_unknown'};
  if(token){
   try{
    const r=await fetcher('https://api.chatwork.com/v2/rooms/'+ROOM+'/messages',{method:'POST',headers:{'X-ChatWorkToken':token,'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:new URLSearchParams({body:formatMessage(job.title),self_unread:'0'}),signal:AbortSignal.timeout(10000),redirect:'error'});
    if(r.ok){const d=await r.json();const mid=String(d.message_id||'');if(/^\d+$/.test(mid))result={p_status:'sent',p_message_id:mid,p_code:'ok'};else result.p_code='missing_message_id'}
    else result={p_status:r.status>=500?'uncertain':'failed',p_message_id:null,p_code:'http_'+r.status};
   }catch{/* The send may have succeeded. Never blindly retry. */}
  }
  try{const saved=await rpc('team_feedback_chatwork_finish',{...params,...result});if(saved!==true)return reply(503)}catch{return reply(503)}
  return reply(204);
 }
}
