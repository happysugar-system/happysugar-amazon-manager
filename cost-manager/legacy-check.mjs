// Read-only comparison of existing shipment / cost table snapshots.
// Legacy item number is a shipping-row ordinal, not a purchase-line number.
const key=(r)=>JSON.stringify([r.account,String(r.tracking).replace(/-/g,''),r.order,String(r.ordinal)]);
const valid=r=>r&&r.account&&r.tracking&&r.order&&String(r.ordinal).trim()!==''&&r.ordinal!=null;
function group(rows){
  const m=new Map();
  for(const r of rows){if(!valid(r))throw Error('旧表の照合キー未確認');const k=key(r);if(!m.has(k))m.set(k,[]);m.get(k).push(r)}
  return m;
}
// The caller passes explicit source fields, never import timestamp.
const fingerprint=({account,tracking,order,ordinal,delivery,asin,quantity,purchased,unit,domestic,option,rate,agency,other,international,remark,weight})=>JSON.stringify([account,String(tracking).replace(/-/g,''),order,String(ordinal),delivery,asin,quantity,purchased,unit,domestic,option,rate,agency,other,international,remark,weight]);
export function auditLegacy(shipping,costRows){
  const issues=[];
  const sm=group(shipping.filter(valid)),cm=group(costRows.filter(valid));
  const counts={shippingRows:shipping.length,costRows:costRows.length,uniqueShipping:sm.size,uniqueCosts:cm.size,duplicates:0,conflicts:0,missingCosts:0,orphanCosts:0,duplicateCosts:0,identityMismatch:0,invalidAmounts:0,untracked:0,invalidKey:0};
  for(const r of shipping.filter(r=>!valid(r))){const pending=r?.account&&r.order&&r.ordinal!=null&&String(r.ordinal).trim()!==''&&!r.tracking;counts[pending?'untracked':'invalidKey']++;issues.push({key:JSON.stringify([r?.account,r?.delivery,r?.order,r?.ordinal]),reason:pending?'追跡番号未確定・原価計算保留':'配送照合キー未確認'})}
  for(const r of costRows.filter(r=>!valid(r))){counts.invalidKey++;issues.push({key:null,reason:'旧原価照合キー未確認'})}
  for(const [k,ss] of sm){
    const cc=cm.get(k)||[];
    if(ss.length>1){
      const identical=new Set(ss.map(fingerprint)).size===1;
      counts[identical?'duplicates':'conflicts']++;
      issues.push({key:k,reason:identical?'配送明細の同一行重複':'配送明細の内容競合'});
    }
    if(!cc.length){counts.missingCosts++;issues.push({key:k,reason:'旧原価表に未反映'});continue}
    if(cc.length!==1)continue;
    const s=ss[0],c=cc[0];
    if(s.asin!==c.asin||s.quantity!==c.quantity||s.delivery!==c.delivery){counts.identityMismatch++;issues.push({key:k,reason:'旧原価表と配送明細のASIN・数量・配送依頼書不一致'})}
  }
  for(const [k,cc] of cm){
    if(cc.length>1){counts.duplicateCosts++;issues.push({key:k,reason:'旧原価行が複数'})}
    if(!sm.has(k)){counts.orphanCosts++;issues.push({key:k,reason:'旧原価に対応する配送明細なし'})}
    for(const r of cc){
      const fields=['quantity','unitYen','domestic','option','agency','other','duty','vat','localVat','customsAgency','international','total'];
      if(fields.some(f=>typeof r[f]!=='number'||!Number.isFinite(r[f])||r[f]<0)||Math.abs(r.quantity*r.unitYen+fields.slice(2,-1).reduce((a,f)=>a+r[f],0)-r.total)>.011){counts.invalidAmounts++;issues.push({key:k,reason:'旧原価行の費用合計不一致'})}
    }
  }
  return {counts,issues,ready:issues.length===0};
}
