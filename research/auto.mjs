import {screenDefaults,screenRows,money} from './screen.mjs?v=20261228-keepa2';
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const settingsFields={autoMin:'min_price',autoMax:'max_price',autoRank:'max_rank',autoOffers:'max_offers',autoWeight:'max_weight_g',autoSide:'max_side_cm'};
const screenFields={screenCost:'screen_cost',screenFee:'screen_fee_rate',screenFba:'screen_fba',screenOther:'screen_other',screenResults:'screen_max_results',screenOffers:'screen_max_offers'};
const screenLabels={priority:'優先調査',check:'追加確認',outside:'条件外・重複'};
const keepaLabels={complete:'取得済み',partial:'一部データなし・古いデータあり',unavailable:'取得失敗・利用制限（Amazon結果は保持）',not_configured:'APIキー未設定',disabled:'停止中',no_candidates:'対象なし'};
const columns='store,enabled,keywords,min_price,max_price,max_rank,max_offers,max_weight_g,max_side_cm,require_dimensions,'+Object.values(screenFields).join(',')+',keepa_enabled';
const statusLabels={running:'実行中',complete:'完了',partial:'一部取得',failed:'取得失敗'};
export async function initAuto({db,run,use,onStore=()=>{}}){
 $('autoPanel').hidden=false;
 let store,settings,lastRow,archiveRows=[],page=0,hasNext=false;const pageSize=25;
 function fill(s){settings={...screenDefaults,...s};for(const [id,k] of Object.entries(screenFields))$(id).value=settings[k];$('keepaEnabled').checked=settings.keepa_enabled;$('autoKeywords').value=s.keywords.join('\n');for(const [id,k] of Object.entries(settingsFields))$(id).value=s[k];$('autoStrict').checked=s.require_dimensions;$('autoEnabled').checked=s.enabled;
 $('autoSchedule').textContent=(s.enabled?'毎朝8:15に3店舗を順番に自動検索（日本時間）':'毎朝の自動検索は停止中')+' ／ 日本Amazon共通データ・1回最大8 API照会、手動は各店舗1日1回、全体3回まで・キーワードは店舗別に順番に変更';for(const input of $('autoForm').querySelectorAll('input,textarea,button'))input.disabled=false;}
 function render(row){
  lastRow=row;const result=$('autoResults');$('screenCounts').textContent='';$('keepaStatus').textContent='';result.replaceChildren();
  if(!row&&$('autoScope').value!=='archive'){$('autoStatus').textContent='この店舗の検索はまだ実行されていません。';$('archiveNav').hidden=true;return;}
  const stats=row?.summary||{},date=row?new Date(row.started_at).toLocaleString('ja-JP'):'';
  $('autoStatus').textContent=!row?'この店舗の検索はまだ実行されていません。割り当て済み候補を表示します。':date+' ／ '+statusLabels[row.status]+' ／ 対象：'+(row.terms||[]).join('、')+' ／ '+(stats.catalogItems??0)+'件取得、'+(stats.priceChecked??0)+'件価格確認、'+(row.proposals?.length??0)+'件提案'+(row.status==='partial'?'（取得制限等で一部のみ）':'')+(stats.error?' ／ '+stats.error:'');
  if(row?.status==='running'&&$('autoScope').value==='latest'){result.append(el('p','検索処理中です。完了後に画面を更新してください。','muted'));return}
  $('keepaStatus').textContent='Keepa：'+(keepaLabels[stats.keepaStatus]||'前回結果は未照会')+(stats.keepaTokens!=null?' ／ 使用 '+stats.keepaTokens+'トークン':'')+(stats.keepaCacheHits?' ／ キャッシュ '+stats.keepaCacheHits+'件':'');
  const archived=$('autoScope').value==='archive';
  $('archiveNav').hidden=!archived;$('archivePrev').disabled=page===0;$('archiveNext').disabled=!hasNext;
  $('archiveInfo').textContent=archived?'蓄積 '+(archiveRows.length?page*pageSize+1:0)+'〜'+(page*pageSize+archiveRows.length)+'件目（ASIN重複なし・新しい取得順）':'';
  const scored=screenRows(archived?archiveRows:row?.proposals||[],settings),mode=$('screenFilter').value;
  $('screenCounts').textContent=(archived?'このページ：':'')+'優先調査 '+scored.filter(p=>p.screen.status==='priority').length+'件 ／ 追加確認 '+scored.filter(p=>p.screen.status==='check').length+'件 ／ 条件外・重複 '+scored.filter(p=>p.screen.status==='outside').length+'件';
  const items=scored.filter(p=>mode==='all'||(mode==='profit'?p.screen.profitPass:mode==='priority'?p.screen.status==='priority':p.screen.status!=='outside'));
  if(!items.length){result.append(el('p','この絞り込み条件に該当する候補はありません。「すべて」で元の提案も確認できます。','muted'))}
  if(!archived)result.append(el('p','除外：自社・登録済みまたは検索内重複 '+(stats.duplicate??0)+'件／順位 '+(stats.rank??0)+'件／サイズ '+((stats.size??0)+(stats.unknownSize??0))+'件／価格・オファー '+((stats.price??0)+(stats.offers??0)+(stats.unknownPrice??0))+'件／価格未照会 '+(stats.notPriceChecked??0)+'件','muted'));
  for(const p of items){
   const a=el('article',undefined,'candidate market-result'),pic=el('div'),body=el('div');
   if(p.image){const im=el('img');im.src=p.image;im.loading='lazy';im.alt=p.title;pic.append(im)}else pic.textContent='画像なし';
   const rank=p.ranks?.find(r=>r.kind==='displayGroup'),tag=el('span','優先度 '+p.priority+'点（参考指標）','tag');
   body.append(tag,el('h3',p.title),el('p',p.asin+' ／ '+(p.brand||'ブランド未取得')+' ／ 検索：'+p.keyword,'muted'),el('p',(rank?.category||'カテゴリ')+' '+(rank?.rank?.toLocaleString()??'未取得')+'位 ／ 新品送料込最安 '+p.price.toLocaleString()+'円 ／ 新品オファー '+p.offerCount+'件'));
   body.append(el('p','競合梱包：'+(p.packageWeightG===null?'重量未取得':p.packageWeightG+'g')+' ／ '+(p.maxSideCm===null?'最長辺未取得':p.maxSideCm+'cm')+' ／ 仕入れ原価・商品化可否は要確認','muted'));
   if(archived&&p.archiveLastSeen)body.append(el('p','初回発見：'+new Date(p.archiveFirstSeen).toLocaleDateString('ja-JP')+' ／ 最終取得：'+new Date(p.archiveLastSeen).toLocaleString('ja-JP')+'（過去の参考データ）','muted'));
   const aScreen=p.screen,k=p.keepa||{};
   body.append(el('p',screenLabels[aScreen.status]+' ｜ 想定粗利 '+(aScreen.margin===null?'未計算':aScreen.margin.toFixed(1)+'%')+' ｜ 粗利35%を確保できる輸入原価上限 '+(aScreen.maxCost===null?'未計算':aScreen.maxCost<0?'原価0円でも未達':money(aScreen.maxCost)),'tag'));
   body.append(el('p','試算：販売価格 '+money(aScreen.price)+'、輸入原価 '+money(aScreen.cost)+'、販売手数料 '+aScreen.rate+'%、FBA '+money(aScreen.fba)+(aScreen.fbaFromKeepa?'（Keepa競合参考）':'（仮設定）')+'、その他 '+money(aScreen.other),'muted'));
   body.append(el('p','キーワード検索件数（参考） '+(p.market?.resultCount??'未取得')+' ／ 取得した'+(p.market?.sampleSize??'―')+'商品中の既知ブランド数 '+(p.market?.brandCount??'未取得')+' ／ 最多ブランド比率 '+(p.market?.maxBrandShare==null?'未取得':Math.round(p.market.maxBrandShare*100)+'%（取得サンプル内）'),'muted'));
   if(p.keepa)body.append(el('p','Keepa：90日平均新品価格 '+money(k.avgNewPrice90)+' ／ 90日平均新品オファー '+(k.avgNewOffers90??'未取得')+' ／ 30日順位改善回数 '+(k.rankDrops30??'未取得')+' ／ 過去1か月購入表示 '+(k.monthlySoldLowerBound==null?'未取得':k.monthlySoldLowerBound+'以上')+' ／ 評価 '+(k.rating??'未取得')+'（評価件数 '+(k.ratingCount??'未取得')+'）','muted'));
   body.append(el('p',aScreen.reasons.join(' ／ '),'muted'));
   if(aScreen.improve)body.append(el('p','差別化の調査案：低評価レビューから使いにくさ・耐久性・サイズ・付属品の不満を確認し、実物と仕入先で改善可否を検証。具体的な不満は未取得。','muted'));
   const actions=el('div',undefined,'row');
   const button=el('button','リサーチ候補へ入力','primary');button.onclick=()=>use({...p,targetStore:store});
   const link=el('a','Amazonで確認');link.href='https://www.amazon.co.jp/dp/'+p.asin;link.target='_blank';link.rel='noopener noreferrer';const keepaLink=el('a','Keepaで確認');keepaLink.href='https://keepa.com/#!product/5-'+p.asin;keepaLink.target='_blank';keepaLink.rel='noopener noreferrer';actions.append(button,link,keepaLink);body.append(actions);a.append(pic,body);result.append(a);
  }
 }
 async function loadArchive(){
  if($('autoScope').value!=='archive')return;
  const {data,error}=await db.from('hs_research_hint_archive').select('asin,proposal,first_seen,last_seen').eq('store',store).order('last_seen',{ascending:false}).order('asin').range(page*pageSize,page*pageSize+pageSize);
  if(error)throw Error('蓄積候補の取得に失敗しました。最新の検索は確認できます。');
  hasNext=data.length>pageSize;archiveRows=data.slice(0,pageSize).map(r=>({...r.proposal,archiveFirstSeen:r.first_seen,archiveLastSeen:r.last_seen}));
 }
 async function latest(){const {data,error}=await db.from('hs_research_auto_runs').select('id,started_at,status,terms,summary,proposals').eq('store',store).order('started_at',{ascending:false}).limit(1).maybeSingle();if(error)throw Error('自動リサーチ結果の取得に失敗しました。');lastRow=data;try{await loadArchive()}catch(e){$('autoScope').value='latest';render(data);$('archiveInfo').textContent=e.message;return;}render(data)}
 const {data:available,error}=await db.from('hs_research_hint_settings').select('store').order('store');if(error||!available?.length)throw Error('担当店舗が設定されていません。');
 const stores=['HAPPYSUGAR','Akaaka','SunnyGlow'].filter(s=>available.some(x=>x.store===s));
 const picker=$('autoStore');picker.replaceChildren();for(const s of stores){const o=el('option',s);o.value=s;picker.append(o)}picker.disabled=stores.length===1;
 async function switchStore(next){if(!stores.includes(next))throw Error('担当店舗を確認してください。');store=next;picker.value=next;page=0;hasNext=false;archiveRows=[];lastRow=null;$('autoResults').replaceChildren();onStore(next,stores.length>1);
 const {data,error}=await db.from('hs_research_hint_settings').select(columns).eq('store',store).single();if(error)throw error;fill(data);await latest()}
 await switchStore(stores[0]);picker.onchange=()=>run(()=>switchStore(picker.value));$('screenFilter').onchange=()=>render(lastRow);
 async function changePage(next){const old=page;page=next;try{await loadArchive();render(lastRow)}catch(e){page=old;throw e}}
 $('autoScope').onchange=()=>run(async()=>{try{await changePage(0)}catch(e){$('autoScope').value='latest';render(lastRow);throw e}});
 $('archivePrev').onclick=()=>run(()=>changePage(Math.max(0,page-1)));
 $('archiveNext').onclick=()=>run(()=>changePage(page+1));
 $('autoForm').onsubmit=e=>{e.preventDefault();run(async()=>{const keywords=[...new Set($('autoKeywords').value.split('\n').map(x=>x.trim()).filter(Boolean))];if(!keywords.length||keywords.length>12||keywords.some(x=>x.length>100||/[\u0000-\u001f,]/.test(x)))throw Error('キーワードは1〜12件、1行100文字以内で入力してください。カンマは使えません。');
 const patch={keywords,keepa_enabled:$('keepaEnabled').checked,enabled:$('autoEnabled').checked,require_dimensions:$('autoStrict').checked};for(const [id,k] of Object.entries(settingsFields))patch[k]=Number($(id).value);
 for(const [id,k] of Object.entries(screenFields))patch[k]=Number($(id).value);
 if(patch.min_price>patch.max_price)throw Error('最低価格は最高価格以下にしてください。');
 if(!confirm('自動リサーチの検索条件を変更しますか？'))return;
 const {data,error}=await db.from('hs_research_hint_settings').update(patch).eq('store',store).select(columns).single();if(error)throw Error('条件の保存に失敗しました。');fill(data);render(lastRow);});};
 $('autoRun').onclick=()=>run(async()=>{if(!confirm('保存済みの条件で自動リサーチを実行しますか？（最大8回のAmazon API照会、Keepaは有効時最大12トークン）'))return;$('autoStatus').textContent='商品検索・競合価格を照合中…';const {data,error}=await db.functions.invoke('hs-research-auto',{body:{store}});if(error){let info;try{info=await error.context?.json()}catch{};await latest();throw Error(info?.message||'自動リサーチを完了できませんでした。最新の結果を確認してください。');}page=0;await latest();});
}
