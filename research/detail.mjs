export const emptyPart=()=>({supplier_url:'',supplier_url2:'',supplier_url2_purpose:'',color2:'',size2:'',image_reference_url:'',image_reference_color:'',image_reference_size:'',color:'',size:'',option:'',quantity:1,unit_yuan:'',min_yuan:'',moq:'',role:'本体',part_sku:'',set_key:'',rakumart_memo:''});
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

export const supplierOptions=[
 [1,'商品ラベル貼り付け'],[2,'詳細検品'],[3,'通常OPP袋入れ替え'],[4,'織りネーム・洗濯タグ縫い付け'],[5,'織りネーム・洗濯タグ取り外し'],[6,'下げ札取り付け'],[7,'下げ札取り外し'],[8,'商品セット化作業'],[9,'写真撮影'],[10,'チラシ/感謝手紙など作成'],[11,'プチプチ梱包'],[12,'アイロン掛け'],[13,'別注折りたたみパッケージへの入替'],[14,'クッション包装'],[15,'角折りOPP梱包'],[16,'チラシ・感謝手紙など印刷物入れ（1種類のみ）'],[17,'検針サービス（大型バッグ）'],[18,'検針サービス（小型バッグ）'],[19,'シュリンク包装'],[20,'圧縮包装（袋別途費用）'],[21,'通電検査']
];
export const defaultSupplierOptions=quantity=>Number(quantity)>=2?'1,8':'1';
export function optionNumbers(value){
 const raw=String(value??'').trim();if(!raw)return [];
 const parts=raw.split(/[,、，]/).map(x=>x.trim());
 return parts.every(x=>/^(?:[1-9]|1[0-9]|2[01])$/.test(x))?[...new Set(parts.map(Number))].sort((a,b)=>a-b):null;
}
export const memoRequired=value=>optionNumbers(value)?.some(n=>[4,6,10,13,16].includes(n))||false;

export function sameVariation(a,b){
 const d=a?.research_details,e=b?.research_details;
 return !!(a?.owner_id===b?.owner_id&&a?.store===b?.store&&d?.type==='variation'&&e?.type==='variation'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(d.variation_group||'')&&d.variation_group===e.variation_group);
}
export const MAX_EXTRA_SUPPLIERS=12;
export function additionalSuppliers(p){
 const legacy={url:p.supplier_url2,purpose:p.supplier_url2_purpose,color:p.color2,size:p.size2};
 const rows=Array.isArray(p.additional_suppliers)?p.additional_suppliers:Object.values(legacy).some(Boolean)?[legacy]:[];
 return rows.map(r=>Object.fromEntries(['url','purpose','color','size'].map(k=>[k,String(r?.[k]??'').trim()]))).filter(r=>Object.values(r).some(Boolean));
}
export function supplierLinkError(parts){
 for(const p of parts||[]){
  const rows=additionalSuppliers(p);
  if(rows.length>MAX_EXTRA_SUPPLIERS)return '追加仕入先は構成品ごとに12件までです。';
  for(const [i,r] of rows.entries()){
   if(!r.url||!['backup','image'].includes(r.purpose)||!r.color||!r.size)return '仕入先URL'+(i+2)+'のURL・用途・色・サイズを入力してください。該当しない色・サイズは「なし」と記載してください。';
  }
  if(!p.image_reference_url&&(p.image_reference_color||p.image_reference_size))return '画像参考URLも入力してください。';
 }
 return '';
}
