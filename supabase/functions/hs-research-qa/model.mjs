import {createRuntime} from './runtime.mjs';
import {makePacket,routedPacket,routeOK} from './packet.mjs';
import {groupPackets,groupRoutes,adoptPayload,groupRouteOK} from './group.mjs';
import {plan} from './staff-model.mjs';
const check=(v,m)=>{if(!v)throw Error(m)};
const quote={asin:'B0TEST0001',price:1800,feeRate:15,fbaFee:300,otherFee:0,totalFees:570};
const part=(color,quantity=1,unit=4)=>({supplier_url:'https://detail.1688.com/offer/123456.html',color,size:'M',quantity,unit_yuan:unit,option:quantity>1?'1,8':'1',option_auto:true,rakumart_memo:''});
const header=['競合URL（Amazon）','色(1688表記)','サイズ(1688表記)','オプション','仕入先URL①','仕入先URL②','商品タイトル','原価単品（元）','最安商品原価（元）','予定商品代金（円）','出品手数料','FBA手数料','メモ','ラクマート備考','競合との違い','バリエーション','NG事項','セットキー','構成役割','構成数量','JAN','OurSKU','単品SKU','セットSKU','バリエーションSKU','構成SKU','構成数量(一括)','資材SKU','提出済み'];
export function makeTestData(runId){
 const gas=createRuntime(), records=[],results=[];
 let n=0;const candidate=(type,parts,group)=>({id:crypto.randomUUID(),title:'【QA専用】'+runId.slice(0,8)+'-'+type+'-'+(++n),store:'HAPPYSUGAR',asin:quote.asin,price:quote.price,fee_rate:quote.feeRate,fba:quote.fbaFee,other:quote.otherFee,cost:parts.reduce((s,p)=>s+p.quantity*p.unit_yuan*30,0),notes:'共通仕様',differentiation:'共通画像指示',research_details:{type,parts,multiplier:30,safety:'checked',test_qty:5,image_ng:'',variation_group:group}});
 const single=candidate('single',[part('黒')]),set=candidate('set',[{...part('黒',2),option:'1,8'},{...part('付属',1),option:'1,8'}]), group=crypto.randomUUID(),variants=[candidate('variation',[part('黒')],group),candidate('variation',[part('白')],group)];
 const record=(c,r,parent_sku)=>records.push({c,d:{status:'complete',our_sku:r.sku,jan:r.jan,parent_sku:parent_sku||'',sheet_components:r.packet.items.map(x=>({sku:x.sku,qty:x.qty}))}});
 for(const c of [single,set]){
   const p=makePacket(c,'QA専用',quote),first=gas.newProductSubmit_(p),r=routedPacket(p,first),response=gas.batchNewProductSubmit_({packets:[r.packet]});
   check(routeOK(response,r.sku),'単品・セットの外注ルート');
   const rowCount=c.research_details.type==='set'?3:1;
   check(response.results[0].route.written===rowCount&&response.results[0].support.written===rowCount,'外注行数');
   record(c,r);results.push({type:c.research_details.type,sku:r.sku,jan:r.jan,images:rowCount,support:rowCount,staff:c.research_details.parts.length});
 }
 const packets=groupPackets(variants,'QA専用',[quote,quote]),routes=groupRoutes(gas.batchNewProductSubmit_({packets}),packets),adopt=gas.var_adopt_sets_(adoptPayload(routes));
 check(groupRouteOK(adopt,routes),'バリエーションの外注ルート');
 routes.forEach((r,i)=>record(variants[i],r,adopt.varParent));results.push({type:'variation',parent:adopt.varParent,children:routes.map(x=>({sku:x.sku,jan:x.jan})),images:adopt.imageRoute.written,support:adopt.supportRoute.written,staff:2});
 const staffRows=[header];const p=plan(staffRows,records);
 for(const w of p.writes){staffRows[w.row-1]??=[];for(const c of w.cells)staffRows[w.row-1][c.column]=c.value}
 check(plan(staffRows,records).writes.length===0&&p.writes.length===5,'スタッフブック二重同期防止');
 const tabs=gas.tabs(),master=tabs['商品マスター'],skuIdx=master[0].indexOf('OurSKU'),janIdx=master[0].indexOf('JAN'),varIdx=master[0].indexOf('バリエーションSKU');
 for(const {d} of records){const r=master.find(r=>r[skuIdx]===d.our_sku);check(r&&r[janIdx]===d.jan&&(!d.parent_sku||r[varIdx]===d.parent_sku),'商品マスターSKU/JAN');check(/^QA-/.test(d.our_sku)&&/^999999999\d{4}$/.test(d.jan),'テスト採番範囲')}
 check(new Set(records.map(x=>x.d.our_sku)).size===4&&new Set(records.map(x=>x.d.jan)).size===4,'SKU/JAN重複');
 check(tabs['画像生成作業マスター'].length===7&&tabs['作業一覧'].length===7,'外注の出力行数');
 check(gas.folders.length===3,'画像フォルダ（仮想）');
 return {records,results,tabs:{'リサーチ（自社管理）':staffRows,...tabs},source:'2026-12-28 legacy snapshot / isolated adapters'};
}
