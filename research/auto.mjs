const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const settingsFields={autoMin:'min_price',autoMax:'max_price',autoRank:'max_rank',autoOffers:'max_offers',autoWeight:'max_weight_g',autoSide:'max_side_cm'};
const statusLabels={running:'実行中',complete:'完了',partial:'一部取得',failed:'取得失敗'};
export async function initAuto({db,admin,run,use}){
 $('autoPanel').hidden=false;
 let settings;
 function fill(s){settings=s;$('autoKeywords').value=s.keywords.join('\n');for(const [id,k] of Object.entries(settingsFields))$(id).value=s[k];$('autoStrict').checked=s.require_dimensions;$('autoEnabled').checked=s.enabled;
 $('autoSchedule').textContent=(s.enabled?'毎朝8:15に自動検索（日本時間）':'毎朝の自動検索は停止中')+' ／ 日本Amazon共通データ・1回最大8 API照会、手動実行は1日3回まで';for(const input of $('autoForm').querySelectorAll('input,textarea,button'))input.disabled=!admin;}
 function render(row){
  const result=$('autoResults');result.replaceChildren();
  if(!row){$('autoStatus').textContent='まだ候補検索は実行されていません。';return;}
  const stats=row.summary||{},date=new Date(row.started_at).toLocaleString('ja-JP');
  $('autoStatus').textContent=date+' ／ '+statusLabels[row.status]+' ／ 対象：'+(row.terms||[]).join('、')+' ／ '+(stats.catalogItems??0)+'件取得、'+(stats.priceChecked??0)+'件価格確認、'+(row.proposals?.length??0)+'件提案'+(row.status==='partial'?'（取得制限等で一部のみ）':'')+(stats.error?' ／ '+stats.error:'');
  if(row.status==='running'){result.append(el('p','検索処理中です。完了後に画面を更新してください。','muted'));return}
  const items=row.proposals||[];
  if(!items.length){result.append(el('p','今回の価格確認範囲に条件を満たす候補はありませんでした。検索条件・キーワードを変更して再検索できます。','muted'))}
  result.append(el('p','除外：自社・登録済みまたは検索内重複 '+(stats.duplicate??0)+'件／順位 '+(stats.rank??0)+'件／サイズ '+((stats.size??0)+(stats.unknownSize??0))+'件／価格・オファー '+((stats.price??0)+(stats.offers??0)+(stats.unknownPrice??0))+'件／価格未照会 '+(stats.notPriceChecked??0)+'件','muted'));
  for(const p of items){
   const a=el('article',undefined,'candidate market-result'),pic=el('div'),body=el('div');
   if(p.image){const im=el('img');im.src=p.image;im.loading='lazy';im.alt=p.title;pic.append(im)}else pic.textContent='画像なし';
   const rank=p.ranks?.find(r=>r.kind==='displayGroup'),tag=el('span','優先度 '+p.priority+'点（参考指標）','tag');
   body.append(tag,el('h3',p.title),el('p',p.asin+' ／ '+(p.brand||'ブランド未取得')+' ／ 検索：'+p.keyword,'muted'),el('p',(rank?.category||'カテゴリ')+' '+(rank?.rank?.toLocaleString()??'未取得')+'位 ／ 新品送料込最安 '+p.price.toLocaleString()+'円 ／ 新品オファー '+p.offerCount+'件'));
   body.append(el('p','競合梱包：'+(p.packageWeightG===null?'重量未取得':p.packageWeightG+'g')+' ／ '+(p.maxSideCm===null?'最長辺未取得':p.maxSideCm+'cm')+' ／ 仕入れ原価・商品化可否は要確認','muted'));
   const actions=el('div',undefined,'row'),target=el('select');target.setAttribute('aria-label','リサーチ候補の店舗');for(const s of ['HAPPYSUGAR','Akaaka','SunnyGlow']){const opt=el('option',s);opt.value=s;target.append(opt)}target.style.width='auto';
   const button=el('button','リサーチ候補へ入力','primary');button.onclick=()=>use({...p,targetStore:target.value});
   const link=el('a','Amazonで確認');link.href='https://www.amazon.co.jp/dp/'+p.asin;link.target='_blank';link.rel='noopener noreferrer';actions.append(target,button,link);body.append(actions);a.append(pic,body);result.append(a);
  }
 }
 async function latest(){const {data,error}=await db.from('hs_research_auto_runs').select('id,started_at,status,terms,summary,proposals').order('started_at',{ascending:false}).limit(1).maybeSingle();if(error)throw Error('自動リサーチ結果の取得に失敗しました。');render(data)}
 const {data,error}=await db.from('hs_research_auto_settings').select('enabled,keywords,min_price,max_price,max_rank,max_offers,max_weight_g,max_side_cm,require_dimensions').eq('id',1).single();if(error)throw error;fill(data);await latest();
 $('autoForm').onsubmit=e=>{e.preventDefault();run(async()=>{if(!admin)return;const keywords=[...new Set($('autoKeywords').value.split('\n').map(x=>x.trim()).filter(Boolean))];if(!keywords.length||keywords.length>12||keywords.some(x=>x.length>100||/[\u0000-\u001f,]/.test(x)))throw Error('キーワードは1〜12件、1行100文字以内で入力してください。カンマは使えません。');
 const patch={keywords,enabled:$('autoEnabled').checked,require_dimensions:$('autoStrict').checked};for(const [id,k] of Object.entries(settingsFields))patch[k]=Number($(id).value);
 if(patch.min_price>patch.max_price)throw Error('最低価格は最高価格以下にしてください。');
 if(!confirm('自動リサーチの検索条件を変更しますか？'))return;
 const {data,error}=await db.from('hs_research_auto_settings').update(patch).eq('id',1).select('enabled,keywords,min_price,max_price,max_rank,max_offers,max_weight_g,max_side_cm,require_dimensions').single();if(error)throw Error('条件の保存に失敗しました。');fill(data);$('autoStatus').textContent='条件を保存しました。次回の検索に反映されます。';});};
 $('autoRun').onclick=()=>run(async()=>{if(!confirm('保存済みの条件で自動リサーチを実行しますか？（最大8回のAmazon API照会）'))return;$('autoStatus').textContent='商品検索・競合価格を照合中…';const {data,error}=await db.functions.invoke('hs-research-auto',{body:{}});if(error){let info;try{info=await error.context?.json()}catch{};await latest();throw Error(info?.message||'自動リサーチを完了できませんでした。最新の結果を確認してください。');}await latest();});
}
