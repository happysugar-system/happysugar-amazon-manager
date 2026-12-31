const norm=v=>String(v??'').normalize('NFKC').trim();
const need=(v,msg)=>{if(v===undefined||v===null)throw Error(msg);return v};
const num=v=>{const s=norm(v).replace(/[,¥円元]/g,'');if(!/^\d+(?:\.\d+)?$/.test(s))throw Error('数値未確認');return Number(s)};
function unique(xs,label){let u=[...new Set(xs.map(norm).filter(Boolean))];if(u.length!==1)throw Error(label+'未確認・複数');return u[0]}
function field(rows,label){return unique(rows.flatMap(r=>r.flatMap((v,i)=>norm(v).replace(/:$/,'')===label&&norm(r[i+1])?[r[i+1]]:[])),label)}
const close=(a,b)=>Math.abs(a-b)<=.010000001;
const sum=(a,f)=>a.reduce((n,r)=>n+f(r),0);
export function parseExcel(tables,sha256){
 const tabs=tables.map(rows=>rows.map(r=>r.map(v=>v??'')));
 const orders=tabs.filter(rows=>rows.slice(0,15).some(r=>['NO','ASIN','注文数量'].every(x=>r.map(norm).includes(x))));
 const deliveries=tabs.filter(rows=>rows.slice(0,3).some(r=>r.map(norm).includes('配送依頼書レート')));
 if(orders.length+deliveries.length!==1)throw Error('発注明細・配送依頼書を特定できません');
 if(orders.length){let rows=orders[0],head=rows.slice(0,15).findIndex(r=>['NO','ASIN','注文数量'].every(x=>r.map(norm).includes(x))),h=rows[head].map(norm);
 const get=(r,k)=>need(r[h.indexOf(k)],k+'未確認');
 const order=unique(rows.slice(0,head).flatMap(r=>r.flatMap(v=>norm(v).includes('注文番号')?[norm(v).match(/(?:AM)?\d{16}-\d+/)?.[0]].filter(Boolean):[])),'注文番号');
 const fx=field(rows,'レート').match(/^1元\s*=\s*(\d+(?:\.\d+)?)円$/);if(!fx)throw Error('発注レート不明');
 const rr=[];for(const r of rows.slice(head+1)){const no=norm(r[h.indexOf('NO')]);if(!/^\d+$/.test(no))continue;rr.push({line:no,attribute:norm(get(r,'商品属性')),label:norm(get(r,'FBA(FNSKU)')),asin:norm(get(r,'ASIN')),quantity:num(get(r,'注文数量')),unit:num(get(r,'单价(元)')),domestic:num(get(r,'国内送料(元)')),options:norm(get(r,'オプション')),remark:norm(get(r,'備考欄'))})}if(!rr.length)throw Error('発注明細なし');
 return {kind:'order',sha256,order,rate:Number(fx[1]),orderAgency:num(field(rows,'手数料')),optionTotal:num(field(rows,'オプション費用')),rows:rr};
 }
 let rows=deliveries[0],head=rows.slice(0,10).findIndex(r=>['注文番号','出荷数'].every(x=>r.map(norm).includes(x)));if(head<0)throw Error('配送明細ヘッダー不明');let h=rows[head].map(norm);
 const get=(r,k)=>need(r[h.indexOf(k)],k+'未確認'),delivery=unique(rows.slice(0,head).flatMap(r=>r.flatMap(v=>[norm(v).match(/P\d{16}-\d+/)?.[0]].filter(Boolean))),'配送依頼書番号');
 // Combined shipments may list several original request numbers beneath one header.
 // Every included row must belong to the same store, and its original row identity
 // must be unique. Zero-shipment placeholders are not allocatable costs.
 const store=delivery.split('-').at(-1),sourceIds=new Set(),sources=new Set();
 let rr=[];for(const r of rows.slice(head+1)){const sourceDelivery=norm(r[0]);if(!/^P\d{16}-\d+$/.test(sourceDelivery))continue;
 if(sourceDelivery.split('-').at(-1)!==store)throw Error('配送依頼書の店舗不一致');
 const sourceOrdinal=norm(get(r,'配送依頼書NO')),order=norm(get(r,'注文番号'));
 if(!/^\d+$/.test(sourceOrdinal)||!order.endsWith('-'+store))throw Error('配送明細の行番号・店舗不一致');
 const sourceKey=sourceDelivery+':'+sourceOrdinal;if(sourceIds.has(sourceKey))throw Error('配送元明細が重複');sourceIds.add(sourceKey);sources.add(sourceDelivery);
 const row={sourceDelivery,sourceOrdinal,ordinal:sourceOrdinal,attribute:norm(get(r,'商品情報')),label:norm(get(r,'ラベル番号')),options:norm(get(r,'オプション')),order,line:norm(get(r,'商品番号')),asin:norm(get(r,'商品コード')),purchased:num(get(r,'購入数')),quantity:num(get(r,'出荷数')),unit:num(get(r,'単価(元)')),domestic:num(get(r,'国内運賃(元)')),option:num(get(r,'オプション費用')),remark:norm(get(r,'箱詰め備考'))};
 if(row.quantity===0){if(row.domestic!==0||row.option!==0||num(get(r,'小计(元)'))!==0)throw Error('未出荷行に費用が残っています');continue}rr.push(row)}
 if(!rr.length)throw Error('配送明細なし');
 if(!sources.has(delivery))throw Error('配送依頼書番号と明細が不一致');
 if(sources.size>1)rr.forEach((r,i)=>r.ordinal=String(i+1));

 let trackHeaders=rows.map((r,i)=>[i,r.map(norm).indexOf('追跡番号')]).filter(a=>a[1]>=0);if(trackHeaders.length!==1)throw Error('追跡番号欄不明');const [ti,tj]=trackHeaders[0],tracking=unique(rows.slice(ti+1).map(r=>norm(r[tj])).filter(x=>/^(RW\d{9,}|HDRAKU\d+|\d{11})$/.test(x)),'追跡番号');
 const ri=rows.slice(0,head).findIndex(r=>r.map(norm).includes('配送依頼書レート'));if(ri<0)throw Error('配送レート欄不明');const rh=rows[ri].map(norm),rg=k=>num(need(rows[ri+1][rh.indexOf(k)],k+'未確認'));
 if(sum(rr,r=>r.quantity)!==rg('合計出荷数'))throw Error('出荷数合計不一致');
 for(const [k,actual] of [['合計運賃(元)',sum(rr,r=>r.domestic)],['合計商品代金(元)',sum(rr,r=>r.quantity*r.unit)],['合計オプション費用(元)',sum(rr,r=>r.option)]])if(!close(rg(k),actual))throw Error(k+'合計不一致');
 return {kind:'delivery',sha256,delivery,tracking,rate:rg('配送依頼書レート'),international:num(field(rows,'国際運賃(円)')),agency:num(field(rows,'代行手数料(円)')),other:num(field(rows,'その他(円)')),rows:rr};
}
export function parseMaster(tables){const matches=tables.filter(rows=>rows.length&&['ASIN','OurSKU','構成SKU','構成数量','アカウント'].every(x=>rows[0].map(norm).includes(x)));if(matches.length!==1)throw Error('商品マスターの列を確認してください');const rows=matches[0],h=rows[0].map(norm);return rows.slice(1).map(r=>Object.fromEntries(h.map((k,i)=>[k,norm(r[i])]))).filter(r=>r.OurSKU&&r.アカウント).map(r=>Object.fromEntries(['ASIN','OurSKU','構成SKU','構成数量','アカウント','色','サイズ'].map(k=>[k,r[k]||''])))}

