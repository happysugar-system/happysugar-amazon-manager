import {makePacket,routedPacket} from './packet.mjs';
export function groupPackets(rows,staff,quotes){
 if(rows.length<2||rows.length>4)throw Error('バリエーションは2～4種類をまとめて提出できます。');
 const labels=new Set(),keys=new Set();
 const packets=rows.map((row,i)=>{
  const d=row.research_details,p=d?.parts?.[0];
  if(d?.type!=='variation'||d.parts.length!==1||!p)throw Error('各色・サイズの構成品を1種類ずつ保存してください。');
  const label=[p.color,p.size].map(x=>String(x??'').trim()).filter(Boolean).join(' / ');
  if(!label||labels.has(label.toLowerCase()))throw Error('各候補の色・サイズに異なる名前を入力してください。');
  labels.add(label.toLowerCase());
  if(/^[=+@-]/.test(label))throw Error('バリエーション名の先頭記号を確認してください。');
  if([4,6,10,13,16].some(n=>String(p.option||'').split(',').includes(String(n)))&&!String(p.rakumart_memo||'').trim())throw Error('必要な作業指示をラクマート備考に入力してください。');
  const packet=makePacket({...row,research_details:{...d,type:Number(p.quantity)>1?'set':'single'}},staff,quotes[i]);
  const key=JSON.stringify([new URL(packet.supplierUrl).origin+new URL(packet.supplierUrl).pathname,packet.color.toLowerCase(),packet.size.toLowerCase()]);
  if(keys.has(key))throw Error('同じ仕入先・色・サイズが重複しています。');keys.add(key);
  return {...packet,variation:label};
 });
 // The legacy group writer only accepts a single shared option and memo.
 for(const p of packets.slice(1))for(const k of ['option','rakumartMemo','baseDiff','ng','productSize'])if(p[k]!==packets[0][k])throw Error('バリエーションのオプション・備考・画像指示・商品仕様は共通にしてください。別々の指示が必要な場合は管理者へ確認してください。');
 return packets;
}
export function aligned(result,n){return result?.ok===true&&result.received===n&&result.processed===n&&result.skippedDuplicateInBatch===0&&Array.isArray(result.results)&&result.results.length===n}
export function groupRoutes(result,packets){
 if(!aligned(result,packets.length)||result.success!==packets.length||result.fail!==0)throw Error('master batch incomplete');
 const routes=result.results.map((r,i)=>{
  if(r.route?.ok!==true||r.route.skipped!==true||r.support?.ok!==true||r.support.skipped!==true)throw Error('unexpected direct route');
  const p=packets[i],route=routedPacket(p,r);
  if(!new RegExp('^[A-Z0-9]+-'+(p.isSet?'SET':'GEN')+'-[0-9]{4}-[0-9]+$','i').test(route.sku))throw Error('SKU mismatch');
  return route;
 });
 if(new Set(routes.map(x=>x.sku)).size!==routes.length||new Set(routes.map(x=>x.jan)).size!==routes.length)throw Error('duplicate allocation');
 return routes;
}
export function adoptPayload(routes){
 const p=routes[0].packet,variationTextMap={},variationMetaMap={};
 for(const {sku,packet:a} of routes){variationTextMap[sku]=a.variation;variationMetaMap[sku]={variation:a.variation,title:a.compTitle,parts:a.items.map((x,i)=>({supplierUrl:x.url,supplierUrl2:i===0?a.supplierUrl2:'',color:x.color,size:x.size,qty:x.qty}))}}
 return {setSkus:routes.map(x=>x.sku),account:p.account,submitter:p.submitter,title:p.title,compUrl:p.amazonUrl,compTitle:p.compTitle,productSize:p.productSize,diff:[p.baseDiff,'競合URL・仕入先補足（種類別）：',...routes.map(x=>[x.sku+' '+x.packet.variation+'：'+x.packet.amazonUrl,x.packet.supplierNotes].filter(Boolean).join('\n'))].filter(Boolean).join('\n'),ng:p.ng,option:p.option,rakumartMemo:p.rakumartMemo,variationTextMap,variationMetaMap};
}
export function groupRouteOK(r,routes){
 const parent=r?.varParent,expected=routes.flatMap(x=>Array(x.packet.isSet?1+x.packet.items.length:1).fill(x.sku));
 if(r?.ok!==true||!/^\w+-VAR-\d{4}-\d+$/i.test(parent||'')||r.children?.join('|')!==routes.map(x=>x.sku).join('|'))return false;
 const a=r.imageRoute,b=r.supportRoute;
 return a?.ok===true&&a.waiting===true&&a.routeKey==='VAR__'+parent&&a.written===expected.length&&Array.isArray(a.rows)&&a.rows.map(x=>x.parentChildSku).join('|')===expected.join('|')&&b?.ok===true&&b.written===expected.length;
}
