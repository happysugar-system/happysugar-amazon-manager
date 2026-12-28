import {JP,itemProjection} from './catalog.mjs';
export function parseSettings(s){
 const words=Array.isArray(s.keywords)?[...new Set(s.keywords.map(x=>String(x).trim()).filter(x=>x&&x.length<=100&&!/[\u0000-\u001f,]/.test(x)))]:[];
 if(!words.length)throw Error('keywords');
 return {...s,keywords:words};
}
export function chooseTerms(s,kind,date=new Date(),previous=[]){
 const words=parseSettings(s).keywords;
 const last=[...previous].reverse().find(word=>words.includes(word));
 const offset=last!==undefined?(words.indexOf(last)+1)%words.length:kind==='daily'?(Math.floor((date.getTime()+9*3600000)/86400000)*2)%words.length:0;
 return [...new Set([words[offset],words[(offset+1)%words.length]])];
}
const dimFactor={cm:1,centimeter:1,centimeters:1,mm:0.1,millimeter:0.1,millimeters:0.1,in:2.54,inches:2.54,inch:2.54,m:100,meter:100,meters:100};
const weightFactor={g:1,gram:1,grams:1,kg:1000,kilogram:1000,kilograms:1000,lb:453.59237,pound:453.59237,pounds:453.59237,oz:28.349523125,ounce:28.349523125,ounces:28.349523125};
function convert(v,f){const n=typeof v?.value==='number'?v.value*(f[String(v.unit).toLowerCase()]||0):0;return Number.isFinite(n)&&n>0?Math.round(n*10)/10:null;}
export function autoItem(raw){
 const p=itemProjection(raw);if(!p)return null;
 const jp=Array.isArray(raw.dimensions)?raw.dimensions.filter(x=>x.marketplaceId===JP):[];
 const pack=jp.length===1?jp[0].package:null;
 const dims=['length','width','height'].map(k=>convert(pack?.[k],dimFactor));
 const weight=convert(pack?.weight,weightFactor);
 return {...p,packageWeightG:weight,maxSideCm:dims.every(x=>x!==null)?Math.max(...dims):null};
}
export function prefilter(row,s){
 const rank=row.ranks?.find(x=>x.kind==='displayGroup'&&x.category);
 if(!rank||rank.rank>s.max_rank)return 'rank';
 if(s.max_weight_g&&row.packageWeightG!==null&&row.packageWeightG>s.max_weight_g)return 'size';
 if(s.max_side_cm&&row.maxSideCm!==null&&row.maxSideCm>s.max_side_cm)return 'size';
 if(s.require_dimensions&&((s.max_weight_g&&row.packageWeightG===null)||(s.max_side_cm&&row.maxSideCm===null)))return 'unknownSize';
 return null;
}
export function qualify(row,price,s){
 if(price?.lowestNewLanded==null||price?.offerCount==null)return 'unknownPrice';
 if(price.lowestNewLanded<s.min_price||price.lowestNewLanded>s.max_price)return 'price';
 if(price.offerCount<1||price.offerCount>s.max_offers)return 'offers';
 return null;
}
export function score(row,price,s){
 const rank=row.ranks.find(x=>x.kind==='displayGroup'&&x.category).rank;
 // Heuristic priority only: not a sales forecast or probability.
 const demand=Math.round(60*(1-Math.log10(Math.max(1,rank))/Math.log10(Math.max(2,s.max_rank))));
 const offer=Math.round(30*(1-Math.max(0,price.offerCount-1)/Math.max(1,s.max_offers)));
 const dimensions=(row.packageWeightG!==null&&row.maxSideCm!==null)?10:0;
 return Math.max(0,demand+offer+dimensions);
}
export function uniqueRows(rows,excluded){
 const seen=new Set(excluded);return rows.filter(r=>{if(seen.has(r.asin)||!r.title)return false;seen.add(r.asin);return true;});
}
