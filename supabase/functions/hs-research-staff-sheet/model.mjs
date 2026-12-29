export const BOOKS=Object.freeze({
 HAPPYSUGAR:{name:'今',id:'1IfjlGEQ3kIO9zMGd_NaG9GuGVPTzAM-J0UzIW9qBicY',sheet:78238589},
 Akaaka:{name:'山田',id:'1S0qH0v7e2tczvMYSpN5kprRl88PelxVdYAW-DBvMKDw',sheet:40482369},
 SunnyGlow:{name:'坂井',id:'1RwbWj4noiRSLVcdOZ4pifa9CU25nTJ7bXjqiO6cMYE0',sheet:1858015726}
});
export const TAB='リサーチ（自社管理）';
export const IMAGE_HEADER='競合画像';
export function imageFormula(c,image){
 if(!/^[A-Z0-9]{10}$/.test(c.asin||'')||image?.asin!==c.asin||typeof image?.url!=='string')return '';
 try{const u=new URL(image.url);if(u.protocol!=='https:'||u.username||u.password||u.port||!/(^|\.)(media-amazon\.com|ssl-images-amazon\.com)$/.test(u.hostname)||u.href.length>1500||/["\\\r\n]/.test(u.href))return '';return '=IMAGE("'+u.href+'",1)'}catch{return ''}
}
export function bookFor(profile,access,store){
 if(!profile?.active||!Object.hasOwn(BOOKS,store))return null;
 const b=BOOKS[store];return (profile.display_name===b.name&&access?.store===store)||(profile.display_name==='さち'&&access?.all_stores===true)?b:null;
}
const str=v=>v==null?'':String(v);
const filled=v=>v!==undefined&&v!==null&&v!=='';
const required=['競合URL（Amazon）','色(1688表記)','サイズ(1688表記)','オプション','仕入先URL①','仕入先URL②','商品タイトル','原価単品（元）','最安商品原価（元）','予定商品代金（円）','出品手数料','FBA手数料','メモ','ラクマート備考','競合との違い','バリエーション','NG事項','セットキー','構成役割','構成数量','JAN','OurSKU','単品SKU','セットSKU','バリエーションSKU','構成SKU','構成数量(一括)','資材SKU'];
export function headerMap(h){
 const map={};h.forEach((v,i)=>{if(typeof v==='string'&&!v.startsWith('=')){if(required.includes(v)&&Object.hasOwn(map,v))throw Error('header duplicate');map[v]=i}});
 if(required.some(k=>!Object.hasOwn(map,k)))throw Error('header');
 // Protect the live array formulas even if headers are reordered.
 return map;
}
function options(p){
 const v=str(p.option);return v==='1'?'1商品ラベル貼り付け':v==='1,8'?'1商品ラベル貼り付け,8商品セット化作業':'';
}
export function project(c,d){
 const detail=c.research_details||{},parts=detail.parts||[],alloc=d.sheet_components||[];
 const set=/-SET-/.test(d.our_sku||''),variation=detail.type==='variation';
 if(d.status!=='complete'||!d.our_sku||!/^\d{13}$/.test(str(d.jan))||!parts.length||parts.length>12||alloc.length!==parts.length||alloc.some((p,i)=>!p.sku||Number(p.qty)!==Number(parts[i].quantity))||(variation&&!d.parent_sku))throw Error('allocation');
 const totalQty=parts.reduce((n,p)=>n+Number(p.quantity),0);
 const profit=Number(c.price)-Number(c.cost)-Number(c.fba)-Number(c.other)-Math.round(Number(c.price)*Number(c.fee_rate))/100;
 return parts.map((p,i)=>{
 const first=i===0,extra=Array.isArray(p.additional_suppliers)?p.additional_suppliers:[],backup=extra.find(x=>x.purpose==='backup')?.url||(p.supplier_url2_purpose==='backup'?p.supplier_url2:'');
 const notes=[first?str(c.notes):'',first?'アプリ概算：輸入原価 '+c.cost+'円／粗利（広告前・概算） '+profit+'円／換算係数 '+detail.multiplier+'／テスト数量 '+str(detail.test_qty):'',p.option&&!options(p)?'追加オプション番号 '+p.option:'',...extra.map(x=>'参考仕入先 '+str(x.purpose)+' '+str(x.url)+' 色:'+str(x.color)+' サイズ:'+str(x.size)),p.image_reference_url?'画像専用 '+p.image_reference_url:'','【アプリ提出済 '+c.id+':'+(i+1)+'】'].filter(Boolean).join('\n');
 return {'競合URL（Amazon）':first?'https://www.amazon.co.jp/dp/'+c.asin:'','色(1688表記)':str(p.color),'サイズ(1688表記)':str(p.size),'オプション':options(p),'仕入先':'ラクマート','仕入先URL①':str(p.supplier_url),'仕入先URL②':str(backup),'商品タイトル':first?str(c.title):'','原価単品（元）':Number(p.unit_yuan),'最安商品原価（元）':filled(p.min_yuan)?Number(p.min_yuan):Number(p.unit_yuan),'予定商品代金（円）':first?Number(c.price):'','出品手数料':first?Math.round(Number(c.price)*Number(c.fee_rate))/100:'','FBA手数料':first?Number(c.fba):'','メモ':notes,'ラクマート備考':str(p.rakumart_memo),'競合との違い':first?str(c.differentiation):'','バリエーション':variation?[p.color,p.size].filter(Boolean).join(' / '):'','NG事項':first?str(detail.image_ng):'','セットキー':set?d.our_sku:'','構成役割':set?(first?'本体':'付属'):variation?'バリエ':'単品','構成数量':Number(p.quantity),'JAN':first?str(d.jan):'','OurSKU':first?d.our_sku:'','単品SKU':first&&!set?d.our_sku:'','セットSKU':first&&set?d.our_sku:'','バリエーションSKU':first?str(d.parent_sku):'','構成SKU':first?alloc.map(x=>x.sku).join(', '):'','構成数量(一括)':first?alloc.map(x=>x.qty).join(', '):'','資材SKU':set?str(alloc[i].sku):'','提出済み':true};
 });
}
export function plan(rows,records){
 const h=rows[0]||[],map=headerMap(h),formula=new Set(h.flatMap((v,i)=>typeof v==='string'&&v.startsWith('=')?[i]:[]));
 // Ignore unselected checkbox and array-spill columns only; other existing cells reserve their row.
 let last=1;rows.slice(1).forEach((r,i)=>{if(r.some((v,j)=>j!==0&&!formula.has(j)&&filled(v)))last=i+2});
 const writes=[],done=[];
 for(const {c,d,image} of records){
  const projected=project(c,d),markers=projected.map((_,i)=>'【アプリ提出済 '+c.id+':'+(i+1)+'】');
  const hits=markers.map(m=>rows.flatMap((r,i)=>str(r[map['メモ']]).includes(m)?[i+1]:[]));
  if(hits.some(x=>x.length)){if(hits.every(x=>x.length===1)&&str(rows[hits[0][0]-1]?.[map.OurSKU])===d.our_sku){done.push({id:c.id,row:hits[0][0]});continue}throw Error('partial existing mirror')}
  if(rows.some(r=>str(r[map.OurSKU])===d.our_sku))throw Error('legacy SKU already exists');
  let start=last+1;for(const data of projected){const cells=Object.entries(data).flatMap(([k,v])=>Object.hasOwn(map,k)&&filled(v)?[{column:map[k],value:v}]:[]);if(data['競合URL（Amazon）']&&Object.hasOwn(map,IMAGE_HEADER)){const f=imageFormula(c,image);if(f)cells.push({column:map[IMAGE_HEADER],value:f,formula:true})}writes.push({row:++last,cells});}
  done.push({id:c.id,row:start});
 }
 return {writes,done,last};
}
