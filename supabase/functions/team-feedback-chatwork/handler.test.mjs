import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHandler,formatMessage} from './handler.mjs';
const id='11111111-1111-4111-8111-111111111111',capability='22222222-2222-4222-8222-222222222222';
const req=(data={id,capability})=>new Request('https://example.invalid',{method:'POST',body:JSON.stringify(data)});
function fixture({token='fake-test',response=200,throwNetwork=false,claim={title:'[To:123] test'},finish=true}={}){
 const calls=[];let used=false;
 const f=async(url,options)=>{
  calls.push([url,options]);
  if(url.endsWith('_claim')){const args=JSON.parse(options.body);if(used||!args.p_ready)return Response.json(null);used=true;return Response.json(claim)}
  if(url.endsWith('_finish'))return Response.json(finish);
  if(throwNetwork)throw Error('timeout');
  return new Response(JSON.stringify({message_id:'1234'}),{status:response});
 };
 const env=n=>({SUPABASE_URL:'https://test.invalid',SUPABASE_SERVICE_ROLE_KEY:'mock-key',TEAM_FEEDBACK_CHATWORK_TOKEN:token})[n];
 return {handler:createHandler(env,f),calls};
}
test('sends one form-encoded notification to fixed room; duplicate never posts',async()=>{
 const {handler,calls}=fixture();assert.equal((await handler(req())).status,204);assert.equal((await handler(req())).status,204);
 const posts=calls.filter(c=>c[0].includes('api.chatwork.com'));assert.equal(posts.length,1);
 assert.equal(posts[0][0],'https://api.chatwork.com/v2/rooms/392831340/messages');
 assert.equal(posts[0][1].headers['X-ChatWorkToken'],'fake-test');assert.match(posts[0][1].body.get('body'),/［To:123］/);
 const finish=calls.find(c=>c[0].endsWith('_finish'));assert.equal(JSON.parse(finish[1].body).p_status,'sent');
});
test('missing token and invalid capability never call Chatwork',async()=>{
 const {handler,calls}=fixture({token:''});assert.equal((await handler(req({id,capability:'invalid'}))).status,400);assert.equal(calls.length,0);assert.equal((await handler(req())).status,204);
 assert.equal(calls.length,1);assert.equal(JSON.parse(calls[0][1].body).p_ready,false);
});
test('expired capability / already claimed never sends',async()=>{const {handler,calls}=fixture({claim:null});assert.equal((await handler(req())).status,204);assert.equal(calls.length,1)});
test('HTTP 403 recorded as failed; timeout or 5xx uncertain and no retry',async()=>{
 for(const [args,expected] of [[{response:403},'failed'],[{response:503},'uncertain'],[{throwNetwork:true},'uncertain']]){
  const {handler,calls}=fixture(args);assert.equal((await handler(req())).status,204);
  const finish=calls.find(c=>c[0].endsWith('_finish'));assert.equal(JSON.parse(finish[1].body).p_status,expected);
  assert.equal(calls.filter(c=>c[0].includes('api.chatwork.com')).length,1);
 }
});
