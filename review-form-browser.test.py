from pathlib import Path
import os, subprocess, tempfile
s=Path('index.html').read_text()
def block(a,b): return s[s.index(a):s.index(b,s.index(a)+len(a))]
src='\n'.join(block(a,b) for a,b in [('function node(', 'function storeBadge('),('function specDefinitions(', 'function addProductTypeReview('),('function repairGuidance(', 'function addSafetyReview('),('const fieldLabels=', 'function numericSpecCandidates('),('async function addConfirmation(', 'function visibleDelivery(')])
stub="""
const calls=[],activeSubmissions=new Set(),specQueued=new Map();
let activeUserId='staff',activeTab='',reviewGroup='',catalogMode=false,isAdmin=true;
const jobView=()=>({group:'attention'}), variationSpecReview=()=>null;
const missingSpecs=p=>!!p['基本必須属性不足']?.length;
const addPrices=()=>new Map(), competitorSource=async()=>({fields:{}}),markCorrectionSaved=()=>{},render=()=>{},saveView=()=>{},refresh=async()=>{};
const $=()=>({open:false});
const db={from:t=>({select:()=>({eq:()=>({maybeSingle:async()=>t==='listing_jobs'?{data:{source_data:{approval_sources:{editing:{book_id:'mock-sheet'}}}}}:{data:{specs:{}}}})})})};
async function operationRpc(name,args){calls.push({name,args});return {error:null};}
function check(ok,label){if(!ok)throw Error(label);}
"""
# actual browser, stub only external services
test="""
(async()=>{try{
 for(const account_code of ['HAPPYSUGAR','Akaaka','SunnyGlow']){
 const j={id:account_code,account_code,our_sku:'fixture',title:'洗車グローブ',updated_at:'2026-12-26',last_error:'外注・編集側の最新データと登録用の文章、画像または参照先が異なります。',checkpoint:{node_review_detail:{kind:'source',issues:[{field:'元データ',reason:'不一致'}]}}};
 const old={'基本必須属性不足':['color','size']};
 const host=document.createElement('section');document.body.append(host);
 await addConfirmation(host,j,old);
 check(host.querySelectorAll('input,select').length===0,'stale controls '+account_code);
 check(host.querySelector('button').textContent==='元データを再取得して再申請','retry label');
 await host.querySelector('form').onsubmit(new Event('submit'));
 const sent=calls.at(-1);
 check(sent.name==='save_oem_review' && Object.keys(sent.args.attributes).length===0 && !!sent.args.external_resolution,'source retry payload');
 host.remove();
 const good={'基本必須属性不足':['size','color'],'入力項目定義':{fields:[{key:'size',type:'string',label:'サイズ'},{key:'color',type:'string',label:'カラー'}]}};
 const formHost=document.createElement('section');document.body.append(formHost);
 await addConfirmation(formHost,{...j,checkpoint:{},last_error:''},good);
 const [size,color]=formHost.querySelectorAll('select.spec-choice');
 check(!!size && !!color,'spec picks');
 size.value=[...size.options].find(o=>o.textContent==='フリーサイズ').value;
 size.dispatchEvent(new Event('change',{bubbles:true}));
 color.value='custom';color.dispatchEvent(new Event('change',{bubbles:true}));
 const input=formHost.querySelector('input[aria-label="カラーの自由入力"]');
 check(!input.hidden,'custom visible');
 input.value='イエロー';input.dispatchEvent(new Event('input',{bubbles:true}));
 check(formHost.querySelector('form').checkValidity(),'valid inputs');
 await formHost.querySelector('form').onsubmit(new Event('submit'));
 const attr=calls.at(-1).args.attributes;
 check(attr.size==='フリーサイズ'&&attr.color==='イエロー','exact payload '+JSON.stringify(attr));
 check(calls.at(-1).args.external_resolution===null,'no external note for valid spec');
 formHost.remove();
 }
 // Amazon's nested anyOf examples remain optional; explicit custom text is preserved.
 const walletField={key:'outer__material__value',type:'string',label:'外側の素材・仕様（表地）',schemaCandidates:['フェイクレザー','ポリウレタン'],maxLength:500};
 const walletLabel=node('label','外側の素材・仕様'),walletInput=node('input');walletInput.type='text';walletInput.required=true;walletLabel.append(walletInput);document.body.append(walletLabel);
 check(addSpecExamplePicker(walletLabel,walletInput,walletField,'財布',{}),'wallet schema choices');
 const walletPicker=walletLabel.querySelector('select');
 check(walletPicker.value==='' && walletInput.value==='','no default wallet spec');
 walletPicker.value='0';walletPicker.dispatchEvent(new Event('change',{bubbles:true}));check(walletInput.value==='フェイクレザー','Amazon example exact value');
 walletPicker.value='custom';walletPicker.dispatchEvent(new Event('change',{bubbles:true}));walletInput.value='合成皮革';walletInput.dispatchEvent(new Event('input',{bubbles:true}));check(!walletInput.hidden && walletInput.value==='合成皮革','custom wallet value');
 walletLabel.remove();
 document.title='REVIEW_OK';document.body.textContent='Three stores: six actual DOM submissions, mocked RPC, passed';
 }catch(e){document.title='REVIEW_FAIL';document.body.textContent=e.stack;}})();
"""
with tempfile.TemporaryDirectory() as tmp:
    html=Path(tmp)/'review-test.html'
    html.write_text('<meta charset=utf-8><title>pending</title><body><script>'+stub+src+test+'</script>')
    result=subprocess.run([os.environ.get('CHROME','google-chrome'),'--headless','--no-sandbox','--disable-gpu','--dump-dom','--virtual-time-budget=3000',html.as_uri()],check=True,text=True,capture_output=True)
    if '<title>REVIEW_OK</title>' not in result.stdout:
        raise AssertionError(result.stdout[-4000:])
    print('Three stores: six DOM submissions with mocked RPC passed')
