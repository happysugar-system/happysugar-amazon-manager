// Deterministic PDF parsing. No external AI; extraction stays in browser.
const norm=x=>String(x??'').normalize('NFKC').trim();
export function layout(items){
 const rows=[];
 for(const i of items.filter(x=>norm(x.str)).sort((a,b)=>b.transform[5]-a.transform[5]||a.transform[4]-b.transform[4])){
  const [x,y]=i.transform.slice(4);let row=rows.find(r=>Math.abs(r.y-y)<1.9);
  if(!row){row={y,items:[]};rows.push(row)}row.items.push({x,w:i.width,text:norm(i.str)});
 }
 return rows.sort((a,b)=>b.y-a.y).map(r=>r.items.sort((a,b)=>a.x-b.x).reduce((acc,i)=>{
  let gap=acc.end==null?0:i.x-acc.end;let sep=acc.end==null?'':gap>2?' ':gap>0.5?' ':'';
  return{text:acc.text+sep+i.text,end:Math.max(acc.end??0,i.x+i.w)};
 },{text:'',end:null}).text).join('\n');
}
export async function pdfPages(bytes,pdfjs,opts={}){
 const task=pdfjs.getDocument({data:new Uint8Array(bytes),isEvalSupported:false,disableFontFace:true,...opts});
 let doc=await task.promise;try{if(doc.numPages>60)throw Error('PDFが60ページを超えています');let pages=[];for(let i=1;i<=doc.numPages;i++)pages.push(layout((await (await doc.getPage(i)).getTextContent()).items));return pages}finally{await doc.destroy()}
}
export async function pdfText(bytes,pdfjs,opts={}){return (await pdfPages(bytes,pdfjs,opts)).join('\n')}
const money='[\\\\¥]\\s*([\\d,]+)';
function one(t,p,label){let values=[...t.matchAll(new RegExp(p,'gm'))].map(m=>m[1].replaceAll(',',''));if(new Set(values).size!==1)throw Error(label+'が不明・複数');const n=Number(values[0]);if(!Number.isSafeInteger(n)||n<0)throw Error(label+'が不正');return n}
function unique(t,p,label){const a=[...new Set([...t.matchAll(p)].map(m=>m[1]))];if(a.length!==1)throw Error(label+'が不明・複数');return a[0]}
function ymd(s){const m=s.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);if(!m)throw Error('日付未確認');const d=m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');if(new Date(d+'T00:00:00Z').toISOString().slice(0,10)!==d)throw Error('日付不正');return d}
// Only normalize carrier prefixes inside an explicitly labelled B/L field.
// A 12-digit number elsewhere is not a B/L.
function billRefs(t){
 return [...String(t).normalize('NFKC').matchAll(/B\/L番号(?:\(1\))?\s*:?\s*((?:MNJ1|CGB1)?(?:\d{12}|HDRAKU\d+)|JBX1(?:TW[A-Z]?\d+|\d+))(?=\s|$)/g)].map(m=>m[1].replace(/^(?:MNJ1|CGB1)(?=\d{12}$|HDRAKU\d+$)/,''));
}
export function refs(t){return [...new Set([...t.matchAll(/(?:HDRAKU\d+|RW\d{9,}|JBX1TW\d+)(?!\d)/g)].map(x=>x[0]).concat([...t.matchAll(/(?<!\d)\d{3}-\d{8}(?!\d)/g)].map(x=>x[0].replace('-','')),[...t.matchAll(/^\s*\d{1,2}\/\d{1,2}\s+(\d{11})\s+[A-Z]{5}\s+[A-Z]{5}/gm)].map(x=>x[1]),billRefs(t)))].sort()}
export function parsePermit(t){
 t=String(t).normalize('NFKC');
 const declaration=unique(t,/申告番号[^\n]*\n[^\n]*?(\d{3}\s+\d{4}\s+\d{4})(?:\s|$)/g,'申告番号').replace(/\s/g,'');
 const date=ymd(unique(t,/輸入許可日\s*(\d{4}\/\d{1,2}\/\d{1,2})/g,'輸入許可日'));
 const duty=one(t,'^\\s*D\\s+関税\\s+'+money,'関税'),totalTax=one(t,'納税額合計\\s+'+money,'納税額合計');
 // Customs omits F/A rows on a fully tax-exempt declaration. Only infer zero
 // if the declared duty and total are explicitly zero and the row is absent.
 const tax=(code,label,name)=>duty===0&&totalTax===0&&!new RegExp('^\\s*'+code+'\\s+'+label,'m').test(t)?0:one(t,'^\\s*'+code+'\\s+'+label+'\\s+'+money,name);
 const vat=tax('F','消費税','輸入消費税'),localVat=tax('A','地方消費税','地方消費税');
 if(duty+vat+localVat!==totalTax)throw Error('許可書の税額合計不一致');
 const keys=refs(t);if(!keys.length)throw Error('配送キー未確認');
 return {kind:'permit',declaration,date,keys,duty,vat,localVat,totalTax};
}
export function parseInvoice(t){
 t=String(t).normalize('NFKC');let carrier,total,taxAlready=0,agency,freight=0,domesticVat,invoiceNo,invoiceDate=null;
 if(t.includes('海源物流')){
  carrier='海源物流';total=one(t,'合計金額\\s*:\\s*'+money,'請求合計');
  taxAlready=one(t,'(?<!入)関税\\s*:\\s*'+money,'関税')+one(t,'(?<!地方)消費税\\s*:\\s*'+money,'消費税')+one(t,'地方消費税\\s*:\\s*'+money,'地方消費税');
  freight=one(t,'国際送料\\s+'+money,'国際送料');domesticVat=one(t,'消費税額10%\\s*:\\s*'+money,'手数料消費税');agency=total-taxAlready-freight;
  invoiceNo=unique(t,/請求書\s*\[(HDRAKU\d+)\]/g,'請求書番号');const dates=[...new Set([...t.matchAll(/^\s*(\d{4}年\s*\d{1,2}月\s*\d{1,2}日)\s*$/gm)].map(m=>m[1]))];if(dates.length===1)invoiceDate=ymd(dates[0]);
 }else if(t.includes('TWOWIN INTERNATIONAL')||t.includes('TW国際物流')){
  carrier='TW';total=one(t,'合計請求額\\s+'+money,'請求合計');const fee=one(t,'通関料\\s+\\d+\\s+件\\s+'+money,'通関料');domesticVat=one(t,'10%消費税\\s+'+money,'手数料消費税');if(total!==fee+domesticVat)throw Error('未分類費用');agency=total;
  invoiceNo=unique(t,/請求書番号\s*「\s*(KZ\d+)\s*」/g,'請求書番号');
 }else if(t.includes('輸入消費税')&&t.includes('立替納税手数料')){
  carrier='航空便';total=one(t,'請\\s*求\\s*金\\s*額\\s+'+money,'請求合計');taxAlready=one(t,'^.*?\\bR\\s+輸入消費税\\s+([\\d,]+)\\s+不','立替税');const fee=one(t,'^.*?\\bR\\s+立替納税手数料\\s+([\\d,]+)\\s+課','立替手数料');domesticVat=one(t,'消費税額\\s+'+money,'手数料消費税');agency=fee+domesticVat;if(total!==taxAlready+agency)throw Error('請求合計不一致');
  invoiceNo=unique(t,/請\s*求\s*書\s*番\s*号\s*(\d+)/g,'請求書番号');invoiceDate=ymd(unique(t,/請\s*求\s*日\s*(\d{4}年\s*\d{1,2}月\s*\d{1,2}日)/g,'請求日'));
 }else throw Error('請求書様式未対応');
 const keys=refs(t);if(agency<0||domesticVat>agency||!keys.length)throw Error('請求金額・配送キー不明');
 // Missing invoice issue date remains null; never substitute import permit date.
 if(!invoiceDate){const m=t.match(/(?:請\s*求\s*日|発\s*行\s*日)\s*[:：]?\s*(\d{4}[年\/-]\s*\d{1,2}[月\/-]\s*\d{1,2}日?)/);if(m)invoiceDate=ymd(m[1])}
 return {kind:'invoice',carrier,invoiceNo,invoiceDate,keys,total,taxAlready,agency,freight,domesticVat};
}
// A physical PDF may contain both document types. Keep its original checksum
// and page boundaries; only accept a single independently parsed pair.
export function classifyPdfPages(pages){
 const t=pages.join('\n');if(!t.trim())throw Error('画像PDF・文字抽出不可：原本確認');
 const attempt=(f,x)=>{try{return f(x)}catch{return null}};
 const permit=attempt(parsePermit,t),invoice=attempt(parseInvoice,t);
 const permits=pages.map(x=>attempt(parsePermit,x)).filter(Boolean),invoices=pages.map(x=>attempt(parseInvoice,x)).filter(Boolean);
 const hasPermit=pages.some(x=>/輸入許可日|納税額合計/.test(x)),hasInvoice=pages.some(x=>/合計請求額|合計金額\s*:|立替納税手数料/.test(x));
 if(permit&&invoice||hasPermit&&hasInvoice){
  if(!permit||!invoice||permits.length!==1||invoices.length!==1||!permits[0].keys.some(k=>invoices[0].keys.includes(k)))throw Error('複合PDFの許可書・請求書を一意に照合できません');
  if(permit&&permit.declaration!==permits[0].declaration||invoice&&invoice.invoiceNo!==invoices[0].invoiceNo)throw Error('複合PDFの書類番号が一致しません');
  return {kind:'combined',permit:permits[0],invoice:invoices[0]};
 }
 if(permit&&!invoice)return permit;
 if(invoice&&!permit)return invoice;
 throw Error('PDF分類不明：輸入許可書・請求書の原本確認');
}
export async function classifyPdf(bytes,pdfjs,opts={}){return classifyPdfPages(await pdfPages(bytes,pdfjs,opts))}
