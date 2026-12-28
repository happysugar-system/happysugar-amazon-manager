export const emptyPart=()=>({supplier_url:'',supplier_url2:'',color:'',size:'',option:'',quantity:1,unit_yuan:'',min_yuan:'',moq:'',role:'本体',part_sku:'',set_key:'',rakumart_memo:''});
export function importCost(parts,multiplier){
 const rate=Number(multiplier);if(multiplier===''||!Number.isFinite(rate)||rate<=0||!parts?.length)return null;
 let sum=0;
 for(const p of parts){const q=Number(p.quantity),c=Number(p.unit_yuan);if(p.unit_yuan===''||p.unit_yuan==null||!Number.isInteger(q)||q<=0||!Number.isFinite(c)||c<0)return null;sum+=c*q;}
 return Math.ceil(sum*rate-1e-8);
}
export function detailValidation(d){
 if(!d||!['single','set','variation'].includes(d.type)||!Array.isArray(d.parts)||d.parts.length>30)return '商品構成を確認してください。';
 if(d.parts.some(p=>!Number.isInteger(Number(p.quantity))||Number(p.quantity)<1))return '構成数量は1以上の整数にしてください。';
 return '';
}
