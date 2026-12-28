import test from 'node:test';import assert from 'node:assert/strict';
import {asinOf,profit,nextActions,validate} from './model.mjs';
test('ASIN/URL',()=>{assert.equal(asinOf('https://www.amazon.co.jp/dp/b012345678?x=1'),'B012345678');assert.equal(asinOf('https://amazon.co.jp.evil.invalid/dp/B012345678'),'');assert.equal(asinOf('B012345678'),'B012345678')});
test('gross margin separates ads and missing data',()=>{assert.equal(profit({price:1000,cost:300,fee_rate:15,fba:200,ad_rate:10,other:0}).margin,35);assert.equal(profit({price:1000,cost:300,fee_rate:15,fba:200,ad_rate:10,other:0}).afterAds,250);assert.equal(profit({price:1000}),null)});
test('approval only admin',()=>{assert.deepEqual(nextActions('review',false,true),[]);assert.deepEqual(nextActions('review',true,false),['approved','rejected','draft']);assert.deepEqual(nextActions('approved',true,true),[])});
test('validate data',()=>{assert.equal(validate({store:'Akaaka',title:'test',asin:'B012345678'}),'');assert.ok(validate({store:'unknown',title:'test'}));assert.ok(validate({store:'Akaaka',title:'test',supplier_url:'javascript:alert(1)'}));assert.ok(validate({store:'Akaaka',title:'test',fee_rate:101}))});
