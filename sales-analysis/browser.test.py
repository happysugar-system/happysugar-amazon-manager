from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import os, subprocess, threading, tempfile
root=Path(__file__).resolve().parent
html="""<!doctype html><meta charset=utf-8><title>pending</title>
<script type=module>
import {mount} from './ui.mjs';
const stores=['HAPPYSUGAR','AKAAKA','SUNNYGLOW'];
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const sleep=()=>new Promise(r=>setTimeout(r,20));
const wait=async f=>{for(let i=0;i<100;i++){if(f())return;await sleep()}throw Error('timeout')};
let id='admin1', fail=false, calls=[], opened=null,parentReady=false,saleFlag=null,taskOpened=null;
const list=stores.flatMap(a=>['2026-10','2026-11'].map(m=>({account_code:a,status:'ready',success_at:'2026-12-05T00:00:00Z',data_from:m+'-01',data_to:m==='2026-10'?m+'-31':m+'-30'})));
const fixture={asin:'B000000001',sku:'TEST',sales:10000,units:10,sessions:400,pageviews:500,orders:9};
try{
 const ui=mount({identity:()=>id,catalog:()=>stores.flatMap(store=>[{store,asin:fixture.asin,sku:'TEST',catalog:{title:'<b>テスト</b>'},available:55,adsValid:true,ads:{cost:123},acos:20,ref:{cost_manager:true,landed_cost:456,source_date:'2026-12-31'},dates:'2026-12-24〜2026-12-30'},{store,asin:'B000000002',sku:'TEST2',available:21}]),openExisting:(...x)=>opened=x,tasks:()=>parentReady?[{account_code:'AKAAKA',sku:'TEST',asin:'B000000001',assignee:'山田',status:'open'}]:[],openTask:(...x)=>taskOpened=x,saveSale:async(a,f,t,v)=>{check(a==='AKAAKA','sale scope');saleFlag=v},readOrders:async a=>({items:[{...fixture,quantity:2,unitPrice:900,status:'SHIPPED',created:'2026-12-31T16:00:00Z'}],successAt:'2027-01-01T01:00:00Z',statusKnown:true}),authorized:async path=>{
 calls.push(path);if(fail)throw Error('network');const q=new URL('https://mock.invalid'+path).searchParams;
 if(path.includes('hs_sales_staff_monthly_cache')){
 if(!parentReady)return [];
 if(!q.has('account_code'))return list.map(x=>({...x,sale_month:x.account_code==='AKAAKA'?saleFlag:null}));
 const a=q.get('account_code').slice(3),f=q.get('data_from').slice(3),t=q.get('data_to').slice(3);
 return list.filter(x=>x.account_code===a&&x.data_from===f&&x.data_to===t).map(x=>({...x,sale_month:a==='AKAAKA'?saleFlag:null,payload:{granularity:'CHILD',items:[{...fixture,parentAsin:'B000000009',refunds:1},{...fixture,asin:'B000000002',parentAsin:'B000000009',refunds:null}]}}))
 }
 if(!q.has('account_code'))return list;
 const a=q.get('account_code').slice(3),f=q.get('data_from').slice(3),t=q.get('data_to').slice(3);
 return list.filter(x=>x.account_code===a&&x.data_from===f&&x.data_to===t).map(x=>({...x,payload:{items:[fixture]}}));
 }});
 const d=document.querySelector('#staffAnalysisDialog');ui.open();await wait(()=>d.querySelectorAll('[data-detail]').length===3);
 check(calls.length===8,'metadata + 6 distinct payload queries');
 check(d.textContent.includes('<b>テスト</b>'),'title literal');
 check(!d.querySelector('[data-result] b'),'not HTML-injected');
 d.querySelector('[data-detail]').click();check(d.querySelector('[data-existing]'),'detail opens');d.querySelector('[data-orders]').click();await wait(()=>d.querySelector('[data-order-body]').textContent.includes('1,800'));check(d.querySelector('[data-order-body]').textContent.includes('2027-01-01'),'JST order day');
 d.querySelector('[data-existing]').click();check(opened?.[1]==='TEST','existing link');
 ui.open();await wait(()=>d.querySelectorAll('[data-detail]').length===3);check(calls.length===10,'payload cache reused');
 d.querySelector('[data-store]').value='AKAAKA';d.querySelector('[data-store]').dispatchEvent(new Event('change'));await wait(()=>d.querySelectorAll('[data-detail]').length===1);
 check(d.querySelector('[data-result]').textContent.includes('Akaaka'),'store filter');
 ui.reset();check(!d.open&&!d.querySelector('[data-result]').textContent,'logout clears data');
 parentReady=true;ui.open();await wait(()=>d.querySelectorAll('[data-detail]').length===3);
 check(d.querySelector('[data-period]').value.startsWith('parent:'),'official parent defaults');
 d.querySelector('[data-detail]').click();const linked=d.querySelector('[data-linked]');check(linked.textContent.includes('B000000002')&&linked.textContent.includes('¥456')&&linked.textContent.includes('¥123')&&linked.textContent.includes('55'),'parent children with stock ad cost join');check(linked.querySelectorAll('[data-child]').length===2,'two child routes');
 d.querySelector('[data-assignee]').value='山田';d.querySelector('[data-assignee]').dispatchEvent(new Event('change'));check(d.querySelectorAll('[data-detail]').length===1,'assignee filter uses assigned exact child');
 d.querySelector('[data-detail]').click();d.querySelector('[data-task]').click();check(taskOpened?.[0]==='AKAAKA'&&taskOpened?.[1]==='TEST','existing task exact identity');
 ui.open('AKAAKA');await wait(()=>d.querySelector('[data-sale]'));d.querySelector('[data-sale]').value='yes';d.querySelector('[data-save-sale]').click();await wait(()=>saleFlag===true&&d.querySelector('[data-sale]')?.value==='yes');
 ui.reset();
 id='admin2';fail=true;ui.open();await wait(()=>d.querySelector('[data-status]').textContent.includes('取得できません'));
 check(!d.querySelector('[data-result]').textContent,'failed read does not show previous user');
 id=null;ui.reset();ui.open();check(!d.open,'no session no dialog');
 check(calls.every(x=>(x.startsWith('/rest/v1/hs_sales_business_review_cache?')||x.startsWith('/rest/v1/hs_sales_staff_monthly_cache?'))),'read paths only');
 document.title='STAFF_ANALYSIS_OK';
 }catch(e){document.title='FAIL';document.body.textContent=e.stack}
</script>"""
# Shim the date to a fixed date without changing the production module.
html=html.replace("import {mount} from './ui.mjs';","import {mount} from './ui.mjs';\nconst NativeDate=Date;globalThis.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:['2027-01-01T02:00:00Z']))}static now(){return NativeDate.parse('2027-01-01T02:00:00Z')}};")
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(root),**kwargs)
 def do_GET(self):
  if self.path=='/test.html':
   data=html.encode();self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.end_headers();self.wfile.write(data)
  else:super().do_GET()
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
try:
 with tempfile.TemporaryDirectory() as profile:
  p=subprocess.run([os.environ.get('CHROME','google-chrome'),'--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--user-data-dir='+profile,'--dump-dom','--virtual-time-budget=12000','http://127.0.0.1:'+str(server.server_port)+'/test.html'],text=True,capture_output=True,check=True,timeout=60)
  assert '<title>STAFF_ANALYSIS_OK</title>' in p.stdout,p.stdout[-3000:]
finally:server.shutdown()
print('PASS: 3-store reading, no writes, scope, cached payload, details, XSS, logout, failed fetch')
