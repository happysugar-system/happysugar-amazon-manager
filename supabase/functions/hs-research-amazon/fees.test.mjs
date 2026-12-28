import test from 'node:test';import assert from 'node:assert/strict';
import {feeRequest,feeProjection} from './fees.mjs';import {requestInput,JP} from './catalog.mjs';
const asin='B012345678',price=1680,m=Amount=>({CurrencyCode:'JPY',Amount});
const req=feeRequest(asin,price).FeesEstimateRequest;
const raw={payload:{FeesEstimateResult:{Status:'Success',FeesEstimateIdentifier:{IdValue:asin,MarketplaceId:JP,IsAmazonFulfilled:true,SellerInputIdentifier:req.Identifier,PriceToEstimateFees:req.PriceToEstimateFees},FeesEstimate:{TotalFeesEstimate:m(655),FeeDetailList:[{FeeType:'ReferralFee',FinalFee:m(245)},{FeeType:'FBAFees',FinalFee:m(400)},{FeeType:'Other',FinalFee:m(10)}]}}}};
test('ASIN and planned-price specific fee breakdown',()=>{assert.equal(feeProjection(raw,asin,price).referralFee,245);assert.equal(feeProjection(raw,asin,price).fbaFee,400);assert.equal(feeProjection(raw,asin,price).otherFee,10);assert.throws(()=>feeProjection(raw,asin,1700));assert.equal(requestInput({store:'Akaaka',kind:'fees',query:asin,price}).price,price);assert.equal(requestInput({store:'Akaaka',kind:'fees',query:asin,price:-1}),null)});
test('no guessed fees',()=>{const r=structuredClone(raw);delete r.payload.FeesEstimateResult.FeesEstimate.FeeDetailList[1].FinalFee;assert.throws(()=>feeProjection(r,asin,price));});
