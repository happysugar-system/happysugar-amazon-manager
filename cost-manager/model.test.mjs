import test from 'node:test';
import assert from 'node:assert/strict';
import {allocate,calculate,average,mixedSet} from './model.mjs';
import {demo} from './demo.mjs';
const fresh=()=>structuredClone(demo);
test('端数を全額配賦・順序安定',()=>{assert.deepEqual(allocate(100,[1,1,1]),[34,33,33]);assert.deepEqual(allocate(5,[2,0,1]),[3,0,2]);});
test('5個入と異種セットを販売単位で同じ配賦、全額一致',()=>{let r=calculate(fresh());assert.equal(r.results.length,2);let a=r.results.find(x=>x.sku==='TEST-A-5個入'),b=r.results.find(x=>x.sku==='TEST-BCセット');assert.equal(a.sales,20);assert.equal(b.sales,20);assert.equal(a.costs.international,500);assert.equal(b.costs.international,500);assert.equal(a.costs.agency+b.costs.agency,201);assert.equal(a.total+b.total,9401);assert.ok(Math.abs(a.components[0].unitCost*5-a.saleCost)<1e-9);assert.ok(Math.abs(b.components.reduce((n,c)=>n+c.packCost,0)-b.saleCost)<1e-9);assert.equal(r.details.find(x=>x.tracking==='TEST-002').status,'要確認');});
test('PDF未確認・費用未入力は確定不可',()=>{let d=fresh();d.documents[0].verified=false;assert.equal(calculate(d).results.length,0);d=fresh();delete d.documents[0].vat;assert.equal(calculate(d).results.length,0)});
test('ゼロ税額は有効',()=>{let d=fresh();d.documents[0].vat=0;assert.equal(calculate(d).results.length,2)});
test('重複と出荷超過拒否',()=>{let d=fresh();d.shipments.push(d.shipments[0]);assert.throws(()=>calculate(d),/重複/);d=fresh();d.shipments[0].quantity=105;assert.throws(()=>calculate(d),/超過/)});
test('不足セット構成数・為替欠損を確定しない',()=>{let d=fresh();d.shipments[2].quantity=19;assert.equal(calculate(d).results.length,0);d=fresh();d.orders[0].rate=0;assert.equal(calculate(d).results.length,0);d.shipments[0].shippingRate=21;assert.equal(calculate(d).results.length,2)});
test('分割出荷は購入費用を重ねて計上しない',()=>{let d=fresh();d.shipments[0].quantity=50;d.shipments.push({...d.shipments[0],id:'TEST-S1B',tracking:'TEST-003'});d.documents.push({...d.documents[0],tracking:'TEST-003',international:0,duty:0,vat:0,localVat:0,agency:0,other:0});let r=calculate(d).results.filter(x=>x.sku==='TEST-A-5個入');assert.equal(r.reduce((v,x)=>v+x.costs.domestic,0),200);assert.equal(r.reduce((v,x)=>v+x.costs.goods,0),4000);assert.equal(r.reduce((v,x)=>v+x.costs.orderAgency,0),100)});
test('店舗別分離・未紐付け証憑',()=>{let d=fresh();d.documents.push({...d.documents[0],account:'SunnyGlow'});assert.equal(calculate(d).details.find(x=>x.account==='SunnyGlow').status,'要確認')});
test('加重平均と異種セット',()=>{assert.equal(average([{account:'Akaaka',sku:'X',date:'2026-12-01',sales:2,totalCents:20000,saleCost:100},{account:'Akaaka',sku:'X',date:'2026-11-01',sales:1,totalCents:4000,saleCost:40}],'2026-10-01','2026-12-31')[0].average,80);assert.equal(mixedSet({A:30,B:50},[{sku:'A',quantity:2},{sku:'B',quantity:1}]),110);assert.throws(()=>mixedSet({A:30},[{sku:'B',quantity:1}]),/未確認/)});

test('構成品がまるごと欠品していても確定しない',()=>{let d=fresh();d.shipments.splice(2,1);assert.equal(calculate(d).results.length,0)});

test('別注文から同じ販売SKUの構成品を同一配送でまとめてセット化',()=>{
  const d=fresh();
  // Neither partial order is divisible by the pack size; the combined shipment is.
  const a=d.orders[0],s=d.shipments[0];
  const q=a.quantity;assert.equal(q,100);
  a.quantity=62;s.quantity=62;
  d.orders.push({...a,id:'TEST-PART-ORDER',quantity:38,domesticCny:0,optionCny:0,agencyYen:0});
  d.shipments.push({...s,id:'TEST-PART-SHIP',orderId:'TEST-PART-ORDER',quantity:38});
  const r=calculate(d).results.find(x=>x.sku==='TEST-A-5個入');
  assert.equal(r.sales,20);assert.equal(r.components[0].quantity,100);
  assert.ok(Math.abs(r.components[0].unitCost*5-r.saleCost)<1e-9);
});
test('マスター構成数量が配送書の組数と違うと確定不可',()=>{
  const d=fresh();d.products.find(p=>p.sku==='TEST-A-5個入').parts[0].quantity=1;
  const r=calculate(d);
  assert.equal(r.results.length,0);
  assert.ok(r.details.some(d=>d.problems.includes('商品マスターのセット構成と不一致')));
});

test('配送書の購入代行手数料を数量配賦し、発注側と二重計上しない',()=>{
  const d=fresh();d.documents[0].rakumartAgency=11;
  assert.equal(calculate(d).results.length,0);
  d.orders[0].agencyYen=0;
  const r=calculate(d).results;assert.equal(r.length,2);assert.equal(r.reduce((s,a)=>s+a.costs.orderAgency,0),11);
});
test('原本照合の不一致を計算済みにしない',()=>{
  const d=fresh();d.documents[0].issues=['原本の確認が必要'];
  assert.equal(calculate(d).results.length,0);
});
