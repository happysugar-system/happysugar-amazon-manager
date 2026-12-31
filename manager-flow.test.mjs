import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
const text=html.slice(html.lastIndexOf('<script type="module">'),html.lastIndexOf('</script>'));
function slice(a,b){return text.slice(text.indexOf(a),text.indexOf(b,text.indexOf(a)+a.length))}
const context=vm.createContext({console,Date,Map,Set});
vm.runInContext(`
const savedCorrections=new Map(),registrationRequests=new Map(),specReceipts=new Map(),specQueued=new Map();
const outcomes={},dispositionLabels={};
function imageLabel(j){return j.imageError?'image error':''}
function aplusLabel(){return ''} function actionGuidance(){return 'check'} function progressLabel(){return 'running'}
`+slice('function productTypeChange(', 'function conciseReviewLines(')+slice('function savedCorrectionPending(', 'function approvalAvailable(')+slice('function approvalAvailable(', 'function actionGuidance(')+slice('function variationBatchPending(', 'const variationBatchJobs='), context);
const evalIn=s=>vm.runInContext(s,context);
const job={id:'one',status:'draft',stage:'validation',updated_at:'2026-12-19T00:00:00Z',checkpoint:{node_manual_review:true,node_review_detail:{kind:'variation'},node_progress:{phase:'finished'},node_waiting_for_specs:true}};
const asJob=j=>JSON.stringify(j);
test('single/set/variation stale row after successful save is processing, next validation failure is attention',()=>{
 for(const type of ['single','set','variation']){
 const j={...job,id:type,source_data:{product_type:type},imageError:true};
 evalIn('markCorrectionSaved('+asJob(j)+')');
 assert.equal(evalIn('jobView('+asJob(j)+').group'),'waiting');
 const newer={...j,updated_at:'2026-12-19T00:01:00Z'};
 assert.equal(evalIn('jobView('+asJob(newer)+').group'),'attention');
 }
});
test('durable group recheck remains processing with expired old claim timestamp',()=>{
 const j={...job,checkpoint:{...job.checkpoint,node_variation_review:true,node_preflight_resume:true,node_child_spec_recheck:{saved_at:'2026-12-19T00:00:00Z',claimed_at:'2026-12-19T00:01:00Z'}}};
 assert.equal(evalIn('jobView('+asJob(j)+').group'),'waiting');
});
test('retained variation price approval does not require an old preview',()=>{
 const j={...job,checkpoint:{...job.checkpoint,node_variation_review:true,registration_proposal:{node:true,kind:'variation',confirmed:false,validated_at:'token',price:1200,price_revision:'r',preview_submission_id:null},node_price_revision:'r'}};
 evalIn("registrationRequests.set('one','token')");
 assert.equal(evalIn('priceApproved('+asJob(j)+')'),true);
 assert.equal(evalIn('approvalAvailable('+asJob(j)+')'),false);
 const changed={...j,checkpoint:{...j.checkpoint,node_price_revision:'next'}};
 assert.equal(evalIn('priceApproved('+asJob(changed)+')'),false);
 evalIn("registrationRequests.clear()");
 assert.equal(evalIn('priceApproved('+asJob(j)+')'),false);
});
test('finished job wins over a local correction marker',()=>{
 const j={...job,status:'completed',asin:'ASIN',fnsku:'FNSKU',aplus_status:'APPROVED',checkpoint:{listing_registered:true,master_synced:true}};
 evalIn('markCorrectionSaved('+asJob(job)+')');
 assert.equal(evalIn('jobView('+asJob(j)+').group'),'completed');
});

vm.runInContext(slice('function variationMembers(', 'const variationScans'),context);
test('parent placeholder does not shift child names, including SG-GEN-2610-744 format',()=>{
  const group={items:[{}, {ourSku:'744'}, {ourSku:'745'}],labels:['イエロー','ブルー']};
  const actual=evalIn('JSON.stringify(variationMembers('+JSON.stringify(group)+').map(x=>[x.item.ourSku,x.label]))');
  assert.deepEqual(JSON.parse(actual),[['744','イエロー'],['745','ブルー']]);
});
test('child-specific Amazon color takes precedence over mismatched labels',()=>{
  const group={items:[{ourSku:'a',body:{attributes:{color:[{value:'Sサイズ'}]}}},{ourSku:'b',label:'Lサイズ'}],labels:['不一致']};
  assert.equal(evalIn('variationMembers('+JSON.stringify(group)+')[0].label'),'Sサイズ');
  assert.equal(evalIn('variationMembers('+JSON.stringify(group)+')[1].label'),'Lサイズ');
});
test('full group with missing representative child still displays batch form',()=>{
 const j={checkpoint:{node_variation_review:true,node_review_detail:{kind:'variation',childReviews:[{childSku:'b',fields:[{key:'size'}]}]},node_variation:{items:[{ourSku:'a'},{ourSku:'b'}],labels:['S','L']}}};
 assert.equal(evalIn('variationSpecReview('+JSON.stringify(j)+').item.ourSku'),'b');
});
test('copy all matching blank child fields, without overwriting or copying invalid enum/number values',()=>{
 const make=(value='',allowed=null,max=Infinity)=>({
   value,disabled:false,readOnly:false,events:0,syncs:0,
   checkValidity(){return (!allowed||allowed.includes(this.value))&&(!Number.isFinite(max)||Number(this.value)<=max);},
   _syncSpecPicker(){this.syncs++;},dispatchEvent(){this.events++;}
 });
 context.Event=class {constructor(type,options){this.type=type;this.bubbles=options.bubbles;}};
 const source=new Map([['size',make('40 x 60 cm (長方形)')],['length_cm',make('60')],['material',make('綿')],['color',make('グレー')],['package_weight_g',make('200')],['care_instructions',make('手洗い')],['blank',make('')]]);
 const a=new Map([['size',make('', ['40 x 60 cm (長方形)'])],['length_cm',make('70')],['material',make('')],['color',make('', ['ブルー'])],['package_weight_g',make('',null,100)],['care_instructions',make('')],['blank',make('')],['other',make('')]]);
 const b=new Map([['size',make('')],['length_cm',make('')],['color',make('', ['グレー'])],['package_weight_g',make('')],['other',make('')],['blocked',{...make(''),disabled:true}]]);
 context.controls=new Map([['source',source],['a',a],['b',b]]);
 assert.equal(evalIn("copyChildSpecValues(controls,'source',{blank:'old',other:'保存済み',blocked:'x'})"),9);
 assert.equal(a.get('size').value,'40 x 60 cm (長方形)');
 assert.equal(a.get('size').events,1);assert.equal(a.get('size').syncs,1);
 assert.equal(a.get('length_cm').value,'70');
 assert.equal(a.get('color').value,'');assert.equal(a.get('package_weight_g').value,'');
 assert.equal(a.get('material').value,'綿');assert.equal(a.get('blank').value,'');
 assert.equal(b.get('color').value,'グレー');assert.equal(b.get('blocked').value,'');
 assert.equal(b.get('other').value,'保存済み');assert.equal(source.get('length_cm').value,'60');
 assert.equal(evalIn("copyChildSpecValues(controls,'source',{blank:'old',other:'保存済み',blocked:'x'})"),0);
});

const choiceContext=vm.createContext({URL});
vm.runInContext(slice('function competitorProductUrl(', 'function variationMembers('),choiceContext);
const choiceEval=s=>vm.runInContext(s,choiceContext);
test('competitor opens canonical Japanese Amazon product URL, never arbitrary hosts',()=>{
  for(const raw of ['B0C9P4RL9S','http://amazon.co.jp/dp/B0C9P4RL9S','amazon.co.jp/item/dp/B0C9P4RL9S?ref=foo'])assert.equal(choiceEval('competitorProductUrl('+JSON.stringify(raw)+')'),'https://www.amazon.co.jp/dp/B0C9P4RL9S');
  for(const raw of ['javascript:alert(1)','https://amazon.co.jp.evil.com/dp/B0C9P4RL9S','https://evil@amazon.co.jp/dp/B0C9P4RL9S','https://amazon.com/dp/B0C9P4RL9S'])assert.equal(choiceEval('competitorProductUrl('+JSON.stringify(raw)+')'),null);
});
test('group link is clearly shared, and verified child reference takes precedence',()=>{
  const j={checkpoint:{node_variation:{items:[]}}},src={fields:{'競合URL':'https://amazon.co.jp/dp/B0C9P4RL9S'}};
  const evaluate=item=>JSON.parse(choiceEval('JSON.stringify(competitorLinkValue('+JSON.stringify(j)+','+JSON.stringify(item)+','+JSON.stringify(src)+'))'));
  assert.deepEqual(evaluate(null),{url:'https://www.amazon.co.jp/dp/B0C9P4RL9S',shared:true});
  assert.deepEqual(evaluate({pricing:{competitorAsin:'B0D1MVGQQL'}}),{url:'https://www.amazon.co.jp/dp/B0D1MVGQQL',shared:false});
});
test('text examples cover requested care, fabric and weight fields without overriding Amazon enum or numeric fields',()=>{
  for(const key of ['care_instructions','fabric_type','weight_classification'])assert.ok(choiceEval('specInputExamples({type:"string",key:'+JSON.stringify(key)+'}).length')>0);
  assert.equal(choiceEval('specInputExamples({type:"string",key:"fabric_type",enum:["A","B"]}).length'),0);
  assert.equal(choiceEval('specInputExamples({type:"number",key:"weight_classification"}).length'),0);
  assert.equal(choiceEval('specInputExamples({type:"string",key:"fabric_type",maxLength:1}).length'),0);
});


test('A+ image failure retries only a registered and fully reconciled listing',()=>{
 const context2=vm.createContext({});
 vm.runInContext(slice('function canRetryAplusImages(', 'function addAplusImageRetry('),context2);
 const j={status:'needs_review',stage:'aplus',asin:'ASIN',fnsku:'FNSKU',checkpoint:{node_registration:true,listing_registered:true,master_synced:true,fba_confirmed:true,node_aplus:{phase:'images',error:{message:'HTTP 400'}}}};
 const can=x=>vm.runInContext('canRetryAplusImages('+JSON.stringify(x)+')',context2);
 assert.equal(can(j),true);
 assert.equal(can({...j,status:'processing'}),false);
 assert.equal(can({...j,asin:null}),false);
 assert.equal(can({...j,aplus_key:'existing'}),false);
 assert.equal(can({...j,checkpoint:{...j.checkpoint,node_aplus_create_attempted:true}}),false);
});

test('budget waits and final budget failures explain why instead of silently preparing',()=>{
  const j={id:'budget',status:'draft',checkpoint:{node_progress:{phase:'finished'},node_review_detail:{kind:'ai_budget_wait',issues:[{reason:'予算の残りが不足'}]},node_preparation_next_at:'2026-12-22T05:00:00Z'}};
  assert.equal(evalIn('jobView('+asJob(j)+').group'),'preparing');
  assert.equal(evalIn('jobView('+asJob(j)+').label'),'AI利用状況の再確認待ち');
  const halted={...j,checkpoint:{...j.checkpoint,node_manual_review:true,node_preparation_next_at:null}};
  assert.equal(evalIn('jobView('+asJob(halted)+').group'),'attention');
  assert.equal(evalIn('jobView('+asJob(halted)+').label'),'AI処理を要確認');
});

test('same staff authentication notifications do not reinitialize the workspace',async()=>{
 const ctx=vm.createContext({calls:[]});
 vm.runInContext("let activeUserId='staff-a',initializingUserId=null,recovering=false; async function session(s){calls.push(s?.user?.id??null)};"+slice('function isRepeatedSession(', "$('forgotPassword').onclick"),ctx);
 for(const event of ['SIGNED_IN','INITIAL_SESSION'])await vm.runInContext("handleSessionEvent("+JSON.stringify(event)+",{user:{id:'staff-a'}})",ctx);
 assert.equal(ctx.calls.length,0);
 await vm.runInContext("initializingUserId='staff-b'; handleSessionEvent('SIGNED_IN',{user:{id:'staff-b'}})",ctx);
 assert.equal(ctx.calls.length,0);
 await vm.runInContext("initializingUserId=null; handleSessionEvent('SIGNED_IN',{user:{id:'staff-b'}})",ctx);
 await vm.runInContext("handleSessionEvent('SIGNED_OUT',null)",ctx);
 assert.deepEqual([...ctx.calls],['staff-b',null]);
});
test('automatic refresh never replaces an open detail or unsent inline edits',()=>{
 const state={hidden:false,appHidden:false,dialog:false,dirty:false,focused:false};
 const doc={get hidden(){return state.hidden},querySelector(s){return s==='dialog[open]'?state.dialog:state.dirty},activeElement:{closest(){return state.focused}}};
 const ctx=vm.createContext({document:doc,$:()=>({hidden:state.appHidden})});
 vm.runInContext(slice('function canAutoRefresh(', 'function renderPreservingScroll('),ctx);
 assert.equal(vm.runInContext('canAutoRefresh()',ctx),true);
 for(const key of Object.keys(state)){state[key]=true;assert.equal(vm.runInContext('canAutoRefresh()',ctx),false,key);state[key]=false;}
 assert.ok(text.includes("if(background&&!canAutoRefresh())return;"));
 assert.ok(text.includes("if(document.hidden)saveView()"));
});
test('keyword drafts are isolated by store SKU ASIN and original text and cleared on successful update',()=>{
 const ctx=vm.createContext({});
 vm.runInContext(slice('const keywordDraftKey=', 'const viewKey'),ctx);
 const make=(account_code,amazon_sku,asin,original)=>vm.runInContext('keywordDraftKey('+JSON.stringify({account_code,amazon_sku,asin})+','+JSON.stringify(original)+')',ctx);
 const key=make('A','S','B','long');
 assert.notEqual(key,make('B','S','B','long'));
 assert.notEqual(key,make('A','T','B','long'));
 assert.notEqual(key,make('A','S','C','long'));
 assert.notEqual(key,make('A','S','B','new'));
 assert.ok(text.includes('keywordDrafts.get(draftKey)??finding.keyword_text'));
 assert.ok(text.includes('keywordDrafts.delete(draftKey)'));
 assert.ok(text.includes('keywordDrafts.clear()'));
});

test('free keyword shortening keeps entire terms, removes duplicate variants, and respects both limits',()=>{
 const ctx=vm.createContext({TextEncoder});
 vm.runInContext(slice('function keywordTerms(', 'function renderCatalogDetail('),ctx);
 const shorten=value=>vm.runInContext('shortenKeywords('+JSON.stringify(value)+')',ctx);
 assert.equal(shorten('手袋 手袋 指無し 指なし DIY diy'),'手袋 指無し DIY');
 const text=Array.from({length:80},(_,i)=>'単語'+i).join(' ')+' 便利 人気';
 const result=shorten(text);
 assert.ok([...result].length<=165&&Buffer.byteLength(result)<=500);
 assert.ok(result.split(' ').every(w=>text.split(' ').includes(w)));
 assert.ok(!result.includes('便利'));
 assert.equal(shorten('😀'.repeat(200)),'');
});
test('AI and free shortening only edit the draft; Amazon update still requires form submit',()=>{
 const block=slice('free.onclick=()=>{','const refresh=async(id)=>{');
 assert.ok(block.includes("db.functions.invoke('oem-keyword-optimize'"));
 assert.ok(block.includes('applySuggestion(completed)'));
 assert.ok(block.includes('completeOptimizedKeywords(data.keywords,finding.keyword_text)'));
 assert.ok(!block.includes('request_oem_amazon_long_keywords'));
 assert.ok(text.includes("operationRpc('request_oem_amazon_long_keywords'"));
});

test('verified long keyword correction removes only the matching finding without closing the detail',()=>{
 const ctx=vm.createContext({catalogRows:[{account_code:'A',amazon_sku:'SKU',asin:'B',findings:[{code:'long_keywords',keyword_text:'old'},{code:'100238'}]},{account_code:'A',amazon_sku:'OTHER',asin:'C',findings:[{code:'long_keywords',keyword_text:'old'}]}],record:{account_code:'A',amazon_sku:'SKU',asin:'B'},finding:{keyword_text:'old'},renders:0});
 vm.runInContext("function renderPreservingScroll(){renders++}"+slice('const removeVerifiedFinding=()=>{','const refresh=async(id)=>{')+'removeVerifiedFinding();',ctx);
 assert.equal(ctx.catalogRows.length,2);assert.equal(ctx.catalogRows[0].findings.length,1);assert.equal(ctx.catalogRows[0].findings[0].code,'100238');assert.equal(ctx.catalogRows[1].findings[0].code,'long_keywords');assert.equal(ctx.renders,1);
});

test('catalog image repair labels the exact slot and removes only the verified image error',()=>{
 const ctx=vm.createContext({catalogRows:[{account_code:'A',amazon_sku:'S',asin:'B',findings:[{code:'100238',label:'画像PT06はAmazonの画像基準に違反しています。'},{code:'100238',label:'画像PT07はAmazonの画像基準に違反しています。'},{code:'long_keywords'}]}],renders:0});
 vm.runInContext("function renderPreservingScroll(){renders++}"+slice('function catalogImageVariant(','function addCatalogImageRepair('),ctx);
 assert.equal(vm.runInContext("imageVariantLabel('PT06')",ctx),'7枚目の画像（PT06）');
 vm.runInContext("removeVerifiedImageFinding({account_code:'A',amazon_sku:'S',asin:'B'},'PT06')",ctx);
 assert.deepEqual(Array.from(ctx.catalogRows[0].findings,f=>f.code),['100238','long_keywords']);
 assert.equal(ctx.renders,1);
});

test('short cached AI candidate uses the remaining character budget without another AI request',()=>{
 const ctx=vm.createContext({TextEncoder});
 vm.runInContext(slice('function keywordTerms(', 'function renderCatalogDetail('),ctx);
 const complete=(candidate,source)=>vm.runInContext('completeOptimizedKeywords('+JSON.stringify(candidate)+','+JSON.stringify(source)+')',ctx);
 const candidate='リップスタンド コスメ収納ボックス 収納ケース 化粧品収納 仕切り収納 仕切り付き アクリル収納ケース 透明 ケース';
 const source=candidate+' 口紅収納 メイク用品 化粧品整理 ディスプレイ 卓上収納 コスメケース リップ収納 口紅ケース メイクボックス リップホルダー 小物入れ 化粧台 整理整頓 透明収納 メイク収納 化粧品ケース 化粧小物 小物収納 便利 おすすめ';
 const result=complete(candidate,source);
 assert.ok(result.startsWith(candidate));
 assert.ok([...result].length>=160&&[...result].length<=165);
 assert.ok(Buffer.byteLength(result)<=500);
 assert.equal(new Set(result.split(' ')).size,result.split(' ').length);
 assert.ok(result.split(' ').every(term=>source.split(' ').includes(term)));
 assert.ok(!result.includes('おすすめ'));
 assert.equal(complete('手袋 指なし','手袋 指無し 指なし 便利'),'手袋 指なし');
 assert.ok(Buffer.byteLength(complete('😀'.repeat(120),'😀'.repeat(6)+' ABC DEF GHI'))<=500);
 assert.equal(complete('短い','短い 重複 重複'),'短い 重複');
});
test('restore button resets the original draft without Amazon submission and stops during active updates',()=>{
 const block=slice('restore.onclick=()=>{','free.onclick=()=>{');
 assert.ok(block.includes('applySuggestion(finding.keyword_text)'));
 assert.ok(block.includes('if(restore.disabled)return'));
 assert.ok(!block.includes('operationRpc'));
 assert.ok(text.includes('restore.disabled=busy || done || optimizing || input.value===finding.keyword_text'));
 assert.ok(text.includes('form.append(label,count,free,ai,restore,suggestionStatus,button,result)'));
});

test('catalog text and supported specs render scoped editors without updating during AI suggestions',()=>{
 const ctx=vm.createContext({});
 vm.runInContext(slice('const catalogTextFields=','function addCatalogAttributeRepair('),ctx);
 assert.equal(vm.runInContext("catalogRepairField({category:'text',code:'short_bullets'})",ctx),'bullet_point');
 assert.equal(vm.runInContext("catalogRepairField({category:'specs',code:'missing_distribution_designation'})",ctx),'distribution_designation');
 assert.equal(vm.runInContext("catalogRepairField({category:'identity',code:'asin_mismatch'})",ctx),null);
 assert.equal(vm.runInContext("catalogRepairField({category:'specs',code:'missing_brand'})",ctx),null);
 const block=slice('function addCatalogAttributeRepair(', 'function renderCatalogDetail(');
 assert.ok(block.includes("action:'suggest'"));
 assert.ok(block.includes("action:'submit',original,values"));
 assert.ok(block.includes("data?.status==='verified'&&id"));
});

test('catalog missing images and A+ send only after user actions; variation corrections retain parent identity',()=>{
 assert.ok(text.includes("action:'inspect-list'"));
 assert.ok(text.includes("action:'asset'"));
 assert.ok(text.includes("action:'submit',id"));
 assert.ok(text.includes("removeCatalogExactFindings(record,data.resolved_findings??[])"));
 assert.ok(text.includes("'100899':'color'"));
 assert.ok(text.includes("親と他の子SKUが既に同じ有効なテーマの場合のみ修正できます。"));
});

test('group repair requires all-member preflight and explicitly confirmed title changes',()=>{
 const block=slice('function addCatalogVariationGroupRepair(', 'const catalogTextFields=');
 assert.ok(block.includes("action:'preflight',plan,theme:select.value,titles"));
 assert.ok(block.includes("send.disabled=busy||!select.value||!passed"));
 assert.ok(block.includes("action:'submit',plan,theme:select.value,titles"));
 assert.ok(block.includes('removeCatalogExactFindings'));
 assert.ok(text.includes("if(attribute==='variation_theme')addCatalogVariationGroupRepair(panel,record)"));
});

test('existing product thumbnails use cached Amazon images, with safe fallback; registration retains Drive path',()=>{
 const mk=(tag,content,classes)=>({tag,content,classes,addEventListener(type,fn){this.fail=fn},replaceWith(el){this.replaced=el}});
 const ctx=vm.createContext({node:mk,URL});
 vm.runInContext(slice('function coverId(', 'function filterCard('),ctx);
 const record={asin:'B0HCHZW4YW',title:'Example',main_image_url:'https://m.media-amazon.com/images/I/example.jpg'};
 ctx.record=record;
 const img=vm.runInContext('thumbnail({_catalogOnly:true,_catalog:record},true)',ctx);
 assert.equal(img.src,record.main_image_url);assert.equal(img.loading,'eager');assert.match(img.classes,/detail-image/);
 img.fail();assert.equal(img.replaced.href,'https://www.amazon.co.jp/dp/'+record.asin);
 assert.equal(vm.runInContext('thumbnail({_catalogOnly:true,_catalog:{...record,main_image_url:null}})',ctx).tag,'a');
 assert.equal(vm.runInContext('thumbnail({_catalogOnly:true,_catalog:{...record,main_image_url:"https://untrusted.example/a"}})',ctx).tag,'a');
 assert.match(vm.runInContext('thumbnail({checkpoint:{node_review_detail:{cover:"abcdefghij"}}})',ctx).src,/drive.google.com/);
 assert.equal(vm.runInContext('thumbnail({checkpoint:{}})',ctx),null);
 assert.match(slice('async function loadCatalog(', 'function renderAmazonTotals('),/retirement_status,main_image_url/);
});

test('catalog attribute waiting state polls automatically and supports one explicit atomic batch submission',()=>{
 assert.match(text,/function catalogPendingAttribute\(status\)\{return \['waiting','queued','sending','submitted'\]/);
 assert.match(text,/if\(data&&catalogPendingAttribute\(data.status\)\)/);
 assert.match(text,/action:'submit_batch',store:record.account_code,sku:record.amazon_sku,asin:record.asin,entries/);
 assert.match(text,/const selected=editors.filter\(e=>e.dirty\(\)\)/);
 assert.match(text,/JSON.stringify\(collect\(\)\)!==baseline/);
});

const reviewContext=vm.createContext({});
vm.runInContext(slice('function specDefinitions(', 'function addProductTypeReview('),reviewContext);
const permitted=prep=>JSON.parse(vm.runInContext('JSON.stringify(specDefinitions('+JSON.stringify(prep)+'))',reviewContext));
test('all three accounts re-fetch legacy missing fields rather than sending prohibited corrections',()=>{
 for(const account_code of ['HAPPYSUGAR','Akaaka','SunnyGlow']){
  const prep={'基本必須属性不足':['color','size','item_length_width_height']};
  assert.deepEqual(permitted(prep),[]);
  const j={id:'source-'+account_code,account_code,status:'draft',checkpoint:{preparation_result:prep,node_manual_review:true,node_progress:{phase:'finished'},node_review_detail:{kind:'source'}}};
  assert.equal(evalIn('jobView('+asJob(j)+').label'),'元データの再確認が必要');
  assert.equal(evalIn('jobView('+asJob(j)+').group'),'attention');
 }
});
test('server-defined size and color are editable even without a legacy missing list',()=>{
 const fields=[{key:'size',label:'サイズ',type:'string'},{key:'color',label:'カラー',type:'string'}];
 assert.deepEqual(permitted({'入力項目定義':{fields}}),fields);
 assert.deepEqual(permitted({'入力項目定義':{fields:[]},'基本必須属性不足':['size','color']}),[]);
});
test('authorized legacy packaging, weight and selling quantity fields stay available',()=>{
 const fields=permitted({'基本必須属性不足':['item_package_dimensions','item_weight','size'],'梱包重量不足':true,'販売数量確認':true});
 assert.deepEqual(fields.map(d=>d.key).sort(),['item_weight_g','package_height_cm','package_length_cm','package_weight_g','package_width_cm','selling_quantity']);
});

test('all stores share bounded, actionable registration and catalog feedback',()=>{
 const c=vm.createContext({Set,Map,console});
 vm.runInContext(slice('function catalogImageVariant(', 'function imageVariantLabel(')+slice('function imageVariantLabel(', 'function clearCatalogImageFinding(').split('\n').slice(0,1).join('\n')+'\n'+slice('function productTypeChange(', 'function addReviewDiagnostics(')+slice('const fieldLabels=', 'function specFieldLabel('),c);
 const run=(f,x)=>vm.runInContext(f+'('+JSON.stringify(x)+')',c);
 for(const store of ['HAPPYSUGAR','Akaaka','SunnyGlow']){
   const raw='商品タイプがHOMEからSTORAGE_HOOKに更新されました。'+ '非常に長いAmazonの説明。'.repeat(30);
   const review={issues:[{field:store+'-1：product_type',reason:raw},{field:store+'-2：product_type',reason:raw}]};
   assert.deepEqual(Array.from(run('conciseReviewLines',review)),['家庭用品 → 収納フック（Amazon推奨）']);
   const fields=['closure','inner','outer','manufacturer_minimum_age','manufacturer_maximum_age','stones'];
   const missing={issues:fields.flatMap(field=>[1,2].map(n=>({field:store+'-'+n+'：'+field,reason:'Amazon必須項目を確認してください。'})))};
   const lines=Array.from(run('conciseReviewLines',missing));
   assert.equal(lines.length,6);
   assert.ok(lines.every(l=>l.includes('2種類')&&l.length<80));
   for(const code of ['300060','8541','100613','100581','100584','100587','100588','100591','100390','100339','18027','19056','18947','100899','18185','100473','50027','90244','18320','future_code']){
      const msg=run('catalogFindingMessage',{category:'amazon',code,label:'長い技術メッセージ'.repeat(50)});
      assert.ok(msg.length<=65,code);
      assert.ok(!msg.includes('技術メッセージ'),code);
   }
 }
});

test('asynchronous repair status and keyword errors use bounded display messages',()=>{
 assert.doesNotMatch(text,/(?:status|result)\.textContent\s*=\s*data\.response\b/);
 assert.doesNotMatch(text,/finishKeywordPopup\(error\.message/);
 assert.doesNotMatch(text,/(?:status|result)\.textContent\s*=\s*error\?\.message/);
});

test('competitor package lookup uses only verified Japan packaging and exact child ASIN',async()=>{
 const {marketplace,packageReference,competitorForJob,exactAsin}=await import('./supabase/functions/oem-competitor-package-reference/package-reference.mjs');
 const asin='B0DNSPMXG5';
 const job={status:'draft',stage:'validation',our_sku:'A',source_data:{fields:{'競合URL':'https://www.amazon.co.jp/dp/'+asin}},checkpoint:{}};
 assert.equal(competitorForJob(job,'A'),asin);
 assert.equal(competitorForJob(job,'B'),null);
 assert.equal(competitorForJob({...job,asin:'B000000000'},'A'),null);
 assert.equal(competitorForJob({...job,checkpoint:{listing_attempted:true}},'A'),null);
 const grouped={...job,checkpoint:{node_variation:{items:[{ourSku:'A'},{ourSku:'B',pricing:{competitorAsin:'B123456789'}},{ourSku:'C'}]}}};
 assert.equal(competitorForJob(grouped,'A'),asin);
 assert.equal(competitorForJob(grouped,'B'),'B123456789');
 assert.equal(competitorForJob(grouped,'C'),null);
 assert.equal(exactAsin('https://amazon.co.jp.evil.example/dp/'+asin),null);
 assert.equal(exactAsin('https://www.amazon.co.jp@evil.example/dp/'+asin),null);
 assert.equal(exactAsin('https://www.amazon.co.jp/%E8%A3%BD%E5%93%81/dp/'+asin+'/ref=abc'),asin);
 assert.equal(exactAsin('amazon.co.jp/商品/dp/'+asin),asin);
 assert.equal(exactAsin('https://www.amazon.co.jp/dp/'+asin+'/dp/B123456789'),null);
 const item={length:{value:99,unit:'centimeters'},weight:{value:99,unit:'kilograms'}};
 const pkg={length:{value:6,unit:'inches'},width:{value:60,unit:'millimeters'},height:{value:4,unit:'centimeters'},weight:{value:0.2,unit:'kilograms'}};
 assert.deepEqual(packageReference({asin,dimensions:[{marketplaceId:marketplace,item,package:pkg}]},asin),{status:'ok',values:{package_length_cm:15.24,package_width_cm:6,package_height_cm:4,package_weight_g:200}});
 assert.deepEqual(packageReference({asin,dimensions:[{marketplaceId:marketplace,item}]},asin),{status:'unavailable',values:{}});
 assert.deepEqual(packageReference({asin,dimensions:[{marketplaceId:'OTHER',package:pkg}]},asin),{status:'unavailable',values:{}});
 assert.equal(packageReference({asin:'B123456789'},asin).status,'mismatch');
 assert.equal(packageReference({asin,relationships:[{marketplaceId:marketplace,relationships:[{type:'VARIATION',childAsins:['B123456789']}]}],dimensions:[{marketplaceId:marketplace,package:pkg}]},asin).status,'parent');
 const partial=packageReference({asin,attributes:{item_package_weight:[{marketplace_id:marketplace,value:0.5,unit:'pounds'}],item_weight:[{marketplace_id:marketplace,value:10,unit:'kg'}]}},asin);
 assert.deepEqual(partial.values,{package_weight_g:226.796185});
 const conflict=packageReference({asin,dimensions:[{marketplaceId:marketplace,package:pkg},{marketplaceId:marketplace,package:{length:{value:8,unit:'cm'}}}]},asin);
 assert.ok(!('package_length_cm' in conflict.values));
});

test('package read endpoint respects user auth/RLS and never calls listing or price APIs',async()=>{
 const originalFetch=globalThis.fetch,originalDeno=globalThis.Deno;
 let handler,allowed=true,visible=true,calls=[];
 const asin='B0DNSPMXG5',job={status:'draft',stage:'validation',our_sku:'X',account_code:'HAPPYSUGAR',source_data:{fields:{'競合URL':asin}},checkpoint:{}};
 globalThis.Deno={serve(fn){handler=fn;},env:{get(name){return name==='SUPABASE_URL'?'https://fixture.supabase.co':'test-only';}}};
 globalThis.fetch=async(url,init={})=>{
  calls.push({url:String(url),method:init.method||'GET'});
  if(String(url).includes('/auth/v1/user'))return Response.json({}, {status:allowed?200:401});
  if(String(url).includes('/rest/v1/listing_jobs'))return Response.json(visible?[job]:[]);
  if(String(url).includes('api.amazon.com/auth/o2/token'))return Response.json({access_token:'fixture-token'});
  if(String(url).includes('/catalog/2022-04-01/items/'))return Response.json({asin,dimensions:[{marketplaceId:'A1VC38T7YXB528',package:{weight:{value:200,unit:'grams'}}}]});
  throw Error('unexpected external request');
 };
 try{
  await import('./supabase/functions/oem-competitor-package-reference/index.ts');
  const request=(sku='X',auth=true)=>new Request('https://fixture.example',{method:'POST',headers:auth?{'Content-Type':'application/json',Authorization:'Bearer fixture'}:{'Content-Type':'application/json'},body:JSON.stringify({job_id:'403ce817-067b-4827-bf48-39125a0a1951',sku})});
  assert.equal((await handler(request('X',false))).status,401);assert.equal(calls.length,0);
  allowed=false;assert.equal((await handler(request())).status,401);assert.equal(calls.length,1);
  allowed=true;visible=false;calls=[];assert.equal((await handler(request())).status,403);assert.equal(calls.length,2);
  visible=true;calls=[];assert.equal((await (await handler(request('OTHER'))).json()).status,'no_reference');assert.equal(calls.length,2);
  calls=[];const data=await (await handler(request())).json();assert.equal(data.readOnly,true);assert.equal(data.values.package_weight_g,200);assert.equal(calls.length,4);
  assert.ok(calls.every(x=>x.method==='GET'||x.url.includes('/auth/o2/token')));assert.ok(calls.every(x=>!x.url.includes('/listings/')&&!x.url.includes('/pricing/')));
 }finally{globalThis.fetch=originalFetch;if(originalDeno===undefined)delete globalThis.Deno;else globalThis.Deno=originalDeno;}
});

test('item lookup never uses package measurements and preserves explicit axis/size',async()=>{
 const {marketplace,itemReference,packageReference}=await import('./supabase/functions/oem-competitor-package-reference/package-reference.mjs');
 const asin='B0DNSPMXG5';
 const c={asin,dimensions:[{marketplaceId:marketplace,item:{length:{value:5,unit:'inches'},width:{value:30,unit:'mm'},weight:{value:.2,unit:'kg'}},package:{length:{value:99,unit:'cm'},height:{value:99,unit:'cm'}}}],attributes:{item_depth_width_height:[{marketplace_id:marketplace,depth:{value:2,unit:'cm'},height:{value:40,unit:'mm'}}],size:[{marketplace_id:marketplace,value:'M'}]}};
 assert.deepEqual(itemReference(c,asin),{status:'ok',values:{length_cm:12.7,width_cm:3,height_cm:4,depth_cm:2,item_weight_g:200,size:'M'}});
 assert.deepEqual(packageReference(c,asin).values,{package_length_cm:99,package_height_cm:99});
 assert.deepEqual(itemReference({asin,dimensions:[{marketplaceId:marketplace,package:{length:{value:99,unit:'cm'}}}]},asin),{status:'unavailable',values:{}});
 assert.deepEqual(itemReference({asin,dimensions:[{marketplaceId:marketplace,item:{length:{value:5,unit:'cm'}}}]},asin).values,{length_cm:5});
 assert.deepEqual(itemReference({asin,attributes:{size:[{marketplace_id:marketplace,value:'S'},{marketplace_id:marketplace,value:'M'}],item_length:[{marketplace_id:marketplace,value:50,unit:'cm'},{marketplace_id:marketplace,value:60,unit:'cm'}]}},asin).values,{});
 assert.equal(itemReference({asin,relationships:[{marketplaceId:marketplace,relationships:[{type:'VARIATION',childAsins:['B123456789']}]}]},asin).status,'parent');
 assert.ok(text.includes("if(r.fields.some(hasItemReferenceField))addPackageReference(section,j,item.ourSku"));
 assert.ok(text.includes("if(fields.some(hasItemReferenceField))addPackageReference(specs,j,childReview?.item.ourSku||j.our_sku"));
});

test('image handoff includes current bullets and description, prioritizes BEAF, and never invents missing text',async()=>{
 const sales=fs.readFileSync(new URL('./sales-dashboard.html',import.meta.url),'utf8');
 const begin=sales.indexOf('const imageCopyCache='),end=sales.indexOf('async function imgBatchZip',begin);
 let reads=0;
 const ctx=vm.createContext({changeReq:async(p,b)=>{reads++;assert.deepEqual(JSON.parse(JSON.stringify(p)),{store:'SUNNYGLOW',sku:'S',asin:'B000000001'});assert.equal(b.action,'read');return {bullets:['実物の特徴'],description:['実物の説明']}}});
 vm.runInContext(sales.slice(begin,end),ctx);
 const scope={account:'SUNNYGLOW',sku:'S',asin:'B000000001'},live={};
 ctx.scope=scope;ctx.live=live;
 const copy=await vm.runInContext('imgListingCopy(scope,live)',ctx);ctx.copy=copy;
 const result=vm.runInContext('imgCopyEvidence(copy)',ctx);
 assert.match(result,/BEAF/);assert.match(result,/実物の特徴/);assert.match(result,/実物の説明/);
 assert.match(result,/MAINは文字なし/);
 assert.match(vm.runInContext('imgCopyEvidence(null)',ctx),/未取得。推測せず/);
 await vm.runInContext('imgListingCopy(scope,live)',ctx);assert.equal(reads,1);
 const prompt=vm.runInContext('imgBatchPrompt(scope,"商品",[{target:"MAIN",source:"MAIN",existing:true}],{MAIN:"main.jpg"},null,null,copy)',ctx);
 assert.match(prompt,/純白背景・文字装飾なし/);assert.match(prompt,/実物の特徴/);
});

test('offering date today button uses JST and only sets input after explicit click',()=>{
  const cx=vm.createContext({Intl,Date:class extends Date{constructor(){super('2026-12-28T15:05:00Z')}},Event:class{},node:(tag,text)=>({tag,text})});
  vm.runInContext(slice('function addSpecificSpecGuidance(', 'function addSpecExamplePicker('),cx);
  const label={children:[],append(...items){this.children.push(...items)}},input={type:'date',value:'',events:0,dispatchEvent(){this.events++}};
  cx.label=label;cx.input=input;
  vm.runInContext("addSpecificSpecGuidance(label,input,{key:'deprecated_offering_start_date'})",cx);
  assert.equal(input.value,'');assert.equal(label.children[0].type,'button');label.children[0].onclick();
  assert.equal(input.value,'2026-12-29');assert.equal(input.events,1);
  assert.match(label.children[0].text,/通常のFBA事前登録/);
  assert.match(label.children[1].text,/未発注・Amazonに未納品/);
  assert.match(label.children[1].text,/1カ月先などと仮入力する必要はありません/);
  assert.match(label.children[1].text,/Amazonの在庫・出品状態/);
  assert.match(label.children[1].text,/予約販売や発売日指定/);
  assert.match(label.children[1].text,/日付が未定なら確認/);
  label.children=[];
  vm.runInContext("addSpecificSpecGuidance(label,{type:'select'},{key:'ink__base__value',enum:['no_ink','pigment']})",cx);
  assert.match(label.children[0].text,/インクなし/);assert.match(label.children[1].text,/顔料/);
});


test('variation theme guidance never requests master name edits',()=>{
  const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
  assert.match(html,/商品マスターの名前は変更不要です/);
  assert.match(html,/button\.textContent='バリエーションを再チェック'/);
  assert.doesNotMatch(html,/商品マスターで各子商品のバリエーション名を確認・修正してください/);
});
