import base64, pathlib, threading, http.server, functools, shutil
from urllib.parse import urlencode
from playwright.sync_api import sync_playwright, expect
ROOT=pathlib.Path(__file__).resolve().parent
MOCK='''export function createClient(){
const uid='10000000-0000-4000-8000-000000000001',profile={display_name:'テスト担当',active:true,role:sessionStorage.getItem('mock-role')||'admin'};
const tables={staff_profiles:[{...profile,user_id:uid}],team_feedback:[],team_feedback_comments:[],team_feedback_reactions:[]}; const files={};window.mock={tables,files,fail:false};
class Q{constructor(t){this.t=t;this.filters=[];this.op='select';this.ret=false;}select(cols,opt){this.cols=cols;this.opt=opt;this.ret=true;return this}eq(k,v){this.filters.push(x=>x[k]===v);return this}neq(k,v){this.filters.push(x=>x[k]!==v);return this}in(k,v){this.filters.push(x=>v.includes(x[k]));return this}or(s){let x=s.split(',')[0].split('.ilike.')[1].replaceAll('*','');this.filters.push(r=>[r.title,r.body,r.sku].some(v=>v?.includes(x)));return this}order(){return this}range(a,b){this.from=a;this.to=b;return this}maybeSingle(){this.singleMode=true;return this}single(){this.singleMode=true;return this}insert(x){this.op='insert';this.payload=x;return this}delete(){this.op='delete';return this}update(x){this.op='update';this.payload=x;return this}then(resolve,reject){try{let rows=tables[this.t],selected=rows.filter(r=>this.filters.every(f=>f(r)));if(this.op==='insert'){if(window.mock.fail&&this.t==='team_feedback'){window.mock.fail=false;return resolve({error:{code:'test'}})}let item={created_at:new Date().toISOString(),updated_at:new Date().toISOString(),status:'new',resolution:'',id:crypto.randomUUID(),...this.payload};rows.push(item);selected=[item]}if(this.op==='delete'){tables[this.t]=rows.filter(r=>!selected.includes(r))}if(this.op==='update'){for(let row of selected)Object.assign(row,this.payload,{updated_at:new Date().toISOString()})}const count=selected.length;if(this.from!==undefined)selected=selected.slice(this.from,this.to+1);resolve({data:this.opt?.head?null:this.singleMode?selected[0]||null:selected,count,error:null})}catch(e){reject(e)}}}
return {from:t=>new Q(t),rpc:async(name,args)=>{
 if(name==='team_feedback_chatwork_delivery')return {data:window.mock.delivery||'not_queued'};
 if(name==='team_feedback_reopen_review'){
  window.mock.reworkCalls=(window.mock.reworkCalls||0)+1;
  if(window.mock.reworkError)return {error:{code:'42501'}};
  const reason=args.p_reason?.trim();if(!reason||reason.length>1900)return {error:{code:'23514'}};
  const r=tables.team_feedback.find(r=>r.id===args.p_report_id&&r.status==='verify'&&r.updated_at===args.p_expected_updated_at);
  if(!r)return {data:false};
  r.status='reviewing';r.updated_at=new Date().toISOString();
  tables.team_feedback_comments.push({report_id:r.id,author_name:profile.display_name,author_id:uid,body:'再修正依頼：'+reason,created_at:new Date().toISOString()});
  return {data:true,error:null};
 }
 if(name!=='team_feedback_confirm_review')throw Error('unexpected RPC');
 window.mock.confirmCalls=(window.mock.confirmCalls||0)+1;
 if(window.mock.confirmError)return {error:{code:'42501'}};
 const r=tables.team_feedback.find(r=>r.id===args.p_report_id&&r.status==='verify'&&r.updated_at===args.p_expected_updated_at&&r.resolution.trim());
 if(!r)return {data:false};
 r.status='done';r.updated_at=new Date().toISOString();
 tables.team_feedback_comments.push({report_id:r.id,author_name:profile.display_name,author_id:uid,body:'確認OK：改善内容を確認し、問題がないことを確認しました。',created_at:new Date().toISOString()});
 return {data:true,error:null};
 },auth:{getSession:async()=>({data:{session:sessionStorage.getItem('mock-role')==='none'?null:{user:{id:uid}}}}),getUser:async()=>({data:{user:{id:uid}}}),onAuthStateChange:()=>{}},storage:{from:()=>({upload:async(path,f)=>{files[path]=f;return {data:{path}}},remove:async(paths)=>{paths.forEach(p=>delete files[p]);return {data:[]}},download:async(path)=>({data:files[path],error:files[path]?null:{code:'404'}})})}}}
'''
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(ROOT))); threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/feedback.html'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'),args=['--no-sandbox','--disable-dev-shm-usage']);ctx=b.new_context(viewport={'width':375,'height':812},is_mobile=True,has_touch=True);ctx.route('https://cdn.jsdelivr.net/**',lambda r:r.fulfill(status=200,content_type='application/javascript',headers={'Access-Control-Allow-Origin':'*'},body=MOCK));page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
 page.goto(url+'?app=sales&sku=HS-GEN-TEST');expect(page.get_by_text('テスト担当 さん、おつかれさま！')).to_be_visible();expect(page.get_by_text('未完了の投稿はありません')).to_be_visible();assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 page.locator('#newReport').click();expect(page.locator('#targetApp')).to_have_value('sales');expect(page.locator('#sku')).to_have_value('HS-GEN-TEST');page.locator('#title').fill('画像改善テスト');page.locator('#body').fill('画像ボタンが進まない');image=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP1sAAAAASUVORK5CYII=');page.locator('#files').set_input_files({'name':'screen.png','mimeType':'image/png','buffer':image});expect(page.locator('#previews img')).to_have_count(1)
 page.evaluate('window.mock.fail=true');page.locator('#send').click();expect(page.locator('#composeStatus')).to_contain_text('入力内容は残っています');expect(page.locator('#title')).to_have_value('画像改善テスト');page.locator('#send').click();expect(page.locator('#feed h2')).to_have_text('画像改善テスト');assert page.evaluate('Object.keys(window.mock.files).length')==1
 page.get_by_role('button',name='同じ症状・共感 0').click();expect(page.get_by_role('button',name='同じ症状・共感 1')).to_be_visible();page.get_by_role('button',name='詳細・コメント').click();expect(page.locator('#detailBody h2')).to_have_text('画像改善テスト');page.get_by_role('button',name='画像 1 を見る').click();expect(page.locator('#photoBody img')).to_be_visible();page.locator('[data-close=photo]').click()
 page.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.mock.copied=text}}})")
 expect(page.get_by_role('button',name='ポテトへの依頼文をコピー')).to_have_count(0)
 page.locator('#commentInput').fill('追加情報です');page.get_by_role('button',name='コメントを送る').click();expect(page.get_by_text('追加情報です',exact=True)).to_be_visible();page.locator('#adminState').select_option('verify');page.locator('#adminNote').fill('修正しました');page.get_by_role('button',name='対応状況を保存').click()
 expect(page.locator('#detailBody .pill.verify')).to_be_visible()
 page.get_by_role('button',name='Chatwork確認文をコピー').click();expect(page.locator('.handoff-box .status').last).to_have_text('コピーしました。')
 assert page.evaluate("window.mock.copied.includes('確認OK') && window.mock.copied.includes('再修正依頼')")
 expect(page.get_by_role('link',name='Chatworkグループを開く')).to_have_attribute('href','https://www.chatwork.com/#!rid392831340')
 page.evaluate("window.mock.delivery='sent'")
 page.locator('[data-close=detail]').click();page.get_by_role('button',name='詳細・コメント').click()
 expect(page.locator('.handoff-box .status').first).to_have_text('Chatworkへ確認依頼を送信済み')
 expect(page.get_by_role('button',name='Chatwork確認文をコピー')).to_be_hidden()
 page.locator('#adminState').select_option('done');page.locator('#adminNote').fill('修正しました');page.get_by_role('button',name='対応状況を保存').click();expect(page.locator('#detailBody .pill.done')).to_have_text('改善完了');page.locator('[data-close=detail]').click();expect(page.locator('#feed article')).to_have_count(0);page.locator('[data-view=mine]').click();expect(page.locator('#feed article')).to_have_count(0);page.locator('[data-view=done]').click();expect(page.locator('#filterStatus')).to_be_hidden();expect(page.locator('#feed h2')).to_have_text('画像改善テスト');expect(page.locator('#done')).to_have_text('1');page.locator('#search').fill('該当なし');expect(page.locator('#feed .empty')).to_be_visible();assert not errors,errors
 # Product detail launch: auto-open, exact context, no auto-submit, all stores.
 for store in ['HAPPYSUGAR','Akaaka','SunnyGlow']:
  context=urlencode({'store':store,'sku':'SKU+1 & 2','asin':'B0HX8XMTX3','product':'商品 & #日本語'})
  page.goto(url) # A fresh page, not a fragment-only navigation.
  page.goto(url+'?app=registration&compose=1#'+context)
  expect(page.locator('#compose')).to_be_visible()
  expect(page.locator('#targetApp')).to_have_value('registration')
  expect(page.locator('#store')).to_have_value(store)
  expect(page.locator('#sku')).to_have_value('SKU+1 & 2')
  expect(page.locator('#body')).to_have_value('商品名：商品 & #日本語\nASIN：B0HX8XMTX3\n\n')
  expect(page.locator('#title')).to_have_value('')
  assert page.evaluate('window.mock.tables.team_feedback.length')==0
  page.locator('#title').fill('商品詳細からの報告')
  page.locator('#send').click()
  expect(page.locator('#feed h2')).to_have_text('商品詳細からの報告')
  assert page.evaluate('window.mock.tables.team_feedback[0].store')==store
  assert page.evaluate('window.mock.tables.team_feedback[0].sku')=='SKU+1 & 2'
  page.locator('#newReport').click()
  expect(page.locator('#sku')).to_have_value('')
  expect(page.locator('#body')).to_have_value('')
  expect(page.locator('#store')).to_have_value('all')
  page.locator('[data-close=compose]').click()
 page.goto(url+'?app=sales&sku=HS-GEN-TEST')
 # Staff and unauthenticated behavior (no persistent data).
 page.evaluate("sessionStorage.setItem('mock-role','staff')");page.reload();expect(page.locator('#newReport')).to_be_visible();page.locator('#newReport').click();page.locator('#title').fill('スタッフの投稿');page.locator('#send').click();page.get_by_role('button',name='詳細・コメント').click();expect(page.locator('#detailBody h2')).to_have_text('スタッフの投稿');expect(page.locator('.admin-box')).to_have_count(0)
 # No button on new, and no staff admin controls. Test review success, stale, rejection, audit, done filter.
 expect(page.get_by_role('button',name='確認OK',exact=True)).to_have_count(0)
 page.locator('[data-close=detail]').click()
 page.evaluate("window.mock.tables.team_feedback[0].status='verify';window.mock.tables.team_feedback[0].resolution='対応結果は保持'")
 page.locator('#refresh').click();expect(page.locator('#feed .confirm-review')).to_be_visible()
 page.get_by_role('button',name='詳細・コメント').click();expect(page.locator('#detailBody .confirm-review')).to_be_visible()
 page.evaluate("window.mock.confirmError=true")
 page.locator('#detailBody .confirm-review').click();expect(page.locator('#detailStatus')).to_contain_text('権限がありません');expect(page.locator('#detailBody .pill.verify')).to_be_visible()
 page.evaluate("window.mock.confirmError=false;window.mock.tables.team_feedback[0]={...window.mock.tables.team_feedback[0],updated_at:'2026-12-28T00:00:00Z'}")
 page.locator('#detailBody .confirm-review').click();expect(page.locator('#detailStatus')).to_contain_text('最新の内容')
 page.locator('#detailBody .confirm-review').click();expect(page.locator('#detailBody .pill.done')).to_have_text('改善完了')
 expect(page.locator('#detailStatus')).to_contain_text('改善履歴に移動しました')
 expect(page.locator('#detailBody .comment')).to_have_count(1);expect(page.locator('#detailBody .comment')).to_contain_text('確認OK')
 assert page.evaluate("window.mock.tables.team_feedback[0].resolution")== '対応結果は保持'
 expect(page.locator('#detailBody .confirm-review')).to_have_count(0)
 page.locator('[data-close=detail]').click()
 expect(page.locator('#feed article')).to_have_count(0);page.locator('[data-view=done]').click();expect(page.locator('#feed h2')).to_have_text('スタッフの投稿')
 expect(page.locator('#done')).to_have_text('1');expect(page.locator('#feed .confirm-review')).to_have_count(0)
 # List quick confirmation for a separate review, and simultaneous stale guard in mock.
 page.evaluate("window.mock.tables.team_feedback.push({...window.mock.tables.team_feedback[0],id:crypto.randomUUID(),title:'一覧で確認',status:'verify'})")
 page.locator('[data-view=all]').click();expect(page.locator('#filterStatus')).to_be_visible();expect(page.locator('#feed article')).to_have_count(1);expect(page.locator('#feed .confirm-review')).to_have_count(1)
 page.locator('#feed .confirm-review').click();expect(page.locator('#pageStatus')).to_contain_text('改善履歴に移動しました');expect(page.locator('#done')).to_have_text('2');expect(page.locator('#feed article')).to_have_count(0);page.locator('[data-view=done]').click();expect(page.locator('#feed article')).to_have_count(2);page.locator('[data-view=all]').click();expect(page.locator('#feed article')).to_have_count(0)
 assert page.evaluate("window.mock.tables.team_feedback_comments.length")==2
 # Rework from list and detail, required reason, permission failure, stale version and old confirmation disabled.
 page.evaluate("window.mock.tables.team_feedback.push({...window.mock.tables.team_feedback[0],id:crypto.randomUUID(),title:'再修正テスト',status:'verify',resolution:'以前の対応内容'})")
 page.locator('#refresh').click();expect(page.locator('#feed .rework-review')).to_have_count(1)
 page.locator('#feed .rework-review').click();expect(page.locator('#rework')).to_be_visible()
 page.locator('#reworkReason').fill('　 ');page.locator('#reworkSend').click();expect(page.locator('#reworkStatus')).to_contain_text('理由を入力')
 assert page.evaluate("!window.mock.reworkCalls")
 page.locator('#reworkReason').fill('まだ戻ってくる');page.evaluate("window.mock.reworkError=true")
 page.locator('#reworkSend').click();expect(page.locator('#reworkStatus')).to_contain_text('権限がありません');expect(page.locator('#reworkReason')).to_have_value('まだ戻ってくる')
 page.evaluate("window.mock.reworkError=false;window.mock.tables.team_feedback[2]={...window.mock.tables.team_feedback[2],updated_at:'2026-12-28T02:00:00Z'}")
 page.locator('#reworkSend').click();expect(page.locator('#reworkStatus')).to_contain_text('最新の投稿');expect(page.locator('#reworkReason')).to_have_value('まだ戻ってくる')
 page.locator('[data-close=rework]').click();page.locator('#refresh').click()
 page.locator('#feed article').filter(has_text='再修正テスト').get_by_role('button',name='詳細・コメント').click()
 expect(page.locator('#detailBody .rework-review')).to_be_visible();page.locator('#detailBody .rework-review').click()
 page.locator('#reworkReason').fill('まだ戻ってくる');page.locator('#reworkSend').click()
 expect(page.locator('#detailBody .pill.reviewing')).to_have_text('確認中');expect(page.locator('#detailStatus')).to_contain_text('確認中に戻りました')
 expect(page.locator('#detailBody .resolution')).to_have_text('以前の対応内容');expect(page.locator('#detailBody .comment')).to_contain_text('再修正依頼：まだ戻ってくる')
 expect(page.locator('#detailBody .confirm-review')).to_have_count(0);expect(page.locator('#detailBody .rework-review')).to_have_count(0);expect(page.locator('.handoff-copy')).to_have_count(0)
 assert page.evaluate("window.mock.tables.team_feedback_comments.length")==3
 page.locator('[data-close=detail]').click()
 page.evaluate("sessionStorage.setItem('mock-role','none')");page.goto(url+'?app=registration&compose=1#store=HAPPYSUGAR&sku=HS-TEST');expect(page.locator('#loginLink')).to_be_visible();expect(page.locator('#app')).to_be_hidden();expect(page.locator('#compose')).not_to_be_visible();assert not errors,errors
 b.close()
server.shutdown();print('PASS: mobile layout, login gate, staff role UI, post, screenshot, failed-save retry/no duplicate upload, reaction, comments, admin completion, filters')
