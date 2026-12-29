import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSellerUrl,initSellers} from './sellers.mjs';
import {projectSeller,validSellerId} from '../supabase/functions/hs-research-seller/project.mjs';
test('seller links canonicalize, reject unrelated and unsafe URLs',()=>{
 const id='A123456789';
 for(const url of ['https://www.amazon.co.jp/sp?seller='+id+'&ref=x','https://amazon.co.jp/s?me='+id+'&qid=123','https://www.amazon.co.jp/gp/aag/main?merchant='+id])assert.deepEqual(parseSellerUrl(url),{id,url:'https://www.amazon.co.jp/sp?seller='+id});
 assert.equal(parseSellerUrl('https://www.amazon.co.jp/stores/Brand/page/123').id,null);
 for(const url of ['https://amazon.co.jp.evil.test/sp?seller='+id,'javascript:alert(1)','https://www.amazon.co.jp/dp/B012345678','https://www.amazon.co.jp/sp?seller=A123456789&me=B123456789'])assert.equal(parseSellerUrl(url),null);
});
test('Keepa projection only explicit fields, verified seller and market',()=>{
 const id='A123456789',raw={sellers:{[id]:{sellerId:id,domainId:5,sellerName:' Seller ',businessName:'Company',representative:'Person',address:['hidden'],sellerBrandStatistics:[{brand:'Brand'},{brand:'Brand'},{brand:'Other'}]}}};
 assert.deepEqual(projectSeller(raw,id),{sellerName:'Seller',company:'Company',representative:'Person',brands:['Brand','Other']});
 assert.equal(projectSeller(raw,'OTHER'),null);assert.equal(validSellerId('https://evil.test'),false);
 raw.sellers[id].domainId=1;assert.equal(projectSeller(raw,id),null);
});
class Node{constructor(){this.children=[];this.value='';this.textContent='';this.hidden=false}append(...n){this.children.push(...n)}replaceChildren(){this.children=[]}get lastElementChild(){return this.children.at(-1)}scrollIntoView(){}}
test('demo seller save, duplicate protection, edit, no API',async()=>{
 const nodes=new Map();globalThis.document={getElementById:k=>{if(!nodes.has(k))nodes.set(k,new Node());return nodes.get(k)},createElement:()=>new Node()};globalThis.confirm=()=>true;
 const $=id=>document.getElementById(id);let pending;const run=fn=>(pending=fn());
 initSellers({demo:true,user:{id:'demo'},run}).open();await pending;
 $('sellerUrl').value='https://www.amazon.co.jp/s?me=A123456789';await $('sellerLookup').onclick();$('sellerBrand').value='Brand';$('sellerCompany').value='Company';$('sellerResilience').value='memo';$('sellerForm').onsubmit({preventDefault(){}});await pending;
 assert.equal($('sellerList').children.length,1);assert.equal($('sellerList').children[0].children[0].textContent,'Brand');assert.match($('sellerStatus').textContent,/保存しました/);
 $('sellerUrl').value='https://www.amazon.co.jp/sp?seller=A123456789';$('sellerForm').onsubmit({preventDefault(){}});await assert.rejects(pending,/登録済み/);
 $('sellerList').children[0].lastElementChild.children[0].onclick();assert.equal($('sellerCompany').value,'Company');assert.equal($('sellerResilience').value,'memo');
});
