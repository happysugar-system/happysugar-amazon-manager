const safe=(v,n=500)=>String(v??'').trim().slice(0,n).replace(/^[=+@-]/,"'$&");
const url=v=>{try{const u=new URL(String(v));return u.protocol==='https:'&&/(^|\.)(1688\.com|rakumart\.com|rakumart\.jp|taobao\.com|alibaba\.com)$/.test(u.hostname)?u.href:null}catch{return null}};
// Additional links are never purchasing components. The legacy image sheet reliably receives diff.
export function supplierReferences(parts){
 const notes=[];
 for(const [i,p] of parts.entries()){
  const ref=String(p.image_reference_url||'').trim();
  const legacy={url:p.supplier_url2,purpose:p.supplier_url2_purpose,color:p.color2,size:p.size2};
  if(p.additional_suppliers!==undefined&&!Array.isArray(p.additional_suppliers))throw Error('追加仕入先の形式を確認してください。');
  const rows=Array.isArray(p.additional_suppliers)?p.additional_suppliers:Object.values(legacy).some(Boolean)?[legacy]:[];
  if(rows.length>12)throw Error('追加仕入先は構成品ごとに12件までです。');
  for(const [j,r] of rows.entries()){
   const raw=String(r?.url||'').trim(),purpose=r?.purpose,label='仕入先URL'+(j===0?'②':j+2);
   if(!raw||!url(raw)||raw.length>2000||!['backup','image'].includes(purpose)||!String(r?.color||'').trim()||!String(r?.size||'').trim())throw Error(label+'の用途・色・サイズを確認してください。該当なしの場合は「なし」と入力してください。');
   if([r.color,r.size].some(x=>String(x).length>100))throw Error(label+'の色・サイズは100文字以内で入力してください。');
   notes.push('構成品'+(i+1)+' '+label+' '+(purpose==='backup'?'予備仕入先（発注先の変更は要確認）':'画像参考のみ（発注しない）')+'：'+url(raw)+' ／ 色 '+safe(r.color,100)+' ／ サイズ '+safe(r.size,100));
  }
  if(ref){
   if(!url(ref)||ref.length>2000||[p.image_reference_color,p.image_reference_size].some(x=>String(x??'').length>100))throw Error('画像制作専用の参考URL・色・サイズを確認してください。');
   notes.push('構成品'+(i+1)+' 画像制作専用（発注しない）：'+url(ref)+' ／ 色 '+(safe(p.image_reference_color,100)||'指定なし')+' ／ サイズ '+(safe(p.image_reference_size,100)||'指定なし'));
  }else if(p.image_reference_color||p.image_reference_size)throw Error('画像参考URLも入力してください。');
 }
 const result=notes.join('\n');if(result.length>8000)throw Error('仕入先・画像参考URLの補足情報が長すぎます。URLを短くして確認してください。');
 return result;
}
export function makePacket(c,staff,quote){
 const d=c.research_details||{},parts=d.parts,price=Number(c.price),factor=Number(d.multiplier);
 if(!['single','set'].includes(d.type))throw Error('バリエーションのグループ提出は未対応です。下書き保存してください。');
 if(!Array.isArray(parts)||parts.length<1||parts.length>12||(d.type==='single'&&parts.length!==1))throw Error('構成品の件数を確認してください。');
 if(d.safety!=='checked')throw Error('知財・輸入規制の確認が必要です。');
 if(!/^[A-Z0-9]{10}$/.test(c.asin)||!Number.isSafeInteger(price)||price<=0||!Number.isFinite(factor)||factor<=0)throw Error('競合ASIN・販売予定価格・換算係数を確認してください。');
 if(!quote||quote.asin!==c.asin||quote.price!==price||Number(c.fee_rate)!==quote.feeRate||Number(c.fba)!==quote.fbaFee||Number(c.other)!==quote.otherFee)throw Error('販売予定価格のAmazon公式手数料を再取得してください。');
 let yuan=0;for(const p of parts){const qty=Number(p.quantity),unit=Number(p.unit_yuan);if(p.unit_yuan===''||p.unit_yuan==null||!Number.isInteger(qty)||qty<1||!Number.isFinite(unit)||unit<=0||!url(p.supplier_url)||p.part_sku)throw Error('構成数量・仕入単価・仕入先URLを確認してください。既存資材SKUの再利用は管理者確認が必要です。');yuan+=qty*unit}
 const cost=Math.ceil(yuan*factor-1e-8);if(cost!==Number(c.cost)||(price-cost-quote.totalFees)/price<.30)throw Error('原価を再計算し、粗利率30%以上を確認してください。');
 if(parts.some(p=>p.option_auto!==undefined)){
  if(parts.length>1&&new Set(parts.map(p=>String(p.option||''))).size>1)throw Error('セット全体のオプションを同じ選択にしてください。');
  if(parts.some(p=>String(p.option||'').split(',').some(x=>[4,6,10,13,16].includes(Number(x)))&&!String(p.rakumart_memo||'').trim()))throw Error('選択した作業の指定内容をラクマート備考へ入力してください。');
 }
 const memo=parts.some(p=>p.option_auto!==undefined)&&parts.length>1?parts.map((p,i)=>String(p.rakumart_memo||'').trim()?'構成品'+(i+1)+'：'+String(p.rakumart_memo).trim():'').filter(Boolean).join(' / '):parts[0].rakumart_memo;
 if(String(memo??'').length>2000)throw Error('ラクマート備考を2,000文字以内にしてください。');
 const supplierNotes=supplierReferences(parts),baseDiff=safe(c.differentiation,2000);
 const first=parts[0],extra=Array.isArray(first.additional_suppliers)?first.additional_suppliers[0]:{url:first.supplier_url2,purpose:first.supplier_url2_purpose},items=parts.map(p=>({sku:'',qty:Number(p.quantity),color:safe(p.color,100),size:safe(p.size,100),url:url(p.supplier_url)}));
 return {account:c.store,submitter:safe(staff,100),title:safe(c.title,300),amazonUrl:'https://www.amazon.co.jp/dp/'+c.asin,compTitle:safe(c.title,300),supplierName:'ラクマート',supplierUrl:items[0].url,supplierUrl2:d.type==='single'&&extra?.purpose==='backup'?(url(extra.url)||''):'',color:items[0].color,size:items[0].size,qty:items[0].qty,isSet:d.type==='set',items,diff:[baseDiff,supplierNotes].filter(Boolean).join('\n'),baseDiff,supplierNotes,ng:safe(d.image_ng,2000),option:safe(first.option),rakumartMemo:safe(memo,2000),productSize:safe(c.notes,2000),testQty:Number(d.test_qty)||5,sourceBookId:'',sourceRow:''};
}
export function routedPacket(packet,first){
 const sku=first?.ourSku||first?.sku||first?.setSku,jan=first?.jan||first?.setJan;
 if(!first?.ok||first.duplicate||!sku||!/^\d{13}$/.test(String(jan)))throw Error('マスター登録結果を確認してください。');
 if(!Array.isArray(first.setItems)||first.setItems.length!==packet.items.length||first.setItems.some((x,i)=>!x.sku||Number(x.qty)!==packet.items[i].qty))throw Error('採番済み構成SKUを確認してください。');
 return {sku:String(sku),jan:String(jan),packet:{...packet,jan:String(jan),items:first.setItems.map((x,i)=>({...packet.items[i],sku:x.sku,qty:Number(x.qty)}))}};
}
export function routeOK(result,sku){const r=result?.results?.[0];return result?.ok===true&&r?.ok===true&&r?.duplicate===true&&(r.ourSku||r.sku)===sku&&r.route?.ok===true&&(Number(r.route.written)>0||r.route.skipped===true)&&r.support?.ok===true}
