export const stores=['HAPPYSUGAR','Akaaka','SunnyGlow'];
export const labels={draft:'リサーチ中',review:'承認待ち',approved:'仕入れ承認済み',rejected:'見送り'};
export function asinOf(s=''){
 const v=String(s).trim(); if(/^[a-z0-9]{10}$/i.test(v))return v.toUpperCase();
 try{const u=new URL(v); if(!/(^|\.)amazon\.co\.jp$/i.test(u.hostname))return '';return (u.pathname.match(/\/(?:dp|gp\/product)\/([a-z0-9]{10})(?:\/|$)/i)?.[1]||'').toUpperCase()}catch{return ''}
}
export function profit(r){
 const fields=['price','cost','fee_rate','fba','ad_rate','other'];
 if(fields.some(k=>r[k]===null||r[k]===undefined||r[k]===''||!Number.isFinite(Number(r[k]))||Number(r[k])<0)||Number(r.price)<=0||Number(r.fee_rate)>100||Number(r.ad_rate)>100)return null;
 const quote=r.research_details?.fee_quote;
 const p=Number(r.price), exact=quote&&quote.asin===r.asin&&quote.store===r.store&&quote.price===p&&Number.isFinite(quote.referralFee)&&quote.feeRate===Number(r.fee_rate)&&quote.fbaFee===Number(r.fba)&&quote.otherFee===Number(r.other),saleFee=exact?quote.referralFee:Math.round(p*Number(r.fee_rate)/100), ad=Math.round(p*Number(r.ad_rate)/100);
 const gross=p-Number(r.cost)-saleFee-Number(r.fba)-Number(r.other);
 return {gross,margin:gross/p*100,afterAds:gross-ad,ad,saleFee};
}
export function nextActions(status,admin,owner){
 if(status==='draft'&&owner)return ['review'];
 if(status==='review'&&admin)return ['approved','rejected','draft'];
 if(status==='rejected'&&owner)return ['draft'];
 return [];
}
export function validate(r){
 if(!stores.includes(r.store)||!String(r.title||'').trim())return '店舗と商品名を入力してください。';
 if(r.asin&&!asinOf(r.asin))return 'ASINまたはAmazon.co.jpの商品URLを確認してください。';
 if(r.supplier_url){try{if(new URL(r.supplier_url).protocol!=='https:')return '仕入れ先URLはhttpsで入力してください。'}catch{return '仕入れ先URLを確認してください。'}}
 for(const k of ['price','cost','fee_rate','fba','ad_rate','other','monthly_sales','reviews','rank']){if(r[k]!==null&&r[k]!==''&&r[k]!==undefined&&(!Number.isFinite(Number(r[k]))||Number(r[k])<0))return '数値は0以上で入力してください。'}
 if(Number(r.fee_rate)>100||Number(r.ad_rate)>100)return '率は0〜100%で入力してください。';
 return '';
}
