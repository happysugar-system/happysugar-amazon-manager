export const JP='A1VC38T7YXB528';
const stores=['HAPPYSUGAR','AKAAKA','SUNNYGLOW'];
export function requestInput(body){
 const store=String(body?.store||'').toUpperCase(),kind=body?.kind;
 if(!stores.includes(store)||!['search','item','offers','fees'].includes(kind)||typeof body?.query!=='string')return null;
 let query=body.query.trim().replace(/\s+/g,' ');
 if(kind==='search'){if(!query||query.length>100||/[\u0000-\u001f,]/.test(query))return null;}
 else{query=query.toUpperCase();if(!/^[A-Z0-9]{10}$/.test(query))return null;}
 if(kind==='fees'){const price=body.price;if(!Number.isSafeInteger(price)||price<100||price>100000)return null;return {store,kind,query,price};}
 return {store,kind,query};
}
export function amazonUrl({kind,query}){
 const base='https://sellingpartnerapi-fe.amazon.com';
 if(kind==='fees')return base+'/products/fees/v0/items/'+query+'/feesEstimate';
 if(kind==='offers')return base+'/products/pricing/v0/items/'+query+'/offers?'+new URLSearchParams({MarketplaceId:JP,ItemCondition:'New'});
 const params={marketplaceIds:JP,includedData:'summaries,images,salesRanks,productTypes'};
 if(kind==='search')Object.assign(params,{keywords:query,pageSize:'10'});
 return base+'/catalog/2022-04-01/items'+(kind==='item'?'/'+query:'')+'?'+new URLSearchParams(params);
}
const jp=rows=>Array.isArray(rows)?rows.find(r=>r?.marketplaceId===JP):null;
const short=(v,n=300)=>typeof v==='string'?v.slice(0,n):null;
const positiveInt=v=>Number.isSafeInteger(v)&&v>0?v:null;
function imageUrl(v){try{const u=new URL(v);return u.protocol==='https:'&&/(^|\.)(media-amazon\.com|ssl-images-amazon\.com)$/.test(u.hostname)?u.href:null}catch{return null}}
export function itemProjection(item){
 if(!/^[A-Z0-9]{10}$/.test(item?.asin||''))return null;
 const summary=jp(item.summaries),image=jp(item.images),ranks=jp(item.salesRanks),type=jp(item.productTypes);
 const main=(image?.images||[]).filter(x=>x.variant==='MAIN'&&imageUrl(x.link)).sort((a,b)=>Math.abs((a.width||0)-300)-Math.abs((b.width||0)-300))[0];
 const rankRows=(rows,kind)=>(Array.isArray(rows)?rows:[]).filter(r=>positiveInt(r.rank)).slice(0,5).map(r=>({kind,category:short(r.title,150),rank:r.rank}));
 return {asin:item.asin,title:short(summary?.itemName),brand:short(summary?.brand,100),productType:short(type?.productType,100),image:imageUrl(main?.link),ranks:[...rankRows(ranks?.displayGroupRanks,'displayGroup'),...rankRows(ranks?.classificationRanks,'category')]};
}
export function project(kind,data,query){
 if(kind==='search')return {items:(Array.isArray(data?.items)?data.items:[]).slice(0,10).map(itemProjection).filter(Boolean),resultCount:Number.isSafeInteger(data?.numberOfResults)&&data.numberOfResults>=0?data.numberOfResults:null};
 if(kind==='item'){if(data?.asin!==query)throw Error('ASIN mismatch');return {items:[itemProjection(data)].filter(Boolean)}}
 const p=data?.payload;
 if(p?.ASIN!==query&&p?.asin!==query&&p?.Identifier?.ASIN!==query)throw Error('ASIN mismatch');
 if(p?.marketplaceId&&p.marketplaceId!==JP)throw Error('marketplace mismatch');
 const n=p?.Summary?.TotalOfferCount;
 const amounts=(p?.Summary?.LowestPrices||[]).filter(x=>x.condition==='new'&&x.LandedPrice?.CurrencyCode==='JPY'&&typeof x.LandedPrice.Amount==='number'&&Number.isFinite(x.LandedPrice.Amount)&&x.LandedPrice.Amount>=0).map(x=>x.LandedPrice.Amount);
 return {asin:query,lowestNewLanded:amounts.length?Math.min(...amounts):null,offerCount:Number.isSafeInteger(n)&&n>=0?n:null};
}
