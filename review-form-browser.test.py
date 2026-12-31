from pathlib import Path
import os, subprocess, tempfile
s=Path('index.html').read_text()
assert 'id="portalReturn" class="portal-return" href="./portal.html"' in s
assert 'f.replaceChildren(product,makeProductFeedbackLink(j),workflow)' in s
def block(a,b): return s[s.index(a):s.index(b,s.index(a)+len(a))]
src='\n'.join(block(a,b) for a,b in [('function node(', 'function storeBadge('),('function productFeedbackHref(', 'function openDetail('),('function specDefinitions(', 'function addProductTypeReview('),('function productTypeChange(', 'function addSafetyReview('),('function renderReview(', 'function addIdentityCorrection('),('const fieldLabels=', 'function numericSpecCandidates('),('async function addConfirmation(', 'function visibleDelivery(')])
stub="""
const calls=[],activeSubmissions=new Set(),specQueued=new Map();
let activeUserId='staff',activeTab='',reviewGroup='',catalogMode=false,isAdmin=true;
const jobView=()=>({group:'attention'}), variationSpecReview=()=>null;
const actionGuidance=()=>'', errorLabel=()=>'';
const missingSpecs=p=>!!p['基本必須属性不足']?.length;
const addPrices=()=>new Map(), competitorSource=async()=>({fields:{}}),markCorrectionSaved=()=>{},render=()=>{},saveView=()=>{},refresh=async()=>{};
const $=()=>({open:false});
const competitorLinkValue=()=>({url:'https://www.amazon.co.jp/dp/B0DNSPMXG5'});
const packageCalls=[];
const db={functions:{invoke:async(name,args)=>{packageCalls.push({name,args});return {data:{status:'ok',readOnly:true,asin:'B0DNSPMXG5',values:args.body.scope==='item'?{length_cm:11,width_cm:6,height_cm:3,size:'M',item_weight_g:88}:{package_length_cm:12,package_width_cm:8,package_height_cm:4,package_weight_g:100}}};}},from:t=>({select:()=>({eq:()=>({maybeSingle:async()=>t==='listing_jobs'?{data:{source_data:{approval_sources:{editing:{book_id:'mock-sheet'}}}}}:{data:{specs:{}}}})})})};
async function operationRpc(name,args){calls.push({name,args});return {error:null};}
function check(ok,label){if(!ok)throw Error(label);}
"""
# actual browser, stub only external services
test="""
(async()=>{try{
 for(const account_code of ['HAPPYSUGAR','Akaaka','SunnyGlow']){
   const j={account_code,our_sku:'SG+1 & 2',asin:'B0HX8XMTX3',title:'商品 & #日本語'};
   const link=makeProductFeedbackLink(j);
   const raw=link.getAttribute('href'), url=new URL(raw,'https://example.test/a/index.html'), ctx=new URLSearchParams(url.hash.slice(1));
   check(url.pathname==='/a/feedback.html'&&url.searchParams.get('app')==='registration'&&url.searchParams.get('compose')==='1','feedback launch URL');
   check(ctx.get('store')===account_code&&ctx.get('sku')===j.our_sku&&ctx.get('asin')===j.asin&&ctx.get('product')===j.title,'exact product context');
   check(link.target==='_blank'&&link.rel==='noopener noreferrer'&&link.textContent==='改善ノートに記載','preserve existing detail');
   const catalog=makeProductFeedbackLink({account_code,amazon_sku:'AMAZON-SKU',_catalog:{asin:'B0HX8XMTX3'}});
   check(new URLSearchParams(new URL(catalog.getAttribute('href'),'https://example.test').hash.slice(1)).get('sku')==='AMAZON-SKU','catalog fallback');
 }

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
 // The same Amazon feedback on two children is one concise instruction,
 // with original details available only to administrators on demand.
 for(const account_code of ['HAPPYSUGAR','Akaaka','SunnyGlow']){
 const raw='商品に最も適した商品タイプを用意することで、出品者と購入者の体験がともに向上します。そのため、商品タイプがPLANT_SEEDからARTIFICIAL_PLANTに更新されました。選択した元の商品タイプが正しいと思われる場合は、タイトル、商品説明、商品仕様などのSKU属性をPLANT_SEEDにより一致するように変更することもできます。';
 const review={kind:'amazon',code:'variation_preview_rejected',issues:['child1','child2'].map(sku=>({field:sku+'：product_type',reason:raw}))};
 const j={id:'type-'+account_code,our_sku:'child1',account_code,updated_at:'2026-12-26',last_error:raw+raw,checkpoint:{node_variation_review:true,node_variation:{key:'group',items:[{ourSku:'child1'},{ourSku:'child2'}]},node_review_detail:review}};
 const host=document.createElement('section');document.body.append(host);
 isAdmin=false;renderReview(host,j,review);await addConfirmation(host,j,{});
 check(host.innerText.includes('植物の種 → 人工植物'),'human type names');
 check(!host.innerText.includes('PLANT_SEED')&&!host.innerText.includes('出品者と購入者'),'no raw text');
 check(host.querySelector('button').textContent==='商品分類を再チェック','action');
 check(host.querySelectorAll('input,select').length===0,'never fabricate input');
 await host.querySelector('form').onsubmit(new Event('submit'));
 check(calls.at(-1).name==='save_oem_review'&&Object.keys(calls.at(-1).args.attributes).length===0,'safe recheck');
 host.replaceChildren();isAdmin=true;renderReview(host,j,review);
 check(host.querySelector('details')&&!host.querySelector('details').open,'admin raw collapsed');
 check(!host.innerText.includes('PLANT_SEED'),'closed details not visible');
 check(conciseReviewLines(review).length===1,'duplicate grouped');
 host.remove();
 }
 // No-input cases do not claim to have been repaired.
 for(const account_code of ['HAPPYSUGAR','Akaaka','SunnyGlow']){
  const kinds=['closure','inner','outer','manufacturer_minimum_age','manufacturer_maximum_age','stones'];
  const review={kind:'amazon',code:'variation_preview_rejected',issues:kinds.flatMap(field=>['A','B'].map(child=>({field:child+'：'+field,reason:'Amazon必須項目を確認してください。'})))};
  const job={id:account_code,account_code,our_sku:'A',updated_at:'2026-12-26',checkpoint:{node_variation_review:true,node_review_detail:review}};
  const host=document.createElement('section');document.body.append(host);
  isAdmin=false;renderReview(host,job,review);await addConfirmation(host,job,{});
  check(host.innerText.includes('留め具・開閉方式')&&host.innerText.includes('2種類'),'concise child count');
  check(!host.innerText.includes('manufacturer_minimum_age')&&!host.innerText.includes('stones'),'no technical identifiers');
  check(host.querySelector('summary').textContent.includes('ほか3項目'),'all omitted items accessible');
  check(host.querySelector('button').textContent==='不足項目を再チェック','recheck not false repair');
  host.replaceChildren();
  const theme={kind:'variation',code:'variation_theme_review',issues:[{field:'バリエーションテーマ',reason:'Amazonの許可テーマを確認してください。'}]};
  await addConfirmation(host,{...job,checkpoint:{node_variation_review:true,node_review_detail:theme}},{});
  check(host.querySelector('button').textContent==='バリエーションを再チェック','theme allows recheck without master rename');
  check(host.innerText.includes('商品マスターの名前は変更不要です'),'theme name preservation guidance');
  check(host.querySelectorAll('input,select').length===0,'no invented controls');
  host.remove();
 }
 // Competition package reference is deliberately copied, not submitted or assumed measured.
 for(const account_code of ['HAPPYSUGAR','Akaaka','SunnyGlow']){
  const j={id:account_code,account_code,our_sku:'package-test',title:'梱包テスト',updated_at:'2026-12-27',checkpoint:{node_review_detail:{kind:'research'}},last_error:'FBA手数料：正の円金額が必要です'};
  const keys=['package_length_cm','package_width_cm','package_height_cm','package_weight_g'];
  const prep={'入力項目定義':{fields:keys.map(key=>({key,type:'number',label:key,min:0.01}))},'基本必須属性不足':keys};
  const host=document.createElement('section');document.body.append(host);await addConfirmation(host,j,prep);
  const inputs=[...host.querySelectorAll('input[type=number]')];check(inputs.length===4,'package fields');
  inputs[0].value='14';inputs[0].dispatchEvent(new Event('input',{bubbles:true}));
  const before=calls.length;const fetch=[...host.querySelectorAll('button')].find(b=>b.textContent==='競合の梱包情報を取得');
  await fetch.onclick();check(packageCalls.at(-1).name==='oem-competitor-package-reference'&&packageCalls.at(-1).args.body.sku==='package-test','correct competitor job');
  check(inputs[1].value===''&&calls.length===before,'fetch no write');
  const copy=[...host.querySelectorAll('button')].find(b=>b.textContent==='同じ梱包仕様なので空欄へコピー');check(!copy.hidden,'copy visible');
  copy.onclick();check(inputs.map(i=>i.value).join(',')==='14,8,4,100','copy blanks only');check(calls.length===before,'no auto submission');
  await host.querySelector('form').onsubmit(new Event('submit'));
  check(calls.at(-1).args.attributes.package_length_cm==='14'&&calls.at(-1).args.attributes.package_weight_g==='100','explicit save exact values');
  host.remove();
 }
 // Product-size reference never populates package data and handles explicit scalar units.
 for(const account_code of ['HAPPYSUGAR','Akaaka','SunnyGlow']){
  const j={id:account_code,account_code,our_sku:'item-test',title:'サイズテスト',updated_at:'2026-12-27',checkpoint:{},last_error:''};
  const fields=[{key:'width_cm',type:'number',label:'幅',min:.01},{key:'item_length',type:'number',label:'長さ',min:.01},{key:'item_length__unit',type:'string',label:'長さの単位',enum:['millimeters']},{key:'size',type:'string',label:'サイズ'},{key:'package_weight_g',type:'number',label:'梱包重量',min:.01},{key:'item_weight',type:'number',label:'単位未取得の本体重量',min:.01}];
  const prep={'入力項目定義':{fields},'基本必須属性不足':fields.map(f=>f.key)};
  const host=document.createElement('section');document.body.append(host);await addConfirmation(host,j,prep);
  const before=calls.length;const fetch=[...host.querySelectorAll('button')].find(b=>b.textContent==='競合の商品サイズを取得');check(!!fetch,'item button');
  await fetch.onclick();check(packageCalls.at(-1).args.body.scope==='item','separate item scope');
  const copy=[...host.querySelectorAll('button')].find(b=>b.textContent==='同じ商品仕様なので空欄へコピー');copy.onclick();
  const inputs=[...host.querySelectorAll('input[type=number]')];
  check(inputs.map(i=>i.value).join(',')==='6,110,,,88','correct unit, no package/unitless copy, explicit grams only '+inputs.map(i=>i.value));
  check([...host.querySelectorAll('select')].some(x=>x.value==='millimeters'),'unit paired');
  const sizeInput=host.querySelector('input[aria-label="サイズの自由入力"]');check(sizeInput.value==='M','size copied with picker in sync');
  check(calls.length===before,'no submission');
  host.remove();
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
 // A thickness recorded in the source is never saved as height automatically.
 const ear={id:'ear',our_sku:'SG-SET-2610-005',account_code:'SunnyGlow',updated_at:'2026-12-27',title:'耳模型',checkpoint:{}};
 const earPrep={'基本必須属性不足':['item_dimensions'],'入力項目定義':{fields:[{key:'height_cm',type:'number',min:.01,label:'高さ（cm・実測）'}],dimensions:{thickness:1.5}}};
 const earHost=document.createElement('section');document.body.append(earHost);await addConfirmation(earHost,ear,earPrep);
 const height=earHost.querySelector('input[type=number]'),use=[...earHost.querySelectorAll('button')].find(b=>b.textContent.includes('高さと厚さが一致する場合'));
 const n=calls.length;check(height.value===''&&use,'height remains blank until staff confirms');
 use.click();check(height.value==='1.5'&&calls.length===n,'explicit confirmation only fills field');
 earHost.remove();
 const slipper={...ear,id:'slipper',our_sku:'SG-GEN-2611-808'};
 const slipperHost=document.createElement('section');document.body.append(slipperHost);
 await addConfirmation(slipperHost,slipper,{'基本必須属性不足':['footwear_size'],'入力項目定義':{fields:[],errors:{footwear_size:"属性'靴サイズ表記単位(国)'には期待値がありません。"}}});
 check(slipperHost.innerText.includes('有効な選択肢がなく')&&slipperHost.innerText.includes('定義修正後に再チェック'),'missing choices guidance');
 check(!slipperHost.querySelector('input')&&calls.length===n,'no fabricated footwear input or mutation');
 slipperHost.remove();
 const shoeHost=document.createElement('section');document.body.append(shoeHost);
 const shoeFields=[{key:'footwear_size__size_class',type:'string',label:'表記方法',enum:['alpha','measurement_range'],enumNames:['アルファベット','範囲']},{key:'footwear_size__size',type:'string',label:'適応足サイズ',enum:['one_size','measurement_25_point_0_centimeters'],dependsOn:'footwear_size__size_class',enumByValue:{alpha:['one_size'],measurement_range:['measurement_25_point_0_centimeters']}},{key:'footwear_size__to_size',type:'string',label:'上限',enum:['__single_size__','measurement_27_point_0_centimeters'],dependsOn:'footwear_size__size_class',enumByValue:{alpha:['__single_size__'],measurement_range:['measurement_27_point_0_centimeters']}}];
 await addConfirmation(shoeHost,slipper,{'基本必須属性不足':['footwear_size'],'入力項目定義':{fields:shoeFields,errors:{}}});
 const [cls,sz,last]=shoeHost.querySelectorAll('select');
 check(sz.options.length===1&&last.options.length===1,'dependent sizes initially empty');
 cls.value='alpha';cls.dispatchEvent(new Event('change',{bubbles:true}));check(sz.options.length===2&&last.value==='__single_size__','single-size choice only');
 sz.value='one_size';cls.value='measurement_range';cls.dispatchEvent(new Event('change',{bubbles:true}));
 check(sz.value===''&&last.value===''&&sz.options[1].value==='measurement_25_point_0_centimeters','invalid prior size cleared');
 check(calls.length===n,'no Amazon write for choice changes');
 shoeHost.remove();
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
