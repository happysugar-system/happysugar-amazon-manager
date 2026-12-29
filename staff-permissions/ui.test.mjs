import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
const source=readFileSync(new URL('./ui.mjs',import.meta.url),'utf8').replace(/^import .*\n/,'').replace(/^const db=createClient.*\n/m,'');
class Node{constructor(){this.children=[];this.hidden=false;this.value='';this.textContent='';this.open=false}append(...x){this.children.push(...x)}replaceChildren(){this.children=[]}setAttribute(){}addEventListener(){}showModal(){this.open=true}close(){this.open=false}}
const profiles=[{user_id:'owner',display_name:'さち',role:'admin',active:true,owner:true,protected:true},{user_id:'test',display_name:'スタッフ',role:'admin',active:true,protected:false,research_scope:'Akaaka'},{user_id:'disabled',display_name:'停止',role:'admin',active:false,protected:true}];
async function boot(allowed){
 const nodes=new Map(),document={getElementById(id){if(!nodes.has(id))nodes.set(id,new Node());return nodes.get(id)},createElement(){return new Node()}},calls=[],history=[],research_history=[];const staff=structuredClone(profiles);
 const db={auth:{getSession:async()=>({data:{session:{user:{id:'owner'}}}}),onAuthStateChange(){}},rpc:async(name,args)=>{calls.push({name,args});if(!allowed)return {error:{code:'42501'}};if(name.endsWith('list'))return {data:{staff,history,research_history}};if(name.endsWith('set_research')){const row=staff.find(x=>x.user_id===args.p_user_id);research_history.unshift({target_name:row.display_name,actor_name:'さち',old_scope:row.research_scope,new_scope:args.p_scope,changed_at:new Date().toISOString()});row.research_scope=args.p_scope;return {data:true}}if(name.endsWith('set_role')){const row=staff.find(x=>x.user_id===args.p_user_id);history.unshift({target_name:row.display_name,actor_name:'さち',old_role:row.role,new_role:args.p_role,changed_at:new Date().toISOString()});row.role=args.p_role;return {data:true}}}};
 await vm.runInNewContext('(async()=>{'+source+'})()', {db,document,Date});
 return {get:id=>document.getElementById(id),calls};
}
test('protected account, cancel, compare-and-set save and history',async()=>{
 const {get,calls}=await boot(true);assert.equal(get('app').hidden,false);assert.equal(get('staff').children.length,3);
 const [owner,staff,disabled]=get('staff').children;assert.equal(owner.children[1].textContent,'変更不可');assert.equal(disabled.children[1].textContent,'変更不可');
 const [select,button]=staff.children[1].children;assert.equal(button.disabled,true);select.value='staff';select.onchange();button.onclick();assert.equal(get('confirm').open,true);get('cancel').onclick();assert.equal(calls.length,1);button.onclick();await get('save').onclick();assert.equal(calls[1].name,'hs_staff_permissions_set_role');assert.equal(calls[1].args.p_expected_role,'admin');assert.equal(calls[1].args.p_role,'staff');assert.equal(get('history').children.length,1);assert.match(get('message').textContent,/変更しました/);
});
test('ordinary administrator denied, no data shown',async()=>{
 const {get,calls}=await boot(false);assert.equal(get('app').hidden,true);assert.equal(get('staff').children.length,0);assert.match(get('gate').textContent,/最高管理者のみ/);assert.equal(calls.length,1);
});

test('research is a separate change and keeps common business role',async()=>{const {get,calls}=await boot(true);const staff=get('staff').children[1];const [,scope,b]=staff.children[2].children;scope.value='SunnyGlow';scope.onchange();b.onclick();assert.match(get('confirmWarning').textContent,/共通業務権限は変わりません/);get('cancel').onclick();assert.equal(calls.length,1);b.onclick();await get('save').onclick();assert.equal(calls[1].name,'hs_staff_permissions_set_research');assert.equal(calls[1].args.p_expected_scope,'Akaaka');assert.equal(calls[1].args.p_scope,'SunnyGlow');assert.match(get('history').children[0].children[1].textContent,/SunnyGlow/);assert.equal(get('staff').children[1].children[1].children[0].value,'admin')});
