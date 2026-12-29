import {calculate,average,LABELS} from './model.mjs';
import {demo} from './demo.mjs';
const $=id=>document.getElementById(id);
const yen=v=>new Intl.NumberFormat('ja-JP',{style:'currency',currency:'JPY',minimumFractionDigits:2,maximumFractionDigits:2}).format(v);
let data={results:[],details:[]},candidates=[],asOf=null;
const elem=(tag,text,cls)=>{let e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
function tab(name){$('list').hidden=name!=='list';$('docs').hidden=name!=='docs';$('tab-list').setAttribute('aria-selected',String(name==='list'));$('tab-docs').setAttribute('aria-selected',String(name==='docs'))}
$('tab-list').onclick=()=>tab('list');$('tab-docs').onclick=()=>tab('docs');$('to-docs').onclick=()=>tab('docs');
function showError(s){$('error').textContent=s||'';$('error').hidden=!s}
function clear(){data={results:[],details:[]};candidates=[];asOf=null;$('source').textContent='';$('file').value='';showError();render()}
function receive(packet,label){showError();try{if(Array.isArray(packet.sourceCandidates)){data={results:[],details:[]};candidates=packet.sourceCandidates;asOf=null;$('source').textContent=label+'：'+candidates.length+'原本';render();tab('docs');return}candidates=[];data=calculate(packet);asOf=packet.asOf||data.results.map(r=>r.date).sort().at(-1)||null;$('source').textContent=label+'：'+data.details.length+'配送件';render();tab('list')}catch(e){clear();showError(e.message);tab('docs')}}
$('demo').onclick=()=>receive(demo,'ダミーデータ');$('clear').onclick=clear;
$('file').onchange=async()=>{const file=$('file').files[0];if(!file)return;try{if(file.size>15*1024*1024)throw Error('ファイルが大きすぎます');receive(JSON.parse(await file.text()),file.name)}catch(e){clear();showError('取り込み失敗：'+e.message)}};
$('search').oninput=render;$('account').onchange=render;
function render(){
 const acct=$('account').value,q=$('search').value.trim().toLowerCase();
 let rows=[];if(asOf){let d=new Date(asOf+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-89);const start=d.toISOString().slice(0,10);
 $('period').hidden=false;$('period').textContent=start+' ～ '+asOf+'（90日・出荷数量加重平均）';
 rows=average(data.results,start,asOf).filter(r=>(!acct||r.account===acct)&&(!q||r.sku.toLowerCase().includes(q)||data.results.some(x=>x.account===r.account&&x.sku===r.sku&&x.tracking.toLowerCase().includes(q))));
 }else $('period').hidden=true;
 const docs=data.details.filter(r=>!acct||r.account===acct);
 $('count').textContent=new Set(rows.map(r=>r.account+'|'+r.sku)).size;$('pending').textContent=docs.filter(r=>r.status!=='原価計算済み').length+candidates.length;
 $('empty').hidden=rows.length>0;$('empty').querySelector('p').textContent=(data.details.length||candidates.length)?'表示対象の計算済み原価はありません。':'まず書類取り込みからデータを読み込んでください。';$('results').hidden=!rows.length;
 $('rows').replaceChildren(...rows.map(r=>{let tr=elem('tr');let a=elem('td');a.append(elem('small',r.account),elem('div',r.sku));let btn=elem('button','内訳');btn.onclick=()=>detailAverage(r);let b=elem('td');b.append(btn);tr.append(a,elem('td',r.lastDate),elem('td',r.sales,'num'),elem('td',yen(r.average),'num'),b);return tr}));
 $('candidates').replaceChildren(...candidates.map(c=>{const e=elem('div',undefined,'item');e.append(elem('b',String(c.name||'原本')),elem('p',String(c.kind||'未分類')+'｜要確認'),elem('small',String(c.message||'')));return e}));
 $('docrows').replaceChildren(...data.details.map(r=>{let tr=elem('tr');let a=elem('td');a.append(elem('small',r.account),elem('div',r.tracking));tr.append(a,elem('td',r.status,r.status==='要確認'?'warn':'ok'),elem('td',r.problems.join('・')||'照合済み'));return tr}));
}
function detailAverage(r){const b=$('detailbody');b.replaceChildren(elem('p',r.account+' / '+r.sku),elem('h3','3か月平均 '+yen(r.average)),elem('p','最新出荷原価 '+yen(r.latest),'muted'));for(const x of data.results.filter(x=>x.account===r.account&&x.sku===r.sku).sort((a,b)=>b.date.localeCompare(a.date))){let item=elem('div',undefined,'item');let button=elem('button','内訳 '+yen(x.saleCost));button.onclick=()=>detail(x);item.append(elem('p',x.date+' / '+x.tracking),button);b.append(item)}if(!$('detail').open)$('detail').showModal()}
function detail(r){let b=$('detailbody');b.replaceChildren(elem('p',r.account+' / '+r.sku),elem('h3','販売1単位 '+yen(r.saleCost)),elem('p','出荷数 '+r.sales+'セット・追跡番号 '+r.tracking,'muted'));let costs=elem('div',undefined,'detailgrid');for(const [k,v] of Object.entries(r.costs))costs.append(elem('span',LABELS[k]),elem('span',yen(v/r.sales)));b.append(costs,elem('h3','構成品原価'));for(const c of r.components){let node=elem('div',undefined,'item');node.append(elem('b',c.sku),elem('p','1個 '+yen(c.unitCost)+' × '+c.packQty+'個 = '+yen(c.packCost)));b.append(node)}if(!$('detail').open)$('detail').showModal()}
$('close').onclick=()=>$('detail').close();render();
