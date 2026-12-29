import test from 'node:test';import assert from 'node:assert/strict';
import {BOOKS,bookFor,project,plan,imageFormula,IMAGE_HEADER} from './model.mjs';
import {legacySellers} from '../hs-research-seller-sheet/model.mjs';
const h=['自己チェック','競合URL（Amazon）','ブランド','色(1688表記)','サイズ(1688表記)','商品サイズ','パッケージサイズ','オプション','仕入先','仕入先URL①','仕入先URL②','親ASIN','ASIN','SKU（Amazon）','商品タイトル','=ARRAYFORMULA(P:P)','原価単品（元）','最安商品原価（元）','予定商品代金（円）','=ARRAYFORMULA(T:T)','出品手数料','FBA手数料','=ARRAYFORMULA(W:W)','=ARRAYFORMULA(X:X)','メモ','ラクマート備考','競合との違い','バリエーション','NG事項','セットキー','構成役割','構成数量','JAN','OurSKU','単品SKU','セットSKU','バリエーションSKU','資材SKU','構成SKU','構成数量(一括)','セット商品'];
const part={supplier_url:'https://detail.1688.com/offer/1.html',color:'黒',quantity:2,unit_yuan:5,option:'1,8'};
const c={id:'id1',store:'Akaaka',asin:'B123456789',title:'item',price:2000,cost:300,fee_rate:15,fba:300,other:0,research_details:{type:'set',parts:[part,{...part,color:'白'}],multiplier:30,test_qty:5}};
const d={status:'complete',our_sku:'AK-SET-2612-1',jan:'1234567890123',sheet_components:[{sku:'AK-PART-2612-1',qty:2},{sku:'AK-PART-2612-2',qty:2}]};
test('strict store routing and no draft forwarding',()=>{
 assert.equal(bookFor({display_name:'山田',active:true},{store:'Akaaka'},'Akaaka'),BOOKS.Akaaka);
 assert.equal(bookFor({display_name:'山田',active:true},{store:'Akaaka'},'SunnyGlow'),null);
 assert.throws(()=>project(c,{...d,status:'sending'}),/allocation/);
});
test('set rows preserve allocation and array formulas; retry same rows',()=>{
 const rows=[h,[true,'legacy'],[false],[false]];const p=plan(rows,[{c,d}]);assert.equal(p.writes.length,2);assert.equal(p.writes[0].row,3);
 for(const r of p.writes)for(const cell of r.cells){assert.notEqual(cell.column,0);assert.ok(![15,19,22,23].includes(cell.column));(rows[r.row-1]??=[])[cell.column]=cell.value}
 assert.equal(rows[2][33],d.our_sku);assert.equal(rows[3][33],undefined);assert.equal(rows[2][38],'AK-PART-2612-1, AK-PART-2612-2');
 assert.equal(plan(rows,[{c,d}]).writes.length,0);
});
test('variant parent and different column order; never overwrite existing SKU',()=>{
 const reversed=h.slice().reverse();const p=project({...c,research_details:{...c.research_details,type:'variation',parts:[part]}},{...d,parent_sku:'AK-VAR-2612-1',sheet_components:[d.sheet_components[0]]});assert.equal(p[0]['バリエーションSKU'],'AK-VAR-2612-1');
 assert.throws(()=>plan([h,Array.from({length:34},(_,i)=>i===33?d.our_sku:'')],[{c,d}]),/legacy SKU/);
 assert.equal(plan([reversed],[{c,d}]).writes[0].cells.find(x=>x.column===reversed.indexOf('OurSKU')).value,d.our_sku);
});
test('legacy sheets show historical records but not rows already linked to app',()=>{
 const rows=[['','ブランド名','レジリエンスストア','','会社名','代表者名','セラー名','アプリ管理ID'],[1,'Brand','R','url','Company','Rep'],[2,'New','','url','','','','id'],[3,'NoURL']];
 assert.deepEqual(legacySellers(rows).map(r=>r.brand),['Brand','NoURL']);
});

test('image only uses the matching competitor and approved Amazon image host; set attaches to first row',()=>{
 const image={asin:c.asin,url:'https://m.media-amazon.com/images/I/test.jpg'};
 assert.equal(imageFormula(c,image),'=IMAGE("https://m.media-amazon.com/images/I/test.jpg",1)');
 for(const bad of [{...image,asin:'B000000000'},{...image,url:'https://evil.invalid/a'},{...image,url:'https://m.media-amazon.com.evil.invalid/a'},{...image,url:'https://user@m.media-amazon.com/a'}])assert.equal(imageFormula(c,bad),'');
 const hh=[...h,IMAGE_HEADER],out=plan([hh],[{c,d,image}]);
 assert.equal(out.writes[0].cells.filter(x=>x.formula).length,1);
 assert.equal(out.writes[1].cells.filter(x=>x.formula).length,0);
 assert.equal(plan([hh],[{c,d}]).writes[0].cells.filter(x=>x.formula).length,0);
});
