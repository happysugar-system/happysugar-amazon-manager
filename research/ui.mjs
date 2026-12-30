import {emptyPart,importCost,detailValidation,supplierOptions,defaultSupplierOptions,optionNumbers,memoRequired,sameVariation,supplierLinkError,additionalSuppliers,MAX_EXTRA_SUPPLIERS} from './detail.mjs?v=20261229-links4';
import {stores,labels,asinOf,profit,nextActions,validate} from './model.mjs?v=20261228-detail1';
import {initSellers} from './sellers.mjs?v=20261229-legacy2';
import {initAuto} from './auto.mjs?v=20261229-store-hints1';
const $=id=>document.getElementById(id), demo=new URLSearchParams(location.search).get('demo')==='1';
const columns='id,owner_id,store,title,asin,supplier_url,keyword,notes,differentiation,price,cost,fee_rate,fba,ad_rate,other,rank,reviews,monthly_sales,evidence,status,updated_at,research_details,hs_research_dispatch(status,our_sku,jan,message,parent_sku,staff_sheet_synced_at,staff_sheet_message)';
const types=[['store','店舗','select'],['title','商品名','text'],['asin','競合ASIN / Amazon商品URL','text'],['keyword','検索キーワード','text'],['supplier_url','中国仕入れ先URL','url'],['rank','ランキング','number'],['reviews','レビュー・評価件数','number'],['monthly_sales','過去1か月購入数の目安（任意）','number'],['evidence','市場データの取得元・確認日','text'],['price','販売予定価格（円）','number'],['cost','輸入原価見積り（円）','number'],['fee_rate','販売手数料率（%・手動試算）','number'],['fba','FBA手数料（円）','number'],['ad_rate','広告費率（%）','number'],['other','その他費用（円）','number'],['differentiation','差別化・レビューの改善点','textarea'],['notes','商品仕様・サイズ・数量・画像指示メモ','textarea']];
let competitorImage=null;let variantSession=null;let keepaMarket=null;let feeQuote=null,dirty=false,quickMode=false,quickMarket=null;function markDirty(){dirty=true;updateSubmitControl()}let assignedStore=null;let db,user,admin=false,qaAdmin=false,items=[],selected=null,page=0,hasNext=false,working=false,allDemo=[];
const el=(tag,t,cls)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;if(cls)n.className=cls;return n};
let sellers=null;function tab(value){const key=value===true?'Hints':value===false?'Work':value;for(const [k,pane] of [['Work','workPane'],['History','historyPane'],['Hints','hintsPane'],['Sellers','sellerPane']]){$(pane).hidden=k!==key;$('tab'+k).classList.toggle('primary',k===key);$('tab'+k).setAttribute('aria-selected',String(k===key))}if(key==='Sellers')sellers?.open()}
$('tabWork').onclick=()=>tab(false);$('tabHistory').onclick=()=>tab('History');$('tabHints').onclick=()=>tab(true);$('tabSellers').onclick=()=>tab('Sellers');
const partFields=[['supplier_url','実際の仕入先URL①','url'],['image_reference_url','画像制作専用の参考URL（発注しない）','url'],['image_reference_color','画像参考URLの色','text'],['image_reference_size','画像参考URLのサイズ','text'],['color','URL①の色（1688）','text'],['size','URL①のサイズ（1688）','text'],['quantity','構成数量','number'],['unit_yuan','仕入単価（元）','number'],['min_yuan','最安単価（元）','number'],['moq','最低発注数','number'],['option','オプション','text'],['part_sku','既存資材SKU（任意）','text'],['set_key','セットキー','text'],['role','構成役割','text'],['rakumart_memo','ラクマート備考','text']];
function addPart(p=emptyPart(),editable=true){
 const card=el('div',undefined,'grid part-card'),heading=el('h4','仕入れ情報','wide part-heading');card.append(heading);
 const extra=el('section',undefined,'wide part-extra'),extraGrid=el('div',undefined,'grid');const imageGrid=el('div',undefined,'grid reference-grid');const supplierList=el('div',undefined,'supplier-list');
 const addSupplier=el('button','＋ 仕入れ先を追加','supplier-add');addSupplier.type='button';addSupplier.disabled=!editable;
 const rows=[];const labels=['url','purpose','color','size'];
 function renumber(){rows.forEach((row,i)=>{row.heading.textContent='仕入先URL'+(i+2);row.remove.textContent='仕入先URL'+(i+2)+'を削除'});addSupplier.disabled=!editable||rows.length>=MAX_EXTRA_SUPPLIERS}
 function addSupplierRow(data={}){
   const panel=el('section',undefined,'grid supplier-row'),heading=el('h4','','wide'),inputs={};panel.append(heading);
   for(const [k,name,t] of [['url','URL','url'],['purpose','用途','select'],['color','色','text'],['size','サイズ','text']]){
    const label=el('label',name,['url','purpose'].includes(k)?'wide':''),f=el(t==='select'?'select':'input');if(t==='select'){for(const [v,l] of [['','用途を選択'],['backup','予備の仕入先（発注候補）'],['image','画像制作の参考のみ（発注しない）']])option(f,v,l)}else f.type=t;if(k==='color'||k==='size')f.placeholder='該当なしは「なし」';f.value=data[k]??'';f.disabled=!editable;inputs[k]=f;label.append(f);panel.append(label);
   }
   const remove=el('button','', 'part-remove');remove.type='button';remove.disabled=!editable;const row={heading,inputs,remove,panel};remove.onclick=()=>{if(!editable)return;rows.splice(rows.indexOf(row),1);panel.remove();renumber();markDirty();calculate()};panel.append(remove);rows.push(row);supplierList.append(panel);renumber();
 }
 for(const row of additionalSuppliers(p))addSupplierRow(row);
 addSupplier.onclick=()=>{if(editable&&rows.length<MAX_EXTRA_SUPPLIERS){addSupplierRow();markDirty();calculate()}};
 card.supplierRows=rows;card.addSupplierButton=addSupplier;card.additionalSuppliers=()=>rows.map(row=>Object.fromEntries(labels.map(k=>[k,row.inputs[k].value.trim()]))).filter(r=>Object.values(r).some(Boolean));
 extra.append(el('h4','仕入れ先の追加情報'),el('p','予備仕入先・画像参考用。原価・発注にはURL①のみ使用。色・サイズがない場合は「なし」と入力。','supplier-help'),supplierList,addSupplier,el('h4','仕入れ・発注の補足','supplier-notes-heading'),extraGrid);
 if(p.image_reference_url||p.image_reference_color||p.image_reference_size)extra.append(el('h4','画像制作用の参考（発注しない）','reference-title'),imageGrid);
 const advanced=['supplier_url2','supplier_url2_purpose','color2','size2','image_reference_url','image_reference_color','image_reference_size','min_yuan','part_sku','set_key','role','rakumart_memo'];
 const fields={};let autoOptions=editable&&(p.option_auto==='1'||p.option_auto===undefined&&!String(p.option??'').trim()),checks=[];
 function syncOptions(){
   const f=fields.option;if(!f)return;
   if(autoOptions)f.value=defaultSupplierOptions($('productType').value==='set'&&$('components').children.length>1?2:fields.quantity?.value);if(fields.option_auto)fields.option_auto.value=autoOptions?'1':'0';
   const nums=optionNumbers(f.value);
   for(const [n,box] of checks)box.checked=nums?.includes(n)||false;
   card.optionSummary.textContent=nums===null?'既存の手入力値を使用中：'+f.value:nums.length?nums.map(n=>n+' '+supplierOptions.find(x=>x[0]===n)[1]).join(' ／ '):'選択なし';
   if(card.memoLabel){const required=memoRequired(f.value);card.memoLabel.textContent=required?'ラクマート備考（指定内容を入力・提出時必須）':'ラクマート備考（特別な作業指示があれば入力）';}
 }
 for(const [k,name,t] of partFields){
   const label=el(k==='option'?'div':'label',name,['supplier_url','supplier_url2','supplier_url2_purpose','image_reference_url','option','rakumart_memo'].includes(k)?'wide':'');
   const f=el(t==='select'?'select':'input');fields[k]=f;f.dataset.part=k;if(t==='select'){for(const [v,l] of [['','用途を選択'],['backup','予備の仕入先（発注候補）'],['image','画像制作の参考のみ（発注しない）']])option(f,v,l)}else f.type=t;f.value=p[k]??'';f.disabled=!editable;
   if(t==='number'){f.min=k==='quantity'?'1':'0';f.step=['quantity','moq'].includes(k)?'1':'0.01'}
   if(k==='supplier_url2')f.placeholder='https://detail.1688.com/…';if(k==='image_reference_url'){f.placeholder='https://detail.1688.com/…';label.append(el('span','商品画像の参考。原価・発注データには含めません。','subtle'))}if(k==='supplier_url')f.placeholder='https://detail.1688.com/…';
   if(k==='color')f.placeholder='例：黒';
   if(k==='size')f.placeholder='例：M';
   if(k==='set_key'){f.readOnly=true;f.placeholder='セットSKU採番時に自動設定';label.append(el('span','手入力不要（既存値は保持）','subtle'))}
   if(k==='role'){f.readOnly=true;label.append(el('span','先頭＝本体、2行目以降＝付属（自動）','subtle'))}
   if(k==='rakumart_memo'){const caption=el('span','ラクマート備考');label.textContent='';label.append(caption);card.memoLabel=caption;f.placeholder='例：黒の袋に入れる、タグの位置など'}
   if(k==='option'){
     const mode=el('input');mode.type='hidden';mode.dataset.part='option_auto';fields.option_auto=mode;f.type='text';f.readOnly=true;f.setAttribute('aria-label','選択したオプション番号');
     const summary=el('span',undefined,'option-summary');card.optionSummary=summary;
     const picker=el('details',undefined,'option-picker'),grid=el('div',undefined,'option-grid');picker.append(el('summary','オプションを追加・変更'),grid);
     for(const [n,name] of supplierOptions){const l=el('label',undefined,'option-choice'),box=el('input');box.type='checkbox';box.disabled=!editable;checks.push([n,box]);box.onchange=()=>{if(optionNumbers(f.value)===null&&!confirm('既存の手入力値を番号選択に置き換えますか？')){syncOptions();return}autoOptions=false;f.value=checks.filter(x=>x[1].checked).map(x=>x[0]).join(',');syncOptions();markDirty();calculate()};l.append(box,el('span',n+' '+name));grid.append(l)}
     const reset=el('button','数量に応じた標準に戻す');reset.type='button';reset.disabled=!editable;reset.onclick=()=>{autoOptions=true;syncOptions();markDirty();calculate()};picker.append(reset);
     label.append(summary,f,mode,picker,el('span','標準：1個は①、2個以上は①＋⑧。変更した選択は保持します。','subtle'));
   }else label.append(f);
   (k.startsWith('image_reference_')?imageGrid:advanced.includes(k)?extraGrid:card).append(label)
 }
 card.syncOptions=syncOptions;card.partRole=fields.role;card.keepRole=!!String(p.role??'').trim()&&p.role!=='本体';syncOptions();
 card.append(extra);const b=el('button','この構成品を削除','part-remove');b.type='button';b.disabled=!editable;b.onclick=()=>{card.remove();showVariation();refreshPartCost();markDirty();calculate()};card.append(b);$('components').append(card);
}
function details(){return {type:$('productType').value,multiplier:$('importMultiplier').value,test_qty:$('testQty').value,variation_group:$('productType').value==='variation'?$('variationGroup').value.trim():'',safety:$('safetyCheck').value,image_ng:$('imageNg').value.trim(),parts:[...$('components').children].map(c=>{const p=Object.fromEntries([...c.querySelectorAll('[data-part]')].map(f=>[f.dataset.part,f.value.trim()])),rows=c.additionalSuppliers(),first=rows[0]||{};return {...p,additional_suppliers:rows,supplier_url2:first.url||'',supplier_url2_purpose:first.purpose||'',color2:first.color||'',size2:first.size||''}}),fee_quote:feeQuote,keepa_market:keepaMarket,competitor_image:matchedCompetitorImage()}}
function fillDetails(d={},editable=true){for(const [id,v] of Object.entries({productType:d.type||'single',importMultiplier:d.multiplier??30,testQty:d.test_qty??5,variationGroup:d.variation_group||'',safetyCheck:d.safety||'',imageNg:d.image_ng||''})){$(id).value=v;$(id).disabled=!editable}$('components').replaceChildren();for(const p of d.parts?.length?d.parts:[emptyPart()])addPart(p,editable);feeQuote=d.fee_quote||null;keepaMarket=d.keepa_market||null;competitorImage=d.competitor_image||null;showVariation();showKeepa();$('feeInfo').textContent=feeQuote?'取得済み（'+feeQuote.source+'・'+feeQuote.price+'円時点）':'手数料は未取得。競合ASINと販売予定価格を入力して取得してください。';for(const id of ['addComponent','calcImport','fetchCompetitor','fetchFees'])$(id).disabled=!editable||demo&&['fetchCompetitor','fetchFees'].includes(id);showVariation()}
$('addComponent').onclick=()=>{if($('productType').value!=='variation'&&$('components').children.length<30){addPart();showVariation();refreshPartCost();markDirty();calculate()}};
$('calcImport').onclick=()=>{const d=details();if(d.type==='variation'&&d.parts.length>1){message('バリエーションは色・サイズごとに別候補として計算してください。');return}const n=importCost(d.parts,d.multiplier);if(n===null){message('全構成品の仕入単価・構成数量・換算係数を確認してください。');return}$('f_cost').value=n;markDirty();const p=d.parts[0];if(p.supplier_url&&!$('f_supplier_url').value)$('f_supplier_url').value=p.supplier_url;calculate();message('推定輸入原価を反映しました。')};
function message(t=''){ $('message').textContent=t;$('message').hidden=!t; }
function option(select,value,label){const o=el('option',label);o.value=value;select.append(o)}
for(const s of stores){option($('storeFilter'),s,s);option($('amazonStore'),s,s);}for(const [s,l] of Object.entries(labels))option($('statusFilter'),s,l);
for(const [key,label,type] of types){const l=el('label',label,type==='textarea'||['supplier_url','title','evidence'].includes(key)?'wide':'');const n=el(type==='select'?'select':type==='textarea'||key==='title'?'textarea':'input');n.id='f_'+key;if(type==='select')stores.forEach(s=>option(n,s,s));else if(type!=='textarea'&&key!=='title')n.type=type;if(type==='number'){n.min='0';n.step=['rank','reviews','monthly_sales'].includes(key)?'1':'any'}if(key==='title'){n.required=true;n.maxLength=300}if(key==='asin'){l.className='wide';n.placeholder='https://www.amazon.co.jp/dp/…'}if(key==='price')n.placeholder='競合価格を自動取得（変更可）';l.append(n);if(['keyword','supplier_url'].includes(key)){l.hidden=true;n.type='hidden'}if(key==='fee_rate')l.id='feeRateLabel';(['store','asin','price'].includes(key)?$('quickFields'):['cost','fee_rate','fba','ad_rate','other'].includes(key)?$('feeFields'):key==='evidence'?$('marketFields'):['notes','differentiation'].includes(key)?$('reviewFields'):$('fields')).append(l)}
function matchedCompetitorImage(){
 const asin=asinOf($('f_asin').value);if(!asin||competitorImage?.asin!==asin||typeof competitorImage.url!=='string')return null;
 try{const u=new URL(competitorImage.url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/(^|\.)(media-amazon\.com|ssl-images-amazon\.com)$/.test(u.hostname)&&u.href.length<=1500?{asin,url:u.href}:null}catch{return null}
}
const competitorPreview=el('div',undefined,'wide');competitorPreview.style.cssText='display:flex;align-items:center;gap:12px;padding:8px 0';const competitorPhoto=el('img');competitorPhoto.alt='競合商品のメイン画像';competitorPhoto.style.cssText='width:100px;height:100px;object-fit:contain;background:white;border-radius:6px';competitorPreview.append(competitorPhoto,el('span','競合画像（Amazon）','muted'));competitorPreview.hidden=true;$('f_asin').parentElement.after(competitorPreview);
function showCompetitorImage(){const m=matchedCompetitorImage();competitorPreview.hidden=!m;competitorPreview.style.display=m?'flex':'none';if(m&&competitorPhoto.getAttribute('src')!==m.url)competitorPhoto.src=m.url;if(!m)competitorPhoto.removeAttribute('src')}
function record(){let r={};for(const [k,,t] of types){let v=$('f_'+k).value.trim();r[k]=t==='number'?(v===''?null:Number(v)):v;}r.asin=r.asin?(asinOf(r.asin)||r.asin):null;r.research_details=details();r.supplier_url=r.research_details.parts[0]?.supplier_url||null;return r}
const money=n=>n==null||!Number.isFinite(Number(n))?'未取得':Number(n).toLocaleString('ja-JP',{maximumFractionDigits:2})+'円';
const minus=n=>n==null?'未取得':(Number(n)===0?'0円':'−'+money(n));
function quoteSource(){
 if(!feeQuote)return null;
 const t=new Date(feeQuote.fetchedAt),date=Number.isFinite(t.getTime())?t.toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
 return 'Amazon公式見積'+(date?'（'+date+' 取得・日本時間）':'')+(feeQuote.cached?'・キャッシュ':'')+'。保管料等は別途。';
}
function calculate(){
 showCompetitorImage();const r=record(),p=profit(r),fees=profit({...r,cost:0,ad_rate:0}),rate=r.fee_rate==null?'':Number(r.fee_rate).toFixed(1)+'%';
 const valid=n=>n!=null&&Number.isFinite(Number(n))&&Number(n)>=0;
 const referral=fees?.saleFee??(valid(r.price)&&Number(r.price)>0&&valid(r.fee_rate)&&Number(r.fee_rate)<=100?Math.round(Number(r.price)*Number(r.fee_rate)/100):null);
 const total=referral!=null&&valid(r.fba)&&valid(r.other)?referral+Number(r.fba)+Number(r.other):null;
 const values={detailFee:money(referral),detailFeeRate:rate,detailFba:money(r.fba),detailOther:money(r.other),detailFeeTotal:money(total),detailFeeSource:quoteSource()||(total!=null?'手動試算（Amazon公式見積未確認）':'未取得。販売予定価格の手数料を取得してください。')};
 for(const [id,v] of Object.entries(values))$(id).textContent=v;
 if($('feeRateLabel'))$('feeRateLabel').hidden=!!feeQuote;
 if(feeQuote)$('feeInfo').textContent=quoteSource();
 else if(total!=null)$('feeInfo').textContent='手動試算。Amazon公式手数料を取得すると正確な見積りを確認できます。';
 $('quickNext').textContent=p?'詳細入力へ進む':'手動で詳細入力へ進む';
 $('quickNext').classList.toggle('primary',!!p&&p.margin>=35);
 $('calc').dataset.level=!p?'none':p.margin>=35?'good':'low';
 $('calcEmpty').hidden=!!p;$('calcBody').hidden=!p;
 $('calcEmpty').textContent=quickMode?'利益率はまだ未計算です。競合URL・仕入単価・構成数量を入力して計算してください。':'利益率は未計算です。価格・原価・手数料を確認してください。';
 if(p){
   const out={profitPrice:money(r.price),profitCost:minus(r.cost),profitFee:minus(p.saleFee),profitFeeRate:rate,profitFba:minus(r.fba),profitOther:minus(r.other),profitExpenses:minus(Number(r.cost)+p.saleFee+Number(r.fba)+Number(r.other)),profitGross:money(p.gross),profitMargin:p.margin.toFixed(1)+'%',profitTarget:p.margin>=35?'目標35%達成':p.margin>=30?'目標35%未達（30%以上）':'目標35%未達（30%未満）',profitAds:Number(r.ad_rate)>0?'広告費 '+minus(p.ad)+'（'+Number(r.ad_rate)+'%）／広告差引後 '+money(p.afterAds):'広告費は未反映です（0%で試算）。'};
   for(const [id,v] of Object.entries(out))$(id).textContent=v;
 }
 $('finalProfit').textContent=p?'最終確認：推定輸入原価 '+money(r.cost)+' ／ 概算粗利 '+money(p.gross)+'（'+p.margin.toFixed(1)+'%・広告費差引前）':'最終確認：利益率未計算';
 updateSubmitControl();renderVariantList();
} 
function updateSubmitControl(){
 const b=$('submitDirect'),help=$('submissionHelp');if(!b||!help)return;
 const variation=$('productType').value==='variation',editable=!selected||(!dispatch(selected)&&selected.owner_id===user?.id&&selected.status==='draft');
 b.hidden=!editable;b.disabled=demo||!editable;
 b.textContent='正式提出する';
 help.textContent=variation?'2～4種類の色・サイズを追加し、正式提出を1回押してください。下書き保存は全種類をまとめて保存します。':'正式提出：自動保存してSKU・JANを発番し、商品マスター・画像外注・スタッフブックに連携します。下書き保存だけでは発番・連携しません。';

}
function setQuick(on){quickMode=on;$('quickEntry').hidden=!on;$('quickNextRow').hidden=!on;$('detailEntry').hidden=on}
function quickTypeDisplay(){
 const type=$('quickType').value, set=type==='set';
 $('quickTypeHelp').textContent=set?'同じ商品を複数個セットにするなら数量を入力。違う商品を組み合わせるなら構成品を追加してください。':type==='variation'?'まず1種類分の単価・数量で計算します。詳細入力で色・サイズを追加し、まとめて正式提出できます。':'中国での1個あたりの単価を入力してください。';
 $('quickFirstHeading').hidden=!set;$('quickAddPart').hidden=!set;$('quickAddPart').disabled=$('quickExtraParts').children.length>=29;
 for(const [i,row] of [...$('quickExtraParts').children].entries())row.heading.textContent='構成品 '+(i+2);
}
function syncQuickCost(){
 if(!quickMode)return;
 const part=$('components').firstElementChild;if(!part)return;
 const unit=$('quickUnit').value,qty=$('quickQuantity').value,mult=$('quickMultiplier').value;
 if($('quickType').value==='single'&&Number(qty)>1)$('quickType').value='set';
 $('productType').value=$('quickType').value;
 part.querySelector('[data-part="unit_yuan"]').value=unit;
 part.querySelector('[data-part="quantity"]').value=qty;
 for(const row of $('quickExtraParts').children){
  row.componentCard.querySelector('[data-part="unit_yuan"]').value=row.unit.value;
  row.componentCard.querySelector('[data-part="quantity"]').value=row.qty.value;
 }
 $('importMultiplier').value=mult;showVariation();quickTypeDisplay();
 const parts=details().parts,n=parts.every(p=>p.unit_yuan!==''&&Number(p.unit_yuan)>0)?importCost(parts,mult):null;
 $('f_cost').value=n??'';
 const terms=parts.map(p=>p.unit_yuan+'元 × '+p.quantity+'個').join(' ＋ ');
 $('quickCost').textContent=n===null?'推定輸入原価：未計算（全構成品の単価・数量を入力）':'推定輸入原価：'+n.toLocaleString('ja-JP')+'円（'+(parts.length>1?'('+terms+')':terms)+' × '+mult+'）';
 markDirty();calculate();
}
for(const id of ['quickUnit','quickQuantity','quickMultiplier'])$(id).addEventListener('input',syncQuickCost);
$('quickType').addEventListener('change',()=>{
 if(!quickMode)return;
 if($('quickType').value!=='set'&&$('quickExtraParts').children.length){
  if(!confirm('追加した構成品を削除して商品タイプを変更しますか？')){$('quickType').value='set';return}
  for(const row of [...$('quickExtraParts').children])row.componentCard.remove();
  $('quickExtraParts').replaceChildren();
 }
 if($('quickType').value==='single'&&Number($('quickQuantity').value)>1)$('quickQuantity').value=1;
 syncQuickCost();
});
$('quickAddPart').onclick=()=>{
 if(!quickMode||$('quickType').value!=='set'||$('quickExtraParts').children.length>=29)return;
 addPart();const part=$('components').children[$('components').children.length-1];
 const row=el('section',undefined,'quick-part'),heading=el('h4'),grid=el('div',undefined,'grid');
 row.heading=heading;row.componentCard=part;row.append(heading,grid);
 for(const [key,label,qty] of [['unit','仕入単価（元）',false],['qty','構成数量（個）',true]]){
  const l=el('label',label),f=el('input');f.type='number';f.min=qty?'1':'0.01';f.step=qty?'1':'any';f.value=qty?'1':'';f.placeholder=qty?'':'例：2.5';f.addEventListener('input',syncQuickCost);row[key]=f;l.append(f);grid.append(l);
 }
 const remove=el('button','この構成品を削除','part-remove');remove.type='button';remove.onclick=()=>{part.remove();row.remove();syncQuickCost()};row.append(remove);$('quickExtraParts').append(row);syncQuickCost();
};
$('quickNext').onclick=()=>{syncQuickCost();setQuick(false);calculate();$('detailEntry').scrollIntoView({behavior:'smooth',block:'start'})};
function refreshPartCost(){
 const d=details(),n=d.type==='variation'&&d.parts.length!==1?null:importCost(d.parts,d.multiplier);
 $('f_cost').value=n??'';
}
$('form').addEventListener('input',e=>{if(e.target.dataset.part==='quantity')for(const c of $('components').children)c.syncOptions?.();if(!quickMode&&(e.target.id==='importMultiplier'||['quantity','unit_yuan'].includes(e.target.dataset.part)))refreshPartCost();markDirty();calculate()});
function showVariation(){
 const type=$('productType').value,variation=type==='variation',parts=$('components').children;
 $('variationInfo').hidden=!variation;if(variation&&!$('variationGroup').value)$('variationGroup').value=crypto.randomUUID();
 $('variationWarning').hidden=!variation||parts.length<=1;
 $('addComponent').hidden=variation;
 $('typeHelp').textContent=type==='set'?'同じ商品を複数個で売るときは構成数量を入力。異なる商品を組み合わせるときだけ構成品を追加します。':variation?'選択中の色・サイズの仕入れ情報を入力します。':'販売する商品1個分の仕入れ情報を入力します。工場が1セットで販売しているものは構成数量1です。';
 for(let i=0;i<parts.length;i++){const c=parts[i];c.firstElementChild.textContent=variation?'今回登録する色・サイズ':type==='set'?'構成品 '+(i+1):'仕入れ商品 '+(i+1);if(c.partRole&&!c.keepRole&&!c.partRole.disabled)c.partRole.value=i===0?'本体':'付属';const key=c.querySelector('[data-part="set_key"]');if(key&&!key.value)key.placeholder=type==='set'||variation&&Number(c.querySelector('[data-part="quantity"]').value)>1?'セットSKU採番時に自動設定':'単品は入力不要';c.syncOptions?.()}
}
$('productType').addEventListener('change',()=>{if($('productType').value!=='variation'&&variantSession?.entries.length===1&&!variantSession.entries[0].saved)variantSession=null;showVariation();if($('productType').value==='variation'&&$('components').children.length!==1)refreshPartCost();markDirty();calculate()});
function showKeepa(){const n=$('keepaMarketStatus');if(n)n.textContent=keepaMarket?(keepaMarket.ratingCount!=null?'Keepa 評価件数 '+keepaMarket.ratingCount+'件':'Keepa 評価件数未取得')+' ／ '+(keepaMarket.monthlySoldLowerBound!=null?'過去1か月 '+keepaMarket.monthlySoldLowerBound+'点以上（下限）':'月間購入表示なし'):'Keepaデータ：未取得（手入力可）'}
function applyKeepa(row,fetchedAt){if(!row||row.asin!==asinOf($('f_asin').value))return;keepaMarket={...row,fetchedAt};if(row.ratingCount!=null&&!$('f_reviews').value)$('f_reviews').value=row.ratingCount;if(row.monthlySoldLowerBound!=null&&!$('f_monthly_sales').value)$('f_monthly_sales').value=row.monthlySoldLowerBound;showKeepa();$('f_evidence').value+=' ／ Keepa '+fetchedAt+'（評価件数 '+(row.ratingCount??'未取得')+'・月間購入表示 '+(row.monthlySoldLowerBound!=null?row.monthlySoldLowerBound+'点以上':'未取得')+'）';}
async function supplementKeepa(asin){if(demo)return;try{const {data,error}=await db.functions.invoke('hs-research-keepa',{body:{asin}});if(error||!data?.data){$('keepaMarketStatus').textContent=data?.status==='limit'?'Keepa本日の上限・間隔に到達（手入力可）':'Keepa未取得（手入力可）';return}applyKeepa(data.data,data.fetchedAt)}catch{$('keepaMarketStatus').textContent='Keepa未取得（手入力可）'}}
const dispatch=r=>Array.isArray(r?.hs_research_dispatch)?r.hs_research_dispatch[0]:r?.hs_research_dispatch;
async function syncResearchSheet(id){
 try{const {data,error}=await db.functions.invoke('hs-research-staff-sheet',{body:{id}});return !error&&data?.status==='synced'}catch{return false}
}
function edit(r=null){variantSession=null;selected=r;tab(false);dirty=false;$('editorTitle').textContent=r?r.title:'候補を追加';const sent=dispatch(r),editable=!r||(!sent&&r.owner_id===user.id&&r.status==='draft');for(const [k] of types){const f=$('f_'+k);f.value=r?.[k]??(k==='store'?(assignedStore||stores[0]):['ad_rate','other'].includes(k)?0:'');f.disabled=!editable||(k==='store'&&!!assignedStore)}fillDetails(r?.research_details||{},editable);if(sent?.our_sku&&/-SET-/.test(sent.our_sku))for(const c of $('components').children){const key=c.querySelector('[data-part="set_key"]');if(key&&!key.value)key.value=sent.our_sku}if(r?.supplier_url&&!$('components').firstElementChild.querySelector('[data-part="supplier_url"]').value)$('components').firstElementChild.querySelector('[data-part="supplier_url"]').value=r.supplier_url;quickMarket=null;$('quickType').value='single';$('quickExtraParts').replaceChildren();quickTypeDisplay();$('quickUnit').value='';$('quickQuantity').value=1;$('quickMultiplier').value=30;$('quickTitle').hidden=true;$('quickTitle').textContent='';$('quickCost').textContent='推定輸入原価：未計算';setQuick(!r);$('save').hidden=!editable;$('dupResult').textContent='';$('actions').replaceChildren();if(sent){$('actions').append(el('p',(sent.status==='complete'?'提出済み：':'提出処理確認中：')+(sent.our_sku||'')+' '+(sent.jan||'')+(sent.parent_sku?' ／ 親SKU '+sent.parent_sku:'')+' '+sent.message,'notice'));if(sent.status==='complete'){$('actions').append(el('p',sent.staff_sheet_synced_at?'スタッフブック：同期完了':'スタッフブック：同期未確認','notice'));if(!sent.staff_sheet_synced_at&&r.owner_id===user.id&&!demo){const retry=el('button','スタッフブックに再同期');retry.type='button';retry.onclick=()=>run(async()=>{const ok=await syncResearchSheet(r.id);await load();edit(items.find(x=>x.id===r.id)||r);message(ok?'スタッフブックへの同期完了':'同期できませんでした。商品マスター・画像外注は再提出しないでください。')});$('actions').append(retry)}}}else if(r&&r.status==='draft'&&r.owner_id===user.id&&r.research_details?.type&&r.research_details.type!=='variation'){}else if(r)for(const s of nextActions(r.status,admin,r.owner_id===user.id)){const b=el('button',s==='draft'?'リサーチに戻す':s==='review'?(r.research_details?.type==='variation'?'個別承認申請（従来の方法）':'承認申請'):s==='approved'?'仕入れ承認':'見送り',s==='approved'?'primary':'');b.type='button';b.onclick=()=>run(async()=>{if(s==='rejected'&&!demo){await outcome(r,'rejected');return}if(!confirm(labels[s]+'に変更しますか？'))return;if(demo){const a=allDemo.find(x=>x.id===r.id);a.status=s;a.updated_at=new Date().toISOString()}else{const {data,error}=await db.from('hs_research_candidates').update({status:s}).eq('id',r.id).eq('status',r.status).select(columns).maybeSingle();if(error||!data)throw new Error('変更できませんでした。最新の状態を確認してください。')}await load();edit(items.find(x=>x.id===r.id)||null);message('進捗を更新しました。');});$('actions').append(b)}
$('submitDirect').onclick=()=>run(()=>$('productType').value==='variation'?submitVariation():submitSingle());
if(admin&&sent){for(const [value,label] of [['accepted','採用を記録'],['rejected','却下理由を記録']]){const b=el('button',label);b.type='button';b.onclick=()=>run(()=>outcome(r,value));$('actions').append(b)}}calculate()}
function render(){const stats=$('stats');stats.replaceChildren();for(const [k,label] of Object.entries(labels)){let a=el('div',undefined,'summary');a.append(el('span',label),el('strong',items.filter(x=>x.status===k&&!dispatch(x)).length));stats.append(a)}$('list').replaceChildren();if(!items.length)$('list').append(el('p','候補がありません。新しい商品を追加してください。','muted'));for(const r of items){const a=el('article',undefined,'candidate'),tag=el('span',dispatch(r)?(dispatch(r).status==='complete'?'提出済み':'提出結果確認中'):labels[r.status],'tag'),h=el('h3',r.title),p=profit(r),meta=el('p',r.store+' ／ '+(dispatch(r)?.our_sku||r.asin||'ASIN未設定')+' ／ '+(p?'概算粗利 '+p.margin.toFixed(1)+'%':'利益未計算'),'muted'),b=el('button','詳細・編集');b.onclick=()=>{if(dirty&&!confirm('編集中の内容を閉じて保存済みの商品を開きますか？'))return;edit(r);if(!dispatch(r)&&r.owner_id===user.id&&r.status==='draft'&&r.research_details?.type==='variation')void run(ensureVariantSession);$('detail').scrollIntoView({behavior:'smooth',block:'start'})};a.append(tag,h,meta,b);if(r.asin){const link=el('a',' Amazonで確認');link.href='https://www.amazon.co.jp/dp/'+r.asin;link.target='_blank';link.rel='noopener noreferrer';a.append(link)}$('list').append(a)}$('page').textContent=(page+1)+'ページ（上の件数は表示中の候補）';$('prev').disabled=page===0;$('next').disabled=!hasNext}
async function load(){const store=$('storeFilter').value,status=$('statusFilter').value,search=$('search').value.trim().slice(0,100);if(demo){const matched=allDemo.filter(r=>(!store||r.store===store)&&(!status||r.status===status)&&(!search||[r.title,r.asin,r.keyword,dispatch(r)?.our_sku,dispatch(r)?.parent_sku].some(v=>String(v||'').toLowerCase().includes(search.toLowerCase())))).sort((a,b)=>b.updated_at.localeCompare(a.updated_at));items=matched.slice(page*25,page*25+26)}else{let q=db.from('hs_research_candidates').select(columns).order('updated_at',{ascending:false}).order('id').range(page*25,page*25+25);if(store)q=q.eq('store',store);if(status)q=q.eq('status',status);if(/^[A-Z0-9]+-(?:GEN|SET|VAR)-[0-9]{4}-[0-9]+$/i.test(search)){const sku=search.toUpperCase();const {data:d,error:e}=await db.from('hs_research_dispatch').select('candidate_id').or('our_sku.eq.'+sku+',parent_sku.eq.'+sku).limit(30);if(e)throw Error('SKU照合に失敗しました。');q=q.in('id',d.length?d.map(x=>x.candidate_id):['00000000-0000-0000-0000-000000000000'])}else if(search){const safe=search.replace(/[,%_()"'\\]/g,' ').trim();if(safe)q=q.or('title.ilike.%'+safe+'%,asin.ilike.%'+safe+'%,keyword.ilike.%'+safe+'%')}const {data,error}=await q;if(error)throw new Error('読み込みに失敗しました。リサーチ用データベースの設定を確認してください。');items=data}hasNext=items.length>25;items=items.slice(0,25);render()}
async function run(fn){if(working)return;working=true;$('busy').firstElementChild.textContent='処理中… しばらくお待ちください';$('busy').hidden=false;message();try{await fn()}catch(e){message(e.message||'通信エラー')}finally{working=false;$('busy').hidden=true}}
$('new').onclick=()=>{if(working)return;if(dirty&&!confirm('編集中の内容を閉じて新しい商品を入力しますか？'))return;edit();$('detail').scrollIntoView({behavior:'smooth',block:'start'})};
$('quickNew').onclick=()=>{if(working||!quickMode||selected)return;if(dirty&&!confirm('入力中の商品情報と利益計算結果をクリアしますか？ 保存済みの商品は削除されません。'))return;const store=$('f_store').value;edit();$('f_store').value=store;message();$('detail').scrollIntoView({behavior:'smooth',block:'start'});$('f_asin').focus()};
$('quickRedo').onclick=()=>{if(working||!quickMode||selected)return;message();$('detail').scrollIntoView({behavior:'smooth',block:'start'});$('f_asin').focus({preventScroll:true})};
$('refresh').onclick=()=>run(async()=>{page=0;await load()});
$('prev').onclick=()=>run(async()=>{page=Math.max(0,page-1);await load()});
$('next').onclick=()=>run(async()=>{page++;await load()});
$('storeFilter').onchange=$('statusFilter').onchange=$('search').onchange=$('refresh').onclick;
$('form').addEventListener('keydown',e=>{if(quickMode&&e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();$('quickCalculate').click()}});
function validateDraft(r){
 const invalid=validate(r)||detailValidation(r.research_details);if(invalid)throw Error(invalid);
 if(r.asin)r.asin=asinOf(r.asin);
}
async function persistDraft(r){
 validateDraft(r);
 let id=selected?.id;
 if(selected&&(dispatch(selected)||selected.owner_id!==user.id||selected.status!=='draft'))throw Error('編集中の候補は保存できません。');
 if(demo){
  if(allDemo.some(x=>x.id!==id&&r.asin&&x.asin===r.asin&&(x.store===r.store||x.status!=='rejected')&&!sameVariation({...r,owner_id:user.id},x)))throw Error('同じASINの候補はすでに確保されています。');
  id||=crypto.randomUUID();const row={...r,id,owner_id:user.id,status:'draft',updated_at:new Date().toISOString()};allDemo=allDemo.filter(x=>x.id!==id);allDemo.push(row);return row;
 }
 const q=id?db.from('hs_research_candidates').update(r).eq('id',id).eq('status','draft').eq('updated_at',selected.updated_at):db.from('hs_research_candidates').insert(r);
 const {data,error}=await q.select(columns).maybeSingle();
 if(error?.code==='23505')throw Error('同じASINの候補はすでに確保されています。');
 if(error||!data?.id)throw Error('保存できませんでした。再読み込みして確認してください。');
 return data;
}
function variantLabel(r,i){
 const p=r.research_details?.parts?.[0]||{};return [p.color,p.size].filter(Boolean).join(' / ')||'種類 '+(i+1)+'（色・サイズ未入力）';
}
function renderVariantList(){
 const list=$('variantList');if(!list)return;
 const variation=$('productType').value==='variation',editable=!selected||(!dispatch(selected)&&selected.owner_id===user?.id&&selected.status==='draft');
 $('variantAddBottom').hidden=!variation||!editable;
 if(!variation){list.replaceChildren();return}
 const rows=variantSession?.entries||[{row:record(),saved:selected}],idx=variantSession?.index??0;
 const needsLoad=!variantSession&&!!selected?.research_details?.variation_group&&editable;
 $('variantLoad').hidden=!needsLoad;
 const blocked=!editable||rows.length>=4;
 $('variantAdd').disabled=blocked;$('variantAddBottom').disabled=blocked;
 $('variantRemove').hidden=!editable||rows.length<2||!!rows[idx]?.saved;
 if(variantSession&&(rows.length>1||rows.some(x=>x.saved?.research_details?.type==='variation'))){
  $('productType').disabled=true;$('f_store').disabled=true;
 }else if(editable){$('productType').disabled=false;$('f_store').disabled=!!assignedStore;}
 list.replaceChildren();
 rows.forEach((entry,i)=>{
  const r=i===idx?record():entry.row,p=profit(r),b=el('button',(i===0?'親画像・':'')+variantLabel(r,i)+' ／ '+(p?'粗利 '+p.margin.toFixed(1)+'%':'利益未計算'),i===idx?'primary':'');b.type='button';b.disabled=!editable||i===idx;b.onclick=()=>{captureVariant();showVariant(i)};list.append(b);
 });
}
function captureVariant(){
 if(!variantSession)return;
 const entry=variantSession.entries[variantSession.index],old=entry.row,r=record();entry.row=r;
 // Shared image/description instructions are common to all colors; individual supplier links, price and fees are not.
 for(const x of variantSession.entries){if(x===entry)continue;for(const k of ['notes','differentiation'])if(old[k]!==r[k])x.row[k]=r[k];if(old.research_details.image_ng!==r.research_details.image_ng)x.row.research_details.image_ng=r.research_details.image_ng;const p=x.row.research_details.parts[0];for(const k of ['rakumart_memo','option'])if(p&&old.research_details.parts[0]?.[k]!==r.research_details.parts[0]?.[k])p[k]=r.research_details.parts[0]?.[k]||'';}
}
async function fetchVariantGroup(store,group){
 if(demo)return allDemo.filter(x=>x.owner_id===user.id&&x.store===store&&x.research_details?.type==='variation'&&x.research_details.variation_group===group);
 const {data,error}=await db.from('hs_research_candidates').select(columns).eq('owner_id',user.id).eq('store',store).eq('research_details->>type','variation').eq('research_details->>variation_group',group).order('created_at').order('id').limit(5);
 if(error||!Array.isArray(data))throw Error('バリエーショングループを読み込めませんでした。下書き・履歴で確認してください。');return data;
}
function draftFields(r){return Object.fromEntries([...types.map(([k])=>[k,r[k]??null]),['research_details',r.research_details]])}
async function ensureVariantSession(){
 if(variantSession){if(variantSession.entries.length===1&&!variantSession.entries[0].saved&&variantSession.store!==$('f_store').value)variantSession=null;else{captureVariant();return variantSession}}
 const row=record(),group=row.research_details.variation_group,store=row.store;
 if(row.research_details.type!=='variation'||!group)throw Error('商品タイプをバリエーションにしてください。');
 let entries=[{row,saved:selected}],index=0;
 if(selected?.research_details?.type==='variation'){
  const existing=await fetchVariantGroup(store,group);
  if(existing.length>4||existing.some(x=>dispatch(x)||x.status!=='draft'))throw Error('提出済み・承認申請中の種類があるため編集できません。');
  index=existing.findIndex(x=>x.id===selected.id);
  if(index<0||existing[index].updated_at!==selected.updated_at)throw Error('グループが変更されました。履歴を更新してください。');
  entries=existing.map(x=>({row:x.id===selected.id?row:draftFields(x),saved:x}));
 }
 variantSession={group,store,entries,index};renderVariantList();return variantSession;
}
function showVariant(i){
 if(!variantSession||!variantSession.entries[i])return;
 variantSession.index=i;const e=variantSession.entries[i],r=e.row;selected=e.saved||null;
 for(const [k] of types)$('f_'+k).value=r[k]??'';
 fillDetails(r.research_details);quickMarket={key:r.store+'|'+(r.asin||''),startedAt:0};setQuick(false);markDirty();calculate();
 $('detail').scrollIntoView({behavior:'smooth',block:'start'});
}
async function addVariant(){
 const s=await ensureVariantSession();if(s.entries.length>=4)throw Error('バリエーションは4種類までです。');
 if(s.entries[s.index].row.research_details.parts.length!==1)throw Error('現在の種類の構成情報を1行にしてください。');
 const first=s.entries[s.index].row,r=JSON.parse(JSON.stringify(first)),p=r.research_details.parts[0];
 p.color='';p.size='';p.color2='';p.size2='';p.image_reference_color='';p.image_reference_size='';p.additional_suppliers=additionalSuppliers(p).map(x=>({...x,color:'',size:''}));
 s.entries.push({row:r,saved:null});showVariant(s.entries.length-1);message('新しい色・サイズを入力してください。競合ASIN・単価・数量・価格を引き継ぎました。変更した場合は手数料を確認してください。');
}
$('variantAdd').onclick=$('variantAddBottom').onclick=()=>run(addVariant);
$('variantLoad').onclick=()=>run(ensureVariantSession);
$('variantRemove').onclick=()=>{const s=variantSession;if(!s||s.entries.length<2||s.entries[s.index].saved)return;if(!confirm('入力中の未保存の種類を取り消しますか？'))return;captureVariant();s.entries.splice(s.index,1);showVariant(Math.max(0,s.index-1))};
function validateVariantEntries(s,formal){
 if(!s.entries.length||s.entries.length>4||formal&&s.entries.length<2)throw Error('バリエーションを2～4種類入力してください。');
 const labels=new Set(),shared=s.entries[0].row.research_details.parts[0];
 for(const [i,e] of s.entries.entries()){
  const r=e.row;validateDraft(r);const d=r.research_details,p=d.parts[0],label=[p?.color,p?.size].filter(Boolean).join(' / ');
  if(r.store!==s.store||d.type!=='variation'||d.variation_group!==s.group||d.parts.length!==1)throw Error('種類 '+(i+1)+' の店舗・構成情報を確認してください。');
  if(!formal)continue;
  if(!label||labels.has(label.toLowerCase()))throw Error('種類 '+(i+1)+' の色・サイズを入力し、重複しないようにしてください。');labels.add(label.toLowerCase());
  const linkError=supplierLinkError(d.parts);if(linkError)throw Error(variantLabel(r,i)+'：'+linkError);
  if(!r.asin||!p.supplier_url||!Number(p.unit_yuan)||d.safety!=='checked')throw Error(variantLabel(r,i)+'：競合ASIN・仕入先・単価・知財規制確認を確認してください。');
  const q=d.fee_quote,g=profit(r);if(!q||q.asin!==r.asin||q.store!==r.store||q.price!==r.price||!g||g.margin<30||importCost(d.parts,d.multiplier)!==r.cost)throw Error(variantLabel(r,i)+'：公式手数料・原価・粗利率30%以上を確認してください。');
  if(p.option!==shared.option||p.rakumart_memo!==shared.rakumart_memo||r.notes!==s.entries[0].row.notes||r.differentiation!==s.entries[0].row.differentiation||d.image_ng!==s.entries[0].row.research_details.image_ng)throw Error('バリエーション全体でオプション・ラクマート備考・商品説明・画像指示を共通にしてください。');
  if(memoRequired(p.option)&&!p.rakumart_memo)throw Error('指定内容をラクマート備考へ入力してください。');
 }
}
async function saveVariantEntries(s){
 // Re-read group before any write. Any unknown saved member (including an ambiguous previous save)
 // must be recovered through history instead of creating another row.
 const existing=await fetchVariantGroup(s.store,s.group),expected=s.entries.filter(e=>e.saved?.research_details?.type==='variation').map(e=>e.saved);
 if(existing.length!==expected.length||existing.some(x=>!expected.some(y=>x.id===y.id&&x.updated_at===y.updated_at)||dispatch(x)||x.status!=='draft'))throw Error('グループに保存済みの別の情報があります。再提出せず下書き・履歴からグループを開いてください。');
 const active=s.index;
 try{
  for(const [i,e] of s.entries.entries()){
   $('busy').firstElementChild.textContent='バリエーション '+(i+1)+' / '+s.entries.length+' 保存中…';
   selected=e.saved;const row=await persistDraft(e.row);
   if(!row?.id||!row.updated_at||row.owner_id!==user.id||row.status!=='draft'||dispatch(row))throw Error('保存結果を確認できません。下書き・履歴で確認してください。');
   e.saved=row;e.row=draftFields(row);
  }
 }finally{selected=s.entries[active].saved||null;renderVariantList()}
 const rows=await fetchVariantGroup(s.store,s.group);
 if(rows.length!==s.entries.length||rows.some((r,i)=>r.id!==s.entries[i].saved.id||r.updated_at!==s.entries[i].saved.updated_at||dispatch(r)||r.status!=='draft'))throw Error('保存したグループを確認できません。下書き・履歴で確認してください。');
 return rows;
}
async function submitVariation(){
 if(demo||quickMode)return;
 const s=await ensureVariantSession();validateVariantEntries(s,true);
 const names=s.entries.map((e,i)=>variantLabel(e.row,i)+' ／ 粗利 '+profit(e.row).margin.toFixed(1)+'%');
 if(!confirm('バリエーション '+s.entries.length+'種類を正式提出しますか？\n'+names.join('\n')+'\n親・子SKU・JANを自動発番して連携します。'))return;
 const rows=await saveVariantEntries(s);
 $('busy').firstElementChild.textContent='バリエーションの親・子SKU発番、商品マスター・画像外注へ連携中…';
 let err=null;try{const {data,error}=await db.functions.invoke('hs-research-submit-variation',{body:{group:s.group,store:s.store,members:rows.map(x=>({id:x.id,updated_at:x.updated_at}))}});if(error){let info;try{info=await error.context?.json()}catch{};err=info?.message||'提出結果を確認してください。再送しないでください。'}else if(data?.status!=='complete')err='提出結果を確認してください。再送しないでください。'}catch{err='提出結果を確認してください。再送しないでください。'}
 $('busy').firstElementChild.textContent='スタッフブック同期・提出結果を確認中…';
 const synced=!err&&await syncResearchSheet(rows[0].id);
 let latest;try{latest=await fetchVariantGroup(s.store,s.group)}catch{$('submitDirect').disabled=true;throw Error('提出結果を確認できません。再提出せず履歴から確認してください。')}
 if(latest.length!==rows.length)throw Error('提出結果を確認できません。再提出せず履歴から確認してください。');
 edit(latest[0]);page=0;try{await load()}catch{}
 if(err)throw Error((latest.some(dispatch)?'':'下書き保存済み。正式提出未完了：')+err);
 if(latest.some(x=>dispatch(x)?.status!=='complete'))throw Error('提出結果を確認できません。再提出せず履歴から確認してください。');
 message(synced?'バリエーションを4つの連携先へまとめて提出しました。親SKU：'+dispatch(latest[0]).parent_sku:'バリエーション提出完了。スタッフブックは同期未確認です。詳細から再同期できます。');
}
async function submitSingle(){
 if(demo||quickMode||selected&&(dispatch(selected)||selected.owner_id!==user.id||selected.status!=='draft'))return;
 const r=record();validateDraft(r);
 if(r.research_details.type==='variation')throw Error('色・サイズごとに下書き保存し、2～4種類そろえてからまとめて提出してください。');
 if(typeof $('form').reportValidity==='function'&&!$('form').reportValidity())return;
 const parts=r.research_details.parts,linkError=supplierLinkError(parts);
 if(linkError)throw Error(linkError);
 if(parts.length>1&&new Set(parts.map(p=>p.option||'')).size>1)throw Error('セット全体のオプションを同じ選択にしてください。');
 if(parts.some(p=>memoRequired(p.option)&&!String(p.rakumart_memo||'').trim()))throw Error('選択した作業の指定内容をラクマート備考へ入力してください。');
 if(!confirm('正式提出しますか？\n商品：'+r.title+'\n店舗：'+r.store+'\n入力内容を自動保存し、SKU・JANを発番して商品マスター・画像外注・スタッフブックへ連携します。'))return;
 $('busy').firstElementChild.textContent='リサーチ情報を保存中…';
 const saved=(!selected||dirty)?await persistDraft(r):selected;
 if(!saved?.id||!saved.updated_at||saved.owner_id!==user.id||saved.status!=='draft'||dispatch(saved))throw Error('保存結果を確認できません。下書き・履歴で確認してください。提出は行っていません。');
 selected=saved;dirty=false;
 $('busy').firstElementChild.textContent='SKU・JAN発番、商品マスター・画像外注へ連携中…';
 let err;try{
  const {data,error}=await db.functions.invoke('hs-research-submit',{body:{id:saved.id,updated_at:saved.updated_at}});
  if(error){let info;try{info=await error.context?.json()}catch{};err=info?.message||'提出結果を確認してください。再送しないでください。'}
  else if(data?.status!=='complete')err='提出結果の確認が必要です。再送しないでください。';
 }catch{err='提出結果の確認が必要です。再送しないでください。'}
 $('busy').firstElementChild.textContent='スタッフブックへの連携・提出結果を確認中…';
 const synced=!err&&await syncResearchSheet(saved.id);
 // Follow the exact saved ID; list filters must not hide the result.
 const {data:latest,error:readError}=await db.from('hs_research_candidates').select(columns).eq('id',saved.id).maybeSingle();
 if(readError||!latest){$('submitDirect').disabled=true;throw Error('提出結果を確認できません。再提出せず、下書き・履歴から確認してください。')}
 edit(latest);page=0;try{await load()}catch{}
 if(err)throw Error((dispatch(latest)?'':'下書き保存済み。正式提出未完了：')+err);
 if(dispatch(latest)?.status!=='complete')throw Error('提出結果を確認できません。再提出せず、下書き・履歴から確認してください。');
 message(synced?'Supabase・スタッフブック・商品マスター・画像外注への提出が完了しました。':'商品マスター・画像外注への提出完了。スタッフブックは同期未確認です。詳細から再同期できます。');
}
$('form').onsubmit=e=>{e.preventDefault();if(quickMode)return;run(async()=>{const r=record();validateDraft(r);if(!confirm('商品候補を下書きに保存しますか？'))return;if(r.research_details.type==='variation'){const s=await ensureVariantSession();validateVariantEntries(s,false);const rows=await saveVariantEntries(s);edit(rows[0]);await ensureVariantSession();page=0;await load();message('バリエーション '+rows.length+'種類を下書きに保存しました。');return}const saved=await persistDraft(r);page=0;await load();edit(items.find(x=>x.id===saved.id)||saved);message('下書きに保存しました。')})};

$('duplicate').onclick=()=>run(async()=>{const asin=asinOf($('f_asin').value);if(!asin)throw new Error('正しいASINを入力してください。');if(demo){$('dupResult').textContent='体験モード：ダミー候補内 '+allDemo.filter(r=>r.asin===asin).length+'件。本番商品は検索しません。';return}const {data,error}=await db.from('oem_amazon_listings').select('account_code,our_sku,asin').eq('asin',asin).limit(10);if(error)throw new Error('既存商品照合に失敗しました。');$('dupResult').textContent=data.length?'参照できる既存商品：'+data.map(x=>x.account_code+' '+x.our_sku).join('、'):'参照権限のある既存商品には一致なし。'+(admin?'全店舗の同期済み一覧が対象です。':'担当外商品は表示できないため、管理者の確認が必要です。')});

const marketResults=$('amazonResults');let marketInput=null,lastResearchRead=0;
async function marketRequest(kind,query,store,price){
 if(demo)throw new Error('体験モードではAmazon APIを呼び出しません。');
 const delay=3200-(Date.now()-lastResearchRead);if(delay>0)await new Promise(resolve=>setTimeout(resolve,delay));
 const {data,error}=await db.functions.invoke('hs-research-amazon',{body:{kind,query,store,...(kind==='fees'?{price}:{})}});
 if(!data?.cached)lastResearchRead=Date.now();
 if(error){let payload;try{payload=await error.context?.json()}catch{};throw new Error(payload?.error==='limit'?'検索間隔または本日の上限に達しました。少し時間をおいてください。':payload?.error==='amazon permission'?'Amazon APIの権限を確認してください。':'Amazonデータを取得できませんでした。')}
 return data;
}
async function fetchCompetitorData(asin,store,{quick=false}={}){
 const key=store+'|'+asin;
 if(!quick||quickMarket?.key!==key||Date.now()-quickMarket.startedAt>=3600000)quickMarket={key,startedAt:Date.now()};
 if(!quickMarket.item){
   $('busy').firstElementChild.textContent='競合の商品情報を取得中…';
   const a=await marketRequest('item',asin,store);const row=a.items?.[0];
   if(!row||row.asin!==asin)throw Error('競合商品が取得できませんでした。');
   quickMarket.item={row,fetchedAt:a.fetchedAt};
 }
 const {row,fetchedAt}=quickMarket.item;competitorImage={asin:row.asin,url:row.image};
 $('f_title').value=$('f_title').value||row.title||asin;$('f_asin').value=asin;
 const rank=row.ranks?.find(x=>x.kind==='displayGroup');if(rank)$('f_rank').value=rank.rank;
 if(quick){$('quickTitle').textContent=row.title||asin;$('quickTitle').hidden=false}
 if(!quickMarket.offers){$('busy').firstElementChild.textContent='競合の販売価格を取得中…';quickMarket.offers=await marketRequest('offers',asin,store)}
 const p=quickMarket.offers;
 if(p.lowestNewLanded!=null&&!$('f_price').value)$('f_price').value=p.lowestNewLanded;
 $('f_evidence').value='Amazon SP-API '+fetchedAt+' ／ 競合新品価格 '+(p.lowestNewLanded??'未取得')+'円 ／ '+(p.offerCount??'未取得')+'オファー';
 if(!quickMarket.keepaDone){quickMarket.keepaDone=true;await supplementKeepa(asin)}else if(keepaMarket)applyKeepa(keepaMarket,keepaMarket.fetchedAt);markDirty();calculate();
}
async function fetchFeeData(asin,store,price){
 if(!asin||!Number.isSafeInteger(price)||price<100||price>100000)throw Error('競合ASINと販売予定価格（100〜100,000円）を入力してください。');
 $('busy').firstElementChild.textContent='Amazon公式手数料を取得中…';
 const q=await marketRequest('fees',asin,store,price);
 if(q.asin!==asin||q.price!==price||!Number.isFinite(q.referralFee)||!Number.isFinite(q.fbaFee))throw Error('手数料の照合に失敗しました。');
 feeQuote={...q,store};$('f_fee_rate').value=q.feeRate;$('f_fba').value=q.fbaFee;$('f_other').value=q.otherFee;
 $('feeInfo').textContent=quoteSource();
 markDirty();calculate();
}
$('fetchCompetitor').onclick=()=>run(async()=>{const asin=asinOf($('f_asin').value),store=$('f_store').value;if(!asin)throw Error('競合ASINを確認してください。');await fetchCompetitorData(asin,store);message('競合情報を取得しました。販売予定価格を確認し手数料を取得してください。')});
$('fetchFees').onclick=()=>run(async()=>{await fetchFeeData(asinOf($('f_asin').value),$('f_store').value,Number($('f_price').value));message('競合ASINに基づく手数料を取得しました。')});
$('quickCalculate').onclick=()=>run(async()=>{
 const asin=asinOf($('f_asin').value),store=$('f_store').value;
 if(!asin)throw Error('Amazon.co.jpの商品URLまたはASINを入力してください。');
 syncQuickCost();if(!$('f_cost').value||Number($('f_cost').value)<=0)throw Error('仕入単価・構成数量・換算係数を確認してください。');
 if(demo)throw Error('体験モードではAmazon APIを呼び出しません。詳細入力から手動試算できます。');
 await fetchCompetitorData(asin,store,{quick:true});
 const price=Number($('f_price').value);
 if(!price)throw Error('競合の新品価格を取得できませんでした。販売予定価格を入力して再計算してください。');
 if(!(feeQuote?.asin===asin&&feeQuote.store===store&&feeQuote.price===price&&Date.now()-Date.parse(feeQuote.fetchedAt)<21600000))await fetchFeeData(asin,store,price);
 calculate();message('利益率を計算しました。続けて詳細入力へ進めます。')
});
for(const id of ['f_price','f_asin','f_store','f_fee_rate','f_fba','f_other'])$(id).addEventListener('input',()=>{
 if(['f_asin','f_store'].includes(id)){
   const key=$('f_store').value+'|'+asinOf($('f_asin').value);if(competitorImage?.asin!==asinOf($('f_asin').value))competitorImage=null;showCompetitorImage();
   if((quickMarket&&quickMarket.key!==key)||(keepaMarket&&keepaMarket.asin!==asinOf($('f_asin').value))||quickMode&&!quickMarket){quickMarket=null;if(quickMode)$('f_title').value='';$('f_rank').value='';$('f_reviews').value='';$('f_monthly_sales').value='';keepaMarket=null;showKeepa();$('f_evidence').value='';$('f_price').value='';$('quickTitle').hidden=true;}
 }
 if(feeQuote){feeQuote=null;if(['f_price','f_asin','f_store'].includes(id)){for(const f of ['f_fee_rate','f_fba','f_other'])$(f).value='';}$('feeInfo').textContent='条件が変更されました。手数料を再取得してください。';calculate();}
});
function marketCard(r,store,fetchedAt){
 const article=el('article',undefined,'candidate market-result'),pic=el('div'),content=el('div');
 if(r.image){const im=el('img');im.src=r.image;im.loading='lazy';im.alt=r.title||r.asin;pic.append(im)}
 else pic.textContent='画像なし';
 const title=el('h3',r.title||r.asin);content.append(title,el('p',r.asin+' / '+(r.brand||'ブランド未取得'),'muted'));
 const rank=r.ranks?.[0];content.append(el('p',r.ranks?.length?r.ranks.map(x=>(x.category||'カテゴリ名未取得')+'：'+x.rank.toLocaleString()+'位').join(' ／ '):'ランキング未取得','muted'));
 const priceLine=el('p','競合価格：未取得','muted');let priceData=null;
 const row=el('div',undefined,'row'),price=el('button','新品価格を取得'),use=el('button','リサーチ候補へ入力','primary'),link=el('a','Amazonで確認');
 link.href='https://www.amazon.co.jp/dp/'+r.asin;link.target='_blank';link.rel='noopener noreferrer';
 price.onclick=()=>run(async()=>{priceData=await marketRequest('offers',r.asin,store);priceLine.textContent='新品送料込最安：'+(priceData.lowestNewLanded===null?'未取得':priceData.lowestNewLanded.toLocaleString()+'円')+' ／ オファー数：'+(priceData.offerCount??'未取得')+(priceData.cached?'（キャッシュ）':'');price.disabled=true;});
 use.onclick=()=>{if(selected||dirty||$('f_title').value.trim()){if(!confirm('編集中の内容を閉じ、新しい候補として入力しますか？'))return}edit();$('f_store').value=store;$('f_title').value=r.title||r.asin;$('f_asin').value=r.asin;competitorImage={asin:r.asin,url:r.image};$('f_keyword').value=marketInput?.kind==='search'?marketInput.query:'';if(rank)$('f_rank').value=rank.rank;if(priceData?.lowestNewLanded!=null)$('f_price').value=priceData.lowestNewLanded;$('f_evidence').value='Amazon SP-API '+fetchedAt+' / '+(rank?'順位 '+rank.rank+'（'+(rank.category||'分類名未取得')+'）':'順位未取得')+(priceData?' / 新品送料込最安 '+(priceData.lowestNewLanded??'未取得')+'円 ('+priceData.fetchedAt+')':'');markDirty();calculate();$('detail').scrollIntoView({behavior:'smooth',block:'start'});};
 row.append(price,use,link);content.append(priceLine,row);article.append(pic,content);return article;
}
$('amazonSearch').onclick=()=>run(async()=>{const raw=$('amazonQuery').value.trim(),store=$('amazonStore').value;if(!raw)throw new Error('キーワードまたはASINを入力してください。');const asin=asinOf(raw);if(!asin&&/^https?:/i.test(raw))throw new Error('Amazon.co.jpの商品URLを入力してください。');marketInput={kind:asin?'item':'search',query:asin||raw};const data=await marketRequest(marketInput.kind,marketInput.query,store);let rows=data.items,filterNotice='';if(!asin&&rows.length){const allowed=await db.rpc('hs_research_hint_filter',{p_store:store,p_asins:rows.map(r=>r.asin)});if(!allowed.error&&Array.isArray(allowed.data)){const set=new Set(allowed.data);rows=rows.filter(r=>set.has(r.asin));filterNotice=' ／ 重複除外 '+(data.items.length-rows.length)+'件'}else filterNotice=' ／ 重複照合できませんでした'}marketResults.replaceChildren();$('amazonMessage').textContent='取得日時：'+new Date(data.fetchedAt).toLocaleString('ja-JP')+(data.cached?'（キャッシュ）':'（Amazon API）')+' ／ 表示 '+rows.length+'件'+filterNotice;for(const r of rows)marketResults.append(marketCard(r,store,data.fetchedAt));if(!rows.length)marketResults.append(el('p','該当する商品が見つかりませんでした。','muted'));});
$('amazonQuery').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('amazonSearch').click()}});

async function outcome(r,value){let reason='';if(value==='rejected'){const labels=['知的財産権','仕入不可','仕入価格変更','利益率不足','競合過多','重複','品質・検品','その他'];const choice=prompt('却下理由：番号を入力\n'+labels.map((x,i)=>(i+1)+' '+x).join('\n'));if(choice===null)return;const idx=Number(choice)-1;if(!Number.isInteger(idx)||!labels[idx])throw Error('却下理由の番号を確認してください。');const memo=prompt('詳細・補足（任意）','');if(memo===null)return;reason=labels[idx]+(memo.trim()?'：'+memo.trim():'');if(reason.length>500)throw Error('理由は500文字以内で入力してください。')}if(!confirm(value==='rejected'?'却下を記録しますか？':'採用を記録しますか？'))return;if(demo){message('体験モード：結果を保存しました。');return}const {error}=await db.rpc('hs_research_record_outcome',{p_id:r.id,p_outcome:value,p_reason:reason});if(error)throw Error('結果の記録に失敗しました。');await load();edit(items.find(x=>x.id===r.id)||null);if($('activityDetails').open)await loadActivity();message('結果を記録しました。')}
$('activityMonth').value=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Tokyo'}).slice(0,7);
async function loadActivity(){const month=$('activityMonth').value;if(!/^\d{4}-\d{2}$/.test(month))throw Error('提出月を選択してください。');let stats=[],rows=[];if(demo){stats=[{owner_id:'demo',display_name:'体験スタッフ',target:40,total:0,accepted:0,rejected:0,pending:0,sku_count:0}]}else{const result=await Promise.all([db.rpc('hs_research_monthly',{p_month:month+'-01'}),db.rpc('hs_research_monthly_details',{p_month:month+'-01'})]);if(result.some(x=>x.error))throw Error('月間実績を取得できませんでした。');[stats,rows]=result.map(x=>x.data||[])}const a=$('activityStats'),b=$('activityRows');a.replaceChildren();b.replaceChildren();for(const s of stats){const card=el('div',undefined,'candidate');card.append(el('h3',s.display_name+' '+s.total+' / '+s.target+'件（目安30件〜）'),el('p','採用 '+s.accepted+'件 ／ 却下 '+s.rejected+'件 ／ 確認中 '+s.pending+'件 ／ SKU '+s.sku_count+'件','muted'));if(admin&&!demo){const btn=el('button','目標変更');btn.onclick=()=>run(async()=>{const raw=prompt('月間目標件数',String(s.target));if(raw===null)return;const n=Number(raw);if(!Number.isInteger(n)||n<1||n>500)throw Error('1〜500件で入力してください。');const {error}=await db.from('hs_research_goals').upsert({owner_id:s.owner_id,target:n});if(error)throw Error('目標の保存に失敗しました。');await loadActivity()});card.append(btn)}a.append(card)}for(const r of rows){const card=el('div',undefined,'candidate');card.append(el('h3',r.title),el('p',r.display_name+' ／ '+r.store+' ／ '+({accepted:'採用',rejected:'却下',pending:'確認中'}[r.outcome]),'muted'));if(r.reason)card.append(el('p',r.reason));if(r.reason_history?.length)card.append(el('p','却下履歴：'+r.reason_history.map(x=>x.reason).join(' ／ '),'muted'));if(admin){for(const [value,label] of [['accepted','採用を記録'],['rejected','却下理由を記録']]){const btn=el('button',label);btn.onclick=()=>run(()=>outcome({id:r.candidate_id},value));card.append(btn)}}b.append(card)}if(!rows.length)b.append(el('p','提出実績はありません。','muted'));}
$('activityRefresh').onclick=()=>run(loadActivity);
await run(async()=>{if(demo){user={id:'demo'};admin=true;allDemo=[{id:'sample',owner_id:'demo',store:'HAPPYSUGAR',title:'サンプル：収納ケース',asin:null,price:1000,cost:300,fee_rate:15,fba:200,ad_rate:10,other:0,status:'draft',updated_at:new Date().toISOString()}];$('demoNotice').hidden=false;$('amazonSearch').disabled=true;$('identity').textContent='体験モード'}else{const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm');db=createClient('https://osldblrpjmcpmxmucqwo.supabase.co','sb_publishable_1UN1XO7BwV7hjCBqGldGLA_JE7VC4Sb');const {data}=await db.auth.getSession();if(!data.session){$('gate').querySelector('h2').textContent='ログインが必要です';return}user=data.session.user;const {data:profile,error}=await db.from('staff_profiles').select('display_name,active,role').eq('user_id',user.id).maybeSingle();if(error||!profile?.active||profile.display_name==='スタッフテスト'){ $('gate').querySelector('h2').textContent='利用権限がありません';return}const {data:access,error:scopeError}=await db.rpc('hs_research_access');if(scopeError||!access||(!access.all_stores&&!access.store)){$('gate').querySelector('h2').textContent='リサーチ担当店舗が未設定です。管理者に確認してください。';return}admin=access.all_stores===true;qaAdmin=admin&&profile.role==='admin'&&profile.display_name==='さち';assignedStore=admin?null:access.store;if(assignedStore){$('amazonStore').value=assignedStore;$('amazonStore').disabled=true;}$('identity').textContent=profile.display_name+' さん'+(assignedStore?' ／ '+assignedStore:' ／ 全店舗')}$('qaPanel').hidden=demo||!qaAdmin;
async function qaAction(action){
 if(!qaAdmin||demo)return;
 const out=$('qaResult');out.hidden=false;out.textContent='処理中…';
 $('busy').firstElementChild.textContent='テスト専用データを処理中… 本番商品は変更しません';
 let data,error;try{({data,error}=await db.functions.invoke('hs-research-qa',{body:{action}}))}catch{error=true}
 if(error||!data){out.textContent='テスト結果を確認できませんでした。5分後に「残ったテストデータを削除」を押してください。';return}
 if(data.status==='complete'){
  const names={single:'単品',set:'セット',variation:'バリエーション'};
  const lines=data.results.map(r=>names[r.type]+'：OK ／ '+(r.parent?'親 '+r.parent+' ／ 子 '+r.children.map(c=>c.sku).join('・'):r.sku)+' ／ スタッフ '+r.staff+'行・画像 '+r.images+'行・リンクアップ '+r.support+'行');
  out.textContent='3種類の連携テスト成功\n'+lines.join('\n')+'\nSupabase・Googleテストブック '+data.verifiedTabs+'タブの読み戻しOK\nテストデータ削除：'+(data.cleanup.db&&data.cleanup.sheets?'確認済み':'要確認')+(data.cleanup.reusable?'（専用ブックは空欄に戻して再利用）':data.cleanup.trashed?'（テストブックをゴミ箱へ移動済み）':'（空のテストブックが残っています）')+'\n本番SKU・JAN・案件配布は未変更。旧GASの提供済みコードを隔離して実行する検証です。';
 }else if(data.status==='cleaned')out.textContent='テストデータ削除確認済み。'+(data.cleanup?.reusable?' 専用ブックを空欄に戻しました。':data.cleanup?.trashed?'':'空のテストブックが残っている場合があります。');
 else out.textContent=(data.stage?data.stage+'：':'')+(data.message||'テスト未完了。')+(data.cleanup?.db&&data.cleanup?.sheets?' テストデータ削除済み。':'');
}
$('qaRun').onclick=()=>{if(qaAdmin&&confirm('本番と分離したテスト専用の3種類を実行しますか？ 確認後にテストデータを削除します。'))return run(()=>qaAction('run'))};
$('qaCleanup').onclick=()=>{if(qaAdmin&&confirm('テスト専用の残存データのみ削除しますか？'))return run(()=>qaAction('cleanup'))};
$('probeResearchSheet').hidden=demo||!admin;$('probeResearchSheet').onclick=()=>run(async()=>{const {data,error}=await db.functions.invoke('hs-research-staff-sheet',{body:{probe:true}});message(!error&&data?.status==='probe'?data.books.map(x=>x.store+'：'+(x.ok?'接続OK':'未確認')).join(' ／ ')+'（読み取りのみ）':'リサーチシート接続確認失敗')});$('probeGas').hidden=demo||!admin;$('probeGas').onclick=()=>run(async()=>{const {data,error}=await db.functions.invoke('hs-research-submit',{body:{probe:true}});if(error||!data?.connected)throw Error('旧GASへの認証接続を確認できませんでした。');message('旧GAS認証・提出ルート確認済み（登録なし）')});sellers=initSellers({db,demo,user,admin,run});await load();$('gate').hidden=true;$('app').hidden=false;edit();if(!demo)void initAuto({db,run,onStore:(store,multi)=>{$('amazonStore').value=store;$('amazonStore').disabled=!multi;$('amazonResults').replaceChildren();$('amazonMessage').textContent=''},use:row=>{if(selected||dirty||$('f_title').value.trim()){if(!confirm('編集中の内容を閉じ、新しい候補として入力しますか？'))return}edit();$('f_store').value=row.targetStore||stores[0];$('f_title').value=row.title;$('f_asin').value=row.asin;competitorImage={asin:row.asin,url:row.image};$('f_keyword').value=row.keyword||'';const rank=row.ranks?.find(x=>x.kind==='displayGroup');if(rank)$('f_rank').value=rank.rank;$('f_evidence').value='Amazon SP-API 自動候補 '+row.catalogFetchedAt+' / '+(rank?rank.category+' '+rank.rank+'位':'順位未取得')+' / 新品送料込最安 '+row.price+'円・オファー '+row.offerCount+'件 ('+row.priceFetchedAt+')';$('f_notes').value='競合梱包情報：重量 '+(row.packageWeightG??'未取得')+' g／最長辺 '+(row.maxSideCm??'未取得')+' cm。自社仕入れ仕様・原価は要確認。'+(row.screen?' 仮試算（広告前）：粗利 '+(row.screen.margin?.toFixed(1)??'未計算')+'%、35%確保の輸入原価上限 '+(row.screen.maxCost??'未計算')+'円。想定価格 '+row.screen.price+'円、原価 '+row.screen.cost+'円、販売手数料 '+row.screen.rate+'%、FBA '+row.screen.fba+'円、その他 '+row.screen.other+'円。実費・仕様確認必須。':'');if(row.keepa){applyKeepa(row.keepa,row.catalogFetchedAt);$('f_evidence').value+= ' / Keepa 90日平均新品価格 '+(row.keepa.avgNewPrice90??'未取得')+'円・30日順位改善回数 '+(row.keepa.rankDrops30??'未取得')+'・過去1か月購入表示 '+(row.keepa.monthlySoldLowerBound==null?'未取得':row.keepa.monthlySoldLowerBound+'以上');}if(Number.isFinite(row.price)&&row.price>0)$('f_price').value=row.price;if(row.screen?.improve)$('f_differentiation').value='低めの評価を手がかりにレビューの不満点と、仕様・品質・付属品の改善可否を確認する。具体的な不満内容は未取得。';markDirty();calculate();$('detail').scrollIntoView({behavior:'smooth',block:'start'});}}).catch(()=>{$('autoPanel').hidden=false;$('autoStatus').textContent='自動リサーチの取得に失敗しました。手動リサーチは引き続き利用できます。';$('autoRun').disabled=true;});});

