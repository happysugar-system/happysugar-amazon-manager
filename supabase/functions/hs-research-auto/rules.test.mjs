import test from 'node:test';import assert from 'node:assert/strict';import {autoItem,prefilter,qualify,score,uniqueRows,chooseTerms} from './rules.mjs';import {JP} from './catalog.mjs';
const s={keywords:['収納','収納','園芸'],max_rank:100000,max_weight_g:500,max_side_cm:35,require_dimensions:false,min_price:900,max_price:3500,max_offers:10};
const row=autoItem({asin:'B012345678',summaries:[{marketplaceId:JP,itemName:'商品'}],salesRanks:[{marketplaceId:JP,displayGroupRanks:[{rank:500,title:'ホーム'}]}],dimensions:[{marketplaceId:JP,package:{length:{value:10,unit:'cm'},width:{value:2,unit:'inch'},height:{value:100,unit:'mm'},weight:{value:.2,unit:'kg'}}}]});
test('package units and strict rank',()=>{assert.equal(row.packageWeightG,200);assert.equal(row.maxSideCm,10);assert.equal(prefilter(row,s),null);assert.equal(prefilter({...row,ranks:[]},s),'rank');assert.equal(prefilter({...row,packageWeightG:501},s),'size');assert.equal(prefilter({...row,packageWeightG:null},{...s,require_dimensions:true}),'unknownSize');});
test('no guessed price or offer',()=>{assert.equal(qualify(row,{lowestNewLanded:null,offerCount:1},s),'unknownPrice');assert.equal(qualify(row,{lowestNewLanded:1000,offerCount:11},s),'offers');assert.equal(qualify(row,{lowestNewLanded:1000,offerCount:1},s),null);assert.ok(score(row,{offerCount:1},s)>score(row,{offerCount:10},s));});
test('cross-store ASIN dedup and keyword limit',()=>{assert.equal(uniqueRows([row,row],[]).length,1);assert.equal(uniqueRows([row],[row.asin]).length,0);assert.deepEqual(chooseTerms(s,'manual'),['収納','園芸']);});

test('manual and daily share rotating cursor; wrap and setting changes',()=>{
 const cfg={keywords:['a','b','c','d','e']};const date=new Date('2026-12-28T00:00:00Z');
 let prev=chooseTerms(cfg,'manual',date);assert.deepEqual(prev,['a','b']);
 prev=chooseTerms(cfg,'daily',date,prev);assert.deepEqual(prev,['c','d']);
 prev=chooseTerms(cfg,'manual',date,prev);assert.deepEqual(prev,['e','a']);
 prev=chooseTerms(cfg,'manual',date,prev);assert.deepEqual(prev,['b','c']);
 assert.deepEqual(chooseTerms({keywords:['a','b','d']},'manual',date,prev),['d','a']);
 assert.deepEqual(chooseTerms({keywords:['a']},'manual',date,['a']),['a']);
});
