export const marketplace='A1VC38T7YXB528';
const units={
 dimension:{cm:1,centimeter:1,centimeters:1,centimetre:1,centimetres:1,mm:0.1,millimeter:0.1,millimeters:0.1,millimetre:0.1,millimetres:0.1,m:100,meter:100,meters:100,metre:100,metres:100,in:2.54,inch:2.54,inches:2.54,ft:30.48,foot:30.48,feet:30.48},
 weight:{g:1,gram:1,grams:1,kg:1000,kilogram:1000,kilograms:1000,mg:0.001,milligram:0.001,milligrams:0.001,lb:453.59237,lbs:453.59237,pound:453.59237,pounds:453.59237,oz:28.349523125,ounce:28.349523125,ounces:28.349523125}
};
export function exactAsin(raw){
 const v=String(raw??'').trim();
 if(/^[a-z0-9]{10}$/i.test(v))return v.toUpperCase();
 try{const url=new URL(/^www\.amazon\.co\.jp\//i.test(v)?'https://'+v:v);if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.port||!['amazon.co.jp','www.amazon.co.jp'].includes(url.hostname))return null;
 return url.pathname.match(/^\/(?:dp|gp\/product|gp\/aw\/d)\/([a-z0-9]{10})(?:\/|$)/i)?.[1]?.toUpperCase()??null;}catch{return null;}
}
export function competitorForJob(j,sku){
 if(!j||!['draft','needs_review'].includes(j.status)||j.stage!=='validation'||j.asin||j.checkpoint?.listing_attempted)return null;
 const group=j.checkpoint?.node_variation;
 const fields=j.source_data?.fields||{};
 const source=()=>exactAsin(fields['競合URL']||fields['競合URL（Amazon）'])||exactAsin(j.checkpoint?.preparation_result?.['価格計算結果']?.competitorAsin);
 if(group){
  const children=(group.items||[]).filter(x=>x.ourSku===sku);
  if(children.length!==1)return null;
  const child=children[0];
  return exactAsin(child.pricing?.competitorAsin||child.competitorAsin||child.competitorUrl)||(sku===j.our_sku?source():null);
 }
 return sku===j.our_sku?source():null;
}
function convert(entry,kind){
 if(entry?.value===null||entry?.value===undefined||typeof entry.value!=='number')return null;
 const unit=String(entry.unit??'').trim().toLowerCase(),factor=units[kind][unit];
 const n=entry.value*factor;
 return Number.isFinite(n)&&n>0?Math.round(n*1000000)/1000000||null:null;
}
const onlyJapan=(rows,key)=>Array.isArray(rows)?rows.filter(r=>r?.[key]===marketplace):[];
const unique=values=>{const distinct=[...new Set(values.filter(x=>x!==null))];return distinct.length===1?distinct[0]:null};
export function packageReference(catalog,asin){
 if(!catalog||catalog.asin!==asin)return {status:'mismatch',values:{}};
 const relations=onlyJapan(catalog.relationships,'marketplaceId');
 if(relations.some(r=>(r.relationships||[]).some(rel=>rel.type==='VARIATION'&&rel.childAsins?.length)))return {status:'parent',values:{}};
 const dimensions=onlyJapan(catalog.dimensions,'marketplaceId'),attrs=catalog.attributes||{};
 const packageDimensions=onlyJapan(attrs.item_package_dimensions,'marketplace_id'),packageWeight=onlyJapan(attrs.item_package_weight,'marketplace_id');
 const values={};
 for(const axis of ['length','width','height','weight']){
  const kind=axis==='weight'?'weight':'dimension';
  const primary=dimensions.map(r=>convert(r.package?.[axis],kind)).filter(x=>x!==null);
  const fallback=(axis==='weight'?packageWeight.map(r=>convert(r,kind)):packageDimensions.map(r=>convert(r[axis],kind)));
  // Do not choose an arbitrary value from conflicting rows.
  const val=primary.length?unique(primary):unique(fallback);
  if(val!==null)values['package_'+axis+(axis==='weight'?'_g':'_cm')]=val;
 }
 return {status:Object.keys(values).length?'ok':'unavailable',values};
}
