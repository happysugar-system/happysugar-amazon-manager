import test from 'node:test';
import assert from 'node:assert/strict';
import {BOOKS,bookFor,plan} from './model.mjs';
const head=['','ブランド名','レジリエンスストア','','会社名','代表者名'];
const url='https://www.amazon.co.jp/sp?seller=A123456789';
const row={id:'id1',seller_url:url,brand:'ABC',resilience:'store',company:'Co',representative:'Person',seller_name:'shop'};
test('only verified matching account can route to exact staff sheet',()=>{
 for(const [store,b] of Object.entries(BOOKS))assert.equal(bookFor({active:true,display_name:b.name},{store}),b);
 assert.equal(bookFor({active:true,display_name:'今'},{store:'Akaaka'}),null);
 assert.equal(bookFor({active:true,display_name:'さち'},{all_stores:true}),null);
 assert.equal(bookFor({active:false,display_name:'今'},{store:'HAPPYSUGAR'}),null);
});
test('append with stable ID; repeat updates same row',()=>{
 const existing=[head,[1,'legacy','','https://www.amazon.co.jp/sp?seller=B123456789']];
 const p=plan(existing,row);assert.equal(p.row,3);assert.equal(p.values[6],'id1');assert.equal(p.header.length,2);
 const h=[...head,'セラー名','アプリ管理ID'];const next=[h,existing[1],['',...p.values]];
 const updated=plan(next,{...row,brand:'Changed',company:''});assert.equal(updated.row,3);assert.equal(updated.values[0],'Changed');assert.equal(updated.values[3],'');
});
test('canonical existing URL preserves blank legacy fields and does not duplicate',()=>{
 const old=[head,[1,'LegacyBrand','legacy','https://amazon.co.jp/s?me=A123456789&ref=x','LegacyCo','LegacyRep']];
 const p=plan(old,{...row,brand:'',company:'',representative:''});assert.equal(p.row,2);assert.equal(p.values[0],'LegacyBrand');assert.equal(p.values[3],'LegacyCo');
 assert.throws(()=>plan([...old,old[1]],row),/duplicate/);
 assert.throws(()=>plan([[...head,'other']],row),/header/);
});
