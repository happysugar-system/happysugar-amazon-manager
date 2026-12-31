import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parsePermit,refs} from './pdf-evidence.mjs';
import {buildPacket} from './normalize.mjs';
import {calculate} from './model.mjs';
const permit=(bl,lines='D 関税 \\100\nF 消費税 \\200\nA 地方消費税 \\50\n納税額合計 \\350')=>parsePermit(`申告番号
2026/01/01 111 2222 3333
Ｂ／Ｌ番号(1) ${bl}
${lines}
輸入許可日 2026/01/01`);
const tracking='RW1234567890';
const packet=(p,i,track=tracking)=>buildPacket({
 orders:[{sha256:'o',order:'TEST-309773',rate:20,rows:[{line:'1',asin:'B000TEST01',quantity:10,unit:5,domestic:0,options:'',label:'TEST'}]}],
 deliveries:[{sha256:'d',delivery:'PTEST-309773',tracking:track,international:1000,agency:0,other:0,rows:[{order:'TEST-309773',line:'1',ordinal:'1',attribute:'test',asin:'B000TEST01',label:'TEST',purchased:10,quantity:10,unit:5,domestic:0,option:0,options:'',remark:''}]}],
 permits:[{...p,sha256:'p'}],invoices:[{...i,sha256:'i',invoiceNo:'TEST-INV',agency:2000,freight:0,taxAlready:0}],master:[{ASIN:'B000TEST01',OurSKU:'TEST-SALE',構成SKU:'TEST-PART',構成数量:'1',アカウント:'HAPPYSUGAR'}],stores:{309773:'HAPPYSUGAR'},asOf:'2026-01-01'
});
test('legacy TW bill remains accepted; new numeric B/L matches only when exact',()=>{
 for(const [raw,key] of [['JBX1TW12345','JBX1TW12345'],['JBX1TWB12345','JBX1TWB12345'],['JBX1001234','JBX1001234'],['MNJ1123456789012','123456789012'],['CGB1123456789012','123456789012']]){
  const p=permit(raw);assert.deepEqual(p.keys,[key]);
  const a=packet(p,{carrier:'TW',keys:[tracking,key]});assert.equal(a.documents.length,1);assert.equal(a.documents[0].issues.length,0);
  const r=calculate(a);assert.equal(r.results.length,1);assert.equal(r.results[0].total,4350);
  assert.equal(packet(p,{carrier:'TW',keys:[tracking,'999999999999']}).documents.length,0);
  assert.equal(packet(p,{carrier:'TW',keys:[tracking,key,'999999999999']}).documents.length,0);
 }
});
test('arbitrary 12 digit values are not recognised as B/L',()=>assert.deepEqual(refs('口座 123456789012'),[]));
test('zero tax requires explicit zero duty and total; nonzero missing or malformed rows rejected',()=>{
 const p=permit('MNJ1HDRAKU1234567','D 関税 \\0\n納税額合計 \\0');
 assert.deepEqual([p.duty,p.vat,p.localVat,p.totalTax],[0,0,0,0]);assert.deepEqual(p.keys,['HDRAKU1234567']);
 assert.equal(packet(p,{carrier:'海源物流',keys:['HDRAKU1234567']},'HDRAKU1234567').documents.length,1);
 assert.throws(()=>permit('MNJ1123456789012','D 関税 \\0\n納税額合計 \\350'));
 assert.throws(()=>permit('MNJ1123456789012','D 関税 \\0\nF 消費税 UNKNOWN\n納税額合計 \\0'));
 assert.throws(()=>permit('MNJ1123456789012','D 関税 \\0\nF 消費税 \\5\n納税額合計 \\0'));
});
