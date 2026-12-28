// Only hypotheses: no supplier quote or verified costs are implied.
export const screenDefaults={screen_cost:300,screen_fee_rate:16.5,screen_fba:500,screen_other:0,screen_max_results:1000,screen_max_offers:3,keepa_enabled:true};
const known=(v,min=0)=>typeof v==='number'&&Number.isFinite(v)&&v>=min;
export const money=n=>known(n)?Math.floor(n).toLocaleString('ja-JP')+'円':'未取得';
export function screen(p,settings,now=Date.now()){
 const s={...screenDefaults,...settings};const k=p.keepa||{};
 const fresh=t=>typeof t==='string'&&Number.isFinite(Date.parse(t))&&Date.parse(t)<=now+60000&&now-Date.parse(t)<=7*86400000;
 const hist=fresh(k.lastUpdate),ratingFresh=typeof k.ratingDate==='string'&&now-Date.parse(k.ratingDate)<=30*86400000&&Date.parse(k.ratingDate)<=now+60000;
 const price=known(p.price,1)?Math.floor(hist&&known(k.avgNewPrice90,1)?Math.min(p.price,k.avgNewPrice90):p.price):null;
 // Referral is conservatively bounded by the assumption; FBA uses the competitor estimate when available, otherwise the fallback. Neither is the own SKU's fee.
 const rate=Math.max(Number(s.screen_fee_rate),hist&&known(k.referralPct)?k.referralPct:0);
 const fbaFromKeepa=hist&&known(k.fbaFee,1);
 const fba=fbaFromKeepa?k.fbaFee:Number(s.screen_fba);
 const other=Number(s.screen_other),cost=Number(s.screen_cost);
 const saleFee=price===null?null:Math.ceil(price*rate/100);
 const maxCost=price===null?null:Math.floor(price*65/100)-saleFee-fba-other;
 const margin=price===null?null:(price-saleFee-fba-other-cost)/price*100;
 const profitPass=maxCost!==null&&maxCost>=cost;
 const marketKnown=known(p.market?.resultCount,1);
 const offersKnown=known(p.offerCount,1);
 const brandKnown=known(p.market?.maxBrandShare)&&p.market.maxBrandShare<=1;
 const competitionFail=(brandKnown&&p.market.maxBrandShare>0.5)||(marketKnown&&p.market.resultCount>s.screen_max_results)||(offersKnown&&p.offerCount>s.screen_max_offers)||(hist&&known(k.avgNewOffers90)&&k.avgNewOffers90>s.screen_max_offers)||(hist&&k.amazonOffer===true);
 const competitionPass=marketKnown&&brandKnown&&offersKnown&&!competitionFail&&hist&&known(k.avgNewOffers90)&&k.amazonOffer===false;
 const improve=ratingFresh&&known(k.rating,1)&&k.rating<=4.2&&known(k.ratingCount,20);
 const demand=hist&&((known(k.monthlySoldLowerBound,50))||(known(k.rankDrops30,10)));
 const demandWeak=hist&&known(k.monthlySoldLowerBound,1)&&k.monthlySoldLowerBound<50&&known(k.rankDrops30)&&k.rankDrops30<10;
 const status=!profitPass||competitionFail||demandWeak?'outside':competitionPass&&improve&&demand?'priority':'check';
 const reasons=[profitPass?'想定条件で粗利35%以上':'想定条件で粗利35%未達',competitionFail?'競合指標の上限超過・ブランド集中・Amazon出品ありのいずれか':competitionPass?'検索件数・オファー数の条件内':'競合指標の追加確認',improve?'低めの評価＋評価件数あり：不満点を調査':'差別化はレビュー・仕様の確認が必要',demand?'Keepa需要指標あり':demandWeak?'Keepa需要指標が基準未達':'需要の追加確認'];
 return {status,price,rate,fba,fbaFromKeepa,other,cost,maxCost,margin,profitPass,competitionPass,improve,demand,reasons,hist};
}
export function screenRows(rows,settings,now=Date.now()){
 const order={priority:0,check:1,outside:2},seen=new Set();
 return rows.map(p=>({...p,screen:screen(p,settings,now)})).sort((a,b)=>order[a.screen.status]-order[b.screen.status]||b.priority-a.priority||a.asin.localeCompare(b.asin)).map(p=>{
  const parent=p.keepa?.parentAsin;
  if(parent&&seen.has(parent))return {...p,screen:{...p.screen,status:'outside',reasons:[...p.screen.reasons,'同一親ASINの色・サイズ違い（重複候補）']}};
  if(parent)seen.add(parent);return p;
 }).sort((a,b)=>order[a.screen.status]-order[b.screen.status]);
}
