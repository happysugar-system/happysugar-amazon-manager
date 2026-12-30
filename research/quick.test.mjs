import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as detail from './detail.mjs';
import * as model from './model.mjs';
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const source=readFileSync(new URL('./ui.mjs',import.meta.url),'utf8');
class Element {
 constructor(){this.children=[];this.dataset={};this.style={};this.value='';this.hidden=false;this.disabled=false;this.textContent='';this.listeners={};this.classList={toggle(){}}}
 append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n)}} replaceChildren(){this.children=[]}
 get parentElement(){return this.parent} after(n){n.parent=this.parent;this.parent.children.splice(this.parent.children.indexOf(this)+1,0,n)} getAttribute(k){return this[k]??null} removeAttribute(k){delete this[k]} remove(){this.parent.children=this.parent.children.filter(n=>n!==this)} setAttribute(){} scrollIntoView(){} focus(){} addEventListener(k,f){(this.listeners[k]??=[]).push(f)}
 input(v){this.value=v;for(const f of this.listeners.input||[])f({target:this})}
 set value(v){this._value=String(v)} get value(){return this._value??""}
 get firstElementChild(){return this.children[0]}
 querySelectorAll(sel){return this.children.flatMap(n=>[...(n.dataset.part&&(sel==='[data-part]'||sel==='[data-part="'+n.dataset.part+'"]')?[n]:[]),...n.querySelectorAll(sel)])}
 querySelector(sel){return this.querySelectorAll(sel)[0]}
}
test('quick flow with mocked Amazon reads, no writes and one canonical draft',async()=>{
 const ids=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
 ids.get('busy').append(new Element());
 const document={getElementById:id=>{if(!ids.has(id)){const node=walk(id);if(node)return node;}return ids.get(id)||null},createElement:()=>new Element()};
 function walk(id){const find=n=>n.id===id?n:n.children.map(find).find(Boolean);return [...ids.values()].map(find).find(Boolean)}
 const calls=[],keepaCalls=[];const now=new Date().toISOString();
 const mockRequest=async(kind,query,store,price)=>{
 calls.push({kind,query,store,price});if(kind==='item')return {items:[{asin:query,title:'Mock title',image:'https://m.media-amazon.com/images/I/mock.jpg',ranks:[{kind:'displayGroup',rank:10}]}],fetchedAt:now};
 if(kind==='offers')return {lowestNewLanded:query==='B012345679'?null:1680,offerCount:2};
 if(kind==='fees')return {asin:query,price,referralFee:208,fbaFee:318,otherFee:0,feeRate:208/price*100,fetchedAt:now};
 };
 const js=source.replace(/^import .*\n/gm,'').split('await run(async()=>{if(demo)')[0].replace(/async function marketRequest\(kind,query,store,price\)\{[\s\S]*?\n\}/,'const marketRequest=mockRequest;');
 const context=vm.createContext({document,location:{search:''},URLSearchParams,URL,Date,Number,Math,console,setTimeout,crypto,confirm:()=>true,...detail,...model,mockRequest});
 context.keepaMock={functions:{invoke:async(name,{body})=>{keepaCalls.push({name,body});return {data:{status:'ok',data:{asin:body.asin,ratingCount:87,monthlySoldLowerBound:100},fetchedAt:now}}}}};vm.runInContext(js+"\nuser={id:'test'};db=keepaMock;edit();",context);
 const $=id=>document.getElementById(id);
 assert.equal($('detailEntry').hidden,true);
 $('f_asin').input('https://www.amazon.co.jp/dp/B012345678');$('quickUnit').input('3.5');$('quickQuantity').input('4');
 assert.equal(Number($('f_cost').value),420);
 await $('quickCalculate').onclick();
 assert.match($('profitMargin').textContent,/43.7%/);
 assert.equal($('profitCost').textContent,'−420円');assert.equal($('profitFee').textContent,'−208円');assert.equal($('profitFba').textContent,'−318円');assert.equal($('profitExpenses').textContent,'−946円');assert.equal($('profitGross').textContent,'734円');assert.equal($('detailFeeTotal').textContent,'526円');
 assert.deepEqual(calls.map(x=>x.kind),['item','offers','fees']);assert.equal(keepaCalls.length,1);assert.equal($('f_reviews').value,'87');assert.equal($('f_monthly_sales').value,'100');assert.match($('keepaMarketStatus').textContent,/100点以上/);assert.match($('detailFee').textContent,/208円/);
 $('quickRedo').onclick();assert.equal($('f_asin').value,'B012345678');assert.equal($('quickUnit').value,'3.5');assert.equal($('quickQuantity').value,'4');assert.equal(calls.length,3);assert.match($('profitMargin').textContent,/43.7%/);
 $('quickUnit').input('4');assert.match($('profitMargin').textContent,/40.1%/);
 await $('quickCalculate').onclick();assert.equal(calls.length,3);assert.equal(keepaCalls.length,1);
 $('f_price').input('1700');assert.match($('calcEmpty').textContent,/未計算/);
 await $('quickCalculate').onclick();assert.equal(calls.length,4);assert.equal(calls[3].price,1700);
 $('quickNext').onclick();assert.equal($('detailEntry').hidden,false);assert.equal($('quickEntry').hidden,true);
 const r=vm.runInContext('record()',context);
 assert.equal(r.research_details.competitor_image.asin,'B012345678');assert.equal(r.research_details.competitor_image.url,'https://m.media-amazon.com/images/I/mock.jpg');assert.equal(r.title,'Mock title');assert.equal(r.cost,480);assert.equal(r.research_details.parts[0].quantity,'4');assert.equal(r.research_details.parts[0].option,'1,8');assert.equal(r.research_details.parts[0].option_auto,'1');assert.equal(r.research_details.type,'set');assert.equal(r.research_details.fee_quote.price,1700);assert.equal(r.research_details.keepa_market.ratingCount,87);
 const card=$('components').firstElementChild;const flatten=n=>[n,...n.children.flatMap(flatten)];
 const nodes=flatten(card),options=nodes.filter(n=>n.type==='checkbox');assert.equal(options.length,21);assert.equal(options[0].checked,true);assert.equal(options[7].checked,true);assert.equal(nodes.find(n=>n.textContent==='仕入れ先の追加情報').hidden,false);
 assert.equal(card.supplierRows.length,0);assert.equal(card.querySelector('[data-part="image_reference_url"]'),undefined);
 card.addSupplierButton.onclick();card.addSupplierButton.onclick();card.addSupplierButton.onclick();
 for(const [i,row] of card.supplierRows.entries()){Object.assign(row.inputs.url,{value:'https://detail.1688.com/offer/'+(i+2)+'.html'});row.inputs.purpose.value=i===1?'image':'backup';row.inputs.color.value='色'+i;row.inputs.size.value='M'}
 const saved=vm.runInContext('details().parts[0]',context);assert.equal(saved.additional_suppliers.length,3);assert.equal(saved.supplier_url2,saved.additional_suppliers[0].url);assert.equal(saved.unit_yuan,'4');
 card.supplierRows[1].remove.onclick();assert.equal(card.supplierRows.length,2);assert.equal(card.supplierRows[1].heading.textContent,'仕入先URL3');assert.equal(vm.runInContext('details().parts[0].additional_suppliers[1].color',context),'色2');
 context.oldPart={...saved,additional_suppliers:undefined,supplier_url2:saved.supplier_url2,supplier_url2_purpose:'backup',color2:'旧色',size2:'旧サイズ',image_reference_url:'https://detail.1688.com/offer/99.html'};
 vm.runInContext('addPart(oldPart,false)',context);const oldCard=$('components').children[1];assert.equal(oldCard.supplierRows.length,1);assert.equal(oldCard.supplierRows[0].inputs.color.value,'旧色');assert.equal(oldCard.addSupplierButton.disabled,true);assert.equal(oldCard.querySelector('[data-part="image_reference_url"]').value,context.oldPart.image_reference_url);oldCard.remove();
 options[1].checked=true;options[1].onchange();assert.equal(vm.runInContext('record().research_details.parts[0].option',context),'1,2,8');assert.equal(vm.runInContext('record().research_details.parts[0].option_auto',context),'0');card.querySelector('[data-part="quantity"]').value='1';card.syncOptions();assert.equal(vm.runInContext('record().research_details.parts[0].option',context),'1,2,8');
 card.querySelector('[data-part="quantity"]').value='4';card.syncOptions();
 
 $('productType').value='variation';vm.runInContext('showVariation()',context);const group=$('variationGroup').value;assert.match(group,/^[a-f0-9-]{36}$/);vm.runInContext('showVariation()',context);assert.equal($('variationGroup').value,group);assert.equal($('variationInfo').hidden,false);assert.equal($('addComponent').hidden,true);assert.equal(vm.runInContext('record().research_details.parts[0].quantity',context),'4');$('productType').value='set';vm.runInContext('showVariation()',context);assert.equal($('addComponent').hidden,false);
 vm.runInContext('edit()',context);$('f_store').value='Akaaka';$('f_asin').input('B012345678');$('quickType').value='set';$('quickType').listeners.change[0]();$('quickUnit').input('3');$('quickAddPart').onclick();$('quickExtraParts').children[0].unit.input('2');await $('quickCalculate').onclick();
 const beforeClear=calls.length;context.confirm=()=>false;$('quickNew').onclick();assert.equal($('f_asin').value,'B012345678');assert.equal($('calcBody').hidden,false);
 context.confirm=()=>true;$('quickNew').onclick();assert.equal(calls.length,beforeClear);assert.equal($('f_store').value,'Akaaka');assert.equal($('f_asin').value,'');assert.equal($('f_price').value,'');assert.equal($('f_title').value,'');assert.equal($('quickUnit').value,'');assert.equal($('quickQuantity').value,'1');assert.equal($('quickMultiplier').value,'30');assert.equal($('quickType').value,'single');assert.equal($('quickExtraParts').children.length,0);assert.equal($('components').children.length,1);assert.equal($('calcBody').hidden,true);assert.equal($('quickTitle').hidden,true);assert.equal(vm.runInContext('record().research_details.fee_quote',context),null);assert.equal(vm.runInContext('record().research_details.keepa_market',context),null);assert.equal(vm.runInContext('record().research_details.competitor_image',context),null);
 assert.equal(vm.runInContext('record().research_details.parts[0].option',context),'1');$('f_asin').input('B012345679');$('quickUnit').input('3');await $('quickCalculate').onclick();
 assert.match($('message').textContent,/販売予定価格を入力/);assert.match($('calcEmpty').textContent,/未計算/);
 $('f_price').input('1600');await $('quickCalculate').onclick();assert.match($('profitTarget').textContent,/35%達成/);
 $('f_asin').input('B012345680');assert.equal($('f_price').value,'');assert.equal(vm.runInContext('record().research_details.competitor_image',context),null);assert.match($('calcEmpty').textContent,/未計算/);
 context.savedVariant={...r,id:'variant',owner_id:'test',status:'draft',rank:12,reviews:9,monthly_sales:80,research_details:{...r.research_details,type:'variation',variation_group:'12345678-1234-1234-1234-123456789abc',keepa_market:null,parts:[{...r.research_details.parts[0],color:'黒',size:'M'}]}};
 context.variantReadDB={from(){const q={select(){return q},eq(){return q},order(){return q},limit:async()=>({data:[context.savedVariant]})};return q}};
 context.savedVariant.updated_at='2026-12-29T01:00:00Z';
 vm.runInContext('db=variantReadDB;edit(savedVariant)',context);await $('variantAdd').onclick();
 assert.equal($('f_asin').value,r.asin);assert.equal($('f_rank').value,'12');
 $('f_asin').input('B012345681');assert.equal($('f_rank').value,'');assert.equal($('f_reviews').value,'');assert.equal($('f_monthly_sales').value,'');assert.equal($('f_price').value,'');assert.equal($('f_fba').value,'');vm.runInContext('db=keepaMock;',context);

 // Multi-component set: all prices required, exact transfer, option defaults and no new API calls on edit.
 vm.runInContext('edit()',context);$('quickType').value='set';$('quickType').listeners.change[0]();
 $('quickUnit').input('3.5');$('quickQuantity').input('2');$('quickAddPart').onclick();
 assert.equal($('f_cost').value,'');
 const extra=$('quickExtraParts').children[0];extra.unit.input('1.2');extra.qty.input('3');
 assert.equal($('f_cost').value,'318');assert.match($('quickCost').textContent,/318円/);
 $('quickAddPart').onclick();assert.equal($('f_cost').value,'');$('quickExtraParts').children[1].children.at(-1).onclick();assert.equal($('f_cost').value,'318');
 $('quickMultiplier').input('32');assert.equal($('f_cost').value,'340');
 $('quickNext').onclick();
 const setRecord=vm.runInContext('record()',context);
 assert.equal(setRecord.research_details.type,'set');
 assert.deepEqual(Array.from(setRecord.research_details.parts,p=>[p.unit_yuan,p.quantity,p.role,p.option]),[['3.5','2','本体','1,8'],['1.2','3','付属','1,8']]);
 assert.equal(setRecord.cost,340);assert.equal(setRecord.research_details.multiplier,'32');
 // Variation stays variation even with quantity 2, and does not allow extra components.
 vm.runInContext('edit()',context);$('quickType').value='variation';$('quickType').listeners.change[0]();$('quickUnit').input('4');$('quickQuantity').input('2');
 assert.equal($('quickAddPart').hidden,true);assert.equal($('f_cost').value,'240');$('quickNext').onclick();
 const variationRecord=vm.runInContext('record()',context);assert.equal(variationRecord.research_details.type,'variation');assert.match(variationRecord.research_details.variation_group,/^[a-f0-9-]{36}$/);assert.equal(variationRecord.research_details.parts.length,1);
 // New item resets the quick inputs and no prior values survive.
 vm.runInContext('edit()',context);assert.equal($('quickType').value,'single');assert.equal($('quickExtraParts').children.length,0);assert.equal($('quickUnit').value,'');

 // Direct formal submission: save first, use server-returned timestamp, invoke once, then sync sheet.
 const savedRows=[],writes=[],invocations=[];let incomplete=false,failSync=false;
 const mockDB={
  from(){let op='read',payload,filters={};const query={
   select(){return query},eq(k,v){filters[k]=v;return query},order(){return query},range(){return Promise.resolve({data:savedRows.slice()})},
   insert(p){op='insert';payload=p;return query},update(p){op='update';payload=p;return query},
   async maybeSingle(){if(op==='read')return {data:savedRows.find(x=>x.id===filters.id)||null};const row={...payload,id:filters.id||'mock-new',owner_id:'test',status:'draft',updated_at:'2026-12-29T07:00:00Z'};writes.push({op,payload});savedRows.splice(0,savedRows.length,row);return {data:incomplete?{id:row.id}:row}}
  };return query},
  functions:{async invoke(name,{body}){invocations.push({name,body});if(name==='hs-research-submit'){savedRows[0].hs_research_dispatch={status:'complete',our_sku:'HS-GEN-TEST',jan:'1234567890123'};return {data:{status:'complete'}}}if(name==='hs-research-staff-sheet'){if(failSync)return {error:{}};savedRows[0].hs_research_dispatch.staff_sheet_synced_at='2026-12-29T07:01:00Z';return {data:{status:'synced'}}}throw Error('unexpected call')}}
 };
 context.mockDB=mockDB;
 function initSubmit(){vm.runInContext("db=mockDB;edit();setQuick(false);",context);$('f_title').value='セットテスト';$('f_asin').value='B012345678';$('f_price').value='1680';$('f_cost').value='120';$('f_fee_rate').value='15';$('f_fba').value='318';$('safetyCheck').value='checked';const p=$('components').firstElementChild;p.querySelector('[data-part="supplier_url"]').value='https://detail.1688.com/offer/123.html';p.querySelector('[data-part="unit_yuan"]').value='4';vm.runInContext('markDirty();calculate()',context)}
 initSubmit();
 assert.equal($('submitDirect').disabled,false);await $('submitDirect').onclick();
 assert.equal(writes.length,1);assert.deepEqual(invocations.map(x=>x.name),['hs-research-submit','hs-research-staff-sheet']);
 assert.equal(invocations[0].body.id,'mock-new');assert.equal(invocations[0].body.updated_at,'2026-12-29T07:00:00Z');
 assert.equal($('submitDirect').hidden,true);assert.match($('message').textContent,/提出が完了/);
 // Incomplete save response never calls submit. Draft-only never calls submit.
 initSubmit();incomplete=true;await $('submitDirect').onclick();assert.equal(invocations.length,2);assert.match($('message').textContent,/提出は行っていません/);
 incomplete=false;initSubmit();await $('form').onsubmit({preventDefault(){}});await new Promise(r=>setTimeout(r,0));assert.equal(invocations.length,2);assert.match($('message').textContent,/下書きに保存/);
 // Existing draft with edits is updated before submitting and sheet sync failure does not cause re-submit.
 $('f_title').input('セット変更');vm.runInContext('markDirty();calculate()',context);failSync=true;await $('submitDirect').onclick();assert.equal(writes.at(-1).op,'update');assert.deepEqual(invocations.slice(-2).map(x=>x.name),['hs-research-submit','hs-research-staff-sheet']);assert.match($('message').textContent,/スタッフブックは同期未確認/);assert.equal($('submitDirect').hidden,true);

 // Complete new variation from one editor, without a prior draft click.
 const groupRows=[],groupWrites=[],groupCalls=[];let rejectSecond=false;
 const mockGroupDB={
  from(){let op='read',payload,filters={};const q={select(){return q},eq(k,v){filters[k]=v;return q},order(){return q},range(){return Promise.resolve({data:groupRows.slice()})},
   limit:async()=>({data:groupRows.filter(r=>r.store===filters.store&&r.research_details.variation_group===filters['research_details->>variation_group'])}),
   insert(p){op='insert';payload=p;return q},update(p){op='update';payload=p;return q},
   async maybeSingle(){if(op==='read')return {data:groupRows.find(x=>x.id===filters.id)||null};
    if(rejectSecond&&groupRows.length===1&&op==='insert')return {error:{code:'TEST'}};
    const row={...payload,id:filters.id||'variant-'+(groupRows.length+1),owner_id:'test',status:'draft',updated_at:new Date(Date.now()+groupWrites.length).toISOString()};
    groupWrites.push({op,row});const i=groupRows.findIndex(x=>x.id===row.id);if(i<0)groupRows.push(row);else groupRows[i]=row;return {data:row}}
  };return q},
  functions:{async invoke(name,{body}){groupCalls.push({name,body});if(name==='hs-research-submit-variation'){for(const r of groupRows)r.hs_research_dispatch={status:'complete',our_sku:'HS-GEN-TEST'+r.id,jan:'1234567890123',parent_sku:'HS-VAR-TEST'};return {data:{status:'complete'}}}if(name==='hs-research-staff-sheet'){for(const r of groupRows)r.hs_research_dispatch.staff_sheet_synced_at=now;return {data:{status:'synced'}}}throw Error('unexpected group call')}}
 };
 context.mockGroupDB=mockGroupDB;
 function initGroup(){vm.runInContext("db=mockGroupDB;edit();setQuick(false);",context);$('productType').value='variation';vm.runInContext('showVariation()',context);
 $('f_title').value='バリエーションテスト';$('f_asin').value='B012345678';$('f_price').value='1680';$('f_cost').value='120';$('f_fee_rate').value=String(208/1680*100);$('f_fba').value='318';$('f_other').value='0';$('safetyCheck').value='checked';
 const p=$('components').firstElementChild;p.querySelector('[data-part="supplier_url"]').value='https://detail.1688.com/offer/123.html';p.querySelector('[data-part="unit_yuan"]').value='4';p.querySelector('[data-part="color"]').value='黒';
 vm.runInContext("feeQuote={asin:'B012345678',store:'HAPPYSUGAR',price:1680,referralFee:208,fbaFee:318,otherFee:0,feeRate:208/1680*100,fetchedAt:new Date().toISOString()};markDirty();calculate()",context);
 }
 initGroup();await $('variantAdd').onclick();
 assert.equal(groupWrites.length,0);assert.equal($('components').firstElementChild.querySelector('[data-part="color"]').value,'');assert.equal($('f_asin').value,'B012345678');assert.equal($('f_cost').value,'120');assert.equal($('submitDirect').disabled,false);
 $('components').firstElementChild.querySelector('[data-part="color"]').value='白';$('components').firstElementChild.querySelector('[data-part="unit_yuan"]').value='5';vm.runInContext('refreshPartCost();calculate();captureVariant();showVariant(0)',context);
 assert.equal($('components').firstElementChild.querySelector('[data-part="color"]').value,'黒');assert.equal($('f_cost').value,'120');
 await $('submitDirect').onclick();
 assert.equal(groupWrites.length,2);assert.deepEqual(groupWrites.map(x=>x.row.research_details.parts[0].color),['黒','白']);assert.deepEqual(groupWrites.map(x=>x.row.cost),[120,150]);assert.equal(groupWrites[0].row.research_details.variation_group,groupWrites[1].row.research_details.variation_group);
 assert.deepEqual(groupCalls.map(x=>x.name),['hs-research-submit-variation','hs-research-staff-sheet']);assert.equal(groupCalls[0].body.members.length,2);assert.equal(groupCalls[0].body.members[0].id,groupWrites[0].row.id);assert.match($('message').textContent,/HS-VAR-TEST/);
 // A failed second draft never invokes the SKU allocator; successful drafts are retained and reused.
 groupRows.length=0;groupWrites.length=0;groupCalls.length=0;initGroup();await $('variantAdd').onclick();$('components').firstElementChild.querySelector('[data-part="color"]').value='白';vm.runInContext('calculate()',context);rejectSecond=true;
 await $('submitDirect').onclick();assert.equal(groupRows.length,1);assert.equal(groupCalls.length,0);assert.match($('message').textContent,/保存できませんでした/);
 rejectSecond=false;await $('submitDirect').onclick();assert.equal(groupRows.length,2);assert.equal(groupCalls.filter(x=>x.name==='hs-research-submit-variation').length,1);

});
