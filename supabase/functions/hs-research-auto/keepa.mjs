// Japan only. No forced refresh, offers, buy box, or raw history downloads.
const int=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max?v:null;
const fresh=(t,days,now)=>{const v=int(t,1);return v!==null&&(v+21564000)*60000<=now+60000&&now-(v+21564000)*60000<=days*86400000};
export function keepaUrl(key,asins){
 if(!key||asins.length<1||asins.length>6||asins.some(a=>!(/^[A-Z0-9]{10}$/).test(a)))throw Error('invalid Keepa request');
 return 'https://api.keepa.com/product?'+new URLSearchParams({key,domain:'5',asin:asins.join(','),stats:'90',history:'0',update:'-1',rating:'1'});
}
export function keepaProjection(p,requested,now=Date.now()){
 if(p?.domainId!==5||!requested.includes(p.asin)||p.productType!==0)return null;
 const s=p.stats||{}, recent=fresh(p.lastUpdate,7,now),rated=fresh(p.lastRatingUpdate,30,now),sold=fresh(p.lastSoldUpdate,30,now);
 const c=s.current||[],avg=s.avg90||[];
 return {asin:p.asin,parentAsin:/^[A-Z0-9]{10}$/.test(p.parentAsin||'')?p.parentAsin:null,
  lastUpdate:recent?new Date((p.lastUpdate+21564000)*60000).toISOString():null,
  avgNewPrice90:recent?int(avg[1],1):null,avgRank90:recent?int(avg[3],1):null,
  avgNewOffers90:recent?int(avg[11]):null,rankDrops30:recent?int(s.salesRankDrops30):null,
  monthlySoldLowerBound:sold?int(p.monthlySold,1):null,
  rating:rated&&int(c[16],1,50)!==null?c[16]/10:null,ratingCount:rated?int(c[17],1):null,
  ratingDate:rated?new Date((p.lastRatingUpdate+21564000)*60000).toISOString():null,
  amazonOffer:recent&&int(c[0],1)!==null?true:recent&&c[0]===-1?false:null,
  fbaFee:fresh(p.fbaFees?.lastUpdate,30,now)?int(p.fbaFees?.pickAndPackFee,1):null,
  referralPct:recent&&typeof p.referralFeePercentage==='number'&&p.referralFeePercentage>=0&&p.referralFeePercentage<=50?p.referralFeePercentage:null};
}
