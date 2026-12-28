import {JP} from './catalog.mjs';
const yen=m=>m?.CurrencyCode==='JPY'&&typeof m.Amount==='number'&&Number.isFinite(m.Amount)&&m.Amount>=0?m.Amount:null;
export function feeRequest(asin,price){
 return {FeesEstimateRequest:{MarketplaceId:JP,IsAmazonFulfilled:true,Identifier:'research-'+asin+'-'+price,PriceToEstimateFees:{ListingPrice:{CurrencyCode:'JPY',Amount:price},Shipping:{CurrencyCode:'JPY',Amount:0}}}};
}
export function feeProjection(raw,asin,price){
 const r=raw?.payload?.FeesEstimateResult,i=r?.FeesEstimateIdentifier,e=r?.FeesEstimate;
 if(r?.Status!=='Success'||i?.IdValue!==asin||i?.MarketplaceId!==JP||i?.IsAmazonFulfilled!==true||i?.SellerInputIdentifier!=='research-'+asin+'-'+price||yen(i?.PriceToEstimateFees?.ListingPrice)!==price)throw Error('fee estimate mismatch');
 const list=e?.FeeDetailList;if(!Array.isArray(list))throw Error('fee details absent');
 const taxAmount=f=>yen(f?.FinalFee);
 const referral=list.filter(f=>f.FeeType==='ReferralFee'),fba=list.filter(f=>f.FeeType==='FBAFees');
 if(referral.length!==1||fba.length!==1)throw Error('fee classification missing');
 const a=taxAmount(referral[0]),b=taxAmount(fba[0]),total=yen(e.TotalFeesEstimate);
 if(a===null||b===null||total===null||list.some(f=>taxAmount(f)===null))throw Error('fee amount missing');
 const sum=list.reduce((s,f)=>s+taxAmount(f),0);if(Math.abs(sum-total)>1||total<a+b-.01)throw Error('fee total mismatch');
 return {asin,price,referralFee:a,fbaFee:b,otherFee:Math.max(0,Math.round((total-a-b)*100)/100),totalFees:total,feeRate:a/price*100,source:'Amazon SP-API Product Fees（FBA見積）'};
}
