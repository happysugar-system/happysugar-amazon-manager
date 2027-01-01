import test from 'node:test';
import assert from 'node:assert/strict';
import {STORES,monthBounds,windowsFor,normalizeReport,scoreReport,contiguousMonths} from './model.mjs';
const row=(asin,sku,units,sales,sessions)=>({asin,sku,units,sales,sessions,pageviews:sessions,orders:units});
const report=(account,from,to,items)=>({account_code:account,data_from:from,data_to:to,status:'ready',success_at:'2027-01-01T00:00:00Z',payload:{items}});
const items=[row('B000000001','A',10,10000,1000),row('B000000002','B',100,100000,1000)];
test('selects only shared complete calendar months; never overlaps rolling periods',()=>{
 const rows=STORES.flatMap(a=>[report(a,'2026-11-01','2026-11-30',items),report(a,'2026-12-01','2026-12-30',items)]);
 assert.deepEqual(windowsFor(rows,STORES,'2027-01-01'),{exact:['2026-11'],rolling:'2026-12-30'});
 assert.equal(windowsFor(rows.filter(r=>r.account_code!=='AKAAKA'),STORES,'2027-01-01').rolling,undefined);
 assert.deepEqual(monthBounds('2028-02'),{from:'2028-02-01',to:'2028-02-29'});
});
test('rejects ambiguous ASIN, missing metrics and conflicts',()=>{
 const n=normalizeReport(report(STORES[0],'2026-11-01','2026-11-30',[...items,row('B000000001','duplicate',1,5,10),row('B000000003','C',1,10,null),{...row('B000000004','D',2,4,5),conflict:true}]));
 assert.equal(n.rows.length,1);assert.equal(n.rejected.length,4);assert.equal(n.skus.get('B000000002'),'B');
});
test('staff algorithm finite under zero and missing sales; history not bridged',()=>{
 const z=normalizeReport(report(STORES[0],'2026-11-01','2026-11-30',[row('B000000001','A',0,0,200)]));
 let m={'2026-11':z,'2026-09':z};assert.deepEqual(Object.keys(contiguousMonths(m,'2026-11')),['2026-11']);
 const a=scoreReport(m,'2026-11');assert.equal(a.l.length,1);assert.ok(Number.isFinite(a.l[0].score));assert.equal(a.l[0].abc,'C');
});
test('ABC, ranking and average price use staff rules and per-store rows',()=>{
 const x=normalizeReport(report(STORES[0],'2026-11-01','2026-11-30',items));
 const result=scoreReport({'2026-11':x},'2026-11');
 assert.equal(result.T,110000);assert.equal(result.l.find(r=>r.p==='B000000002').abc,'A');assert.equal(result.l.find(r=>r.p==='B000000001').price,1000);
 assert.ok(result.l.every(r=>r.score>=0&&r.score<=100));
});
test('daily actual order prices are grouped in JST and never invent missing or canceled sales',async()=>{
 const {summarizeOrders}=await import('./model.mjs');
 const a={asin:'B000000001',sku:'A',status:'SHIPPED',quantity:2,unitPrice:900,created:'2026-12-31T16:00:00Z'};
 const d=summarizeOrders([a,{...a,unitPrice:1000,status:'PENDING',quantity:1},{...a,status:'CANCELLED'},{...a,unitPrice:null},{...a,sku:'OTHER'}],a.asin,a.sku);
 assert.equal(d.days[0].date,'2027-01-01');assert.equal(d.days[0].sales,2800);assert.equal(d.days[0].units,3);assert.equal(d.excluded,2);assert.equal(d.pending,1);assert.deepEqual(d.prices,[[1000,1],[900,2]]);
});
test('official CHILD data aggregates parent and retains child CVR without guessed relations',async()=>{
 const {normalizeParentReport,linkedChildren,sixMonthKeys}=await import('./model.mjs');
 const two=[{parentAsin:'B000000009',asin:'B000000001',units:2,sales:2000,sessions:500,refunds:1},{parentAsin:'B000000009',asin:'B000000002',units:10,sales:10000,sessions:500,refunds:null}];
 const p=normalizeParentReport({status:'ready',success_at:'2027-01-01T00:00:00Z',payload:{granularity:'CHILD',items:two}});
 const d=scoreReport({'2026-11':p},'2026-11');assert.equal(d.l.length,1);assert.equal(d.l[0].r,12000);assert.equal(d.l[0].ch.length,2);
 const props={asin:'B000000001',sku:'X',available:4,adsValid:true,ads:{cost:150},acos:20,ref:{cost_manager:true,landed_cost:100,source_date:'2026-12-31'},dates:'2026-12-24〜2026-12-30'};
 let linked=linkedChildren(p,'B000000009',[props,{...props,sku:'OTHER'},{asin:'B000000002',sku:'Y',available:0,ref:{landed_cost:300}}]);
 assert.equal(linked[0].ambiguous,true);assert.equal(linked[0].available,null);assert.equal(linked[1].available,0);assert.equal(linked[1].cost,null);
 linked=linkedChildren(p,'B000000009',[props]);assert.equal(linked[0].cost,100);assert.equal(linked[0].adCost,150);assert.equal(linked[0].available,4);assert.equal(linked[0].refunds,1);assert.equal(linked[1].refunds,null);
 assert.deepEqual(sixMonthKeys('2027-01-01'),['2026-12','2026-11','2026-10','2026-09','2026-08','2026-07']);
 assert.throws(()=>normalizeParentReport({status:'ready',success_at:'x',payload:{granularity:'CHILD',items:[two[0],two[0]]}}));
});
test('historical child under distinct parents: keep parent sales and avoid double-linked current metrics',async()=>{
 const {normalizeParentReport,linkedChildren}=await import('./model.mjs');
 const raw={parentAsin:'B000000009',asin:'B000000001',units:2,sales:2000,sessions:500};
 const r={status:'ready',success_at:'x',payload:{granularity:'CHILD',reconciled:true,items:[raw,{...raw,parentAsin:'B000000008',sales:3000}]}};
 const p=normalizeParentReport(r);const result=scoreReport({'2026-11':p},'2026-11');
 assert.equal(result.T,5000);assert.equal(p.multiParent.size,1);
 for(const parent of ['B000000009','B000000008']){const [c]=linkedChildren(p,parent,[{asin:raw.asin,sku:'X',available:10,adsValid:true,ads:{cost:8},ref:{cost_manager:true,landed_cost:5}}]);assert.equal(c.sku,'X');assert.equal(c.crossParent,true);assert.equal(c.available,null);assert.equal(c.adCost,null);assert.equal(c.cost,null);}
 assert.throws(()=>normalizeParentReport({...r,payload:{...r.payload,reconciled:false}}));
});
