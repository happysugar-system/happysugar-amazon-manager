import test from 'node:test';import assert from 'node:assert/strict';import {makeTestData} from './model.mjs';
test('all three formal routes with isolated real legacy functions, staff projection and test-only SKU/JAN',()=>{
 const a=makeTestData(crypto.randomUUID()),b=makeTestData(crypto.randomUUID());assert.equal(a.records.length,4);assert.equal(a.tabs['リサーチ（自社管理）'].length,6);assert.equal(a.tabs['画像生成作業マスター'].length,7);assert.equal(a.tabs['作業一覧'].length,7);assert.equal(a.results[2].children.length,2);assert.equal(a.results[0].sku,b.results[0].sku);assert.notEqual(a.records[0].c.id,b.records[0].c.id);
});
