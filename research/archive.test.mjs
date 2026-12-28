import test from 'node:test';import assert from 'node:assert/strict';import {initAuto} from './auto.mjs';
test('archive pagination, filter, transfer and latest fallback',async()=>{
 const nodes=new Map();const mk=()=>({children:[],style:{},value:'',textContent:'',append(...a){this.children.push(...a)},replaceChildren(){this.children=[]},setAttribute(){},querySelectorAll(){return []}});
 global.document={getElementById(id){if(!nodes.has(id))nodes.set(id,mk());return nodes.get(id)},createElement:mk};
 const $=id=>document.getElementById(id);$('autoScope').value='archive';$('screenFilter').value='all';
 const now=new Date().toISOString(),p={asin:'B012345678',title:'商品',price:2000,offerCount:2,priority:80,keyword:'収納',ranks:[]};
 const archived=Array.from({length:26},(_,i)=>({asin:'B'+String(i).padStart(9,'0'),proposal:{...p,asin:'B'+String(i).padStart(9,'0')},first_seen:now,last_seen:now}));
 const settings={enabled:true,keywords:['収納'],min_price:900,max_price:3500,max_rank:100000,max_offers:10,max_weight_g:500,max_side_cm:35,keepa_enabled:true};
 const row={started_at:now,status:'complete',terms:['収納'],summary:{},proposals:[p]};
 let fail=false;const db={from(){const c={select(){return c},eq(){return c},order(){return c},limit(){return c},single:async()=>({data:settings}),maybeSingle:async()=>({data:row}),range:async(a,b)=>fail?{error:'unavailable'}:{data:archived.slice(a,b+1)}};return c}};
 await initAuto({db,admin:true,run:fn=>fn(),use:()=>{}});
 assert.match($('archiveInfo').textContent,/1〜25件目/);assert.equal($('archivePrev').disabled,true);assert.equal($('archiveNext').disabled,false);
 await $('archiveNext').onclick();assert.match($('archiveInfo').textContent,/26〜26件目/);assert.equal($('archiveNext').disabled,true);
 await $('archivePrev').onclick();assert.match($('archiveInfo').textContent,/1〜25件目/);
 $('autoScope').value='latest';await $('autoScope').onchange();assert.equal($('archiveNav').hidden,true);
 fail=true;$('autoScope').value='archive';await assert.rejects($('autoScope').onchange());assert.equal($('autoScope').value,'latest');
 delete global.document;
});
