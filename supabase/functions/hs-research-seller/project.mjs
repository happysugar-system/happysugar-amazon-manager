const clean=(v,max=300)=>typeof v==='string'?v.trim().slice(0,max):'';
export const validSellerId=id=>typeof id==='string'&&/^[A-Z0-9]{8,20}$/.test(id);
export function projectSeller(raw,id){
 const s=raw?.sellers?.[id];if(!s||s.sellerId!==id||s.domainId!==5)return null;
 const brands=[...new Set((Array.isArray(s.sellerBrandStatistics)?s.sellerBrandStatistics:[]).map(b=>clean(b?.brand,150)).filter(Boolean))].slice(0,20);
 return {sellerName:clean(s.sellerName,200),company:clean(s.businessName),representative:clean(s.representative,200),brands};
}
