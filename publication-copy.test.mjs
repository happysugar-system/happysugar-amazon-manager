import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const get=(start,end)=>html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)));
class El {
 constructor(tag,text='',cls=''){this.tag=tag;this.textContent=text;this.className=cls;this.children=[];this.dataset={};this.events={};this.isConnected=true;}
 append(...items){this.children.push(...items)}
 addEventListener(k,fn){this.events[k]=fn}
 setAttribute(){}
 querySelectorAll(selector){const all=this.children.flatMap(x=>[x,...x.querySelectorAll(selector)]);return all.filter(x=>selector==='form[data-dirty]'?x.tag==='form'&&x.dataset.dirty:x.tag===selector)}
}
const node=(...args)=>new El(...args);
const calls=[];
const operationRpc=async(name,args)=>{calls.push({name,args});return {error:null}};
const load=async()=>{};
const confirm=()=>true;
const members=get('function variationMembers(', 'function variationSpecReview(');
const code=get('async function addVariationPublicationCopy(', 'function openDetail(');
const render=new Function('node','operationRpc','load','confirm',members+code+'return addVariationPublicationCopy;')(node,operationRpc,load,confirm);
const item=(sku,jan)=>({sku,ourSku:sku,jan});
const copy={'商品タイトル':'5仕切り','5行ボレット':'5つ','商品説明':'5仕切り専用','検索キーワード':''};
const j={id:'G1',account_code:'Akaaka',our_sku:'rep',updated_at:'version1',checkpoint:{node_variation:{key:'group',items:[item('rep','111'),item('child','222')],labels:['3仕切り','5仕切り']},node_child_publication_copy:{child:{sku:'child',jan:'222',group:'group',account:'Akaaka',label:'5仕切り',fields:copy}}}};
test('shows the saved child copy and saves only the selected SKU without registration',async()=>{
 const host=node('div');await render(host,j,Promise.resolve({fields:{'商品説明':'3仕切り'}}),true);
 const panel=host.children[0];panel.open=true;await panel.events.toggle();
 const forms=panel.querySelectorAll('form');
 assert.equal(forms.length,2);
 const controls=forms[1].querySelectorAll('textarea');assert.equal(controls[2].value,'5仕切り専用');
 controls[2].value='修正済みの5仕切り';
 await forms[1].onsubmit({preventDefault(){}});
 assert.equal(calls.length,1);
 assert.equal(calls[0].name,'save_oem_variation_publication_copy');
 assert.equal(calls[0].args.child_sku,'child');
 assert.equal(calls[0].args.child_jan,'222');
 assert.equal(calls[0].args.fields['商品説明'],'修正済みの5仕切り');
});
test('shows readonly fields during unsafe state',async()=>{
 const host=node('div');await render(host,j,Promise.resolve({fields:{}}),false);
 const panel=host.children[0];panel.open=true;await panel.events.toggle();
 assert.ok(panel.querySelectorAll('textarea').every(x=>x.readOnly));
 assert.equal(panel.querySelectorAll('button').length,0);
});
