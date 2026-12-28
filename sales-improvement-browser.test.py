from pathlib import Path
import os, subprocess, tempfile, re
s=Path('sales-dashboard.html').read_text()
def block(a,b):return s[s.index(a):s.index(b,s.index(a)+len(a))]
src=block('const impDialog=', 'function impRenderCompetitors(')
src+=block('function impRenderFields(', 'function impSavedRender(')
src+=block('$("impAnalyze").onclick=', '$("impApply").onclick=')
# Use actual supplier prepare callback; mock only its dependencies.
prep=block('prep.onclick=async()=>{if(!active())return;if(impBusy)', ' copy.onclick=async()=>')
markup=re.search(r'<p id="impAnalyzeStatus"[^>]*></p>',s)
assert markup and 'ChatGPTの画面には送信されません' in s
# Link stays inside the AI dialog and keeps ongoing edits in the existing tab.
from html.parser import HTMLParser
class LinkCheck(HTMLParser):
 def __init__(self): super().__init__(); self.dialog=[]; self.link=None
 def handle_starttag(self,tag,attrs):
  attrs=dict(attrs)
  if tag=='dialog': self.dialog.append(attrs.get('id'))
  if tag=='a' and attrs.get('id')=='impFeedback': self.link=(self.dialog[-1],attrs)
 def handle_endtag(self,tag):
  if tag=='dialog' and self.dialog: self.dialog.pop()
links=LinkCheck();links.feed(s)
assert links.link[0]=='impDialog' and links.link[1]['href']=='./feedback.html?app=sales' and links.link[1]['target']=='_blank' and links.link[1]['rel']=='noopener'
stub='''
const $=id=>document.getElementById(id),BASE="https://example.invalid",KEY="test";
let session={user:{id:"u"},access_token:"token",expiry:Date.now()+999999},calls=[],mode="success",release;
const impScope={account:"AKAAKA",sku:"S",asin:"B000000001"};
function check(ok,msg){if(!ok)throw Error(msg)}
const isAsin=x=>/^B[0-9A-Z]{9}$/.test(x),esc=x=>String(x),validNumber=x=>Number.isFinite(x);
const supplierOptional=async()=>({}),supplierAiText=()=>"資料",renew=async()=>{},confirm=()=>true;
const impRenderCompetitors=()=>{};
const live={title:["現行文"],bullets:["現行箇条書き"],description:["説明"],keywords:["キーワード"]};
window.fetch=async(url,o)=>{
 const payload=JSON.parse(o.body);calls.push(payload);
 if(mode==="reject")return {ok:false,status:409,json:async()=>({error:"出品中のSKU・ASINを照合できません"})};
 if(mode==="budget")return {ok:false,status:429,json:async()=>({})};
 if(mode==="delayed")await new Promise(r=>release=r);
 return {ok:true,status:200,json:async()=>({live:mode==='analysisOnly'?{...live,analysisOnly:true}:live,summary:"改善案",priority:"優先",proposal:{title:["改善文"]},cached:true})};
};
const active=()=>true,prep=$("prep"),out=$("out"),status=$("supplierStatus"),prompt=$("prompt"),share=$("share"),scope=impScope,st={};
let files=[];
const supplierSave=async()=>{},imgAssist=async()=>null,supplierFiles=()=>[],supplierText=()=>"確認済み資料",supplierRules="推測禁止";
'''
test='''
(async()=>{try{
 impDialog.showModal();impUser="u";impP={store:"AKAAKA",sku:"S",asin:"B000000001",catalog:{title:"商品"}};
 // Every store uses same read/analyze behavior; all requests are proposal-only.
 for(const store of ["HAPPYSUGAR","AKAAKA","SUNNYGLOW"]){
 impP.store=store;mode="reject";await $("impAnalyze").onclick();
 check($("impAnalyzeStatus").textContent.includes("照合できません"),"409 visible");
 check(!$("impAnalyze").disabled,"unlocked on rejection");
 check(calls.at(-1).account===store&&calls.at(-1).action==="analyze","same store");
 }
 impLive=null;await prep.onclick();
 check(!out.hidden&&prompt.value.includes("Amazonから未取得")&&prompt.value.includes("確認済み資料"),"ChatGPT fallback without live values");
 check(status.textContent.includes("現行文は未取得"),"fallback caveat");
 check(!prep.disabled,"prepare unlock");
 mode="budget";await $("impAnalyze").onclick();check($("impAnalyzeStatus").textContent.includes("利用枠"),"quota");
 mode="delayed";const count=calls.length;const task=$("impAnalyze").onclick();
 await Promise.resolve();await Promise.resolve();check($("impAnalyze").disabled&&$("impAnalyze").textContent.includes("処理中"),"busy state");
 await $("impAnalyze").onclick();check(calls.length===count+1,"double click guard");release();await task;
 check($("impAnalyzeStatus").textContent.includes("保存済み")&&$("impFields").querySelector("textarea").value==="改善文","success rendered");
 check(!$("impAnalyze").disabled,"unlocked after success");
 mode="analysisOnly";await $("impAnalyze").onclick();check($("impApply").hidden&&$("impAnalyzeStatus").textContent.includes("反映はできません"),"analysis only cannot apply");
 mode="success";await $("impAnalyze").onclick();check(!$("impApply").hidden,"normal apply retained");
 check(calls.every(x=>x.action==="analyze"),"no Amazon mutation");
 document.title="IMPROVEMENT_OK";
 }catch(e){document.title="FAIL";document.body.textContent=e.stack}})();
'''
ids=['impClose','impAnalyze','impCompare','impApply','impImage','impHistoryReload','impPrice','impAds','prep','share']
html='<meta charset=utf-8><title>pending</title><dialog id="impDialog">' + ''.join(f'<button id="{i}"></button>' for i in ids) + '<input id="impCompetitors"><p id="impStatus"></p>'+markup[0]+'<div id="impFields"></div><div id="impAdvice"></div><p id="impImagePlan"></p><details id="impTextEditor"></details><div id="out" hidden></div><textarea id="prompt"></textarea><p id="supplierStatus"></p></dialog><script>'+stub+src+prep+test+'</script>'
with tempfile.TemporaryDirectory() as tmp:
 p=Path(tmp)/'test.html';p.write_text(html)
 r=subprocess.run([os.environ.get('CHROME','google-chrome'),'--headless','--no-sandbox','--disable-gpu','--dump-dom','--virtual-time-budget=4000',p.as_uri()],text=True,capture_output=True,check=True)
 if '<title>IMPROVEMENT_OK</title>' not in r.stdout:raise AssertionError(r.stdout[-6000:])
print('PASS: three-store 409, quota, busy/double click, successful analysis, ChatGPT fallback without live listing, no Amazon writes')
